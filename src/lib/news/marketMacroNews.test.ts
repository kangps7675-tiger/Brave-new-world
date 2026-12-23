import { describe, expect, it } from "vitest";
import {
  classifyMarketMacroCategories,
  classifyMarketMacroNews,
  classifyMarketMacroUrgentFlash,
  filterMarketMacroEntries,
  isDeskInboxEligible,
  isMarketMacroInboxFlash,
  isMarketMacroUrgentFlash,
  isTrustedMarketMacroItem,
  marketMacroCategoryLabel,
  marketMacroFilterLabel,
  selectMarketMacroNews,
  selectUrgentMarketMacroFlashes,
  shouldKeepRssFlashInInbox,
} from "@/lib/news/marketMacroNews";
import type { NewsStreamItem } from "@/lib/news/types";

const NOW = Date.parse("2026-12-20T10:00:00Z");

function item(over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "news-1",
    title: "Fed cuts rates by 25 basis points",
    link: "https://www.reuters.com/markets/rates/fed-cuts-2026",
    source: "Reuters",
    publisher: "Reuters",
    pubDate: new Date(NOW - 10 * 60_000).toISOString(),
    theater: "global",
    trustTier: 1,
    outletVetted: true,
    feedTopic: "economy",
    econGenre: "macro",
    summary: "",
    ...over,
  };
}

describe("시장·거시 갈래 판별", () => {
  it("중앙은행·금리·국채는 central_bank", () => {
    expect(classifyMarketMacroNews(item())).toBe("central_bank");
    expect(
      classifyMarketMacroNews(
        item({ title: "Japan 10-year bond yield hits multi-year high", link: "https://www.ft.com/x" }),
      ),
    ).toBe("central_bank");
    expect(
      classifyMarketMacroNews(
        item({ title: "한국은행, 기준금리 동결 결정", link: "https://www.yna.co.kr/x" }),
      ),
    ).toBe("central_bank");
  });

  it("원유·가스·금·구리는 commodities", () => {
    expect(
      classifyMarketMacroNews(
        item({
          title: "Brent crude jumps 4% after OPEC+ agrees output cut",
          link: "https://www.reuters.com/oil/1",
        }),
      ),
    ).toBe("commodities");
    expect(
      classifyMarketMacroNews(
        item({
          title: "Copper hits record high on supply shortage fears",
          link: "https://www.bloomberg.com/copper",
        }),
      ),
    ).toBe("commodities");
    expect(
      classifyMarketMacroNews(
        item({ title: "천연가스 가격 급등, 호르무즈 봉쇄 우려", link: "https://www.yna.co.kr/gas" }),
      ),
    ).toBe("commodities");
  });

  it("반도체·원전·조선·방산 대형 계약은 strategic_industry", () => {
    expect(
      classifyMarketMacroNews(
        item({
          title: "Samsung to build $20 billion chip plant in Texas",
          link: "https://www.reuters.com/chips/1",
        }),
      ),
    ).toBe("strategic_industry");
    expect(
      classifyMarketMacroNews(
        item({
          title: "Hanwha Ocean wins $3 billion frigate contract",
          link: "https://www.reuters.com/defense/1",
        }),
      ),
    ).toBe("strategic_industry");
    expect(
      classifyMarketMacroNews(
        item({
          title: "원전 수주 확정, 전력망 투자 10조원",
          link: "https://www.yna.co.kr/nuclear",
        }),
      ),
    ).toBe("strategic_industry");
  });

  it("국부펀드·국책금융은 sovereign_fund", () => {
    expect(
      classifyMarketMacroCategories(
        item({
          title: "Saudi PIF invests $10 billion in AI data center",
          link: "https://www.bloomberg.com/pif",
        }),
      ),
    ).toContain("sovereign_fund");
  });

  it("관세·수출통제는 trade_policy — 인사 제재 단독은 제외", () => {
    expect(
      classifyMarketMacroNews(
        item({
          title: "US imposes new tariffs on Chinese chips",
          link: "https://www.reuters.com/trade/1",
        }),
      ),
    ).toBe("trade_policy");
    // 섹터 낱말이 없는 인사 제재는 시장·거시 뉴스가 아니다
    expect(
      classifyMarketMacroNews(
        item({
          title: "US sanctions Russian generals over war",
          link: "https://www.reuters.com/sanctions/1",
        }),
      ),
    ).toBeNull();
  });
});

