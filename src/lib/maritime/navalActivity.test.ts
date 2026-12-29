import { describe, expect, it } from "vitest";
import {
  buildNavalActivity,
  classifyNavalWarning,
  classifyOcean,
  countNavalItems,
  countryFromNavyCode,
  detectActorCountry,
  filterNavalItems,
  groupNavalItemsByCountry,
  navalActivityNote,
  NAVAL_COUNTRY_ORDER,
  rankNavalCountries,
  type NavalActivityItem,
  type NavalDigestInput,
  type NavalReportInput,
  type NavalWarningInput,
} from "@/lib/maritime/navalActivity";
import { detectStatedCountry } from "@/lib/maritime/navalReports";

/** 실제 NGA Daily Memo(2026-12-09) 문구를 줄인 것 — 지어낸 예시가 아니다 */
const W = {
  gunnery:
    "SOUTH PACIFIC. PERU. 1. GUNNERY EXERCISES IN PROGRESS UNTIL 120001Z DEC IN AREA BOUND BY 11-00.00S 078-08.00W.",
  militaryExercise:
    "EASTERN INDIAN OCEAN. REUNION. 1. MILITARY EXERCISE 090001Z TO 092359Z DEC IN AREA BOUND BY 21-00.00S 055-00.00E.",
  rocketHawaii:
    "NORTH PACIFIC. HAWAII. 1. INTERMITTENT MISSILE FIRING OPERATIONS CONDUCTED BY THE PACIFIC MISSILE RANGE FACILITY (PMRF), BARKING SANDS, KAUAI, HAWAII.",
  hazardous:
    "BARENTS SEA. RUSSIA. 1. HAZARDOUS OPERATIONS 120500Z TO 121900Z DEC IN AREA BOUND BY 69-58.00N 033-38.00E.",
  spaceDebris:
    "SOUTH PACIFIC. 1. HAZARDOUS OPERATIONS, SPACE DEBRIS 110600Z TO 241430Z DEC IN AREA BOUND BY 40-48.00S 163-00.00W.",
  iceberg: "LAPTEV SEA. 1. ICEBERG REPORTED IN 76-54.10N 124-59.50E AT 071300Z DEC.",
  navtexOff:
    "WESTERN NORTH ATLANTIC. FLORIDA. USCG REMOTE COMMUNICATION FACILITY MIAMI (A) 25-30.00N 080-23.00W NAVTEX SERVICES OFF AIR.",
  volcanic:
    "NORTH PACIFIC. NORTHERN MARIANA ISLANDS. 1. DISCOLORED WATER WITH INCREASED LIKELIHOOD OF SUBMARINE VOLCANIC ACTIVITY REPORTED IN VICINITY 20-26.00N 145-01.00E.",
  piracy:
    "ARABIAN SEA. YEMEN. 1. PIRACY ACTIVITY: A. M/V ATTACKED IN 14-47.00N 053-37.00E AT 080540Z DEC.",
  caution: "STRAIT OF HORMUZ. OMAN. M/V LIPSI SUFFERED A SECURITY INCIDENT, DISABLED AND ADRIFT. VESSELS ARE ADVISED TO EXERCISE EXTREME CAUTION.",
  pipeline:
    "ARABIAN SEA. GULF OF KHAMBHAT. INDIA. 1. PIPELINE OPERATIONS IN PROGRESS UNTIL 07 JAN 27 BY M/V CREATIVE 1.",
  submarineOp:
    "NORWEGIAN SEA. 1. SUBMARINE OPERATIONS 0600Z TO 1800Z DAILY 10 THRU 12 DEC IN AREA BOUND BY 65-00.00N 005-00.00E.",
  mines: "BLACK SEA. 1. DRIFITNG MINES AND ATTACKS FROM UNMANNED VEHICLES REPORTED IN THE NORTHWESTERN BLACK SEA.",
  ussFiring:
    "GULF OF ADEN. 1. FIRING EXERCISES BY USS MASON (DDG 87) 0600Z TO 1200Z DAILY 10 AND 11 DEC IN AREA BOUND BY 12-00.00N 045-00.00E.",
  planExercise:
    "SOUTH CHINA SEA. 1. NAVAL EXERCISE BY PLA NAVY 090001Z TO 092359Z DEC IN AREA BOUND BY 15-00.00N 114-00.00E.",
};

