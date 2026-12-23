import { describe, expect, it, vi } from "vitest";
import {
  BGP_COUNTRIES,
  BGP_THRESHOLDS,
  buildBgpCountrySnapshot,
  countryResourceStatsUrl,
  loadBgpRouting,
  parseCountryResourceStats,
  type BgpSeriesPoint,
} from "@/lib/bgpRouting";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-18T17:00:00Z");

const UKRAINE = BGP_COUNTRIES.find((c) => c.code === "UA")!;

/** 최신 관측을 NOW의 정각(17:00:00Z)으로 두고 48시간 시간별 시리즈를 만든다 */
function hourlySeries(
  values: { v4: number; v6: number; asns: number } | ((index: number) => { v4: number; v6: number; asns: number }),
  hours = 48,
): BgpSeriesPoint[] {
  const end = Math.floor(NOW / HOUR) * HOUR;
  const points: BgpSeriesPoint[] = [];
  for (let i = hours - 1; i >= 0; i -= 1) {
    const ms = end - i * HOUR;
    const v = typeof values === "function" ? values(hours - 1 - i) : values;
    points.push({ ms, ...v });
  }
  return points;
}

function statsJson(points: BgpSeriesPoint[]) {
  return {
    data: {
      stats: points.map((p) => ({
        timeline: [{ starttime: new Date(p.ms).toISOString().slice(0, 19), endtime: new Date(p.ms).toISOString().slice(0, 19) }],
        v4_prefixes_ris: p.v4,
        v6_prefixes_ris: p.v6,
        asns_ris: p.asns,
        v4_prefixes_stats: -1,
      })),
    },
  };
}

describe("RIPEstat country-resource-stats 파서", () => {
  it("타임라인 시각을 UTC로 읽어 오름차순으로 돌려준다", () => {
    const points = parseCountryResourceStats({
      data: {
        stats: [
          {
            timeline: [{ starttime: "2026-12-18T15:00:00", endtime: "2026-12-18T15:00:00" }],
            v4_prefixes_ris: 11552,
            v6_prefixes_ris: 936,
            asns_ris: 1407,
          },
          {
            timeline: [{ starttime: "2026-12-18T14:00:00", endtime: "2026-12-18T14:00:00" }],
            v4_prefixes_ris: 11520.5,
            v6_prefixes_ris: 936,
            asns_ris: 1407,
          },
        ],
      },
    });
    expect(points.map((p) => p.v4)).toEqual([11520.5, 11552]);
    expect(points[1]!.ms).toBe(Date.parse("2026-12-18T15:00:00Z"));
  });

  it("값이 비거나 음수인 행은 버린다", () => {
    const points = parseCountryResourceStats({
      data: {
        stats: [
          {
            timeline: [{ starttime: "2026-12-18T15:00:00" }],
            v4_prefixes_ris: -1,
            v6_prefixes_ris: 936,
            asns_ris: 1407,
          },
          {
            timeline: [{ starttime: "2026-12-18T14:00:00" }],
            v4_prefixes_ris: 11552,
            v6_prefixes_ris: 936,
            asns_ris: 1407,
          },
          { timeline: [], v4_prefixes_ris: 1, v6_prefixes_ris: 1, asns_ris: 1 },
        ],
      },
    });
    expect(points).toHaveLength(1);
    expect(points[0]!.v4).toBe(11552);
  });
});

