import { describe, expect, it } from "vitest";
import { altitudeToMapLibreZoom } from "@/lib/mapLibreBasemap";
import {
  UKMTO_ALERT_FOCUS_ALTITUDE,
  UKMTO_ALERT_FOCUS_BEARING,
  UKMTO_ALERT_FOCUS_PITCH,
  UKMTO_ALERT_FOCUS_ZOOM,
  isValidUkmtoAlertCoords,
  planUkmtoAlertOpen,
} from "./ukmtoAlertFocus";

describe("UKMTO 알림 좌표 검증", () => {
  it("실제 해역 좌표는 통과한다", () => {
    expect(isValidUkmtoAlertCoords(12.6, 43.4)).toBe(true);
    expect(isValidUkmtoAlertCoords(-33.9, 18.4)).toBe(true);
    expect(isValidUkmtoAlertCoords(0.01, 0)).toBe(true);
  });

  it("(0,0)·NaN·범위 밖은 거짓 — 기니만 한복판으로 날리지 않는다", () => {
    expect(isValidUkmtoAlertCoords(0, 0)).toBe(false);
    expect(isValidUkmtoAlertCoords(Number.NaN, 43.4)).toBe(false);
    expect(isValidUkmtoAlertCoords(12.6, Number.POSITIVE_INFINITY)).toBe(false);
    expect(isValidUkmtoAlertCoords(95, 43.4)).toBe(false);
    expect(isValidUkmtoAlertCoords(12.6, 200)).toBe(false);
    expect(isValidUkmtoAlertCoords(null, 43.4)).toBe(false);
    expect(isValidUkmtoAlertCoords("12.6", 43.4)).toBe(false);
  });
});

describe("planUkmtoAlertOpen — 알림 「예」 클릭 시 지도 처리", () => {
  it("평소에는 착지 펄스 뒤 여는 비행 + 줌인 — 착지 줌은 6.5~8 안", () => {
    const plan = planUkmtoAlertOpen({ lat: 12.6, lng: 43.4 });
    expect(plan.kind).toBe("fly");
    if (plan.kind !== "fly") return;
    expect(plan.zoomIn).toBe(true);
    expect(plan.lat).toBe(12.6);
    expect(plan.lng).toBe(43.4);
    expect(plan.altitude).toBe(UKMTO_ALERT_FOCUS_ALTITUDE);
    const zoom = altitudeToMapLibreZoom(plan.altitude);
    expect(zoom).toBeGreaterThanOrEqual(6.5);
    expect(zoom).toBeLessThanOrEqual(8);
    expect(zoom).toBeCloseTo(UKMTO_ALERT_FOCUS_ZOOM, 1);
    expect(plan.pitch).toBe(UKMTO_ALERT_FOCUS_PITCH);
    expect(plan.bearing).toBe(UKMTO_ALERT_FOCUS_BEARING);
  });

  it("모션 줄이기 설정이면 긴 애니메이션 없이 즉시 이동(jump, 0ms)", () => {
    const plan = planUkmtoAlertOpen({ lat: 12.6, lng: 43.4 }, { reducedMotion: true });
    expect(plan.kind).toBe("jump");
    if (plan.kind !== "jump") return;
    expect(plan.durationMs).toBe(0);
    expect(plan.altitude).toBe(UKMTO_ALERT_FOCUS_ALTITUDE);
    expect(plan.lat).toBe(12.6);
    expect(plan.lng).toBe(43.4);
  });

  it("초경량(라이트) 모드도 즉시 이동(jump)으로 처리한다", () => {
    const plan = planUkmtoAlertOpen({ lat: 26.5, lng: 56.2 }, { liteMode: true });
    expect(plan.kind).toBe("jump");
    if (plan.kind !== "jump") return;
    expect(plan.durationMs).toBe(0);
    expect(plan.altitude).toBe(UKMTO_ALERT_FOCUS_ALTITUDE);
  });

  it("좌표가 없거나 (0,0)이면 날리지 않고 공문만 연다(open-only)", () => {
    expect(planUkmtoAlertOpen({ lat: 0, lng: 0 })).toEqual({
      kind: "open-only",
      reason: "coords-missing",
    });
    expect(planUkmtoAlertOpen({ lat: Number.NaN, lng: 43.4 })).toEqual({
      kind: "open-only",
      reason: "coords-missing",
    });
    expect(planUkmtoAlertOpen(null)).toEqual({
      kind: "open-only",
      reason: "coords-missing",
    });
    // 모션 줄이기여도 좌표가 없으면 open-only
    expect(planUkmtoAlertOpen({ lat: 0, lng: 0 }, { reducedMotion: true }).kind).toBe("open-only");
  });

  it("지도 핀을 숨긴 사건(pinHidden)은 날리지 않고 공문만 연다", () => {
    expect(planUkmtoAlertOpen({ lat: 28.25, lng: 5.04, pinHidden: true })).toEqual({
      kind: "open-only",
      reason: "pin-hidden",
    });
    expect(planUkmtoAlertOpen({ lat: 28.25, lng: 5.04, pinHidden: false }).kind).toBe("fly");
  });
});
