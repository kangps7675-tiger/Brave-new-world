/**
 * 성능 설정(`ultraLite`) 변경 알림 — 한 곳에서 이름을 정한다.
 *
 * `ultraLiteMode.ts`(저장)와 `motion/gpuMotionPolicy.ts`(감지 훅)가 서로를
 * import 하면 순환 참조가 된다. 이벤트 이름만 별도 파일에 두어 둘 다 읽는다.
 */
export const PERF_PREFS_CHANGED_EVENT = "straitdesk:perf-prefs-changed";

/** 저장 직후 호출 — 같은 탭의 구독자(모션 게이트 훅 등)에게 알린다. */
export function notifyPerfPrefsChanged(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new Event(PERF_PREFS_CHANGED_EVENT));
  } catch {
    /* 이벤트 미지원 환경은 무시 */
  }
}
