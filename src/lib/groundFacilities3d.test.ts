import { describe, expect, it } from "vitest";
import {
  GROUND_FACILITIES,
  GROUND_FACILITY_KIND_LABEL,
  buildGroundFacilities,
  haversineKm,
} from "@/data/groundFacilities";
import {
  GROUND_ALERT_COLORS,
  GROUND_FACILITY_COLORS,
  GROUND_FACILITY_EXTRUSION_MIN_ZOOM,
  GROUND_FACILITY_FADE_END_ZOOM,
  GROUND_FACILITY_FADE_START_ZOOM,
  GROUND_FACILITY_MAX_ZOOM,
  GROUND_FACILITY_MIN_ZOOM,
  GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM,
  buildGroundFacilityFeatureCollection,
  circleRing,
  facilityBlocks,
  facilityHash,
  groundFacilityColorExpression,
  groundFacilityHeightExpression,
  groundFacilityOpacityExpression,
  groundFacilitySelectedFilter,
  isValidClosedRing,
  rectRing,
} from "@/lib/groundFacilities3d";

describe("GROUND_FACILITIES 데이터셋", () => {
  it("100곳 이상이고 모든 종류(원전·에너지·반도체·군사·전력)를 포함한다", () => {
    expect(GROUND_FACILITIES.length).toBeGreaterThanOrEqual(100);
    const kinds = new Set(GROUND_FACILITIES.map((f) => f.kind));
    for (const k of Object.keys(GROUND_FACILITY_KIND_LABEL)) {
      expect(kinds.has(k as never)).toBe(true);
    }
  });

  it("모든 좌표가 유효하고 id가 겹치지 않는다", () => {
    const ids = new Set<string>();
    for (const f of GROUND_FACILITIES) {
      expect(Number.isFinite(f.lat), f.id).toBe(true);
      expect(Number.isFinite(f.lng), f.id).toBe(true);
      expect(Math.abs(f.lat), f.id).toBeLessThanOrEqual(85);
      expect(Math.abs(f.lng), f.id).toBeLessThanOrEqual(180);
      expect(ids.has(f.id), `duplicate ${f.id}`).toBe(false);
      ids.add(f.id);
      expect(f.nameKo.trim().length, f.id).toBeGreaterThan(0);
    }
  });

  it("같은 종류·같은 세부유형 시설이 3km 안에 중복으로 서지 않는다", () => {
    const list = GROUND_FACILITIES;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        if (a.kind !== b.kind || (a.subtype ?? "") !== (b.subtype ?? "")) continue;
        const km = haversineKm(a.lat, a.lng, b.lat, b.lng);
        expect(km, `${a.id} ↔ ${b.id}`).toBeGreaterThan(3);
      }
    }
  });

  it("에너지 이상·공습 태그 연결 id가 실제 목록에 존재한다", () => {
    expect(GROUND_FACILITIES.filter((f) => (f.energyAnomalyIds?.length ?? 0) > 0).length).toBe(56);
    expect(GROUND_FACILITIES.filter((f) => (f.strikeFacilityIds?.length ?? 0) > 0).length).toBeGreaterThanOrEqual(40);
  });

  it("같은 입력이면 같은 목록을 만든다(결정적)", () => {
    const a = buildGroundFacilities();
    const b = buildGroundFacilities();
    expect(a.map((f) => f.id)).toEqual(b.map((f) => f.id));
  });
});

