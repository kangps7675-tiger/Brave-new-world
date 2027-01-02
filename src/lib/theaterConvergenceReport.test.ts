import { describe, expect, it } from "vitest";
import type { FlashAlert } from "@/lib/flashAlert";
import {
  convergenceAlertReportFromFlash,
  convergenceAlertReportsFromFlashes,
} from "./theaterConvergenceReport";

/**
 * 전선 수렴 Flash → 채점 서버 보고.
 *  - 실제로 울린 Flash 에서 화약고 id·시각·축 라벨만 뽑는다(좌표는 서버가 채운다).
 */

function convergenceFlash(over: Partial<FlashAlert> = {}): FlashAlert {
  return {
    id: "flash-1",
    kind: "breaking",
    title: "[대만해협 · 수렴 경보] 3개 독립 축 동시 이상",
    source: "CrossCheckGlobe 수렴 레이더",
    category: "convergence",
    market: null,
    macro: null,
    marketSurge: null,
    lat: 24.5,
    lng: 119.5,
    at: Date.parse("2026-12-26T12:00:00Z"),
    theaterConvergence: {
      flashpointId: "fp-taiwan-strait",
      flashpointNameKo: "대만해협",
      flashpointNameEn: "Taiwan Strait",
      tier: "elevated",
      axisCount: 3,
      axisLabelsKo: ["항공·해상", "예측시장", "공식발표"],
      axisLabelsEn: ["Air·sea", "Prediction market", "Official"],
      titleKo: "[대만해협 · 수렴 경보]",
      titleEn: "[Taiwan Strait · convergence]",
      factKo: "3개 독립 축이 같은 시점에 활성",
      factEn: "3 independent axes active",
    },
    ...over,
  } as FlashAlert;
}

describe("convergenceAlertReportFromFlash", () => {
  it("수렴 Flash 를 발화 보고로 바꾼다 — 화약고 id · 울린 시각 · tier · 축", () => {
    const body = convergenceAlertReportFromFlash(convergenceFlash(), 0);
    expect(body).toEqual({
      flashpointId: "fp-taiwan-strait",
      triggeredAt: Date.parse("2026-12-26T12:00:00Z"),
      tier: "elevated",
      axisCount: 3,
      axes: ["항공·해상", "예측시장", "공식발표"],
    });
  });

  it("수렴 경보가 아니면 null", () => {
    expect(convergenceAlertReportFromFlash({ theaterConvergence: null, at: 1 }, 0)).toBeNull();
    expect(convergenceAlertReportFromFlash({ theaterConvergence: undefined as never, at: 1 }, 0)).toBeNull();
  });

  it("축이 3개 미만이면 보고하지 않는다", () => {
    const alert = convergenceFlash();
    const broken = { ...alert, theaterConvergence: { ...alert.theaterConvergence!, axisCount: 2 } };
    expect(convergenceAlertReportFromFlash(broken, 0)).toBeNull();
  });
});

describe("convergenceAlertReportsFromFlashes", () => {
  it("수렴 경보만 기록 형식으로 바꾼다", () => {
    expect(convergenceAlertReportsFromFlashes([convergenceFlash()], 0)).toHaveLength(1);
    expect(
      convergenceAlertReportsFromFlashes([{ ...convergenceFlash(), theaterConvergence: null } as FlashAlert], 0),
    ).toEqual([]);
  });
});
