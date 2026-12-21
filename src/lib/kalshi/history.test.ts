import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetKalshiHistoryStateForTests,
  buildKalshiHistoryPayload,
  isKalshiInterval,
  kalshiCandlesticksUrl,
  loadKalshiHistory,
  normalizeKalshiSeries,
  normalizeKalshiTicker,
  parseKalshiCandlesticks,
} from "@/lib/kalshi/history";

/**
 * Kalshi 캔들 응답 읽기 — 실제 체결 종가(price.close_dollars)만 점이 된다.
 * 거래가 없어 종가가 없는 캔들, 0~1 밖 값, 깨진 시각은 점으로 만들지 않는다.
 */

const DAY = 86_400;
const T0 = Math.floor(Date.parse("2026-12-01T00:00:00Z") / 1000);

function candle(ts: number, close: string | number | undefined | null, extra: Record<string, unknown> = {}) {
  return {
    end_period_ts: ts,
    open_interest_fp: "100.00",
    volume_fp: close == null ? "0.00" : "120.50",
    price: close == null ? {} : { close_dollars: close, high_dollars: close, low_dollars: close },
    ...extra,
  };
}

describe("parseKalshiCandlesticks", () => {
  it("실제 체결 종가가 있는 캔들만 시간 오름차순 점으로 만든다", () => {
    const json = {
      candlesticks: [
        candle(T0 + 2 * DAY, "0.9900"),
        candle(T0, "0.9500"),
        candle(T0 + DAY, undefined), // 거래 없음 — 점을 만들지 않는다
        candle(T0 + 3 * DAY, "1.2000"), // 0~1 밖 — 버린다
        candle(T0 + 4 * DAY, ""), // 빈 값 — 버린다
        candle(T0 + 5 * DAY, 0.5), // 숫자도 받는다
        candle(T0 + DAY, "0.9600"), // 같은 시각 중복 — 마지막 값 하나
      ],
    };
    expect(parseKalshiCandlesticks(json)).toEqual([
      { t: T0, p: 0.95 },
      { t: T0 + DAY, p: 0.96 },
      { t: T0 + 2 * DAY, p: 0.99 },
      { t: T0 + 5 * DAY, p: 0.5 },
    ]);
  });

  it("이상한 응답은 빈 배열 — 값을 지어내지 않는다", () => {
    expect(parseKalshiCandlesticks(null)).toEqual([]);
    expect(parseKalshiCandlesticks({})).toEqual([]);
    expect(parseKalshiCandlesticks({ candlesticks: "nope" })).toEqual([]);
    expect(parseKalshiCandlesticks({ candlesticks: [null, 3, { end_period_ts: "x", price: { close_dollars: "0.4" } }] })).toEqual([]);
  });

  it("maxPoints를 주면 최근 점부터 남긴다", () => {
    const json = {
      candlesticks: [
        candle(T0, "0.1"),
        candle(T0 + DAY, "0.2"),
        candle(T0 + 2 * DAY, "0.3"),
        candle(T0 + 3 * DAY, "0.4"),
      ],
    };
    expect(parseKalshiCandlesticks(json, 2)).toEqual([
      { t: T0 + 2 * DAY, p: 0.3 },
      { t: T0 + 3 * DAY, p: 0.4 },
    ]);
  });
});

describe("티커·시리즈·간격 검증", () => {
  it("티커는 대문자로 다듬고 경로 조각·이상한 문자는 거른다", () => {
    expect(normalizeKalshiTicker(" kxhormuzweekly-26dec20-t5 ")).toBe("KXHORMUZWEEKLY-26DEC20-T5");
    expect(normalizeKalshiTicker("")).toBeNull();
    expect(normalizeKalshiTicker("KX/../../admin")).toBeNull();
    expect(normalizeKalshiTicker("KX TRUMP")).toBeNull();
  });

  it("시리즈 코드가 없으면 마켓 티커의 첫 조각에서 뽑는다", () => {
    expect(normalizeKalshiSeries(null, "KXHORMUZWEEKLY-26DEC20-T5")).toBe("KXHORMUZWEEKLY");
    expect(normalizeKalshiSeries("kxcustom", "KXTEST-27")).toBe("KXCUSTOM");
    expect(normalizeKalshiSeries("bad/series", "KXTEST-27")).toBeNull();
  });

  it("간격은 1d·1w·1m만 받는다", () => {
    expect(isKalshiInterval("1d")).toBe(true);
    expect(isKalshiInterval("1w")).toBe(true);
    expect(isKalshiInterval("1m")).toBe(true);
    expect(isKalshiInterval("5y")).toBe(false);
    expect(isKalshiInterval(null)).toBe(false);
  });

  it("요청 주소는 시리즈·마켓 경로와 start_ts·end_ts·period_interval을 담는다", () => {
    const url = kalshiCandlesticksUrl("KXTRUMPRESIGN", "KXTRUMPRESIGN", "1m", T0);
    expect(url).toContain("https://api.elections.kalshi.com/trade-api/v2/series/KXTRUMPRESIGN/markets/KXTRUMPRESIGN/candlesticks?");
    const params = new URL(url).searchParams;
    expect(params.get("period_interval")).toBe("1440");
    expect(Number(params.get("end_ts"))).toBe(T0);
    expect(Number(params.get("start_ts"))).toBe(T0 - 30 * DAY);

    const hourUrl = kalshiCandlesticksUrl("KXTRUMPRESIGN", "KXTRUMPRESIGN", "1d", T0);
    expect(new URL(hourUrl).searchParams.get("period_interval")).toBe("60");
  });
});

