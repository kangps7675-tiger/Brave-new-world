import { describe, expect, it } from "vitest";
import {
  assessGlobalBallisticLaunch,
  buildLaunchHazardPrecursors,
  classifyLaunchHazardText,
  identifyStrategicReconAircraft,
  isBallisticLaunchText,
  NUCLEAR_SEISMIC_SIGNAL_TEXT,
  NUCLEAR_TEST_SITES,
  nuclearTestSiteSeismicSignal,
  nuclearTestSiteSeismicSignals,
  strategicReconContacts,
  tagStrategicReconAircraft,
  type BallisticLaunchEvidence,
  type NuclearSeismicQuake,
} from "@/lib/globalMissileWatch";
import { classifyNavareaSecurity } from "@/lib/navareaSecurity";
import type { MilitaryAircraft } from "@/data/geoTypes";

function aircraft(partial: Partial<MilitaryAircraft>): MilitaryAircraft {
  return {
    id: partial.id ?? partial.hex ?? "abc123",
    hex: partial.hex ?? "abc123",
    callsign: null,
    registration: null,
    lat: 0,
    lng: 0,
    altitude: null,
    altitudeGeom: null,
    groundSpeed: null,
    indicatedAirspeed: null,
    trueAirspeed: null,
    mach: null,
    track: null,
    trackRate: null,
    roll: null,
    magHeading: null,
    trueHeading: null,
    baroRate: null,
    geomRate: null,
    squawk: null,
    emergency: null,
    type: null,
    category: null,
    dbFlags: null,
    windDirection: null,
    windSpeed: null,
    navAltitudeMcp: null,
    navHeading: null,
    navModes: null,
    seen: null,
    seenPos: null,
    rssi: null,
    acasAdvisory: null,
    timestamp: null,
    ...partial,
  };
}

function quake(partial: Partial<NuclearSeismicQuake> & { lat: number; lng: number }): NuclearSeismicQuake {
  return {
    id: partial.id ?? "q1",
    mag: partial.mag ?? 4.6,
    depthKm: partial.depthKm ?? 1.2,
    timeMs: partial.timeMs ?? Date.parse("2026-12-21T02:10:00Z"),
    lat: partial.lat,
    lng: partial.lng,
    place: partial.place ?? null,
    url: partial.url ?? null,
    type: partial.type ?? "earthquake",
  };
}

