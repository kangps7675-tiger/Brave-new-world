import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";

/**
 * 적중 기록표 경로 — 저장소를 세워 두고 «무엇을 받고 무엇을 거절하는가»만 본다.
 *
 * 핵심 계약
 *  - 화면이 보낸 판정 글자는 읽지 않는다. 입력(사실)만 저장하고 글자는 서버가 뽑는다.
 *  - 확률·시각이 말이 안 되는 발화는 기록표에 남기지 않는다(통계가 거짓말이 된다).
 *  - 저장소가 없으면 「기록 없음」이 아니라 못 남겼다고 답한다.
 */
const insertSnapshot = vi.fn();
const loadTrackRecord = vi.fn();

vi.mock("@/lib/polymarket/trackRecordStore", () => ({
  insertSnapshot: (...args: unknown[]) => insertSnapshot(...args),
  loadTrackRecord: (...args: unknown[]) => loadTrackRecord(...args),
}));

const NOW = Date.now();

function postBody(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    marketId: "7509985",
    tokenId: "4645435439171825748588228217055815583821771699495274199076521150327512289177",
    conditionId: "0x9a8334049d6ad8b243c54a396c3fbaa85cb4e45ea304c4c446333533b3ed3a22",
    question: "Will the Strait of Hormuz close before January?",
    url: "https://polymarket.com/event/hormuz",
    endDate: null,
    from: 0.21,
    to: 0.264,
    windowMs: 300_000,
    at: NOW - 60_000,
    facts: { hasNews: false, newsAt: null, newsSource: null, pressEmpty: true, whaleUsd: 52_000, whaleAt: new Date(NOW - 240_000).toISOString(), whaleSide: "buy" },
    ...over,
  };
}

function request(body: unknown, method = "POST"): Request {
  return new Request("http://localhost/api/polymarket/track-record", {
    method,
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.9" },
    body: method === "GET" ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  __resetRateLimitBucketsForTests();
  insertSnapshot.mockReset();
  loadTrackRecord.mockReset();
  insertSnapshot.mockResolvedValue({ recorded: true, id: "7509985:1:v1" });
  loadTrackRecord.mockResolvedValue({
    ok: true,
    fetchedAt: new Date(NOW).toISOString(),
    algoVersion: "v1",
    rows: [],
    summary: [],
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/polymarket/track-record", () => {
  it("판정 글자는 보낸 것을 쓰지 않고 입력에서 다시 뽑는다", async () => {
    const { POST } = await import("./route");
    const res = await POST(request(postBody({ verdictKind: "news" })));
    expect(res.status).toBe(201);
    const body = (await res.json()) as { ok: boolean; recorded: boolean; verdictKind: string };
    expect(body.ok).toBe(true);
    expect(body.recorded).toBe(true);
    // 보도 사실이 없으므로 «보도 확인»이 아니라 «큰손 단독»
    expect(body.verdictKind).toBe("whale");
    const saved = insertSnapshot.mock.calls[0]?.[0] as { verdictKind: string; marketId: string; spikeAt: number };
    expect(saved.verdictKind).toBe("whale");
    expect(saved.marketId).toBe("7509985");
  });

  it("같은 발화를 다시 보내면 새로 쌓지 않고 그렇다고 답한다", async () => {
    insertSnapshot.mockResolvedValue({ recorded: false, id: "7509985:1:v1" });
    const { POST } = await import("./route");
    const res = await POST(request(postBody()));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { recorded: boolean }).recorded).toBe(false);
  });

  it("말이 안 되는 값을 거절한다", async () => {
    const { POST } = await import("./route");
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ to: 2 }, "probability"],
      [{ from: 0.21, to: 0.21 }, "delta"],
      [{ at: NOW + 60 * 60_000 }, "time"],
      [{ marketId: "abc" }, "market"],
      [{ question: "" }, "question"],
    ];
    for (const [over, error] of cases) {
      const res = await POST(request(postBody(over)));
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe(error);
    }
    expect(insertSnapshot).not.toHaveBeenCalled();
  });

  it("JSON이 아니면 400", async () => {
    const { POST } = await import("./route");
    const res = await POST(
      new Request("http://localhost/api/polymarket/track-record", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10" },
        body: "{not json",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("저장소가 없으면 못 남겼다고 답한다", async () => {
    const { D1UnavailableError } = await import("@/db");
    insertSnapshot.mockRejectedValue(new D1UnavailableError());
    const { POST } = await import("./route");
    const res = await POST(request(postBody({ marketId: "7509986" })));
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toBe("db_unavailable");
  });
});

describe("GET /api/polymarket/track-record", () => {
  it("저장된 표를 그대로 내려 준다 — 누구에게나 같은 표라 엣지 60초·ETag", async () => {
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/polymarket/track-record?limit=10", { headers: { "x-forwarded-for": "203.0.113.11" } }));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=60");
    const etag = res.headers.get("etag");
    expect(etag).toBeTruthy();
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
    expect(loadTrackRecord).toHaveBeenCalledWith({ limit: 10 });

    // fetchedAt만 새로 붙어도 같은 지문 — If-None-Match가 맞으면 304
    loadTrackRecord.mockResolvedValueOnce({
      ok: true,
      fetchedAt: new Date(NOW + 5_000).toISOString(),
      algoVersion: "v1",
      rows: [],
      summary: [],
    });
    const res304 = await GET(
      new Request("http://localhost/api/polymarket/track-record?limit=10", {
        headers: { "x-forwarded-for": "203.0.113.11", "If-None-Match": etag! },
      }),
    );
    expect(res304.status).toBe(304);
  });

  it("limit이 이상하면 기본값으로 돌린다", async () => {
    const { GET } = await import("./route");
    await GET(new Request("http://localhost/api/polymarket/track-record?limit=9999", { headers: { "x-forwarded-for": "203.0.113.12" } }));
    const arg = loadTrackRecord.mock.calls[0]?.[0] as { limit: number };
    expect(arg.limit).toBeLessThanOrEqual(40);
  });

  it("읽다가 터져도 500 대신 이유를 적어 돌려준다", async () => {
    loadTrackRecord.mockRejectedValue(new Error("boom"));
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/polymarket/track-record", { headers: { "x-forwarded-for": "203.0.113.13" } }));
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toBe("unavailable");
  });
});
