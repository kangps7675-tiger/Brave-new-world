import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_POWER_THRESHOLDS,
  buildDeMarket,
  buildUkMarket,
  elexonMarketIndexUrl,
  loadPowerGrid,
  parseElexonMarketIndex,
  parseSmardIndexTimestamps,
  parseSmardSeries,
  smardChunkUrl,
  smardIndexUrl,
  type PowerPoint,
} from "@/lib/powerGrid";

const DAY = 24 * 60 * 60_000;

function ukRow(
  startTime: string,
  price: number,
  volume: number,
  dataProvider = "APXMIDP",
  settlementPeriod = 1,
) {
  return {
    startTime,
    dataProvider,
    settlementDate: startTime.slice(0, 10),
    settlementPeriod,
    price,
    volume,
  };
}

/** 30분 간격 26시간 시리즈. `override`에 적은 시각의 가격만 바꾼다 */
function ukSeries(nowIso: string, basePrice = 150, override: Record<string, number> = {}): PowerPoint[] {
  const now = Date.parse(nowIso);
  const end = Math.floor(now / 1_800_000) * 1_800_000 - 1_800_000; // 직전 반시간 정산 시각
  const rows = [];
  for (let ms = end - 25 * 3_600_000; ms <= end; ms += 1_800_000) {
    const iso = new Date(ms).toISOString().replace(".000Z", "Z");
    rows.push(ukRow(iso, override[iso] ?? basePrice, 4_000));
  }
  return parseElexonMarketIndex({ data: rows });
}

function smardSeries(fromIso: string, hours: number, price: number | ((index: number) => number)): PowerPoint[] {
  const start = Date.parse(fromIso);
  const series: [number, number | null][] = [];
  for (let i = 0; i < hours; i += 1) {
    const ms = start + i * 3_600_000;
    series.push([ms, typeof price === "function" ? price(i) : price]);
  }
  return parseSmardSeries({ series });
}

