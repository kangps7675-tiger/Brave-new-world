import { describe, expect, it } from "vitest";
import { attachEnergyAnomalyBaselines, shiftUtcDay, utcDayOf } from "@/lib/signalBaselineStore";
import { thermalBaselineMetric } from "@/lib/energyBaseline";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";

const NOW = Date.parse("2026-12-20T09:00:00Z");

function thermal(over: Partial<EnergyAnomaly> = {}): EnergyAnomaly {
  return {
    id: "thermal:zaporizhzhia-npp:firms-1",
    kind: "thermal",
    facilityId: "zaporizhzhia-npp",
    facilityName: "Zaporizhzhia NPP",
    facilityNameKo: "자포리자 원전",
    facilityType: "nuclear",
    countryCode: "UA",
    severity: "critical",
    magnitudeOrFrp: 120,
    distanceKm: 0.5,
    lat: 47.512,
    lng: 34.585,
    eventLat: 47.515,
    eventLng: 34.59,
    occurredAt: "2026-12-19T23:10:00.000Z",
    sourceUrl: "https://firms.modaps.eosdis.nasa.gov/map/",
    ...over,
  };
}

describe("utcDayOf · shiftUtcDay", () => {
  it("UTC 날짜와 이동을 문자열 그대로 계산한다", () => {
    expect(utcDayOf(NOW)).toBe("2026-12-20");
    expect(shiftUtcDay("2026-12-20", -14)).toBe("2026-12-06");
    expect(shiftUtcDay("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftUtcDay("bad", 3)).toBe("bad");
  });
});

describe("attachEnergyAnomalyBaselines", () => {
  it("D1 행을 읽어 열점 경보에 평시 대비 배수를 붙인다", async () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({
      metric: thermalBaselineMetric("zaporizhzhia-npp"),
      day: `2026-12-${String(10 + i)}`,
      value: 4 + (i % 2),
    }));
    const seen: string[] = [];
    const [out] = await attachEnergyAnomalyBaselines([thermal()], {
      nowMs: NOW,
      loadRows: async (metrics, todayUtc, windowDays) => {
        seen.push(todayUtc, String(windowDays), metrics.join(","));
        return rows;
      },
    });
    expect(seen).toEqual(["2026-12-20", "14", "thermal_frp:zaporizhzhia-npp"]);
    expect(out!.baseline?.status).toBe("ok");
    if (out!.baseline?.status !== "ok") return;
    expect(out!.baseline.multiple).toBeGreaterThan(20);
    expect(out!.baseline.windowDays).toBe(14);
  });

  it("D1을 못 읽으면(loadRows null) baseline을 null로 두고 지어내지 않는다", async () => {
    const [out] = await attachEnergyAnomalyBaselines([thermal()], {
      nowMs: NOW,
      loadRows: async () => null,
    });
    expect(out!.baseline).toBeNull();
  });

  it("지진 경보만 있으면 D1을 읽지 않고 그대로 돌려준다", async () => {
    let called = false;
    const quake = thermal({ kind: "seismic", id: "seismic:q1:zaporizhzhia-npp" });
    const [out] = await attachEnergyAnomalyBaselines([quake], {
      nowMs: NOW,
      loadRows: async () => {
        called = true;
        return [];
      },
    });
    expect(called).toBe(false);
    expect(out!.baseline).toBeUndefined();
  });
});
