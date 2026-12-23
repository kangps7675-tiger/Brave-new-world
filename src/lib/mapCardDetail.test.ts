import { describe, expect, it } from "vitest";
import type { EnergyAnomaly, MajorQuake } from "@/lib/energyAnomaly";
import type { NavalActivityItem } from "@/lib/maritime/navalActivity";
import type { InternetOutage } from "@/lib/internetOutages";
import type { BgpCountrySnapshot } from "@/lib/bgpRouting";
import {
  buildBgpRoutingDetail,
  buildEnergyAnomalyDetail,
  buildInternetOutageDetail,
  buildMajorQuakeDetail,
  buildNavalActivityDetail,
} from "./mapCardDetail";

const ANOMALY: EnergyAnomaly = {
  id: "anomaly-1",
  kind: "seismic",
  facilityId: "sa-ras-tanura",
  facilityName: "Ras Tanura refinery",
  facilityNameKo: "라스타누라 정유",
  facilityType: "refinery",
  countryCode: "SA",
  severity: "critical",
  magnitudeOrFrp: 5.8,
  distanceKm: 18.2,
  lat: 26.64,
  lng: 50.16,
  eventLat: 26.8,
  eventLng: 50.2,
  occurredAt: "2026-12-18T10:12:00Z",
  sourceUrl: "https://earthquake.usgs.gov/earthquakes/eventpage/us-test-1",
};

const QUAKE: MajorQuake = {
  id: "us-test-2",
  magnitude: 6.4,
  place: "120 km SE of Test City",
  lat: 10.2,
  lng: 140.3,
  depthKm: 35.5,
  occurredAt: "2026-12-18T09:00:00Z",
  sourceUrl: "https://earthquake.usgs.gov/earthquakes/eventpage/us-test-2",
  tsunami: true,
};

const NAVAL: NavalActivityItem = {
  id: "naval-1",
  sourceType: "nga-warning",
  country: "CN",
  ocean: "pacific",
  kind: "naval-exercise",
  lat: 24.1,
  lng: 120.5,
  precision: "warning-area",
  titleKo: "남중국해 해군 훈련",
  titleEn: "Naval exercise in the South China Sea",
  evidenceQuote: "PLA NAVY exercise in area bounded by 24-00N 120-30E.",
  quoteKo: "24-00N 120-30E 구역에서 해군 훈련.",
  quoteEn: "PLA NAVY exercise in area bounded by 24-00N 120-30E.",
  originalText: "PLA NAVY exercise in area bounded by 24-00N 120-30E.",
  jurisdictionKo: null,
  jurisdictionEn: null,
  attribution: "named-actor",
  observedAt: "2026-12-18T00:00:00Z",
  sourceNameKo: "NGA 항행경보",
  sourceNameEn: "NGA navigational warning",
  sourceUrl: "https://msi.nga.mil/",
};

const OUTAGE: InternetOutage = {
  id: "ioda-IR-bgp-1",
  countryCode: "IR",
  countryName: "Iran",
  countryNameKo: "이란",
  countryNameEn: "Iran",
  entityName: "Iran",
  level: "critical",
  datasource: "bgp",
  score: 92,
  startedAt: "2026-12-18T01:00:00Z",
  lastSeenAt: "2026-12-18T02:00:00Z",
  lat: 32.4,
  lng: 53.7,
  sourceUrl: "https://ioda.inetintel.cc.gatech.edu/country/IR",
  observedValue: 0.08,
  baselineValue: 0.62,
  dropRatio: 0.13,
  condition: "< 0.25",
};

const BGP: BgpCountrySnapshot = {
  code: "UA",
  nameKo: "우크라이나",
  nameEn: "Ukraine",
  lat: 49,
  lng: 32,
  observedAt: "2026-12-18T15:00:00Z",
  stepHours: 1,
  v4: 4880,
  v6: 2210,
  asns: 1930,
  v4Step: null,
  asnsStep: null,
  v4Change24h: { delta: -140, pct: -2.8 },
  v6Change24h: null,
  asnsChange24h: null,
  alerts: ["prefix-drop"],
  sourceUrl: "https://stat.ripe.net/widget/country-resource-stats",
};

