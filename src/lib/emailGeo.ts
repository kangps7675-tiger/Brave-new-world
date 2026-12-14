/**
 * 이메일 구독의 접속 국가·언어 자동 감지 — 순수 함수만 둔다(앱 라우트·워커·테스트 공용, 앱 별칭 import 금지).
 *
 * 왜 필요한가: 브리핑은 판(edition)이 둘이다. 한국 시점의 한국어 판(`kr`)과, 한국 밖에서 읽는 글로벌 판
 * (`global-en`). 구독 폼에서 언어를 묻지 않고도 맞는 판·언어를 골라 주려고, 요청 헤더에서 국가와 언어를 읽는다.
 * 글로벌 판은 원문이 영어(`global-en`)이고, 그 밖의 언어 구독자에게는 같은 브리핑을 그 나라 언어로 한 번 번역해 보낸다
 * (`resolveBriefLang`이 그 언어를 정하고, 번역은 `src/lib/insight/briefLocale.ts`가 언어당 하루 한 번만 한다).
 *
 * 규칙
 *  - 국가: `CF-IPCountry`(Cloudflare) → 없으면 `x-vercel-ip-country`. `XX`(모름)·`T1`(Tor)과 빈 값은 없는 것으로 본다.
 *    ISO 3166-1 alpha-2 두 글자 대문자만 받는다.
 *  - 언어: 국가 → 그 나라에서 가장 널리 읽는 언어(`countryToLang`). 브라우저가 한국어를 앞세우면 국가보다 먼저 `ko`.
 *    국가를 모르면 브라우저 언어 목록에서 지원하는 첫 언어, 그도 없으면 제품의 기본값인 `ko`.
 *  - 유저가 직접 고른 값(폼의 선택)이 있으면 감지보다 먼저다 — 감지는 기본값을 정할 뿐이다.
 *  - 판: 언어가 `ko`면 `kr`, 그 밖(번역 대상 포함)은 모두 `global-en`(영어 원문 + 언어별 번역).
 *    언어를 모르는 옛 행은 국가로 가른다(KR·모름 → kr). 판과 언어는 따로 정한다(`resolveBriefLang`).
 *
 * 헤더는 읽기만 한다(IP를 저장하지 않는다). 저장하는 것은 두 글자 국가 코드와 언어뿐이다.
 */

/** 구독자가 받는 브리핑 언어 — 저장값(`email_subscribers.lang`)이자 번역 대상 */
export type EmailLang =
  | "ko"
  | "en"
  | "ja"
  | "de"
  | "fr"
  | "es"
  | "pt"
  | "it"
  | "zh-TW"
  | "zh-CN"
  | "ar"
  | "tr"
  | "vi"
  | "th"
  | "id"
  | "pl"
  | "uk"
  | "nl"
  | "sv"
  | "ru"
  | "he"
  | "fa";

/** 브리핑 판 — 한국 시점 한국어(kr) / 글로벌(global-en, 영어 원문 + 언어별 번역) */
export type BriefEdition = "kr" | "global-en";

/** 요청 헤더에서 필요한 부분만 — `Headers`와 워커의 Request.headers가 모두 맞는다 */
export type HeaderReader = { get(name: string): string | null };

const COUNTRY_CODE = /^[A-Z]{2}$/;

/** Cloudflare가 "국가를 모른다"고 넣는 값들 */
const UNKNOWN_COUNTRIES: ReadonlySet<string> = new Set(["XX", "T1"]);

/** 지원 언어의 원어 이름 — 화면·메일에 그대로 쓴다 */
export const LANG_NATIVE: Record<EmailLang, string> = {
  ko: "한국어",
  en: "English",
  ja: "日本語",
  de: "Deutsch",
  fr: "Français",
  es: "Español",
  pt: "Português",
  it: "Italiano",
  "zh-TW": "繁體中文",
  "zh-CN": "简体中文",
  ar: "العربية",
  tr: "Türkçe",
  vi: "Tiếng Việt",
  th: "ไทย",
  id: "Bahasa Indonesia",
  pl: "Polski",
  uk: "Українська",
  nl: "Nederlands",
  sv: "Svenska",
  ru: "Русский",
  he: "עברית",
  fa: "فارسی",
};

