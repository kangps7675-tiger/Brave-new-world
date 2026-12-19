/**
 * 후속 교차확인 대기열을 서버(ingest Worker D1)로 올려, 창을 닫아 둔 유저에게도
 * 웹 푸시로 같은 재알림을 보내게 한다.
 *
 *  - 새 권한 요청은 하지 않는다. 이미 웹 푸시를 켜 둔(`Notification.permission === "granted"`
 *    + 기존 PushSubscription) 브라우저에서만, 그 endpoint로 대기 중 신호를 올린다.
 *  - 올리는 것은 아직 안 울린 신호(pending)뿐이다. 브라우저에서 이미 울린 신호는
 *    다음 동기화에서 빠지고, 서버도 발동한 행은 다시 보지 않는다.
 *  - 판정은 cron Worker가 사이트의 기존 읽기 API(`/api/news-stream`)만 읽어서 하므로
 *    추가 유료 API 호출은 0원이다.
 *  - 올린 내용이 그대로면 다시 보내지 않는다(서명 비교).
 */

import type { RetroFollowupEntry } from "./retroactiveFollowup";
import { newClientKey } from "./conditionalAlertDelivery";
import { readPushLang, vapidPublicKey } from "./pushClient";

export const RETRO_PUSH_SYNC_KEY = "vg_retro_followup_push_v1";
export const RETRO_PUSH_SYNC_VERSION = 1;
export const RETRO_PUSH_SYNC_DEBOUNCE_MS = 1_500;

export type RetroPushSyncState = {
  version: 1;
  clientKey: string;
  endpoint: string | null;
  signature: string;
};

const CLIENT_KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;

function syncStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function parseRetroPushSyncState(raw: string | null | undefined): RetroPushSyncState | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const box = parsed as Record<string, unknown>;
  const clientKey = typeof box.clientKey === "string" ? box.clientKey.trim() : "";
  if (!CLIENT_KEY_RE.test(clientKey)) return null;
  return {
    version: RETRO_PUSH_SYNC_VERSION,
    clientKey,
    endpoint: typeof box.endpoint === "string" && box.endpoint.trim() ? box.endpoint.trim() : null,
    signature: typeof box.signature === "string" ? box.signature : "",
  };
}

function readState(): RetroPushSyncState {
  const stored = parseRetroPushSyncState(syncStorage()?.getItem(RETRO_PUSH_SYNC_KEY));
  return stored ?? { version: RETRO_PUSH_SYNC_VERSION, clientKey: newClientKey(), endpoint: null, signature: "" };
}

function writeState(state: RetroPushSyncState): void {
  try {
    syncStorage()?.setItem(RETRO_PUSH_SYNC_KEY, JSON.stringify(state));
  } catch {
    // 저장 공간이 막혀 있으면 다음 동기화가 같은 일을 다시 한다
  }
}

/** 대기 중 신호 목록의 서명 — endpoint·id·신호 시각이 바뀔 때만 서버로 다시 보낸다 */
export function retroPushSignature(endpoint: string, entries: readonly RetroFollowupEntry[]): string {
  const ids = entries
    .filter((entry) => entry.status === "pending")
    .map((entry) => `${entry.id}@${Math.round(entry.signaledAt)}`)
    .sort()
    .join(",");
  return `${endpoint}|${ids}`;
}

/**
 * 지금 브라우저의 대기 중 신호를 서버에 맞춘다.
 * 기존 웹 푸시 구독이 없거나 권한이 없으면 아무 일도 하지 않고 false.
 */
export async function syncRetroactiveFollowupPush(
  entries: readonly RetroFollowupEntry[],
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!("Notification" in window) || Notification.permission !== "granted") return false;
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;
  if (!vapidPublicKey()) return false;

  let endpoint = "";
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    endpoint = sub?.toJSON().endpoint?.trim() ?? "";
  } catch {
    return false;
  }
  if (!endpoint) return false;

  const state = readState();
  const pending = entries.filter((entry) => entry.status === "pending");
  const signature = retroPushSignature(endpoint, pending);
  if (state.endpoint === endpoint && state.signature === signature) return true;

  try {
    const res = await fetchImpl("/api/retroactive-followups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientKey: state.clientKey,
        pushEndpoint: endpoint,
        lang: readPushLang(),
        // 아직 안 울린 신호만 — 브라우저에서 울린 것은 서버가 다시 보내지 않는다
        watches: pending,
      }),
    });
    if (!res.ok) return false;
    writeState({ ...state, endpoint, signature });
    return true;
  } catch {
    return false;
  }
}

/** 시험 전용 */
export function resetRetroactiveFollowupPushForTest(): void {
  try {
    syncStorage()?.removeItem(RETRO_PUSH_SYNC_KEY);
  } catch {
    // ignore
  }
}
