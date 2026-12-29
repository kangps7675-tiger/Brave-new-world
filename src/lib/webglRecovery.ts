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

/** 컨텍스트가 죽은 뒤 브라우저가 되살려 주기를 기다리는 시간. 이 안에 안 오면 새로 연다 */
export const CONTEXT_RESTORE_WAIT_MS = 3000;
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
