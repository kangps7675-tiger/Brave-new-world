import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  issueSessionToken,
  readSessionCookie,
  resolveSessionSigningSecret,
  verifySessionToken,
} from "@/lib/auth/sessionToken";

const SAVED = { ...process.env };

describe("vg_session 서명 토큰", () => {
  beforeEach(() => {
    delete process.env.SESSION_SIGNING_SECRET;
    process.env.INGEST_CRON_SECRET = "unit-test-ingest-secret";
  });
  afterEach(() => {
    process.env = { ...SAVED };
  });

  it("SESSION_SIGNING_SECRET 이 없으면 INGEST_CRON_SECRET 에서 결정적으로 파생한다", async () => {
    const a = await resolveSessionSigningSecret();
    const b = await resolveSessionSigningSecret();
    expect(a).toBeTruthy();
    expect(a).toBe(b);
    // 원문 시크릿을 그대로 쓰지 않는다
    expect(a).not.toContain("unit-test-ingest-secret");
  });

  it("전용 SESSION_SIGNING_SECRET 이 있으면 그것을 우선한다", async () => {
    process.env.SESSION_SIGNING_SECRET = "explicit-secret";
    expect(await resolveSessionSigningSecret()).toBe("explicit-secret");
  });

  it("발급한 토큰은 검증을 통과하고, 변조하면 거부한다", async () => {
    const now = 1_800_000_000_000;
    const token = await issueSessionToken(now);
    expect(token).toBeTruthy();
    expect(await verifySessionToken(token, now + 1_000)).toBe(true);
    // 서명 변조
    const parts = token!.split(".");
    const tamperedSig = `${parts[0]}.${parts[1]}.${parts[2]}.${parts[3]!.slice(0, -2)}AA`;
    expect(await verifySessionToken(tamperedSig, now + 1_000)).toBe(false);
    // 만료 시각 변조
    const tamperedExp = `${parts[0]}.${Number(parts[1]) + 99_999}.${parts[2]}.${parts[3]}`;
    expect(await verifySessionToken(tamperedExp, now + 1_000)).toBe(false);
  });

  it("만료된 토큰과 다른 시크릿으로 서명한 토큰은 거부한다", async () => {
    const now = 1_800_000_000_000;
    const token = await issueSessionToken(now, "secret-a");
    expect(await verifySessionToken(token, now + (SESSION_TTL_SECONDS + 1) * 1000, "secret-a")).toBe(false);
    expect(await verifySessionToken(token, now + 1_000, "secret-b")).toBe(false);
  });

  it("과도하게 먼 미래 만료는 거부한다", async () => {
    const now = 1_800_000_000_000;
    const token = await issueSessionToken(now, "secret-a");
    const parts = token!.split(".");
    const farFuture = `${parts[0]}.${now + 10 * 365 * 24 * 3600 * 1000}.${parts[2]}.${parts[3]}`;
    expect(await verifySessionToken(farFuture, now + 1_000, "secret-a")).toBe(false);
  });

  it("과도하게 긴 토큰과 형식이 어그러진 토큰은 거부한다", async () => {
    const now = 1_800_000_000_000;
    const token = await issueSessionToken(now, "secret-a");
    expect(token).toBeTruthy();
    // HMAC 전에 길이 상한으로 끊는다 — 쿠키로 CPU 를 소진시키는 요청 방어
    const huge = `v1.${now + 1000}.${'a'.repeat(16)}.${'b'.repeat(300)}`;
    expect(await verifySessionToken(huge, now + 1_000, "secret-a")).toBe(false);
    expect(await verifySessionToken(`${token}${'x'.repeat(300)}`, now + 1_000, "secret-a")).toBe(false);

    const parts = token!.split(".");
    // 만료가 숫자가 아니거나 서명 길이가 32바이트(43자)가 아니면 거부
    expect(await verifySessionToken(`v1.1e12.${parts[2]}.${parts[3]}`, now + 1_000, "secret-a")).toBe(false);
    expect(await verifySessionToken(`v1.${parts[1]}.${parts[2]}.${parts[3]!.slice(0, 20)}`, now + 1_000, "secret-a")).toBe(false);
    expect(await verifySessionToken(`v1.${parts[1]}.bad nonce!.${parts[3]}`, now + 1_000, "secret-a")).toBe(false);
  });

  it("Cookie 헤더에서 vg_session 값만 꺼낸다", () => {
    const request = new Request("https://crosscheckglobe.com/api/translate-text", {
      headers: { cookie: `foo=1; ${SESSION_COOKIE_NAME}=abc.def.ghi.jkl; bar=2` },
    });
    expect(readSessionCookie(request)).toBe("abc.def.ghi.jkl");
  });

  it("쿠키가 없으면 null", () => {
    expect(readSessionCookie(new Request("https://crosscheckglobe.com/"))).toBeNull();
  });
});
