/**
 * 스토어 앱 푸시 — FCM(@capacitor-firebase/messaging 네이티브 플러그인).
 *
 * 플러그인 JS 패키지는 웹 번들에 넣지 않는다. 그 패키지의 웹 구현이 firebase SDK를 끌고 오기
 * 때문이다. 앱에서는 Capacitor 다리에 이미 네이티브 플러그인이 붙어 있으니, 이름으로 불러 쓴다.
 *
 * 흐름: 권한 확인 → (안드로이드) 알림 채널 만들기 → FCM 토큰 받기 → /api/push/native 에 저장.
 * 발송은 인제스트 워커가 웹 푸시와 같은 때에 FCM으로 한다(workers/cron-ingest/src/fcm.ts).
 */
import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { nativePlatform, type NativePlatform } from "./nativeApp";
import { NATIVE_PUSH_CHANNEL_ID } from "./pushToken";

type NativePermission = "granted" | "denied" | "prompt" | "prompt-with-rationale";

interface FirebaseMessagingNative {
  checkPermissions(): Promise<{ receive: NativePermission }>;
  requestPermissions(): Promise<{ receive: NativePermission }>;
  getToken(): Promise<{ token: string }>;
  createChannel(options: {
    id: string;
    name: string;
    description?: string;
    importance?: 1 | 2 | 3 | 4 | 5;
    visibility?: -1 | 0 | 1;
    vibration?: boolean;
    lights?: boolean;
  }): Promise<void>;
  addListener(
    eventName: "tokenReceived",
    listener: (event: { token: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "notificationActionPerformed",
    listener: (event: {
      actionId: string;
      notification: { data?: unknown; link?: string };
    }) => void,
  ): Promise<PluginListenerHandle>;
}

const FirebaseMessaging = registerPlugin<FirebaseMessagingNative>("FirebaseMessaging");

const SENT_KEY = "cv-native-push-sent";
/** 같은 토큰·언어는 이 기간 안에 다시 저장하지 않는다(서버 updated_at만 바뀜). */
const RESEND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export type NativePushResult =
  | { ok: true }
  | { ok: false; reason: "unsupported" | "denied" | "token" | "network" };

export async function nativePushPermission(): Promise<"granted" | "denied" | "prompt" | null> {
  if (!nativePlatform()) return null;
  try {
    const { receive } = await FirebaseMessaging.checkPermissions();
    if (receive === "granted") return "granted";
    if (receive === "denied") return "denied";
    return "prompt";
  } catch {
    return null;
  }
}

async function ensureAndroidChannel(lang: "ko" | "en") {
  const en = lang === "en";
  await FirebaseMessaging.createChannel({
    id: NATIVE_PUSH_CHANNEL_ID,
    name: en ? "Situation change alerts" : "상황 변화 알림",
    description: en
      ? "Sent only when our desk judgment changes."
      : "판단이 바뀐 날만 보냅니다.",
    importance: 3,
    visibility: 1,
    vibration: true,
    lights: false,
  });
}

function recentlySent(token: string, lang: string): boolean {
  try {
    const raw = localStorage.getItem(SENT_KEY);
    if (!raw) return false;
    const prev = JSON.parse(raw) as { token?: string; lang?: string; at?: number };
    return (
      prev.token === token &&
      prev.lang === lang &&
      typeof prev.at === "number" &&
      Date.now() - prev.at < RESEND_AFTER_MS
    );
  } catch {
    return false;
  }
}

function markSent(token: string, lang: string) {
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify({ token, lang, at: Date.now() }));
  } catch {
    /* private mode */
  }
}

async function saveToken(
  token: string,
  platform: NativePlatform,
  lang: "ko" | "en",
  force = false,
): Promise<boolean> {
  if (!force && recentlySent(token, lang)) return true;
  try {
    const res = await fetch("/api/push/native", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, platform, lang }),
    });
    if (!res.ok) return false;
    markSent(token, lang);
    return true;
  } catch {
    return false;
  }
}

/** 권한을 확보하고(requestIfNeeded일 때만 묻는다) FCM 토큰을 서버에 저장한다. */
export async function ensureNativePushToken(options: {
  lang: "ko" | "en";
  requestIfNeeded?: boolean;
}): Promise<NativePushResult> {
  const platform = nativePlatform();
  if (!platform) return { ok: false, reason: "unsupported" };

  try {
    let { receive } = await FirebaseMessaging.checkPermissions();
    if (receive !== "granted" && receive !== "denied" && options.requestIfNeeded) {
      ({ receive } = await FirebaseMessaging.requestPermissions());
    }
    if (receive !== "granted") return { ok: false, reason: "denied" };

    if (platform === "android") await ensureAndroidChannel(options.lang);

    const { token } = await FirebaseMessaging.getToken();
    if (!token) return { ok: false, reason: "token" };
    const saved = await saveToken(token, platform, options.lang, options.requestIfNeeded);
    return saved ? { ok: true } : { ok: false, reason: "network" };
  } catch {
    // google-services.json / GoogleService-Info.plist 없이 만든 빌드는 여기로 온다.
    return { ok: false, reason: "token" };
  }
}

/**
 * 토큰이 바뀌면 다시 저장하고, 알림을 눌러 앱이 열리면 그 알림의 경로로 보낸다.
 * 돌려주는 함수로 리스너를 뗀다.
 */
export function listenNativePush(handlers: {
  lang: () => "ko" | "en";
  onOpen: (rawUrl: unknown) => void;
}): () => void {
  const platform = nativePlatform();
  if (!platform) return () => {};

  const handles: Promise<PluginListenerHandle>[] = [
    FirebaseMessaging.addListener("tokenReceived", ({ token }) => {
      if (token) void saveToken(token, platform, handlers.lang());
    }),
    FirebaseMessaging.addListener("notificationActionPerformed", ({ notification }) => {
      const data = (notification?.data ?? {}) as { url?: unknown };
      handlers.onOpen(data.url ?? notification?.link);
    }),
  ];

  return () => {
    for (const handle of handles) {
      void handle.then((h) => h.remove()).catch(() => {});
    }
  };
}
