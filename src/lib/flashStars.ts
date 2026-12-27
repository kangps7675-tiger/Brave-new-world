import { newClientKey } from "@/lib/conditionalAlertDelivery";

/**
 * 속보 별표 — 유저가 찍어 둔 속보의 목록(브라우저 localStorage가 원본).
 * 별표를 달고 푸시를 허용하면 서버(`/api/flash-stars`)에도 올라가서, 그 속보가 유력·확인으로 올라갈 때
 * 창을 닫아 둬도 알림이 간다. 서버는 푸시를 허용한 별표만 안다.
 */

export const FLASH_STARS_STORAGE_KEY = "vg_flash_stars_v1";
export const FLASH_STARS_VERSION = 1;
/** 별표는 열 개까지. 서버 상한(`STAR_MAX_PER_CLIENT`)과 같다 */
export const FLASH_STARS_MAX = 10;

export type FlashStar = {
  id: string;
  title: string;
  url: string | null;
  /** 별표를 단 시각 (epoch ms) */
  at: number;
};

export type FlashStarState = {
  version: number;
  clientKey: string;
  items: FlashStar[];
};

export function emptyFlashStarState(clientKey: string = newClientKey()): FlashStarState {
  return { version: FLASH_STARS_VERSION, clientKey, items: [] };
}

export function parseFlashStarState(raw: string | null | undefined): FlashStarState | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<FlashStarState> | null;
    if (!value || value.version !== FLASH_STARS_VERSION) return null;
    if (typeof value.clientKey !== "string" || !/^[A-Za-z0-9_-]{16,64}$/.test(value.clientKey)) return null;
    const items: FlashStar[] = [];
    const seen = new Set<string>();
    for (const entry of Array.isArray(value.items) ? value.items : []) {
      if (!entry || typeof entry.id !== "string" || typeof entry.title !== "string") continue;
      if (!entry.id || !entry.title || seen.has(entry.id)) continue;
      seen.add(entry.id);
      items.push({
        id: entry.id.slice(0, 200),
        title: entry.title.slice(0, 200),
        url: typeof entry.url === "string" && /^https?:\/\//i.test(entry.url) ? entry.url.slice(0, 500) : null,
        at: typeof entry.at === "number" && Number.isFinite(entry.at) ? entry.at : 0,
      });
      if (items.length >= FLASH_STARS_MAX) break;
    }
    return { version: FLASH_STARS_VERSION, clientKey: value.clientKey, items };
  } catch {
    return null;
  }
}

export type ToggleResult = { state: FlashStarState; changed: "added" | "removed" | "limit" };

/** 별표를 켜고 끈다. 열 개가 차 있으면 새 별표는 달지 않고 `limit`을 돌려준다 */
export function toggleFlashStar(
  state: FlashStarState,
  item: { id: string; title: string; url?: string | null },
  now: number,
): ToggleResult {
  if (state.items.some((star) => star.id === item.id)) {
    return { state: { ...state, items: state.items.filter((star) => star.id !== item.id) }, changed: "removed" };
  }
  if (state.items.length >= FLASH_STARS_MAX) return { state, changed: "limit" };
  const star: FlashStar = {
    id: item.id,
    title: item.title,
    url: item.url && /^https?:\/\//i.test(item.url) ? item.url : null,
    at: now,
  };
  return { state: { ...state, items: [star, ...state.items] }, changed: "added" };
}

/* ── 브라우저 저장소 ── */

const listeners = new Set<() => void>();
let cached: FlashStarState | null = null;

function readStorage(): FlashStarState {
  if (typeof window === "undefined") return emptyFlashStarState("serverside0000000");
  try {
    const parsed = parseFlashStarState(window.localStorage.getItem(FLASH_STARS_STORAGE_KEY));
    if (parsed) return parsed;
  } catch {
    /* 저장소가 막혀 있으면 이 탭 안에서만 쓴다 */
  }
  return emptyFlashStarState();
}

export function getFlashStarState(): FlashStarState {
  if (!cached) cached = readStorage();
  return cached;
}

export function saveFlashStarState(next: FlashStarState): void {
  cached = next;
  try {
    window.localStorage.setItem(FLASH_STARS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* 저장이 막혀도 이 탭에서는 계속 쓴다 */
  }
  for (const listener of [...listeners]) listener();
}

export function subscribeFlashStars(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== FLASH_STARS_STORAGE_KEY) return;
    cached = null;
    listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/* ── 서버 동기화 (푸시를 허용한 별표만) ── */

export type StarSyncOutcome = "synced" | "local" | "limit" | "error";

/** 별표를 서버에 올린다. 푸시 권한이 없으면 화면 안 별표로만 남기고 `local`을 돌려준다 */
export async function syncStarOn(
  state: FlashStarState,
  star: FlashStar,
  lang: "ko" | "en",
  ensurePush: () => Promise<{ ok: true; endpoint: string } | { ok: false; reason: string }>,
  fetchImpl: typeof fetch = fetch,
): Promise<StarSyncOutcome> {
  const push = await ensurePush();
  if (!push.ok) return "local";
  try {
    const res = await fetchImpl("/api/flash-stars", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientKey: state.clientKey,
        newsId: star.id,
        title: star.title,
        url: star.url ?? undefined,
        pushEndpoint: push.endpoint,
        lang,
      }),
    });
    if (res.status === 409) return "limit";
    return res.ok ? "synced" : "error";
  } catch {
    return "error";
  }
}

export async function syncStarOff(
  state: FlashStarState,
  newsId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  try {
    await fetchImpl("/api/flash-stars", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientKey: state.clientKey, newsId }),
    });
  } catch {
    /* 서버에 못 닿아도 화면 별표는 이미 꺼졌다. 서버 쪽은 72시간 뒤 만료된다 */
  }
}
