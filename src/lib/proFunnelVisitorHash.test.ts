import { describe, expect, it } from "vitest";
import {
  clientIpFromHeaders,
  computeVisitorHash,
  normalizeClientIp,
  resolveVisitorHashSalt,
  visitorHashFromRequest,
} from "@/lib/proFunnelVisitorHash";

const IP = "203.0.113.42";
const UA = "Mozilla/5.0 (Linux; Android 14) CrossCheckGlobe/1.0";
const SALT = "test-salt-for-pro-funnel";

describe("Pro 퍼널 방문자 해시 — 익명·단방향", () => {
  it("SHA-256 16진수 64자리를 돌려준다", () => {
    const hash = computeVisitorHash({ ip: IP, userAgent: UA, salt: SALT });
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("같은 IP·UA·salt는 같은 해시 — 고유 인원 집계가 가능하다", () => {
    const a = computeVisitorHash({ ip: IP, userAgent: UA, salt: SALT });
    const b = computeVisitorHash({ ip: IP, userAgent: UA, salt: SALT });
    expect(a).toBe(b);
  });

  it("IP·UA·salt 중 하나라도 다르면 다른 해시", () => {
    const base = computeVisitorHash({ ip: IP, userAgent: UA, salt: SALT });
    expect(computeVisitorHash({ ip: "203.0.113.43", userAgent: UA, salt: SALT })).not.toBe(base);
    expect(computeVisitorHash({ ip: IP, userAgent: `${UA} Safari`, salt: SALT })).not.toBe(base);
    expect(computeVisitorHash({ ip: IP, userAgent: UA, salt: "other-salt" })).not.toBe(base);
  });

  it("원문 IP·UA가 결과에 남지 않는다 — 해시 문자열만 돌려준다", () => {
    const hash = computeVisitorHash({ ip: IP, userAgent: UA, salt: SALT });
    expect(hash).not.toContain(IP);
    expect(hash).not.toContain("203.0.113");
    expect(hash).not.toContain("Mozilla");
    expect(hash).not.toContain("Android");
    // salt가 없었다면(순수 SHA-256) 나왔을 값과도 다르다 — salt가 섞여 사전 대입을 막는다
    const unsalted = computeVisitorHash({ ip: IP, userAgent: UA, salt: "" });
    expect(unsalted).not.toBe(hash);
  });

  it("X-Forwarded-For 체인은 맨 앞 클라이언트 IP만 쓴다 — 프록시가 바뀌어도 같은 사람", () => {
    expect(normalizeClientIp(" 203.0.113.42 , 10.0.0.1, 10.0.0.2")).toBe("203.0.113.42");
    expect(normalizeClientIp("")).toBe("");
    const headersA = new Headers({ "x-forwarded-for": `${IP}, 10.0.0.1`, "user-agent": UA });
    const headersB = new Headers({ "x-forwarded-for": `${IP}, 10.0.0.9`, "user-agent": UA });
    const hashA = visitorHashFromRequest(new Request("https://x.test/api/track", { headers: headersA }), SALT);
    const hashB = visitorHashFromRequest(new Request("https://x.test/api/track", { headers: headersB }), SALT);
    expect(hashA).toBe(hashB);
    expect(hashA).toBe(computeVisitorHash({ ip: IP, userAgent: UA, salt: SALT }));
  });

  it("헤더 우선순위: X-Forwarded-For → X-Real-IP → CF-Connecting-IP", () => {
    expect(clientIpFromHeaders(new Headers({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
    expect(clientIpFromHeaders(new Headers({ "cf-connecting-ip": "198.51.100.8" }))).toBe("198.51.100.8");
    expect(
      clientIpFromHeaders(
        new Headers({ "x-forwarded-for": "198.51.100.9", "x-real-ip": "198.51.100.7" }),
      ),
    ).toBe("198.51.100.9");
    expect(clientIpFromHeaders(new Headers())).toBe("");
  });

  it("salt는 전용 env 우선, 없으면 기존 서버 비밀을 쓴다", () => {
    expect(resolveVisitorHashSalt({ PRO_FUNNEL_HASH_SALT: "  dedicated  " })).toBe("dedicated");
    expect(
      resolveVisitorHashSalt({ INGEST_CRON_SECRET: "ingest", CASE_EDITOR_SECRET: "case" }),
    ).toBe("ingest");
    expect(resolveVisitorHashSalt({ CASE_EDITOR_SECRET: "case" })).toBe("case");
    expect(resolveVisitorHashSalt({})).toBe("verdictglobe-pro-funnel-v1");
  });
});
