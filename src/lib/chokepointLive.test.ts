import { describe, expect, it } from "vitest";
import { CHOKEPOINTS } from "@/data/chokepoints";
import { pickChokepointMarkets, pickChokepointNews, textMentions, chokepointTerms } from "@/lib/chokepointLive";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolymarketMarket } from "@/lib/polymarket/types";

const hormuz = CHOKEPOINTS.find((c) => c.slug === "strait-of-hormuz")!;
const item = (id: string, title: string, pubDate: string, titleKo?: string) =>
  ({ id, title, titleKo, pubDate, link: "https://x", source: "s" }) as unknown as NewsStreamItem;
const market = (id: string, question: string) =>
  ({ id, question, eventTitle: "", tags: "", subjects: { ko: [], en: [] }, probability: 0.3 }) as unknown as PolymarketMarket;

describe("길목 지금 칸", () => {
  it("별칭이 제목에 있으면 맞고, 없으면 거른다", () => {
    expect(textMentions("Tanker seized near Hormuz", chokepointTerms(hormuz))).toBe(true);
    expect(textMentions("호르무즈 해협 통항 재개", chokepointTerms(hormuz))).toBe(true);
    expect(textMentions("Red Sea attack", chokepointTerms(hormuz))).toBe(false);
  });

  it("속보는 이름이 든 것만, 최신순, 중복 없이 고른다", () => {
    const payload = {
      hero: item("a", "Hormuz drill", "2026-12-15T01:00:00Z"),
      flashHeroes: [item("b", "Unrelated", "2026-12-15T02:00:00Z"), item("a", "Hormuz drill", "2026-12-15T01:00:00Z")],
      verified: [item("c", "x", "2026-12-15T03:00:00Z", "호르무즈 유조선 나포")],
    };
    const out = pickChokepointNews(payload, hormuz);
    expect(out.map((i) => i.id)).toEqual(["c", "a"]);
  });

  it("응답이 비면 빈 목록이다", () => {
    expect(pickChokepointNews(null, hormuz)).toEqual([]);
    expect(pickChokepointMarkets(undefined, hormuz)).toEqual([]);
  });

  it("시장은 질문에 이름이 든 것만 고른다", () => {
    const out = pickChokepointMarkets([market("1", "Will Iran close the Strait of Hormuz?"), market("2", "Fed rate cut?")], hormuz);
    expect(out.map((m) => m.id)).toEqual(["1"]);
  });
});
