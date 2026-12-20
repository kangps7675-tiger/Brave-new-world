import { describe, expect, it } from "vitest";
import { marketHintForTheme } from "./marketAssets";
import { buildMacroBriefing } from "./rollup";
import type { MacroRssInputItem } from "./types";

function rss(
  partial: Partial<MacroRssInputItem> & Pick<MacroRssInputItem, "id" | "title" | "link">,
): MacroRssInputItem {
  return {
    source: "Reuters",
    pubDate: new Date(Date.now() - 30 * 60_000).toISOString(),
    theater: "middle-east",
    trustTier: 1,
    urgencyScore: 80,
    ageMinutes: 30,
    feedTopic: "defense",
    ...partial,
  };
}

describe("macro market assets", () => {
  it("maps Hormuz choke to oil/gas/VIX preferred set", () => {
    const hint = marketHintForTheme("choke:hormuz", "ko");
    expect(hint.chokepointId).toBe("choke-hormuz");
    expect(hint.symbols).toEqual(expect.arrayContaining(["CL=F", "BZ=F", "NG=F", "^VIX"]));
    expect(hint.symbols.length).toBeLessThanOrEqual(6);
    expect(hint.note).toMatch(/초크 연계|원유|호르무즈|에너지/);
  });

  it("maps russia-ukraine theater to grain/energy economy set", () => {
    const hint = marketHintForTheme("theater:russia-ukraine", "en");
    expect(hint.theater).toBe("russia-ukraine");
    expect(hint.symbols).toEqual(expect.arrayContaining(["ZW=F", "CL=F", "^VIX"]));
    expect(hint.chokepointId).toBeNull();
  });

  it("attaches marketSymbols on rollup topics", () => {
    const payload = buildMacroBriefing({
      domain: "geo",
      lang: "ko",
      rssItems: [
        rss({
          id: "r1",
          title: "Navy escorts tankers through Strait of Hormuz after drone attack",
          link: "https://www.reuters.com/hormuz-1",
          summary: "IRGC threat military blockade Hormuz",
        }),
      ],
      gdeltEvents: [],
    });
    const top = payload.topics.find((t) => t.id === "choke:hormuz");
    expect(top).toBeTruthy();
    expect(top!.marketSymbols.length).toBeGreaterThan(0);
    expect(top!.marketChokepointId).toBe("choke-hormuz");
    expect(top!.marketAgeMinutes).toBeGreaterThanOrEqual(0);
    expect(top!.marketNote.length).toBeGreaterThan(0);
  });

  it("macro·shipping·infra·markets 테마에 채권·신용·환율·운임·희토류·금융 심볼을 붙인다", () => {
    const macro = marketHintForTheme("econ:macro", "ko");
    expect(macro.symbols).toEqual(expect.arrayContaining(["^TNX", "TLT", "TIP", "HYG", "DX-Y.NYB", "JPY=X"]));
    expect(macro.symbols.length).toBeLessThanOrEqual(6);

    const shipping = marketHintForTheme("econ:shipping", "en");
    expect(shipping.symbols).toEqual(expect.arrayContaining(["BDRY", "MOS"]));
    expect(shipping.note).toMatch(/fertilizer|freight/i);

    const infra = marketHintForTheme("econ:infra", "ko");
    expect(infra.symbols).toContain("MP");

    const markets = marketHintForTheme("econ:markets", "ko");
    expect(markets.symbols).toEqual(expect.arrayContaining(["GS", "KRE"]));
  });

  it("에너지·조선·반도체·인프라 테마에 원전·조선·중국 파운드리·전력망 심볼을 붙인다", () => {
    const energy = marketHintForTheme("econ:energy", "ko");
    expect(energy.symbols).toEqual(expect.arrayContaining(["URA", "CEG", "VST"]));
    const shipping = marketHintForTheme("econ:shipping", "ko");
    expect(shipping.symbols).toEqual(expect.arrayContaining(["BDRY", "MOS", "HII", "329180.KS"]));
    const chips = marketHintForTheme("econ:chips", "ko");
    expect(chips.symbols).toEqual(expect.arrayContaining(["TSM", "0981.HK", "LRCX"]));
    const infra = marketHintForTheme("econ:infra", "ko");
    expect(infra.symbols).toEqual(expect.arrayContaining(["GEV", "ETN", "PWR", "VRT", "MP"]));
  });
});
