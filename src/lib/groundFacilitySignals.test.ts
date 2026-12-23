import { describe, expect, it } from "vitest";
import type { FirmsFire } from "@/data/geoTypes";
import type { GroundFacility } from "@/data/groundFacilities";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { StrikeFlame } from "@/lib/strikeFlames";
import {
  GROUND_MILITARY_THERMAL_KM,
  GROUND_STRIKE_NAME_KM,
  buildGroundFacilitySignals,
  groundFacilityAlertLevelMap,
  groundFacilitySignalFor,
  strikeMentionsFacility,
  strikeNameTokens,
} from "@/lib/groundFacilitySignals";

const facilities: GroundFacility[] = [
  {
    id: "anom:tuapse",
    kind: "energy",
    nameKo: "투압세 정유",
    nameEn: "Tuapse refinery",
    lat: 44.1,
    lng: 39.08,
    country: "RU",
    energyAnomalyIds: ["tuapse"],
    strikeFacilityIds: ["ru-tuapse"],
    source: "test",
  },
  {
    id: "mil:airbase",
    kind: "military",
    subtype: "airbase",
    nameKo: "시험 공군기지",
    nameEn: "Osan Air Base",
    lat: 35.0,
    lng: 127.0,
    source: "test",
  },
  {
    id: "kp:yongbyon",
    kind: "nuclear",
    nameKo: "영변",
    nameEn: "Yongbyon",
    lat: 39.8,
    lng: 125.754,
    source: "test",
  },
  {
    id: "plain:far",
    kind: "energy",
    nameKo: "먼 시설",
    nameEn: "Far facility",
    lat: -20,
    lng: -60,
    source: "test",
  },
];

function anomaly(patch: Partial<EnergyAnomaly> = {}): EnergyAnomaly {
  return {
    id: "a1",
    kind: "thermal",
    facilityId: "tuapse",
    facilityName: "Tuapse refinery",
    facilityNameKo: "투압세 정유",
    facilityType: "refinery",
    countryCode: "RU",
    severity: "warning",
    magnitudeOrFrp: 55,
    distanceKm: 3,
    lat: 44.1,
    lng: 39.08,
    eventLat: 44.105,
    eventLng: 39.085,
    occurredAt: "2026-12-20T03:00:00.000Z",
    sourceUrl: "https://firms.example/1",
    ...patch,
  };
}

function strike(patch: Partial<StrikeFlame> = {}): StrikeFlame {
  return {
    id: "s1",
    lat: 44.11,
    lng: 39.09,
    title: "Refinery hit",
    body: "",
    kind: "drone" as StrikeFlame["kind"],
    region: "ru",
    publishedAt: "2026-12-20T04:00:00.000Z",
    origin: "liveuamap",
    source: "Liveuamap",
    verdict: "confirmed",
    ...patch,
  };
}

function fire(patch: Partial<FirmsFire> = {}): FirmsFire {
  return {
    id: "f1",
    lat: 35.01,
    lng: 127.01,
    frp: 60,
    brightness: 340,
    confidence: "nominal",
    acqDate: "2026-12-20",
    acqTime: "0312",
    satellite: "NOAA-20",
    daynight: "D",
    ...patch,
  };
}

describe("strict matching helpers", () => {
  it("시설명 토큰은 영문 5자·한글 2자 이상만 남긴다", () => {
    const toks = strikeNameTokens({ nameKo: "영변", nameEn: "Yongbyon (nuclear)" });
    expect(toks).toContain("영변");
    expect(toks).toContain("yongbyon");
    expect(strikeNameTokens({ nameKo: "기지", nameEn: "X" }).length).toBe(0);
  });

  it("본문에 시설명이 실제로 있을 때만 언급으로 본다", () => {
    expect(strikeMentionsFacility(strike({ title: "Fire at Yongbyon site" }), facilities[2])).toBe(true);
    expect(strikeMentionsFacility(strike({ title: "영변 인근 폭발" }), facilities[2])).toBe(true);
    expect(strikeMentionsFacility(strike({ title: "Drone strikes refinery in south" }), facilities[2])).toBe(false);
  });
});

