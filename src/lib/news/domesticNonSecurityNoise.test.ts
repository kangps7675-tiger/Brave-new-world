import { describe, expect, it } from "vitest";
import {
  classifyDomesticNonSecurityNoise,
  dropDomesticNoiseFromPayload,
  isDomesticNonSecurityNoise,
} from "@/lib/news/domesticNonSecurityNoise";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

/**
 * 2026-12-15 실서버 `?lang=en`·`?lang=ko`의 `verified`·`stateMedia`에서 그대로 가져온 제목들.
 * 전부 이스라엘·인도 매체 피드의 정치면·지역면 기사로, 「확인된 속보」 자리에 앉아 있었다.
 */
const LIVE_NOISE: Array<[string, string]> = [
  ["The wintry weather continues: local rain and thunderstorms on the way the forecast", "weather"],
  ["[North Korea Weather] Rain or snow in Pyongan, Yellow Sea, and Hamnam", "weather"],
  ["[북한날씨] 평안·황해·함남에 비 또는 눈", "weather"],
  ["Taichung mayor-elect unveils some of her new staff", "municipal"],
  [
    "The Knesset finally approved the repeal of the Ombudsman Law: 59 supported, 40 opposed",
    "domestic-politics",
  ],
  ["SNU State of Affairs Declaration Led by Alumni and Outsiders", "domestic-politics"],
  [
    "Seoul Middle School Joins Student Declarations Against Chief Justice Impeachment",
    "domestic-politics",
  ],
  ["Just Two Drinks Raise Gout Flare Risk 40%, Doctors Warn", "health"],
  [
    "53 people were rescued from the fire in the tower in Jerusalem, 23 were evacuated for medical treatment",
    "fire",
  ],
  ["Fire in a building in the center of Jerusalem, fear of being trapped", "fire"],
  [
    "At least 23 taken to hospital after major blaze in 20-story central Jerusalem building",
    "fire",
  ],
  [
    "The fire in Jerusalem: a 70-year-old woman is in serious condition, about 40 are still trapped",
    "fire",
  ],
  [
    "Jerusalem man extradited from US over suspected sexual offenses after four-year legal battle",
    "court",
  ],
  ["A 28-year-old cyclist was killed in a self-inflicted accident in Haifa", "accident"],
  ["Football fans clash at Teddy Stadium", "sports-crowd"],
  [
    "Hundreds of fans burst onto the lawn in Teddy, clashes between Beitar and Hapoel Tel Aviv fans",
    "sports-crowd",
  ],
  ["Yuchai Unveils Mengqing 2 & 3 at bauma China", "product"],
  ["New Balance Unveils $800 Made in Japan 991v1 ‘Lost Proto’ for 25th Anniversary", "product"],
  ["서울 시국선언에 중학생들 참여…\"헌법재판소장 탄핵 반대\"", "domestic-politics"],
  ["국회, 탄핵소추안 표결…여야 충돌", "domestic-politics"],
  ["제주 아파트 화재로 2명 부상", "fire"],
  ["이스라엘 예루살렘 빌딩 화재…53명 구조", "fire"],
  ["서울 도심 승용차 추돌…1명 사망", "accident"],
  ["이스라엘 남성, 미국서 성범죄 혐의로 송환", "court"],
  ["제주시 구청장 선거 공식 개막", "municipal"],
];

/**
 * 안보 소식 — 이 목록은 하나도 걸러지면 안 된다. 제목에 `fire`·`court`·`forecast`·`mayor`처럼
 * 국내 소음과 겹치는 낱말을 일부러 섞었다.
 */