describe("Elexon 시장지수 파서", () => {
  it("같은 시각의 두 제공자 가운데 거래량이 큰 행만 남긴다", () => {
    const rows = parseElexonMarketIndex({
      data: [
        ukRow("2026-12-18T16:30:00Z", 160.79, 4_403.35, "APXMIDP", 34),
        ukRow("2026-12-18T16:30:00Z", 0, 0, "N2EXMIDP", 34),
        ukRow("2026-12-18T16:00:00Z", 154.82, 4_001.75, "APXMIDP", 33),
        ukRow("2026-12-18T16:00:00Z", 0, 0, "N2EXMIDP", 33),
      ],
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]!.ms).toBe(Date.parse("2026-12-18T16:00:00Z"));
    expect(rows[1]!.price).toBe(160.79);
    expect(rows[1]!.periodLabel).toBe("Settlement period 34");
  });

  it("가격 0·거래량 0인 빈 자리 행은 버린다 — 아직 발표되지 않은 정산기간", () => {
    const rows = parseElexonMarketIndex({
      data: [
        ukRow("2026-12-18T16:30:00Z", 160.79, 4_403.35, "APXMIDP", 34),
        ukRow("2026-12-18T16:30:00Z", 0, 0, "N2EXMIDP", 34),
        ukRow("2026-12-18T17:00:00Z", 0, 0, "N2EXMIDP", 35),
      ],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.price).toBe(160.79);
    expect(rows[0]!.periodLabel).toBe("Settlement period 34");
  });

  it("가격이 없는 행은 버리고 시각 오름차순으로 정렬한다", () => {
    const rows = parseElexonMarketIndex({
      data: [
        ukRow("2026-12-18T16:30:00Z", 160.79, 4_403.35),
        { startTime: "2026-12-18T16:00:00Z", price: null, volume: 10 },
        { startTime: "bad", price: 10, volume: 10 },
        ukRow("2026-12-18T15:30:00Z", 159.31, 3_372.1),
      ],
    });
    expect(rows.map((r) => r.price)).toEqual([159.31, 160.79]);
  });
});

describe("SMARD 파서", () => {
  it("index_hour의 timestamps를 숫자로 읽어 오름차순으로 돌려준다", () => {
    expect(parseSmardIndexTimestamps({ timestamps: [1797202800000, 1795993200000, 1796598000000] })).toEqual([
      1795993200000, 1796598000000, 1797202800000,
    ]);
    expect(parseSmardIndexTimestamps({ timestamps: "nope" })).toEqual([]);
  });

  it("series의 null 값은 빼고 [ms, price]만 남긴다", () => {
    const points = parseSmardSeries({
      series: [
        [1797206400000, 168.19],
        [1797202800000, 172.41],
        [1797210000000, null],
        [1797213600000, 157.29],
      ],
    });
    expect(points.map((p) => p.price)).toEqual([172.41, 168.19, 157.29]);
  });
});

describe("영국 시장 스냅샷", () => {
  const nowIso = "2026-12-18T17:00:00Z";

  it("최신 정산기간 가격·24시간 변동·고저를 계산한다", () => {
    const points = ukSeries(nowIso, 150, {
      "2026-12-17T16:30:00Z": 140,
      "2026-12-18T16:30:00Z": 160.79,
      "2026-12-18T10:00:00Z": 129.86,
      "2026-12-18T12:00:00Z": 166.58,
    });
    const market = buildUkMarket(points, DEFAULT_POWER_THRESHOLDS);
    expect(market).not.toBeNull();
    expect(market!.id).toBe("uk");
    expect(market!.price).toBe(160.79);
    expect(market!.unit).toBe("£/MWh");
    expect(market!.observedAt).toBe("2026-12-18T16:30:00.000Z");
    expect(market!.change24h).toBeCloseTo(20.79, 2);
    expect(market!.change24hPct).toBeCloseTo(14.85, 1);
    expect(market!.high24h).toBe(166.58);
    expect(market!.low24h).toBe(129.86);
    expect(market!.alerts).toEqual(["spike"]);
  });

  it("마이너스 가격과 24시간 급변을 경보로 단다", () => {
    const points = ukSeries(nowIso, 160, {
      "2026-12-17T16:30:00Z": 120,
      "2026-12-18T16:30:00Z": -4.5,
    });
    const market = buildUkMarket(points, DEFAULT_POWER_THRESHOLDS)!;
    expect(market.alerts).toContain("negative");
    expect(market.alerts).toContain("jump");
    expect(market.alerts).not.toContain("spike");
  });

  it("빈 시리즈면 null이다", () => {
    expect(buildUkMarket([], DEFAULT_POWER_THRESHOLDS)).toBeNull();
  });
});

describe("독일 SMARD 스냅샷", () => {
  it("지금 시각 이전의 마지막 시간대를 고르고 미래 값은 쓰지 않는다", () => {
    // 2026-12-16 00:00Z부터 120시간 (12-21 00:00Z까지)
    const from = "2026-12-16T00:00:00Z";
    const points = smardSeries(from, 120, (i) => {
      const ts = Date.parse(from) + i * 3_600_000;
      if (ts === Date.parse("2026-12-18T17:00:00Z")) return 183.32;
      if (ts === Date.parse("2026-12-17T17:00:00Z")) return 218.94;
      if (ts === Date.parse("2026-12-18T12:00:00Z")) return 132.61;
      if (ts === Date.parse("2026-12-18T15:00:00Z")) return 187.21;
      if (ts > Date.parse("2026-12-18T17:00:00Z")) return 999; // 다음 날 값 — 고저에 끼면 안 된다
      return 160;
    });
    const nowMs = Date.parse("2026-12-18T17:02:00Z");
    const market = buildDeMarket(points, nowMs, DEFAULT_POWER_THRESHOLDS)!;
    expect(market).not.toBeNull();
    expect(market.id).toBe("de");
    expect(market.price).toBe(183.32);
    expect(market.unit).toBe("€/MWh");
    expect(market.observedAt).toBe("2026-12-18T17:00:00.000Z");
    expect(market.periodLabel).toBe("18:00 Berlin");
    expect(market.change24h).toBeCloseTo(-35.62, 2);
    expect(market.change24hPct).toBeCloseTo(-16.27, 1);
    expect(market.high24h).toBe(218.94);
    expect(market.low24h).toBe(132.61);
    expect(market.alerts).toEqual(["spike"]);
  });

  it("음수 가격이면 negative 경보를 단다", () => {
    const points = smardSeries("2026-12-18T10:00:00Z", 10, -12.5);
    const market = buildDeMarket(points, Date.parse("2026-12-18T15:00:00Z"), DEFAULT_POWER_THRESHOLDS)!;
    expect(market.price).toBe(-12.5);
    expect(market.alerts).toContain("negative");
  });

  it("빈 시리즈면 null이다", () => {
    expect(buildDeMarket([], Date.parse("2026-12-18T17:00:00Z"), DEFAULT_POWER_THRESHOLDS)).toBeNull();
  });
});

describe("URL 생성", () => {
  it("Elexon 창은 from·to를 UTC ISO로 적는다", () => {
    const url = elexonMarketIndexUrl(Date.parse("2026-12-17T15:00:00Z"), Date.parse("2026-12-18T17:00:00Z"));
    expect(url).toBe(
      "https://data.elexon.co.uk/bmrs/api/v1/balancing/pricing/market-index?from=2026-12-17T15%3A00%3A00Z&to=2026-12-18T17%3A00%3A00Z",
    );
  });

  it("SMARD 묶음 주소는 4169_DE_hour_<시각>.json이다", () => {
    expect(smardIndexUrl()).toBe("https://www.smard.de/app/chart_data/4169/DE/index_hour.json");
    expect(smardChunkUrl(1797202800000)).toBe(
      "https://www.smard.de/app/chart_data/4169/DE/4169_DE_hour_1797202800000.json",
    );
  });
});

describe("loadPowerGrid", () => {
  const nowMs = Date.parse("2026-12-18T17:00:00Z");

  const ELEXON_BODY = {
    data: [
      ukRow("2026-12-17T16:30:00Z", 163.58, 3_533.8, "APXMIDP", 34),
      ukRow("2026-12-18T16:30:00Z", 160.79, 4_403.35, "APXMIDP", 34),
      ukRow("2026-12-18T16:30:00Z", 0, 0, "N2EXMIDP", 34),
    ],
  };

  function smardBody(price = 183.32) {
    const start = Date.parse("2026-12-17T00:00:00Z");
    const series: [number, number | null][] = [];
    for (let i = 0; i < 48; i += 1) {
      const ms = start + i * 3_600_000;
      series.push([ms, ms === Date.parse("2026-12-18T17:00:00Z") ? price : 160]);
    }
    return { series };
  }

  function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }

  function stubFetch(handlers: {
    elexon?: () => Response | Promise<Response>;
    smardIndex?: () => Response | Promise<Response>;
    smardChunk?: () => Response | Promise<Response>;
  }) {
    const fn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("https://data.elexon.co.uk/bmrs/api/v1/balancing/pricing/market-index")) {
        return handlers.elexon ? handlers.elexon() : jsonResponse(ELEXON_BODY);
      }
      if (url.endsWith("/chart_data/4169/DE/index_hour.json")) {
        return handlers.smardIndex ? handlers.smardIndex() : jsonResponse({ timestamps: [1797202800000] });
      }
      if (url.includes("/chart_data/4169/DE/4169_DE_hour_1797202800000.json")) {
        return handlers.smardChunk ? handlers.smardChunk() : jsonResponse(smardBody());
      }
      return new Response("not found", { status: 404 });
    });
    vi.stubGlobal("fetch", fn);
    return fn;
  }

  it("두 시장이 답하면 ok:true와 영국·독일 가격을 준다", async () => {
    const fn = stubFetch({});
    const payload = await loadPowerGrid({ nowMs });
    expect(payload.ok).toBe(true);
    expect(payload.markets.map((m) => m.id)).toEqual(["uk", "de"]);
    expect(payload.markets[0]!.price).toBe(160.79);
    expect(payload.markets[1]!.price).toBe(183.32);
    expect(payload.failures).toEqual([]);
    expect(payload.thresholds).toEqual(DEFAULT_POWER_THRESHOLDS);
    expect(fn).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("영국이 500이면 독일만 싣고 실패를 남긴다", async () => {
    stubFetch({ elexon: () => new Response("err", { status: 500 }) });
    const payload = await loadPowerGrid({ nowMs });
    expect(payload.ok).toBe(true);
    expect(payload.markets.map((m) => m.id)).toEqual(["de"]);
    expect(payload.failures).toEqual([{ id: "uk", error: "upstream_http_500" }]);
    expect(payload.error).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it("둘 다 실패하면 ok:false와 빈 markets를 준다 — 가격을 지어내지 않는다", async () => {
    stubFetch({
      elexon: () => {
        throw new Error("network down");
      },
      smardIndex: () => new Response("err", { status: 503 }),
    });
    const payload = await loadPowerGrid({ nowMs });
    expect(payload.ok).toBe(false);
    expect(payload.markets).toEqual([]);
    expect(payload.failures.map((f) => f.id).sort()).toEqual(["de", "uk"]);
    expect(payload.error).toBeDefined();
    vi.unstubAllGlobals();
  });

  it("SMARD 묶음이 비면 독일 시장은 실패로 남는다", async () => {
    stubFetch({ smardChunk: () => jsonResponse({ series: [] }) });
    const payload = await loadPowerGrid({ nowMs });
    expect(payload.markets.map((m) => m.id)).toEqual(["uk"]);
    expect(payload.failures).toEqual([{ id: "de", error: "empty_series" }]);
    vi.unstubAllGlobals();
  });

  it("기준값을 넘겨 받으면 그 값으로 경보를 계산한다", async () => {
    stubFetch({});
    const payload = await loadPowerGrid({ nowMs, thresholds: { ukSpikeGbp: 200, deSpikeEur: 200 } });
    expect(payload.markets.find((m) => m.id === "uk")!.alerts).not.toContain("spike");
    expect(payload.markets.find((m) => m.id === "de")!.alerts).not.toContain("spike");
    expect(payload.thresholds.ukSpikeGbp).toBe(200);
    vi.unstubAllGlobals();
  });
});