describe("classifyOcean", () => {
  it("places known waters in the right ocean", () => {
    expect(classifyOcean(25.5, 56.4)).toBe("indian"); // 호르무즈
    expect(classifyOcean(14.5, 115.0)).toBe("pacific"); // 남중국해
    expect(classifyOcean(24.0, 119.5)).toBe("pacific"); // 대만해협
    expect(classifyOcean(33.0, 130.0)).toBe("pacific"); // 동중국해
    expect(classifyOcean(56.0, 3.0)).toBe("atlantic"); // 북해
    expect(classifyOcean(59.0, 25.0)).toBe("atlantic"); // 발트해
    expect(classifyOcean(43.0, 34.0)).toBe("atlantic"); // 흑해
    expect(classifyOcean(20.0, -40.0)).toBe("atlantic"); // 중대서양
    expect(classifyOcean(75.0, 150.0)).toBe("arctic"); // 동시베리아해
    expect(classifyOcean(-65.0, 60.0)).toBe("southern"); // 남극 연안
    expect(classifyOcean(10.0, -120.0)).toBe("pacific"); // 동태평양
  });

  it("returns unknown when there are no coordinates", () => {
    expect(classifyOcean(null, 10)).toBe("unknown");
    expect(classifyOcean(10, null)).toBe("unknown");
    expect(classifyOcean(Number.NaN, 10)).toBe("unknown");
    expect(classifyOcean(120, 10)).toBe("unknown"); // 위도 범위 밖
  });
});

describe("classifyNavalWarning", () => {
  it("keeps live firing, missile and exercise warnings", () => {
    expect(classifyNavalWarning(W.gunnery)).toMatchObject({ military: true, kind: "live-firing" });
    expect(classifyNavalWarning(W.ussFiring)).toMatchObject({ military: true, kind: "live-firing" });
    expect(classifyNavalWarning(W.rocketHawaii)).toMatchObject({
      military: true,
      kind: "missile-test",
    });
    expect(classifyNavalWarning(W.militaryExercise)).toMatchObject({
      military: true,
      kind: "military-exercise",
    });
    expect(classifyNavalWarning(W.planExercise)).toMatchObject({
      military: true,
      kind: "naval-exercise",
    });
    expect(classifyNavalWarning(W.submarineOp)).toMatchObject({
      military: true,
      kind: "submarine-ops",
    });
    expect(classifyNavalWarning(W.mines)).toMatchObject({
      military: true,
      kind: "hazardous-operations",
    });
  });

  it("keeps plain HAZARDOUS OPERATIONS as an unnamed range warning", () => {
    const verdict = classifyNavalWarning(W.hazardous);
    expect(verdict.military).toBe(true);
    if (verdict.military) expect(verdict.kind).toBe("hazardous-operations");
  });

  it("drops ordinary navigation warnings", () => {
    expect(classifyNavalWarning(W.iceberg)).toEqual({
      military: false,
      reason: "ice-or-navigation-aid",
    });
    expect(classifyNavalWarning(W.navtexOff)).toEqual({
      military: false,
      reason: "ice-or-navigation-aid",
    });
    expect(classifyNavalWarning(W.piracy)).toEqual({ military: false, reason: "not-military" });
    expect(classifyNavalWarning(W.pipeline)).toEqual({ military: false, reason: "not-military" });
  });

  it("does not read the boilerplate 'EXERCISE EXTREME CAUTION' as an exercise", () => {
    expect(classifyNavalWarning(W.caution)).toEqual({ military: false, reason: "not-military" });
  });

  it("drops space debris and submarine volcanic activity", () => {
    expect(classifyNavalWarning(W.spaceDebris)).toEqual({
      military: false,
      reason: "space-launch",
    });
    expect(classifyNavalWarning(W.volcanic)).toEqual({
      military: false,
      reason: "not-military",
    });
  });

  it("keeps a missile warning even when space words appear", () => {
    const text =
      "NORTH PACIFIC. 1. BALLISTIC MISSILE TEST, SPACE DEBRIS TRACKING IN AREA BOUND BY 30-00.00N 150-00.00E.";
    expect(classifyNavalWarning(text)).toMatchObject({ military: true, kind: "missile-test" });
  });
});