const SECURITY = [
  "At least seven people, including child, injured in latest attack on Zaporizhzhia",
  "Iran says 2 more oil tankers struck mines east of Hormuz, bringing total to 8",
  "Iran claims four tankers ablaze in Strait of Hormuz after hitting mines",
  "North Korea to revise nuclear buildup plans, names Japan as target",
  "North Korea Threatens to Target Japan's New Missile Sites",
  "China successfully tests nuclear-capable missile",
  "Chinese navy conducts test launch of strategic missile by submarine",
  "South Korea Considers New Military Command Amid Wartime Control Talks With US",
  "Conditions for OPCON transfer 'sufficiently matured': JCS chief nominee",
  "Taiwan Is Nearly Quadrupling Funding For US Military Advisers",
  "EXCLUSIVE: Japan to delay replacing Aegis destroyers as budget pressures bite",
  "US asks secretive terrorism court to deport Iraqi man accused of al Qaeda ties",
  "Britain sanctions FSB cyber unit over attacks on energy sector",
  "UK ‘almost certain’ Russia responsible for cyberattack, Burnham says",
  "Australia, Japan, Philippines Expanding Defense Cooperation",
  "US, India sign trade deal on G20 summit sidelines",
  "US, China Split Over Tariffs Ahead of Trump-Xi Trade Talks at G20",
  "Israel strikes Lebanon in first attack under new Eisenkot government",
  "IAF strikes underground Hezbollah weapons storage sites in Lebanon's Bekaa",
  "IRGC Navy strike damages US aircraft carrier Abraham Lincoln",
  "Fire at Russian military base after drone strike, 12 killed",
  "Hospitals overwhelmed as strikes hit power grid across Ukraine",
  "Blaze at Iran's Bushehr nuclear plant contained, no radiation leak",
  "Fire breaks out at Tehran oil refinery, officials blame sabotage",
  "Protesters clash with police in Tehran over water shortages",
  "Iran sentences activist to ten years over social media posts",
  "Knesset approves defense budget increase amid war",
  "Parliament votes 62-55 to approve troop deployment to the border",
  "Seoul court orders compensation to victims of forced labor",
  "North Korea cites South Korea-U.S. nuclear deterrence talks as 'impetus' for nuclear buildup",
  "Sri Lanka sends out an early warning to India",
  "Oil Price Forecast: Oversupply Fears Outweigh Saudi Output Cuts",
  "Gold Price Forecast: XAU/USD buyers gain support from lower bond yields",
  "Oracle jumps 1.5% as cloud revenue surges 80%, positive cash flow forecast",
  "Korean midfielder Lee scores twice as Son Heung-min sets record in Premier League win",
  "지난주 미사일 발사에 한미일 공동 대응…북한 규탄 성명",
  "北, 한미NCG회의 거론…\"핵활동에 가속력 부가·필요성 부각\"",
  // 한반도·인권·결의안이 걸린 국회 소식은 국내 정치가 아니다
  "국회, 북한 인권 결의안 통과",
  "대북 제재 이행 점검 회의",
  "시위대와 경찰 충돌, 테헤란에서 수십 명 부상",
  "국회, 대북정책 예산안 통과",
];

function newsItem(over: Partial<NewsStreamItem> & { id: string }): NewsStreamItem {
  return {
    title: "placeholder",
    link: `https://example.com/${over.id}`,
    source: "Reuters",
    pubDate: new Date(Date.now() - 10 * 60_000).toISOString(),
    theater: "global",
    trustTier: 1,
    feedTopic: "defense",
    ...over,
  };
}

function payload(over: Partial<NewsStreamPayload> = {}): NewsStreamPayload {
  return {
    fetchedAt: new Date().toISOString(),
    hero: null,
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: { total: 0, tier1: 0, tier2: 0, tier3: 0, theaters: {} as NewsStreamPayload["stats"]["theaters"] },
    ...over,
  };
}

