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
  officialDocs: [{ org: "우크라이나 국방부", title: "Statement on Orikhiv", date: "2026-12-09", url: "https://example.gov/o", summary: null }],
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
    { org: "Kyiv Post", title: "Gerasimov claims Orikhiv captured", date: "2026-12-09", url: "https://example.org/kp", summary: null },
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
      what: ["러시아 측은 점령했다고 주장했다[[1]][[2]]."],
      independent: ["미국 연구기관은 {{q:3}}라고 썼다."],
      divide: ["기관마다 강조점이 다르다[[3]]."],
      consensus: ["올해 뚜렷한 전진이 없었다는 데는 여러 기관이 같은 결론에 닿는다."],
      analysis: ["이 부분은 위 근거에서 이끌어 낸 추론이다. 점령 주장은 보고 단계에 머문다."],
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
    expect(first.brief.sections[1]!.paragraphs[0]).toContain("[3]");
    expect(first.brief.sections[1]!.paragraphs[0]).not.toContain("Neither Russian");
    const second = (await (await POST(request(body))).json()) as { source: string };
    expect(second.source).toBe("cache");
  });

  it("없는 번호를 단 문장은 빼고, 남은 글은 모델 글로 쓴다", async () => {
    env.key = "test-key";
    claude.text = modelText({
      sections: {
        what: ["없는 근거를 인용했다[[9]]. 러시아 측은 점령했다고 주장했다[[1]]."],
        independent: ["미국 연구기관은 {{q:3}}라고 썼다."],
        divide: ["기관마다 강조점이 다르다[[3]]."],
        consensus: ["뚜렷한 전진이 없었다는 데는 여러 기관이 같은 결론에 닿는다."],
        analysis: ["이 부분은 위 근거에서 이끌어 낸 추론이다."],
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
        what: ["없는 근거를 인용했다[[9]]."],
        independent: ["{{q:3}}"],
        divide: ["기관마다 강조점이 다르다."],
        consensus: ["뚜렷한 전진이 없었다는 데는 여러 기관이 같은 결론에 닿는다."],
        analysis: ["이 부분은 위 근거에서 이끌어 낸 추론이다."],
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

  it("근거가 하나도 없으면 모델을 부르지 않고 폴백이라고 밝힌다", async () => {
    env.key = "test-key";
    const { POST } = await import("./route");
    const json = (await (
      await POST(request({ ...body, title: "근거 없는 사안", articles: [], officialDocs: [], researchItems: [] }))
    ).json()) as { source: string; reason?: string };
    expect(json.source).toBe("fallback");
    expect(json.reason).toBe("no-sources");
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
          { id: "what", paragraphs: ["러시아 측은 점령했다고 주장했다[1]."] },
          { id: "independent", paragraphs: ["미국 연구기관은 그 지역 활동을 보고하지 않았다고 썼다[3]."] },
          { id: "divide", paragraphs: ["기관마다 강조점이 다르다[3]."] },
          { id: "consensus", paragraphs: ["뚜렷한 전진이 없었다는 데는 여러 기관이 같은 결론에 닿는다."] },
          { id: "analysis", paragraphs: ["이 부분은 위 근거에서 이끌어 낸 추론이다."] },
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
});