describe("detectActorCountry", () => {
  it("attributes only when the navy is named", () => {
    expect(detectActorCountry(W.ussFiring).country).toBe("US");
    expect(detectActorCountry(W.planExercise).country).toBe("CN");
    expect(detectActorCountry(W.rocketHawaii).country).toBe("US");
    expect(
      detectActorCountry("BARENTS SEA. 1. ROCKET LAUNCHING BY RUSSIAN NORTHERN FLEET 0930Z TO 1100Z.")
        .country,
    ).toBe("RU");
    expect(
      detectActorCountry("EAST CHINA SEA. 1. GUNNERY EXERCISES BY JMSDF 0900Z TO 1700Z.").country,
    ).toBe("JP");
  });

  it("does not turn the coastal state line into the actor", () => {
    const verdict = detectActorCountry(W.gunnery); // "SOUTH PACIFIC. PERU."
    expect(verdict.country).toBe("UNKNOWN");
    expect(verdict.evidenceQuote).toBeNull();
  });

  it("keeps the sentence that named the navy as evidence", () => {
    const verdict = detectActorCountry(W.ussFiring);
    expect(verdict.evidenceQuote).toContain("USS MASON");
  });
});

describe("countryFromNavyCode", () => {
  it("maps existing navy codes and sends unknown labels to OTHER", () => {
    expect(countryFromNavyCode("USN")).toBe("US");
    expect(countryFromNavyCode("PLAN")).toBe("CN");
    expect(countryFromNavyCode("CN-CG")).toBe("CN");
    expect(countryFromNavyCode("RU")).toBe("RU");
    expect(countryFromNavyCode("ROKN")).toBe("KR");
    expect(countryFromNavyCode("JMSDF")).toBe("JP");
    expect(countryFromNavyCode("XYZ")).toBe("OTHER");
    expect(countryFromNavyCode(null)).toBe("UNKNOWN");
  });
});

const warnings: NavalWarningInput[] = [
  {
    id: "PAC-26-3612",
    region: "PAC",
    source: "nga",
    date: "2026-12-05T02:48:00Z",
    areaHint: "SOUTH PACIFIC",
    description: W.gunnery,
    lat: -11.0,
    lng: -78.0,
  },
  {
    id: "ARC-26-373",
    region: "ARC",
    source: "nga",
    date: "2026-12-09T07:40:00Z",
    areaHint: "LAPTEV SEA",
    description: W.iceberg,
    lat: 76.9,
    lng: 125.0,
  },
  {
    id: "LAN-26-2455",
    region: "LAN",
    source: "nga",
    date: "2026-12-09T08:00:00Z",
    areaHint: "AEGEAN SEA",
    description: W.hazardous,
    lat: 39.5,
    lng: 25.0,
  },
];

const reports: NavalReportInput[] = [
  {
    id: "rep-1",
    navyCode: "PLAN",
    navyLabel: "중국 해군",
    vesselName: "Shandong",
    hullNumber: "17",
    title: "Shandong carrier group operating in South China Sea",
    summary: "USNI Fleet Tracker reports the Shandong group underway in the South China Sea.",
    lat: 15.5,
    lng: 114.0,
    observedAt: "2026-12-08T00:00:00Z",
    source: "usni-fleet-tracker",
    sourceUrl: "https://news.usni.org/2026/12/08/fleet-tracker",
  },
];

