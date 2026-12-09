import { describe, expect, it } from "vitest";
import type { FeedItem } from "./feed";
import { relatedReading } from "./related";

const mk = (sourceId: string, title: string, excerpt: string, at = "2026-12-08T00:00:00Z"): FeedItem => ({
  id: `${sourceId}-${title}`, sourceId, source: sourceId.toUpperCase(), title, url: `https://${sourceId}.org/${encodeURIComponent(title)}`, at, excerpt,
});

const filler = (n: number) => Array.from({ length: n }, (_, i) => mk(`o${i}`, `Trade policy report ${i}`, "Tariffs and trade policy remain a concern for markets and governments this season."));

const corpus: FeedItem[] = [
  mk("ctp", "Russian offensive assessment", "Russian forces claimed Orikhiv in Zaporizhia oblast but Ukrainian forces counterattacked near Huliaipole."),
  mk("ac", "Zaporizhia front stalls", "The Orikhiv sector in Zaporizhia remains contested as Russian forces fail to take Ukrainian control."),
  mk("rusi", "Orikhiv and the southern front", "Analysts examine Orikhiv, Zaporizhia and Russian claims of control over the Ukrainian city."),
  mk("csis", "Tariffs and trade", "Trade policy tariffs markets."),
  ...filler(12),
];

describe("속보에 연결되는 연구기관 글", () => {
  const query = "Russian forces claim capture of Orikhiv; Zaporizhia administration says city under Ukrainian control";

  it("낱말을 3개 이상, 희귀한 것을 2개 이상 공유한 글만 붙인다", () => {
    const r = relatedReading(query, corpus);
    expect(r.map((x) => x.sourceId).sort()).toEqual(["ac", "ctp", "rusi"]);
    expect(r[0]!.shared.some((t) => t.includes("orikhiv"))).toBe(true);
  });

  it("관계 없는 글은 붙지 않는다", () => {
    const r = relatedReading(query, corpus);
    expect(r.find((x) => x.sourceId === "csis")).toBeUndefined();
    expect(relatedReading("Typhoon warning issued for coastal Taiwan fishing fleets", corpus)).toEqual([]);
  });

  it("같은 기관 글은 가장 잘 맞는 한 편만 올린다", () => {
    const dup = [...corpus, mk("ctp", "Another Orikhiv Zaporizhia note", "Orikhiv Zaporizhia Russian offensive forces counterattacked Ukrainian.")];
    expect(relatedReading(query, dup).filter((x) => x.sourceId === "ctp")).toHaveLength(1);
  });

  it("글이 없거나 질의가 너무 짧으면 빈 목록", () => {
    expect(relatedReading(query, [])).toEqual([]);
    expect(relatedReading("Short note", corpus)).toEqual([]);
  });
});
