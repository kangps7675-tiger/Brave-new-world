import { describe, expect, it } from "vitest";
import {
  assessTraderMacroFlash,
  buildTraderMacroFlashHeroes,
  isTraderMacroUrgentFlash,
  selectTraderMacroFlashPool,
  traderFlashDedupeKey,
  TRADER_MACRO_FLASH_MAX_AGE_MINUTES,
  type TraderMacroFlashInput,
} from "@/lib/traderMacroFlash";
import type { NewsStreamItem } from "@/lib/news/types";
import type { MarketMacroEntry } from "@/lib/news/marketMacroNews";
import { shouldOpenBreakingFlash } from "@/lib/news/breakingFlash";
import { isMajorBreakingFlashHero } from "@/lib/news/majorBreakingFlash";
import type { HeroBreakingItem } from "@/lib/news/types";

const NOW = Date.parse("2026-12-28T04:00:00.000Z");

function item(
  partial: Partial<TraderMacroFlashInput> & Pick<TraderMacroFlashInput, "id" | "title">,
): TraderMacroFlashInput {
  return {
    source: "Reuters",
    outletVetted: true,
    trustTier: 1,
    pubDate: new Date(NOW - 5 * 60_000).toISOString(),
    feedTopic: "economy",
    ...partial,
  };
}

function full(partial: Partial<NewsStreamItem> & Pick<NewsStreamItem, "id" | "title">): NewsStreamItem {
  return {
    link: `https://example.com/${partial.id}`,
    source: "Reuters",
    outletVetted: true,
    pubDate: new Date(NOW - 5 * 60_000).toISOString(),
    theater: "global",
    trustTier: 1,
    feedTopic: "economy",
    ...partial,
  };
}

function macroEntry(it: NewsStreamItem): MarketMacroEntry {
  return { item: it, category: "central_bank", categories: ["central_bank"] };
}