describe("buildKalshiHistoryPayload", () => {
  it("점이 2개 이상이면 ok:true", () => {
    const raw = { candlesticks: [candle(T0, "0.4"), candle(T0 + DAY, "0.5")] };
    const payload = buildKalshiHistoryPayload({
      ticker: "KXTEST",
      seriesTicker: "KXTEST",
      interval: "1m",
      raw,
      source: "live",
      fetchedAt: "2026-12-21T00:00:00.000Z",
    });
    expect(payload.ok).toBe(true);
    expect(payload.pointCount).toBe(2);
    expect(payload.points).toEqual([
      { t: T0, p: 0.4 },
      { t: T0 + DAY, p: 0.5 },
    ]);
    expect(payload.notes).toEqual([]);
  });

  it("점이 1개 이하면 ok:false — 스파크라인을 그리지 않는다고 적는다", () => {
    const raw = { candlesticks: [candle(T0, "0.4"), candle(T0 + DAY, undefined)] };
    const payload = buildKalshiHistoryPayload({
      ticker: "KXTEST",
      seriesTicker: "KXTEST",
      interval: "1m",
      raw,
      source: "live",
    });
    expect(payload.ok).toBe(false);
    expect(payload.points).toEqual([{ t: T0, p: 0.4 }]);
    expect(payload.notes.join(" ")).toContain("2점 미만");
  });

  it("응답이 아예 없으면 error와 함께 빈 점을 돌려준다", () => {
    const payload = buildKalshiHistoryPayload({
      ticker: "KXTEST",
      seriesTicker: "KXTEST",
      interval: "1m",
      raw: null,
      source: "error",
      error: "history_unavailable",
    });
    expect(payload.ok).toBe(false);
    expect(payload.points).toEqual([]);
    expect(payload.error).toBe("history_unavailable");
  });
});

describe("loadKalshiHistory", () => {
  beforeEach(() => {
    __resetKalshiHistoryStateForTests();
  });
  afterEach(() => {
    __resetKalshiHistoryStateForTests();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function okJson() {
    return {
      ticker: "KXTEST-27",
      candlesticks: [candle(T0, "0.30"), candle(T0 + DAY, "0.34"), candle(T0 + 2 * DAY, "0.41")],
    };
  }

  it("처음에는 live로 받고, 다시 부르면 캐시를 쓴다", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(okJson()), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const first = await loadKalshiHistory({ ticker: "KXTEST-27", seriesTicker: "KXTEST", interval: "1m" });
    expect(first.source).toBe("live");
    expect(first.ok).toBe(true);
    expect(first.points.length).toBe(3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calledUrl = String((fetchMock.mock.calls[0] as unknown[])[0]);
    expect(calledUrl).toContain("/trade-api/v2/series/KXTEST/markets/KXTEST-27/candlesticks?");

    const second = await loadKalshiHistory({ ticker: "KXTEST-27", seriesTicker: "KXTEST", interval: "1m" });
    expect(second.source).toBe("cache");
    expect(second.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(second.fetchedAt).toBe(first.fetchedAt);
  });

  it("동시에 같은 티커를 물어도 상류 호출은 한 번만 나간다", async () => {
    const fetchMock = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return new Response(JSON.stringify(okJson()), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const [a, b] = await Promise.all([
      loadKalshiHistory({ ticker: "KXTEST-27", seriesTicker: "KXTEST", interval: "1m" }),
      loadKalshiHistory({ ticker: "KXTEST-27", seriesTicker: "KXTEST", interval: "1m" }),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
  });

  it("상류가 죽으면 마지막 정상 응답을 stale로 돌려주고, 없으면 error로 답한다", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(okJson()), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const live = await loadKalshiHistory({ ticker: "KXTEST-27", seriesTicker: "KXTEST", interval: "1m" });
    expect(live.source).toBe("live");

    // 캐시(10분)만 지났다고 보고 시계를 앞으로 돌린 뒤 상류 실패를 만든다
    const realNow = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(realNow + 11 * 60_000);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    const stale = await loadKalshiHistory({ ticker: "KXTEST-27", seriesTicker: "KXTEST", interval: "1m" });
    expect(stale.source).toBe("stale");
    expect(stale.ok).toBe(true);
    expect(stale.fetchedAt).toBe(live.fetchedAt);
    expect(stale.notes.join(" ")).toContain("마지막으로 받아 둔");

    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    const none = await loadKalshiHistory({ ticker: "KXOTHER-27", seriesTicker: "KXOTHER", interval: "1m" });
    expect(none.source).toBe("error");
    expect(none.ok).toBe(false);
    expect(none.error).toBe("history_unavailable");
  });
});
