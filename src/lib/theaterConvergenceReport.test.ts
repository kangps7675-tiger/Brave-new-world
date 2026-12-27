import { describe, expect, it, vi } from "vitest";
import type { FlashAlert } from "@/lib/flashAlert";
import {
  convergenceAlertReportFromFlash,
  convergenceAlertReportsFromFlashes,
  reportTheaterConvergenceFlashes,
} from "./theaterConvergenceReport";

/**
 * 전선 수렴 Flash → 채점 서버 보고.
 *  - 실제로 울린 Flash 에서 화약고 id·시각·축 라벨만 뽑는다(좌표는 서버가 채운다).
 *  - 보고 실패가 Flash 알림을 막지 않는다.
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

describe("reportTheaterConvergenceFlashes", () => {
  it("POST /api/convergence-accuracy 로 { alerts } 를 보낸다", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const ok = await reportTheaterConvergenceFlashes([convergenceFlash()], 0, fetchImpl as unknown as typeof fetch);
    expect(ok).toBe(true);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/convergence-accuracy");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    const sent = JSON.parse(String(init.body)) as { alerts: unknown[] };
    expect(sent.alerts).toHaveLength(1);
    expect(sent.alerts[0]).toEqual({
      flashpointId: "fp-taiwan-strait",
      triggeredAt: Date.parse("2026-12-26T12:00:00Z"),
      tier: "elevated",
      axisCount: 3,
      axes: ["항공·해상", "예측시장", "공식발표"],
    });
  });

  it("네트워크 오류·실패 응답이어도 예외를 던지지 않고 false", async () => {
    const failing = vi.fn(async () => new Response("no", { status: 503 }));
    expect(
      await reportTheaterConvergenceFlashes([convergenceFlash()], 0, failing as unknown as typeof fetch),
    ).toBe(false);
    const throwing = vi.fn(async () => {
      throw new Error("network");
    });
    expect(
      await reportTheaterConvergenceFlashes([convergenceFlash()], 0, throwing as unknown as typeof fetch),
    ).toBe(false);
  });

  it("수렴 경보가 하나도 없으면 요청하지 않는다", async () => {
    const fetchImpl = vi.fn();
    const ok = await reportTheaterConvergenceFlashes(
      [{ ...convergenceFlash(), theaterConvergence: null } as FlashAlert],
      0,
      fetchImpl as unknown as typeof fetch,
    );
    expect(ok).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(convergenceAlertReportsFromFlashes([convergenceFlash()], 0)).toHaveLength(1);
  });
});
