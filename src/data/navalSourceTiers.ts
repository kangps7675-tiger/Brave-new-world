/**
 * 주요국 함정(항모·키로프급 기함) 위치 근거의 출처 등급표.
 *
 * 「추정·SNS 찌라시는 컷하고, 나라마다 가장 믿을 수 있는 1차 출처 기준으로
 * 항모·기함 위치의 신뢰도와 신선도를 한눈에 검증」하기 위한 화이트리스트다.
 * LLM 0원 · 유료 API 0원 — URL 호스트만 보고 결정적으로 분류한다.
 *
 * ── 등급 ──────────────────────────────────────────────────────────
 *  · tier1_official       각국 정부/군/통합막료감부/NATO 1차 공식 발표 (국가별 화이트리스트)
 *  · tier2_verified_media USNI · Naval News · Stars & Stripes · Reuters/AP 등 검증 언론
 *  · tier3_osint_sat      공개 위성 사진/OSINT (deer.social · akinokuni.jp · linkedin.com)
 *  · unverified           위 어디에도 해당하지 않거나 URL 누락
 *
 * 분류 순서는 국가별 1차 출처 → 공통 검증 매체 → OSINT → 미검증이다.
 * 중국(CN)처럼 1차 공식 발표가 드문 나라는 그 나라 이동을 확인해 주는
 * 공식 발표(일본 통합막료감부 mod.go.jp 등)와 검증 매체를 국가별 목록에 둔다.
 * 그래서 같은 stripes.com URL도 CN 항목이면 1차 목록에 걸린다.
 */

export type NavalSourceTier =
  | "tier1_official"
  | "tier2_verified_media"
  | "tier3_osint_sat"
  | "unverified";

export type NavalSourceCountry = "US" | "GB" | "FR" | "JP" | "IN" | "CN" | "RU";

/** 국가별 1차 공식 출처 화이트리스트 — 각 나라 함정 위치를 1차로 확인하는 호스트 */
export const NAVAL_TIER1_OFFICIAL_DOMAINS: Record<NavalSourceCountry, readonly string[]> = {
  US: ["news.usni.org", "navy.mil", "defense.gov", "dvidshub.net"],
  GB: ["royalnavy.mod.uk", "gov.uk"],
  FR: ["defense.gouv.fr", "naval-group.com"],
  JP: ["mod.go.jp"],
  IN: ["indiannavy.nic.in", "pib.gov.in"],
  CN: ["mod.go.jp", "stripes.com", "news.cn"],
  RU: ["tass.com", "mil.ru", "nato.int", "forsvaret.no"],
};

/** 공통 검증 매체 — 어느 나라 항목에도 쓸 수 있는 2차 검증 언론 */
export const NAVAL_TIER2_VERIFIED_MEDIA_DOMAINS: readonly string[] = [
  "navalnews.com",
  "janes.com",
  "reuters.com",
  "apnews.com",
  "stripes.com",
  "thehindu.com",
  "forcesnews.com",
];

/** 공개 위성 사진·OSINT — 3차. 공식·언론 확인이 없는 고해상도 위성/현장 자료 */
export const NAVAL_TIER3_OSINT_DOMAINS: readonly string[] = [
  "deer.social",
  "akinokuni.jp",
  "linkedin.com",
];

export const NAVAL_SOURCE_TIER_LABELS: Record<NavalSourceTier, { ko: string; en: string }> = {
  tier1_official: { ko: "1차 공식", en: "Official primary" },
  tier2_verified_media: { ko: "검증 매체", en: "Verified media" },
  tier3_osint_sat: { ko: "위성 OSINT", en: "Satellite OSINT" },
  unverified: { ko: "미검증", en: "Unverified" },
};

/** 모든 등급 — 화면 배지 색·테스트용 고정 순서 */
export const NAVAL_SOURCE_TIER_ORDER: readonly NavalSourceTier[] = [
  "tier1_official",
  "tier2_verified_media",
  "tier3_osint_sat",
  "unverified",
] as const;

export function navalSourceTierLabel(tier: NavalSourceTier, lang: "ko" | "en"): string {
  return lang === "en"
    ? NAVAL_SOURCE_TIER_LABELS[tier].en
    : NAVAL_SOURCE_TIER_LABELS[tier].ko;
}

/** http(s) URL에서 소문자 호스트만 꺼낸다. 파싱 실패·비 http(s)는 null */
export function extractSourceHost(url: string | null | undefined): string | null {
  if (typeof url !== "string") return null;
  const raw = url.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    return host || null;
  } catch {
    return null;
  }
}

/** host === domain 또는 host가 domain의 서브도메인인지 (notmod.go.jp 오탐 방지) */
export function hostMatchesDomain(host: string, domain: string): boolean {
  const d = domain.toLowerCase();
  return host === d || host.endsWith(`.${d}`);
}

export type NavalSourceClassification = {
  tier: NavalSourceTier;
  /** 정규화된 호스트 — URL 누락·파싱 실패면 null */
  host: string | null;
  /** 어느 화이트리스트에 걸렸는지 — 테스트·감사용 */
  matchedDomain: string | null;
};

function matchDomain(host: string, domains: readonly string[]): string | null {
  for (const domain of domains) {
    if (hostMatchesDomain(host, domain)) return domain;
  }
  return null;
}

/**
 * 근거 URL 한 개를 나라(ISO 코드)와 함께 등급으로 나눈다.
 * 나라별 1차 화이트리스트 → 공통 검증 매체 → OSINT → 미검증.
 */
export function classifyNavalSource(
  url: string | null | undefined,
  country?: string | null,
): NavalSourceClassification {
  const host = extractSourceHost(url);
  if (!host) return { tier: "unverified", host: null, matchedDomain: null };

  const code = (country ?? "").trim().toUpperCase();
  if (code in NAVAL_TIER1_OFFICIAL_DOMAINS) {
    const domains = NAVAL_TIER1_OFFICIAL_DOMAINS[code as NavalSourceCountry];
    const hit = matchDomain(host, domains);
    if (hit) return { tier: "tier1_official", host, matchedDomain: hit };
  }

  const tier2 = matchDomain(host, NAVAL_TIER2_VERIFIED_MEDIA_DOMAINS);
  if (tier2) return { tier: "tier2_verified_media", host, matchedDomain: tier2 };

  const tier3 = matchDomain(host, NAVAL_TIER3_OSINT_DOMAINS);
  if (tier3) return { tier: "tier3_osint_sat", host, matchedDomain: tier3 };

  return { tier: "unverified", host, matchedDomain: null };
}