describe("거르는 기사 — 투자 자문·오피니언·찌라시·미검증", () => {
  it("매수·매도·추천·유망·수혜주 표현은 싣지 않는다", () => {
    for (const title of [
      "Top 5 stocks to buy now as Fed cuts rates",
      "Gold miners: 3 stocks to buy for 2027",
      "삼성전자 매수 추천, 목표주가 상향",
      "반도체 수혜주 정리",
    ]) {
      expect(classifyMarketMacroNews(item({ title })), title).toBeNull();
    }
  });

  it("오피니언·전망·시황은 사실 보도가 아니다", () => {
    for (const title of [
      "Oil market outlook: what to watch next week",
      "Fed rate decision preview: what investors expect",
      "시황 브리핑: 오늘의 증시 전망",
      "주간 전망: 금리와 원자재",
    ]) {
      expect(classifyMarketMacroNews(item({ title })), title).toBeNull();
    }
  });

  it("찌라시·타블로이드와 미확인 3등급·미검증 매체는 뺀다", () => {
    expect(
      isTrustedMarketMacroItem(
        item({
          title: "Fed to cut rates next week, insiders say",
          link: "https://www.dailymail.co.uk/news/article-1",
          source: "Daily Mail",
        }),
      ),
    ).toBe(false);
    expect(
      isTrustedMarketMacroItem(
        item({ title: "Fed cuts rates by 25 bp", link: "https://tass.com/economy/1", source: "TASS", trustTier: 3 }),
      ),
    ).toBe(false);
    expect(
      isTrustedMarketMacroItem(
        item({
          title: "Fed cuts rates by 25 bp",
          link: "https://news.google.com/rss/articles/abc",
          source: "Some Blog",
          outletVetted: false,
        }),
      ),
    ).toBe(false);
    // 등록 매체(Reuters)는 통과
    expect(isTrustedMarketMacroItem(item())).toBe(true);
  });
});

describe("selectMarketMacroNews — 탭 목록", () => {
  it("신뢰 매체만, 최신순, 링크 중복 제거, 72시간 밖 제외", () => {
    const fresh = item({ id: "a", title: "Fed cuts rates by 25 basis points", pubDate: new Date(NOW - 5 * 60_000).toISOString() });
    const older = item({
      id: "b",
      title: "OPEC+ agrees output cut, Brent surges",
      link: "https://www.reuters.com/oil/2",
      pubDate: new Date(NOW - 60 * 60_000).toISOString(),
    });
    const dup = item({ id: "c", title: "Fed cuts rates by 25 basis points", pubDate: new Date(NOW - 30 * 60_000).toISOString() });
    const stale = item({
      id: "d",
      title: "Brent crude jumps on supply outage",
      link: "https://www.reuters.com/oil/3",
      pubDate: new Date(NOW - 100 * 60 * 60_000).toISOString(),
    });
    const noisy = item({
      id: "e",
      title: "Fed cuts rates by 25 basis points",
      link: "https://www.thesun.co.uk/x",
      source: "The Sun",
    });
    const picked = selectMarketMacroNews([older, fresh, dup, stale, noisy], { now: NOW });
    expect(picked.map((e) => e.item.id)).toEqual(["a", "b"]);
    expect(picked[0].category).toBe("central_bank");
    expect(picked[1].category).toBe("commodities");
  });

  it("갈래 필터는 해당 갈래가 걸린 항목만 남긴다", () => {
    const entries = selectMarketMacroNews(
      [
        item({ id: "a", title: "Fed cuts rates by 25 basis points" }),
        item({
          id: "b",
          title: "Brent crude jumps 4% after OPEC+ agrees output cut",
          link: "https://www.reuters.com/oil/1",
        }),
      ],
      { now: NOW },
    );
    expect(filterMarketMacroEntries(entries, "all")).toHaveLength(2);
    expect(filterMarketMacroEntries(entries, "central_bank").map((e) => e.item.id)).toEqual(["a"]);
    expect(filterMarketMacroEntries(entries, "commodities").map((e) => e.item.id)).toEqual(["b"]);
    expect(filterMarketMacroEntries(entries, "trade_policy")).toHaveLength(0);
  });

  it("라벨은 한·영 모두 제공한다", () => {
    expect(marketMacroCategoryLabel("central_bank", "ko")).toBe("금리·중앙은행");
    expect(marketMacroCategoryLabel("central_bank", "en")).toBe("Rates & central banks");
    expect(marketMacroFilterLabel("all", "ko")).toBe("전체");
    expect(marketMacroFilterLabel("all", "en")).toBe("All");
  });
});

