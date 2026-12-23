import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * GET /api/issues/summary — 제목만 있는 자료로는 LLM을 부르지 않고 차단하는지 지킨다.
 */
vi.mock("@/lib/apiRateLimit", () => ({
  RATE_PRESETS: { issueSummary: { key: "issue-summary", limit: 10, windowMs: 60_000 } },
  checkIpRateLimit: () => ({ ok: true }),
  rateLimitJsonResponse: () => new Response(JSON.stringify({ ok: false }), { status: 429 }),
}));
vi.mock("@/lib/apiStubMode", () => ({ isApiStubMode: () => false }));
vi.mock("@/lib/auth/sessionGuard", () => ({ guardAiRoute: async () => null }));

const env = { key: "test-key" as string | null, enabled: true };
vi.mock("@/lib/llm/anthropicEnv", () => ({
  getAnthropicLightModel: () => "test-light",
  getServerAnthropicApiKey: () => env.key,
  isLlmIssueSummaryEnabled: () => env.enabled,
}));

type ClaudeResult = { ok: boolean; text: string; model: string };
const claudeCall = vi.fn<(options: unknown) => Promise<ClaudeResult>>();
vi.mock("@/lib/llm/claudeMessages", () => ({
  callClaudeMessages: (options: unknown) => claudeCall(options),
}));

/** select 한 번마다 꺼내 쓰는 결과. 첫 번째는 issue_summaries, 두 번째는 issue_materials */
let selectQueue: unknown[][] = [];
let insertCalls = 0;

vi.mock("@/db", () => ({
  getDb: async () => ({
    select: () => ({
      from: () => {
        const rows = selectQueue.shift() ?? [];
        return {
          where: () => ({
            limit: async () => rows,
            orderBy: () => ({ limit: async () => rows }),
          }),
        };
      },
    }),
    insert: () => ({
      values: () => ({
        onConflictDoUpdate: async () => {
          insertCalls += 1;
        },
      }),
    }),
  }),
}));

const DAY = 86_400_000;
// 자료마다 Date.now()를 따로 읽으면 밀리초가 넘어가는 순간 발행 순서가 바뀌어 간헐적으로 실패했다
const BASE_TIME = Date.now() - DAY;

function material(id: string, quote: string, over: Record<string, unknown> = {}) {
  return {
    id,
    issueId: "russia-ukraine",
    kind: "research",
    sourceId: `org-${id}`,
    source: "CSIS",
    title: `Material ${id}`,
    titleKo: "",
    url: `https://example.org/${id}`,
    publishedAt: new Date(BASE_TIME).toISOString(),
    firstSeenAt: new Date(BASE_TIME).toISOString(),
    quote,
    docKind: "",
    ...over,
  };
}

function request(query = "id=russia-ukraine&lang=ko"): NextRequest {
  return new NextRequest(`http://localhost/api/issues/summary?${query}`);
}

