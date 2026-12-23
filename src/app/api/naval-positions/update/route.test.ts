import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  rows: [] as unknown[],
  failSelect: false,
  failInsert: false,
  upserts: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/db", () => ({
  getDb: async () => {
    if (state.failSelect) {
      throw Object.assign(new Error("D1 unavailable"), { code: "D1_UNAVAILABLE" });
    }
    return {
      select: () => ({ from: async () => state.rows }),
      insert: () => ({
        values: (values: Record<string, unknown>) => ({
          onConflictDoUpdate: async () => {
            if (state.failInsert) throw new Error("write failed");
            state.upserts.push(values);
          },
        }),
      }),
    };
  },
}));

const SECRET = "test-ingest-secret";

const VALID_UPDATE = {
  shipId: "gb-r08",
  status: "deployed",
  lat: 49.9,
  lng: -2.2,
  locationKo: "서부 해협 기동",
  locationEn: "Western Channel",
  statusLabelKo: "작전·배치(공개 확인)",
  statusLabelEn: "Deployed (public confirmation)",
  noteKo: "자동 확인 · HMS Queen Elizabeth departs",
  asOf: "2026-12-23",
  evidenceUrl: "https://www.royalnavy.mod.uk/news/2026/december/23/hms-qe-departs",
  sourceTier: "tier1_official",
};

function makeRequest(
  body: unknown,
  opts: { token?: string; headers?: Record<string, string> } = {},
): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...opts.headers,
  };
  if (opts.token !== undefined) headers.authorization = `Bearer ${opts.token}`;
  return new Request("http://localhost/api/naval-positions/update", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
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
  state.rows = [];
  state.failSelect = false;
  state.failInsert = false;
  state.upserts = [];
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/naval-positions/update 인증", () => {
  it("Bearer 토큰이 없으면 401로 거부한다", async () => {
    const { POST } = await loadRoute();
    const res = await POST(makeRequest({ updates: [VALID_UPDATE] }));
    expect(res.status).toBe(401);
    expect(state.upserts).toHaveLength(0);
  });

  it("틀린 Bearer 토큰은 401로 거부한다", async () => {
    const { POST } = await loadRoute();
    const res = await POST(makeRequest({ updates: [VALID_UPDATE] }, { token: "wrong-token" }));
    expect(res.status).toBe(401);
    expect(state.upserts).toHaveLength(0);
  });

  it("교차 출처 브라우저 요청은 토큰이 있어도 403으로 끊는다", async () => {
    const { POST } = await loadRoute();
    const res = await POST(
      makeRequest(
        { updates: [VALID_UPDATE] },
        { token: SECRET, headers: { "sec-fetch-site": "cross-site" } },
      ),
    );
    expect(res.status).toBe(403);
    expect(state.upserts).toHaveLength(0);
  });

  it("읽기(GET) 핸들러를 내보내지 않는다 — 쓰기 전용", async () => {
    const route = await loadRoute();
    expect("GET" in route).toBe(false);
  });
});