describe("에너지 시설 이상 상세", () => {
  it("시설 이름·종류·심각도·규모·거리·출처를 한국어 창 내용으로 만든다", () => {
    const d = buildEnergyAnomalyDetail(ANOMALY, "ko");
    expect(d.id).toBe("energy-anomaly:anomaly-1");
    expect(d.kicker).toBe("에너지 시설 지진·열점 이상");
    expect(d.title).toContain("라스타누라 정유");
    expect(d.paragraphs[0]).toContain("지진 M5.8");
    expect(d.paragraphs[1]).toContain("원인은 단정하지 않습니다");
    const rows = Object.fromEntries(d.rows.map((r) => [r.label, r.value]));
    expect(rows["시설 종류"]).toBe("정유·석유처리");
    expect(rows["심각도"]).toBe("심각");
    expect(rows["규모·FRP"]).toBe("M5.8");
    expect(rows["시설까지 거리"]).toBe("18.2 km");
    expect(rows["출처"]).toBe("미 지질조사국(USGS)");
    expect(d.sourceUrl).toBe(ANOMALY.sourceUrl);
    expect(d.lat).toBe(ANOMALY.lat);
    expect(d.lng).toBe(ANOMALY.lng);
  });

  it("영어로도 같은 사실을 쓴다 — 열점이면 FRP를 적는다", () => {
    const thermal: EnergyAnomaly = {
      ...ANOMALY,
      id: "anomaly-2",
      kind: "thermal",
      magnitudeOrFrp: 120,
      severity: "warning",
    };
    const d = buildEnergyAnomalyDetail(thermal, "en");
    expect(d.kicker).toBe("Energy site anomaly");
    expect(d.paragraphs[0]).toContain("thermal hotspot");
    const rows = Object.fromEntries(d.rows.map((r) => [r.label, r.value]));
    expect(rows["Size"]).toBe("FRP 120 MW");
    expect(rows["Severity"]).toBe("warning");
    expect(rows["Source"]).toBe("NASA Satellite Thermal");
  });
});

describe("세계 M5.5+ 대형 지진 상세", () => {
  it("규모·위치·깊이·쓰나미 표시를 싣는다", () => {
    const d = buildMajorQuakeDetail(QUAKE, "ko");
    expect(d.id).toBe("major-quake:us-test-2");
    expect(d.title).toBe("M6.4 · 120 km SE of Test City");
    expect(d.paragraphs[0]).toContain("쓰나미 표시 붙음");
    const rows = Object.fromEntries(d.rows.map((r) => [r.label, r.value]));
    expect(rows["깊이"]).toBe("35.5 km");
    expect(rows["쓰나미 표시"]).toBe("쓰나미 표시 붙음");
  });

  it("깊이가 없으면 지어내지 않고 '명시되지 않음'으로 둔다", () => {
    const d = buildMajorQuakeDetail({ ...QUAKE, depthKm: null, tsunami: false, place: "" }, "ko");
    const rows = Object.fromEntries(d.rows.map((r) => [r.label, r.value]));
    expect(rows["깊이"]).toBe("명시되지 않음");
    expect(rows["위치"]).toBe("위치 미상");
    expect(rows["쓰나미 표시"]).toBe("쓰나미 표시 없음");
    expect(d.title).toBe("M6.4 · 위치 미상");
  });
});

