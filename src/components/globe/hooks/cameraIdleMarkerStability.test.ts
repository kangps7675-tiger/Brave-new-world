import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type {
  AisVessel,
  MilitaryAircraft,
  UkraineControlZone,
  UkraineSettlement,
} from "@/data/geoTypes";
import type { ScoredEvent } from "@/data/eventTiers";
import type { ViewState } from "@/components/globe/types";
import { reuseIfSame } from "@/lib/useStableArray";
import {
  filterAisDisplayCandidates,
  filterIncidentSeaVessels,
  pickAisLiveGlobalSource,
  pickAisLiveInViewSource,
  pickCivAircraftGlobalSource,
  pickCivAircraftInViewSource,
  pickDisguisedVesselsSource,
  pickMilAircraftSource,
} from "@/components/globe/hooks/useLiveOverlayMarkers";
import { pickGdeltTensionTags } from "@/lib/gdeltLocationTags";
import { filterUkraineSettlementsForView } from "@/lib/ukraineSettlements";

/**
 * 카메라가 idle에 들어가 layerViewState·filterCenter가 조금 움직일 때, 같은 항공기·선박·이벤트·정착지가
 * 다시 골려도 선택 목록의 원소 참조가 그대로여야 한다. 그래야 useStableArray가 이전 배열을 돌려주고
 * 하류의 GeoJSON·symbol 모델·htmlOverlayMarkers가 다시 만들어지지 않는다.
 */
const aircraft = (over: Partial<MilitaryAircraft> = {}): MilitaryAircraft => ({
  id: "a1",
  hex: "abc123",
  callsign: "TEST1",
  registration: null,
  originCountry: null,
  onGround: false,
  positionSource: 0,
  lat: 35.1,
  lng: 129.1,
  altitude: 30000,
  altitudeGeom: 30500,
  groundSpeed: 450,
  indicatedAirspeed: null,
  trueAirspeed: null,
  mach: null,
  track: 90,
  trackRate: null,
  roll: null,
  magHeading: null,
  trueHeading: 90,
  baroRate: null,
  geomRate: null,
  squawk: "1234",
  emergency: null,
  type: "C17",
  category: "A5",
  dbFlags: 0,
  windDirection: null,
  windSpeed: null,
  navAltitudeMcp: null,
  navHeading: null,
  navModes: null,
  seen: 1,
  seenPos: 1,
  rssi: -20,
  acasAdvisory: null,
  timestamp: "2026-12-29T00:00:00.000Z",
  ...over,
});

const vessel = (over: Partial<AisVessel> = {}): AisVessel => ({
  id: over.mmsi ?? "v1",
  mmsi: "123456789",
  shipName: "TEST SHIP",
  lat: 35.1,
  lng: 129.1,
  speedOverGround: 12,
  courseOverGround: 90,
  trueHeading: 91,
  timestamp: "2026-12-29T00:00:00.000Z",
  shipType: 70,
  shipTypeLabel: "Cargo",
  category: "commercial",
  militaryKind: null,
  disguised: false,
  disguisedKind: null,
  ...over,
});

const scoredEvent = (over: Partial<ScoredEvent> = {}): ScoredEvent => ({
  id: "e1",
  globalEventId: "g1",
  eventDate: "2026-12-29",
  country: "UA",
  lat: 48.5,
  lng: 37.5,
  category: "Battles",
  severity: 3,
  goldsteinScale: -5,
  sourceUrl: null,
  title: "Test event",
  createdAt: "2026-12-29T00:00:00.000Z",
  eventTier: "war",
  tensionScore: 10,
  greatPowerScope: null,
  importanceGrade: "B",
  ...over,
});

const view = (lat: number, lng: number, altitude: number): ViewState => ({ lat, lng, altitude });

