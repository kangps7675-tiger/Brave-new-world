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
  type NavalActivityItem,
  type NavalReportInput,
  type NavalWarningInput,
} from "@/lib/maritime/navalActivity";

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
    expect(result.warningScan.attributed).toBe(0);
  });

  it("labels unattributed warnings with the jurisdiction, not a made-up country", () => {
    const gunnery = result.items.find((item) => item.id === "nga-PAC-26-3612");
    expect(gunnery?.country).toBe("UNKNOWN");
    expect(gunnery?.jurisdictionKo).toContain("NAVAREA PAC");
    expect(gunnery?.jurisdictionKo).toContain("SOUTH PACIFIC");
    expect(gunnery?.ocean).toBe("pacific");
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
    expect(result.counts.byCountry.UNKNOWN).toBe(2);
    expect(result.counts.byCountry.US).toBe(1);
    expect(result.counts.byCountry.CN).toBe(1);
    expect(result.counts.byOcean.pacific).toBeGreaterThanOrEqual(3);
    expect(result.dataAsOf).toBe("2026-12-09T08:00:00Z");
  });

  it("keeps source availability separate from emptiness", () => {
    const empty = buildNavalActivity({ warnings: [], carriers: [], reports: [] });
    expect(empty.items).toHaveLength(0);
    expect(empty.sources).toEqual({ warnings: false, carriers: false, reports: false });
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

describe("navalActivityNote", () => {
  it("says plainly that live AIS is not public", () => {
    expect(navalActivityNote("ko")).toContain("AIS");
    expect(navalActivityNote("en")).toContain("AIS");
  });
});
