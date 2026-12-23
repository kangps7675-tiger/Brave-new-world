import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const callClaudeMessages = vi.fn();

vi.mock("@/lib/apiRateLimit", () => ({
  RATE_PRESETS: { officialDocBrief: { key: "official-doc-brief", limit: 30, windowMs: 60_000 } },
  checkIpRateLimit: () => ({ ok: true, remaining: 29, resetAt: 0 }),
  rateLimitJsonResponse: () => new Response(JSON.stringify({ error: "rate_limited" }), { status: 429 }),
}));

vi.mock("@/lib/apiStubMode", () => ({
  isApiStubMode: vi.fn(() => false),
}));

vi.mock("@/lib/llm/claudeMessages", () => ({
  callClaudeMessages: (...args: unknown[]) => callClaudeMessages(...args),
}));

/** D1 캐시 — 이 테스트는 라우트 분기만 본다. 기본은 비어 있고, 필요한 테스트가 값을 넣는다 */
const cacheRead = vi.fn();
const cacheWrite = vi.fn();
vi.mock("@/lib/llm/llmResultCache", () => ({
  readLlmCache: (...args: unknown[]) => cacheRead(...args),
  writeLlmCache: (...args: unknown[]) => cacheWrite(...args),
}));

/**
 * 교차 신호 수집은 D1과 원격 피드를 읽는다. 이 테스트는 라우트의 분기만 보면 되므로
 * 같은 사안의 RSS·텔레그램 신호를 손으로 넣은 보고서로 바꾼다.
 */
vi.mock("@/lib/officialDocs/briefCrossSignalsLoad", async () => {
  const { buildCrossReport } = await import("@/lib/officialDocs/briefCrossSignals");
  return {
    collectBriefCrossSignals: async (input: Parameters<typeof buildCrossReport>[0]) =>
      buildCrossReport(
        input,
        [
          {
            id: "rss",
            looked: true,
            scanned: 2,
            signals: [
              {
                id: "rss-1",
                title: "Red Sea attacks hit shipping again",
                text: "Red Sea attacks hit shipping again, insurers say",
                source: "Reuters",
                at: "2026-12-07T09:00:00Z",
              },
              {
                id: "rss-2",
                title: "Escorts expand in the Red Sea",
                text: "Escorts expand in the Red Sea",
                source: "AP",
                at: "2026-12-06T20:00:00Z",
              },
            ],
          },
          {
            id: "telegram",
            looked: true,
            scanned: 1,
            signals: [
              {
                id: "tg-1",
                title: "Red Sea: vessel taking water",
                text: "Red Sea: vessel taking water after attack",
                source: "OSINT channel",
                at: "2026-12-07T10:00:00Z",
              },
            ],
          },
          { id: "gdelt", looked: false, scanned: 0, signals: [], error: "db-timeout" },
          { id: "thinktank", looked: true, scanned: 0, signals: [] },
          { id: "factsheet", looked: true, scanned: 0, signals: [] },
        ],
        Date.parse("2026-12-08T00:00:00Z"),
      ),
    resetBriefCrossCachesForTests: () => {},
  };
});

const VALID_BRIEF = {
  what: "미국과 영국이 낸 공동성명이다. 발행일은 2026년 12월 6일이고 국무부 대변인이 냈다.",
  points: ["상선 공격 중단을 요구했다.", "다음 분기 호위 약속을 적었다.", "새 훈련 일자는 밝히지 않았다."],
  outlook: "호위 약속이 실제 함정 배치로 이어지는지가 다음 관찰점이다. 상대 당국의 공식 반응은 아직 자료가 없다.",
  watch: ["호위 함정 배치", "상대 당국의 공식 반응"],
};

function body(over: Record<string, unknown> = {}): string {
  return JSON.stringify({
    lang: "ko",
    input: {
      sourceId: "us:fr-2026-12-06-1",
      title: "홍해 해양 안보 공동성명",
      issuerId: "us",
      issuerName: "미국",
      kind: "joint-statement",
      publishedAt: "2026-12-06T12:00:00Z",
      agency: "국무부 대변인실",
      summary: "미국과 영국은 모든 당사국에 상선 공격을 멈추라고 요구했다.",
      tags: "red-sea,topic:defense-industry",
      ...over,
    },
  });
}

async function post(payload: string): Promise<{ status: number; json: Record<string, unknown> }> {
  const { POST } = await import("./route");
  const request = new Request("http://localhost/api/official-docs/brief", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
  });
  const response = await POST(request as never);
  return { status: response.status, json: (await response.json()) as Record<string, unknown> };
}

