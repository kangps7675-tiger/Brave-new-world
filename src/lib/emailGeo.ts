/**
 * 이메일 구독의 접속 국가·언어 자동 감지 — 순수 함수만 둔다(앱 라우트·워커·테스트 공용, 앱 별칭 import 금지).
 *
 * 왜 필요한가: 브리핑은 두 판이다. 한국 시점의 한국어 판(`kr`)과, 한국 밖에서 읽는 글로벌 영어 판
 * (`global-en`). 구독 폼에서 국가를 묻지 않고도 맞는 판을 골라 주려고, 요청 헤더에서 국가와 언어를 읽는다.
 *
 * 규칙
 *  - 국가: `CF-IPCountry`(Cloudflare) → 없으면 `x-vercel-ip-country`. `XX`(모름)·`T1`(Tor)과 빈 값은 없는 것으로 본다.
 *    ISO 3166-1 alpha-2 두 글자 대문자만 받는다.
 *  - 언어: 국가가 `KR`이거나 브라우저가 한국어를 영어보다 앞세우면 `ko`, 그 밖의 국가는 `en`.
 *    국가를 모르면 브라우저 언어만 본다. 둘 다 모르면 제품의 기본값인 `ko`.
 *  - 유저가 직접 고른 값(폼의 선택)이 있으면 감지보다 먼저다 — 감지는 기본값을 정할 뿐이다.
 *  - 판: 언어가 `ko`면 `kr`, `en`이면 `global-en`. 언어를 모르는 옛 행은 국가로 가른다(KR·모름 → kr).
 *
 * 헤더는 읽기만 한다(IP를 저장하지 않는다). 저장하는 것은 두 글자 국가 코드와 언어뿐이다.
 */

export type EmailLang = "ko" | "en";

/** 브리핑 판 — 한국 시점 한국어(kr) / 글로벌 영어(global-en) */
export type BriefEdition = "kr" | "global-en";

/** 요청 헤더에서 필요한 부분만 — `Headers`와 워커의 Request.headers가 모두 맞는다 */
export type HeaderReader = { get(name: string): string | null };

const COUNTRY_CODE = /^[A-Z]{2}$/;

/** Cloudflare가 "국가를 모른다"고 넣는 값들 */
const UNKNOWN_COUNTRIES: ReadonlySet<string> = new Set(["XX", "T1"]);

/** `de` · `DE-at` → `DE`. 두 글자가 안 되거나 모르는 값이면 null */
export function normalizeCountry(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  if (!COUNTRY_CODE.test(code) || UNKNOWN_COUNTRIES.has(code)) return null;
  return code;
}

/** 접속 국가 — Cloudflare 헤더가 먼저, 없으면 Vercel 헤더. 모르면 null */
export function detectCountry(headers: HeaderReader): string | null {
  return normalizeCountry(headers.get("cf-ipcountry")) ?? normalizeCountry(headers.get("x-vercel-ip-country"));
}

type LangPref = { ko: number; en: number };

/** Accept-Language에서 한국어·영어의 가장 높은 q값을 뽑는다. 없으면 -1 */
function langPreferences(acceptLanguage: string | null): LangPref {
  const pref: LangPref = { ko: -1, en: -1 };
  if (!acceptLanguage) return pref;
  for (const part of acceptLanguage.split(",")) {
    const [tagRaw, ...params] = part.trim().toLowerCase().split(";");
    const primary = (tagRaw ?? "").trim().split("-")[0];
    if (primary !== "ko" && primary !== "en") continue;
    let q = 1;
    for (const param of params) {
      const m = /^\s*q\s*=\s*([0-9.]+)\s*$/.exec(param);
      if (m) q = Number(m[1]);
    }
    if (!Number.isFinite(q)) q = 0;
    pref[primary] = Math.max(pref[primary], q);
  }
  return pref;
}

/** 브라우저가 한국어를 영어보다 앞세우는가(`ko;q=0`은 "한국어는 받지 않음"이라 아니다) */
export function prefersKorean(acceptLanguage: string | null): boolean {
  const { ko, en } = langPreferences(acceptLanguage);
  if (ko <= 0) return false;
  return en < 0 || ko > en;
}

/** 감지된 국가와 브라우저 언어로 정한 기본 언어. 유저가 고른 값이 있으면 이 함수를 쓰지 않는다 */
export function defaultEmailLang(country: string | null, acceptLanguage: string | null): EmailLang {
  if (country === "KR") return "ko";
  if (prefersKorean(acceptLanguage)) return "ko";
  if (country) return "en";
  // 국가를 모르면 브라우저가 영어를 받는다고 할 때만 영어 — 둘 다 모르면 기존 기본값(한국어)을 지킨다
  return langPreferences(acceptLanguage).en > 0 ? "en" : "ko";
}

/**
 * 구독자에게 나갈 브리핑 판. 언어가 정해져 있으면 언어가 이기고(영어를 고른 한국 방문자는 글로벌 판),
 * 언어를 모르는 옛 행은 국가로 가른다 — KR이거나 국가를 모르면 한국 판, 그 밖의 국가는 글로벌 판.
 */
export function resolveBriefEdition(country: unknown, lang: unknown): BriefEdition {
  if (lang === "en") return "global-en";
  if (lang === "ko") return "kr";
  const code = normalizeCountry(country);
  return code && code !== "KR" ? "global-en" : "kr";
}

/** 유저가 폼에서 고른 값. 둘 다 없으면 감지만 한다 */
export type EmailLocaleChoice = { country?: unknown; lang?: unknown };

export type EmailGeo = {
  /** ISO 3166-1 alpha-2 대문자. 모르면 null(저장할 때는 빈 문자열) */
  country: string | null;
  lang: EmailLang;
  edition: BriefEdition;
  /** `choice` = 유저가 고른 값, `detected` = 헤더에서 감지 */
  source: "choice" | "detected";
};

function langChoice(raw: unknown): EmailLang | null {
  return raw === "ko" || raw === "en" ? raw : null;
}

/**
 * 요청 하나의 국가·언어·판을 정한다. 유저가 고른 언어가 있으면 그것이 최우선이고,
 * 국가만 고른 경우에는 그 국가의 기본 언어를 쓴다(KR → ko, 그 밖 → en).
 */
export function detectEmailGeo(headers: HeaderReader, choice: EmailLocaleChoice = {}): EmailGeo {
  const country = normalizeCountry(choice.country) ?? detectCountry(headers);
  const chosen = langChoice(choice.lang);
  if (chosen) {
    return { country, lang: chosen, edition: resolveBriefEdition(country, chosen), source: "choice" };
  }
  if (normalizeCountry(choice.country)) {
    const lang: EmailLang = country === "KR" ? "ko" : "en";
    return { country, lang, edition: resolveBriefEdition(country, lang), source: "choice" };
  }
  const lang = defaultEmailLang(country, headers.get("accept-language"));
  return { country, lang, edition: resolveBriefEdition(country, lang), source: "detected" };
}

/** 화면·메일에 쓰는 짧은 이름 */
export function editionLabel(edition: BriefEdition, lang: EmailLang): string {
  if (edition === "global-en") return lang === "ko" ? "English · 글로벌 브리핑" : "English · Global briefing";
  return lang === "ko" ? "한국어 · KR 브리핑" : "Korean · KR briefing";
}