describe("속보수신함 급보 판정 — 일상 시황·전망은 거른다", () => {
  it("긴급 금리·중앙은행 결정은 급보", () => {
    expect(classifyMarketMacroUrgentFlash(item())?.kind).toBe("central_bank");
    expect(
      classifyMarketMacroUrgentFlash(
        item({ title: "ECB holds interest rates steady", link: "https://www.reuters.com/ecb/1" }),
      )?.kind,
    ).toBe("central_bank");
    expect(
      classifyMarketMacroUrgentFlash(
        item({ title: "Bank of Japan hikes rates to 1%", link: "https://www.reuters.com/boj/1" }),
      )?.kind,
    ).toBe("central_bank");
    expect(
      classifyMarketMacroUrgentFlash(
        item({ title: "한국은행, 기준금리 인하 결정", link: "https://www.yna.co.kr/bok" }),
      )?.kind,
    ).toBe("central_bank");
  });

  it("금리 전망·기대 기사는 급보가 아니다", () => {
    for (const title of [
      "Fed expected to cut rates next month",
      "Traders bet on Fed rate cut as inflation cools",
      "ECB rate cut hopes lift stocks",
      "Fed rate hike fears weigh on bonds",
    ]) {
      expect(isMarketMacroUrgentFlash(item({ title })), title).toBe(false);
    }
  });

  it("공급망·원자재 급변은 급보", () => {
    expect(
      classifyMarketMacroUrgentFlash(
        item({
          title: "Brent crude surges 5% after tanker attack in Red Sea",
          link: "https://www.reuters.com/oil/shock",
        }),
      )?.kind,
    ).toBe("commodity_supply");
    expect(
      classifyMarketMacroUrgentFlash(
        item({
          title: "OPEC+ agrees deep output cut",
          link: "https://www.reuters.com/opec/1",
        }),
      )?.kind,
    ).toBe("commodity_supply");
    expect(
      classifyMarketMacroUrgentFlash(
        item({
          title: "Natural gas prices jump as pipeline outage halts flows",
          link: "https://www.bloomberg.com/gas/1",
          source: "Bloomberg",
          publisher: "Bloomberg",
        }),
      )?.kind,
    ).toBe("commodity_supply");
  });

  it("원자재·금 일상 시황은 급보가 아니다", () => {
    for (const title of [
      "Gold steadies as dollar weakens",
      "Oil prices rise as investors weigh demand outlook",
      "Copper edges higher in quiet trading",
      "Gold prices today: what analysts expect",
    ]) {
      expect(isMarketMacroUrgentFlash(item({ title })), title).toBe(false);
    }
  });

  it("확정된 대형 국책투자 capex·전략 계약은 급보", () => {
    expect(
      classifyMarketMacroUrgentFlash(
        item({
          title: "Meta breaks ground on $2 billion AI data center in Louisiana",
          link: "https://www.reuters.com/tech/meta-dc",
        }),
      )?.kind,
    ).toBe("strategic_capex");
    expect(
      classifyMarketMacroUrgentFlash(
        item({
          title: "Saudi PIF signs $20 billion deal to invest in AI data centers",
          link: "https://www.bloomberg.com/pif/1",
          source: "Bloomberg",
          publisher: "Bloomberg",
        }),
      )?.kind,
    ).toBe("strategic_capex");
    // 규모 없는 진행형은 급보가 아니다
    expect(
      isMarketMacroUrgentFlash(
        item({ title: "Microsoft to build data center in Wisconsin", link: "https://www.reuters.com/tech/ms" }),
      ),
    ).toBe(false);
  });

  it("관세·수출통제 급보와 위협·검토 기사", () => {
    expect(
      classifyMarketMacroUrgentFlash(
        item({
          title: "US imposes new tariffs on Chinese chips",
          link: "https://www.reuters.com/trade/2",
        }),
      )?.kind,
    ).toBe("trade_shock");
    for (const title of [
      "Trump threatens 100% tariffs on Chinese goods",
      "EU weighs new sanctions on Russian oil",
      "US considers expanding chip export controls",
    ]) {
      expect(isMarketMacroUrgentFlash(item({ title })), title).toBe(false);
    }
  });

  it("찌라시·미검증 매체는 급보로도 통과하지 못한다", () => {
    expect(
      isMarketMacroUrgentFlash(
        item({
          title: "Fed cuts rates by 25 basis points",
          link: "https://www.dailymail.co.uk/x",
          source: "Daily Mail",
        }),
      ),
    ).toBe(false);
  });

  it("selectUrgentMarketMacroFlashes는 급보만 남긴다", () => {
    const entries = selectMarketMacroNews(
      [
        item({ id: "urgent", title: "Fed cuts rates by 25 basis points" }),
        item({ id: "daily", title: "Gold steadies as dollar weakens", link: "https://www.reuters.com/gold/1" }),
      ],
      { now: NOW },
    );
    expect(selectUrgentMarketMacroFlashes(entries).map((e) => e.item.id)).toEqual(["urgent"]);
  });
});