describe("buildNavalActivity", () => {
  const result = buildNavalActivity({
    warnings,
    carriers: [
      {
        id: "cvn-68",
        name: "USS Nimitz",
        hull: "CVN 68",
        lat: 47.6,
        lng: -122.6,
        status: "maintenance",
        location: "Kitsap-Bremerton, WA (Home Port)",
        evidenceUrl: "https://news.usni.org/category/fleet-tracker",
      },
    ],
    reports,
  });

  it("keeps only military warnings and records why the rest were dropped", () => {
    expect(result.warningScan.scanned).toBe(3);
    expect(result.warningScan.military).toBe(2);
    expect(result.warningScan.excluded["ice-or-navigation-aid"]).toBe(1);
    expect(result.warningScan.attributed).toBe(2); // BARENTS SEA. RUSSIA. / SOUTH PACIFIC. PERU.
    expect(result.warningScan.namedActor).toBe(0);
    expect(result.warningScan.statedCountry).toBe(2);
  });

  it("attributes a warning to the stated country even when no navy is named", () => {
    const gunnery = result.items.find((item) => item.id === "nga-PAC-26-3612");
    expect(gunnery?.country).toBe("PE"); // "SOUTH PACIFIC. PERU."
    expect(gunnery?.attribution).toBe("stated-country");
    expect(gunnery?.jurisdictionKo).toBeNull();
    expect(gunnery?.ocean).toBe("pacific");
  });

  it("attributes a warning to the country its text names, marked as stated-country", () => {
    const hazardous = result.items.find((item) => item.id === "nga-LAN-26-2455");
    expect(hazardous?.country).toBe("RU"); // "BARENTS SEA. RUSSIA."
    expect(hazardous?.attribution).toBe("stated-country");
    expect(hazardous?.jurisdictionKo).toBeNull();
  });

  it("merges carrier and report sources with their countries", () => {
    expect(result.items.some((item) => item.sourceType === "usni-carrier" && item.country === "US")).toBe(
      true,
    );
    const report = result.items.find((item) => item.sourceType === "navy-report");
    expect(report?.country).toBe("CN");
    expect(report?.ocean).toBe("pacific");
    expect(report?.sourceUrl).toContain("usni.org");
  });

  it("counts by ocean and country and reports the newest data time", () => {
    expect(result.counts.total).toBe(result.items.length);
    expect(result.counts.byCountry.UNKNOWN).toBe(0);
    expect(result.counts.byCountry.RU).toBe(1);
    expect(result.counts.byCountry.PE).toBe(1);
    expect(result.counts.byCountry.US).toBe(1);
    expect(result.counts.byCountry.CN).toBe(1);
    expect(result.counts.byOcean.pacific).toBeGreaterThanOrEqual(3);
    expect(result.dataAsOf).toBe("2026-12-09T08:00:00Z");
  });

  it("keeps source availability separate from emptiness", () => {
    const empty = buildNavalActivity({ warnings: [], carriers: [], reports: [] });
    expect(empty.items).toHaveLength(0);
    expect(empty.sources).toEqual({
      warnings: false,
      carriers: false,
      reports: false,
      news: false,
      exercises: false,
      officialDocs: false,
      gdelt: false,
    });
  });
});

