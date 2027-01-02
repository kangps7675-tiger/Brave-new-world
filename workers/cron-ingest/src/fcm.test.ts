import { describe, expect, it } from "vitest";
import {
  buildFcmMessage,
  classifyFcmResponse,
  parseServiceAccount,
  signServiceAccountJwt,
} from "./fcm";

function toPem(buf: ArrayBuffer): string {
  const b64 = Buffer.from(buf).toString("base64");
  const lines = b64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN PRIVATE KEY-----\n${lines.join("\n")}\n-----END PRIVATE KEY-----\n`; // security-guard-ignore: PEM 머리말 문자열(실제 키 아님)
}

function decodePart(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
}

describe("parseServiceAccount", () => {
  it("서비스 계정 JSON에서 필요한 값만 꺼낸다", () => {
    const account = parseServiceAccount(
      JSON.stringify({
        type: "service_account",
        project_id: "cv-app",
        client_email: "push@cv-app.iam.gserviceaccount.com",
        private_key: "-----BEGIN PRIVATE KEY-----\nAAA\n-----END PRIVATE KEY-----\n", // security-guard-ignore: PEM 머리말 문자열(실제 키 아님)
      }),
    );
    expect(account).toEqual({
      projectId: "cv-app",
      clientEmail: "push@cv-app.iam.gserviceaccount.com",
      privateKeyPem: "-----BEGIN PRIVATE KEY-----\nAAA\n-----END PRIVATE KEY-----\n", // security-guard-ignore: PEM 머리말 문자열(실제 키 아님)
      tokenUri: "https://oauth2.googleapis.com/token",
    });
  });

  it("비었거나 깨졌거나 키가 없으면 null", () => {
    expect(parseServiceAccount(undefined)).toBeNull();
    expect(parseServiceAccount("")).toBeNull();
    expect(parseServiceAccount("{not json")).toBeNull();
    expect(parseServiceAccount(JSON.stringify({ project_id: "x", client_email: "y" }))).toBeNull();
  });
});

describe("signServiceAccountJwt", () => {
  it("RS256으로 서명하고 FCM 범위를 담는다", async () => {
    const pair = (await crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const exported = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
    if (!(exported instanceof ArrayBuffer)) throw new Error("PKCS#8 내보내기 결과가 ArrayBuffer가 아닙니다");
    const pem = toPem(exported);
    const jwt = await signServiceAccountJwt(
      {
        projectId: "cv-app",
        clientEmail: "push@cv-app.iam.gserviceaccount.com",
        privateKeyPem: pem,
        tokenUri: "https://oauth2.googleapis.com/token",
      },
      1_700_000_000,
    );
    const [header, claims, sig] = jwt.split(".");
    expect(decodePart(header)).toEqual({ alg: "RS256", typ: "JWT" });
    expect(decodePart(claims)).toMatchObject({
      iss: "push@cv-app.iam.gserviceaccount.com",
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: 1_700_000_000,
      exp: 1_700_003_600,
    });
    const ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      pair.publicKey,
      Buffer.from(sig, "base64url"),
      new TextEncoder().encode(`${header}.${claims}`),
    );
    expect(ok).toBe(true);
  });
});

describe("buildFcmMessage", () => {
  it("안드로이드 채널과 iOS 소리, 누르면 열 경로를 담는다", () => {
    const msg = buildFcmMessage("tok", {
      title: "호르무즈 상황 변화",
      body: "UKMTO 경보 1건",
      url: "/issues/hormuz",
      tag: "ukmto-42",
    });
    expect(msg.token).toBe("tok");
    expect(msg.notification).toEqual({ title: "호르무즈 상황 변화", body: "UKMTO 경보 1건" });
    expect(msg.data).toEqual({ url: "/issues/hormuz", tag: "ukmto-42" });
    expect(msg.android.notification.channel_id).toBe("alerts");
    expect(msg.android.collapse_key).toBe("ukmto-42");
    expect(msg.apns.headers["apns-collapse-id"]).toBe("ukmto-42");
    expect(msg.apns.payload.aps.sound).toBe("default");
  });

  it("경로와 태그가 없으면 첫 화면과 기본 태그", () => {
    const msg = buildFcmMessage("tok", { title: "t" });
    expect(msg.data).toEqual({ url: "/", tag: "cv-push" });
    expect(msg.notification.body).toBe("");
  });
});

describe("classifyFcmResponse", () => {
  it("2xx는 보냄", () => {
    expect(classifyFcmResponse(200, "")).toBe("sent");
  });

  it("앱이 지워졌거나 다른 프로젝트 토큰이면 지운다", () => {
    const unregistered = JSON.stringify({
      error: {
        status: "NOT_FOUND",
        details: [
          { "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode: "UNREGISTERED" },
        ],
      },
    });
    expect(classifyFcmResponse(404, unregistered)).toBe("gone");
    const mismatch = JSON.stringify({
      error: { status: "PERMISSION_DENIED", details: [{ errorCode: "SENDER_ID_MISMATCH" }] },
    });
    expect(classifyFcmResponse(403, mismatch)).toBe("gone");
    const badToken = JSON.stringify({
      error: {
        status: "INVALID_ARGUMENT",
        message: "The registration token is not a valid FCM registration token",
      },
    });
    expect(classifyFcmResponse(400, badToken)).toBe("gone");
  });

  it("서버 쪽 문제나 한도 초과는 토큰을 남긴다", () => {
    expect(classifyFcmResponse(500, "oops")).toBe("failed");
    const quota = JSON.stringify({
      error: { status: "RESOURCE_EXHAUSTED", details: [{ errorCode: "QUOTA_EXCEEDED" }] },
    });
    expect(classifyFcmResponse(429, quota)).toBe("failed");
    const badMessage = JSON.stringify({
      error: { status: "INVALID_ARGUMENT", message: "Invalid value at 'message.data'" },
    });
    expect(classifyFcmResponse(400, badMessage)).toBe("failed");
  });
});
