import { describe, expect, it } from "vitest";
import {
  economyGenreContentMatches,
  isEconomySoftNoise,
  matchesEconomyGenreItem,
} from "@/lib/news/economyGenres";
import { isFeedItemRelevant, type NewsFeedDef } from "@/lib/news/feedCatalog";

const infraFeed: NewsFeedDef = {
  url: "https://example.com/infra",
  name: "Critical Minerals",
  theater: "global",
  topic: "economy",
  econGenre: "infra",
  unfiltered: true,
};

describe("economy soft noise", () => {
  it("flags sports and entertainment headlines", () => {
    expect(isEconomySoftNoise("Australia cricket team wins World Cup")).toBe(true);
    expect(isEconomySoftNoise("NBA finals draw record TV audience")).toBe(true);
    expect(isEconomySoftNoise("손흥민 축구 골 기록")).toBe(true);
  });

  it("keeps mineral and infrastructure headlines", () => {
    expect(isEconomySoftNoise("China rare earth export controls tighten")).toBe(false);
    expect(isEconomySoftNoise("Lithium mining investment rises in Australia")).toBe(false);
  });
});

describe("economyGenreContentMatches", () => {
  it("accepts infra keywords and rejects sports", () => {
    expect(
      economyGenreContentMatches(
        "Lithium and cobalt mining investment in Australia",
        "infra",
      ),
    ).toBe(true);
    expect(
      economyGenreContentMatches("Premier League stadium naming rights deal", "infra"),
    ).toBe(false);
  });

  it("keeps energy and chips distinct", () => {
    expect(economyGenreContentMatches("Brent crude jumps after OPEC cut", "energy")).toBe(
      true,
    );
    expect(economyGenreContentMatches("Brent crude jumps after OPEC cut", "chips")).toBe(
      false,
    );
    expect(economyGenreContentMatches("TSMC expands advanced chip fab", "chips")).toBe(
      true,
    );
  });
});

describe("matchesEconomyGenreItem", () => {
  it("hides sports even when tagged infra", () => {
    expect(
      matchesEconomyGenreItem(
        {
          econGenre: "infra",
          title: "Australia sports investment fund expands cricket venues",
        },
        "infra",
      ),
    ).toBe(false);
  });

  it("requires content match for specific genres", () => {
    expect(
      matchesEconomyGenreItem(
        {
          econGenre: "infra",
          title: "Generic Australia investment outlook improves",
        },
        "infra",
      ),
    ).toBe(false);
    expect(
      matchesEconomyGenreItem(
        {
          econGenre: "infra",
          title: "Critical minerals mining deal with China",
        },
        "infra",
      ),
    ).toBe(true);
  });

  it("allows markets breadth after soft-noise filter", () => {
    expect(
      matchesEconomyGenreItem(
        { econGenre: "markets", title: "US stocks rise on earnings beat" },
        "markets",
      ),
    ).toBe(true);
    expect(
      matchesEconomyGenreItem(
        { econGenre: "markets", title: "Football club IPO rumors swirl" },
        "markets",
      ),
    ).toBe(false);
  });
});

describe("isFeedItemRelevant economy genre gate", () => {
  it("drops sports from unfiltered infra Google feeds", () => {
    expect(
      isFeedItemRelevant(
        "Australia cricket stars sign record sponsorship deals",
        "Sports",
        infraFeed,
      ),
    ).toBe(false);
  });

  it("keeps mineral headlines on infra feeds", () => {
    expect(
      isFeedItemRelevant(
        "Rare earth mining investment jumps in Australia",
        "Business",
        infraFeed,
      ),
    ).toBe(true);
  });

  it("drops infra-tagged items that lack genre keywords", () => {
    expect(
      isFeedItemRelevant("Australia investment climate improves", undefined, infraFeed),
    ).toBe(false);
  });

  it("18차 점검: 여행 호텔·주류 회사·반려동물 진료비·동네 기름값·낚시성 투자 글은 트레이더 판 잡기사다", () => {
    expect(isEconomySoftNoise("5 Warm Weather Hotels Where You Can Escape the Cold")).toBe(true);
    expect(isEconomySoftNoise("Europe’s Booze Makers Can Keep the Good Times Going")).toBe(true);
    expect(isEconomySoftNoise("China slaps anti-dumping duties on European brandy, spirits makers hit")).toBe(false);
    expect(isEconomySoftNoise("Pet owners given more information on vet costs as reforms kick in")).toBe(true);
    expect(isEconomySoftNoise("Gas Price Survey Shows Wide Range Locally - Kicks96news.com")).toBe(true);
    expect(isEconomySoftNoise("Prediction: A $10,000 Investment in Nvidia Made Now Will Be Worth This Much by the End of 2027")).toBe(true);
    expect(isEconomySoftNoise("Buy Intel at $57: 3-Tranche Plan From $53 to $75 After a 60% Slide")).toBe(true);
    expect(isEconomySoftNoise("Nvidia Stock Is Doing Something for Only the 7th Time in History, and It Signals a Big Move in 2027")).toBe(true);
    expect(isEconomySoftNoise("Hotel stocks slide as oil price jump hits travel demand")).toBe(false);
  });
});
