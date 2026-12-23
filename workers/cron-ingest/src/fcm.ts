/**
 * 앱 푸시 — Firebase Cloud Messaging HTTP v1 (Cloudflare Workers / Web Crypto)
 *
 * 안드로이드는 FCM이 바로 보내고, iOS는 Firebase 프로젝트에 올린 APNs 키로 FCM이 대신 보낸다.
 * 서비스 계정 JSON(FCM_SERVICE_ACCOUNT_JSON)으로 OAuth 토큰을 받아 쓴다. 토큰은 50분 동안 재사용한다.
 */

import { NATIVE_PUSH_CHANNEL_ID } from "../../../src/lib/native/pushToken";

export type FcmServiceAccount = {
  projectId: string;
  clientEmail: string;
  privateKeyPem: string;
  tokenUri: string;
};

export type FcmMessageInput = {
  title: string;
  body?: string;
  url?: string;
  tag?: string;
};

export type FcmSendOutcome = "sent" | "gone" | "failed";

const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";
const TTL_SECONDS = 60 * 60 * 12;

/** 서비스 계정 JSON을 읽는다. 필요한 값이 빠졌으면 null. */
export function parseServiceAccount(raw: string | undefined | null): FcmServiceAccount | null {
  const text = (raw || "").trim();
  if (!text) return null;
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  const projectId = typeof obj.project_id === "string" ? obj.project_id.trim() : "";
  const clientEmail = typeof obj.client_email === "string" ? obj.client_email.trim() : "";
  const privateKeyPem = typeof obj.private_key === "string" ? obj.private_key : "";
  const tokenUri =
    typeof obj.token_uri === "string" && obj.token_uri.startsWith("https://")
      ? obj.token_uri
      : DEFAULT_TOKEN_URI;
  if (!projectId || !clientEmail || !privateKeyPem.includes("PRIVATE KEY")) return null;
  return { projectId, clientEmail, privateKeyPem, tokenUri };
}

function base64UrlFromBytes(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlFromString(text: string): string {
  return base64UrlFromBytes(new TextEncoder().encode(text));
}

function pemToPkcs8(pem: string): ArrayBuffer {
  const body = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "") // security-guard-ignore: PEM 머리말 문자열(실제 키 아님)
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\\n/g, "")
    .replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** OAuth 토큰 교환에 쓰는 서명된 JWT. */
export async function signServiceAccountJwt(
  account: FcmServiceAccount,
  nowSeconds: number,
): Promise<string> {
  const header = base64UrlFromString(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64UrlFromString(
    JSON.stringify({
      iss: account.clientEmail,
      scope: FCM_SCOPE,
      aud: account.tokenUri,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToPkcs8(account.privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const input = `${header}.${claims}`;
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(input),
  );
  return `${input}.${base64UrlFromBytes(new Uint8Array(sig))}`;
}

let cachedAccessToken: { clientEmail: string; token: string; expiresAt: number } | null = null;

async function getAccessToken(account: FcmServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (
    cachedAccessToken &&
    cachedAccessToken.clientEmail === account.clientEmail &&
    cachedAccessToken.expiresAt - 600 > now
  ) {
    return cachedAccessToken.token;
  }
  const assertion = await signServiceAccountJwt(account, now);
  const res = await fetch(account.tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }).toString(),
  });
  if (!res.ok) {
    throw new Error(`FCM OAuth ${res.status}`);
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error("FCM OAuth: no access_token");
  cachedAccessToken = {
    clientEmail: account.clientEmail,
    token: json.access_token,
    expiresAt: now + (json.expires_in ?? 3600),
  };
  return json.access_token;
}

/** apns-collapse-id는 64바이트까지만 받는다. */
function collapseId(tag: string): string {
  const bytes = new TextEncoder().encode(tag);
  if (bytes.length <= 64) return tag;
  return tag.slice(0, 32);
}

/** FCM v1 messages:send 본문의 message 부분. data 값은 모두 문자열이어야 한다. */
export function buildFcmMessage(token: string, input: FcmMessageInput) {
  const tag = (input.tag || "cv-push").slice(0, 120);
  const url = input.url || "/";
  return {
    token,
    notification: { title: input.title, body: input.body || "" },
    data: { url, tag },
    android: {
      ttl: `${TTL_SECONDS}s`,
      collapse_key: tag,
      notification: { channel_id: NATIVE_PUSH_CHANNEL_ID, tag },
    },
    apns: {
      headers: {
        "apns-collapse-id": collapseId(tag),
        "apns-expiration": String(Math.floor(Date.now() / 1000) + TTL_SECONDS),
      },
      payload: { aps: { sound: "default" } },
    },
  };
}

/**
 * 응답을 보고 토큰을 지울지 정한다.
 * 앱 삭제·토큰 교체(UNREGISTERED), 다른 프로젝트 토큰(SENDER_ID_MISMATCH), 망가진 토큰이면 gone.
 */
export function classifyFcmResponse(status: number, bodyText: string): FcmSendOutcome {
  if (status >= 200 && status < 300) return "sent";
  let code = "";
  let message = "";
  try {
    const json = JSON.parse(bodyText) as {
      error?: { status?: string; message?: string; details?: { errorCode?: string }[] };
    };
    const detail = json.error?.details?.find((d) => typeof d?.errorCode === "string");
    code = detail?.errorCode || json.error?.status || "";
    message = json.error?.message || "";
  } catch {
    // 본문이 JSON이 아니면 상태 코드만 본다.
  }
  if (code === "UNREGISTERED" || code === "SENDER_ID_MISMATCH") return "gone";
  if (status === 404) return "gone";
  if (status === 400 && /registration token/i.test(message)) return "gone";
  return "failed";
}

/** 토큰 하나에 보낸다. 네트워크 오류는 failed. */
export async function sendFcm(
  account: FcmServiceAccount,
  token: string,
  input: FcmMessageInput,
): Promise<FcmSendOutcome> {
  const accessToken = await getAccessToken(account);
  try {
    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.projectId)}/messages:send`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ message: buildFcmMessage(token, input) }),
      },
    );
    const text = res.ok ? "" : await res.text();
    return classifyFcmResponse(res.status, text);
  } catch {
    return "failed";
  }
}

/** 테스트에서 캐시를 비운다. */
export function resetFcmTokenCacheForTest() {
  cachedAccessToken = null;
}