describe("3 시장 FLASH — 순수 거시·경제 속보 공급 문턱 (traderMacroFlash)", () => {
  it.each([
    ["Fed cuts interest rates by 50 basis points", "central_bank", 3],
    ["ECB holds rates steady as inflation cools", "central_bank", 3],
    ["BOJ raises interest rates to 1%", "central_bank", 3],
    ["Bank of England cuts its key rate to 3.75%", "central_bank", 3],
    ["Turkey's central bank raises rates to 40%", "central_bank", 3],
    ["US CPI comes in hotter than expected", "macro_data", 2],
    ["US nonfarm payrolls beat forecasts", "macro_data", 2],
    ["US GDP misses estimates as growth slows", "macro_data", 2],
    ["Inflation unexpectedly rises to 4%", "macro_data", 2],
    ["US imposes 25% tariffs on Chinese goods", "trade_shock", 2],
    ["EU agrees new sanctions on Russian oil exports", "trade_shock", 2],
    ["US expands export controls on AI chips", "trade_shock", 2],
    ["China retaliates with tariffs on US farm goods", "trade_shock", 2],
    ["S&P 500 plunges 7% triggering circuit breaker", "macro_shock", 3],
    ["Moody's downgrades US credit rating", "macro_shock", 3],
    ["Fitch downgrades France", "macro_shock", 3],
    ["Argentina defaults on its sovereign debt", "macro_shock", 3],
    ["Regional bank fails as depositors flee", "macro_shock", 3],
    ["Nvidia earnings beat estimates as shares surge", "corporate_shock", 2],
    ["Boeing issues profit warning after quarterly loss", "corporate_shock", 2],
    ["Microsoft announces $69 billion acquisition of Activision", "corporate_shock", 2],
    ["Apple files for bankruptcy", "corporate_shock", 2],
    ["테슬라 분기 실적 서프라이즈…시간외 주가 급등", "corporate_shock", 2],
    ["Oil surges 8% after OPEC+ agrees to cut crude output", "commodity_shock", 2],
    ["Gold hits a record high as investors seek safety", "commodity_shock", 2],
    ["Bitcoin tops $100,000 as crypto rally accelerates", "commodity_shock", 2],
    // 한국어
    ["연준, 기준금리 0.25%p 인하", "central_bank", 3],
    ["한국은행, 기준금리 동결 결정", "central_bank", 3],
    ["미국 소비자물가 예상치 상회", "macro_data", 2],
    ["미국 CPI 예상치 웃돌아…인플레이션 재점화", "macro_data", 2],
    ["미국, 중국산 전기차에 관세 100% 부과", "trade_shock", 2],
    ["코스피 급락…서킷브레이커 발동", "macro_shock", 3],
    ["엔비디아 분기 실적 발표…영업이익 급증", "corporate_shock", 2],
    ["금값 사상 최고…국제유가도 급등", "commodity_shock", 2],
  ])("통과 — %s (%s)", (title, kind, tier) => {
    const a = assessTraderMacroFlash(item({ id: `ok-${title}`, title }), { now: NOW });
    expect(a, title).not.toBeNull();
    expect(a!.kind, title).toBe(kind);
    expect(a!.tier, title).toBe(tier);
    expect(isTraderMacroUrgentFlash(item({ id: `ok2-${title}`, title }), { now: NOW })).toBe(true);
  });

  it("단순 시황·예고·전망·의견·전선 단독 속보·미래형은 거른다", () => {
    const excluded = [
      // 단순 시황 잡담
      "Stocks edge higher as traders await Fed decision",
      "Wall Street ends mixed as tech shares slip",
      "S&P 500 rises 0.3% in quiet trading",
      "Oil prices steady as traders weigh demand outlook",
      "Gold prices little changed ahead of Fed",
      "Asian stocks slip ahead of US jobs data",
      "10-year Treasury yield edges up to 4.5%",
      "Coinbase shares jump after bitcoin rally",
      "Dollar edges up against yen",
      "유가 소폭 상승…거래량 한산",
      "코스피, 외국인 매수에 상승 마감",
      "금값 소폭 하락",
      // 예고·전망·가능성·검토 (결과가 아니다)
      "Fed expected to cut interest rates next week",
      "What to expect from the Fed's rate decision",
      "Fed signals rate cuts possible in 2026",
      "Fed minutes show officials wary of cutting rates",
      "Markets bet on a March rate cut",
      "US CPI preview: economists expect 0.3% rise",
      "US CPI rises 0.4% in November",
      "연준, 기준금리 동결 전망",
      "연준 금리 인하 가능성 커져",
      "미국 관세 부과 검토…협상 진행",
      "Trump threatens 200% tariff on EU goods",
      "US weighs new sanctions on Russia",
      "EU agrees to consider new sanctions",
      "Apple shares rise ahead of earnings",
      "Nvidia shares rise 2%",
      "Analysts raise Nvidia price target",
      "Should you buy bank stocks now?",
      "Explainer: how tariff wars hit inflation",
      "오피니언: 금리 인하가 필요한 이유",
      // 발언·의견일 뿐 발표가 아니다
      "Fed's Powell says inflation is still too high",
      "Fed's Waller says inflation higher than expected",
      // 전선·지정학 단독 속보
      "Russian missile strike on Kyiv kills 5",
      "Pokrovsk falls to Russian forces",
      "North Korea conducts nuclear test",
      "Houthi missile hits US warship in Red Sea",
      "우크라이나군, 동부 전선에서 후퇴",
      "러시아군, 포크로우스크 함락",
      // 스포츠·연예
      "World Cup final draws record TV audience",
    ];
    for (const title of excluded) {
      expect(
        assessTraderMacroFlash(item({ id: `no-${title}`, title }), { now: NOW }),
        title,
      ).toBeNull();
    }
  });

  it("오탐 차단 — 주택·자동차 판매 지표, 익명 감원, 광산 사고·유조선 화재는 거른다", () => {
    const excluded = [
      // 지표(매출·판매)를 기업 쇼크로 오분류하던 것
      "US home sales jump 5% as mortgage rates fall",
      "US auto sales surge 8% in December",
      // 규모·주체가 확인되지 않아 기업 쇼크가 아닌 감원
      "Company to cut 500 jobs in restructuring",
      "Company to cut 2,000 jobs in restructuring",
      // 사고·무력 사건을 원자재 가격 충격으로 오분류하던 것
      "Explosion at gold mine in South Africa kills 3",
      "Oil tanker on fire after Houthi attack in Red Sea",
      "Oil tanker seized by Iran in Strait of Hormuz",
    ];
    for (const title of excluded) {
      expect(
        assessTraderMacroFlash(item({ id: `fp-${title}`, title }), { now: NOW }),
        title,
      ).toBeNull();
    }
  });

  it("정상 회귀 — 규모 확인 감원·기업 실적 sales·지표 서프라이즈·원자재 급등은 그대로", () => {
    const kindOf = (title: string) =>
      assessTraderMacroFlash(item({ id: `ok-${title}`, title }), { now: NOW })?.kind ?? null;
    expect(kindOf("Boeing to cut 17,000 jobs")).toBe("corporate_shock");
    expect(kindOf("Apple sales beat estimates")).toBe("corporate_shock");
    expect(kindOf("US home sales jump more than expected")).toBe("macro_data");
    expect(kindOf("US retail sales surge more than expected")).toBe("macro_data");
    expect(kindOf("Oil surges 8% after OPEC+ agrees to cut crude output")).toBe("commodity_shock");
  });

  it("신선도 — 45분을 넘긴 기사·너무 미래의 기사는 배너 폭탄이 되지 않는다", () => {
    const t = "Fed cuts interest rates by 50 basis points";
    const ok = item({
      id: "fresh",
      title: t,
      pubDate: new Date(NOW - (TRADER_MACRO_FLASH_MAX_AGE_MINUTES - 1) * 60_000).toISOString(),
    });
    const stale = item({
      id: "stale",
      title: t,
      pubDate: new Date(NOW - (TRADER_MACRO_FLASH_MAX_AGE_MINUTES + 1) * 60_000).toISOString(),
    });
    const wayFuture = item({
      id: "future",
      title: t,
      pubDate: new Date(NOW + 3 * 3_600_000).toISOString(),
    });
    const noDate = item({ id: "nodate", title: t, pubDate: undefined });
    expect(isTraderMacroUrgentFlash(ok, { now: NOW })).toBe(true);
    expect(isTraderMacroUrgentFlash(stale, { now: NOW })).toBe(false);
    expect(isTraderMacroUrgentFlash(wayFuture, { now: NOW })).toBe(false);
    expect(isTraderMacroUrgentFlash(noDate, { now: NOW })).toBe(false);
    // hero의 ageMinutes가 있으면 pubDate보다 그것을 우선한다
    expect(
      isTraderMacroUrgentFlash(item({ id: "h-old", title: t, ageMinutes: 90 }), { now: NOW }),
    ).toBe(false);
    expect(
      isTraderMacroUrgentFlash(item({ id: "h-fresh", title: t, ageMinutes: 10 }), { now: NOW }),
    ).toBe(true);
  });

  it("출처 가드 — 비데스크·찌라시·3등급 단독은 거른다", () => {
    expect(
      isTraderMacroUrgentFlash(
        item({ id: "tier3", title: "Fed cuts interest rates by 50 basis points", trustTier: 3 }),
        { now: NOW },
      ),
    ).toBe(false);
    expect(
      isTraderMacroUrgentFlash(
        item({
          id: "social",
          title: "Fed cuts interest rates by 50 basis points",
          link: "https://x.com/someone/status/1",
          outletVetted: undefined,
          source: "x",
        }),
        { now: NOW },
      ),
    ).toBe(false);
  });

  it("시장·거시 피드 항목(marketMacroItems·flashCandidates)을 HeroBreakingItem 후보로 바꾸고 중복을 없앤다", () => {
    const fed = full({ id: "fed", title: "Fed cuts interest rates by 50 basis points" });
    const cpi = full({ id: "cpi", title: "US CPI comes in hotter than expected" });
    const ko = full({ id: "bok", title: "연준, 기준금리 0.25%p 인하", titleKo: "연준, 기준금리 0.25%p 인하" });
    const noise = full({ id: "noise", title: "Stocks edge higher in quiet trading" });
    const dupFed = full({
      id: "fed-dup",
      title: "Fed cuts interest rates by 50 basis points",
      link: fed.link,
    });
    const heroes = buildTraderMacroFlashHeroes({
      macroItems: [macroEntry(fed), macroEntry(cpi)],
      macroFlashItems: [ko, noise, dupFed],
      now: NOW,
    });
    expect(heroes.map((h) => h.id).sort()).toEqual(["bok", "cpi", "fed"]);
    const fedHero = heroes.find((h) => h.id === "fed")!;
    expect(fedHero.breakingGrade).toBe(10);
    expect(fedHero.breakingRank).toBe("S");
    expect(fedHero.heroStatus).toBe("breaking");
    expect(fedHero.ageMinutes).toBeCloseTo(5, 5);
    expect(heroes.find((h) => h.id === "cpi")!.breakingGrade).toBe(8);
    // 최신순
    expect(heroes[0].id).not.toBe("noise");
  });

  it("서버 풀 선택 — 같은 경제 피드에서 순수 거시 속보만 추리고 id·링크 중복을 없앤다", () => {
    const pool: NewsStreamItem[] = [
      full({ id: "fed", title: "Fed cuts interest rates by 50 basis points" }),
      full({ id: "cpi", title: "US CPI comes in hotter than expected" }),
      full({ id: "old", title: "Fed cuts interest rates by 50 basis points", link: "https://example.com/old", pubDate: new Date(NOW - 3 * 3_600_000).toISOString() }),
      full({ id: "chatter", title: "Stocks edge higher as traders await Fed decision" }),
      full({ id: "war", title: "Russian missile strike on Kyiv kills 5", feedTopic: "defense" }),
      full({ id: "dup", title: "US CPI comes in hotter than expected", link: "https://example.com/cpi" }),
    ];
    const out = selectTraderMacroFlashPool(pool, { now: NOW });
    expect(out.map((i) => i.id).sort()).toEqual(["cpi", "fed"]);
    // limit
    expect(selectTraderMacroFlashPool(pool, { now: NOW, limit: 1 })).toHaveLength(1);
  });

  it("중복 키 — 링크 정규화 우선, 없으면 제목", () => {
    expect(
      traderFlashDedupeKey({ link: "https://www.Reuters.com/business/foo/?utm=x#top", title: "A" }),
    ).toBe(traderFlashDedupeKey({ link: "http://reuters.com/business/foo", title: "B" }));
    expect(traderFlashDedupeKey({ title: "  Fed  cuts rates " })).toBe("t:fed cuts rates");
  });

  it("1·2키 문턱은 그대로 — 경제 피드·«Fed cuts rates»는 여전히 shouldOpenBreakingFlash가 막고, CPI는 배너 등급 밖이다", () => {
    const now = new Date(NOW).toISOString();
    const base = {
      id: "x",
      link: "https://example.com/x",
      source: "Reuters",
      pubDate: now,
      theater: "global" as const,
      trustTier: 1 as const,
      heroStatus: "breaking" as const,
      urgencyScore: 90,
      breakingGrade: 9,
      breakingRank: "S" as const,
      ageMinutes: 10,
    };
    const economyHero: HeroBreakingItem = {
      ...base,
      title: "Fed cuts interest rates by 50 basis points",
      feedTopic: "economy",
    };
    const noTopicHero: HeroBreakingItem = {
      ...base,
      id: "y",
      title: "Fed cuts interest rates by 50 basis points",
    };
    const strikeHero: HeroBreakingItem = {
      ...base,
      id: "z",
      title: "Russian missile strike on Kyiv kills 5",
    };
    // 1·2키 문턱: 경제 피드는 SHOW_INVESTMENT_UI OFF라 막힘 (변경 없음)
    expect(shouldOpenBreakingFlash(economyHero, false)).toBe(false);
    expect(shouldOpenBreakingFlash(economyHero, true)).toBe(false);
    // feedTopic 없는 순수 거시 속보도 지정학 분류 unknown이라 막힘 (변경 없음)
    expect(shouldOpenBreakingFlash(noTopicHero, false)).toBe(false);
    // 지정학 속보는 그대로 통과
    expect(shouldOpenBreakingFlash(strikeHero, false)).toBe(true);
    // bannerSeverity(1·2키 경보)는 CPI 서프라이즈를 경보로 올리지 않는다 (변경 없음)
    expect(isMajorBreakingFlashHero({ title: "US CPI comes in hotter than expected" })).toBe(false);
    expect(isMajorBreakingFlashHero({ title: "Fed cuts interest rates by 50 basis points" })).toBe(true);
  });
});