describe("5대양 해양활동 상세", () => {
  it("활동·국가·해역·출처·판단 근거·근거 문장과 번역을 싣는다", () => {
    const d = buildNavalActivityDetail(NAVAL, "ko");
    expect(d.id).toBe("naval-activity:naval-1");
    expect(d.kicker).toBe("5대양 · 군사 해양활동");
    expect(d.title).toBe("남중국해 해군 훈련");
    expect(d.paragraphs[0]).toContain("해군 훈련");
    expect(d.paragraphs[1]).toContain("해군·함정·해안경비대가 적혀 있어");
    expect(d.paragraphs[2]).toContain("경보 구역의 중심점");
    expect(d.quote).toEqual({
      original: NAVAL.evidenceQuote,
      translation: NAVAL.quoteKo,
    });
    const rows = Object.fromEntries(d.rows.map((r) => [r.label, r.value]));
    expect(rows["국가"]).toBe("중국");
    expect(rows["해역"]).toBe("태평양");
    expect(rows["활동"]).toBe("해군 훈련");
    expect(rows["출처"]).toContain("항행경보");
    expect(rows["위치 성격"]).toBe("경보 구역의 중심점입니다. 배의 항적이 아닙니다.");
    expect(d.sourceUrl).toBe(NAVAL.sourceUrl);
    expect(d.lat).toBe(NAVAL.lat);
    expect(d.lng).toBe(NAVAL.lng);
  });

  it("국가 미상이면 관할 구역만 적는다 — 국가를 지어내지 않는다", () => {
    const unknown: NavalActivityItem = {
      ...NAVAL,
      id: "naval-2",
      country: "UNKNOWN",
      attribution: null,
      jurisdictionKo: "NAVAREA IV · WESTERN NORTH ATLANTIC",
      jurisdictionEn: "NAVAREA IV · WESTERN NORTH ATLANTIC",
      sourceUrl: null,
      evidenceQuote: null,
    };
    const d = buildNavalActivityDetail(unknown, "ko");
    expect(d.paragraphs[1]).toContain("국가는 미상");
    expect(d.quote).toBeNull();
    const rows = Object.fromEntries(d.rows.map((r) => [r.label, r.value]));
    expect(rows["국가"]).toBe("국가 미상");
    expect(rows["관할 구역"]).toBe("NAVAREA IV · WESTERN NORTH ATLANTIC");
    expect(d.sourceUrl).toBeNull();
    expect(d.rows.some((r) => r.label === "판단 근거")).toBe(false);
  });

  it("영어 창은 영어 제목·문장·번역을 쓴다", () => {
    const d = buildNavalActivityDetail(NAVAL, "en");
    expect(d.kicker).toBe("Five oceans · naval activity");
    expect(d.title).toBe("Naval exercise in the South China Sea");
    expect(d.paragraphs[0]).toContain("Pacific");
    expect(d.paragraphs[1]).toContain("A navy, ship or coast guard is named");
    expect(d.quote?.translation).toBe(NAVAL.quoteEn);
  });

  it("좌표가 없는 항목은 NaN으로 두어 창이 바로 열리게 한다", () => {
    const noCoords = buildNavalActivityDetail({ ...NAVAL, lat: null, lng: null }, "ko");
    expect(Number.isNaN(noCoords.lat)).toBe(true);
    expect(Number.isNaN(noCoords.lng)).toBe(true);
  });
});

describe("인터넷 차단·BGP 경보 상세", () => {
  it("차단 경보는 평소 대비 트래픽 비율과 관측 시각을 적는다", () => {
    const d = buildInternetOutageDetail(OUTAGE, "ko");
    expect(d.kicker).toBe("인터넷 차단 경보");
    expect(d.title).toContain("이란");
    expect(d.paragraphs[0]).toContain("평소의 13%");
    const rows = Object.fromEntries(d.rows.map((r) => [r.label, r.value]));
    expect(rows["단계"]).toBe("심각");
    expect(rows["평소 대비 트래픽"]).toBe("13%");
    expect(rows["데이터 소스"]).toBeUndefined();
    expect(rows["관측 소스"]).toBe("bgp");
    expect(d.sourceUrl).toBe(OUTAGE.sourceUrl);
  });

  it("BGP 경보는 프리픽스·ASN·경보 종류를 적고 비상업 이용 한도를 밝힌다", () => {
    const d = buildBgpRoutingDetail(BGP, "ko");
    expect(d.kicker).toBe("사전 BGP 라우팅 경보");
    expect(d.title).toBe("우크라이나 (UA)");
    expect(d.paragraphs[1]).toContain("프리픽스 감소");
    expect(d.paragraphs[1]).toContain("비상업 이용만 허용");
    const rows = Object.fromEntries(d.rows.map((r) => [r.label, r.value]));
    expect(rows["경보"]).toBe("프리픽스 감소");
    expect(rows["IPv4 변화(24시간)"]).toBe("-2.8%");
  });
});
