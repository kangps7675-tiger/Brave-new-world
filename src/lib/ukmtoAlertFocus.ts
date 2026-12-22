/**
 * UKMTO 피격 알림 「예」 → 지구본 비행·줌인 판단 — 순수 코드.
 *
 * 알림의 「예 · 보러가기」를 누르면 지도가 그 해역으로 날아가기만 하고 고도(줌)는
 * 보고 있던 그대로 두었다(2026-12-19 「지금 높이 유지」 규칙). 그래서 처음 지구본을
 * 켠 사람에게는 「날아간다」가 아니라 「돌아간다」로 보였다 — 사용자가 기대한 것은
 * 그 해역으로 꽂히는 줌인이었다(2026-12-22).
 *
 * 이 모듈은 그 알림 전용으로:
 *  - 좌표가 진짜인지 (NaN·(0,0)으로 기니만 한복판에 꽂지 않는다)
 *  - 모션 줄이기·초경량 모드면 애니메이션 없이 즉시 이동할지
 *  - 평소면 착지 펄스까지 보고 나서 열도록 비행(zoomIn)할지
 * 를 정한다. 실행은 hooks/useMaritimeAlertBriefs 가 맡는다.
 */

import { mapLibreZoomToAltitude } from "@/lib/mapLibreBasemap";

/** 착지 줌 — 해협·해안 윤곽이 한눈에 들어오는 지역 스케일 (MapLibre 줌 6.5~8 안) */
export const UKMTO_ALERT_FOCUS_ZOOM = 7;
/** zoom 7 에 대응하는 globe.gl 고도 */
export const UKMTO_ALERT_FOCUS_ALTITUDE =
  Math.round(mapLibreZoomToAltitude(UKMTO_ALERT_FOCUS_ZOOM) * 1000) / 1000;
/** 꽂히는 시선 — 기존 UKMTO 브리프 비행과 같은 각 */
export const UKMTO_ALERT_FOCUS_PITCH = 48;
export const UKMTO_ALERT_FOCUS_BEARING = -12;

export type UkmtoAlertCoords = { lat?: number | null; lng?: number | null; pinHidden?: boolean | null };

/**
 * 비행해도 되는 UKMTO 좌표인가.
 * - 숫자가 아니거나 유한하지 않으면 거짓
 * - 위경도 범위를 벗어나면 거짓
 * - (0, 0)은 좌표 누락을 0으로 채운 값으로 본다 — 기니만으로 날리지 않는다
 */
export function isValidUkmtoAlertCoords(lat: unknown, lng: unknown): boolean {
  if (typeof lat !== "number" || typeof lng !== "number") return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

export type UkmtoAlertOpenPlan =
  | { kind: "open-only"; reason: "coords-missing" | "pin-hidden" }
  | {
      kind: "jump";
      lat: number;
      lng: number;
      altitude: number;
      pitch: number;
      bearing: number;
      durationMs: 0;
    }
  | {
      kind: "fly";
      lat: number;
      lng: number;
      altitude: number;
      pitch: number;
      bearing: number;
      zoomIn: true;
    };

/**
 * 알림 「예」를 눌렀을 때 지도를 어떻게 할지.
 *  - 좌표 없음(누락·NaN·(0,0)): 날리지 않고 공문만 연다
 *  - 모션 줄이기 / 초경량 모드: 긴 애니메이션 없이 즉시 이동(jump, duration 0)
 *  - 그 밖: 착지 펄스 뒤 창을 여는 비행 + 이번엔 고도를 유지하지 않고 줌인
 */
export function planUkmtoAlertOpen(
  coords: UkmtoAlertCoords | null | undefined,
  opts: { reducedMotion?: boolean; liteMode?: boolean } = {},
): UkmtoAlertOpenPlan {
  const lat = coords?.lat;
  const lng = coords?.lng;
  // 지도 핀을 숨긴 사건(pinHidden)은 좌표를 믿을 수 없어 날아가지 않는다 — 공문만 연다
  if (coords?.pinHidden) {
    return { kind: "open-only", reason: "pin-hidden" };
  }
  if (!isValidUkmtoAlertCoords(lat, lng)) {
    return { kind: "open-only", reason: "coords-missing" };
  }
  const base = {
    lat: lat as number,
    lng: lng as number,
    altitude: UKMTO_ALERT_FOCUS_ALTITUDE,
    pitch: UKMTO_ALERT_FOCUS_PITCH,
    bearing: UKMTO_ALERT_FOCUS_BEARING,
  };
  if (opts.reducedMotion || opts.liteMode) {
    return { kind: "jump", ...base, durationMs: 0 };
  }
  return { kind: "fly", ...base, zoomIn: true };
}
