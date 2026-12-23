import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  apiReadBlockedResponse,
  hasValidServerSecretHeader,
  isAllowedApiReadRequest,
  isPublicApiReadPath,
} from "./apiAccessGuard";

const SAVED = { ...process.env };

/** 아침 브리핑·트레이더 노트·심층 보고서 크론이 부르는 사이트 읽기 API 들 */
const BRIEFING_PATHS = [
  "/api/news-stream",
  "/api/official-docs",
  "/api/country-brief",
  "/api/stock-tickers",
  "/api/polymarket",
  "/api/polymarket/evidence",
  "/api/polymarket/whales",
  "/api/kalshi",
  "/api/layers/energy-anomalies",
  "/api/gps-jam",
  "/api/portwatch",
  "/api/eu-gas-storage",
  "/api/power-grid",
  "/api/treasury-auctions",
  "/api/dollar-liquidity",
  "/api/macro-desk",
  "/api/official-records",
  "/api/deep-report-sources",
];

function getRequest(path: string, headers: Record<string, string> = {}): Request {
  return new Request(`https://www.crosscheckglobe.com${path}`, { method: "GET", headers });
}

async function allowed(request: Request, pathname: string): Promise<boolean> {
  return isAllowedApiReadRequest({ request, pathname, verifySession: async () => false });
}

describe("/api 읽기 가드 — 내부 워커 인증", () => {
  beforeEach(() => {
    process.env.INGEST_CRON_SECRET = "guard-test-secret";
  });
  afterEach(() => {
    process.env = { ...SAVED };
  });

  it.each(BRIEFING_PATHS)("%s — 쿠키·Referer·시크릿이 없는 워커 요청은 차단한다(403)", async (path) => {
    // Cloudflare Workers 의 fetch 는 User-Agent 조차 보내지 않는다 — 그 상태가 바로 403 이다
    expect(isPublicApiReadPath(path)).toBe(false);
    const req = getRequest(path);
    expect(hasValidServerSecretHeader(req)).toBe(false);
    expect(await allowed(req, path)).toBe(false);
  });

  it.each(BRIEFING_PATHS)("%s — 틀린 시크릿 헤더도 차단한다", async (path) => {
    const req = getRequest(path, { authorization: "Bearer wrong-secret" });
    expect(hasValidServerSecretHeader(req)).toBe(false);
    expect(await allowed(req, path)).toBe(false);
  });

  it.each(BRIEFING_PATHS)("%s — INGEST_CRON_SECRET Bearer 가 일치하면 통과한다", async (path) => {
    const req = getRequest(path, { authorization: "Bearer guard-test-secret" });
    expect(hasValidServerSecretHeader(req)).toBe(true);
    expect(await allowed(req, path)).toBe(true);
  });

  it("다른 사이트에서 온(cross-site) 요청은 올바른 시크릿이 있어도 막는다", async () => {
    const req = getRequest("/api/news-stream", {
      authorization: "Bearer guard-test-secret",
      "sec-fetch-site": "cross-site",
      origin: "https://evil.example",
    });
    expect(await allowed(req, "/api/news-stream")).toBe(false);
  });

  it("시크릿이 비어 있는 서버(환경변수 미설정)에서는 어떤 Bearer 도 통과하지 못한다(fail-closed)", () => {
    delete process.env.INGEST_CRON_SECRET;
    expect(hasValidServerSecretHeader(getRequest("/api/news-stream", { authorization: "Bearer guard-test-secret" }))).toBe(false);
    expect(hasValidServerSecretHeader(getRequest("/api/news-stream", { authorization: "Bearer " }))).toBe(false);
  });

  it("시크릿이 비어 있으면 빈 Authorization 헤더로도 통과하지 못한다", () => {
    process.env.INGEST_CRON_SECRET = "   ";
    expect(hasValidServerSecretHeader(getRequest("/api/news-stream", { authorization: "Bearer " }))).toBe(false);
  });

  it("차단 응답은 403 + no-store + x-api-guard 헤더를 돌려준다", () => {
    const res = apiReadBlockedResponse();
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-api-guard")).toBe("read-session");
  });
});
