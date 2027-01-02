/**
 * Web Push — D1 구독 저장 + VAPID 발송 (Cloudflare Workers / Web Crypto)
 * 앱 푸시(FCM) 토큰도 여기서 저장하고 같이 보낸다. 실제 FCM 호출은 fcm.ts.
 */
import {
  buildPushPayload,
  type PushMessage,
  type PushSubscription,
  type VapidKeys,
} from "@block65/webcrypto-web-push";
import type { IngestEnv } from "./env";
import {
  parseServiceAccount,
  sendFcm,
  type FcmMessageInput,
  type FcmSendOutcome,
  type FcmServiceAccount,
} from "./fcm";

export type StoredPushSub = {
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  lang: string | null;
};

export async function upsertPushSubscription(
  db: D1Database,
  row: {
    endpoint: string;
    p256dh: string;
    auth: string;
    userAgent: string | null;
    lang: string | null;
  },
) {
  await db
    .prepare(
      `INSERT INTO push_subscriptions (endpoint, p256dh, auth, user_agent, lang, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))
       ON CONFLICT(endpoint) DO UPDATE SET
         p256dh = excluded.p256dh,
         auth = excluded.auth,
         user_agent = excluded.user_agent,
         lang = excluded.lang,
         updated_at = datetime('now')`,
    )
    .bind(row.endpoint, row.p256dh, row.auth, row.userAgent, row.lang)
    .run();
}

export async function deletePushSubscription(db: D1Database, endpoint: string) {
  await db.prepare(`DELETE FROM push_subscriptions WHERE endpoint = ?`).bind(endpoint).run();
}

export async function listPushSubscriptions(
  db: D1Database,
  limit = 500,
): Promise<StoredPushSub[]> {
  const res = await db
    .prepare(
      `SELECT endpoint, p256dh, auth, user_agent, lang
       FROM push_subscriptions
       ORDER BY updated_at DESC
       LIMIT ?`,
    )
    .bind(Math.min(Math.max(limit, 1), 2000))
    .all<StoredPushSub>();
  return res.results ?? [];
}

function vapidFromEnv(env: IngestEnv): VapidKeys | null {
  const privateKey = (env.VAPID_PRIVATE_KEY || "").trim();
  const publicKey = (env.VAPID_PUBLIC_KEY || "").trim();
  const subject = (env.VAPID_SUBJECT || "mailto:kangps7675@gmail.com").trim();
  if (!privateKey || !publicKey) return null;
  return { subject, publicKey, privateKey };
}

export type PushSendResult = {
  ok: boolean;
  attempted: number;
  sent: number;
  gone: number;
  failed: number;
  error?: string;
  /** 웹 푸시만의 수. VAPID 키가 없으면 없음. */
  web?: { attempted: number; sent: number; gone: number; failed: number };
  /** 앱 푸시(FCM)만의 수. 서비스 계정이 없으면 없음. */
  native?: { attempted: number; sent: number; gone: number; failed: number };
};

export type NativePushToken = {
  token: string;
  platform: string;
  lang: string | null;
};

export async function upsertNativePushToken(
  db: D1Database,
  row: { token: string; platform: "android" | "ios"; lang: string | null },
) {
  await db
    .prepare(
      `INSERT INTO native_push_tokens (token, platform, lang, created_at, updated_at)
       VALUES (?, ?, ?, datetime('now'), datetime('now'))
       ON CONFLICT(token) DO UPDATE SET
         platform = excluded.platform,
         lang = excluded.lang,
         updated_at = datetime('now')`,
    )
    .bind(row.token, row.platform, row.lang)
    .run();
}

export async function deleteNativePushToken(db: D1Database, token: string) {
  await db.prepare(`DELETE FROM native_push_tokens WHERE token = ?`).bind(token).run();
}

export async function listNativePushTokens(
  db: D1Database,
  limit = 2000,
): Promise<NativePushToken[]> {
  const res = await db
    .prepare(
      `SELECT token, platform, lang
       FROM native_push_tokens
       ORDER BY updated_at DESC
       LIMIT ?`,
    )
    .bind(Math.min(Math.max(limit, 1), 5000))
    .all<NativePushToken>();
  return res.results ?? [];
}

type PushLangFilter = "ko" | "en" | "unset" | undefined;

/** ko: en이 아닌 전부(미기입 포함) / en: 영어만 / unset: 미기입만 / 생략: 전체 */
export function matchesPushLang(lang: string | null, filter: PushLangFilter): boolean {
  const l = (lang || "").toLowerCase().trim();
  if (filter === "ko") return !l.startsWith("en");
  if (filter === "en") return l.startsWith("en");
  if (filter === "unset") return !l;
  return true;
}

type ChannelCount = { attempted: number; sent: number; gone: number; failed: number };

type WebPushDelivery = "sent" | "gone" | "failed";

async function deliverWebPush(
  env: IngestEnv,
  vapid: VapidKeys,
  subscription: PushSubscription,
  pushMessage: PushMessage,
): Promise<WebPushDelivery> {
  try {
    const init = await buildPushPayload(pushMessage, subscription, vapid);
    // 암호화된 Uint8Array 본문은 Workers와 DOM의 BodyInit 타입 선언이 다르다.
    const res = await fetch(subscription.endpoint, init as unknown as RequestInit);
    if (res.status === 201 || res.status === 200) return "sent";
    if (res.status === 404 || res.status === 410) {
      await deletePushSubscription(env.DB, subscription.endpoint);
      return "gone";
    }
    return "failed";
  } catch {
    return "failed";
  }
}

