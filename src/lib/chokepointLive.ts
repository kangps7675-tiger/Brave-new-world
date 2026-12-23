import type { Chokepoint } from "@/data/chokepoints";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 길목 페이지의 «지금» 칸 — 이미 받는 속보 스트림과 예측 시장 목록에서 이 길목 이름이 들어간 것만 고른다.
 *
 * 맞추는 기준은 하나다. 길목 이름과 별칭(`chokepoints.ts`의 name·aliases)이 제목이나 질문에 글자 그대로 있는가.
 * 뜻으로 고르지 않으니 «홍해 입구»처럼 이름 없이 쓴 기사는 빠진다. 빠지는 쪽이 엉뚱한 기사가 붙는 쪽보다 낫다.
 */

export function chokepointTerms(cp: Pick<Chokepoint, "name" | "aliases">): string[] {
  const terms = [cp.name.ko, ...cp.aliases];
  // 영어 이름은 «Strait of Hormuz»처럼 긴 꼴이라 따로 잘라 쓰지 않고 별칭에 맡긴다
  return Array.from(new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 3)));
}

export function textMentions(text: string | null | undefined, terms: readonly string[]): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return terms.some((term) => lower.includes(term.toLowerCase()));
}

type StreamLike = {
  hero?: (NewsStreamItem & { ageMinutes?: number }) | null;
  flashHeroes?: (NewsStreamItem & { ageMinutes?: number })[];
  verified?: NewsStreamItem[];
};

export function pickChokepointNews(
  payload: StreamLike | null | undefined,
  cp: Pick<Chokepoint, "name" | "aliases">,
  max = 5,
): NewsStreamItem[] {
  if (!payload) return [];
  const terms = chokepointTerms(cp);
  const pool: NewsStreamItem[] = [
    ...(payload.hero ? [payload.hero] : []),
    ...(payload.flashHeroes ?? []),
    ...(payload.verified ?? []),
  ];
  const seen = new Set<string>();
  const hits: NewsStreamItem[] = [];
  for (const item of pool) {
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    if (textMentions(`${item.title} ${item.titleKo ?? ""}`, terms)) hits.push(item);
  }
  hits.sort((a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate));
  return hits.slice(0, max);
}

export function pickChokepointMarkets(
  markets: readonly PolymarketMarket[] | null | undefined,
  cp: Pick<Chokepoint, "name" | "aliases">,
  max = 4,
): PolymarketMarket[] {
  if (!markets) return [];
  const terms = chokepointTerms(cp);
  return markets
    .filter((m) =>
      textMentions(`${m.question} ${m.eventTitle} ${m.tags} ${m.subjects?.en?.join(" ") ?? ""} ${m.subjects?.ko?.join(" ") ?? ""}`, terms),
    )
    .slice(0, max);
}