describe("detectStatedCountry — 경보 원문이 적은 국가", () => {
  it("reads the country line in a NAVAREA header", () => {
    expect(detectStatedCountry(W.hazardous)).toEqual({ country: "RU", name: "RUSSIA" });
    expect(detectStatedCountry("ARABIAN SEA. GULF OF KHAMBHAT. INDIA. 1. PIPELINE OPERATIONS.")).toEqual({
      country: "IN",
      name: "INDIA",
    });
  });

  it("reads US state and territory names as the United States", () => {
    expect(detectStatedCountry("NORTH PACIFIC. CALIFORNIA. 1. HAZARDOUS OPERATIONS.").country).toBe(
      "US",
    );
    expect(
      detectStatedCountry("NORTH PACIFIC. PHILIPPINE SEA. GUAM. 1. HAZARDOUS OPERATIONS.").country,
    ).toBe("US");
  });

  it("does not mistake a sea area for a country", () => {
    expect(detectStatedCountry("NORTH PACIFIC. 1. HAZARDOUS OPERATIONS.")).toEqual({
      country: null,
      name: null,
    });
    expect(detectStatedCountry(W.gunnery)).toEqual({ country: "PE", name: "PERU" });
  });
});

describe("buildNavalActivity with news, exercises and official releases", () => {
  const digests: NavalDigestInput[] = [
    {
      id: "ru-livefire",
      sourceType: "naval-news",
      title: "Russian navy holds live-fire drill in the Barents Sea",
      publisher: "Naval News",
      url: "https://example.com/ru-drill",
      publishedAt: "2026-12-11T08:00:00Z",
    },
    {
      id: "cn-coastguard",
      sourceType: "naval-news",
      title: "중국·필리핀, 남중국해서 또 해상 충돌…中해경 물대포 발사",
      publisher: "연합뉴스",
      url: "https://example.com/cn-clash",
      publishedAt: "2026-12-10T22:00:00Z",
    },
    {
      id: "jp-missile",
      sourceType: "naval-news",
      title: "JMSDF Tests Type 25 SSM Cruise Missile From JS Asuka",
      publisher: "TURDEF",
      url: "https://example.com/jp-test",
      publishedAt: "2026-12-11T20:00:00Z",
    },
    {
      id: "nato-deploy",
      sourceType: "naval-news",
      title:
        "The frigate Blas de Lezo returns to Ferrol after two and a half months deployed with NATO",
      publisher: "Demócrata",
      url: "https://example.com/nato",
      publishedAt: "2026-12-11T12:00:00Z",
    },
    {
      id: "in-asw",
      sourceType: "naval-news",
      title: "Indian Navy conducts anti-submarine exercise in the Arabian Sea",
      publisher: "The Hindu",
      url: "https://example.com/in-asw",
      publishedAt: "2026-12-09T06:00:00Z",
    },
    {
      id: "kr-exercise",
      sourceType: "military-exercise",
      title: "한미일 다영역훈련 '프리덤 에지'",
      summary: "한국·미국·일본이 제주 동·남방 공해상에서 해상미사일방어·대잠전 훈련을 실시했다.",
      publisher: "합동참모본부 발표 인용",
      url: "https://example.com/kr-ex",
      publishedAt: "2026-12-08",
      lat: 32.6,
      lng: 128.3,
      countryHint: "KR",
      allowSeaOnly: true,
    },
    {
      id: "cn-daily",
      sourceType: "official-doc",
      title: "PLA activities in the waters and airspace around Taiwan (2026-12-12)",
      publisher: "대만 국방부 · 중국 군 활동 일일 발표",
      url: "https://example.com/pla",
      publishedAt: "2026-12-12T00:00:00Z",
      countryHint: "OTHER",
      allowSeaOnly: true,
    },
    {
      id: "cl-export",
      sourceType: "naval-news",
      title: "한화오션, 칠레 해군 현대화 정조준…호위함·잠수함 수출 승부수",
      publisher: "재외동포신문",
      publishedAt: "2026-12-07T07:51:00Z",
    },
    {
      id: "no-country",
      sourceType: "naval-news",
      title: "Naval exercise held in the Baltic Sea this week",
      publisher: "Some Wire",
      publishedAt: "2026-12-07T07:51:00Z",
    },
  ];

  const built = buildNavalActivity({ warnings: [], carriers: [], reports: [], digests });
  const byId = (id: string) => built.items.find((item) => item.id.endsWith(id));

  it("captures China, Russia, NATO, India, Korea and Japan from reports", () => {
    for (const code of ["CN", "RU", "NATO", "IN", "KR", "JP"] as const) {
      expect(built.counts.byCountry[code], code).toBeGreaterThan(0);
    }
  });

  it("keeps the kind and the source type of each report", () => {
    expect(byId("ru-livefire")).toMatchObject({ kind: "live-firing", sourceType: "naval-news" });
    expect(byId("cn-coastguard")).toMatchObject({ kind: "maritime-standoff", country: "CN" });
    expect(byId("jp-missile")).toMatchObject({ kind: "missile-test", country: "JP" });
    expect(byId("in-asw")).toMatchObject({ kind: "naval-exercise", country: "IN" });
    expect(byId("kr-exercise")).toMatchObject({ kind: "naval-exercise", country: "KR" });
    expect(byId("cn-daily")).toMatchObject({ sourceType: "official-doc", country: "CN" });
  });

  it("places a named sea area at its approximate centre, marked as reported-area", () => {
    const ru = byId("ru-livefire");
    expect(ru?.lat).toBeCloseTo(73, 0);
    expect(ru?.precision).toBe("reported-area");
    expect(ru?.ocean).toBe("arctic");
    const cn = byId("cn-coastguard");
    expect(cn?.ocean).toBe("pacific");
  });

  it("keeps exercise coordinates as approximate and does not invent others", () => {
    expect(byId("kr-exercise")?.precision).toBe("approx");
    expect(byId("jp-missile")?.precision).toBe("unlocated");
    expect(byId("jp-missile")?.lat).toBeNull();
  });

  it("drops procurement stories and reports that name no navy", () => {
    expect(byId("cl-export")).toBeUndefined();
    expect(byId("no-country")).toBeUndefined();
    expect(built.items.some((item) => item.country === "UNKNOWN")).toBe(false);
  });

  it("reports source availability for the new feeds", () => {
    const withSources = buildNavalActivity({
      warnings: [],
      carriers: [],
      reports: [],
      digests: [],
      sources: { news: true, exercises: true, officialDocs: false },
    });
    expect(withSources.sources.news).toBe(true);
    expect(withSources.sources.exercises).toBe(true);
    expect(withSources.sources.officialDocs).toBe(false);
  });
});

