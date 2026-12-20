import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const rate = { ok: true };
vi.mock("@/lib/apiRateLimit", () => ({
  RATE_PRESETS: { deepReportBrief: { key: "deep-report-brief", limit: 12, windowMs: 60_000 } },
  checkIpRateLimit: () => rate,
  rateLimitJsonResponse: () =>
    new Response(JSON.stringify({ ok: false, error: "rate" }), { status: 429, headers: { "content-type": "application/json" } }),
}));
vi.mock("@/lib/apiStubMode", () => ({ isApiStubMode: () => false }));

const env = {
  key: null as string | null,
  enabled: true,
};
vi.mock("@/lib/llm/anthropicEnv", () => ({
  getServerAnthropicApiKey: () => env.key,
  getAnthropicModel: () => "test-model",
  isLlmDeepBriefEnabled: () => env.enabled,
}));

const claude = { ok: true as boolean, text: "", status: 200, model: "test-model" };
const claudeCall = vi.fn<(options: unknown) => Promise<typeof claude>>(async () => claude);
vi.mock("@/lib/llm/claudeMessages", () => ({
  callClaudeMessages: (options: unknown) => claudeCall(options),
}));

/** D1 캐시 — 기본은 비어 있고, 필요한 테스트가 값을 넣는다 */
const cacheRead = vi.fn();
const cacheWrite = vi.fn();
vi.mock("@/lib/llm/llmResultCache", () => ({
  readLlmCache: (...args: unknown[]) => cacheRead(...args),
  writeLlmCache: (...args: unknown[]) => cacheWrite(...args),
}));

const body = {
  lang: "ko",
  anchorKind: "case",
  title: "러시아군, 오리히우 점령 주장",
  place: "우크라이나 자포리자",
  dateLabel: "2026-12-09",
  verdict: { label: "유력", tone: "likely", basis: "독립 매체 두 곳이 전했다" },
  counts: { checked: 5, confirmed: 1, likely: 1, noData: 3, articles: 2, official: 1, research: 1 },
  officialDocs: [
    {
      org: "우크라이나 국방부",
      title: "Statement on Orikhiv",
      date: "2026-12-09",
      url: "https://example.gov/o",
      summary: "The ministry says the town remains under Ukrainian control.",
    },
  ],
  researchItems: [
    {
      org: "Critical Threats",
      title: "Russian Offensive Campaign Assessment",
      date: "2026-12-06",
      url: "https://example.org/ct",
      quote: "Neither Russian nor Ukrainian sources reported ground activity in the Orikhiv tactical area.",
      bodySeen: false,
    },
  ],
  articles: [
    {
      org: "Kyiv Post",
      title: "Gerasimov claims Orikhiv captured",
      date: "2026-12-09",
      url: "https://example.org/kp",
      summary: "Russia's top general said the town had fallen, though local officials denied it.",
    },
  ],
  gaps: ["현장 영상 확인 안 됨"],
  checks: ["현장 영상", "양측 발표", "다음 평가"],
};

function request(payload: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("http://localhost/api/deep-report/brief", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(payload),
  });
}

function modelText(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    thesis: "점령 주장을 뒷받침하는 독립 근거는 아직 없다.",
    summary:
      "러시아 측이 오리히우 점령을 주장했지만, 독립 기관은 그 지역 지상 활동을 보고하지 않았다. 어느 쪽도 결정적 근거를 내지 못한 상태다.",
    sections: {
      market: ["러시아 측은 점령했다고 주장했다[[1]][[2]]."],
      empirical: ["이 사안에는 실시간으로 확인된 실물·거시 지표가 없다."],
      official: ["미국 연구기관은 {{q:3}}라고 썼다."],
      counter: ["현장 영상이 확인되어 주장과 어긋나면 가설이 반증된다[[1]]."],
      conclusion: ["점령 주장은 아직 보고 단계에 머문다[[1]]."],
    },
    watch: ["현장 영상이 나오는가", "양측이 발표하는가", "공격 기록이 이어지는가"],
    limits: ["근거 3건으로 썼다.", "제목과 요약만 봤다.", "자료 없음은 아무 일도 없었다는 뜻이 아니다."],
    ...overrides,
  });
}