describe("속보수신함 가드 — 트레이더 급보만 통과(2026-12-21 강화)", () => {
  it("지정학·안보 RSS는 하드 카탈리스트만 통과하고 단순 보도·회담 예고는 거른다", () => {
    expect(
      shouldKeepRssFlashInInbox(
        item({
          title: "Iran closes Strait of Hormuz to tankers after vessel seizure",
          feedTopic: "defense",
          econGenre: undefined,
        }),
      ),
    ).toBe(true);
    for (const title of [
      "Missile strike on Kyiv kills three",
      "Russia and Ukraine agree to new ceasefire talks",
      "Unidentified drone spotted near base, no impact reported",
      "Defense ministers meet to discuss aid package",
    ]) {
      expect(
        shouldKeepRssFlashInInbox(item({ title, feedTopic: "defense", econGenre: undefined })),
        title,
      ).toBe(false);
    }
  });

  it("경제 피드의 일상 시황은 수신함에서 빠지고 급보는 남는다", () => {
    expect(
      shouldKeepRssFlashInInbox(
        item({ title: "Stocks wobble as investors await Fed decision", feedTopic: "economy" }),
      ),
    ).toBe(false);
    expect(shouldKeepRssFlashInInbox(item({ title: "Fed cuts rates by 25 basis points" }))).toBe(true);
  });

  it("LiveFlashDesk 카드 가드 — 경제 rss는 급보만, 지정학 rss는 하드 카탈리스트만, 전보는 그대로", () => {
    expect(isDeskInboxEligible({ source: "rss", feedTopic: "economy", marketMacroUrgent: false })).toBe(false);
    expect(isDeskInboxEligible({ source: "rss", feedTopic: "economy", marketMacroUrgent: true })).toBe(true);
    expect(isDeskInboxEligible({ source: "rss", feedTopic: "economy" })).toBe(false);
    // 지정학 rss는 제목이 하드 카탈리스트일 때만 통과
    expect(isDeskInboxEligible({ source: "rss", feedTopic: "defense" })).toBe(false);
    expect(
      isDeskInboxEligible({
        source: "rss",
        feedTopic: "defense",
        title: "NATO invokes Article 4 after airspace violation",
      }),
    ).toBe(true);
    expect(isDeskInboxEligible({ source: "liveua" })).toBe(true);
    expect(isDeskInboxEligible({ source: "ukmto" })).toBe(true);
  });

  it("장기 국책투자(capex) 계획은 급보 배지에는 남지만 속보수신함에서는 빠진다", () => {
    const capex = item({
      title: "Meta breaks ground on $2 billion AI data center in Louisiana",
      link: "https://www.reuters.com/tech/meta-dc",
    });
    expect(isMarketMacroUrgentFlash(capex)).toBe(true);
    expect(isMarketMacroInboxFlash(capex)).toBe(false);
    expect(shouldKeepRssFlashInInbox(capex)).toBe(false);
    expect(selectUrgentMarketMacroFlashes([{ item: capex, category: "strategic_industry" } as never])).toEqual([]);
  });
});
