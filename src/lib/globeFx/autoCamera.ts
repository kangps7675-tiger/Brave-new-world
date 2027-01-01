/**
 * 경보급 속보가 오면 지구본이 그 자리로 잠깐 다가갔다 돌아오는 연출의 켜기·끄기.
 * 자동으로 카메라가 움직이는 일이라 기본은 꺼짐이고, 사용자가 카운터 옆 단추로 직접 켠다.
 * 값은 이 브라우저에만 저장한다.
 */

export const AUTO_CAMERA_KEY = "ccg-fx-auto-camera-v1";
/** 다가가 머무는 시간 */
export const AUTO_CAMERA_HOLD_MS = 6_000;
export const AUTO_CAMERA_EASE_MS = 1_800;
/** 사용자가 이만큼 가만히 있었을 때만 움직인다 */
export const AUTO_CAMERA_MIN_IDLE_MS = 3_000;
/** 다가갈 때의 줌(이미 더 가까우면 그대로) */
export const AUTO_CAMERA_ZOOM = 3.2;

export function readAutoCamera(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(AUTO_CAMERA_KEY) === "on";
  } catch {
    return false;
  }
}

export function writeAutoCamera(on: boolean): void {
  try {
    window.localStorage.setItem(AUTO_CAMERA_KEY, on ? "on" : "off");
  } catch {
    /* 저장이 막혀 있으면 이번 화면에서만 끈 채로 둔다 */
  }
}

export type AutoCameraInput = {
  enabled: boolean;
  sev: 1 | 2 | 3;
  idleMs: number;
  lite: boolean;
  reduced: boolean;
  blocked: boolean;
  /** 이미 다가가 있는 중인가 */
  busy: boolean;
};

export function shouldAutoCamera(i: AutoCameraInput): boolean {
  return i.enabled && i.sev >= 3 && !i.lite && !i.reduced && !i.blocked && !i.busy && i.idleMs >= AUTO_CAMERA_MIN_IDLE_MS;
}
