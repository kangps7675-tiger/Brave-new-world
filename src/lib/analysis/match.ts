import { actorsOf, rareTagsOf } from "@/lib/news/eventScenarios";
import type { AnalysisItem } from "@/lib/analysis/feed";
import { MATCH_WINDOW_DAYS, coreOverlapPasses, regionMismatch } from "@/lib/officialDocs/strictMatch";
import { bridgeKoToEn } from "@/lib/news/koEnBridge";

/**
 * 속보에 붙일 싱크탱크 분석 글.
 *
 * 공통 기준(`@/lib/officialDocs/strictMatch`)을 먼저 통과해야 한다.
 *  - 지역·주체가 다른 전선을 가리키면 붙이지 않는다.
 *  - 발행일이 사건 시각 앞뒤 30일 밖이면 뺀다.
 *  - 같은 기종 이름(Hwasong-20 = HS-20 = 화성-20)처럼 그 사안에만 나오는 표지가 있거나,
 *    범용 낱말을 뺀 핵심어가 3개 이상(짧은 글은 2개, 한 개로는 안 됨) 겹쳐야 한다.
 *    같은 지명(hormuz·gaza…) 하나로는 붙이지 않는다.
 * 그 위에 점수를 매겨 3점 이상일 때만 붙인다.
 *  - 같은 기종 이름: 3
 *  - 같은 희귀 지명: 3
 *  - 분석 글의 분류·제목에 속보와 같은 고유 단어: 1개 1점, 2개 이상 2점
 *  - 분석이 다루는 당사자가 속보에도 나옴: 1점
 */

const WINDOW_MS = MATCH_WINDOW_DAYS * 86_400_000;
const MIN_SCORE = 3;
const MAX_ITEMS = 3;

/** 사이트가 모든 글에 붙이는 큰 분류. 같은 단어라고 세지 않는다 */
const GENERIC = new Set(
  (
    "wmd affairs foreign domestic satellite imagery media economy politics " +
    "series part quick take new first second third latest meeting visit talks launch launches launched test tests"
  ).split(/\s+/),
);

/** 하이픈 숫자형 기종 이름을 같은 꼴로 맞춘다: "HS-20", "Hwasong 20", "화성-20형" → "hwasong-20" */
export function modelTokensOf(text: string): Set<string> {
  const out = new Set<string>();
  const add = (family: string, num: string) => out.add(`${family}-${num.toLowerCase()}`);
  for (const m of text.matchAll(/\b(hwasong|hs|hwasal|pukguksong|shahab|df|kn)[- ]?(\d{1,3}[a-z]?)\b/gi)) {
    const fam = m[1].toLowerCase();
    add(fam === "hs" ? "hwasong" : fam, m[2]);
  }
  for (const m of text.matchAll(/화성포?[- ]?(\d{1,2})/g)) add("hwasong", m[1]);
  for (const m of text.matchAll(/\b([A-Z][a-z]{3,})[- ](\d{1,3})\b/g)) add(m[1].toLowerCase(), m[2]);
  return out;
}

function termsOf(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of text.toLowerCase().matchAll(/[a-z][a-z-]{3,}/g)) if (!GENERIC.has(m[0])) out.add(m[0]);
  return out;
}

export type AnalysisMatch = { item: AnalysisItem; score: number; reasons: { models: string[]; places: string[]; terms: string[]; actor: boolean } };

export function analysisForFlash(text: string, at: number, items: readonly AnalysisItem[]): AnalysisMatch[] {
  if (!text.trim() || items.length === 0) return [];
  // 한국어 단신은 핵심 낱말을 영문 토큰으로 보태 싱크탱크 분석 글과 맞춘다
  const bridged = bridgeKoToEn(text);
  const models = modelTokensOf(bridged);
  const places = new Set(rareTagsOf(bridged));
  const actors = new Set(actorsOf(bridged));
  const flashTerms = termsOf(bridged);
  const out: AnalysisMatch[] = [];
  for (const item of items) {
    const published = item.publishedAt ? Date.parse(item.publishedAt) : NaN;
    if (!Number.isFinite(published) || Math.abs(published - at) > WINDOW_MS) continue;
    const itemText = bridgeKoToEn(`${item.title}. ${item.tags.join(" ")}. ${item.summary}`);
    if (regionMismatch(bridged, itemText)) continue;
    const sameModels = [...modelTokensOf(itemText)].filter((t) => models.has(t));
    const samePlaces = rareTagsOf(itemText).filter((t) => places.has(t));
    const actor = actorsOf(itemText).some((a) => actors.has(a));
    const itemTerms = termsOf(bridgeKoToEn(`${item.title} ${item.tags.join(" ")}`));
    const sameTerms = [...itemTerms].filter((t) => flashTerms.has(t));
    // 그 사안에만 나오는 표지(기종 이름)가 없으면 핵심어가 3개 이상 겹쳐야 한다
    if (sameModels.length === 0 && !coreOverlapPasses(bridged, itemText)) continue;

    let score = 0;
    if (sameModels.length > 0) score += 3;
    if (samePlaces.length > 0) score += 3;
    if (actor) score += 1;
    score += Math.min(sameTerms.length, 2);
    if (score < MIN_SCORE) continue;
    out.push({ item, score, reasons: { models: sameModels, places: samePlaces, terms: sameTerms.slice(0, 3), actor } });
  }
  return out.sort((a, b) => b.score - a.score || (b.item.publishedAt ?? "").localeCompare(a.item.publishedAt ?? "")).slice(0, MAX_ITEMS);
}
