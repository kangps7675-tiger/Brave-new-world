/**
 * 예측 시장 칸을 보여 줄 접속 국가인가.
 *
 * 한국은 2026-08-18 방송통신심의위원회가 Polymarket 접속 차단을 의결했다. 국내 방문자에게는 칩, 창, 연관 시장 줄을 모두 숨긴다.
 * 접속 국가는 서버만 안다(CF-IPCountry, 없으면 x-vercel-ip-country). 헤더가 없으면 모르는 것으로 두고 보여 준다.
 */

export const POLYMARKET_BLOCKED_COUNTRIES: readonly string[] = ["KR"];

type HeaderReader = { get(name: string): string | null };

export function visitorCountryFromHeaders(headers: HeaderReader): string | null {
  for (const name of ["cf-ipcountry", "x-vercel-ip-country"]) {
    const code = headers.get(name)?.trim().toUpperCase();
    if (code && /^[A-Z]{2}$/.test(code) && code !== "XX" && code !== "T1") return code;
  }
  return null;
}

export function isPolymarketBlockedCountry(country: string | null | undefined): boolean {
  return Boolean(country) && POLYMARKET_BLOCKED_COUNTRIES.includes(String(country).toUpperCase());
}