describe("국내 정치·지역 소음 판정", () => {
  it("실서버에서 「확인된 속보」로 올라왔던 국내 소식을 갈래까지 붙여 잡는다", () => {
    for (const [title, kind] of LIVE_NOISE) {
      expect({ title, kind: classifyDomesticNonSecurityNoise(title) }).toEqual({ title, kind });
    }
  });

  it("군사·외교·제재·해협·사이버 소식은 하나도 건드리지 않는다", () => {
    const wrong = SECURITY.filter((title) => isDomesticNonSecurityNoise(title));
    expect(wrong).toEqual([]);
  });

  it("작전·전략 표지가 먼저다 — 불·재판·시장 낱말이 있어도 표지가 이긴다", () => {
    expect(
      classifyDomesticNonSecurityNoise("Fire in a building in the center of Jerusalem"),
    ).toBe("fire");
    expect(
      classifyDomesticNonSecurityNoise("Fire in a building in Jerusalem after missile attack"),
    ).toBeNull();
    expect(
      classifyDomesticNonSecurityNoise("Knesset approves 59-40 vote on defense budget"),
    ).toBeNull();
    expect(
      classifyDomesticNonSecurityNoise("Mayor says city is ready for a Russian offensive"),
    ).toBeNull();
  });

  it("RSS 카테고리가 스스로 말하는 값도 표지로 본다", () => {
    expect(classifyDomesticNonSecurityNoise("Morning briefing", "weather")).toBe("weather");
    expect(classifyDomesticNonSecurityNoise("Morning briefing", "Health")).toBe("health");
    expect(classifyDomesticNonSecurityNoise("Morning briefing", "Analysis")).toBeNull();
  });

  it("[북한날씨]는 소음, [북한 인권 결의안]은 안보다", () => {
    expect(classifyDomesticNonSecurityNoise("[북한날씨] 평안·황해·함남에 비 또는 눈")).toBe("weather");
    expect(classifyDomesticNonSecurityNoise("국회, 북한 인권 결의안 통과")).toBeNull();
  });

  it("카테고리 표지도 작전·전략 표지를 이기지 못한다", () => {
    expect(
      classifyDomesticNonSecurityNoise("Missile strike on Kharkiv kills three", "weather"),
    ).toBeNull();
  });

  it("빈 제목은 판정하지 않는다", () => {
    expect(classifyDomesticNonSecurityNoise("")).toBeNull();
    expect(classifyDomesticNonSecurityNoise(null)).toBeNull();
    expect(classifyDomesticNonSecurityNoise("   ")).toBeNull();
  });
});

describe("페이로드에서 국내 소음 덜어 내기", () => {
  const noise = newsItem({
    id: "noise-1",
    title: "Jerusalem man extradited from US over suspected sexual offenses",
    trustTier: 2,
    theater: "middle-east",
  });
  const fire = newsItem({
    id: "noise-2",
    title: "53 people were rescued from the fire in the tower in Jerusalem",
    trustTier: 2,
    theater: "middle-east",
  });
  const strike = newsItem({
    id: "keep-1",
    title: "Iran claims four tankers ablaze in Strait of Hormuz after hitting mines",
    trustTier: 1,
    theater: "middle-east",
  });

  it("머리기사·목록·통계에서 함께 뺀다", () => {
    const before = payload({
      hero: { ...noise, heroStatus: "confirmed", urgencyScore: 9, breakingGrade: 9, breakingRank: "S", ageMinutes: 5 } as NewsStreamPayload["hero"],
      flashHeroes: [],
      verified: [noise, strike],
      stateMedia: [fire],
      stats: {
        total: 3,
        tier1: 1,
        tier2: 2,
        tier3: 0,
        theaters: { "middle-east": 3 } as NewsStreamPayload["stats"]["theaters"],
      },
    });
    const after = dropDomesticNoiseFromPayload(before);
    expect(after.verified.map((i) => i.id)).toEqual(["keep-1"]);
    expect(after.stateMedia).toEqual([]);
    expect(after.hero).toBeNull();
    expect(after.stats.total).toBe(1);
    expect(after.stats.tier1).toBe(1);
    expect(after.stats.tier2).toBe(0);
    expect(after.stats.theaters["middle-east"]).toBe(1);
  });

  it("뺄 것이 없으면 받은 객체를 그대로 돌려준다 — 캐시 사본을 새 것으로 오인하지 않게", () => {
    const clean = payload({ verified: [strike], stats: { total: 1, tier1: 1, tier2: 0, tier3: 0, theaters: {} as NewsStreamPayload["stats"]["theaters"] } });
    expect(dropDomesticNoiseFromPayload(clean)).toBe(clean);
  });

  it("번역 제목(titleKo)이 소음이어도 잡는다 — 히브리어 원문이 한국어로 옮겨진 경우", () => {
    const items = [
      newsItem({
        id: "noise-ko-weather",
        title: "מזג האוויר החורפי נמשך",
        titleKo: "겨울 날씨가 계속됩니다: 국지적으로 비와 천둥번개가 칠 것으로 예상됩니다",
      }),
      newsItem({
        id: "noise-ko-fire",
        title: "השריפה בירושלים",
        titleKo: "예루살렘 화재: 70세 여성 위독, 40여명 여전히 갇혀",
      }),
      newsItem({
        id: "noise-ko-knesset",
        title: "הכנסת אישרה סופית",
        titleKo: "크네세트는 마침내 옴부즈만법 폐지를 승인했습니다. 59명이 찬성하고 40명이 반대했습니다.",
      }),
      newsItem({
        id: "keep-ko",
        title: "IDF תקף בלבנון",
        titleKo: "IDF는 레바논의 헤즈볼라 무기 저장고를 공격했습니다.",
      }),
    ];
    const out = dropDomesticNoiseFromPayload(payload({ verified: items }));
    expect(out.verified.map((i) => i.id)).toEqual(["keep-ko"]);
  });
});

