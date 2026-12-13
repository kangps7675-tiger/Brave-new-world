import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isPolymarketBlockedCountry, visitorCountryFromHeaders } from "./regionGate";

const h = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });

describe("예측 시장 접속 국가 게이트", () => {
  it("한국은 막고 다른 나라는 연다", () => {
    expect(isPolymarketBlockedCountry("KR")).toBe(true);
    expect(isPolymarketBlockedCountry("kr")).toBe(true);
    expect(isPolymarketBlockedCountry("US")).toBe(false);
  });
  it("나라를 모르면 막지 않는다", () => {
    expect(isPolymarketBlockedCountry(null)).toBe(false);
    expect(visitorCountryFromHeaders(h({}))).toBeNull();
    expect(visitorCountryFromHeaders(h({ "cf-ipcountry": "XX" }))).toBeNull();
  });
  it("CF 헤더를 먼저, 없으면 Vercel 헤더를 읽는다", () => {
    expect(visitorCountryFromHeaders(h({ "cf-ipcountry": "kr", "x-vercel-ip-country": "US" }))).toBe("KR");
    expect(visitorCountryFromHeaders(h({ "x-vercel-ip-country": "JP" }))).toBe("JP");
  });
  it("대시보드 칩과 연관 시장 줄은 게이트 뒤에만 그려진다", () => {
    const dash = readFileSync("src/components/GlobeDashboard.tsx", "utf8");
    expect(dash).toMatch(/predictionMarketAllowed \? \(\s*<PolymarketNavChip/);
    const match = readFileSync("src/components/globe/polymarket/PolymarketCaseMatch.tsx", "utf8");
    expect(match).toContain("if (!allowed || !match) return null");
  });
});
