import type { DeepReportCategoryId } from "@/lib/deepReportCategories";
import type { FeedItem } from "./feed";

/**
 * 연구기관 글을 심층 보고서 7개 분야로 나눈다. 정확도가 먼저라서 낱말이 충분히 겹칠 때만 분야를 붙이고,
 * 애매하면 분야 없이 둔다(잘못 붙이느니 안 붙인다). 제목에 걸린 낱말은 요약에 걸린 것보다 두 배로 센다.
 */
const TERMS: Record<DeepReportCategoryId, RegExp[]> = {
  diplomacy: [/\bsummit\b/, /\btreat(y|ies)\b/, /\bnegotiat/, /\bdiplomat/, /\balliance/, /\bNATO\b/, /\btalks\b/, /\benvoy/, /\bbilateral/, /\bforeign minister/, /\bambassador/, /\bpeace (deal|plan|process)/],
  sanctions: [/\bsanction/, /\bexport controls?\b/, /\btariff/, /\bembargo/, /\bsupply chains?\b/, /\beconomic security\b/, /\bprice cap\b/, /\btrade war\b/, /\benergy security\b/],
  military: [/\bweapon/, /\bmissiles?\b/, /\bdrones?\b/, /\bfighter jets?\b/, /\bsubmarines?\b/, /\bdefen[cs]e (budget|spending|industry|procurement)/, /\bprocurement\b/, /\bmunitions?\b/, /\barsenal/, /\bair defen[cs]e/, /\bwarships?\b/, /\bmilitary (power|modernization|capabilit)/],
  battlefield: [/\bfront ?lines?\b/, /\boffensive\b/, /\bcounter-?offensive\b/, /\bbattlefield\b/, /\bcasualties\b/, /\bstrikes?\b/, /\btroops\b/, /\bsiege\b/, /\bairstrikes?\b/, /\bwar in\b/],
  nuclear: [/\bnuclear\b/, /\bwarheads?\b/, /\barms control\b/, /\bnon-?proliferation\b/, /\benrichment\b/, /\bdeterrence\b/, /\bICBMs?\b/, /\bNew START\b/],
  domains: [/\bmaritime\b/, /\bnaval\b/, /\bcyber/, /\bransomware\b/, /\bspace\b/, /\bsatellites?\b/, /\bundersea\b/, /\bRed Sea\b/, /\bStrait of\b/, /\bshipping\b/, /\bsea lanes?\b/],
  politics: [/\belections?\b/, /\bparliament/, /\bcoalition\b/, /\bleadership\b/, /\bsuccession\b/, /\bregime\b/, /\bprime minister\b/, /\bpresident\b/, /\bprotests?\b/, /\bdomestic politics\b/, /\bpolitical (crisis|transition)/],
};

const MIN_SCORE = 2;
const MAX_CATEGORIES = 2;

/** 제목은 문장 첫머리가 대문자라서 대소문자를 가리지 않고 찾는다 */
function hits(text: string, patterns: RegExp[]): number {
  let n = 0;
  for (const p of patterns) if (new RegExp(p.source, "i").test(text)) n += 1;
  return n;
}

export function classifyItem(item: Pick<FeedItem, "title" | "excerpt">): DeepReportCategoryId[] {
  const scored = (Object.keys(TERMS) as DeepReportCategoryId[]).map((id) => {
    const score = hits(item.title, TERMS[id]) * 2 + hits(item.excerpt, TERMS[id]);
    return { id, score };
  });
  return scored
    .filter((c) => c.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_CATEGORIES)
    .map((c) => c.id);
}
