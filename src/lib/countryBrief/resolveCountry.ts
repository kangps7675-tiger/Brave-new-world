import type { CountryCode } from "./types";
import { COUNTRY_CODES } from "./types";

/**
 * 어느 나라를 먼저 펼칠까 — 요청 헤더가 먼저, 없으면 브라우저가 보내는 언어.
 *
 * 헤더: Cloudflare `CF-IPCountry`, 없으면 Vercel `x-vercel-ip-country`. IP를 저장하지 않고 두 글자만 읽는다.
 * 언어: `ko-KR`처럼 지역이 붙어 있으면 지역을 먼저 본다(영국 영어와 미국 영어가 갈린다).
 * 둘 다 없으면 화면 언어에 맞춰 한국어는 한국, 그 밖은 미국을 펼친다. 방문자는 위 칩에서 바로 바꿀 수 있다.
 */

type HeaderReader = { get(name: string): string | null };

function asCountry(raw: string | null | undefined): CountryCode | null {
  if (!raw) return null;
  const code = raw.trim().toUpperCase();
  if (code === "XX" || code === "T1") return null;
  return (COUNTRY_CODES as readonly string[]).includes(code) ? (code as CountryCode) : null;
}

/** 요청 헤더가 알려 주는 나라 */
export function resolveCountryFromHeaders(headers: HeaderReader): CountryCode | null {
  return asCountry(headers.get("cf-ipcountry")) ?? asCountry(headers.get("x-vercel-ip-country"));
}

/** 언어 코드가 가리키는 나라 — `en-GB`는 영국, `en`은 미국 */
const LANG_TO_COUNTRY: Readonly<Record<string, CountryCode>> = {
  ko: "KR",
  ja: "JP",
  zh: "CN",
  ru: "RU",
  de: "DE",
  hi: "IN",
  bn: "IN",
  ta: "IN",
  te: "IN",
  mr: "IN",
  en: "US",
};

export function resolveCountryFromLanguages(languages: readonly string[]): CountryCode | null {
  for (const raw of languages) {
    const tag = raw.trim();
    if (!tag) continue;
    const parts = tag.split("-");
    const base = parts[0].toLowerCase();
    const rest = parts.slice(1).map((p) => p.toLowerCase());
    // 지역이 지원 국가면 그 나라 — zh-TW는 대만, en-GB는 영국
    for (const piece of rest) {
      const byRegion = asCountry(piece);
      if (byRegion) return byRegion;
    }
    if (base === "zh" && rest.some((p) => p === "hant" || p === "hk" || p === "tw")) return "TW";
    const byLang = LANG_TO_COUNTRY[base];
    if (byLang) return byLang;
  }
  return null;
}

/** 화면이 처음 펼칠 나라 — 요청 헤더, 브라우저 언어, 마지막으로 화면 언어 */
export function resolveInitialCountry(input: {
  headers?: HeaderReader | null;
  languages?: readonly string[];
  lang?: "ko" | "en";
}): CountryCode {
  const fromHeader = input.headers ? resolveCountryFromHeaders(input.headers) : null;
  if (fromHeader) return fromHeader;
  const fromLang = input.languages ? resolveCountryFromLanguages(input.languages) : null;
  if (fromLang) return fromLang;
  return input.lang === "en" ? "US" : "KR";
}