/** 번역 프롬프트에 넣는 영어 이름 */
export const LANG_ENGLISH_NAME: Record<EmailLang, string> = {
  ko: "Korean",
  en: "English",
  ja: "Japanese",
  de: "German",
  fr: "French",
  es: "Spanish",
  pt: "Portuguese",
  it: "Italian",
  "zh-TW": "Traditional Chinese (Taiwan)",
  "zh-CN": "Simplified Chinese (China)",
  ar: "Arabic",
  tr: "Turkish",
  vi: "Vietnamese",
  th: "Thai",
  id: "Indonesian",
  pl: "Polish",
  uk: "Ukrainian",
  nl: "Dutch",
  sv: "Swedish",
  ru: "Russian",
  he: "Hebrew",
  fa: "Persian",
};

/** 오른쪽에서 왼쪽으로 읽는 언어 — 메일 본문에 dir="rtl"을 단다 */
export const RTL_LANGS: ReadonlySet<EmailLang> = new Set<EmailLang>(["ar", "he", "fa"]);

/** 화면의 언어 선택 목록 — 한국어가 먼저, 그다음 알파벳순 */
export const EMAIL_LANGS: readonly EmailLang[] = [
  "ko",
  "en",
  "ar",
  "de",
  "es",
  "fa",
  "fr",
  "he",
  "id",
  "it",
  "ja",
  "nl",
  "pl",
  "pt",
  "ru",
  "sv",
  "th",
  "tr",
  "uk",
  "vi",
  "zh-CN",
  "zh-TW",
];

/** 나라 하나에 한 언어 — 그 나라에서 가장 널리 읽히는 언어. 목록에 없는 나라는 `en` */
const COUNTRY_LANG: Readonly<Record<string, EmailLang>> = {
  // 한국어
  KR: "ko",
  // 영어를 주 언어로 쓰는 나라
  US: "en",
  GB: "en",
  IE: "en",
  AU: "en",
  NZ: "en",
  CA: "en",
  SG: "en",
  IN: "en",
  PH: "en",
  MY: "en",
  ZA: "en",
  NG: "en",
  GH: "en",
  KE: "en",
  PK: "en",
  BD: "en",
  LK: "en",
  MT: "en",
  CY: "en",
  JM: "en",
  TT: "en",
  BS: "en",
  BZ: "en",
  GY: "en",
  FJ: "en",
  PG: "en",
  NA: "en",
  BW: "en",
  ZW: "en",
  UG: "en",
  TZ: "en",
  RW: "en",
  ZM: "en",
  MW: "en",
  SL: "en",
  LR: "en",
  GM: "en",
  SS: "en",
  // 일본어
  JP: "ja",
  // 독일어
  DE: "de",
  AT: "de",
  CH: "de",
  LI: "de",
  // 프랑스어
  FR: "fr",
  MC: "fr",
  BE: "fr",
  SN: "fr",
  CI: "fr",
  CM: "fr",
  ML: "fr",
  BF: "fr",
  NE: "fr",
  TG: "fr",
  BJ: "fr",
  GA: "fr",
  CG: "fr",
  CD: "fr",
  MG: "fr",
  HT: "fr",
  // 스페인어
  ES: "es",
  MX: "es",
  AR: "es",
  CO: "es",
  CL: "es",
  PE: "es",
  VE: "es",
  UY: "es",
  PY: "es",
  BO: "es",
  EC: "es",
  GT: "es",
  HN: "es",
  SV: "es",
  NI: "es",
  CR: "es",
  PA: "es",
  DO: "es",
  CU: "es",
  PR: "es",
  GQ: "es",
  // 포르투갈어
  PT: "pt",
  BR: "pt",
  AO: "pt",
  MZ: "pt",
  CV: "pt",
  GW: "pt",
  ST: "pt",
  TL: "pt",
  // 이탈리아어
  IT: "it",
  SM: "it",
  VA: "it",
  // 중국어
  TW: "zh-TW",
  HK: "zh-TW",
  MO: "zh-TW",
  CN: "zh-CN",
  // 아랍어
  SA: "ar",
  AE: "ar",
  EG: "ar",
  DZ: "ar",
  MA: "ar",
  TN: "ar",
  LY: "ar",
  JO: "ar",
  LB: "ar",
  IQ: "ar",
  KW: "ar",
  QA: "ar",
  BH: "ar",
  OM: "ar",
  YE: "ar",
  SD: "ar",
  SY: "ar",
  PS: "ar",
  MR: "ar",
  KM: "ar",
  DJ: "ar",
  SO: "ar",
  // 튀르키예어
  TR: "tr",
  // 베트남어
  VN: "vi",
  // 태국어
  TH: "th",
  // 인도네시아어
  ID: "id",
  // 폴란드어
  PL: "pl",
  // 우크라이나어
  UA: "uk",
  // 네덜란드어
  NL: "nl",
  SR: "nl",
  AW: "nl",
  // 스웨덴어
  SE: "sv",
  // 러시아어
  RU: "ru",
  BY: "ru",
  KZ: "ru",
  KG: "ru",
  TJ: "ru",
  UZ: "ru",
  TM: "ru",
  AM: "ru",
  AZ: "ru",
  // 히브리어
  IL: "he",
  // 페르시아어
  IR: "fa",
};

