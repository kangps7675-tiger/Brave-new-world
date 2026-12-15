import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateCheckpoint, resetTrackRecordAttempts } from "@/lib/polymarket/trackRecordStore";

/**
 * 체크포인트 채점이 값을 어떻게 다루는지 — 거짓 적중을 만들지 않는 조건.
 *
 * 이 표의 값어치는 «적중률»이 아니라 «안 지어냈다»에 있다. 그래서 여기서 고정하는 것은
 * 셋이다. ① 값을 못 받으면 아무것도 저장하지 않는다(다음에 다시), ② 그 시각 점이 없으면
 * 미확인으로 남긴다(0이나 적중이 아니다), ③ 마감은 gamma가 확정했을 때만 적는다.
 */

const NOW = Date.parse("2026-12-15T09:00:00.000Z");
const SPIKE_AT = Math.round(NOW / 1000) - 25 * 3_600;

function row(over: Record<string, unknown> = {}) {
  return {
    id: `7509985:${SPIKE_AT}:v1`,
    source: "polymarket-spike",
    marketId: "7509985",
    conditionId: null,
    tokenId: "4645435439171825748588228217055815583821771699495274199076521150327512289177",
    question: "Will the Strait of Hormuz close before January?",
    marketUrl: null,
    endDate: null,
    direction: "spike",
    pFrom: 0.21,
    pTo: 0.264,
    deltaPp: 5.4,
    windowSec: 300,
    spikeAt: SPIKE_AT,
    verdictKind: "whale",
    verdictInputs: "{}",
    algoVersion: "v1",
    createdAt: new Date(NOW).toISOString(),
    ...over,
  } as Parameters<typeof evaluateCheckpoint>[0];
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** data-api는 { data: [{ timestamp, price }] }, gamma는 마켓 한 건 */
function stubFetch(handlers: { prices?: () => Response | Promise<Response>; gamma?: () => Response | Promise<Response> }) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("prices-history")) {
      return handlers.prices ? handlers.prices() : jsonResponse({ data: [] });
    }
    if (url.includes("gamma-api")) {
      return handlers.gamma ? handlers.gamma() : jsonResponse({ closed: false });
    }
    return jsonResponse({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("체크포인트 채점", () => {
  it("그 시각 값이 있으면 남은 비율로 상태를 정한다", async () => {
    const checkpointAt = SPIKE_AT + 24 * 3_600;
    stubFetch({
      prices: () =>
        jsonResponse({
          data: [
            { timestamp: checkpointAt - 600, price: 0.25 },
            { timestamp: checkpointAt - 60, price: 0.26 },
            { timestamp: checkpointAt + 900, price: 0.27 },
          ],
        }),
    });
    const cp = await evaluateCheckpoint(row(), 24, NOW);
    expect(cp).not.toBeNull();
    expect(cp).toMatchObject({ status: "held", source: "data-api", pAt: 0.26, checkpointAt });
    expect(cp?.deltaPp).toBeCloseTo(5, 5);
    expect(cp?.retention).toBeCloseTo(0.926, 3);
  });

  it("되돌린 움직임은 되돌림으로 적는다", async () => {
    const checkpointAt = SPIKE_AT + 24 * 3_600;
    stubFetch({ prices: () => jsonResponse({ data: [{ timestamp: checkpointAt - 120, price: 0.215 }] }) });
    const cp = await evaluateCheckpoint(row(), 24, NOW);
    expect(cp?.status).toBe("reverted");
  });

  it("그 시각 점이 없으면 미확인 — 0으로 채우지 않는다", async () => {
    stubFetch({ prices: () => jsonResponse({ data: [] }), gamma: () => jsonResponse({ closed: false }) });
    const cp = await evaluateCheckpoint(row(), 24, NOW);
    expect(cp).toMatchObject({ status: "unknown", source: "none", pAt: null, note: "no_point" });
  });

  it("응답을 못 받았으면 아무것도 저장하지 않는다 — 다음 요청에서 다시 시도한다", async () => {
    stubFetch({ prices: () => jsonResponse({ error: "boom" }, 500) });
    expect(await evaluateCheckpoint(row(), 24, NOW)).toBeNull();
  });

  it("마감된 마켓은 확정된 결과로만 마감이라 적는다", async () => {
    stubFetch({
      prices: () => jsonResponse({ data: [] }),
      gamma: () => jsonResponse({ closed: true, outcomes: '["Yes","No"]', outcomePrices: '["1","0"]' }),
    });
    const cp = await evaluateCheckpoint(row(), 24, NOW);
    expect(cp).toMatchObject({ status: "resolved", source: "gamma", resolvedOutcome: "yes", pAt: 1 });
  });

  it("닫혔다는 말만 있고 확정이 아니면 마감이라 적지 않는다", async () => {
    stubFetch({
      prices: () => jsonResponse({ data: [{ timestamp: SPIKE_AT + 24 * 3_600 - 60, price: 0.5 }] }),
      gamma: () => jsonResponse({ closed: true, outcomes: '["Yes","No"]', outcomePrices: '["0.5","0.5"]' }),
    });
    const cp = await evaluateCheckpoint(row({ endDate: "2026-12-14T00:00:00.000Z" }), 24, NOW);
    expect(cp?.status).not.toBe("resolved");
    expect(cp?.resolvedOutcome).toBeNull();
  });
});

describe("저장소가 없을 때", () => {
  beforeEach(() => {
    resetTrackRecordAttempts();
  });

  afterEach(() => {
    vi.doUnmock("@/db");
    vi.resetModules();
  });

  it("D1이 없으면 «기록 없음»이 아니라 dbUnavailable로 밝힌다", async () => {
    vi.resetModules();
    vi.doMock("@/db", async (importOriginal) => {
      const original = await importOriginal<typeof import("@/db")>();
      return {
        ...original,
        getDb: vi.fn(async () => {
          throw new original.D1UnavailableError();
        }),
      };
    });
    const store = await import("@/lib/polymarket/trackRecordStore");
    const payload = await store.loadTrackRecord({ now: NOW });
    expect(payload.ok).toBe(false);
    expect(payload.dbUnavailable).toBe(true);
    expect(payload.rows).toEqual([]);
    // 지워진 표를 «적중 0%»로 읽지 않게, 두 시점의 셈은 빈 값으로라도 내려 준다
    expect(payload.summary).toHaveLength(2);
    expect(payload.summary[0]?.overall.decided).toBe(0);
  });
});