describe("국가 스냅샷", () => {
  it("평시에는 경보가 없다", () => {
    const points = hourlySeries({ v4: 11546, v6: 969, asns: 1406 });
    const snap = buildBgpCountrySnapshot(UKRAINE, points)!;
    expect(snap.code).toBe("UA");
    expect(snap.observedAt).toBe("2026-12-18T17:00:00.000Z");
    expect(snap.v4).toBe(11546);
    expect(snap.stepHours).toBe(1);
    expect(snap.alerts).toEqual([]);
    expect(snap.v4Change24h).toEqual({ delta: 0, pct: 0 });
  });

  it("24시간 프리픽스가 2%·25개 넘게 줄면 prefix-drop", () => {
    const points = hourlySeries((i) => ({
      v4: i < 24 ? 12000 : 11500,
      v6: 969,
      asns: 1406,
    }));
    const snap = buildBgpCountrySnapshot(UKRAINE, points)!;
    expect(snap.v4).toBe(11500);
    expect(snap.v4Change24h!.delta).toBe(-500);
    expect(snap.v4Change24h!.pct).toBeCloseTo(-4.17, 1);
    expect(snap.alerts).toEqual(["prefix-drop"]);
  });

  it("24시간은 그대로인데 직전 관측에서 1%·20개 넘게 줄면 prefix-drop", () => {
    const points = hourlySeries((i) => ({
      v4: i === 47 ? 11500 : 12000,
      v6: 969,
      asns: 1406,
    }));
    // 24시간 전 기준점(인덱스 23)과 최신 값이 우연히 같도록 맞춘다
    points[23] = { ...points[23]!, v4: 11500 };
    const snap = buildBgpCountrySnapshot(UKRAINE, points)!;
    expect(snap.v4Change24h!.delta).toBe(0);
    expect(snap.v4Step!.pct).toBeCloseTo(-4.17, 1);
    expect(snap.alerts).toEqual(["prefix-drop"]);
  });

  it("IPv6 프리픽스는 6%·40개를 넘어야 감소 경보를 단다 — 평시 출렁임(UA -3.8%)은 통과시키지 않는다", () => {
    const mild = hourlySeries((i) => ({
      v4: 11552,
      v6: i < 24 ? 974 : 936,
      asns: 1407,
    }));
    expect(buildBgpCountrySnapshot(UKRAINE, mild)!.alerts).toEqual([]);

    const sharp = hourlySeries((i) => ({
      v4: 11552,
      v6: i < 24 ? 1100 : 936,
      asns: 1407,
    }));
    const snap = buildBgpCountrySnapshot(UKRAINE, sharp)!;
    expect(snap.v6Change24h!.pct).toBeLessThan(-6);
    expect(snap.alerts).toEqual(["prefix-drop"]);
  });

  it("24시간 프리픽스가 5%·25개 넘게 늘면 prefix-surge", () => {
    const points = hourlySeries((i) => ({
      v4: i < 24 ? 800 : 900,
      v6: 969,
      asns: 1406,
    }));
    const snap = buildBgpCountrySnapshot(UKRAINE, points)!;
    expect(snap.alerts).toEqual(["prefix-surge"]);
  });

  it("ASN 수가 2%·5개 넘게 바뀌면 asn-change", () => {
    const points = hourlySeries((i) => ({
      v4: 11546,
      v6: 969,
      asns: i < 24 ? 160 : 140,
    }));
    const snap = buildBgpCountrySnapshot(UKRAINE, points)!;
    expect(snap.asnsChange24h!.delta).toBe(-20);
    expect(snap.alerts).toEqual(["asn-change"]);
  });

  it("빈 시리즈면 null이다", () => {
    expect(buildBgpCountrySnapshot(UKRAINE, [])).toBeNull();
  });
});

describe("loadBgpRouting", () => {
  const OK_POINTS = hourlySeries({ v4: 11546, v6: 969, asns: 1406 });

  function stubFetch(handler?: (url: string) => Response) {
    const fn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (handler) return handler(url);
      return new Response(JSON.stringify(statsJson(OK_POINTS)), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fn);
    return fn;
  }

  it("여섯 국가가 답하면 ok:true와 국가별 스냅샷을 준다", async () => {
    const fn = stubFetch();
    const payload = await loadBgpRouting({ nowMs: NOW });
    expect(payload.ok).toBe(true);
    expect(payload.countries.map((c) => c.code)).toEqual(["UA", "IR", "TW", "IL", "RU", "PS"]);
    expect(payload.failures).toEqual([]);
    expect(payload.alertCount).toBe(0);
    expect(payload.attribution).toBe("RIPE NCC (RIPEstat)");
    expect(payload.thresholds).toEqual(BGP_THRESHOLDS);
    expect(fn).toHaveBeenCalledTimes(6);
    const calledUrls = fn.mock.calls.map((call) => String(call[0]));
    for (const url of calledUrls) {
      expect(url).toContain("country-resource-stats");
      expect(url).toContain("resolution=1h");
      expect(url).toContain("starttime=");
    }
    vi.unstubAllGlobals();
  });

  it("한 국가가 실패하면 나머지를 싣고 failures에 남긴다", async () => {
    stubFetch((url) => {
      if (url.includes("resource=TW")) return new Response("err", { status: 502 });
      return new Response(JSON.stringify(statsJson(OK_POINTS)), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    const payload = await loadBgpRouting({ nowMs: NOW });
    expect(payload.ok).toBe(true);
    expect(payload.countries).toHaveLength(5);
    expect(payload.failures).toEqual([{ code: "TW", error: "upstream_http_502" }]);
    vi.unstubAllGlobals();
  });

  it("여섯 나라 모두 실패하면 ok:false와 빈 countries를 준다", async () => {
    stubFetch(() => {
      throw new Error("network down");
    });
    const payload = await loadBgpRouting({ nowMs: NOW });
    expect(payload.ok).toBe(false);
    expect(payload.countries).toEqual([]);
    expect(payload.failures).toHaveLength(6);
    expect(payload.error).toBe("network down");
    vi.unstubAllGlobals();
  });

  it("경보가 있는 국가는 alertCount에 섞인다", async () => {
    const dropped = hourlySeries((i) => ({ v4: i < 24 ? 12000 : 11500, v6: 969, asns: 1406 }));
    stubFetch((url) => {
      const body = url.includes("resource=IR") ? statsJson(dropped) : statsJson(OK_POINTS);
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    const payload = await loadBgpRouting({ nowMs: NOW });
    expect(payload.alertCount).toBe(1);
    expect(payload.countries.find((c) => c.code === "IR")!.alerts).toEqual(["prefix-drop"]);
    vi.unstubAllGlobals();
  });
});

describe("URL", () => {
  it("국가별 country-resource-stats 주소를 만든다", () => {
    expect(countryResourceStatsUrl("UA")).toBe(
      "https://stat.ripe.net/data/country-resource-stats/data.json?resource=UA&resolution=1h",
    );
  });
});