/**
 * 구독 하나에만 웹 푸시를 보낸다 — 교차 조건 경보처럼 구독자별 문구가 다른 발송에 쓴다.
 * 404·410(만료)이면 push_subscriptions 에서 지우고 "gone"을 돌려준다.
 */
export async function sendPushToSubscription(
  env: IngestEnv,
  subscription: { endpoint: string; p256dh: string; auth: string },
  message: { title: string; body?: string; url?: string; tag?: string },
  opts?: { urgency?: "low" | "high" | "normal" },
): Promise<WebPushDelivery | "no_vapid"> {
  const vapid = vapidFromEnv(env);
  if (!vapid) return "no_vapid";
  const normalized = {
    title: message.title,
    body: message.body || "",
    url: message.url || "/",
    tag: message.tag || "cv-push",
  };
  const pushMessage: PushMessage = {
    data: JSON.stringify(normalized),
    options: { ttl: 60 * 60 * 12, urgency: opts?.urgency ?? "high" },
  };
  const sub: PushSubscription = {
    endpoint: subscription.endpoint,
    expirationTime: null,
    keys: { p256dh: subscription.p256dh, auth: subscription.auth },
  };
  return deliverWebPush(env, vapid, sub, pushMessage);
}

async function broadcastWebPush(
  env: IngestEnv,
  vapid: VapidKeys,
  payloadJson: string,
  filter: PushLangFilter,
): Promise<ChannelCount> {
  const rows = (await listPushSubscriptions(env.DB)).filter((r) =>
    matchesPushLang(r.lang, filter),
  );

  const pushMessage: PushMessage = {
    data: payloadJson,
    options: { ttl: 60 * 60 * 12, urgency: "normal" },
  };

  let sent = 0;
  let gone = 0;
  let failed = 0;

  for (const row of rows) {
    const subscription: PushSubscription = {
      endpoint: row.endpoint,
      expirationTime: null,
      keys: { p256dh: row.p256dh, auth: row.auth },
    };
    const outcome = await deliverWebPush(env, vapid, subscription, pushMessage);
    if (outcome === "sent") sent += 1;
    else if (outcome === "gone") gone += 1;
    else failed += 1;
  }

  return { attempted: rows.length, sent, gone, failed };
}

async function broadcastNativePush(
  env: IngestEnv,
  account: FcmServiceAccount,
  message: FcmMessageInput,
  filter: PushLangFilter,
): Promise<ChannelCount> {
  const rows = (await listNativePushTokens(env.DB)).filter((r) =>
    matchesPushLang(r.lang, filter),
  );
  let sent = 0;
  let gone = 0;
  let failed = 0;
  for (const row of rows) {
    let outcome: FcmSendOutcome;
    try {
      outcome = await sendFcm(account, row.token, message);
    } catch {
      // OAuth 토큰을 못 받으면 나머지도 실패하므로 여기서 멈춘다.
      failed += rows.length - sent - gone - failed;
      break;
    }
    if (outcome === "sent") sent += 1;
    else if (outcome === "gone") {
      gone += 1;
      await deleteNativePushToken(env.DB, row.token);
    } else failed += 1;
  }
  return { attempted: rows.length, sent, gone, failed };
}

/** 웹 푸시 구독과 앱(FCM) 토큰에 같은 알림을 보낸다. 404·410·UNREGISTERED는 구독을 지운다.
 *  lang: "ko" | "en" — 해당 언어만 / "unset" — lang 비어 있는 구독만 / 생략 — 전체
 *  attempted·sent·gone·failed는 두 채널 합계, web·native는 채널별 수.
 */
export async function broadcastPush(
  env: IngestEnv,
  message: { title: string; body?: string; url?: string; tag?: string },
  opts?: { lang?: "ko" | "en" | "unset" },
): Promise<PushSendResult> {
  const vapid = vapidFromEnv(env);
  const fcm = parseServiceAccount(env.FCM_SERVICE_ACCOUNT_JSON);
  if (!vapid && !fcm) {
    return {
      ok: false,
      attempted: 0,
      sent: 0,
      gone: 0,
      failed: 0,
      error: "VAPID keys not configured",
    };
  }

  const normalized = {
    title: message.title,
    body: message.body || "",
    url: message.url || "/",
    tag: message.tag || "cv-push",
  };

  const web = vapid
    ? await broadcastWebPush(env, vapid, JSON.stringify(normalized), opts?.lang)
    : undefined;
  const native = fcm
    ? await broadcastNativePush(env, fcm, normalized, opts?.lang)
    : undefined;

  const attempted = (web?.attempted ?? 0) + (native?.attempted ?? 0);
  const sent = (web?.sent ?? 0) + (native?.sent ?? 0);
  const gone = (web?.gone ?? 0) + (native?.gone ?? 0);
  const failed = (web?.failed ?? 0) + (native?.failed ?? 0);

  return {
    ok: failed === 0 || sent > 0,
    attempted,
    sent,
    gone,
    failed,
    web,
    native,
  };
}