describe("buildNavalActivity — 공식 문서도 제목 우선 판정 (2026-12-29)", () => {
  it("제목이 해군 활동을 말하지 않으면 요약에 함정 낱말이 있어도 공식 문서를 싣지 않는다", () => {
    const built = buildNavalActivity({
      warnings: [],
      carriers: [],
      reports: [],
      digests: [
        {
          id: "doc-summary-only",
          sourceType: "official-doc",
          title: "Readout of the Secretary's meeting with the ambassador",
          summary: "They discussed Chinese naval exercises and a destroyer transit in the Taiwan Strait.",
          publisher: "U.S. Department of Defense",
          publishedAt: "2026-12-12T00:00:00Z",
          countryHint: "US",
          allowSeaOnly: true,
        },
        {
          id: "doc-title-naval",
          sourceType: "official-doc",
          title: "PLA activities in the waters and airspace around Taiwan (2026-12-12)",
          publisher: "대만 국방부",
          publishedAt: "2026-12-12T00:00:00Z",
          countryHint: "CN",
          allowSeaOnly: true,
        },
      ],
    });
    expect(built.items.some((item) => item.id.endsWith("doc-summary-only"))).toBe(false);
    expect(built.items.some((item) => item.id.endsWith("doc-title-naval"))).toBe(true);
  });
});

