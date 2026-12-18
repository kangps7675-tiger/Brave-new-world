import { describe, expect, it } from "vitest";
import type { AisVessel } from "@/data/geoTypes";
import {
  aisGenericIconId,
  aisSymbolBearingBucket,
  aisSymbolBearingFor,
  EMPTY_AIS_SYMBOL_MODEL,
  AIS_CARRIER_ICON_ID,
  AIS_DISGUISED_ICON_ID,
  AIS_DISGUISED_MARK_ICON_ID,
  AIS_SUBMARINE_ICON_ID,
  buildAisSymbolModel,
  type AisSymbolInput,
} from "@/lib/aisVesselSymbols";

const vessel = (overrides: Partial<AisVessel> = {}): AisSymbolInput =>
  ({
    id: overrides.mmsi ?? "1",
    mmsi: "1",
    shipName: "TEST SHIP",
    lat: 10,
    lng: 20,
    speedOverGround: 12,
    courseOverGround: 90,
    trueHeading: null,
    timestamp: null,
    shipType: 70,
    shipTypeLabel: "Cargo",
    category: "commercial",
    militaryKind: null,
    disguised: false,
    disguisedKind: null,
    ...overrides,
  }) as AisSymbolInput;

describe("buildAisSymbolModel", () => {
  it("빈 입력은 빈 모델", () => {
    const m = buildAisSymbolModel([], 0);
    expect(m.headingGeojson.features).toHaveLength(0);
    expect(m.aspectGeojson.features).toHaveLength(0);
    expect(m.items).toHaveLength(0);
  });

  it("일반 상선은 heading 레이어로, 침로가 있으면 rotate=heading·opacity=1", () => {
    const m = buildAisSymbolModel([vessel({ courseOverGround: 90, speedOverGround: 12 })], 0);
    expect(m.headingGeojson.features).toHaveLength(1);
    expect(m.aspectGeojson.features).toHaveLength(0);
    expect(m.headingGeojson.features[0].properties?.rotate).toBe(90);
    expect(m.headingGeojson.features[0].properties?.opacity).toBe(1);
  });

  it("저속(<0.4kn)이면 정박 원 아이콘 — 회전 없음·불투명 (마린트래픽식)", () => {
    const m = buildAisSymbolModel([vessel({ courseOverGround: 90, speedOverGround: 0.1 })], 0);
    const f = m.headingGeojson.features[0].properties;
    expect(f?.icon).toBe(aisGenericIconId("cargo", true));
    expect(f?.rotate).toBe(0);
    expect(f?.opacity).toBe(1);
  });

  it("움직이는데 침로를 모르면 -20° 기울이고 반투명", () => {
    const m = buildAisSymbolModel(
      [vessel({ courseOverGround: null, trueHeading: null, speedOverGround: 8 })],
      0,
    );
    const f = m.headingGeojson.features[0].properties;
    expect(f?.icon).toBe(aisGenericIconId("cargo", false));
    expect(f?.rotate).toBe(-20);
    expect(f?.opacity).toBe(0.72);
  });

  it("레저선(36·37)은 별도 버킷", () => {
    const m = buildAisSymbolModel([vessel({ shipType: 37 })], 0);
    expect(m.headingGeojson.features[0].properties?.icon).toBe(aisGenericIconId("pleasure"));
  });

  it("shipType별 색 버킷 아이콘 id를 부여한다", () => {
    const m = buildAisSymbolModel(
      [
        vessel({ mmsi: "t", shipType: 80 }), // tanker
        vessel({ mmsi: "c", shipType: 70 }), // cargo
        vessel({ mmsi: "p", shipType: 60 }), // passenger
      ],
      0,
    );
    const icons = m.headingGeojson.features.map((f) => f.properties?.icon);
    expect(icons).toEqual([
      aisGenericIconId("tanker"),
      aisGenericIconId("cargo"),
      aisGenericIconId("passenger"),
    ]);
  });

  it("항모는 heading 레이어 + 전용 아이콘 (일반 상선과 동일한 회전 취급)", () => {
    const m = buildAisSymbolModel(
      [vessel({ category: "military", militaryKind: "carrier", courseOverGround: 45 })],
      0,
    );
    expect(m.headingGeojson.features).toHaveLength(1);
    expect(m.aspectGeojson.features).toHaveLength(0);
    expect(m.headingGeojson.features[0].properties?.icon).toBe(AIS_CARRIER_ICON_ID);
    expect(m.headingGeojson.features[0].properties?.rotate).toBe(45);
  });

  it("구축함 등 수상전투함은 aspect 레이어 — rotate 고정 0, E/W 아이콘 중 하나", () => {
    const m = buildAisSymbolModel(
      [vessel({ category: "military", militaryKind: "destroyer", courseOverGround: 200 })],
      0,
    );
    expect(m.aspectGeojson.features).toHaveLength(1);
    expect(m.headingGeojson.features).toHaveLength(0);
    const f = m.aspectGeojson.features[0];
    expect(f.properties?.rotate).toBe(0);
    expect(["ais-surface-e-ink3", "ais-surface-w-ink3"]).toContain(f.properties?.icon);
  });

  it("잠수함은 heading 레이어 — 탑다운 헐을 침로만큼 회전 (항모와 동일)", () => {
    const m = buildAisSymbolModel(
      [vessel({ category: "military", militaryKind: "submarine", courseOverGround: 10 })],
      0,
    );
    expect(m.aspectGeojson.features).toHaveLength(0);
    expect(m.headingGeojson.features).toHaveLength(1);
    const f = m.headingGeojson.features[0];
    expect(f.properties?.icon).toBe(AIS_SUBMARINE_ICON_ID);
    expect(f.properties?.rotate).toBe(10);
    expect(f.properties?.opacity).toBe(1);
  });

  it("잠수함은 저속·정지 중에도 침로를 유지한다 (탑다운 헐이 방향을 담는다)", () => {
    const m = buildAisSymbolModel(
      [
        vessel({
          category: "military",
          militaryKind: "submarine",
          speedOverGround: 0.2,
          courseOverGround: 275,
        }),
      ],
      0,
    );
    const f = m.headingGeojson.features[0];
    expect(f.properties?.rotate).toBe(275);
    expect(f.properties?.opacity).toBe(1);
  });

  it("침로를 모르는 잠수함은 -20°로 기울이고 반투명 — 상선 규칙과 같다", () => {
    const m = buildAisSymbolModel(
      [
        vessel({
          category: "military",
          militaryKind: "submarine",
          speedOverGround: 8,
          courseOverGround: 400,
          trueHeading: null,
        }),
      ],
      0,
    );
    const f = m.headingGeojson.features[0];
    expect(f.properties?.icon).toBe(AIS_SUBMARINE_ICON_ID);
    expect(f.properties?.rotate).toBe(-20);
    expect(f.properties?.opacity).toBe(0.72);
  });

  it("위장 상선(disguised)은 heading 레이어 — 俯視 헐을 침로만큼 회전, 느낌표는 회전 없는 레이어", () => {
    const m = buildAisSymbolModel(
      [vessel({ disguised: true, category: "commercial", courseOverGround: 10 })],
      0,
    );
    const f = m.headingGeojson.features[0];
    expect(f.properties?.icon).toBe(AIS_DISGUISED_ICON_ID);
    expect(f.properties?.rotate).toBe(10);
    expect(f.properties?.opacity).toBe(1);
    // 느낌표는 같은 배(index)를 가리키되 회전하지 않아 남쪽으로 가도 뒤집히지 않는다
    expect(m.aspectGeojson.features).toHaveLength(1);
    const mark = m.aspectGeojson.features[0];
    expect(mark.properties?.icon).toBe(AIS_DISGUISED_MARK_ICON_ID);
    expect(mark.properties?.rotate).toBe(0);
    expect(mark.properties?.index).toBe(f.properties?.index);
    expect(mark.properties?.tag).toBe("");
  });

  it("위장선은 저속·정박 중에도 침로를 유지한다", () => {
    const m = buildAisSymbolModel(
      [vessel({ disguised: true, courseOverGround: 215, speedOverGround: 0 })],
      0,
    );
    expect(m.headingGeojson.features[0].properties?.rotate).toBe(215);
  });

  it("위장선 침로를 모르면 -20° 기울이고 반투명", () => {
    const m = buildAisSymbolModel(
      [vessel({ disguised: true, courseOverGround: null, trueHeading: null })],
      0,
    );
    const f = m.headingGeojson.features[0].properties;
    expect(f?.icon).toBe(AIS_DISGUISED_ICON_ID);
    expect(f?.rotate).toBe(-20);
    expect(f?.opacity).toBe(0.78);
  });

  it("저속 군함도 aspect 침로는 유지된다 (allowStationaryHeading)", () => {
    const m = buildAisSymbolModel(
      [
        vessel({
          category: "military",
          militaryKind: "frigate",
          courseOverGround: 300,
          speedOverGround: 0,
        }),
      ],
      0,
    );
    expect(m.aspectGeojson.features[0].properties?.opacity).toBe(1);
  });

  it("aspect 침로가 진짜로 없으면(courseOverGround/trueHeading 둘 다 null) 반투명", () => {
    const m = buildAisSymbolModel(
      [
        vessel({
          category: "military",
          militaryKind: "frigate",
          courseOverGround: null,
          trueHeading: null,
        }),
      ],
      0,
    );
    expect(m.aspectGeojson.features[0].properties?.opacity).toBe(0.72);
  });

  it("index는 heading·aspect 두 레이어가 공유하는 items 배열을 가리킨다", () => {
    const m = buildAisSymbolModel(
      [
        vessel({ mmsi: "a" }), // heading (commercial)
        vessel({ mmsi: "b", category: "military", militaryKind: "destroyer" }), // aspect
        vessel({ mmsi: "c", disguised: true }), // heading (disguised)
      ],
      0,
    );
    expect(m.items.map((v) => v.mmsi)).toEqual(["a", "b", "c"]);
    const headingIdx = m.headingGeojson.features.map((f) => Number(f.properties?.index));
    const aspectIdx = m.aspectGeojson.features.map((f) => Number(f.properties?.index));
    expect(headingIdx.sort()).toEqual([0, 2]);
    expect(aspectIdx.sort()).toEqual([1, 2]); // 2 = 위장선 느낌표(회전 없는 레이어)
    for (const idx of [...headingIdx, ...aspectIdx]) {
      expect(m.items[idx]).toBeDefined();
    }
  });

  it("좌표가 유효하지 않으면 버리고 index 연속성을 유지한다", () => {
    const m = buildAisSymbolModel(
      [vessel({ mmsi: "bad", lat: Number.NaN }), vessel({ mmsi: "good" })],
      0,
    );
    expect(m.headingGeojson.features).toHaveLength(1);
    expect(m.items).toHaveLength(1);
    expect(m.headingGeojson.features[0].properties?.index).toBe(0);
    expect(m.items[0].mmsi).toBe("good");
  });

  it("geometry는 [lng, lat] 순서", () => {
    const m = buildAisSymbolModel([vessel({ lat: 37.5, lng: 127.0 })], 0);
    expect((m.headingGeojson.features[0].geometry as GeoJSON.Point).coordinates).toEqual([
      127.0, 37.5,
    ]);
  });

  it("properties는 index/icon/rotate/opacity + selection 메타를 담는다", () => {
    const m = buildAisSymbolModel([vessel()], 0);
    expect(Object.keys(m.headingGeojson.features[0].properties ?? {}).sort()).toEqual([
      "icon",
      "incident",
      "index",
      "opacity",
      "rotate",
      "scale",
      "selected",
      "tag",
    ]);
  });
});

