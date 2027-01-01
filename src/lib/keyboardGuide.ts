import { useSyncExternalStore } from "react";

/**
 * 키보드 조작 안내 창.
 *
 * 랜딩에서 「지구본 열기」를 누르고 2초 뒤에 같이 연다. 다만 그 시점에 아직 랜딩 막이 덮고 있으면
 * (지구본이 덜 떠서 예약해 둔 경우) 막이 걷힌 뒤에 연다. 막 위에 뜨면 보이지 않는 곳에서 쓰이는 안내가 된다.
 * 한 브라우저에서 한 번만 자동으로 열고, `?` 키로 언제든 다시 연다.
 * 키보드가 없는 기기(손가락 입력, 좁은 화면)에는 자동으로 열지 않는다.
 */

export const KEYBOARD_GUIDE_DELAY_MS = 2000;
export const KEYBOARD_GUIDE_SEEN_KEY = "cv-keyboard-guide-seen";
/** 이보다 좁은 화면은 키보드 없이 쓰는 화면으로 본다 */
export const KEYBOARD_GUIDE_MIN_WIDTH = 640;

export type KeyboardGuideRow = {
  keys: string[];
  ko: string;
  en: string;
};

/** 실제로 동작하는 키만 적는다. 새 단축키를 달면 여기에 한 줄을 더한다. */
export const KEYBOARD_GUIDE_ROWS: KeyboardGuideRow[] = [
  { keys: ["Ctrl / ⌘", "K"], ko: "검색창으로 이동", en: "Jump to search" },
  { keys: ["/"], ko: "검색창으로 이동 (입력 중이 아닐 때)", en: "Jump to search (when not typing)" },
  { keys: ["Esc"], ko: "열린 창과 패널 닫기", en: "Close the open window or panel" },
  { keys: ["?"], ko: "이 안내 다시 보기", en: "Show this guide again" },
  { keys: ["H"], ko: "화면 UI 숨기기 · 다시 보기", en: "Hide or show the interface" },
  { keys: ["1"], ko: "시장 — 풀스크린 차트월·히트맵·속보", en: "Markets view — full-screen chart wall, heatmap and flash desk" },
  { keys: ["2"], ko: "예측 — 매트 지도·관련 국가 강조·예측시장 패널", en: "Prediction view — matte map, countries in play and the prediction-market panel" },
  { keys: ["3"], ko: "전황 — 전선·선박·군용기·훈련·탄착군", en: "Conflict view — front, ships, aircraft, drills, impacts" },
  { keys: ["4"], ko: "인프라 — 인텔 지도 + 신호·네트워크·에너지 토글 범례", en: "Infra view — intel map + signals/network/energy legend" },
  { keys: ["R"], ko: "전 세계 기본 뷰로 복귀", en: "Back to the global overview" },
  { keys: ["Space"], ko: "사건의 전야 72시간 재생 · 일시정지", en: "Play or pause the 72-hour replay" },
  { keys: ["J", "K"], ko: "속보 카드 아래·위로 이동 (Enter로 열기)", en: "Move down or up the flash cards (Enter to open)" },
];

let open = false;
let armedAt: number | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function isKeyboardGuideOpen(): boolean {
  return open;
}

export function setKeyboardGuideOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  emit();
}

/** 랜딩에서 지구본 열기를 누른 시각을 적는다. 이미 적었으면 첫 시각을 지킨다. */
export function armKeyboardGuide(now: number = Date.now()): void {
  if (armedAt !== null) return;
  armedAt = now;
  emit();
}

export function keyboardGuideArmedAt(): number | null {
  return armedAt;
}

/** 자동으로 연 뒤에는 다시 자동으로 열지 않도록 비운다 */
export function disarmKeyboardGuide(): void {
  if (armedAt === null) return;
  armedAt = null;
  emit();
}

export function useKeyboardGuideArmedAt(): number | null {
  return useSyncExternalStore(subscribe, keyboardGuideArmedAt, () => null);
}

/** 테스트용 */
export function resetKeyboardGuideForTest(): void {
  open = false;
  armedAt = null;
  listeners.clear();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useKeyboardGuideOpen(): boolean {
  return useSyncExternalStore(subscribe, isKeyboardGuideOpen, () => false);
}

/** 자동으로 열어도 되는 기기·상태인가. 읽는 값은 전부 인자로 받는다. */
export function shouldAutoOpenKeyboardGuide(input: {
  seen: boolean;
  finePointer: boolean;
  width: number;
}): boolean {
  return !input.seen && input.finePointer && input.width >= KEYBOARD_GUIDE_MIN_WIDTH;
}

/** 아직 기다려야 하는 시간(ms). 이미 지났으면 0 */
export function remainingGuideDelay(armed: number, now: number): number {
  return Math.max(0, KEYBOARD_GUIDE_DELAY_MS - (now - armed));
}

export function readKeyboardGuideSeen(): boolean {
  try {
    return localStorage.getItem(KEYBOARD_GUIDE_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markKeyboardGuideSeen(): void {
  try {
    localStorage.setItem(KEYBOARD_GUIDE_SEEN_KEY, "1");
  } catch {
    // 저장소가 막혀 있으면 다음에 또 열릴 수 있다. 안내라서 그 정도는 받아들인다.
  }
}
