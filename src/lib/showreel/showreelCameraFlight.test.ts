import { describe, expect, it, vi } from "vitest";
import { altitudeToMapLibreZoom } from "@/lib/mapLibreBasemap";
import {
  SHOWREEL_DIVE_MS,
  SHOWREEL_FLY_OUT_ALTITUDE,
  SHOWREEL_FLY_OUT_MS,
  SHOWREEL_LOCKON_TOTAL_MS,
  SHOWREEL_LOCKON_ZOOM_MAX,
  SHOWREEL_LOCKON_ZOOM_MIN,
  SHOWREEL_LOCKON_ZOOM_SATELLITE,
  SHOWREEL_LOCKON_ZOOM_VECTOR,
  SHOWREEL_SPIN_MS,
  altitudeForZoom,
  flightZoomLabel,
  initialBearing,
  lockOnZoom,
  normalizeBearing,
  planShowreelFlight,
  runShowreelFlight,
} from "@/lib/showreel/showreelCameraFlight";

const FROM = { lat: 37.5, lng: 127.0, altitude: 0.8, bearing: 30 };
const TARGET = { lat: 26.6, lng: 56.3 };

describe("showreelCameraFlight — fly-out → 선회 → 내려꽂기 계획", () => {
  it("위성·지형 타일이 있으면 z 14.5~15.5, 없으면 벡터 줌", () => {
    const sat = lockOnZoom(true);
    expect(sat).toBe(SHOWREEL_LOCKON_ZOOM_SATELLITE);
    expect(sat).toBeGreaterThanOrEqual(SHOWREEL_LOCKON_ZOOM_MIN);
    expect(sat).toBeLessThanOrEqual(SHOWREEL_LOCKON_ZOOM_MAX);
    expect(lockOnZoom(false)).toBe(SHOWREEL_LOCKON_ZOOM_VECTOR);
    expect(lockOnZoom(false)).toBeLessThan(SHOWREEL_LOCKON_ZOOM_MIN);
  });

  it("방위 정규화·초기 방위", () => {
    expect(normalizeBearing(-10)).toBe(350);
    expect(normalizeBearing(720)).toBe(0);
    expect(normalizeBearing(Number.NaN)).toBe(0);
    expect(initialBearing({ lat: 0, lng: 0 }, { lat: 10, lng: 0 })).toBeCloseTo(0, 5);
    expect(initialBearing({ lat: 0, lng: 0 }, { lat: 0, lng: 10 })).toBeCloseTo(90, 5);
  });

  it("3단 계획 — 물러나고, 반대편까지 돌며 날아가고, 목표에 내려꽂는다", () => {
    const plan = planShowreelFlight({ from: FROM, target: TARGET, satelliteTiles: true });
    expect(plan.phases.map((p) => p.name)).toEqual(["fly-out", "bearing-spin", "dive"]);
    expect(plan.totalMs).toBe(SHOWREEL_FLY_OUT_MS + SHOWREEL_SPIN_MS + SHOWREEL_DIVE_MS);
    expect(plan.totalMs).toBe(SHOWREEL_LOCKON_TOTAL_MS);
    expect(plan.deepZoom).toBe(true);

    const [flyOut, spin, dive] = plan.phases;
    // fly-out: 지금 자리에서 고도만 올린다
    expect(flyOut!.delayMs).toBe(0);
    expect(flyOut!.pov.lat).toBe(FROM.lat);
    expect(flyOut!.pov.lng).toBe(FROM.lng);
    expect(flyOut!.pov.altitude).toBeGreaterThanOrEqual(SHOWREEL_FLY_OUT_ALTITUDE);
    expect(flyOut!.pov.bearing).toBe(30);

    // 선회: 목표로 날아가며 방위를 목표 방위의 반대편까지 돌린다
    const heading = initialBearing(FROM, TARGET);
    expect(spin!.pov.lat).toBe(TARGET.lat);
    expect(spin!.pov.lng).toBe(TARGET.lng);
    expect(spin!.pov.bearing).toBe(normalizeBearing(heading + 180));
    expect(spin!.delayMs).toBe(SHOWREEL_FLY_OUT_MS);

    // 내려꽂기: 목표 위에서 정방위로 돌아오고, 최종 줌은 14.5~15.5
    expect(dive!.pov.lat).toBe(TARGET.lat);
    expect(dive!.pov.lng).toBe(TARGET.lng);
    expect(dive!.pov.bearing).toBeCloseTo(heading, 5);
    expect(dive!.delayMs).toBe(SHOWREEL_FLY_OUT_MS + SHOWREEL_SPIN_MS);
    expect(dive!.durationMs).toBe(SHOWREEL_DIVE_MS);
    const finalZoom = altitudeToMapLibreZoom(dive!.pov.altitude);
    expect(finalZoom).toBeGreaterThanOrEqual(SHOWREEL_LOCKON_ZOOM_MIN);
    expect(finalZoom).toBeLessThanOrEqual(SHOWREEL_LOCKON_ZOOM_MAX);
    expect(altitudeForZoom(15)).toBeCloseTo(dive!.pov.altitude, 6);
    expect(flightZoomLabel(plan, false)).toBe("위성 z 15.0");
    expect(flightZoomLabel(plan, true)).toBe("SAT z 15.0");
  });

  it("지형 타일이 없으면 내려꽂기 줌이 14.5 아래로 제한된다", () => {
    const plan = planShowreelFlight({ from: FROM, target: TARGET, satelliteTiles: false });
    expect(plan.deepZoom).toBe(false);
    expect(plan.finalZoom).toBe(SHOWREEL_LOCKON_ZOOM_VECTOR);
    expect(altitudeToMapLibreZoom(plan.phases[2]!.pov.altitude)).toBeLessThan(SHOWREEL_LOCKON_ZOOM_MIN);
    expect(flightZoomLabel(plan, false)).toBe("지도 z 12.4");
  });

  it("이미 더 멀리서 보고 있으면 fly-out 고도를 낮추지 않는다", () => {
    const plan = planShowreelFlight({
      from: { ...FROM, altitude: 3.2 },
      target: TARGET,
      satelliteTiles: false,
    });
    expect(plan.phases[0]!.pov.altitude).toBe(3.2);
  });

  it("모션 감소 — 이동 없이 목표로 바로 뛴다(durationMs 0)", () => {
    const plan = planShowreelFlight({
      from: FROM,
      target: TARGET,
      satelliteTiles: true,
      reducedMotion: true,
    });
    expect(plan.phases).toHaveLength(1);
    expect(plan.phases[0]!.name).toBe("instant");
    expect(plan.phases[0]!.durationMs).toBe(0);
    expect(plan.phases[0]!.pov.lat).toBe(TARGET.lat);
    expect(plan.phases[0]!.pov.lng).toBe(TARGET.lng);
    expect(plan.totalMs).toBe(0);
  });

  it("좌표가 잘못되면 빈 계획", () => {
    expect(planShowreelFlight({ from: FROM, target: { lat: 120, lng: 0 }, satelliteTiles: true }).phases).toEqual([]);
    expect(
      planShowreelFlight({ from: FROM, target: { lat: Number.NaN, lng: 0 }, satelliteTiles: true }).totalMs,
    ).toBe(0);
  });
});

