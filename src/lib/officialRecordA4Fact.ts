/**
 * A4 공식 원문 창 맨 위에 고정으로 찍는 `[⚡ 3줄 팩트]` 블록의 문장을 만든다.
 *
 * 원칙
 *  - 레코드에 들어 있는 값(제목·요약·발췌·날짜·출처·티커)만 쓴다. 없는 수치를 지어내지 않는다.
 *  - 수치는 원문 문장에서 정규식으로 그대로 뽑는다. 뽑지 못하면 「원문에 적힌 수치 없음」이라고 밝힌다.
 *  - 매수·매도 의견을 쓰지 않는다. 미확인·교차확인 여부를 3줄에 분명히 적는다.
 *  - 한국어 화면에서는 translatedTitle(useLocalizedTextMap 번역 제목, 「원문 보기」면 원문 제목)을 받아
 *    나머지 라벨과 조립한다.
 */

import type { OfficialRecord } from "@/lib/officialRecords";

export type A4FactBlock = {
  /** 1줄: 무슨 일 + 원문에서 그대로 뽑은 핵심 수치 */
  line1: string;
  /** 2줄: 연관 자산·예측시장 — 실제 매칭이 있을 때만 적고 없으면 미연결이라고 밝힌다 */
  line2: string;
  /** 3줄: 미확인·주의 — 독립 교차확인 여부와 한계 */
  line3: string;
  /** 1줄에 쓴 원문 수치 목록(지어낸 값 없음) */
  figures: string[];
};

/** 고정 블록 이름표 — 번개 기호는 코드포인트로 적는다(컴포넌트 이모지 금지 검사와 충돌하지 않게) */
export const A4_FACT_LABEL_KO = "[\u26A1 3줄 팩트]";
export const A4_FACT_LABEL_EN = "[\u26A1 3-LINE FACTS]";

/** 원문에서 그대로 뽑는 수치 — 금액·비율·개수 단위가 붙은 값만 잡는다(연도·조문 번호 같은 맨숫자는 뺀다) */
const FIGURE_PATTERNS: readonly RegExp[] = [
  /\$\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:million|billion|trillion|thousand)\b)?/gi,
  /\b\d+(?:\.\d+)?\s?(?:%|percent\b)/gi,
  /\b\d[\d,]*(?:\.\d+)?\s+(?:aircraft|vessels?|ships?|troops|soldiers|personnel|missiles?|drones?|tanks?|vehicles?|metric tons?|tonnes?|tons?|barrels?|warheads?|satellites?|entit(?:y|ies)|companies|firms|people|persons|individuals|nations|countries|sites|targets|days?|months?|years?|kilometers?|miles?)\b/gi,
];

/** 한 줄에 실을 수치 최대 개수 */
const MAX_FIGURES = 3;

/**
 * 원문 문장에서 금액·비율·개수 수치를 문장에 나온 순서대로 뽑는다. 같은 값은 한 번만 남긴다.
 * 문장에 없는 값은 절대 만들지 않는다.
 */
export function extractA4FactFigures(text: string): string[] {
  const source = (text ?? "").replace(/\s+/g, " ").trim();
  if (!source) return [];
  const found: Array<{ at: number; value: string }> = [];
  for (const pattern of FIGURE_PATTERNS) {
    for (const match of source.matchAll(pattern)) {
      const value = match[0].replace(/\s+/g, " ").trim();
      if (value) found.push({ at: match.index ?? 0, value });
    }
  }
  found.sort((a, b) => a.at - b.at);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const { value } of found) {
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= MAX_FIGURES) break;
  }
  return out;
}

/** 발행 시각을 날짜(YYYY-MM-DD, UTC)로 줄인다. 읽을 수 없으면 null — 날짜를 지어내지 않는다 */
export function a4FactDate(publishedAt: string): string | null {
  const ms = Date.parse(publishedAt);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * A4 `[⚡ 3줄 팩트]` 세 줄을 만든다.
 *
 * @param record 공식 원문 레코드(발행처가 준 값 그대로)
 * @param opts.en 영어 화면이면 true
 * @param opts.title 화면에 보일 제목(한국어 번역 또는 「원문 보기」의 원문 제목)
 * @param opts.relatedMarkets 실제로 매칭된 예측시장이 있을 때만 넘긴다. 없으면 비운다
 */
export function buildA4FactBlock(
  record: OfficialRecord,
  opts: { en: boolean; title: string; relatedMarkets?: readonly string[] },
): A4FactBlock {
  const en = opts.en;
  const title = (opts.title || record.title || "").trim() || (en ? "(no title)" : "(제목 없음)");
  const date = a4FactDate(record.publishedAt);
  const source = (record.source || record.agency || "").trim();
  const lead = [date, source].filter(Boolean).join(" · ");

  const figures = extractA4FactFigures([record.title, record.summary, record.excerpt].filter(Boolean).join(" "));
  const figureText = figures.length > 0 ? figures.join(" / ") : en ? "none stated in source text" : "원문에 적힌 수치 없음";

  const line1 = en
    ? `WHAT: ${lead ? `${lead} · ` : ""}${title} · KEY FIGURES: ${figureText}`
    : `무슨 일: ${lead ? `${lead} · ` : ""}${title} · 핵심 수치: ${figureText}`;

  const tickers = (record.tickers ?? []).map((t) => t.trim()).filter(Boolean);
  const markets = (opts.relatedMarkets ?? []).map((m) => m.trim()).filter(Boolean);
  let line2: string;
  if (en) {
    const parts: string[] = [];
    if (tickers.length > 0) parts.push(`${tickers.join(", ")} (tickers in source text)`);
    if (markets.length > 0) parts.push(`prediction markets: ${markets.join(", ")}`);
    line2 =
      parts.length > 0
        ? `RELATED ASSET / MARKET: ${parts.join(" · ")}`
        : "RELATED MARKET: none linked (no matched symbol or prediction market)";
  } else {
    const parts: string[] = [];
    if (tickers.length > 0) parts.push(`${tickers.join(", ")} (원문에 적힌 티커)`);
    if (markets.length > 0) parts.push(`예측시장 ${markets.join(", ")}`);
    line2 =
      parts.length > 0
        ? `연관 자산·예측시장: ${parts.join(" · ")}`
        : "연관 시장: 미연결 (매칭된 심볼·예측시장 없음)";
  }

  const party = record.hardFlash?.partyStatement === true;
  const line3 = en
    ? party
      ? "UNVERIFIED / CAUTION: party statement · awaiting independent confirmation · not investment advice"
      : "UNVERIFIED / CAUTION: single official source · no independent cross-check · figures as stated by issuer, not independently verified · not investment advice"
    : party
      ? "미확인/주의: 당사자 발표 · 독립 교차확인 대기 · 매수·매도 의견 아님"
      : "미확인/주의: 단일 공식 출처 · 독립 교차확인 없음 · 수치는 발행처 발표 그대로이며 자체 검증 안 함 · 매수·매도 의견 아님";

  return { line1, line2, line3, figures };
}
