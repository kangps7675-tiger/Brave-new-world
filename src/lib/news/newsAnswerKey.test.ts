import { describe, expect, it } from "vitest";
import { economyGenreContentMatches, isEconomySoftNoise, type EconomyNewsGenre } from "@/lib/news/economyGenres";
import { ALL_ECON_FEEDS, isNonEconomicHardNews } from "@/lib/news/feedCatalog";
import { runNewsDesk } from "@/lib/news/newsDesk";
import { isStrategicConstruction } from "@/lib/news/strategicConstruction";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

/**
 * 넣음/뺌 정답지 — 2026-12-23 실서버 피드(9~11차 점검)에 실제로 나온 제목과, 필성 님 기준
 * 「국가가 주도한 건설 중 지정학과 맞닿은 것은 남기고 연관 없는 잡기사는 뺀다」로 고른 답이다.
 * 맞힌 비율을 재서 100%가 아니면 깨진다. 새 오분류를 찾으면 여기 한 줄 더한다.
 */

const KEEP_DEFENSE = [
  "China's bridge to Kinmen nears completion as remaining 4.5km section prepares to open",
  "대만 금문도 코앞까지 다리 놓은 중국. 나머지 4.5km 개통채비",
  "India achieves full connectivity on 55 of 62 roads along China border",
  "Parliament panel questions delays in China border roads, seeks ‘world-class’ upkeep",
  "China reclaims land at Scarborough Shoal and builds new outpost",
  "Russia loses 1,538 troops in war against Ukraine over 24 hours",
  "Ukraine probes alleged misuse of military aid funds",
  "Lights amid the rubble: Displaced Christians prepare for Christmas in Gaza",
  "Germany arrests 2 Latvians over alleged arson plot against drone parts firm",
  "Taiwan tracks 17 Chinese military aircraft, 6 naval ships",
  "Iran says 3rd oil tanker caught fire after striking naval mine east of Strait of Hormuz",
  "Report: Japan's defense budget to hit record high for 15th straight year",
  "Ukraine: Russia strikes Kyiv ahead of Christmas ceasefire",
  "Hezbollah supporters block many roads in Lebanon’s Beirut",
  "US deploys new radar to the Philippines amid South China Sea tensions",
  "Saudi PIF invests $5 billion in Indian semiconductor fab",
  "Anduril raises $2.5 billion to expand drone production",
  "שלושה שוהים בלתי חוקיים הוסתרו בדופן כפולה ברכב ונעצרו במעבר עופר",
  "גופות ארבעת החיילים הנפאלים שנהרגו בסוריה הוחזרו לארצם",
];

const DROP_DEFENSE: Array<string | { title: string; link: string }> = [
  "Cold Moon to light up UAE's skies in celestial Christmas treat",
  "CN NEA Deploys New-Type Power Grid Construction, Calls on Grid Firms to Step Up Planning, Construction and Investment",
  "China unveils plan to boost private participation in major national projects",
  "Japan unveils record 151.7 trillion yen budget for fiscal 2027",
  "China unveils its largest hard-rock tunnel boring machine",
  "Ukraine News Today: Breaking Updates & Live Coverage - December 23, 2026 from Kyiv Post",
  "Unions Threaten Strike Over Public Agency Relocation Plan",
  "Gold holds ground ahead of US inflation data",
  "President Sheikh Mohamed declares 2027 the Year of Resilience",
  "India to Sri Lanka by road? Inside the 30-km sea bridge plan and a route lost 62 years ago",
  "Решения Банка России в отношении участников финансового рынка",
  "Обеспечение по операциям РЕПО c Банком России в валюте Российской Федерации",
  "HOCCO raises Rs 460 crore from Sofina to expand manufacturing, distribution network",
  "After Nearly a Century in Seoul, Two Stone Lions Return to China",
  "שניים נעצרו בחשד לתקיפת נהגים בשני אירועים בחיפה",
  "גננת נעצרה בחשד להתעללות בפעוטות בגן ילדים בבית שמש",
  "חשד להונאת ארנונה בכ-5 מיליון שקל בירושלים: 18 נעצרו, בהם עובדי עירייה",
  "הממשלה אישרה הקמת מבנה חדש לאשפוז פסיכיאטרי בבית החולים האנגלי בנצרת",
  "Wil Castro named in CNMI case over alleged misuse of US funds",
  "백낙청 교수 등 49명·5개 단체 '민간통일운동 유공' 정부포상",
  "Инсайдерская информация Банка России",
  "Potato Prices Steady in Pakistan Trade, 23 Dec 2026",
  "Citi receives approval to open full-service banking branch in Saudi Arabia",
  "Egged halts busses in Haifa's Bat Galim after teens assault driver as wave of violence continues",
  "India look to seal series, but bowling concerns linger as Sri Lanka face must-win challenge",
  "Japan-China Joint EV Maker to Release 1st Model Next Spring",
  {
    title: "Macron urges Israeli withdrawal from Lebanon, oil prices climb and UAE amends early prisoner release law",
    link: "https://www.thenationalnews.com/podcasts/trending-middle-east/2026/12/23/macron-urges-israeli-withdrawal-from-lebanon/",
  },
];

