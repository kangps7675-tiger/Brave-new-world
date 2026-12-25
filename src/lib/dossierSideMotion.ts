import { useSyncExternalStore } from "react";
import type { CameraPadding } from "@/lib/mapGlobeRef";

/**
 * 하단 속보창에서 사건 파일을 열 때의 「옆으로 열기」 — 왼쪽에서는 지도가 그 자리로 날아가고,
 * 같은 순간 오른쪽에서 사건 파일 창이 밀려 들어온다(2026-12-25, 필성 요청).
 *
 * 예전 순서는 「지도가 먼저 착지 → 펄스 0.7초 → 화면 전체를 덮는 사건 파일」이었다.
 * 창이 화면을 다 덮으니 착지한 자리를 창과 같이 볼 수 없었다. 옆으로 열기에서는
 *  - 창이 오른쪽 일부만 덮고, 지도는 그만큼 중심을 왼쪽으로 비켜 둔다(MapLibre padding).
 *    캔버스 크기는 그대로라 지도를 다시 맞추는(resize) 일이 없다.
 *  - 창은 transform 하나로만 움직인다. 레이아웃·지도 캔버스는 건드리지 않는다.
 *  - 무거운 사건 파일 본문은 창이 다 들어오고 지도가 착지한 뒤에 한 번 그린다.
 *    그 전에는 제목·출처만 있는 가벼운 껍데기를 둔다. 비행 프레임과 본문 첫 렌더가 겹치지 않게 하려는 것이다.
 *
 * 이 값은 대시보드 상태가 아니다. 착지 신호가 대시보드를 다시 그리지 않도록
 * 컴포넌트 밖 저장소에 두고, 창(LiveFlashDesk의 사건 브리핑)만 구독한다.
 */

export const DOSSIER_SIDE = {
  /** 이보다 좁은 창에서는 옆으로 열지 않는다 — 지도 쪽이 너무 좁아진다 */
  minViewportPx: 1100,
  /** 창 너비 = 화면 너비 × 이 비율, 아래 상·하한 안에서 */
  widthRatio: 0.52,
  minWidthPx: 560,
  maxWidthPx: 920,
  /** 창 바깥 여백(px) — 화면 가장자리와 창 사이 */
  gutterPx: 12,
  /** 창이 밀려 들어오는 시간. 비행(480~820ms)과 겹치게 잡았다 */
  slideMs: 560,
  /** 착지·밀림 신호를 둘 다 못 받아도 이 시간이면 본문을 그린다 */
  readyCapMs: 1_100,
  /** 창을 닫을 때 지도 중심이 화면 가운데로 돌아오는 시간 */
  releaseMs: 420,
  /** 열기 신호가 이보다 오래됐으면 새로 뜨는 창은 옆 창이 아니다(남은 신호를 잘못 줍지 않게) */
  beginFreshMs: 1_500,
} as const;

export type DossierSideInput = {
  viewportWidth: number;
  isPhoneUi: boolean;
  isMobileFeedViewport: boolean;
  reducedMotion: boolean;
  hasCoords: boolean;
};

/**
 * 옆으로 열지 말지. 좌표가 없으면 지금처럼 창만 연다. 폰·좁은 창·모션 줄이기도 지금 그대로다.
 */
export function shouldOpenDossierSide(input: DossierSideInput): boolean {
  if (!input.hasCoords) return false;
  if (input.isPhoneUi || input.isMobileFeedViewport) return false;
  if (input.reducedMotion) return false;
  if (!Number.isFinite(input.viewportWidth)) return false;
  return input.viewportWidth >= DOSSIER_SIDE.minViewportPx;
}

/** 화면 너비에서 옆 창 너비(px)를 정한다. 지도 여백도 같은 값을 쓴다 */
export function dossierSideWidthPx(viewportWidth: number): number {
  const raw = Math.round(viewportWidth * DOSSIER_SIDE.widthRatio);
  return Math.max(DOSSIER_SIDE.minWidthPx, Math.min(DOSSIER_SIDE.maxWidthPx, raw));
}

