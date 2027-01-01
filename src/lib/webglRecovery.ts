/**
 * 그래픽 메모리가 모자란 기기를 위한 지도 안전장치.
 * 내장 그래픽에서 GL_OUT_OF_MEMORY로 WebGL 컨텍스트가 죽는 일을 줄이고, 죽었을 때 스스로 다시 열게 한다.
 */

/**
 * MapLibre 타일 캐시 상한(소스별 타일 수). MapLibre는 이 값과 화면 크기에서 계산한 값 중 작은 쪽을 쓰므로
 * 이 상한은 메모리를 줄이기만 하고 늘리지 않는다. 가벼운 모드는 더 낮게 둔다.
 * 숫자는 실측이 아니라 보수적으로 잡은 값이다. 메모리 부족이 찍힌 로그가 쌓이면 맞춘다.
 *
 * 2026-12-30: 일반/풀모드 상한을 64 → 36으로 낮춰 소스별 타일 VRAM 상한을 약 44% 줄였다(드래그 중 폭주 완화).
 * 가벼운 모드 24는 그대로 둔다.
 */
export const TILE_CACHE_CAP_NORMAL = 36;
export const TILE_CACHE_CAP_ULTRA_LITE = 24;

export function mapTileCacheCap(ultraLite: boolean): number {
  return ultraLite ? TILE_CACHE_CAP_ULTRA_LITE : TILE_CACHE_CAP_NORMAL;
}

/**
 * 컨텍스트가 죽은 뒤 브라우저가 되살려 주기를 기다리는 시간. 이 안에 안 오면 새로 열지 정한다.
 * 2026-12-30: 3초 → 5초. 내장 그래픽 노트북에서 GPU 프로세스가 다시 뜨는 데 3초를 넘길 수 있다. 실측값은 아니다.
 */
export const CONTEXT_RESTORE_WAIT_MS = 5000;
/** 새로 열기 전에 WebGL2를 새로 만들어 볼 때의 재시도 간격 */
export const CONTEXT_LOSS_PROBE_DELAYS_MS: readonly number[] = [500, 1500];
/** 그래픽이 막혀 있을 때 다시 재 보는 간격과 그만두는 시점 */
export const GPU_BLOCKED_RECHECK_MS = 5000;
export const GPU_BLOCKED_RECHECK_LIMIT_MS = 2 * 60_000;
/** 자동으로 새로 여는 건 이 시간에 한 번까지 — 열자마자 또 죽는 기기에서 무한 반복을 막는다 */
export const AUTO_RELOAD_COOLDOWN_MS = 10 * 60_000;
const AUTO_RELOAD_KEY = "straitdesk-webgl-auto-reload-at";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

/** 지금 자동으로 새로 열어도 되는가. 허락하면 시각을 적어 둔다. 저장소가 막혀 있으면 열지 않는다 */
export function shouldAutoReloadAfterContextLoss(
  now: number = Date.now(),
  storage: StorageLike | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    const last = Number(storage.getItem(AUTO_RELOAD_KEY));
    if (Number.isFinite(last) && last > 0 && now - last < AUTO_RELOAD_COOLDOWN_MS) return false;
    storage.setItem(AUTO_RELOAD_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * 컨텍스트가 죽고 되살아나지 않았을 때 다음 할 일.
 *
 * 2026-12-30: 내장 그래픽(UHD 620)에서 지구본을 움직이는 순간 화면이 하얗게 튀고(GPU 리셋),
 * 3초 뒤 자동 새로고침을 하면 부트가 WebGL2를 못 열어 「지구본을 표시할 수 없습니다」 창으로 떨어졌다.
 * GPU가 멈춘 직후에는 Chrome이 그 사이트의 3D 그래픽을 막아 새 컨텍스트를 못 만들게 할 수 있다.
 * 그럴 때 새로고침하면 지금 화면(속보·창)까지 잃고 불가 창만 남는다. 그래서 새로 열기 전에
 * WebGL2를 새로 만들어 보고, 안 되면 새로고침하지 않고 이 화면에서 기다린다.
 *
 * - `reload`: 새 컨텍스트가 열리고 자동 새로고침도 허락됨
 * - `manual`: 새 컨텍스트는 열리지만 최근에 이미 자동으로 새로 열었다 — 버튼만 준다
 * - `gpu-blocked`: 새 컨텍스트가 안 열린다 — 새로고침하지 않고 주기적으로 다시 재 본다
 */
export type ContextLossNext = "reload" | "manual" | "gpu-blocked";

export function decideAfterContextLoss(input: {
  canCreateWebgl2: boolean;
  autoReloadAllowed: () => boolean;
}): ContextLossNext {
  if (!input.canCreateWebgl2) return "gpu-blocked";
  return input.autoReloadAllowed() ? "reload" : "manual";
}

/** 막힌 그래픽을 다시 재 볼지. 처음 막힌 뒤 상한 시간이 지나면 그만두고 버튼만 남긴다 */
export function shouldRecheckBlockedGpu(blockedSince: number, now: number = Date.now()): boolean {
  return now - blockedSince < GPU_BLOCKED_RECHECK_LIMIT_MS;
}

const CONTEXT_LOST_KEY = "straitdesk-webgl-context-lost-at";
/** 이 시간 안에 컨텍스트를 잃었으면 불가 창이 그 이유를 먼저 말한다 */
export const RECENT_CONTEXT_LOSS_MS = 10 * 60_000;

/** 컨텍스트를 잃은 시각을 적어 둔다(탭 안에서만). 새로고침 뒤 불가 창이 이유를 말하는 데 쓴다 */
export function markWebglContextLost(
  now: number = Date.now(),
  storage: StorageLike | null = defaultStorage(),
): void {
  try {
    storage?.setItem(CONTEXT_LOST_KEY, String(now));
  } catch {
    /* 저장소가 막혀 있으면 이유 문구만 빠진다 */
  }
}

/** 최근에 이 탭에서 그래픽 컨텍스트를 잃었는가 */
export function hadRecentWebglContextLoss(
  now: number = Date.now(),
  storage: StorageLike | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    const at = Number(storage.getItem(CONTEXT_LOST_KEY));
    return Number.isFinite(at) && at > 0 && now - at >= 0 && now - at < RECENT_CONTEXT_LOSS_MS;
  } catch {
    return false;
  }
}