describe("useLiveOverlayMarkers — 항공기 원본 선택 목록 참조", () => {
  it("군용기: 카메라가 조금 움직여 다시 골라도 같은 기체면 이전 배열 참조를 유지한다", () => {
    const mil = [
      aircraft({ id: "m1", hex: "m1", lat: 35.2, lng: 129.2 }),
      aircraft({ id: "m2", hex: "m2", lat: 35.4, lng: 129.4 }),
    ];
    const first = pickMilAircraftSource(mil, view(35, 129, 1.0), "regional", undefined);
    const second = pickMilAircraftSource(mil, view(35.01, 129.01, 1.0), "regional", undefined);
    expect(first.map((a) => a.id)).toEqual(["m1", "m2"]);
    expect(second).not.toBe(first);
    expect(reuseIfSame(first, second)).toBe(first);
  });

  it("민항기 전역 표본: 같은 입력이면 이전 배열 참조를 유지한다", () => {
    const civ = [
      aircraft({ id: "c1", hex: "c1", lat: 35.2, lng: 129.2 }),
      aircraft({ id: "c2", hex: "c2", lat: 50.0, lng: 10.0 }),
    ];
    const first = pickCivAircraftGlobalSource(civ, "global", undefined);
    const second = pickCivAircraftGlobalSource(civ, "global", undefined);
    expect(second).not.toBe(first);
    expect(reuseIfSame(first, second)).toBe(first);
  });

  it("민항기 확대 티어: 카메라가 조금 움직여도 같은 기체면 이전 배열 참조를 유지한다", () => {
    const civ = [
      aircraft({ id: "c1", hex: "c1", lat: 35.2, lng: 129.2 }),
      aircraft({ id: "c2", hex: "c2", lat: 35.5, lng: 129.5 }),
    ];
    const first = pickCivAircraftInViewSource(civ, view(35, 129, 1.0), "regional", undefined);
    const second = pickCivAircraftInViewSource(civ, view(35.01, 129.01, 1.0), "regional", undefined);
    expect(first.map((a) => a.id)).toEqual(["c1", "c2"]);
    expect(reuseIfSame(first, second)).toBe(first);
  });
});

describe("useLiveOverlayMarkers — AIS 선택 목록 참조", () => {
  const carriers = new Set<string>(["carrier-mmsi"]);

  it("후보 필터: 항모 병합분·비공개 잠수함을 빼고 군/민 토글을 적용한다", () => {
    const ais = [
      vessel({ mmsi: "civ1" }),
      vessel({ mmsi: "mil1", category: "military", militaryKind: "destroyer" }),
      vessel({ mmsi: "sub1", category: "military", militaryKind: "submarine" }),
      vessel({ mmsi: "carrier-mmsi", category: "military", militaryKind: "carrier" }),
    ];
    const all = filterAisDisplayCandidates(ais, carriers, true, true);
    expect(all.map((v) => v.mmsi)).toEqual(["civ1", "mil1"]);
    const milOnly = filterAisDisplayCandidates(ais, carriers, true, false);
    expect(milOnly.map((v) => v.mmsi)).toEqual(["mil1"]);
    // 둘 다 꺼진 저장값은 둘 다 켠 것으로 본다
    const bothOff = filterAisDisplayCandidates(ais, carriers, false, false);
    expect(bothOff.map((v) => v.mmsi)).toEqual(["civ1", "mil1"]);
  });

  it("확대 티어 live: 카메라가 조금 움직여도 같은 선박이면 이전 배열 참조를 유지한다", () => {
    const ais = [
      vessel({ mmsi: "civ1", lat: 35.2, lng: 129.2 }),
      vessel({ mmsi: "mil1", lat: 35.3, lng: 129.3, category: "military", militaryKind: "destroyer" }),
    ];
    const filtered = filterAisDisplayCandidates(ais, carriers, true, true);
    const first = pickAisLiveInViewSource(filtered, view(35, 129, 1.0), "regional", undefined);
    const second = pickAisLiveInViewSource(filtered, view(35.01, 129.01, 1.0), "regional", undefined);
    expect(first.map((v) => v.mmsi)).toEqual(["civ1", "mil1"]);
    expect(reuseIfSame(first, second)).toBe(first);
  });

  it("전역 표본 live: 같은 입력이면 이전 배열 참조를 유지한다", () => {
    const ais = [vessel({ mmsi: "civ1" }), vessel({ mmsi: "civ2", lat: -20, lng: 80 })];
    const filtered = filterAisDisplayCandidates(ais, carriers, true, true);
    const first = pickAisLiveGlobalSource(filtered, "global", undefined);
    const second = pickAisLiveGlobalSource(filtered, "global", undefined);
    expect(second).not.toBe(first);
    expect(reuseIfSame(first, second)).toBe(first);
  });

  it("위장선: 카메라가 조금 움직여도 같은 선박이면 이전 배열 참조를 유지한다", () => {
    const disguised = [
      vessel({ mmsi: "d1", disguised: true, lat: 35.2, lng: 129.2 }),
      vessel({ mmsi: "d2", disguised: true, lat: 35.4, lng: 129.4 }),
    ];
    const first = pickDisguisedVesselsSource(disguised, view(35, 129, 1.0), "regional", undefined);
    const second = pickDisguisedVesselsSource(disguised, view(35.01, 129.01, 1.0), "regional", undefined);
    expect(first.map((v) => v.mmsi)).toEqual(["d1", "d2"]);
    expect(reuseIfSame(first, second)).toBe(first);
  });

  it("사건 선박: 비공개 잠수함·내륙점을 빼고, 같은 목록이면 참조를 유지한다", () => {
    const incident = [
      { ...vessel({ mmsi: "i1" }), incident: 1 as const },
      { ...vessel({ mmsi: "i2", category: "military", militaryKind: "submarine" }), incident: 2 as const },
    ];
    const first = filterIncidentSeaVessels(incident);
    const second = filterIncidentSeaVessels(incident);
    expect(first.map((v) => v.mmsi)).toEqual(["i1"]);
    expect(reuseIfSame(first, second)).toBe(first);
  });
});