describe("전략 정찰 · 핵지휘기 ADS-B 식별", () => {
  it("RC-135S 코브라볼 · WC-135R 콘스턴트 피닉스 · E-6B 머큐리를 기종 코드로 가려낸다", () => {
    expect(identifyStrategicReconAircraft(aircraft({ type: "RC135S" }))?.id).toBe("cobra-ball");
    expect(identifyStrategicReconAircraft(aircraft({ type: "RC-135S" }))?.id).toBe("cobra-ball");
    expect(identifyStrategicReconAircraft(aircraft({ type: "WC135R" }))?.id).toBe("constant-phoenix");
    expect(identifyStrategicReconAircraft(aircraft({ type: "WC-135R" }))?.id).toBe("constant-phoenix");
    expect(identifyStrategicReconAircraft(aircraft({ type: "WC135" }))?.id).toBe("constant-phoenix");
    expect(identifyStrategicReconAircraft(aircraft({ type: "E6B" }))?.id).toBe("mercury");
    expect(identifyStrategicReconAircraft(aircraft({ type: "E-6B" }))?.id).toBe("mercury");
    expect(identifyStrategicReconAircraft(aircraft({ type: "E6" }))?.id).toBe("mercury");
  });

  it("기종 코드가 비어 있으면 콜사인 · 등록번호로만 보조 판별한다", () => {
    expect(identifyStrategicReconAircraft(aircraft({ type: null, callsign: "COBRA 01" }))?.id).toBe("cobra-ball");
    expect(
      identifyStrategicReconAircraft(aircraft({ type: null, callsign: null, registration: "CONSTANT PHOENIX" }))?.id,
    ).toBe("constant-phoenix");
    // E-6B 는 콜사인만으로 특정하지 않는다
    expect(identifyStrategicReconAircraft(aircraft({ type: null, callsign: "TACAMO 01" }))).toBeNull();
    expect(identifyStrategicReconAircraft(aircraft({ type: "F-16", callsign: "VIPER 11" }))).toBeNull();
    expect(identifyStrategicReconAircraft(aircraft({ type: "KC135R", callsign: "TANKER 1" }))).toBeNull();
  });

  it("전 세계 어디든 — 한반도 밖에서도 — 잡힌 기체를 그대로 돌려준다", () => {
    const list = [
      aircraft({ hex: "ae01", type: "RC135S", callsign: "COBRA 42", lat: 64.5, lng: -150.2, altitude: 31000, groundSpeed: 420 }),
      aircraft({ hex: "ae02", type: "WC135R", callsign: "PHOENIX", lat: 74.1, lng: 56.3 }),
      aircraft({ hex: "ae03", type: "E6B", callsign: "SHADOW 5", lat: 36.2, lng: -115.9 }),
      aircraft({ hex: "ae04", type: "F16", callsign: "VIPER 1", lat: 37.1, lng: 127.0 }),
    ];
    const contacts = strategicReconContacts(list);
    expect(contacts.map((c) => c.id)).toEqual(["cobra-ball", "constant-phoenix", "mercury"]);
    expect(contacts[0].hex).toBe("ae01");
    expect(contacts[0].altitude).toBe(31000);
    expect(contacts[0].missionKo).toContain("탄도미사일");
    expect(contacts[1].lat).toBe(74.1);
  });

  it("응답 기체에 분류를 붙이고, 이미 붙은 값은 건드리지 않는다", () => {
    const tagged = tagStrategicReconAircraft([
      aircraft({ hex: "ae01", type: "RC-135S" }),
      aircraft({ hex: "ae02", type: "F16" }),
      aircraft({ hex: "ae03", type: "WC-135R", strategicRecon: "mercury" }),
    ]);
    expect(tagged[0].strategicRecon).toBe("cobra-ball");
    expect(tagged[1].strategicRecon ?? null).toBeNull();
    expect(tagged[2].strategicRecon).toBe("mercury");
  });
});

describe("핵실험장 USGS 천발 지진파", () => {
  it("풍계리 인근 깊이 0~2km · 규모 4.0+ 지진이면 단정하지 않는 관측 신호를 만든다", () => {
    const signal = nuclearTestSiteSeismicSignal(quake({ lat: 41.295, lng: 129.09, depthKm: 1.2, mag: 4.6 }));
    expect(signal).not.toBeNull();
    expect(signal!.site.id).toBe("punggye-ri");
    expect(signal!.titleKo).toBe("지진파 포착 · 핵실험 여부 공식 확인 대기");
    expect(signal!.titleKo).toBe(NUCLEAR_SEISMIC_SIGNAL_TEXT.ko);
    expect(signal!.factKo).toContain("핵실험 여부");
    expect(signal!.factKo).toContain("미확인");
    expect(signal!.factKo).not.toMatch(/핵실험이다|핵실험을 했다|핵실험이 확인/);
    expect(signal!.factEn).toContain("awaiting official confirmation");
  });

  it("깊이 2km 초과 · 규모 4.0 미만 · 폭발 유형은 제외한다", () => {
    const atSite = { lat: 41.295, lng: 129.09 };
    expect(nuclearTestSiteSeismicSignal(quake({ ...atSite, depthKm: 2.0, mag: 4.0 }))).not.toBeNull();
    expect(nuclearTestSiteSeismicSignal(quake({ ...atSite, depthKm: 2.1, mag: 4.6 }))).toBeNull();
    expect(nuclearTestSiteSeismicSignal(quake({ ...atSite, depthKm: 1.0, mag: 3.9 }))).toBeNull();
    expect(nuclearTestSiteSeismicSignal(quake({ ...atSite, depthKm: 1.0, mag: 4.6, type: "quarry blast" }))).toBeNull();
    // 시설 반경 밖
    expect(nuclearTestSiteSeismicSignal(quake({ lat: 39.0, lng: 125.0, depthKm: 1.0, mag: 5.0 }))).toBeNull();
  });

  it("세계 주요 핵실험장 · 핵시설 반경의 천발 지진을 모두 잡는다", () => {
    const ids = NUCLEAR_TEST_SITES.map((s) => s.id);
    for (const id of ["punggye-ri", "novaya-zemlya", "lop-nur", "nevada-nts", "pokhran", "chagai", "natanz", "fordow"]) {
      expect(ids).toContain(id);
    }
    const sites = NUCLEAR_TEST_SITES.map((s) => quake({ id: s.id, lat: s.lat + 0.01, lng: s.lng + 0.01, depthKm: 0.8, mag: 4.4 }));
    const hits = nuclearTestSiteSeismicSignals(sites);
    expect(hits).toHaveLength(NUCLEAR_TEST_SITES.length);
    expect(new Set(hits.map((h) => h.site.id))).toEqual(new Set(ids));
    // 같은 사건은 한 번만
    expect(nuclearTestSiteSeismicSignals([sites[0], sites[0]])).toHaveLength(1);
  });
});

