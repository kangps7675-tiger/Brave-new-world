import { describe, expect, it } from "vitest";
import { economyGenreFor, mergeEconomyHandoff, pickEconomyHandoff, splitDefenseHandoff } from "@/lib/news/boardHandoff";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

/**
 * 판 넘기기 정답지 — 필성 님 규칙(2026-12-23): 「잡기사는 트레이더랑 안보 카테고리에 맞게 조율하고 아예 안맞는건 버린다」.
 * 안보 판에서 빠진 실서버 제목 가운데 트레이더 판 섹터에 맞는 것은 넘기고, 어디에도 안 맞는 것은 버린다.
 */
const TO_ECONOMY: Array<[string, string]> = [
  ["Japan unveils record 151.7 trillion yen budget for fiscal 2027", "macro"],
  ["Gold holds ground ahead of US inflation data", "macro"],
  ["CN NEA Deploys New-Type Power Grid Construction, Calls on Grid Firms to Step Up Planning, Construction and Investment", "infra"],
  ["Japan-China Joint EV Maker to Release 1st Model Next Spring", "auto"],
];
const DISCARD = [
  "After Nearly a Century in Seoul, Two Stone Lions Return to China",
  "שניים נעצרו בחשד לתקיפת נהגים בשני אירועים בחיפה",
  "President Sheikh Mohamed declares 2027 the Year of Resilience",
  "Cold Moon to light up UAE's skies in celestial Christmas treat",
];
const STAYS_IN_DEFENSE = ["Taiwan tracks 17 Chinese military aircraft, 6 naval ships"];

function item(i: number, title: string, minutesAgo = 10): NewsStreamItem {
  return {
    id: `h${i}`,
    title,
    link: `https://example.com/h${i}`,
    source: "Reuters",
    pubDate: new Date(Date.now() - minutesAgo * 60_000).toUTCString(),
    theater: "global",
    trustTier: 2,
    outletVetted: true,
    feedTopic: "defense",
  };
}

describe("판 넘기기 — 트레이더 → 안보 (14차 점검)", () => {
  const econ = (title: string): NewsStreamItem => ({ ...item(90, title), feedTopic: "economy", econGenre: "markets" });
  it("시장 와이어의 국제 정치 글은 안보 판으로, 시장·섹터 글은 남긴다", () => {
    const [keep, out] = splitDefenseHandoff([
      econ("America's relationships and global order will be tested in 2027's electoral supercycle"),
      econ("Stock futures fall as release of Fed’s preferred inflation gauge looms: Live updates"),
      econ("European Gas Fluctuates as US Rules Out Immediate Strike on Iran"),
    ]);
    expect(out.map((i) => i.title)).toEqual(["America's relationships and global order will be tested in 2027's electoral supercycle"]);
    expect(out[0]?.feedTopic).toBe("defense");
    expect(keep).toHaveLength(2);
  });
});

describe("판 넘기기 (2026-12-23)", () => {
  it("안보 판에서 빠진 경제 기사는 맞는 섹터로 넘기고, 어디에도 안 맞으면 버린다", () => {
    const all = [...TO_ECONOMY.map(([t]) => t), ...DISCARD, ...STAYS_IN_DEFENSE];
    const picked = pickEconomyHandoff(all.map((t, i) => item(i, t)));
    const got = picked.map((p) => [p.title, p.econGenre]);
    expect(got).toEqual(TO_ECONOMY);
    expect(picked.every((p) => p.feedTopic === "economy")).toBe(true);
  });

  it("섹터에 맞는 글만 섹터를 받는다", () => {
    expect(economyGenreFor("Tesla to release cheaper Model Y in China")).toBe("auto");
    expect(economyGenreFor("Two Stone Lions Return to China")).toBeNull();
  });

  it("트레이더 판에 섞을 때 같은 글·하루 넘은 글은 넣지 않는다", () => {
    const economy: NewsStreamPayload = {
      fetchedAt: new Date().toISOString(),
      hero: null,
      flashHeroes: [],
      verified: [{ ...item(0, "Gold holds ground ahead of US inflation data"), feedTopic: "economy" }],
      stateMedia: [],
      stats: { total: 1, tier1: 0, tier2: 1, tier3: 0, economy: 1, theaters: {} as NewsStreamPayload["stats"]["theaters"] },
    };
    const handoff = [
      { ...item(1, "Gold holds ground ahead of US inflation data"), feedTopic: "economy" as const, econGenre: "macro" as const },
      { ...item(2, "Japan unveils record budget for fiscal 2027"), feedTopic: "economy" as const, econGenre: "macro" as const },
      { ...item(3, "Old budget story for fiscal 2027", 60 * 30), feedTopic: "economy" as const, econGenre: "macro" as const },
    ];
    const merged = mergeEconomyHandoff(economy, handoff);
    expect(merged.verified.map((i) => i.title)).toEqual([
      "Gold holds ground ahead of US inflation data",
      "Japan unveils record budget for fiscal 2027",
    ]);
    expect(merged.stats.total).toBe(2);
    expect(merged.stats.genres?.macro).toBe(1);
  });
});

describe("15차 점검: 씨티 사우디 지점은 트레이더 판 아래쪽", () => {
  it("안보 판에서 빠진 은행 지점 기사를 트레이더 판으로 넘긴다", async () => {
    const { pickEconomyHandoff } = await import("@/lib/news/boardHandoff");
    const picked = pickEconomyHandoff([
      {
        id: "c1",
        title: "Citi receives approval to open full-service banking branch in Saudi Arabia",
        link: "https://example.com/citi",
        source: "The National",
        pubDate: new Date().toUTCString(),
        theater: "middle-east",
        trustTier: 2,
        outletVetted: true,
        feedTopic: "defense",
      },
    ]);
    expect(picked.map((i) => i.econGenre)).toEqual(["markets"]);
  });

  it("지수에 영향 없는 대형사 소식만 목록 아래로 내린다", async () => {
    const { sinkLowImpactCorporate } = await import("@/lib/news/boardHandoff");
    const mk = (id: string, title: string) => ({
      id,
      title,
      link: `https://example.com/${id}`,
      source: "Reuters",
      pubDate: new Date().toUTCString(),
      theater: "global" as const,
      trustTier: 2 as const,
      outletVetted: true,
      feedTopic: "economy" as const,
    });
    const out = sinkLowImpactCorporate({
      fetchedAt: new Date().toISOString(),
      hero: null,
      flashHeroes: [],
      verified: [
        mk("a", "Citi receives approval to open full-service banking branch in Saudi Arabia"),
        mk("b", "Oil prices fall as Trump downplays strike"),
        mk("c", "Oracle Cuts Staff as AI Data Center Bet Grows"),
      ],
      stateMedia: [],
      stats: { total: 3, tier1: 0, tier2: 3, tier3: 0, theaters: {} as never },
    });
    expect(out.verified.map((i) => i.id)).toEqual(["b", "c", "a"]);
  });

  it("20차 점검: 대형 기업이 아닌 회사의 실적은 트레이더 판으로 넘기지 않는다", () => {
    expect(economyGenreFor("Ta Ya Electric posts record net profit in first three quarters on cable demand")).toBeNull();
    expect(economyGenreFor("TSMC quarterly profit jumps 40% on AI chip demand")).not.toBeNull();
  });
});