describe("runShowreelFlight — 단계 실행과 즉시 취소", () => {
  it("단계마다 pointOfView 를 한 번씩 부르고, 마지막에 done 을 알린다", () => {
    vi.useFakeTimers();
    try {
      const plan = planShowreelFlight({ from: FROM, target: TARGET, satelliteTiles: true });
      const calls: Array<{ lat: number; ms: number }> = [];
      const phases: string[] = [];
      const handle = runShowreelFlight(plan, {
        pointOfView: (pov, ms) => calls.push({ lat: pov.lat, ms }),
        onPhase: (s) => phases.push(s),
      });
      // 첫 단계는 바로
      expect(calls).toHaveLength(1);
      expect(calls[0]).toEqual({ lat: FROM.lat, ms: SHOWREEL_FLY_OUT_MS });

      vi.advanceTimersByTime(SHOWREEL_FLY_OUT_MS);
      expect(calls).toHaveLength(2);
      expect(calls[1]!.lat).toBe(TARGET.lat);

      vi.advanceTimersByTime(SHOWREEL_SPIN_MS);
      expect(calls).toHaveLength(3);
      expect(calls[2]!.ms).toBe(SHOWREEL_DIVE_MS);

      vi.advanceTimersByTime(SHOWREEL_DIVE_MS);
      expect(phases).toEqual(["fly-out", "bearing-spin", "dive", "done"]);
      expect(handle.finished).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("cancel() 하면 남은 단계가 날아가지 않는다 — 사용자 입력 즉시 양보", () => {
    vi.useFakeTimers();
    try {
      const plan = planShowreelFlight({ from: FROM, target: TARGET, satelliteTiles: true });
      const pov = vi.fn();
      const handle = runShowreelFlight(plan, { pointOfView: pov });
      expect(pov).toHaveBeenCalledTimes(1);
      handle.cancel();
      vi.advanceTimersByTime(SHOWREEL_LOCKON_TOTAL_MS * 3);
      expect(pov).toHaveBeenCalledTimes(1);
      expect(handle.finished).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("빈 계획은 아무것도 부르지 않는다", () => {
    const pov = vi.fn();
    const handle = runShowreelFlight(
      planShowreelFlight({ from: FROM, target: { lat: 95, lng: 0 }, satelliteTiles: false }),
      { pointOfView: pov },
    );
    expect(pov).not.toHaveBeenCalled();
    expect(handle.finished).toBe(true);
  });
});
