import { describe, expect, it } from "vitest";
import {
  buildEnergyAnomalyBaselines,
  computeFacilityDailyMaxFrp,
  thermalBaselineMetric,
  thermalBaselineRowsFromMaxFrp,
  ENERGY_THERMAL_BASELINE_PREFIX,
} from "@/lib/energyBaseline";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import { formatBaselineChip } from "@/lib/signalBaseline";

const ZAP = { id: "zaporizhzhia-npp", nameKo: "자포리자 원전", nameEn: "Zaporizhzhia NPP", type: "nuclear", countryCode: "UA", lat: 47.512, lng: 34.585 } as const;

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

function seismic(): EnergyAnomaly {
  return {
    ...thermal(),
    id: "seismic:q1:zaporizhzhia-npp",
    kind: "seismic",
    severity: "warning",
    magnitudeOrFrp: 5.2,
  };
}

describe("computeFacilityDailyMaxFrp", () => {
  it("시설 반경 30km 안 그날 최대 FRP를 고른다 — low 신뢰도·반경 밖·frp 없음은 뺀다", () => {
    const byFacility = computeFacilityDailyMaxFrp(
      [
        { lat: 47.515, lng: 34.59, frp: 8, acqDate: "2026-12-18", confidence: "nominal" },
        { lat: 47.52, lng: 34.6, frp: 120, acqDate: "2026-12-18", confidence: "high" },
        { lat: 47.53, lng: 34.61, frp: 500, acqDate: "2026-12-18", confidence: "low" }, // low — 뺀다
        { lat: 47.52, lng: 34.6, frp: 4, acqDate: "2026-12-19", confidence: "nominal" },
        { lat: 10, lng: 10, frp: 999, acqDate: "2026-12-18", confidence: "high" }, // 반경 밖
        { lat: 47.52, lng: 34.6, frp: null, acqDate: "2026-12-18", confidence: "high" },
        { lat: 47.52, lng: 34.6, frp: 50, acqDate: "bad-date", confidence: "high" },
      ],
      [ZAP as never],
    );
    const days = byFacility.get("zaporizhzhia-npp");
    expect(days).toBeTruthy();
    expect(days!.get("2026-12-18")).toBe(120);
    expect(days!.get("2026-12-19")).toBe(4);
    expect(days!.size).toBe(2);
  });

  it("관측이 없는 시설은 항목을 만들지 않는다 — 0MW로 채우지 않는다", () => {
    const byFacility = computeFacilityDailyMaxFrp(
      [{ lat: 10, lng: 10, frp: 50, acqDate: "2026-12-18", confidence: "high" }],
      [ZAP as never],
    );
    expect(byFacility.size).toBe(0);
  });

  it("일별 최대 FRP → signal_baseline_daily 행(metric/day/value)", () => {
    const rows = thermalBaselineRowsFromMaxFrp(new Map([["zaporizhzhia-npp", new Map([["2026-12-18", 12.345]])]]));
    expect(rows).toEqual([
      { metric: `${ENERGY_THERMAL_BASELINE_PREFIX}zaporizhzhia-npp`, day: "2026-12-18", value: 12.3 },
    ]);
    expect(thermalBaselineMetric("zaporizhzhia-npp")).toBe("thermal_frp:zaporizhzhia-npp");
  });
});

describe("buildEnergyAnomalyBaselines", () => {
  const todayUtc = "2026-12-20";
  function pastRows(values: number[]): Array<{ metric: string; day: string; value: number }> {
    return values.map((value, i) => ({
      metric: thermalBaselineMetric("zaporizhzhia-npp"),
      day: `2026-12-${String(10 + i).padStart(2, "0")}`,
      value,
    }));
  }

  it("지난 날 표본이 7개 이상이면 열점 경보에 배수·Z를 붙인다", () => {
    // 평시 플레어 4, 5, 4, 5, 4, 5, 4 → 지금 120MW는 큰 배수
    const [out] = buildEnergyAnomalyBaselines([thermal()], pastRows([4, 5, 4, 5, 4, 5, 4]), {
      todayUtc,
      windowDays: 14,
      minSamples: 7,
    });
    expect(out!.baseline?.status).toBe("ok");
    if (out!.baseline?.status !== "ok") return;
    expect(out!.baseline.multiple).toBeGreaterThan(20);
    expect(out!.baseline.zScore).toBeGreaterThan(3);
    expect(formatBaselineChip(out!.baseline, "ko")).toContain("평시 대비 ×");
    expect(formatBaselineChip(out!.baseline, "ko")).toContain("14일 기준");
  });

  it("오늘 행은 기준선 표본에서 빼고, 표본이 7일 미만이면 기준선 수집 중", () => {
    const rows = [
      ...pastRows([4, 4, 4]),
      { metric: thermalBaselineMetric("zaporizhzhia-npp"), day: todayUtc, value: 999 },
    ];
    const [out] = buildEnergyAnomalyBaselines([thermal()], rows, { todayUtc, windowDays: 14, minSamples: 7 });
    expect(out!.baseline).toMatchObject({ status: "collecting", sampleCount: 3, minSamples: 7 });
    expect(formatBaselineChip(out!.baseline, "ko")).toBe("기준선 수집 중 · 3/7일");
  });

  it("표본이 전혀 없어도 collecting — 숫자를 지어내지 않는다", () => {
    const [out] = buildEnergyAnomalyBaselines([thermal()], [], { todayUtc });
    expect(out!.baseline).toMatchObject({ status: "collecting", sampleCount: 0 });
  });

  it("지진 경보에는 FRP 기준선을 붙이지 않는다", () => {
    const [out] = buildEnergyAnomalyBaselines([seismic()], pastRows([4, 5, 4, 5, 4, 5, 4]), { todayUtc });
    expect(out!.baseline).toBeUndefined();
  });
});