/** `de` · `DE-at` → `DE`. 두 글자가 안 되거나 모르는 값이면 null */
export function normalizeCountry(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  if (!COUNTRY_CODE.test(code) || UNKNOWN_COUNTRIES.has(code)) return null;
  return code;
}

/**
 * 국가 코드 → 그 나라에서 가장 널리 읽는 언어. 모르는 나라·빈 값은 `en`.
 * (`email_subscribers.lang`이 비어 있는 옛 행도 이 함수로 언어를 정한다.)
 */
export function countryToLang(country: unknown): EmailLang {
  const code = normalizeCountry(country);
  if (!code) return "en";
  return COUNTRY_LANG[code] ?? "en";
}

/** 접속 국가 — Cloudflare 헤더가 먼저, 없으면 Vercel 헤더. 모르면 null */
export function detectCountry(headers: HeaderReader): string | null {
  return normalizeCountry(headers.get("cf-ipcountry")) ?? normalizeCountry(headers.get("x-vercel-ip-country"));
}

/** 지원 언어 코드인가 — 저장값·폼 입력을 그대로 믿기 전에 한 번 거른다 */
export function isEmailLang(raw: unknown): raw is EmailLang {
  return typeof raw === "string" && Object.prototype.hasOwnProperty.call(LANG_NATIVE, raw);
}

/**
 * 저장값·폼 입력을 지원 언어 코드로 정규화한다. `pt-BR`·`en-US`·`zh-tw`·`zh`도 받는다.
 * 지원하지 않는 값이면 null (부르는 쪽이 감지값을 쓴다).
 */
export function normalizeEmailLang(raw: unknown): EmailLang | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  if (isEmailLang(value)) return value;
  const lower = value.toLowerCase();
  if (lower === "zh" || lower === "zh-hans" || lower === "zh-cn" || lower === "zh-sg") return "zh-CN";
  if (lower === "zh-hant" || lower === "zh-tw" || lower === "zh-hk" || lower === "zh-mo") return "zh-TW";
  const primary = lower.split(/[-_]/)[0] ?? "";
  if (primary === "no" || primary === "nb") return null;
  return isEmailLang(primary) ? primary : null;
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

/**
 * 브라우저가 가장 앞세우는 지원 언어 — q가 큰 것부터 보고, 지원하지 않는 언어는 건너뛴다.
 * `pt-BR`·`zh-TW`처럼 지역이 붙은 태그도 지원 언어로 접는다. 없으면 null.
 */
export function browserLang(acceptLanguage: string | null): EmailLang | null {
  if (!acceptLanguage) return null;
  const ranked: { lang: EmailLang; q: number; order: number }[] = [];
  acceptLanguage.split(",").forEach((part, order) => {
    const [tagRaw, ...params] = part.trim().toLowerCase().split(";");
    const tag = (tagRaw ?? "").trim();
    if (!tag) return;
    let q = 1;
    for (const param of params) {
      const m = /^\s*q\s*=\s*([0-9.]+)\s*$/.exec(param);
      if (m) q = Number(m[1]);
    }
    if (!Number.isFinite(q) || q <= 0) return;
    const lang = tag.startsWith("zh")
      ? tag.includes("hant") || tag.includes("tw") || tag.includes("hk") || tag.includes("mo")
        ? "zh-TW"
        : "zh-CN"
      : normalizeEmailLang(tag.split("-")[0]);
    if (lang) ranked.push({ lang, q, order });
  });
  ranked.sort((a, b) => (b.q !== a.q ? b.q - a.q : a.order - b.order));
  return ranked[0]?.lang ?? null;
}