/** 경제(트레이더) 판 — [제목, 장르, 남기나] */
const ECONOMY_CASES: Array<[string, EconomyNewsGenre, boolean]> = [
  ["PT Malacca Trust Wuwungan Insurance Announces Extraordinary GMS for 2 February 2027", "shipping", false],
  ["A Baltic Christmas is deep and crisp and even", "shipping", false],
  ["Baltic Dry Index climbs as capesize rates rise", "shipping", true],
  ["Malacca Strait insurance premiums rise after tanker attack", "shipping", true],
  ["Oil Holds Surge as Pick-Up in Vessel Attacks Endangers Supplies", "energy", true],
  ["Andreessen Horowitz has invested in ‘nudify’ apps and sex chatbots", "shipping", false],
  ["Cost of living squeeze hitting foodbank donations", "shipping", false],
  ["FedEx Freight becomes its own landlord with $33M Chesterfield warehouse deal", "shipping", true],
  ["Kuwait University Modernizes Academic and Research Infrastructure with Google Cloud and Gemini Enterprise", "tech", false],
  ["Italian Embassy and Ooredoo Kuwait forge strategic partnership to advance business cooperation in the oil and gas sector", "energy", false],
  ["AIM Intelligence Presents Enterprise AI Agent Control with NVIDIA at AI Day Seoul", "chips", false],
  ["CIT Breaks Through the Copper Wall in AI Chip Packaging With ASE Dep, Growing Alongside FLY ASIA", "chips", false],
  ["Bathla Founders Mount Bid to Regain Control of Failed Developer", "markets", false],
  ["Up 10% in a month! Why small-cap energy stock is rising 13% today despite Sensex, Nifty fall? Do you own? Check returns", "energy", false],
  ["Petrobras — Energy company", "energy", false],
  ["Данные о среднерыночных значениях максимальной доходности вкладов физических лиц", "markets", true],
  ["ORCL: Oracle Cuts Staff as AI Data Center Bet Grows", "tech", true],
  ["POSCO completes $765 mn investment in Australian lithium mines", "infra", true],
  ["Samsung targets HBM lead, foundry profit in 2027", "chips", true],
  ["Evergrande property developer enters liquidation as China debt crisis deepens", "markets", true],
  ["Samsung Electronics to hold extraordinary shareholders meeting on chip unit spin-off", "chips", true],
  ["Zijin Mining signs lithium offtake with Glencore", "infra", true],
  ["Regional Logistics Co announces warehouse deal in Ohio", "shipping", false],
  ["Singapore: Meetings of creditors, contributories scheduled for Victory Shipping Pte Ltd", "shipping", false],
  ["Обеспечение по операциям РЕПО c Банком России в валюте Российской Федерации", "markets", false],
  ["Инсайдерская информация Банка России", "markets", false],
  ["Potato Prices Steady in Pakistan Trade, 23 Dec 2026", "markets", false],
  ["Kenya Declares Itself Ebola-Free After 42 Days of No Infections", "markets", false],
  ["Netflix Stock Has Lost About a Third of Its Value in 2026. Here's Where I Think It Finishes 2027.", "tech", false],
  ["TSMC: A Strong Buy As The 2nm Ramp Defies Margin Pressure (TSM)", "chips", false],
  ["Citi receives approval to open full-service banking branch in Saudi Arabia", "markets", true],
  ["Wheat futures climb as Black Sea supply worries grow", "markets", true],
  ["Taiwan chipmakers to comply with tighter US export controls on advanced AI chips: Ministry", "chips", true],
];