describe("rankNavalCountries — 활동량 상위 20개국", () => {
  it("sorts by count and leaves UNKNOWN out of the country ranking", () => {
    const counts = {
      byOcean: { pacific: 0, atlantic: 0, indian: 0, arctic: 0, southern: 0, unknown: 0 },
      byCountry: Object.fromEntries(
        NAVAL_COUNTRY_ORDER.map((code) => [code, 0]),
      ) as Record<string, number>,
      total: 0,
    };
    const giving = ["US", "CN", "RU", "GB", "FR", "IR", "TW", "PH", "AU", "NO", "BR", "IN", "JP", "KR", "TR", "IL", "SA", "ID", "VN", "PL", "MX"] as const;
    giving.forEach((code, index) => {
      counts.byCountry[code] = giving.length - index;
    });
    counts.byCountry.UNKNOWN = 999;

    const ranked = rankNavalCountries(counts, 20);
    expect(ranked).toHaveLength(20);
    expect(ranked[0]).toBe("US");
    expect(ranked).not.toContain("UNKNOWN");
    expect(ranked).toContain("PL");
    expect(ranked).not.toContain("MX"); // 21번째
  });
});

describe("filters and grouping", () => {
  const items: NavalActivityItem[] = [
    {
      id: "a",
      sourceType: "nga-warning",
      country: "UNKNOWN",
      ocean: "pacific",
      kind: "live-firing",
      lat: 1,
      lng: 1,
      precision: "warning-area",
      titleKo: "실사격",
      titleEn: "Live firing",
      evidenceQuote: null,
      originalText: null,
      jurisdictionKo: "NAVAREA PAC",
      jurisdictionEn: "NAVAREA PAC",
      observedAt: "2026-12-05T00:00:00Z",
      sourceNameKo: "NGA",
      sourceNameEn: "NGA",
      sourceUrl: null,
    },
    {
      id: "b",
      sourceType: "usni-carrier",
      country: "US",
      ocean: "atlantic",
      kind: "carrier-deployment",
      lat: 36.9,
      lng: -76.3,
      precision: "approx",
      titleKo: "USS Nimitz",
      titleEn: "USS Nimitz",
      evidenceQuote: null,
      originalText: null,
      jurisdictionKo: null,
      jurisdictionEn: null,
      observedAt: "2026-12-01T00:00:00Z",
      sourceNameKo: "USNI",
      sourceNameEn: "USNI",
      sourceUrl: null,
    },
  ];

  it("filters by ocean and country", () => {
    expect(filterNavalItems(items, { ocean: "pacific" })).toHaveLength(1);
    expect(filterNavalItems(items, { country: "US" })[0]?.id).toBe("b");
    expect(filterNavalItems(items, { ocean: "all", country: "all" })).toHaveLength(2);
  });

  it("puts unknown country last and counts totals", () => {
    const groups = groupNavalItemsByCountry(items);
    expect(groups.at(-1)?.country).toBe("UNKNOWN");
    expect(countNavalItems(items).byOcean.atlantic).toBe(1);
  });
});