describe("POST /api/deep-report/brief", () => {
  afterEach(() => {
    vi.resetModules();
    env.key = null;
    env.enabled = true;
    claude.ok = true;
    claude.text = "";
    claudeCall.mockClear();
    cacheRead.mockReset();
    cacheWrite.mockReset();
  });

  it("서버 키가 없으면 같은 근거로 만든 폴백을 돌려준다", async () => {
    env.key = null;
    cacheRead.mockResolvedValue(null);
    const { POST } = await import("./route");
    const res = await POST(request(body));
    const json = (await res.json()) as { ok: boolean; source: string; brief: { sections: unknown[]; watch: string[] } };
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.source).toBe("fallback");
    expect(json.brief.sections).toHaveLength(5);
    expect(json.brief.watch).toHaveLength(3);
  });

  it("모델이 규칙을 지킨 JSON을 주면 claude 글로 돌려주고, 같은 요청은 캐시로 답한다", async () => {
    env.key = "test-key";
    cacheRead.mockResolvedValue(null);
    claude.text = modelText();
    const { POST } = await import("./route");
    const first = (await (await POST(request(body))).json()) as { source: string; brief: { sections: { paragraphs: string[] }[] } };
    expect(first.source).toBe("claude");
    expect(first.brief.sections[2]!.paragraphs[0]).toContain("[3]");
    expect(first.brief.sections[2]!.paragraphs[0]).not.toContain("Neither Russian");
    const second = (await (await POST(request(body))).json()) as { source: string };
    expect(second.source).toBe("cache");
  });

  it("없는 번호를 단 문장은 빼고, 남은 글은 모델 글로 쓴다", async () => {
    env.key = "test-key";
    claude.text = modelText({
      sections: {
        market: ["없는 근거를 인용했다[[9]]. 러시아 측은 점령했다고 주장했다[[1]]."],
        empirical: ["이 사안에는 실시간으로 확인된 실물·거시 지표가 없다."],
        official: ["미국 연구기관은 {{q:3}}라고 썼다."],
        counter: ["현장 영상이 확인되면 가설이 반증된다[[1]]."],
        conclusion: ["점령 주장은 보고 단계에 머문다[[1]]."],
      },
    });
    const { POST } = await import("./route");
    const json = (await (await POST(request({ ...body, title: "한 문장만 틀린 사안" }))).json()) as {
      source: string;
      brief: { sections: { paragraphs: string[] }[] };
    };
    expect(json.source).toBe("claude");
    const what = json.brief.sections[0]!.paragraphs.join(" ");
    expect(what).not.toContain("없는 근거");
    expect(what).toContain("점령했다고 주장했다[1]");
  });

  it("장 하나가 통째로 틀린 응답은 받지 않고 폴백으로 간다", async () => {
    env.key = "test-key";
    claude.text = modelText({
      sections: {
        market: ["없는 근거를 인용했다[[9]]."],
        empirical: ["{{q:3}}"],
        official: ["기관마다 강조점이 다르다."],
        counter: ["뚜렷한 전진이 없었다는 데는 여러 기관이 같은 결론에 닿는다."],
        conclusion: ["이 부분은 위 근거에서 이끌어 낸 추론이다."],
      },
    });
    const { POST } = await import("./route");
    const json = (await (await POST(request({ ...body, title: "없는 번호를 쓴 사안" }))).json()) as { source: string; reason?: string };
    expect(json.source).toBe("fallback");
    expect(json.reason).toBe("invalid-response");
  });

  it("본문이 너무 크면 413, 모양이 틀리면 400", async () => {
    env.key = "test-key";
    const { POST } = await import("./route");
    // 근거 요약 한도가 1,000자로 커진 만큼 상한도 올라갔다. 그 위로는 그대로 413이다
    const big = await POST(request({ ...body, title: "큰 본문", articles: [{ title: "x".repeat(210 * 1024), org: "o", url: null, date: "", summary: null }] }));
    expect(big.status).toBe(413);
    const bad = await POST(request({ lang: "fr" }));
    expect(bad.status).toBe(400);
  });

  it("근거가 하나도 없으면 모델을 부르지 않고 insufficient-verified-evidence로 막는다", async () => {
    env.key = "test-key";
    const { POST } = await import("./route");
    const json = (await (
      await POST(request({ ...body, title: "근거 없는 사안", articles: [], officialDocs: [], researchItems: [] }))
    ).json()) as { ok: boolean; source?: string; reason?: string; brief?: unknown; verifiedSources?: number };
    expect(json.ok).toBe(false);
    expect(json.source).toBeUndefined();
    expect(json.brief).toBeNull();
    expect(json.reason).toBe("insufficient-verified-evidence");
    expect(json.verifiedSources).toBe(0);
    expect(claudeCall).not.toHaveBeenCalled();
    expect(cacheRead).not.toHaveBeenCalled();
  });

  it("제목만 있는 자료뿐이면 LLM·캐시를 거치지 않고 차단한다", async () => {
    env.key = "test-key";
    const titleOnly = {
      ...body,
      title: "제목만 있는 사안",
      officialDocs: [{ ...body.officialDocs[0]!, summary: null }],
      researchItems: [{ ...body.researchItems[0]!, quote: null }],
      articles: [{ ...body.articles[0]!, summary: null }],
    };
    const { POST } = await import("./route");
    const json = (await (await POST(request(titleOnly))).json()) as {
      ok: boolean;
      reason?: string;
      brief?: unknown;
      sources?: unknown[];
      verifiedSources?: number;
    };
    expect(json.ok).toBe(false);
    expect(json.reason).toBe("insufficient-verified-evidence");
    expect(json.brief).toBeNull();
    expect(json.sources).toEqual([]);
    expect(json.verifiedSources).toBe(0);
    expect(claudeCall).not.toHaveBeenCalled();
    expect(cacheRead).not.toHaveBeenCalled();
    expect(cacheWrite).not.toHaveBeenCalled();
  });

  it("검증 근거가 둘뿐이면 기준 셋에 미달해 막는다", async () => {
    env.key = "test-key";
    const two = { ...body, title: "근거 둘 사안", articles: [] };
    const { POST } = await import("./route");
    const json = (await (await POST(request(two))).json()) as { ok: boolean; reason?: string; verifiedSources?: number; requiredSources?: number };
    expect(json.ok).toBe(false);
    expect(json.reason).toBe("insufficient-verified-evidence");
    expect(json.verifiedSources).toBe(2);
    expect(json.requiredSources).toBe(3);
    expect(claudeCall).not.toHaveBeenCalled();
  });

  it("D1에 같은 사안의 글이 있으면 모델을 부르지 않는다", async () => {
    env.key = "test-key";
    // 웹 브리프 캐시 값은 파싱을 거친 모양이다
    const stored = JSON.parse(modelText()) as { sections: Record<string, string[]> };
    cacheRead.mockResolvedValue({
      value: {
        thesis: "점령 주장을 뒷받침하는 독립 근거는 아직 없다.",
        summary: "러시아 측이 점령을 주장했지만 독립 기관은 지상 활동을 보고하지 않았다.",
        sections: [
          { id: "market", paragraphs: ["러시아 측은 점령했다고 주장했다[1]."] },
          { id: "empirical", paragraphs: ["이 사안에는 실시간 실물·거시 지표가 없다."] },
          { id: "official", paragraphs: ["미국 연구기관은 그 지역 활동을 보고하지 않았다고 썼다[3]."] },
          { id: "counter", paragraphs: ["현장 영상이 확인되면 가설이 반증된다[1]."] },
          { id: "conclusion", paragraphs: ["점령 주장은 보고 단계에 머문다[1]."] },
        ],
        watch: ["현장 영상이 나오는가", "양측이 발표하는가", "공격 기록이 이어지는가"],
        limits: ["근거 3건으로 썼다.", "제목과 요약만 봤다."],
      },
      model: "claude-sonnet-test",
      createdAt: "2026-12-12T00:00:00Z",
    });
    void stored;
    const { POST } = await import("./route");
    const json = (await (await POST(request({ ...body, title: "D1에 있는 사안" }))).json()) as {
      source: string;
      model?: string;
      brief: { sections: unknown[] };
    };
    expect(json.source).toBe("cache");
    expect(json.model).toBe("claude-sonnet-test");
    expect(json.brief.sections).toHaveLength(5);
    expect(claudeCall).not.toHaveBeenCalled();
    expect(cacheRead).toHaveBeenCalledWith("deep-report-brief", expect.any(String));
  });

  it("긴 시스템 지침은 캐시를 켜고 부르고, 만든 글은 D1에도 저장한다", async () => {
    env.key = "test-key";
    cacheRead.mockResolvedValue(null);
    claude.text = modelText();
    const { POST } = await import("./route");
    await POST(request({ ...body, title: "캐시를 켜는 사안" }));
    const call = claudeCall.mock.calls[0]![0] as { cacheSystem?: boolean };
    expect(call.cacheSystem).toBe(true);
    expect(cacheWrite).toHaveBeenCalledTimes(1);
    const [kind, , , options] = cacheWrite.mock.calls[0] as [string, string, unknown, { ttlMs: number }];
    expect(kind).toBe("deep-report-brief");
    expect(options.ttlMs).toBeGreaterThan(6 * 60 * 60_000);
  });

  it("실시간 논문 요청도 받고, 같은 스냅샷은 캐시로 답하며 수치가 바뀐 새 스냅샷은 모델을 다시 부른다", async () => {
    env.key = "test-key";
    cacheRead.mockResolvedValue(null);
    claude.text = JSON.stringify({
      thesis: "호르무즈 확률 급등은 실물 지표와 공식 문서가 어긋난 상태다.",
      summary: "Polymarket은 확률을 34.0%로 매기고 24시간 12.4%p 움직였다. Kalshi와는 7.0%p 차이를 보였다. 실물 지표와 공식 문서를 견줘 검증한다.",
      sections: {
        market: ["Polymarket 확률은 24시간 12.4%p 올랐고 Kalshi와는 7.0%p 차이를 보였다[[1]]."],
        empirical: ["국제통화기금 PortWatch에 따르면 호르무즈 통항은 기준선 대비 41.0% 늘었다[[2]]."],
        official: ["1차 공식 문서는 제재 현행 유지에 머문다[[3]]."],
        counter: ["확률이 21.6%로 되돌아가면 일시적 충격으로 읽는다[[1]]."],
        conclusion: ["확률 34.0%가 유지되는지가 다음 관측 지표다[[1]]."],
      },
      watch: ["확률이 되돌아가는지", "해협 통과량 다음 갱신", "새 공식 문서가 나오는지"],
      limits: ["근거 4건으로 썼다.", "실시간 값은 스냅샷 시각 기준이다."],
    });
    const liveBody = {
      lang: "ko",
      anchorKind: "live",
      title: "호르무즈 봉쇄가 1월 안에 발표될까?",
      dateLabel: "2026-12-19 16:20 KST",
      counts: { checked: 0, confirmed: 0, likely: 0, noData: 0, articles: 1, official: 1, research: 0, markets: 1, signals: 1 },
      marketRows: [
        {
          venue: "Polymarket",
          question: "호르무즈 봉쇄가 1월 안에 발표될까?",
          url: "https://polymarket.com/e/hormuz",
          probabilityPct: 34,
          changePp24h: 12.4,
          volumeUsd: 1_200_000,
          causeKind: "news",
          cause: "Reuters",
          kalshiProbabilityPct: 27,
          kalshiSpreadPp: 7,
          kalshiUrl: null,
          daysToClose: 12,
        },
      ],
      signalRows: [
        { label: "호르무즈 통항", value: "+41.0%", detail: "최근 7일 일평균 21.0척", source: "IMF PortWatch", url: "https://site.test/chokepoints", tone: "alert" },
      ],
      marketState: "ok",
      signalState: "ok",
      snapshotId: "live:m1:aaa",
      officialDocs: [
        {
          org: "미국 재무부 해외자산통제국(OFAC)",
          title: "Iran Sanctions Update",
          date: "2026-12-18",
          url: "https://example.gov/ofac",
          summary: "The Treasury Department updated its Iran sanctions designations.",
        },
      ],
      researchItems: [],
      articles: [{ org: "Reuters", title: "Iran closes strait", date: "2026-12-19", url: "https://news.test/a", summary: null }],
      gaps: [],
      checks: ["확률이 되돌아가는지", "해협 통과량 다음 갱신", "새 공식 문서"],
    };
    const { POST } = await import("./route");
    const first = (await (await POST(request(liveBody))).json()) as { source: string; brief: { sections: { id: string }[] } };
    expect(first.source).toBe("claude");
    expect(first.brief.sections.map((s) => s.id)).toEqual(["market", "empirical", "official", "counter", "conclusion"]);
    expect(claudeCall).toHaveBeenCalledTimes(1);

    const again = (await (await POST(request(liveBody))).json()) as { source: string };
    expect(again.source).toBe("cache");
    expect(claudeCall).toHaveBeenCalledTimes(1);

    const moved = (await (
      await POST(request({ ...liveBody, title: "호르무즈 봉쇄가 1월 안에 발표될까? 다시", snapshotId: "live:m1:bbb" }))
    ).json()) as { source: string };
    expect(moved.source).toBe("claude");
    expect(claudeCall).toHaveBeenCalledTimes(2);
  });

  it("캐시가 빈 순간 같은 요청 5개가 동시에 들어와도 Claude 는 한 번만 부른다", async () => {
    env.key = "test-key";
    cacheRead.mockResolvedValue(null);
    claude.text = modelText();
    claudeCall.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      return claude;
    });
    try {
      const { POST } = await import("./route");
      const responses = await Promise.all(
        Array.from({ length: 5 }, () => POST(request({ ...body, title: "동시에 몰린 사안" }))),
      );
      const json = (await Promise.all(responses.map((r) => r.json()))) as Array<{ source: string }>;
      expect(claudeCall).toHaveBeenCalledTimes(1);
      expect(json.every((row) => row.source === "claude")).toBe(true);
      expect(cacheWrite).toHaveBeenCalledTimes(1);
    } finally {
      claudeCall.mockImplementation(async () => claude);
    }
  });

  it("하루 전체 Claude 호출 상한에 닿으면 모델을 부르지 않고 규칙 폴백으로 답한다", async () => {
    env.key = "test-key";
    cacheRead.mockResolvedValue(null);
    claude.text = modelText();
    process.env.LLM_DAILY_CAP = "0";
    try {
      const { POST } = await import("./route");
      const json = (await (await POST(request({ ...body, title: "상한에 막힌 사안" }))).json()) as {
        source: string;
        reason?: string;
        brief: { sections: unknown[] };
      };
      expect(json.source).toBe("fallback");
      expect(json.reason).toBe("daily-llm-cap");
      expect(json.brief.sections).toHaveLength(5);
      expect(claudeCall).not.toHaveBeenCalled();
    } finally {
      delete process.env.LLM_DAILY_CAP;
    }
  });

  it("같은 요청은 같은 캐시 키를 쓴다 — 휘발성 값이 키에 들어가지 않는다", async () => {
    env.key = "test-key";
    cacheRead.mockResolvedValue(null);
    claude.text = modelText();
    const { POST } = await import("./route");
    await POST(request({ ...body, title: "키가 같은 사안" }));
    // 메모리 캐시를 비운 새 인스턴스로 다시 불러도 같은 키로 D1 을 본다
    vi.resetModules();
    const { POST: POSTAgain } = await import("./route");
    await POSTAgain(request({ ...body, title: "키가 같은 사안" }));
    const keys = cacheRead.mock.calls.filter((c) => c[0] === "deep-report-brief").map((c) => c[1]);
    expect(keys.length).toBeGreaterThanOrEqual(2);
    expect(new Set(keys).size).toBe(1);
  });
});
