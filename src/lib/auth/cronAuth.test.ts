import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  __resetAuthThrottleForTests,
  authorizeCronRequest,
  bearerToken,
  isAuthThrottled,
  safeEqual,
  verifySecretAttempt,
} from "./cronAuth";

const ORIGINAL_ENV = { ...process.env };

function req(headers: Record<string, string> = {}, url = "https://example.test/api/warm") {
  return new Request(url, { headers });
}

function setNodeEnv(value: "production" | "development" | "test") {
  Object.defineProperty(process.env, "NODE_ENV", {
    value,
    configurable: true,
    writable: true,
    enumerable: true,
  });
}

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV };
  delete process.env.INGEST_CRON_SECRET;
  delete process.env.NEWS_WARM_SECRET;
  __resetAuthThrottleForTests();
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("safeEqual", () => {
  it("같은 문자열은 통과", () => {
    expect(safeEqual("hunter2", "hunter2")).toBe(true);
  });

  it("다른 문자열·다른 길이는 거부", () => {
    expect(safeEqual("hunter2", "hunter3")).toBe(false);
    expect(safeEqual("short", "muchlongersecret")).toBe(false);
    expect(safeEqual("", "x")).toBe(false);
  });

  it("멀티바이트 문자도 정확히 비교", () => {
    expect(safeEqual("시크릿", "시크릿")).toBe(true);
    expect(safeEqual("시크릿", "시크릯")).toBe(false);
  });
});

describe("bearerToken", () => {
  it("Bearer 접두사를 떼고 토큰만 반환", () => {
    expect(bearerToken(req({ authorization: "Bearer abc123" }))).toBe("abc123");
  });

  it("Bearer 가 아니면 빈 문자열", () => {
    expect(bearerToken(req({ authorization: "Basic abc123" }))).toBe("");
    expect(bearerToken(req())).toBe("");
  });
});

describe("authorizeCronRequest", () => {
  it("시크릿이 맞으면 통과", () => {
    process.env.INGEST_CRON_SECRET = "s3cret";
    expect(authorizeCronRequest(req({ authorization: "Bearer s3cret" }))).toBe(true);
  });

  it("시크릿이 틀리면 거부", () => {
    process.env.INGEST_CRON_SECRET = "s3cret";
    expect(authorizeCronRequest(req({ authorization: "Bearer wrong" }))).toBe(false);
    expect(authorizeCronRequest(req())).toBe(false);
  });

  it("쿼리 파라미터 시크릿은 더 이상 인증되지 않는다 (HIGH-02)", () => {
    process.env.INGEST_CRON_SECRET = "s3cret";
    const r = req({}, "https://example.test/api/warm?secret=s3cret");
    expect(authorizeCronRequest(r)).toBe(false);
  });

  it("시크릿 미설정 + 프로덕션 → 거부 (fail-closed, CRIT-01)", () => {
    setNodeEnv("production");
    expect(authorizeCronRequest(req())).toBe(false);
    expect(authorizeCronRequest(req({ authorization: "Bearer anything" }))).toBe(false);
  });

  it("시크릿 미설정 + 개발 → 통과 (로컬 편의)", () => {
    setNodeEnv("development");
    expect(authorizeCronRequest(req())).toBe(true);
  });

  it("envKeys 를 순서대로 확인한다", () => {
    process.env.NEWS_WARM_SECRET = "fallback";
    const r = req({ authorization: "Bearer fallback" });
    expect(authorizeCronRequest(r, ["INGEST_CRON_SECRET", "NEWS_WARM_SECRET"])).toBe(true);
  });

  it("같은 IP 에서 오답이 쏟이면 정답도 잠시 거부한다 — 다른 IP 는 영향 없다", () => {
    process.env.INGEST_CRON_SECRET = "s3cret";
    const attacker = (token: string) =>
      req({ authorization: `Bearer ${token}`, "cf-connecting-ip": "203.0.113.50" });
    for (let i = 0; i < 20; i += 1) {
      expect(authorizeCronRequest(attacker(`wrong-${i}`))).toBe(false);
    }
    expect(isAuthThrottled(attacker(""), "cron:INGEST_CRON_SECRET")).toBe(true);
    expect(authorizeCronRequest(attacker("s3cret"))).toBe(false);

    const otherIp = req({ authorization: "Bearer s3cret", "cf-connecting-ip": "198.51.100.8" });
    expect(authorizeCronRequest(otherIp)).toBe(true);
  });

  it("빈 토큰 요청은 실패 횟수에 넣지 않는다", () => {
    process.env.INGEST_CRON_SECRET = "s3cret";
    const bare = () => req({ "cf-connecting-ip": "192.0.2.77" });
    for (let i = 0; i < 30; i += 1) expect(authorizeCronRequest(bare())).toBe(false);
    expect(isAuthThrottled(bare(), "cron:INGEST_CRON_SECRET")).toBe(false);
    const ok = req({ authorization: "Bearer s3cret", "cf-connecting-ip": "192.0.2.77" });
    expect(authorizeCronRequest(ok)).toBe(true);
  });

  it("verifySecretAttempt 성공 시 실패 기록을 지운다", () => {
    const r = (token: string) =>
      req({ "cf-connecting-ip": "203.0.113.9", authorization: `Bearer ${token}` });
    expect(verifySecretAttempt(r("bad"), "custom", "bad", "good")).toBe(false);
    expect(verifySecretAttempt(r("good"), "custom", "good", "good")).toBe(true);
    // 다시 잠금 거리까지 실패해도 이전 성공이 카운트를 지웠으므로 바로 잠기지 않는다
    for (let i = 0; i < 19; i += 1) {
      expect(verifySecretAttempt(r(`bad-${i}`), "custom", `bad-${i}`, "good")).toBe(false);
    }
    expect(isAuthThrottled(r(""), "custom")).toBe(false);
  });
});
