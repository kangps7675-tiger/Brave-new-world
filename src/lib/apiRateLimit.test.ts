import { afterEach, describe, expect, it, beforeEach, vi } from "vitest";
import {
  RATE_PRESETS,
  __rateLimitBucketCountForTests,
  __resetRateLimitBucketsForTests,
  checkIpRateLimit,
  clientIpFromRequest,
  enforceIpRateLimit,
} from "@/lib/apiRateLimit";

function req(ip = "1.2.3.4"): Request {
  return new Request("https://example.test/api/x", {
    headers: { "cf-connecting-ip": ip },
  });
}

describe("apiRateLimit", () => {
  beforeEach(() => {
    __resetRateLimitBucketsForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("allows up to limit then denies", () => {
    const cfg = { key: "test", limit: 2, windowMs: 60_000 };
    expect(checkIpRateLimit(req(), cfg).ok).toBe(true);
    expect(checkIpRateLimit(req(), cfg).ok).toBe(true);
    const denied = checkIpRateLimit(req(), cfg);
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.retryAfterSec).toBeGreaterThanOrEqual(1);
  });

  it("isolates buckets by IP and key", () => {
    const cfg = { key: "a", limit: 1, windowMs: 60_000 };
    expect(checkIpRateLimit(req("10.0.0.1"), cfg).ok).toBe(true);
    expect(checkIpRateLimit(req("10.0.0.1"), cfg).ok).toBe(false);
    expect(checkIpRateLimit(req("10.0.0.2"), cfg).ok).toBe(true);
    expect(checkIpRateLimit(req("10.0.0.1"), { ...cfg, key: "b" }).ok).toBe(true);
  });

  it("enforceIpRateLimit returns 429 Response", async () => {
    const cfg = { key: "enf", limit: 1, windowMs: 60_000 };
    expect(enforceIpRateLimit(req(), cfg)).toBeNull();
    const blocked = enforceIpRateLimit(req(), cfg);
    expect(blocked).not.toBeNull();
    expect(blocked!.status).toBe(429);
    const body = (await blocked!.json()) as { error: string };
    expect(body.error).toBe("rate_limited");
  });

  it("프로덕션에서는 위조한 x-forwarded-for 를 IP 키로 쓰지 않는다", () => {
    vi.stubEnv("NODE_ENV", "production");
    const spoofed = new Request("https://example.test/api/x", {
      headers: { "x-forwarded-for": "203.0.113.5" },
    });
    expect(clientIpFromRequest(spoofed)).toBe("unknown");

    const vercel = new Request("https://example.test/api/x", {
      headers: {
        "x-forwarded-for": "203.0.113.5",
        "x-real-ip": "198.51.100.7",
        "x-vercel-forwarded-for": "198.51.100.7",
      },
    });
    expect(clientIpFromRequest(vercel)).toBe("198.51.100.7");

    const cf = new Request("https://example.test/api/x", {
      headers: { "cf-connecting-ip": "192.0.2.9", "x-real-ip": "198.51.100.7" },
    });
    expect(clientIpFromRequest(cf)).toBe("192.0.2.9");
  });

  it("TRUST_PROXY_HEADERS=true 면 x-forwarded-for 첫 값을 쓴다", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TRUST_PROXY_HEADERS", "true");
    const r = new Request("https://example.test/api/x", {
      headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" },
    });
    expect(clientIpFromRequest(r)).toBe("203.0.113.5");
  });

  it("만료된 버킷은 쓸어내어 Map 이 무한히 커지지 않는다", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const cfg = { key: "flood", limit: 1, windowMs: 1_000 };
    for (let i = 0; i < 600; i += 1) {
      checkIpRateLimit(req(`10.1.${Math.floor(i / 250)}.${i % 250}`), cfg);
    }
    expect(__rateLimitBucketCountForTests()).toBe(600);
    vi.setSystemTime(new Date("2026-01-01T00:00:02Z"));
    checkIpRateLimit(req("10.9.9.9"), cfg);
    expect(__rateLimitBucketCountForTests()).toBeLessThan(10);
  });

  it("관리자 라우트 프리셋이 있다", () => {
    expect(RATE_PRESETS.adminSensitive.limit).toBeGreaterThan(0);
    expect(RATE_PRESETS.adminSensitive.windowMs).toBe(60_000);
  });
});