describe("POST /api/naval-positions/update 검증·저장", () => {
  it("검증 통과 항목은 D1에 upsert하고 applied에 함정 id를 돌려준다", async () => {
    const { POST } = await loadRoute();
    const res = await POST(makeRequest({ updates: [VALID_UPDATE] }, { token: SECRET }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      applied: string[];
      rejected: unknown[];
    };
    expect(body.ok).toBe(true);
    expect(body.applied).toEqual(["gb-r08"]);
    expect(body.rejected).toEqual([]);
    expect(state.upserts).toHaveLength(1);
    expect(state.upserts[0]).toMatchObject({
      shipId: "gb-r08",
      status: "deployed",
      lat: 49.9,
      lng: -2.2,
      asOf: "2026-12-23",
      sourceTier: "tier1_official",
    });
  });

  it("단일 항목 본문과 snake_case 입력도 받는다", async () => {
    const { POST } = await loadRoute();
    const snake = {
      ship_id: "gb-r08",
      status: "deployed",
      lat: 49.9,
      lng: -2.2,
      location_ko: "서부 해협 기동",
      location_en: "Western Channel",
      status_label_ko: "작전·배치(공개 확인)",
      status_label_en: "Deployed (public confirmation)",
      as_of: "2026-12-23",
      evidence_url: VALID_UPDATE.evidenceUrl,
      source_tier: "tier1_official",
    };
    const res = await POST(makeRequest(snake, { token: SECRET }));
    expect(res.status).toBe(200);
    expect(state.upserts).toHaveLength(1);
  });

  it("3요소를 하나라도 빠뜨린 항목은 저장하지 않고 422로 이유를 돌려준다", async () => {
    const { POST } = await loadRoute();
    const res = await POST(
      makeRequest(
        {
          updates: [
            { ...VALID_UPDATE, lat: 0, lng: 0, evidenceUrl: "http://www.royalnavy.mod.uk/x", asOf: "" },
          ],
        },
        { token: SECRET },
      ),
    );
    expect(res.status).toBe(422);
    const body = (await res.json()) as {
      ok: boolean;
      applied: string[];
      rejected: Array<{ shipId: string; reasons: string[] }>;
    };
    expect(body.ok).toBe(false);
    expect(body.applied).toEqual([]);
    expect(body.rejected[0]?.reasons).toEqual(
      expect.arrayContaining(["evidence_url_not_https", "invalid_as_of", "invalid_coordinates"]),
    );
    expect(state.upserts).toHaveLength(0);
  });

  it("유효한 항목과 무효한 항목이 섞이면 유효한 것만 저장하고 200을 돌려준다", async () => {
    const { POST } = await loadRoute();
    const res = await POST(
      makeRequest(
        {
          updates: [
            VALID_UPDATE,
            { ...VALID_UPDATE, shipId: "unknown-ship" },
            { ...VALID_UPDATE, evidenceUrl: "https://example.com/blog/1", sourceTier: undefined },
          ],
        },
        { token: SECRET },
      ),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      applied: string[];
      rejected: Array<{ shipId: string; reasons: string[] }>;
    };
    expect(body.applied).toEqual(["gb-r08"]);
    expect(body.rejected).toEqual([
      { shipId: "unknown-ship", reasons: ["unknown_ship"] },
      { shipId: "gb-r08", reasons: ["unverified_source"] },
    ]);
    expect(state.upserts).toHaveLength(1);
  });

  it("D1에 더 새로운 기록이 있으면 older_than_existing으로 거부한다", async () => {
    state.rows = [{ shipId: "gb-r08", asOf: "2026-12-25" }];
    const { POST } = await loadRoute();
    const res = await POST(makeRequest({ updates: [VALID_UPDATE] }, { token: SECRET }));
    expect(res.status).toBe(422);
    const body = (await res.json()) as {
      rejected: Array<{ shipId: string; reasons: string[] }>;
    };
    expect(body.rejected[0]?.reasons).toContain("older_than_existing");
    expect(state.upserts).toHaveLength(0);
  });

  it("D1 미연결이면 503 dbUnavailable로 답한다", async () => {
    state.failSelect = true;
    const { POST } = await loadRoute();
    const res = await POST(makeRequest({ updates: [VALID_UPDATE] }, { token: SECRET }));
    expect(res.status).toBe(503);
    const body = (await res.json()) as { dbUnavailable: boolean };
    expect(body.dbUnavailable).toBe(true);
  });

  it("빈 본문·잘못된 JSON은 400으로 거부한다", async () => {
    const { POST } = await loadRoute();
    const empty = await POST(makeRequest({ updates: [] }, { token: SECRET }));
    expect(empty.status).toBe(400);

    const bad = await POST(
      new Request("http://localhost/api/naval-positions/update", {
        method: "POST",
        headers: { authorization: `Bearer ${SECRET}`, "content-type": "application/json" },
        body: "{not-json",
      }),
    );
    expect(bad.status).toBe(400);
  });
});