describe("시설 부지 블록 생성기", () => {
  it("원형·직사각형 링은 닫혀 있고 유효하다", () => {
    const c = circleRing(37.5, 127, 0, 0, 150, 12, 0.3);
    expect(c.length).toBe(13);
    expect(isValidClosedRing(c)).toBe(true);
    const r = rectRing(37.5, 127, 100, -50, 300, 120, 0.5);
    expect(r.length).toBe(5);
    expect(isValidClosedRing(r)).toBe(true);
    expect(r[0]).toEqual(r[r.length - 1]);
  });

  it("좌표가 유효하지 않으면 빈 배열", () => {
    expect(facilityBlocks({ id: "x", kind: "chip", lat: NaN, lng: 127 })).toEqual([]);
    expect(facilityBlocks({ id: "x", kind: "chip", lat: 95, lng: 127 })).toEqual([]);
  });

  it("유형별로 시그니처 구조물이 들어 있다", () => {
    const nuclear = facilityBlocks({ id: "n1", kind: "nuclear", lat: 35.3, lng: 129.3 });
    expect(nuclear.some((b) => b.part === "reactor")).toBe(true);
    expect(nuclear.some((b) => b.part === "cooling")).toBe(true);

    const energy = facilityBlocks({ id: "e1", kind: "energy", lat: 35.5, lng: 129.4 });
    expect(energy.filter((b) => b.part === "tank").length).toBeGreaterThanOrEqual(5);
    expect(energy.some((b) => b.part === "process")).toBe(true);

    const chip = facilityBlocks({ id: "c1", kind: "chip", lat: 37.0, lng: 127.0 });
    expect(chip.some((b) => b.part === "cleanroom")).toBe(true);

    const power = facilityBlocks({ id: "p1", kind: "power", lat: 30.8, lng: 111.0 });
    expect(power.some((b) => b.part === "substation")).toBe(true);
  });

  it("군사기지는 세부 유형별로 형태가 다르다", () => {
    const airbase = facilityBlocks({ id: "m1", kind: "military", subtype: "airbase", lat: 35.9, lng: 127.5 });
    expect(airbase.some((b) => b.part === "runway")).toBe(true);
    const naval = facilityBlocks({ id: "m2", kind: "military", subtype: "naval", lat: 35.1, lng: 129.0 });
    expect(naval.some((b) => b.part === "pier")).toBe(true);
    const missile = facilityBlocks({ id: "m3", kind: "military", subtype: "missile", lat: 39.9, lng: 125.5 });
    expect(missile.filter((b) => b.part === "silo").length).toBe(4);
    const command = facilityBlocks({ id: "m4", kind: "military", subtype: "command", lat: 39.8, lng: 125.7 });
    expect(command.some((b) => b.part === "command")).toBe(true);
  });

  it("모든 블록은 닫힌 링이고 높이·바닥이 양의 유한값이다", () => {
    for (const f of GROUND_FACILITIES) {
      const blocks = facilityBlocks(f);
      expect(blocks.length, f.id).toBeGreaterThan(0);
      for (const b of blocks) {
        expect(isValidClosedRing(b.ring), `${f.id}:${b.part}`).toBe(true);
        expect(Number.isFinite(b.heightM), `${f.id}:${b.part}`).toBe(true);
        expect(b.heightM, `${f.id}:${b.part}`).toBeGreaterThan(0);
        expect(b.heightM, `${f.id}:${b.part}`).toBeLessThan(2000);
        expect(b.baseM, `${f.id}:${b.part}`).toBe(0);
      }
    }
  });

  it("같은 시설 id면 같은 배치가 나온다(결정적)", () => {
    const f = { id: "fab:tsmc-fab18", kind: "chip" as const, lat: 23.1161, lng: 120.2615 };
    expect(facilityBlocks(f)).toEqual(facilityBlocks(f));
    expect(facilityHash("abc")).toBe(facilityHash("abc"));
    expect(facilityHash("abc")).not.toBe(facilityHash("abd"));
  });
});