describe("aisSymbolBearingBucket", () => {
  it("5° 단위로 반올림한다", () => {
    expect(aisSymbolBearingBucket(0)).toBe(0);
    expect(aisSymbolBearingBucket(2)).toBe(0);
    expect(aisSymbolBearingBucket(3)).toBe(5);
    expect(aisSymbolBearingBucket(178)).toBe(180);
  });

  it("음수·360 이상도 0~360 범위로 정규화한다", () => {
    expect(aisSymbolBearingBucket(-10)).toBe(350);
    expect(aisSymbolBearingBucket(370)).toBe(10);
  });
});

describe("incident 표시", () => {
  it("사건 선박은 크게·불투명, 나머지는 흐려진다", () => {
    const m = buildAisSymbolModel(
      [vessel({ mmsi: "a" }), { ...vessel({ mmsi: "b" }), incident: 1 }, { ...vessel({ mmsi: "c" }), incident: 2 }],
      0,
    );
    const by = (i: number) => m.headingGeojson.features[i].properties!;
    expect(by(0).opacity).toBe(0.5);
    expect(by(0).incident).toBe(0);
    expect(by(1).scale).toBeGreaterThan(by(2).scale as number);
    expect(by(1).opacity).toBe(1);
    expect(by(2).incident).toBe(2);
  });
  it("사건 선박이 없으면 흐리게 하지 않는다", () => {
    const m = buildAisSymbolModel([vessel({ mmsi: "a" })], 0);
    expect(m.headingGeojson.features[0].properties?.opacity).toBe(1);
  });
});