describe("useFirmsTheaterDisplayModel — GDELT 태그 원본 선택 참조", () => {
  const baseOptions = {
    showWar: true,
    showDiplomatic: true,
    showProtest: false,
    showOceanCompetition: false,
  };

  it("카메라가 조금 움직여 같은 이벤트가 다시 골려져도 이전 배열 참조를 유지한다", () => {
    const events = [
      scoredEvent({ id: "w1", lat: 48.5, lng: 37.5, eventTier: "war" }),
      scoredEvent({ id: "w2", lat: 48.9, lng: 37.9, eventTier: "war" }),
    ];
    const first = pickGdeltTensionTags(events, {
      ...baseOptions,
      view: view(48.5, 37.5, 1.0),
    });
    const second = pickGdeltTensionTags(events, {
      ...baseOptions,
      view: view(48.51, 37.51, 1.0),
    });
    expect(first.map((e) => e.id)).toEqual(["w1", "w2"]);
    expect(second).not.toBe(first);
    expect(reuseIfSame(first, second)).toBe(first);
  });

  it("대양 경쟁 이벤트는 외교 티어 사본이어도 다시 골라질 때 같은 객체다", () => {
    // 태평양 전장 좌표 — showOceanCompetition 경로로만 들어와 매 호출 사본이 만들어지던 자리
    const ocean = scoredEvent({
      id: "o1",
      lat: 30,
      lng: -150,
      eventTier: "protest",
      title: "Pacific tension",
    });
    const options = {
      ...baseOptions,
      showProtest: false,
      showOceanCompetition: true,
    };
    const first = pickGdeltTensionTags([ocean], {
      ...options,
      view: view(30, -150, 1.0),
    });
    const second = pickGdeltTensionTags([ocean], {
      ...options,
      view: view(30.01, -150.01, 1.0),
    });
    expect(first).toHaveLength(1);
    expect(first[0]?.eventTier).toBe("diplomatic");
    expect(second[0]).toBe(first[0]);
    expect(reuseIfSame(first, second)).toBe(first);
  });
});

describe("useSituationHtmlMarkers — 우크라 정착지 필터 결과 참조", () => {
  const zone: UkraineControlZone = {
    id: "z1",
    kind: "ukraine-control",
    controlStatus: "RU",
    geonameId: "z1",
    name: "RU zone",
    nameLong: "RU zone",
    population: 1000,
    center: { lat: 48.6, lng: 37.6 },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [37.5, 48.5],
          [37.7, 48.5],
          [37.7, 48.7],
          [37.5, 48.5],
        ],
      ],
    },
  };
  const settlements: UkraineSettlement[] = [
    {
      geonameId: "s1",
      name: "Front Town",
      lat: 48.5,
      lng: 37.5,
      population: 250000,
      controlStatus: "CONTESTED",
    },
  ];

  it("근접·마을 티어(tierRank 사본)여도 같은 정착지가 다시 골려지면 이전 배열 참조를 유지한다", () => {
    const first = filterUkraineSettlementsForView(
      settlements,
      [zone],
      view(48.5, 37.5, 0.02),
      0.02,
    );
    const second = filterUkraineSettlementsForView(
      settlements,
      [zone],
      view(48.501, 37.501, 0.02),
      0.02,
    );
    expect(first.map((s) => s.geonameId)).toEqual(["s1"]);
    expect(second).not.toBe(first);
    expect(reuseIfSame(first, second)).toBe(first);
  });
});

