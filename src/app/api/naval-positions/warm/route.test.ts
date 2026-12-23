import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  docs: [] as unknown[],
  rows: [] as unknown[],
  failDocs: false,
  failRows: false,
  upserts: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/db", () => ({
  getDb: async () => {
    const { getTableName } = await import("drizzle-orm");
    return {
      select: () => ({
        from: (table: unknown) => {
          const name = getTableName(table as never);
          if (name === "official_doc_feed") {
            if (state.failDocs) throw new Error("D1 unavailable");
            return {
              where: () => ({
                orderBy: () => ({ limit: async () => state.docs }),
              }),
            };
          }
          if (state.failRows) throw new Error("D1 unavailable");
          return Promise.resolve(state.rows);
        },
      }),
      insert: () => ({
        values: (values: Record<string, unknown>) => ({
          onConflictDoUpdate: async () => {
            state.upserts.push(values);
          },
        }),
      }),
    };
  },
}));

const SECRET = "test-ingest-secret";

const VALID_DOC = {
  id: "doc-gb-1",
  url: "https://www.royalnavy.mod.uk/news/2026/december/23/hms-qe-home",
  title: "HMS Queen Elizabeth arrives at Portsmouth",
  summary: "The aircraft carrier returned to its home base after exercises.",
  publishedAt: "2026-12-22",
};

function makeRequest(opts: { token?: string; headers?: Record<string, string> } = {}): Request {
  const headers: Record<string, string> = { ...opts.headers };
  if (opts.token !== undefined) headers.authorization = `Bearer ${opts.token}`;
  return new Request("http://localhost/api/naval-positions/warm", {
    method: "POST",
    headers,
  });
}

async function loadRoute() {
  const auth = await import("@/lib/auth/cronAuth");
  auth.__resetAuthThrottleForTests();
  return import("./route");
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("INGEST_CRON_SECRET", SECRET);
  state.docs = [];
  state.rows = [];
  state.failDocs = false;
  state.failRows = false;
  state.upserts = [];
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/naval-positions/warm — 공식 문서 결정론 스캔", () => {
  it("인증이 없으면 401, 교차 출처면 403", async () => {
    const { POST } = await loadRoute();
    const noAuth = await POST(makeRequest());
    expect(noAuth.status).toBe(401);

    const crossSite = await POST(
      makeRequest({ token: SECRET, headers: { "sec-fetch-site": "cross-site" } }),
    );
    expect(crossSite.status).toBe(403);
  });

  it("엄격 규칙을 통과한 공식 문서만 D1 오버라이드로 반영한다", async () => {
    state.docs = [VALID_DOC];
    const { POST } = await loadRoute();
    const res = await POST(makeRequest({ token: SECRET }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      scanned: number;
      candidates: number;
      applied: string[];
      rejected: unknown[];
      skipped: unknown[];
    };
    expect(body.ok).toBe(true);
    expect(body.scanned).toBe(1);
    expect(body.candidates).toBe(1);
    expect(body.applied).toEqual(["gb-r08"]);
    expect(body.rejected).toEqual([]);
    expect(body.skipped).toEqual([]);
    expect(state.upserts).toHaveLength(1);
    expect(state.upserts[0]).toMatchObject({
      shipId: "gb-r08",
      status: "home",
      lat: 50.8,
      lng: -1.103,
      asOf: "2026-12-22",
      updatedBy: "official-doc-scan",
    });
  });

  it("애매한 문서는 스킵 사유만 집계하고 저장하지 않는다", async () => {
    state.docs = [
      {
        id: "doc-noship",
        url: "https://www.royalnavy.mod.uk/news/1",
        title: "Royal Navy weekly news roundup",
        publishedAt: "2026-12-22",
      },
      {
        id: "doc-amb",
        url: "https://www.royalnavy.mod.uk/news/2",
        title: "HMS Queen Elizabeth and HMS Prince of Wales arrive at Portsmouth",
        publishedAt: "2026-12-22",
      },
    ];
    const { POST } = await loadRoute();
    const res = await POST(makeRequest({ token: SECRET }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      applied: string[];
      skippedTotal: number;
      skipSummary: Record<string, number>;
    };
    expect(body.applied).toEqual([]);
    expect(body.skippedTotal).toBe(2);
    expect(body.skipSummary.no_ship_match).toBe(1);
    expect(body.skipSummary.ambiguous_ship).toBe(1);
    expect(state.upserts).toHaveLength(0);
  });

  it("공식 문서 피드 조회 실패면 503 dbUnavailable", async () => {
    state.failDocs = true;
    const { POST } = await loadRoute();
    const res = await POST(makeRequest({ token: SECRET }));
    expect(res.status).toBe(503);
    const body = (await res.json()) as { dbUnavailable: boolean };
    expect(body.dbUnavailable).toBe(true);
  });

  it("오버라이드 표 조회 실패면 503 dbUnavailable로 답하고 쓰지 않는다", async () => {
    state.docs = [VALID_DOC];
    state.failRows = true;
    const { POST } = await loadRoute();
    const res = await POST(makeRequest({ token: SECRET }));
    expect(res.status).toBe(503);
    expect(state.upserts).toHaveLength(0);
  });

  it("시드 기준일보다 오래된 문서는 검증에서 거부되고 저장하지 않는다", async () => {
    // gb-r08 시드 asOf 2026-12-11 → 이전 날짜 문서는 반영하지 않는다
    state.docs = [{ ...VALID_DOC, id: "doc-old", publishedAt: "2026-12-01" }];
    const { POST } = await loadRoute();
    const res = await POST(makeRequest({ token: SECRET }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      applied: string[];
      rejected: Array<{ shipId: string; reasons: string[] }>;
    };
    expect(body.applied).toEqual([]);
    expect(body.rejected[0]?.reasons).toContain("older_than_seed");
    expect(state.upserts).toHaveLength(0);
  });
});