describe("POST /api/official-docs/brief", () => {
  beforeEach(async () => {
    vi.resetModules();
    callClaudeMessages.mockReset();
    cacheRead.mockReset();
    cacheRead.mockResolvedValue(null);
    cacheWrite.mockReset();
    cacheWrite.mockResolvedValue(true);
    const cache = await import("@/lib/officialDocs/briefCache");
    cache.resetDocBriefCacheForTests();
    const stub = await import("@/lib/apiStubMode");
    vi.mocked(stub.isApiStubMode).mockReturnValue(false);
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-key";
    delete process.env.LLM_DOC_BRIEF_ENABLED;
  });

  afterEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.LLM_DOC_BRIEF_ENABLED;
    vi.restoreAllMocks();
  });

  it("문서 id·제목이 없으면 400", async () => {
    const res = await post(JSON.stringify({ lang: "ko", input: { sourceId: "us:1" } }));
    expect(res.status).toBe(400);
    expect(res.json.reason).toBe("missing-fields");
  });

  it("서버 키가 없으면 Claude를 부르지 않고 rule-fallback", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    vi.resetModules();
    const res = await post(body());
    expect(res.status).toBe(200);
    expect(res.json.source).toBe("rule-fallback");
    expect(res.json.reason).toBe("no-server-key");
    // 키가 없어도 교차 신호 숫자로 만든 규칙 문장을 돌려준다
    const brief = res.json.brief as { outlook: string; watch: string[] };
    expect(brief.outlook).toContain("RSS 2건");
    expect(brief.outlook).toContain("조회하지 못했습니다");
    expect(brief.watch.length).toBeGreaterThan(0);
    expect(callClaudeMessages).not.toHaveBeenCalled();
  });

  it("스텁 모드에서도 rule-fallback", async () => {
    const stub = await import("@/lib/apiStubMode");
    vi.mocked(stub.isApiStubMode).mockReturnValue(true);
    const res = await post(body());
    expect(res.json.source).toBe("rule-fallback");
    expect(res.json.reason).toBe("stub");
    expect(callClaudeMessages).not.toHaveBeenCalled();
  });

  it("정상 응답은 세 칸으로 돌려주고, 같은 문서·언어는 캐시에서 꺼낸다", async () => {
    callClaudeMessages.mockResolvedValue({
      ok: true,
      text: JSON.stringify(VALID_BRIEF),
      model: "claude-sonnet-test",
    });
    const first = await post(body());
    expect(first.json.source).toBe("claude");
    const brief = first.json.brief as { points: unknown[]; outlook: string };
    expect(brief.points).toHaveLength(3);
    expect(brief.outlook.length).toBeGreaterThan(20);

    const second = await post(body());
    expect(second.json.source).toBe("cache");
    expect(callClaudeMessages).toHaveBeenCalledTimes(1);

    // 언어가 다르면 다른 캐시 키 — 같은 문서라도 다시 부른다
    const english = await post(JSON.stringify({ lang: "en", input: JSON.parse(body()).input }));
    expect(english.json.source).toBe("claude");
    expect(callClaudeMessages).toHaveBeenCalledTimes(2);
  });

  it("모델이 형식 밖 JSON을 주면 rule-fallback", async () => {
    callClaudeMessages.mockResolvedValue({
      ok: true,
      text: JSON.stringify({ what: "문서" }),
      model: "claude-sonnet-test",
    });
    const res = await post(body({ sourceId: "us:junk" }));
    expect(res.json.source).toBe("rule-fallback");
    expect(res.json.reason).toBe("invalid-response");
    const brief = res.json.brief as { outlook: string };
    expect(brief.outlook).toContain("다섯 축 가운데");
    expect(res.json.cross).toMatchObject({ axesFired: 2 });
  });

  it("응답의 엠대시는 저장 전에 걷어 낸다", async () => {
    callClaudeMessages.mockResolvedValue({
      ok: true,
      text: JSON.stringify({
        ...VALID_BRIEF,
        outlook: "호위 약속이 배치로 이어질지가 관찰점이다 — 상대 반응은 아직 없다.",
      }),
      model: "claude-sonnet-test",
    });
    const res = await post(body({ sourceId: "us:dash" }));
    const brief = res.json.brief as { outlook: string };
    expect(brief.outlook).not.toMatch(/[\u2014\u2013]/);
  });

  it("업스트림 오류도 rule-fallback", async () => {
    callClaudeMessages.mockResolvedValue({ ok: false, status: 429, error: "busy", rateLimited: true });
    const res = await post(body({ sourceId: "us:busy" }));
    expect(res.json.source).toBe("rule-fallback");
    expect(res.json.reason).toBe("upstream-rate-limited");
    expect(res.json.brief).not.toBeNull();
  });

  it("규칙 폴백도 캐시에 두어 같은 문서를 다시 열 때 교차 신호를 다시 모으지 않는다", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    vi.resetModules();
    const first = await post(body({ sourceId: "us:cached-rule" }));
    expect(first.json.source).toBe("rule-fallback");
    const second = await post(body({ sourceId: "us:cached-rule" }));
    expect(second.json.source).toBe("rule-fallback");
    expect(second.json.reason).toBe("cached-rule");
  });

  it("모델에는 교차 신호 건수를 함께 넘긴다", async () => {
    callClaudeMessages.mockResolvedValue({ ok: true, text: JSON.stringify(VALID_BRIEF), model: "claude-sonnet-test" });
    await post(body({ sourceId: "us:prompt" }));
    const call = callClaudeMessages.mock.calls[0][0] as { user: string };
    expect(call.user).toContain("crossSignals");
    expect(call.user).toContain('"rss": 2');
  });

  it("본문이 JSON이 아니면 400", async () => {
    const res = await post("not json");
    expect(res.status).toBe(400);
    expect(res.json.reason).toBe("invalid-json");
  });

  it("모델은 경량 모델로 부른다 — 문서 하나를 세 칸으로 줄이는 작업이다", async () => {
    const { getAnthropicLightModel } = await import("@/lib/llm/anthropicEnv");
    callClaudeMessages.mockResolvedValue({ ok: true, text: JSON.stringify(VALID_BRIEF), model: "claude-haiku-test" });
    await post(body({ sourceId: "us:model" }));
    const call = callClaudeMessages.mock.calls[0][0] as { model: string };
    expect(call.model).toBe(getAnthropicLightModel());
    expect(call.model).toContain("haiku");
  });

  it("모델 글이 나오면 D1에도 저장한다 — 다른 인스턴스가 같은 문서를 다시 사 오지 않게", async () => {
    callClaudeMessages.mockResolvedValue({ ok: true, text: JSON.stringify(VALID_BRIEF), model: "claude-haiku-test" });
    await post(body({ sourceId: "us:write" }));
    expect(cacheWrite).toHaveBeenCalledTimes(1);
    const [kind, , value, options] = cacheWrite.mock.calls[0] as [string, string, unknown, { ttlMs: number; model: string }];
    expect(kind).toBe("official-doc-brief");
    expect(options.model).toBe("claude-haiku-test");
    expect(options.ttlMs).toBeGreaterThan(0);
    expect((value as { points: unknown[] }).points).toHaveLength(3);
  });

  it("규칙 폴백은 D1에 저장하지 않는다 — 키를 나중에 넣었을 때 규칙 글이 남지 않게", async () => {
    callClaudeMessages.mockResolvedValue({ ok: false, status: 500, error: "boom" });
    const res = await post(body({ sourceId: "us:fallback-not-cached" }));
    expect(res.json.source).toBe("rule-fallback");
    expect(cacheWrite).not.toHaveBeenCalled();
  });

  it("D1에 같은 문서 브리핑이 있으면 모델을 부르지 않는다", async () => {
    cacheRead.mockResolvedValue({ value: VALID_BRIEF, model: "claude-haiku-test", createdAt: "2026-12-12T00:00:00Z" });
    const res = await post(body({ sourceId: "us:d1-hit" }));
    expect(res.status).toBe(200);
    expect(res.json.source).toBe("cache");
    expect(res.json.model).toBe("claude-haiku-test");
    const brief = res.json.brief as { points: unknown[] };
    expect(brief.points).toHaveLength(3);
    expect(callClaudeMessages).not.toHaveBeenCalled();
    expect(cacheRead).toHaveBeenCalledWith("official-doc-brief", expect.any(String));
  });

  it("같은 문서 요청 5개가 동시에 들어와도 Claude 는 한 번만 부른다", async () => {
    callClaudeMessages.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      return { ok: true, text: JSON.stringify(VALID_BRIEF), model: "claude-haiku-test" };
    });
    const results = await Promise.all(
      Array.from({ length: 5 }, () => post(body({ sourceId: "us:concurrent" }))),
    );
    expect(callClaudeMessages).toHaveBeenCalledTimes(1);
    expect(results.every((r) => r.json.source === "claude")).toBe(true);
  });

  it("하루 전체 Claude 호출 상한에 닿으면 Claude 를 부르지 않고 규칙 폴백으로 답한다", async () => {
    callClaudeMessages.mockResolvedValue({ ok: true, text: JSON.stringify(VALID_BRIEF), model: "claude-haiku-test" });
    process.env.LLM_DAILY_CAP = "0";
    try {
      const res = await post(body({ sourceId: "us:daily-cap" }));
      expect(res.json.source).toBe("rule-fallback");
      expect(res.json.reason).toBe("daily-llm-cap");
      expect(callClaudeMessages).not.toHaveBeenCalled();
      // 상한에 걸린 동안은 규칙 폴백을 2시간 칸 메모리 캐시에 둔다 — 다음 요청은 교차 신호를 다시 모으지 않는다
      const second = await post(body({ sourceId: "us:daily-cap" }));
      expect(second.json.source).toBe("rule-fallback");
      expect(second.json.reason).toBe("cached-rule");
    } finally {
      delete process.env.LLM_DAILY_CAP;
    }
  });
});
