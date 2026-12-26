import { describe, expect, it } from "vitest";
import { foldSameEvent, runNewsDesk } from "@/lib/news/newsDesk";
import type { HeroBreakingItem, NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

/**
 * 편집 데스크 회귀 사례 — 2026-12-23 1~7차 점검에서 실서버 `/api/news-stream`에 실제로 나간 제목 그대로다.
 * 데스크는 캐시 사본에도 돈다. 여기 있는 글이 다시 화면에 나가면 이 검사가 깨진다.
 */

const NOW = Date.now();
const minutesAgo = (m: number) => new Date(NOW - m * 60_000).toUTCString();

function news(over: Partial<NewsStreamItem> & { id: string; title: string }): NewsStreamItem {
  return {
    link: `https://example.com/${over.id}`,
    source: "Reuters",
    pubDate: minutesAgo(20),
    theater: "global",
    trustTier: 2,
    outletVetted: true,
    feedTopic: "defense",
    ...over,
  };
}

function hero(over: Partial<HeroBreakingItem> & { id: string; title: string }): HeroBreakingItem {
  return { ...news(over), heroStatus: "breaking", ...over } as HeroBreakingItem;
}

function payload(over: Partial<NewsStreamPayload>): NewsStreamPayload {
  return {
    fetchedAt: new Date(NOW).toISOString(),
    hero: null,
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: { total: 0, tier1: 0, tier2: 0, tier3: 0, theaters: {} as NewsStreamPayload["stats"]["theaters"] },
    ...over,
  };
}

const KEEP = news({
  id: "keep",
  title: "Russian attacks kill seven in Ukraine hours before Christmas truce",
  source: "The Korea Herald",
});

describe("편집 데스크 — 주제 밖 기사", () => {
  const offTopic = [
    "Gold holds ground ahead of US inflation data",
    "Over 1 lakh analysed food samples found non-compliant with safety standards: Govt in RS",
    "Two men jailed in UK over £2.6m car theft network linked to UAE",
    "'World-class spinner': Varun Chakravarthy hails Axar Patel after India's win over Sri Lanka",
    "Korea to Unveil Financial Institutions for Relocation From Seoul",
    "Just Two Drinks Raise Gout Flare Risk 40%, Doctors Warn",
    "China unveils its largest hard-rock tunnel boring machine",
    "South Korea to move central bank out of Seoul despite protests",
    "Bank of Korea staff vow ‘all-out war’ as government confirms relocation plan",
    "South Korea’s BOK Relocation Plan Prompts Head-Shaving Protest",
    "Japan unveils record 151.7 trillion yen budget for fiscal 2027 By Investing.com",
    "Cold Moon to light up UAE's skies in celestial Christmas treat",
    "CN NEA Deploys New-Type Power Grid Construction, Calls on Grid Firms to Step Up Planning, Construction and Investment",
    "China unveils plan to boost private participation in major national projects",
    "Japan's new government debt for next fiscal year will total 39.5 trillion yen",
    "Ukraine News Today: Breaking Updates & Live Coverage - December 23, 2026 from Kyiv Post",
  ];
  it.each(offTopic)("「%s」는 목록에서 빠진다", (title) => {
    const out = runNewsDesk(payload({ verified: [news({ id: "x", title }), KEEP] }));
    expect(out.verified.map((i) => i.id)).toEqual(["keep"]);
    expect(out.desk?.["off-topic"]).toBe(1);
  });
});

it("RFA 「주간프로」 크리스마스 빌리지 글은 목록에서 빠진다", () => {
  const rfa = news({
    id: "rfa",
    title: "크리스마스 빌리지에서 생긴 일",
    category: "주간프로",
    source: "RFA 한국어 (자유아시아방송)",
    summary: "크리스마스 트리 점등식이 서울 용산공원 옛 미군 장교숙소에서 열렸다.",
  });
  expect(runNewsDesk(payload({ verified: [rfa, KEEP] })).verified.map((i) => i.id)).toEqual(["keep"]);
});

describe("편집 데스크 — 출처 칸", () => {
  it("「report」 출처는 링크 주소로 바꾸고, 판정 근거에서 빼고 매체 수를 다시 센다", () => {
    const fox = hero({
      id: "fox",
      title: "Nvidia chips found inside Iranian drones used to attack US forces in Middle East: report",
      source: "Fox News",
      verdict: {
        verdict: "likely",
        independentCount: 2,
        sources: ["Fox News", "report"],
        partyOnly: false,
        tier1Confirmed: false,
        wireMerged: 0,
        unvettedCount: 1,
      },
    });
    const jpost = news({
      id: "jp",
      title: "US agencies find Nvidia chips inside AI-guided Iranian drones used to target US forces - report",
      source: "report",
      link: "https://www.jpost.com/middle-east/iran-news/article-1",
    });
    const out = runNewsDesk(payload({ hero: fox, verified: [jpost] }));
    expect(out.hero?.verdict?.sources).toEqual(["Fox News"]);
    expect(out.hero?.verdict?.independentCount).toBe(1);
    expect(out.hero?.verdict?.verdict).toBe("solo");
    expect(out.verified[0]!.source).toBe("jpost.com");
    expect(out.desk?.["bad-source"]).toBe(2);
  });
});

describe("편집 데스크 — 번역", () => {
  it("캐시에 든 「금은 앞서 나가고 있습니다」도 나가기 전에 고친다", () => {
    const item = news({
      id: "gold-ko",
      title: "Gold holds ground as Hormuz blockade lifts oil",
      titleKo: "금은 호르무즈 봉쇄로 유가가 오르는 가운데 앞서 나가고 있습니다",
    });
    const out = runNewsDesk(payload({ verified: [item] }));
    expect(out.verified[0]!.titleKo).toContain("보합세를 지키고 있습니다");
    expect(out.desk?.["translation-fixed"]).toBe(1);
  });
});

it("「New Pak Strikes」가 「박세리의 공습」으로 옮겨진 캐시 번역을 「파키스탄 공습」으로 고친다", () => {
  const item = news({
    id: "pak",
    title: "12, Including Children, Killed In New Pak Strikes In Afghanistan: Taliban",
    titleKo: "아프가니스탄에서 박세리의 공습으로 어린이 포함 12명 사망: 탈레반",
  });
  const out = runNewsDesk(payload({ verified: [item] }));
  expect(out.verified[0]!.titleKo).toBe("아프가니스탄에서 파키스탄 공습으로 어린이 포함 12명 사망: 탈레반");
});

describe("편집 데스크 — 같은 글·같은 사건", () => {
  it("같은 id는 한 번만 싣는다(연합뉴스 북한이탈주민 고용률 기사가 두 번 실렸다)", () => {
    const a = news({ id: "news-9e5wz7", title: "North Korean defectors' wages and length of service have increased" });
    const out = runNewsDesk(payload({ verified: [a, { ...a }] }));
    expect(out.verified).toHaveLength(1);
    expect(out.desk?.duplicate).toBe(1);
  });

  it("셰이크 하시나 귀국 시도 기사 6건은 한 줄로 접히고 나머지 매체는 alsoBy에 남는다", () => {
    const titles: Array<[string, string, number]> = [
      ["‘No valid visa, no entry’: Hasina's return attempt blocked at Bangladesh border", "Firstpost", 30],
      [
        "Sheikh Hasina attempted to enter Bangladesh through Petrapole border but was turned back, claims Tarique Rahman’s aide",
        "The Statesman",
        40,
      ],
      [
        "Sheikh Hasina tried to cross Petrapole border to return to Bangladesh, claims Tarqiue Rahman's aide | World News",
        "Hindustan Times",
        57,
      ],
      [
        "Sheikh Hasina Tried To Enter Bangladesh Through Petrapole Border But Was Turned Back, Claims Tarique Rahman's Aide",
        "Swarajya",
        66,
      ],
      [
        "'Tried Crossing Border, On Her Way Back...': Sheikh Hasina's Return Attempt? Bangladesh PM's Aide Makes Big Claim",
        "Republic World",
        66,
      ],
      ["'Sheikh Hasina Tried To Cross Petrapole Border, Was Turned Back': Bangladesh PM's Aide", "News18", 100],
    ];
    const items = titles.map(([title, source, m], i) =>
      news({ id: `hasina-${i}`, title, source, publisher: source, pubDate: minutesAgo(m), theater: "south-asia" }),
    );
    // 대표 기사가 이미 있어야 빈칸 채우기(hero-refill)가 묶음 결과를 hero로 옮기지 않는다
    const lead = hero({ id: "lead", title: "Israel strikes Hezbollah chief of staff in Mount Lebanon", source: "Reuters" });
    const out = runNewsDesk(payload({ hero: lead, verified: [...items, KEEP] }));
    expect(out.verified.map((i) => i.id)).toEqual(["hasina-0", "keep"]);
    expect(out.verified[0]!.alsoBy).toEqual(["The Statesman", "Hindustan Times", "Swarajya", "Republic World", "News18"]);
    expect(out.desk?.["same-event"]).toBe(5);
    expect(out.folded?.map((i) => i.id)).toEqual(["hasina-1", "hasina-2", "hasina-3", "hasina-4", "hasina-5"]);
  });

  it("다른 사건은 접지 않는다", () => {
    const items = [
      news({ id: "a", title: "Trump says no immediate plan to strike Iran after meeting Eisenkot" }),
      news({ id: "b", title: "Yemen’s Houthis say Saudi strike kills at least 19 at civilian camp" }),
      news({ id: "c", title: "Taiwan tracks 17 Chinese military aircraft, 6 naval ships" }),
    ];
    expect(foldSameEvent(items).kept.map((i) => i.id)).toEqual(["a", "b", "c"]);
  });

  it("6시간 넘게 떨어진 같은 낱말 제목은 접지 않는다", () => {
    const items = [
      news({ id: "a", title: "Taiwan tracks Chinese military aircraft and naval ships", pubDate: minutesAgo(10) }),
      news({ id: "b", title: "Taiwan tracks Chinese military aircraft and naval ships", pubDate: minutesAgo(10 + 7 * 60) }),
    ];
    expect(foldSameEvent(items).kept).toHaveLength(2);
  });
});

describe("편집 데스크 — 속보 칸", () => {
  it("경제면 투자 소식·통계 기사는 속보 칸에서 빠지고 목록에는 남는다", () => {
    const econ = hero({
      id: "foresight",
      title: "U.S. investment fund Foresight launches $100 million initiative in Ukraine – State Property Fund",
      category: "Economy",
      source: "Ukrinform",
    });
    const stats = hero({ id: "stats", title: "\"북한이탈주민, 임금·근속기간 늘었지만 고용률은 떨어져\"", source: "연합뉴스 북한" });
    const real = hero({ id: "real", title: "Saudi Arabia intercepts Houthi missile and drone in western region" });
    const out = runNewsDesk(payload({ hero: econ, flashHeroes: [stats, real], verified: [econ] }));
    expect(out.hero?.id).toBe("real");
    expect(out.flashHeroes?.map((h) => h.id)).toEqual([]);
    expect(out.verified.map((i) => i.id)).toEqual(["foresight"]);
    expect(out.desk?.["not-breaking"]).toBe(2);
  });
});

describe("편집 데스크 — 좌표", () => {
  it("이라크 공습 속보가 테헤란에 찍히면 핀을 뗀다", () => {
    const h = hero({
      id: "iraq",
      title: "Drone strike hits Popular Mobilization Forces base in Iraq's Anbar",
      lat: 35.6892,
      lng: 51.389,
    });
    const out = runNewsDesk(payload({ hero: h }));
    expect(out.hero?.lat).toBeUndefined();
    expect(out.desk?.["bad-pin"]).toBe(1);
  });

  it("나라 상자 안의 핀은 그대로 둔다", () => {
    const h = hero({ id: "riyadh", title: "Saudi Arabia intercepts Houthi missile", lat: 24.643, lng: 46.771 });
    expect(runNewsDesk(payload({ hero: h })).hero?.lat).toBe(24.643);
  });
});

it("모으는 중 페이로드는 건드리지 않는다", () => {
  const p = payload({ pending: true });
  expect(runNewsDesk(p)).toBe(p);
});

it("두 번 돌려도 결과가 같고 수가 두 번 세지지 않는다", () => {
  const items = [
    news({ id: "g", title: "Gold holds ground ahead of US inflation data" }),
    news({ id: "a", title: "Trump says no immediate plan to strike Iran after meeting Eisenkot", source: "chinadailyhk" }),
    news({ id: "b", title: "In first meeting, Trump lauds Eisenkot, says no immediate plan to strike Iran", source: "The Times of Israel" }),
    KEEP,
  ];
  const once = runNewsDesk(payload({ verified: items }));
  const twice = runNewsDesk(once);
  expect(twice.verified).toEqual(once.verified);
  expect(twice.folded).toEqual(once.folded);
  expect(twice.desk).toEqual(once.desk);
});

it("경제 피드의 한국은행 이전 기사는 목록에는 남고 속보 칸에서는 빠진다(「all-out war」 비유)", () => {
  const bok = hero({
    id: "bok",
    title: "Bank of Korea staff vow ‘all-out war’ as government confirms relocation plan",
    feedTopic: "economy",
    source: "Financial Times",
  });
  const out = runNewsDesk(payload({ hero: bok, verified: [bok] }));
  expect(out.hero).toBeNull();
  expect(out.verified.map((i) => i.id)).toEqual(["bok"]);
});

it("국방 예산 기사는 남긴다", () => {
  const out = runNewsDesk(
    payload({ verified: [news({ id: "jdb", title: "Report: Japan's defense budget to hit record high for 15th straight year" }), KEEP] }),
  );
  expect(out.verified.map((i) => i.id)).toEqual(["jdb", "keep"]);
});

it("「BOK」·「머리를 깎는 항의」 캐시 번역을 고친다", () => {
  const item = news({
    id: "bokko",
    title: "South Korea’s BOK Relocation Plan Prompts Head-Shaving Protest",
    titleKo: "한국의 BOK 이전 계획은 머리를 깎는 항의를 촉발한다",
    feedTopic: "economy",
  });
  const out = runNewsDesk(payload({ verified: [item] }));
  expect(out.verified[0]!.titleKo).toBe("한국의 한국은행 이전 계획은 삭발 시위를 촉발한다");
});

it("같이 보도한 곳에는 제목 조각이 아니라 매체 이름이 들어간다", () => {
  const items = [
    news({ id: "a", title: "Trump rules out immediate joint Iran offensive after meeting Israeli PM Eisenkot", source: "Yahoo" }),
    news({
      id: "b",
      title: "Trump rules out immediate Iran offensive after meeting Eisenkot",
      source: "Walla",
      publisher: "כעת מתקיימת פגישת הצוותים המצומצמים",
    }),
  ];
  expect(foldSameEvent(items).kept[0]!.alsoBy).toEqual(["Walla"]);
});
