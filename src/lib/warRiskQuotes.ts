/**
 * 보도 기준 전쟁위험 보험료 — 기사에서 뽑은 참고 수치.
 *
 * 시세표가 아니다. 선박·선주·브로커·항차마다 실제 견적이 다르고, 여기 값은
 * 기사 문장에 실린 「선가 대비 %」를 옮긴 것이다. 채용 공고 같은 `other` 잡음은
 * 해역 라벨이 없어 걸러진다.
 */

export type WarRiskQuote = {
  id: string;
  region: string;
  ratePct: number | null;
  rateHighPct: number | null;
  ratePrevPct: number | null;
  usdPerVoyage: number | null;
  direction: "up" | "down" | "flat" | null;
  confidence: "strong" | "medium" | string;
  quote?: string;
  headline: string;
  url: string;
  outlet: string | null;
  publishedAt: string | null;
};

export const WAR_RISK_REGION_LABEL: Record<string, { ko: string; en: string }> = {
  hormuz: { ko: "호르무즈", en: "Hormuz" },
  "red-sea": { ko: "홍해·아덴만", en: "Red Sea / Aden" },
  "black-sea": { ko: "흑해", en: "Black Sea" },
  "taiwan-strait": { ko: "대만해협", en: "Taiwan Strait" },
  malacca: { ko: "말라카", en: "Malacca" },
};

export function warRiskRegionLabel(region: string, en: boolean): string | null {
  const label = WAR_RISK_REGION_LABEL[region];
  if (!label) return null;
  return en ? label.en : label.ko;
}

export function formatWarRiskRate(q: Pick<WarRiskQuote, "ratePct" | "rateHighPct">): string {
  return q.rateHighPct !== null && q.rateHighPct !== undefined
    ? `${q.ratePct}–${q.rateHighPct}%`
    : `${q.ratePct}%`;
}

function timeOf(iso: string | null): number {
  if (!iso) return 0;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

/** 해역별로 수치가 있는 가장 최근 기사 한 건 (최신 우선, 같은 시각이면 근거 강한 쪽) */
export function latestPerRegion(quotes: readonly WarRiskQuote[]): WarRiskQuote[] {
  const by = new Map<string, WarRiskQuote>();
  for (const q of quotes) {
    if (q.ratePct === null || !WAR_RISK_REGION_LABEL[q.region]) continue;
    const cur = by.get(q.region);
    if (!cur) {
      by.set(q.region, q);
      continue;
    }
    const tq = timeOf(q.publishedAt);
    const tc = timeOf(cur.publishedAt);
    const betterConf = q.confidence === "strong" && cur.confidence !== "strong";
    if (tq > tc || (tq === tc && betterConf)) by.set(q.region, q);
  }
  return [...by.values()].sort((a, b) => timeOf(b.publishedAt) - timeOf(a.publishedAt));
}

/** 항로가 지나는 해역의 최신 보도만 고른다 */
export function quotesForRegions(
  quotes: readonly WarRiskQuote[],
  regions: readonly string[],
): WarRiskQuote[] {
  const latest = latestPerRegion(quotes);
  const order = new Map(regions.map((r, i) => [r, i]));
  return latest
    .filter((q) => order.has(q.region))
    .sort((a, b) => (order.get(a.region) ?? 99) - (order.get(b.region) ?? 99));
}