function item(i: number, entry: string | { title: string; link: string }): NewsStreamItem {
  const { title, link } = typeof entry === "string" ? { title: entry, link: `https://example.com/${i}` } : entry;
  return {
    id: `n${i}`,
    title,
    link,
    source: "Reuters",
    pubDate: new Date(Date.now() - (i + 1) * 60_000).toUTCString(),
    theater: "global",
    trustTier: 2,
    outletVetted: true,
    feedTopic: "defense",
  };
}

function keptByDesk(entries: Array<string | { title: string; link: string }>): boolean[] {
  return entries.map((entry, i) => {
    const payload: NewsStreamPayload = {
      fetchedAt: new Date().toISOString(),
      hero: null,
      flashHeroes: [],
      verified: [item(i, entry)],
      stateMedia: [],
      stats: { total: 1, tier1: 0, tier2: 1, tier3: 0, theaters: {} as NewsStreamPayload["stats"]["theaters"] },
    };
    return runNewsDesk(payload).verified.length === 1;
  });
}

describe("넣음/뺌 정답지 (2026-12-23 실서버 제목)", () => {
  it("안보 판: 맞힌 비율 100%", () => {
    const keep = keptByDesk(KEEP_DEFENSE);
    const drop = keptByDesk(DROP_DEFENSE);
    const wrong = [
      ...KEEP_DEFENSE.filter((_, i) => !keep[i]).map((t) => `남겨야 함: ${t}`),
      ...DROP_DEFENSE.filter((_, i) => drop[i]).map((t) => `빼야 함: ${typeof t === "string" ? t : t.title}`),
    ];
    expect(wrong).toEqual([]);
  });

  it("경제 판: 맞힌 비율 100%", () => {
    const wrong = ECONOMY_CASES.filter(
      ([title, genre, keep]) => (!isEconomySoftNoise(title) && (genre === "markets" || economyGenreContentMatches(title, genre))) !== keep,
    ).map(([title]) => title);
    expect(wrong).toEqual([]);
  });

  it("트레이더 판: 시장 와이어의 수사·사법 기사는 돈 낱말이 없으면 뺀다", () => {
    expect(isNonEconomicHardNews("U.S. court finds FBI violated domestic surveillance rules")).toBe(true);
    expect(isNonEconomicHardNews("Tesla facing wrongful death lawsuit after Illinois doctor decapitated in Autopilot crash")).toBe(false);
    expect(isNonEconomicHardNews("Court ruling sends shares of chipmaker lower")).toBe(false);
  });

  it("러시아 중앙은행 피드는 트레이더 판이다", () => {
    expect(ALL_ECON_FEEDS.find((f) => f.name === "Bank of Russia · CBR")?.topic).toBe("economy");
  });

  it("국가 주도 건설은 분쟁 지점이나 상대국 국경에 걸릴 때만 신호다", () => {
    expect(isStrategicConstruction("China's bridge to Kinmen nears completion")).toBe(true);
    expect(isStrategicConstruction("China unveils its largest hard-rock tunnel boring machine")).toBe(false);
    expect(isStrategicConstruction("Developer completes 40-storey apartment tower in Shanghai")).toBe(false);
  });
});

describe("17차 점검 — 트레이더판 홍보 글", () => {
  it("「전략가가 이렇게 굴린다」 식 종목 홍보는 뺀다(모더나 주가 글이 전기차 칸에 들어왔다)", () => {
    expect(
      isEconomySoftNoise("Moderna Stock’s 745% Surge Beats Tesla’s Historic 2020 Rally — Here’s How One Strategist Is Playing MRNA Into 2027"),
    ).toBe(true);
    expect(isEconomySoftNoise("Here's how the US chip bill could hit ASML's China sales")).toBe(false);
  });
});