describe("글로벌 탄도미사일 · ICBM 발사 교차확인", () => {
  it("공식 국방부 · 군 발표는 Flash를 허용한다 — 러시아 · 중국 · 미국 · 인도 · 북한(합참)", () => {
    const ru = assessGlobalBallisticLaunch([
      { title: "Russia test-fires Yars ICBM from Plesetsk", publisher: "Russian Ministry of Defence", trustTier: 3 },
    ]);
    expect(ru?.kind).toBe("ballistic_icbm");
    expect(ru?.allowed).toBe(true);
    expect(ru?.reason).toBe("official");
    expect(ru?.actor.id).toBe("russia");
    expect(ru?.weapons[0]?.id).toBe("rs-24-yars");
    expect(ru?.signalClass).toBe("icbm");

    const cn = assessGlobalBallisticLaunch([
      { title: "China's PLA test-launches DF-41 ICBM", publisher: "Ministry of National Defense of China" },
    ]);
    expect(cn?.allowed).toBe(true);
    expect(cn?.actor.id).toBe("china");
    expect(cn?.weapons[0]?.id).toBe("df-41");

    const us = assessGlobalBallisticLaunch([
      { title: "US test-launches unarmed Minuteman III ICBM", publisher: "U.S. Strategic Command" },
    ]);
    expect(us?.allowed).toBe(true);
    expect(us?.actor.id).toBe("united-states");
    expect(us?.weapons[0]?.id).toBe("minuteman-3");

    const in1 = assessGlobalBallisticLaunch([
      { title: "India test-fires Agni-V ballistic missile", publisher: "DRDO", official: true },
    ]);
    expect(in1?.allowed).toBe(true);
    expect(in1?.actor.id).toBe("india");

    const jcs = assessGlobalBallisticLaunch([
      { title: "북한, 동해로 탄도미사일 발사", publisher: "합동참모본부" },
    ]);
    expect(jcs?.allowed).toBe(true);
    expect(jcs?.actor.id).toBe("north-korea");
  });

  it("Tier 1 외신 교차확인(서로 다른 매체 2곳 이상)은 Flash를 허용한다", () => {
    const evidence: BallisticLaunchEvidence[] = [
      { title: "Iran test-fires Fattah hypersonic missile", publisher: "Reuters", trustTier: 1 },
      { title: "Iran fires Fattah missile in test, state media says", publisher: "Associated Press", trustTier: 1 },
    ];
    const res = assessGlobalBallisticLaunch(evidence);
    expect(res?.allowed).toBe(true);
    expect(res?.reason).toBe("cross-verified");
    expect(res?.actor.id).toBe("iran");
    expect(res?.weapons[0]?.id).toBe("fattah");
    expect(res?.tier1Count).toBe(2);
  });

  it("클러스터 판정이 확인(confirmed)이면 단독 전달이어도 교차확인으로 통과한다", () => {
    const res = assessGlobalBallisticLaunch([
      {
        title: "Pakistan test-fires Shaheen-III ballistic missile",
        publisher: "Reuters",
        trustTier: 1,
        verdict: "confirmed",
        tier1Confirmed: true,
        independentCount: 3,
      },
    ]);
    expect(res?.allowed).toBe(true);
    expect(res?.reason).toBe("cross-verified");
    expect(res?.actor.id).toBe("pakistan");
  });

  it("단독 · 미검증 · 당사자 발표만(Tier 3)은 차단한다", () => {
    const solo = assessGlobalBallisticLaunch([
      { title: "Houthis say they test-fired Palestine-2 ballistic missile", publisher: "SABA", trustTier: 3, verdict: "solo" },
    ]);
    expect(solo?.kind).toBe("ballistic_icbm");
    expect(solo?.allowed).toBe(false);
    expect(solo?.reason).toBe("unverified-source");

    const singleTier2 = assessGlobalBallisticLaunch([
      { title: "Russia test-fires Oreshnik ballistic missile", publisher: "Some Blog", trustTier: 2, verdict: "solo", independentCount: 1 },
    ]);
    expect(singleTier2?.allowed).toBe(false);

    const oneWire = assessGlobalBallisticLaunch([
      { title: "China test-launches DF-26 ballistic missile", publisher: "Reuters", trustTier: 1 },
    ]);
    expect(oneWire?.allowed).toBe(false);
  });

  it("추정 · 예고 · 부인 · 루머 · 미확인은 보도가 있어도 차단한다", () => {
    const titles = [
      "Report says Russia may test Sarmat ICBM next week",
      "Kremlin denies Russia launched Oreshnik missile",
      "US expected to test-launch Minuteman III ICBM",
      "이란, 탄도미사일 시험발사 가능성 경고",
      "북한, 탄도미사일 발사 계획 검토",
      "Unconfirmed report: China fired DF-41 ICBM",
    ];
    for (const title of titles) {
      expect(assessGlobalBallisticLaunch([{ title, publisher: "Reuters", trustTier: 1, verdict: "confirmed" }])).toBeNull();
      expect(isBallisticLaunchText(title)).toBe(false);
    }
  });

  it("발사 사실이 아닌 보도(배치 · 요격 · 순항미사일)는 발사 신호가 아니다", () => {
    expect(assessGlobalBallisticLaunch([{ title: "Russia deploys Yars ICBM", publisher: "Reuters", trustTier: 1 }])).toBeNull();
    expect(assessGlobalBallisticLaunch([{ title: "Israel intercepts Iranian ballistic missile", publisher: "Reuters", trustTier: 1 }])).toBeNull();
    expect(assessGlobalBallisticLaunch([{ title: "Russia fires cruise missiles at Kyiv", publisher: "Reuters", trustTier: 1 }])).toBeNull();
    expect(assessGlobalBallisticLaunch([{ title: "Ukraine downs 20 drones", publisher: "Reuters", trustTier: 1 }])).toBeNull();
    expect(assessGlobalBallisticLaunch([])).toBeNull();
    expect(assessGlobalBallisticLaunch(null)).toBeNull();
  });

  it("피해 없음 같은 표현이 붙어도 실제 발사 보도는 살린다", () => {
    const res = assessGlobalBallisticLaunch([
      { title: "Russia test-fires Yars ICBM, no casualties reported", publisher: "Reuters", trustTier: 1, verdict: "confirmed" },
    ]);
    expect(res?.allowed).toBe(true);
    expect(res?.actor.id).toBe("russia");
  });

  it("국방부 발표를 Tier 1 매체가 직접 인용하면 공식 발표로 본다", () => {
    const res = assessGlobalBallisticLaunch([
      {
        title: "Russia's defense ministry says it test-fired a Yars ICBM from Plesetsk",
        publisher: "Reuters",
        trustTier: 1,
      },
    ]);
    expect(res?.allowed).toBe(true);
    expect(res?.reason).toBe("official");
  });
});