describe("6차 점검 — 시세·식품 단속·절도 재판·서울 밖 이전", () => {
  const offTopic: Array<[string, string]> = [
    ["Gold holds ground ahead of US inflation data", "market"],
    ["Over 1 lakh analysed food samples found non-compliant with safety standards: Govt in RS", "consumer"],
    ["Two men jailed in UK over £2.6m car theft network linked to UAE", "court"],
    ["Korea to Unveil Financial Institutions for Relocation From Seoul", "relocation"],
  ];
  it.each(offTopic)("「%s」 → %s", (title, kind) => {
    expect(classifyDomesticNonSecurityNoise(title)).toBe(kind);
    expect(isDomesticNonSecurityNoise(title, null, "defense")).toBe(true);
  });

  it("시세 글은 경제 피드에서 빼지 않는다", () => {
    expect(isDomesticNonSecurityNoise("Gold holds ground ahead of US inflation data", null, "economy")).toBe(false);
  });

  it("안보 낱말이 붙은 시세·재판 글은 남긴다", () => {
    expect(classifyDomesticNonSecurityNoise("Oil prices jump after Houthi missile attack on tanker")).toBeNull();
    expect(classifyDomesticNonSecurityNoise("Russian spy jailed for stealing missile secrets")).toBeNull();
    expect(classifyDomesticNonSecurityNoise("Troops move out of the capital as ceasefire holds")).toBeNull();
  });
});

it("한국은행 이전 기사는 경제 피드에서는 남긴다", () => {
  const t = "Bank of Korea staff vow ‘all-out war’ as government confirms relocation plan";
  expect(isDomesticNonSecurityNoise(t, null, "economy")).toBe(false);
  expect(isDomesticNonSecurityNoise(t, null, "defense")).toBe(true);
});