describe("GET /api/issues/summary — 검증된 본문·인용문 가드", () => {
  beforeEach(() => {
    selectQueue = [];
    insertCalls = 0;
    env.key = "test-key";
    env.enabled = true;
    claudeCall.mockReset();
    claudeCall.mockResolvedValue({
      ok: true,
      text: JSON.stringify({
        sentences: [
          { text: "CSIS는 호르무즈 해협 통항이 줄었다고 보고했다.", refs: [1] },
          { text: "CSIS는 이란의 움직임을 다룬 글에서 같은 흐름을 짚었다.", refs: [2] },
        ],
      }),
      model: "test-light",
    });
  });

  afterEach(() => {
    env.key = null;
    env.enabled = true;
  });

  it("제목만 있는 자료뿐이면 LLM을 부르지 않고 insufficient-verified-evidence로 막는다", async () => {
    selectQueue = [
      [],
      [
        material("a", "", { title: "Hormuz transit update" }),
        material("b", "Short.", { title: "Hormuz update" }),
        material("c", "Hormuz transit update", { title: "Hormuz transit update" }),
        material("d", "Iran said tanker traffic through the strait has slowed since the strikes.", { url: "javascript:alert(1)" }),
      ],
    ];
    const { GET } = await import("./route");
    const json = (await (await GET(request())).json()) as {
      ok: boolean;
      reason?: string;
      verifiedSources?: number;
      requiredSources?: number;
    };
    expect(json.ok).toBe(false);
    expect(json.reason).toBe("insufficient-verified-evidence");
    expect(json.verifiedSources).toBe(0);
    expect(json.requiredSources).toBe(3);
    expect(claudeCall).not.toHaveBeenCalled();
    expect(insertCalls).toBe(0);
  });

  it("검증 근거가 둘뿐이면 기준 셋에 미달해 막는다", async () => {
    selectQueue = [
      [],
      [
        material("a", "Iran said tanker traffic through the strait has slowed since the strikes."),
        material("b", "The ministry says the town remains under Ukrainian control."),
        material("c", "", { title: "No excerpt" }),
      ],
    ];
    const { GET } = await import("./route");
    const json = (await (await GET(request())).json()) as { ok: boolean; reason?: string; verifiedSources?: number };
    expect(json.ok).toBe(false);
    expect(json.reason).toBe("insufficient-verified-evidence");
    expect(json.verifiedSources).toBe(2);
    expect(claudeCall).not.toHaveBeenCalled();
  });

  it("검증된 quote와 https 원문이 셋 이상이면 요약을 만들고 부른 자료에는 발췌만 넘긴다", async () => {
    selectQueue = [
      [],
      [
        material("a", "Iran said tanker traffic through the strait has slowed since the strikes."),
        material("b", "The ministry says the town remains under Ukrainian control."),
        material("c", "Tehran has kept enrichment above 60 percent."),
        material("d", "", { title: "Title only material is excluded" }),
      ],
    ];
    const { GET } = await import("./route");
    const json = (await (await GET(request())).json()) as {
      ok: boolean;
      source?: string;
      summary?: { sources: { materialId: string; quote: string }[] };
    };
    expect(json.ok).toBe(true);
    expect(json.source).toBe("claude");
    expect(claudeCall).toHaveBeenCalledTimes(1);
    expect(insertCalls).toBe(1);
    expect(json.summary!.sources.map((s) => s.materialId)).toEqual(["a", "b", "c"]);
    expect(json.summary!.sources.every((s) => s.quote.length >= 20)).toBe(true);
    const call = claudeCall.mock.calls[0]![0] as { user: string; system: string };
    expect(call.user).not.toContain("Title only material is excluded");
    expect(call.system).toContain("발췌문에 직접 적힌 사실만 쓴다");
  });

  it("제목만으로 만든 옛 캐시(v1)는 버리고 다시 판단한다", async () => {
    const now = new Date().toISOString();
    selectQueue = [
      [
        {
          issueId: "russia-ukraine",
          lang: "ko",
          basisKey: "ko:a,b,c",
          sentences: JSON.stringify([{ text: "옛 요약 문장입니다.", refs: [1] }, { text: "두 번째 옛 문장입니다.", refs: [2] }]),
          sources: JSON.stringify([
            { n: 1, materialId: "a", kind: "research", source: "CSIS", title: "t", url: "https://example.org/a", publishedAt: now, quote: "" },
            { n: 2, materialId: "b", kind: "research", source: "CSIS", title: "t", url: "https://example.org/b", publishedAt: now, quote: "" },
            { n: 3, materialId: "c", kind: "research", source: "CSIS", title: "t", url: "https://example.org/c", publishedAt: now, quote: "" },
          ]),
          model: "old-model",
          generatedAt: now,
        },
      ],
      [material("x", ""), material("y", "")],
    ];
    const { GET } = await import("./route");
    const json = (await (await GET(request())).json()) as { ok: boolean; source?: string; reason?: string };
    expect(json.source).not.toBe("stored");
    expect(json.ok).toBe(false);
    expect(json.reason).toBe("insufficient-verified-evidence");
    expect(claudeCall).not.toHaveBeenCalled();
  });
});