describe("NOTAM · NAVAREA 발사체 낙하 · 위험구역 연동", () => {
  it("탄도미사일 · 발사체 · 낙하물 문구를 갈래로 나눈다", () => {
    expect(classifyLaunchHazardText("BALLISTIC MISSILE TEST FIRING IN AREA A")?.kind).toBe("ballistic");
    expect(classifyLaunchHazardText("SPACE LAUNCH OPERATIONS AND RE-ENTRY AREA")?.kind).toBe("space-launch");
    expect(classifyLaunchHazardText("ROCKET LAUNCH VEHICLE HAZARD AREA")?.kind).toBe("space-launch");
    expect(classifyLaunchHazardText("DANGER AREA DUE TO FALLING DEBRIS")?.kind).toBe("launch-hazard");
    expect(classifyLaunchHazardText("GUNNERY EXERCISE IN AREA B")).toBeNull();
    expect(classifyLaunchHazardText("")).toBeNull();
  });

  it("NAVAREA 항행경보 분류도 새 발사체 문구를 미사일 위험으로 읽는다", () => {
    expect(
      classifyNavareaSecurity({ description: "SPACE LAUNCH OPERATIONS IN AREA BOUND BY 20-00N 130-00E", areaHint: "WESTERN NORTH PACIFIC" }),
    ).toBe("missile");
    expect(
      classifyNavareaSecurity({ description: "FALLING DEBRIS DANGER AREA", areaHint: "ARABIAN SEA" }),
    ).toBe("missile");
    expect(classifyNavareaSecurity({ description: "NAVAL EXERCISE IN AREA", areaHint: "SOUTH CHINA SEA" })).toBe("exercise");
  });

  it("NAVAREA · 군사통제구역 · NOTAM 에서 발사 · 낙하 위험구역만 사전 징후로 모은다", () => {
    const precursors = buildLaunchHazardPrecursors({
      navareas: [
        { id: "HYDROPAC-26-1", region: "XI", areaHint: "SEA OF JAPAN", description: "BALLISTIC MISSILE TEST FIRING AREA", lat: 40.1, lng: 134.2 },
        { id: "HYDROPAC-26-2", region: "XII", areaHint: "EAST CHINA SEA", description: "GUNNERY EXERCISE" },
        { id: "HYDROPAC-26-3", region: "XI", description: "MISSILE TEST FIRING CANCELLED" },
        { id: "HYDROPAC-26-4", region: "IV", areaHint: "ARABIAN SEA", description: "SPACE LAUNCH OPERATIONS AND RE-ENTRY AREA" },
      ],
      zones: [
        {
          id: "NAVAREA-26-77",
          region: "XI",
          waters: "SEA OF JAPAN",
          kind: "missile-test",
          activityLine: "MISSILE TEST FIRING",
          center: { lat: 39.5, lng: 132.5 },
          schedule: { fromIso: "2026-12-21T00:00:00Z", toIso: "2026-12-21T12:00:00Z" },
        },
        { id: "NAVAREA-26-78", region: "VIII", waters: "BAY OF BENGAL", kind: "live-firing", activityLine: "GUNNERY EXERCISE" },
      ],
      notams: [
        { id: "faa-tfr-6-1", category: "SPACE", categoryLabel: "우주 발사", title: "Space launch TFR", status: "active", area: { lat: 28.4, lng: -80.6 } },
        { id: "faa-tfr-6-2", category: "HAZARDS", title: "Wildfire TFR", status: "active" },
        { id: "faa-tfr-6-3", category: "SPACE", title: "Expired space launch", status: "expired" },
      ],
    });
    const ids = precursors.map((p) => p.id);
    expect(ids).toContain("HYDROPAC-26-1");
    expect(ids).toContain("HYDROPAC-26-4");
    expect(ids).toContain("NAVAREA-26-77");
    expect(ids).toContain("faa-tfr-6-1");
    expect(ids).not.toContain("HYDROPAC-26-2");
    expect(ids).not.toContain("HYDROPAC-26-3");
    expect(ids).not.toContain("NAVAREA-26-78");
    expect(ids).not.toContain("faa-tfr-6-2");
    expect(ids).not.toContain("faa-tfr-6-3");
    expect(precursors.find((p) => p.id === "HYDROPAC-26-1")?.kind).toBe("ballistic");
    expect(precursors.find((p) => p.id === "HYDROPAC-26-4")?.kind).toBe("space-launch");
    expect(precursors.find((p) => p.id === "NAVAREA-26-77")?.source).toBe("military-zone");
  });
});