/** 감지된 국가와 브라우저 언어로 정한 기본 언어. 유저가 고른 값이 있으면 이 함수를 쓰지 않는다 */
export function defaultEmailLang(country: string | null, acceptLanguage: string | null): EmailLang {
  if (country === "KR") return "ko";
  if (prefersKorean(acceptLanguage)) return "ko";
  if (normalizeCountry(country)) return countryToLang(country);
  // 국가를 모르면 브라우저가 앞세우는 지원 언어. 그것도 모르면 기존 기본값(한국어)을 지킨다
  return browserLang(acceptLanguage) ?? "ko";
}

/**
 * 구독자에게 나갈 브리핑 판. 언어가 정해져 있으면 언어가 이기고(영어·독일어를 고른 한국 방문자는 글로벌 판),
 * 언어를 모르는 옛 행은 국가로 가른다 — KR이거나 국가를 모르면 한국 판, 그 밖의 국가는 글로벌 판.
 */
export function resolveBriefEdition(country: unknown, lang: unknown): BriefEdition {
  const chosen = normalizeEmailLang(lang);
  if (chosen === "ko") return "kr";
  if (chosen) return "global-en";
  const code = normalizeCountry(country);
  return code && code !== "KR" ? "global-en" : "kr";
}

/**
 * 구독자가 실제로 받을 브리핑 언어. 고른 언어가 있으면 그것, 없으면 접속 국가의 언어, 둘 다 모르면 `ko`.
 * 판이 `kr`이면 언제나 `ko`다 — 한국 판은 한국어로만 있다.
 */
export function resolveBriefLang(country: unknown, lang: unknown): EmailLang {
  if (resolveBriefEdition(country, lang) === "kr") return "ko";
  const chosen = normalizeEmailLang(lang);
  if (chosen) return chosen;
  return countryToLang(country);
}

/** 번역이 필요한 언어인가 — 영어 원문을 그대로 보내는 `en`과 한국 판 `ko`는 번역하지 않는다 */
export function needsTranslation(lang: EmailLang): boolean {
  return lang !== "ko" && lang !== "en";
}

/** Intl에 넘길 BCP 47 태그 */
export function localeTag(lang: EmailLang): string {
  switch (lang) {
    case "pt":
      return "pt-BR";
    case "zh-TW":
      return "zh-Hant-TW";
    case "zh-CN":
      return "zh-Hans-CN";
    case "he":
      return "he-IL";
    case "ar":
      return "ar";
    default:
      return lang;
  }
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

/**
 * 요청 하나의 국가·언어·판을 정한다. 유저가 고른 언어가 있으면 그것이 최우선이고,
 * 국가만 고른 경우에는 그 국가의 기본 언어를 쓴다(JP → ja, DE → de, 모르는 나라 → en).
 */
export function detectEmailGeo(headers: HeaderReader, choice: EmailLocaleChoice = {}): EmailGeo {
  const country = normalizeCountry(choice.country) ?? detectCountry(headers);
  const chosen = normalizeEmailLang(choice.lang);
  if (chosen) {
    return { country, lang: chosen, edition: resolveBriefEdition(country, chosen), source: "choice" };
  }
  if (normalizeCountry(choice.country)) {
    const lang = countryToLang(country);
    return { country, lang, edition: resolveBriefEdition(country, lang), source: "choice" };
  }
  const lang = defaultEmailLang(country, headers.get("accept-language"));
  return { country, lang, edition: resolveBriefEdition(country, lang), source: "detected" };
}

/** 화면·메일에 쓰는 짧은 이름 */
export function editionLabel(edition: BriefEdition, lang: EmailLang): string {
  if (edition === "kr") return lang === "ko" ? "한국어 · KR 브리핑" : "Korean · KR briefing";
  if (lang === "ko") return "English · 글로벌 브리핑";
  if (lang === "en") return "English · Global briefing";
  return `${LANG_NATIVE[lang]} · Global briefing`;
}

/** 언어 고르는 칸의 이름 — `日本語 · 日本語 브리핑`처럼 원어 + 무엇을 받는지 */
/**
 * 언어 선택 칸의 이름 — 언어 이름은 그 언어 그대로 쓰고, 뒤에 붙는 판 설명만 화면 언어를 따른다.
 * 영어 화면에 `한국어 · KR 브리핑`이 그대로 서면 그 한 줄만 한글로 남는다(2026-12-15 확인).
 */
export function langOptionLabel(lang: EmailLang, uiLang: "ko" | "en" = "ko"): string {
  if (lang === "ko") return uiLang === "en" ? "한국어 · KR briefing" : "한국어 · KR 브리핑";
  if (lang === "en") return "English · Global briefing";
  return `${LANG_NATIVE[lang]} · Global briefing`;
}