describe("aisSymbolBearingFor — AIS 레이어가 꺼져 있으면 방위 의존 값이 0으로 고정된다", () => {
  it("선박이 0척이면 방위가 5°씩 돌아도 의존 값이 0이다", () => {
    expect(aisSymbolBearingFor([], 0)).toBe(0);
    expect(aisSymbolBearingFor([], 45)).toBe(0);
    expect(aisSymbolBearingFor([], 270)).toBe(0);
  });

  it("선박이 있으면 5° 양자화한 방위를 그대로 돌려준다", () => {
    expect(aisSymbolBearingFor([vessel()], 47)).toBe(aisSymbolBearingBucket(47));
    expect(aisSymbolBearingFor([vessel()], 183)).toBe(aisSymbolBearingBucket(183));
    expect(aisSymbolBearingFor([vessel()], 183)).not.toBe(0);
  });

  it("빈 모델은 모듈 상수 하나를 돌려주고 features가 비어 있다", () => {
    expect(EMPTY_AIS_SYMBOL_MODEL.headingGeojson.features).toEqual([]);
    expect(EMPTY_AIS_SYMBOL_MODEL.aspectGeojson.features).toEqual([]);
    expect(EMPTY_AIS_SYMBOL_MODEL.items).toEqual([]);
    expect(buildAisSymbolModel([], 0)).toBe(EMPTY_AIS_SYMBOL_MODEL);
    expect(buildAisSymbolModel([], 90)).toBe(EMPTY_AIS_SYMBOL_MODEL);
  });
});