describe("훅 배선 — 안정된 원본 배열에만 매핑이 의존한다", () => {
  const read = (relative: string) => readFileSync(join(process.cwd(), relative), "utf8");

  it("useLiveOverlayMarkers: mil·civ·ais 원본 선택 목록을 useStableArray로 고정하고 그 결과만 매핑한다", () => {
    const src = read("src/components/globe/hooks/useLiveOverlayMarkers.ts");
    expect(src).toContain("const milPicked = useStableArray(milPickedRaw)");
    expect(src).toContain("const civDisplayPoints = useStableArray(");
    expect(src).toContain("globeLodTier === \"global\" ? civGlobalRaw : civInViewRaw,");
    expect(src).toContain("const aisLiveFiltered = useStableArray(aisLiveFilteredRaw)");
    expect(src).toContain("const aisLive = useStableArray(");
    expect(src).toContain("globeLodTier === \"global\" ? aisLiveGlobalRaw : aisLiveInViewRaw,");
    expect(src).toContain("const aisDisguised = useStableArray(aisDisguisedRaw)");
    expect(src).toContain("const aisIncidentSea = useStableArray(aisIncidentSeaRaw)");
    // 마커 .map()은 안정된 배열에만 의존한다
    expect(src).toContain("const milDisplayPoints = useMemo<MilGlobePoint[]>( ".trim());
    expect(src).toContain("[milPicked],");
    expect(src).toContain("const aisDisplayPoints = useMemo<AisGlobePoint[]>(() => {");
    expect(src).toContain("[aisDisguised, aisIncidentSea, aisLive, incidentVessels]");
    // 전역 티어에서 layerViewState를 쓰지 않는 경로는 입력에서 끊는다
    expect(src).toContain(
      'const civInViewState = !showAirTraffic || globeLodTier === "global" ? null : layerViewState;',
    );
    expect(src).toContain(
      'const aisLiveInViewState = !showAis || globeLodTier === "global" ? null : layerViewState;',
    );
    expect(src).toContain("[civAircraft, globeLodTier, showAirTraffic, ultraLite],");
    expect(src).toContain("[aisLiveFiltered, globeLodTier, showAis, ultraLite],");
  });

  it("useSituationHtmlMarkers: 빈 반환은 모듈 상수, 정착지·콜아웃은 필터 결과를 고정하고 그 결과만 매핑한다", () => {
    const src = read("src/components/globe/hooks/useSituationHtmlMarkers.ts");
    expect(src).toContain("const EMPTY_SITUATION_CALLOUTS: SituationCalloutMarker[] = [];");
    expect(src).toContain("const EMPTY_UKRAINE_SETTLEMENTS: UkraineSettlementHtmlMarker[] = [];");
    expect(src).toContain("const situationCalloutSeeds = useStableArray(situationCalloutSeedsRaw)");
    expect(src).toContain(
      "const ukraineSettlementsFiltered = useStableArray(ukraineSettlementsFilteredRaw)",
    );
    expect(src).toContain("const situationCalloutMarkers = useMemo<SituationCalloutMarker[]>(");
    expect(src).toContain("[situationCalloutSeeds],");
    expect(src).toContain("const ukraineSettlementHtmlMarkers = useMemo<UkraineSettlementHtmlMarker[]>(");
    expect(src).toContain("[ukraineSettlementsFiltered],");
    // 마커 메모의 의존 배열에 filterCenter·layerViewState가 다시 들어오면 카메라 이동마다 새로 만들어진다
    const calloutMemoDeps = src.slice(
      src.indexOf("const situationCalloutMarkers"),
      src.indexOf("/** 전선 사상자"),
    );
    expect(calloutMemoDeps).not.toContain("filterCenter");
    expect(calloutMemoDeps).not.toContain("layerViewState");
    const settlementMemoDeps = src.slice(src.indexOf("const ukraineSettlementHtmlMarkers"));
    expect(settlementMemoDeps).not.toContain("layerViewState");
  });

  it("useFirmsTheaterDisplayModel: GDELT 선택은 useStableArray로 고정하고 slice는 별도 메모에서 한다", () => {
    const src = read("src/components/globe/hooks/useFirmsTheaterDisplayModel.ts");
    expect(src).toContain("const gdeltTensionTagsPicked = useStableArray(gdeltTensionTagsRaw)");
    expect(src).toContain("const gdeltTensionTagsRaw = useMemo(");
    expect(src).toContain("}, [gdeltTensionTagsPicked, ultraLite]);");
    expect(src).toContain("if (!ultraLite) return gdeltTensionTagsPicked.slice(0, GDELT_TAG_DISPLAY_CAP);");
  });

  it("MapGlobeView: aisSymbolVessels prop 참조를 방어적으로 고정한다", () => {
    const src = read("src/components/MapGlobeView.tsx");
    expect(src).toContain("const aisSymbolVessels = useStableArray(");
  });
});