describe("GeoJSON · 표현식", () => {
  it("경고 Map에 있는 시설만 alert 속성을 받는다", () => {
    const list = GROUND_FACILITIES.slice(0, 6);
    const fc = buildGroundFacilityFeatureCollection(list, new Map([[list[0].id, "critical"]]));
    expect(fc.type).toBe("FeatureCollection");
    expect(fc.features.length).toBeGreaterThan(0);
    for (const feat of fc.features) {
      const props = feat.properties as { facilityId: string; alert: string; heightM: number; baseM: number };
      expect(props.facilityId).toBeTruthy();
      if (props.facilityId === list[0].id) expect(props.alert).toBe("critical");
      else expect(props.alert).toBe("");
      expect(feat.geometry.type).toBe("Polygon");
      expect(feat.geometry.coordinates[0].length).toBeGreaterThanOrEqual(4);
    }
    const plain = buildGroundFacilityFeatureCollection(list);
    expect(plain.features.every((f) => (f.properties as { alert: string }).alert === "")).toBe(true);
  });

  it("높이 식은 최상위 interpolate의 입력으로 zoom을 쓴다", () => {
    const h = groundFacilityHeightExpression() as unknown[];
    expect(h[0]).toBe("interpolate");
    expect(h[2]).toEqual(["zoom"]);
    expect(JSON.stringify(h)).toContain("heightM");
    const op = groundFacilityOpacityExpression() as unknown[];
    expect(op[0]).toBe("interpolate");
    expect(op[2]).toEqual(["zoom"]);
  });

  it("색 식은 유형색과 경고색을 모두 담고, 경고가 유형색보다 우선한다", () => {
    const c = groundFacilityColorExpression() as unknown[];
    expect(c[0]).toBe("match");
    const json = JSON.stringify(c);
    for (const color of Object.values(GROUND_FACILITY_COLORS)) expect(json).toContain(color);
    expect(json).toContain(GROUND_ALERT_COLORS.critical);
    expect(json).toContain(GROUND_ALERT_COLORS.warning);
    expect(json.indexOf(GROUND_ALERT_COLORS.critical)).toBeLessThan(json.indexOf(GROUND_FACILITY_COLORS.nuclear));
  });

  it("minZoom은 5.5, 3D 돌출은 6부터 — 저줌(5.5~6)에서도 전략 핵시설·강조 블록은 보이고 선택 필터는 시설 id와 비교한다", () => {
    expect(GROUND_FACILITY_MIN_ZOOM).toBe(5.5);
    expect(GROUND_FACILITY_EXTRUSION_MIN_ZOOM).toBe(6);
    expect(GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM).toBe(GROUND_FACILITY_MIN_ZOOM);
    expect(GROUND_STRATEGIC_NUCLEAR_MIN_ZOOM).toBeLessThan(GROUND_FACILITY_EXTRUSION_MIN_ZOOM);
    expect(GROUND_FACILITY_EXTRUSION_MIN_ZOOM).toBeLessThanOrEqual(GROUND_FACILITY_MAX_ZOOM);
    // 줌 12+의 실제 OSM 건물 외곽선에 자리를 넘기는 기존 규칙은 그대로다
    expect(GROUND_FACILITY_MAX_ZOOM).toBe(14);
    expect(GROUND_FACILITY_FADE_START_ZOOM).toBe(11.5);
    expect(GROUND_FACILITY_FADE_END_ZOOM).toBe(13.5);
    expect(groundFacilitySelectedFilter("abc")).toEqual(["==", ["get", "facilityId"], "abc"]);
    expect(groundFacilitySelectedFilter(null)).toEqual(["==", ["get", "facilityId"], "\u0000"]);
  });

  it("높이 식은 낮춘 시작 줌(5.5)을 첫 스톱으로 두고 상징 배율 ×56으로 시작한다", () => {
    const h = groundFacilityHeightExpression() as unknown[];
    expect(h[0]).toBe("interpolate");
    expect(h[2]).toEqual(["zoom"]);
    // 첫 스톱은 전략 핵시설 레이어가 시작하는 5.5 — 그 아래는 값이 고정된다
    expect(h[3]).toBe(5.5);
    expect(h[4]).toEqual(["*", ["get", "heightM"], 56]);
    // 스톱은 엄격히 증가한다(maplibre interpolate 규칙)
    const stops = [h[3], h[5], h[7], h[9], h[11], h[13]] as number[];
    for (let i = 1; i < stops.length; i += 1) expect(stops[i]).toBeGreaterThan(stops[i - 1]);
  });
});
