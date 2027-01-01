/**
 * 기업 속보 화면 모델 — 사건 갈래·시장 영향 등급(브라우저·서버 공용, 바깥 의존 없음).
 * 뉴스 풀에서 기업 기사를 고르는 쪽은 `corporateFlash.ts`(서버)다.
 */

import type { FlashVerdict } from "@/lib/news/flashVerdict";

/* ── 사건 갈래 ───────────────────────────────────────────────── */

export type CorporateEventKind =
  | "policy"
  | "distress"
  | "legal"
  | "earnings"
  | "deal"
  | "management"
  | "operations"
  | "other";

export type CorporateEventDef = { kind: CorporateEventKind; severity: 1 | 2 | 3; re: RegExp; ko: string; en: string };

/** 앞에 있는 갈래가 먼저 잡힌다 */
export const CORPORATE_EVENTS: readonly CorporateEventDef[] = [
  {
    kind: "policy",
    severity: 3,
    re: /\b(?:export (?:control|curb|ban|restriction)s?|chip (?:ban|curbs?)|entity list|tariffs?|sanction(?:s|ed)?|antitrust (?:ruling|verdict)|break ?up order|nationali[sz])\b|수출\s?통제|관세|제재/i,
    ko: "정책·통상",
    en: "Policy · trade",
  },
  {
    kind: "distress",
    severity: 3,
    re: /\b(?:bankrupt\w*|chapter 11|insolven\w*|default(?:s|ed)?|delist\w*|trading halt|halts? trading|restat\w+|accounting (?:probe|scandal)|fraud|cyber ?attack|hack(?:ed)?|outage|recall\w*)\b|파산|상장\s?폐지|거래\s?정지|해킹|리콜/i,
    ko: "위기·사고",
    en: "Distress · incident",
  },
  {
    kind: "legal",
    severity: 2,
    re: /\b(?:antitrust|lawsuit|sues?|sued|probe|investigat\w+|fine[sd]?|penalt\w+|ftc|doj|justice department|sec (?:charges|probe)|eu commission|regulators?|settle\w*)\b|소송|조사|과징금|반독점/i,
    ko: "규제·소송",
    en: "Legal · regulatory",
  },
  {
    kind: "earnings",
    severity: 2,
    re: /\b(?:earnings|results|quarter(?:ly)?|q[1-4]\b|revenue|profit|sales|guidance|forecast|outlook|beats?|miss(?:es|ed)?|eps)\b|실적|매출|영업이익|순이익|가이던스|전망치/i,
    ko: "실적·전망",
    en: "Earnings · guidance",
  },
  {
    kind: "deal",
    severity: 2,
    re: /\b(?:acquir\w+|acquisition|merger|merge|buyout|takeover|bid for|stake|spin-?off|ipo|divest\w*|\$\d[\d.,]*\s?(?:bn|billion|b)\b)/i,
    ko: "인수·거래",
    en: "Deal · M&A",
  },
  {
    kind: "management",
    severity: 2,
    re: /\b(?:ceo|chief executive|cfo|resign\w*|steps? down|ousted|appoint\w*|succession)\b|최고경영자|사임|선임/i,
    ko: "경영진",
    en: "Management",
  },
  {
    kind: "operations",
    severity: 1,
    re: /\b(?:layoffs?|job cuts|cuts? jobs|plant|factory|capex|data cent(?:er|re)s?|invest\w*|buyback|dividend|stock split|launch\w*|contract)\b|감원|공장|투자|자사주|배당/i,
    ko: "사업·투자",
    en: "Operations",
  },
];

export function classifyCorporateEvent(title: string): CorporateEventDef | null {
  for (const def of CORPORATE_EVENTS) if (def.re.test(title)) return def;
  return null;
}

export function corporateEventLabel(kind: CorporateEventKind, lang: "ko" | "en"): string {
  const def = CORPORATE_EVENTS.find((item) => item.kind === kind);
  if (!def) return lang === "en" ? "Company" : "기업";
  return lang === "en" ? def.en : def.ko;
}

export type CorporateFlashEntry = {
  id: string;
  /** 화면 언어 제목(한국어 판은 번역이 있으면 번역) */
  title: string;
  titleOriginal: string;
  link: string;
  source: string;
  pubDate: string;
  /** 대표 기사 매체 등급(1~3)과 요약 — 하단 원문 탭이 쓴다 */
  trustTier: 1 | 2 | 3;
  summary: string | null;
  /** 언급된 회사(Yahoo 심볼), 첫 번째가 주인공 */
  symbols: string[];
  kind: CorporateEventKind;
  severity: 1 | 2 | 3;
  verdict: FlashVerdict;
  independentCount: number;
  verdictSources: string[];
  tier1Confirmed: boolean;
  /** 같은 사건으로 묶인 기사 수 */
  clusterSize: number;
};

/* ── 시장 영향 등급 ──────────────────────────────────────────── */

export type CorporateImpactGrade = "A" | "B" | "C";

/** 지수 비중 경계 — 2% 이상이면 지수 상위권(대략 상위 10종목), 0.5% 이상이면 대형주 */
export const CORPORATE_WEIGHT_MAJOR = 0.02;
export const CORPORATE_WEIGHT_LARGE = 0.005;

/**
 * 시장 영향 등급 — 지수 비중(시가총액 / 받은 종목 시총 합)과 사건 갈래로 매긴다.
 *  A: 시장 전체에 번지는 사건(갈래 3)이 대형주(0.5%+)에 났거나, 지수 상위권(2%+)에 갈래 2 이상 사건
 *  B: 대형주이거나 갈래 2 이상
 *  C: 그 밖
 * 「자료 없음」 판정이면 한 단계 내린다(근거 없는 기사로 A를 달지 않는다).
 */
export function gradeCorporateFlash(
  entry: Pick<CorporateFlashEntry, "symbols" | "severity" | "verdict">,
  weightOf: (symbol: string) => number | null,
): { grade: CorporateImpactGrade; weight: number | null } {
  let weight: number | null = null;
  for (const symbol of entry.symbols) {
    const w = weightOf(symbol);
    if (w != null && (weight == null || w > weight)) weight = w;
  }
  const w = weight ?? 0;
  let grade: CorporateImpactGrade =
    (entry.severity >= 3 && w >= CORPORATE_WEIGHT_LARGE) || (entry.severity >= 2 && w >= CORPORATE_WEIGHT_MAJOR)
      ? "A"
      : w >= CORPORATE_WEIGHT_LARGE || entry.severity >= 2
        ? "B"
        : "C";
  if (entry.verdict === "nodata") grade = grade === "A" ? "B" : "C";
  return { grade, weight };
}