describe("17차 점검 — 다시 들어온 잡기사", () => {
  it("동예루살렘 총격 용의자 체포(사상자·테러 낱말 없음)는 지역 사건이다", () => {
    const text =
      "חמישה נעצרו בחשד למעורבות בירי במזרח ירושלים; נשק נתפס שוטרי מחוז ירושלים ולוחמי מג\"ב עצרו חמישה חשודים בעקבות דיווח על ירי בשכונת צור באהר שבמזרח העיר.";
    expect(classifyDomesticNonSecurityNoise(text)).toBe("court");
  });

  it("테러 공격 뒤 체포는 남긴다", () => {
    expect(classifyDomesticNonSecurityNoise("חמישה נעצרו בחשד למעורבות בירי במזרח ירושלים; פיגוע ירי, שני פצועים")).toBeNull();
  });

  it("출판사의 책 판매 중단은 안보 기사가 아니다", () => {
    expect(
      classifyDomesticNonSecurityNoise(
        "Издательство АСТ сняло с продажи биографию Петра Чайковского писательницы Нины Берберовой; там обсуждалась ориентация композитора",
      ),
    ).toBe("lifestyle");
  });

  it("18차 점검: 히브리어 아동 추행 체포·낱말 풀이·수십 년 전 사건 사과는 안보 기사가 아니다", () => {
    expect(
      classifyDomesticNonSecurityNoise(
        "איש חינוך מביתר עילית נעצר בחשד למעשים מגונים בבת 10 베이타르 일리트의 한 교육자가 음란행위 혐의로 체포됐다.",
      ),
    ).toBe("court");
    expect(
      classifyDomesticNonSecurityNoise(
        "Meaning of 'aazm', the Arabic word behind UAE's Year of Resilience President Sheikh Mohamed has declared 2027 the Year of Resilience, marking the date on which the US-Iran war began this year.",
      ),
    ).toBe("lifestyle");
    expect(classifyDomesticNonSecurityNoise("Brazil finally says sorry to 9 Chinese citizens jailed and tortured in 1964 coup")).toBe("history");
    expect(classifyDomesticNonSecurityNoise("Israel apologises for strike that killed UN peacekeepers in Syria")).toBeNull();
  });

  it("19차 점검: 동물 구조·화석·히브리어 교통사고·기업 수상·회사 실적은 안보 판 기사가 아니다", () => {
    expect(classifyDomesticNonSecurityNoise("Tiny owl rescued from cold rain after New York car strike is nearly ready to fly free")).toBe("lifestyle");
    expect(
      classifyDomesticNonSecurityNoise(
        "Straight from the Ice Age: Fossil found on UK beach believed to belong to largest mammoth species — like a mad scientist from Jurassic Park",
      ),
    ).toBe("lifestyle");
    expect(classifyDomesticNonSecurityNoise("פעוט נפגע מרכב בנגב, מצבו קשה")).toBe("accident");
    expect(classifyDomesticNonSecurityNoise("רכב חשוד נעצר בכביש 1, התנועה נחסמה")).toBe("accident");
    expect(classifyDomesticNonSecurityNoise("רכב חשוד עם מטען חבלה נעצר בכביש 1")).toBeNull();
    expect(classifyDomesticNonSecurityNoise("ICICI Life Insurance wins ESG Company of the Year award at India ESG Summit 2026")).toBe("lifestyle");
    expect(classifyDomesticNonSecurityNoise("다산전선, 3분기 영업이익 120억원으로 사상 최대 실적")).toBe("market");
    expect(classifyDomesticNonSecurityNoise("Russian strike kills three in Kharkiv; rescuers pull dog from rubble")).toBeNull();
  });

  it("20차 점검: 히브리어 교통사고(부상 낱말 포함)·새해 불꽃놀이 안내·감염병 해설은 안보 판 기사가 아니다", () => {
    expect(classifyDomesticNonSecurityNoise("תינוק בן שנה נפצע קשה בתאונה בנגב")).toBe("accident");
    expect(classifyDomesticNonSecurityNoise("פעוט נפצע בפיגוע דריסה בנגב")).toBeNull();
    expect(classifyDomesticNonSecurityNoise("UAE New Year's Eve fireworks: where to watch the 2027 displays")).toBe("lifestyle");
    expect(classifyDomesticNonSecurityNoise("What is MERS? Symptoms, causes and how it spreads")).toBe("health");
  });
});