describe("buildGroundFacilitySignals — 실제 신호만 경고로 붙인다", () => {
  it("입력이 없으면 빈 맵 — 근거 없는 시설에 경고를 만들지 않는다", () => {
    const sig = buildGroundFacilitySignals(facilities, {});
    expect(sig.size).toBe(0);
    expect(groundFacilityAlertLevelMap(sig).size).toBe(0);
    expect(buildGroundFacilitySignals(facilities, { anomalies: [], strikes: [], fires: [] }).size).toBe(0);
  });

  it("이상은 facility id 태그 일치만 매칭한다", () => {
    const sig = buildGroundFacilitySignals(facilities, {
      anomalies: [anomaly({ severity: "warning" }), anomaly({ id: "a2", severity: "critical" })],
    });
    const s = groundFacilitySignalFor(sig, "anom:tuapse");
    expect(s?.anomalies.length).toBe(2);
    expect(s?.level).toBe("critical");
    expect(sig.has("plain:far")).toBe(false);
    expect(groundFacilityAlertLevelMap(sig).get("anom:tuapse")).toBe("critical");
  });

  it("태그 없는 이상은 좌표가 가까워도 붙이지 않는다(느슨한 반경 매칭 금지)", () => {
    const near = buildGroundFacilitySignals(facilities, {
      anomalies: [anomaly({ facilityId: "unknown-id", lat: 44.1001, lng: 39.0801 })],
    });
    expect(near.size).toBe(0);
  });

  it("교차확인(confirmed) 타격은 시설 태그 일치로 붙고 경고 수준을 올린다", () => {
    const confirmed = buildGroundFacilitySignals(facilities, {
      strikes: [
        strike({
          facility: { id: "ru-tuapse", nameKo: "투압세", nameEn: "Tuapse", kindKo: "", kindEn: "", coastal: true, seaRegion: "black-sea" },
        }),
      ],
    });
    const s = confirmed.get("anom:tuapse");
    expect(s?.level).toBe("critical");
    expect(s?.confirmedStrikes.length).toBe(1);
    expect(s?.confirmedStrikes[0].basis).toBe("tag");

    const unconfirmed = buildGroundFacilitySignals(facilities, {
      strikes: [
        strike({
          verdict: "likely",
          facility: { id: "ru-tuapse", nameKo: "투압세", nameEn: "Tuapse", kindKo: "", kindEn: "", coastal: true, seaRegion: "black-sea" },
        }),
      ],
    });
    const u = unconfirmed.get("anom:tuapse");
    expect(u?.level).toBeNull();
    expect(u?.confirmedStrikes.length).toBe(0);
    expect(u?.unconfirmedStrikes.length).toBe(1);
    expect(groundFacilityAlertLevelMap(unconfirmed).size).toBe(0);
  });

  it("태그 없는 타격은 시설명 언급 + 8km 이내일 때만 군사기지에 붙는다", () => {
    const named = buildGroundFacilitySignals(facilities, {
      strikes: [strike({ lat: 35.03, lng: 127.03, title: "Blasts reported at Osan Air Base" })],
    });
    const s = named.get("mil:airbase");
    expect(s?.level).toBe("critical");
    expect(s?.confirmedStrikes[0].basis).toBe("name-proximity");
    expect(s?.confirmedStrikes[0].distanceKm).toBeGreaterThan(0);
    expect(s?.confirmedStrikes[0].distanceKm).toBeLessThan(GROUND_STRIKE_NAME_KM);

    // 이름이 없으면 가까워도 붙이지 않는다
    const unnamed = buildGroundFacilitySignals(facilities, {
      strikes: [strike({ lat: 35.03, lng: 127.03, title: "Explosion heard near city" })],
    });
    expect(unnamed.size).toBe(0);

    // 이름이 있어도 8km 밖이면 붙이지 않는다
    const farNamed = buildGroundFacilitySignals(facilities, {
      strikes: [strike({ lat: 35.2, lng: 127.2, title: "Strike on Osan Air Base reported" })],
    });
    expect(farNamed.size).toBe(0);
  });

  it("태그 없는 타격은 에너지·핵 시설에 좌표가 가까워도 붙이지 않는다", () => {
    const sig = buildGroundFacilitySignals(facilities, {
      strikes: [strike({ lat: 44.1, lng: 39.09, title: "Refinery hit by drone" })],
    });
    expect(sig.size).toBe(0);

    const nuke = buildGroundFacilitySignals(facilities, {
      strikes: [strike({ lat: 39.8, lng: 125.754, title: "Yongbyon facility activity seen" })],
    });
    // 핵 시설은 군사기지 목록에만 이름 매칭을 적용한다 — 태그가 없으면 붙이지 않는다(오탐 방지)
    expect(nuke.size).toBe(0);
  });

  it("VIIRS 열점은 군사기지만 — 5km 안, FRP 30 이상, 저신뢰 제외", () => {
    const sig = buildGroundFacilitySignals(facilities, {
      fires: [fire({ frp: 60 }), fire({ id: "low", frp: 500, confidence: "low" }), fire({ id: "small", frp: 12 })],
    });
    const s = sig.get("mil:airbase");
    expect(s?.thermal.length).toBe(1);
    expect(s?.level).toBe("warning");
    expect(s?.thermal[0].distanceKm).toBeGreaterThan(0);
    expect(s?.thermal[0].distanceKm).toBeLessThan(GROUND_MILITARY_THERMAL_KM);

    const criticalHeat = buildGroundFacilitySignals(facilities, { fires: [fire({ frp: 150 })] });
    expect(criticalHeat.get("mil:airbase")?.level).toBe("critical");

    // 5km 밖(약 12km)의 열점은 무시한다 — 주변 도심 화재 오탐 방지
    const farFire = buildGroundFacilitySignals(facilities, { fires: [fire({ lat: 35.09, lng: 127.09 })] });
    expect(farFire.size).toBe(0);
  });

  it("정유소·에너지 시설 옆 열점은 군사기지 연동에 쓰지 않는다(플레어 오탐 방지)", () => {
    const sig = buildGroundFacilitySignals(facilities, {
      fires: [fire({ lat: 44.1, lng: 39.08, frp: 90 })],
    });
    expect(sig.size).toBe(0);
  });

  it("여러 신호가 겹치면 가장 센 수준이 남고, 미확인 보도만 있으면 경고 수준은 null", () => {
    const sig = buildGroundFacilitySignals(facilities, {
      anomalies: [anomaly({ severity: "warning" })],
      strikes: [
        strike({
          verdict: "solo",
          facility: { id: "ru-tuapse", nameKo: "투압세", nameEn: "Tuapse", kindKo: "", kindEn: "", coastal: true, seaRegion: "black-sea" },
        }),
      ],
    });
    const s = sig.get("anom:tuapse");
    expect(s?.anomalies.length).toBe(1);
    expect(s?.unconfirmedStrikes.length).toBe(1);
    expect(s?.level).toBe("warning");
  });
});
