import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const callClaudeMessages = vi.fn();

vi.mock("@/lib/apiRateLimit", () => ({
  RATE_PRESETS: { dossierClaims: { key: "dossier-claims", limit: 30, windowMs: 60_000 } },
  checkIpRateLimit: () => ({ ok: true, remaining: 29, resetAt: 0 }),
  rateLimitJsonResponse: () => new Response(JSON.stringify({ error: "rate_limited" }), { status: 429 }),
}));

vi.mock("@/lib/apiStubMode", () => ({
  isApiStubMode: vi.fn(() => false),
}));

vi.mock("@/lib/llm/claudeMessages", () => ({
  callClaudeMessages: (...args: unknown[]) => callClaudeMessages(...args),
}));

const VALID_MATRIX = {
  targetClaim: { claim: "러시아가 카니우 댐을 파괴했다.", context: "12월 5일 주장" },
  rows: [
    { n: "01", claim: "타격이 있었나", sourceType: "공식 발표", status: "confirmed", summary: "주지사 발표." },
    { n: "02", claim: "발전소가 표적인가", sourceType: "공식 발표", status: "likely", summary: "총리 발언." },
    { n: "03", claim: "설비 손상", sourceType: "위성 · SAR", status: "no_data", summary: "자료 없음 · SAR 측정치 없음." },
  ],
  nextChecks: [{ label: "운영사 점검", target: "운영사", statusText: "아직 없음" }],
  conclusion: { summary: "타격은 확인, 파괴는 미확인." },
};

function body(over: Record<string, unknown> = {}): string {
  return JSON.stringify({
    eventId: "liveua:evt-1",
    lang: "ko",
    title: "카니우 댐 타격",
    claim: "러시아가 카니우 댐을 파괴했다.",
    context: "출처가 쓴 문장.",
    place: "카니우",
    at: 1_765_000_000_000,
    articles: [],
    docs: [],
    signals: null,
    axes: [],
    ...over,
  });
}

async function post(payload: string): Promise<{ status: number; json: Record<string, unknown> }> {
  const { POST } = await import("./route");
  const request = new Request("http://localhost/api/dossier-claims", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
  });
  const response = await POST(request as never);
  return { status: response.status, json: (await response.json()) as Record<string, unknown> };
}

describe("POST /api/dossier-claims", () => {
  beforeEach(async () => {
    vi.resetModules();
    callClaudeMessages.mockReset();
    const stub = await import("@/lib/apiStubMode");
    vi.mocked(stub.isApiStubMode).mockReturnValue(false);
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-key";
    delete process.env.LLM_DOSSIER_CLAIMS_ENABLED;
  });

  afterEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.LLM_DOSSIER_CLAIMS_ENABLED;
    vi.restoreAllMocks();
  });

  it("eventId·claim이 없으면 400", async () => {
    const res = await post(JSON.stringify({ eventId: "e1" }));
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
    expect(res.json.matrix).toBeNull();
    expect(callClaudeMessages).not.toHaveBeenCalled();
  });

  it("스텁 모드에서는 Claude를 부르지 않고 rule-fallback", async () => {
    const stub = await import("@/lib/apiStubMode");
    vi.mocked(stub.isApiStubMode).mockReturnValue(true);
    const res = await post(body());
    expect(res.json.source).toBe("rule-fallback");
    expect(res.json.reason).toBe("stub");
    expect(callClaudeMessages).not.toHaveBeenCalled();
  });

  it("정상 응답은 표로 돌려주고, 같은 사건·언어는 캐시에서 꺼낸다", async () => {
    callClaudeMessages.mockResolvedValue({
      ok: true,
      text: JSON.stringify(VALID_MATRIX),
      model: "claude-sonnet-test",
      inputTokens: 10,
      outputTokens: 20,
    });
    const first = await post(body());
    expect(first.json.source).toBe("claude");
    const matrix = first.json.matrix as { rows: unknown[] };
    expect(matrix.rows).toHaveLength(3);

    const second = await post(body());
    expect(second.json.source).toBe("cache");
    expect(callClaudeMessages).toHaveBeenCalledTimes(1);

    // 언어가 다르면 다른 캐시 키 — 다시 부른다
    const english = await post(body({ lang: "en" }));
    expect(english.json.source).toBe("claude");
    expect(callClaudeMessages).toHaveBeenCalledTimes(2);
  });

  it("모델이 형식 밖 JSON을 주면 규칙 표로 되돌린다", async () => {
    callClaudeMessages.mockResolvedValue({
      ok: true,
      text: JSON.stringify({ rows: [] }),
      model: "claude-sonnet-test",
    });
    const res = await post(body({ eventId: "liveua:evt-junk" }));
    expect(res.json.source).toBe("rule-fallback");
    expect(res.json.reason).toBe("invalid-response");
    expect(res.json.matrix).toBeNull();
  });

  it("업스트림 오류도 규칙 표로 되돌린다", async () => {
    callClaudeMessages.mockResolvedValue({ ok: false, status: 429, error: "busy", rateLimited: true });
    const res = await post(body({ eventId: "liveua:evt-busy" }));
    expect(res.json.source).toBe("rule-fallback");
    expect(res.json.reason).toBe("upstream-rate-limited");
  });

  it("본문이 JSON이 아니면 400", async () => {
    const res = await post("not json");
    expect(res.status).toBe(400);
    expect(res.json.reason).toBe("invalid-json");
  });

  it("같은 사건·언어 요청 5개가 동시에 들어와도 Claude 는 한 번만 부른다", async () => {
    callClaudeMessages.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      return { ok: true, text: JSON.stringify(VALID_MATRIX), model: "claude-sonnet-test" };
    });
    const results = await Promise.all(
      Array.from({ length: 5 }, () => post(body({ eventId: "liveua:evt-race" }))),
    );
    expect(callClaudeMessages).toHaveBeenCalledTimes(1);
    expect(results.every((r) => r.json.source === "claude")).toBe(true);
  });

  it("하루 전체 Claude 호출 상한에 닿으면 Claude 를 부르지 않고 rule-fallback", async () => {
    process.env.LLM_DAILY_CAP = "0";
    try {
      const res = await post(body({ eventId: "liveua:evt-cap" }));
      expect(res.json.source).toBe("rule-fallback");
      expect(res.json.reason).toBe("daily-llm-cap");
      expect(res.json.matrix).toBeNull();
      expect(callClaudeMessages).not.toHaveBeenCalled();
    } finally {
      delete process.env.LLM_DAILY_CAP;
    }
  });
});