/** 지도 중심을 창 왼쪽 남은 자리의 가운데로 옮기는 여백 */
export function dossierSidePadding(widthPx: number): CameraPadding {
  return { top: 0, bottom: 0, left: 0, right: Math.max(0, Math.round(widthPx + DOSSIER_SIDE.gutterPx * 2)) };
}

export const NO_CAMERA_PADDING: CameraPadding = { top: 0, right: 0, bottom: 0, left: 0 };

export type DossierSideSnapshot = {
  /** 옆 창이 열려 있거나 열리는 중 */
  active: boolean;
  widthPx: number;
  /** 지도가 착지했는가(또는 날 필요가 없었는가) */
  landed: boolean;
  /** 열기 신호를 낸 시각(ms) */
  beganAt: number;
  /** 열 때마다 하나씩 오른다 — 앞 시퀀스의 늦은 착지 신호를 거른다 */
  token: number;
};

const IDLE: DossierSideSnapshot = { active: false, widthPx: 0, landed: false, beganAt: 0, token: 0 };

let snapshot: DossierSideSnapshot = IDLE;
const listeners = new Set<() => void>();
let releaser: (() => void) | null = null;
let pendingRelease: ReturnType<typeof setTimeout> | null = null;

function emit(next: DossierSideSnapshot): void {
  snapshot = next;
  for (const fn of listeners) fn();
}

export function subscribeDossierSide(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getDossierSideSnapshot(): DossierSideSnapshot {
  return snapshot;
}

/** 옆 창 열기를 알린다. 돌려준 번호로 착지를 알린다 */
export function beginDossierSide(widthPx: number, now: number = Date.now()): number {
  cancelPendingDossierSideRelease();
  const token = snapshot.token + 1;
  emit({ active: true, widthPx, landed: false, beganAt: now, token });
  return token;
}

/** 지도가 착지했다 — 같은 열기 번호일 때만 받는다 */
export function markDossierSideLanded(token: number): void {
  if (!snapshot.active || snapshot.token !== token || snapshot.landed) return;
  emit({ ...snapshot, landed: true });
}

/**
 * 창이 처음 그려질 때 옆 창으로 그릴지 — 방금 열기 신호가 있었을 때만 그렇다.
 * 오래 남은 신호(열기 신호 뒤 창이 안 떴던 경우)를 다음 창이 잘못 줍지 않게 시각을 본다.
 */
export function isFreshDossierSide(snap: DossierSideSnapshot, now: number = Date.now()): boolean {
  return snap.active && now - snap.beganAt <= DOSSIER_SIDE.beginFreshMs;
}

/** 지도 여백을 거두는 손 — 대시보드가 지도를 아는 쪽이라 거기서 건다 */
export function setDossierSideReleaser(fn: (() => void) | null): void {
  releaser = fn;
}

function releaseNow(): void {
  pendingRelease = null;
  if (!snapshot.active) return;
  emit({ ...IDLE, token: snapshot.token });
  try {
    releaser?.();
  } catch {
    /* 지도가 없으면 거둘 여백도 없다 */
  }
}

/**
 * 옆 창이 사라졌다 — 지도 여백을 거둔다. 한 틱 미뤄서, 개발 모드의 effect 두 번 실행(마운트→해제→마운트)
 * 사이에 여백을 거뒀다가 다시 못 거는 일을 막는다. 곧바로 다시 붙으면 cancel로 취소한다.
 */
export function scheduleDossierSideRelease(): void {
  if (pendingRelease != null) return;
  pendingRelease = setTimeout(releaseNow, 0);
}

export function cancelPendingDossierSideRelease(): void {
  if (pendingRelease == null) return;
  clearTimeout(pendingRelease);
  pendingRelease = null;
}

export function useDossierSide(): DossierSideSnapshot {
  return useSyncExternalStore(subscribeDossierSide, getDossierSideSnapshot, () => IDLE);
}

/** 시험용: 값과 구독을 비운다 */
export function __resetDossierSideForTests(): void {
  cancelPendingDossierSideRelease();
  snapshot = IDLE;
  listeners.clear();
  releaser = null;
}