describe("buildNavalActivity with Chinese, Russian and NATO reports", () => {
  /** 실제 2026-12-12 RSS·공식 발표에서 나온 제목 */
  const digests: NavalDigestInput[] = [
    {
      id: "cn-south-sea-drill",
      sourceType: "naval-news",
      title: "中国海军在南海举行实弹演习",
      publisher: "新华网",
      url: "https://example.com/cn-south-sea",
      publishedAt: "2026-12-11T03:00:00Z",
    },
    {
      id: "cn-coastguard-patrol",
      sourceType: "naval-news",
      title: "中国海警船在黄岩岛海域巡航",
      publisher: "中国海警局",
      url: "https://example.com/cn-patrol",
      publishedAt: "2026-12-11T01:00:00Z",
    },
    {
      id: "cn-theater-drill",
      sourceType: "naval-news",
      title: "解放军东部战区在台海周边开展联合演习",
      publisher: "国防部",
      url: "https://example.com/cn-taiwan",
      publishedAt: "2026-12-10T09:00:00Z",
    },
    {
      id: "ru-baltic-drill",
      sourceType: "naval-news",
      title: "На Балтийском флоте прошло плановое учение по противоподводно-диверсионной обороне",
      publisher: "Минобороны России",
      url: "https://example.com/ru-baltic",
      publishedAt: "2026-12-10T07:00:00Z",
    },
    {
      id: "ru-black-sea",
      sourceType: "naval-news",
      title: "Фрегат Черноморского флота вышел в море на учения",
      publisher: "РИА",
      url: "https://example.com/ru-black-sea",
      publishedAt: "2026-12-09T07:00:00Z",
    },
    {
      id: "nato-snmg",
      sourceType: "naval-news",
      title: "NATO SNMG1 conducts exercise in the Baltic Sea",
      publisher: "NATO MARCOM",
      url: "https://example.com/nato-snmg",
      publishedAt: "2026-12-09T05:00:00Z",
    },
    {
      id: "gb-under-nato",
      sourceType: "naval-news",
      title: "Royal Navy frigate joins NATO Baltic Sentry patrol in the Baltic Sea",
      publisher: "Royal Navy",
      url: "https://example.com/gb-sentry",
      publishedAt: "2026-12-08T05:00:00Z",
    },
    {
      id: "cn-launch-ceremony",
      sourceType: "naval-news",
      title: "中国海军新型驱逐舰下水",
      publisher: "中国新闻网",
      publishedAt: "2026-12-08T02:00:00Z",
    },
  ];

  const built = buildNavalActivity({ warnings: [], carriers: [], reports: [], digests });
  const byId = (id: string) => built.items.find((item) => item.id.endsWith(id));

  it("keeps Chinese drills and patrols under China, in the right sea", () => {
    expect(byId("cn-south-sea-drill")).toMatchObject({
      country: "CN",
      kind: "live-firing",
      ocean: "pacific",
      precision: "reported-area",
    });
    expect(byId("cn-coastguard-patrol")).toMatchObject({ country: "CN", ocean: "pacific" });
    expect(byId("cn-theater-drill")).toMatchObject({
      country: "CN",
      kind: "naval-exercise",
      ocean: "pacific",
    });
  });

  it("keeps Russian fleet drills under Russia, in the Baltic and Black Sea", () => {
    expect(byId("ru-baltic-drill")).toMatchObject({
      country: "RU",
      kind: "naval-exercise",
      ocean: "atlantic",
    });
    expect(byId("ru-black-sea")).toMatchObject({
      country: "RU",
      kind: "naval-exercise",
      ocean: "atlantic",
    });
  });

  it("keeps NATO command activity under NATO and a member navy under itself", () => {
    expect(byId("nato-snmg")).toMatchObject({ country: "NATO", kind: "naval-exercise" });
    expect(byId("gb-under-nato")).toMatchObject({ country: "GB" });
  });

  it("drops a launch ceremony", () => {
    expect(byId("cn-launch-ceremony")).toBeUndefined();
    expect(built.counts.byCountry.CN).toBe(3);
  });
});

describe("navalActivityNote", () => {
  it("says plainly that live AIS is not public", () => {
    expect(navalActivityNote("ko")).toContain("AIS");
    expect(navalActivityNote("en")).toContain("AIS");
  });
});

describe("대만 해군 코드", () => {
  it("maps Taiwan navy codes and warning text to TW", () => {
    expect(countryFromNavyCode("ROCN")).toBe("TW");
    expect(countryFromNavyCode("cga")).toBe("TW");
    expect(detectActorCountry("ROC NAVY LIVE FIRING OFF PENGHU").country).toBe("TW");
    expect(detectActorCountry("TAIWAN COAST GUARD EXERCISE").country).toBe("TW");
  });
});
