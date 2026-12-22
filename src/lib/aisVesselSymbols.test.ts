import { afterEach, describe, expect, it, vi } from "vitest";
import type { AisVessel } from "@/data/geoTypes";
import {
  SURFACE_COMBATANT_TACTICAL_HULL,
  SURFACE_COMBATANT_TACTICAL_SIZE,
} from "@/data/surfaceCombatantSilhouette";
import {
  aisGenericIconId,
  aisSymbolBearingBucket,
  aisSymbolBearingFor,
  EMPTY_AIS_SYMBOL_MODEL,
  AIS_CARRIER_ICON_ID,
  AIS_DISGUISED_ICON_ID,
  AIS_DISGUISED_MARK_ICON_ID,
  AIS_SUBMARINE_ICON_ID,
  AIS_SURFACE_COMBATANT_ICON_ID,
  AIS_SURFACE_COMBATANT_NO_HEADING_ICON_ID,
  buildAisSymbolModel,
  ensureAisSymbolImages,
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

  it("구축함 등 수상전투함은 heading 레이어 — B안 전술 화살표형을 실제 침로(200°)만큼 회전", () => {
    const m = buildAisSymbolModel(
      [vessel({ category: "military", militaryKind: "destroyer", courseOverGround: 200 })],
      0,
    );
    expect(m.headingGeojson.features).toHaveLength(1);
    expect(m.aspectGeojson.features).toHaveLength(0);
    const f = m.headingGeojson.features[0].properties;
    expect(f?.icon).toBe(AIS_SURFACE_COMBATANT_ICON_ID);
    expect(f?.rotate).toBe(200);
    expect(f?.opacity).toBe(1);
  });

  it("수상전투함 침로는 카메라 방위가 아니라 배의 침로를 따른다 — 방위를 돌려도 rotate가 그대로", () => {
    const a = buildAisSymbolModel(
      [vessel({ category: "military", militaryKind: "cruiser", courseOverGround: 75 })],
      0,
    );
    const b = buildAisSymbolModel(
      [vessel({ category: "military", militaryKind: "cruiser", courseOverGround: 75 })],
      120,
    );
    expect(a.headingGeojson.features[0].properties?.rotate).toBe(75);
    expect(b.headingGeojson.features[0].properties?.rotate).toBe(75);
  });

  it("수상전투함은 trueHeading만 있어도 그 침로로 회전한다", () => {
    const m = buildAisSymbolModel(
      [
        vessel({
          category: "military",
          militaryKind: "corvette",
          courseOverGround: null,
          trueHeading: 135,
        }),
      ],
      0,
    );
    const f = m.headingGeojson.features[0].properties;
    expect(f?.icon).toBe(AIS_SURFACE_COMBATANT_ICON_ID);
    expect(f?.rotate).toBe(135);
  });

  it("일반/국적 미상 AIS 잠수함(비-미중러 포함)은 지구본 symbol 마커에서 제외된다", () => {
    const m = buildAisSymbolModel(
      [
        vessel({
          mmsi: "431000001",
          shipName: "JS TAIGEI SUBMARINE", // 일본 AIS 잠수함
          category: "military",
          militaryKind: "submarine",
          courseOverGround: 10,
        }),
        vessel({
          mmsi: "440000002",
          shipName: "ROKS SUBMARINE",
          category: "military",
          militaryKind: "submarine",
        }),
        vessel({
          mmsi: "367000014",
          shipName: "USS DEMO SUBMARINE SSN", // AIS로 올라온 미 잠수함도 72h 공개 확인 레이어가 아니다
          category: "military",
          militaryKind: "submarine",
          courseOverGround: 270,
        }),
      ],
      0,
    );
    expect(m.headingGeojson.features).toHaveLength(0);
    expect(m.aspectGeojson.features).toHaveLength(0);
    expect(m.items).toHaveLength(0);
  });

  it("잠수함을 제외해도 나머지 선박의 index 연속성은 유지된다", () => {
    const m = buildAisSymbolModel(
      [
        vessel({ mmsi: "a" }),
        vessel({
          mmsi: "sub",
          shipName: "HMS ASTUTE SUBMARINE",
          category: "military",
          militaryKind: "submarine",
          courseOverGround: 30,
        }),
        vessel({ mmsi: "b", category: "military", militaryKind: "destroyer", courseOverGround: 200 }),
      ],
      0,
    );
    expect(m.headingGeojson.features).toHaveLength(2);
    expect(m.items.map((v) => v.mmsi)).toEqual(["a", "b"]);
    expect(m.headingGeojson.features.map((f) => f.properties?.index)).toEqual([0, 1]);
    expect(m.headingGeojson.features.map((f) => f.properties?.icon)).toEqual([
      aisGenericIconId("cargo"),
      AIS_SURFACE_COMBATANT_ICON_ID,
    ]);
  });

  it("사건에 걸린 AIS 잠수함도 지구본 마커에서 숨긴다", () => {
    const m = buildAisSymbolModel(
      [
        {
          ...vessel({
            mmsi: "sub-incident",
            category: "military",
            militaryKind: "submarine",
          }),
          incident: 1,
        },
      ],
      0,
    );
    expect(m.headingGeojson.features).toHaveLength(0);
    expect(m.aspectGeojson.features).toHaveLength(0);
    expect(m.items).toHaveLength(0);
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

  it("저속 군함도 침로를 유지한다 (allowStationaryHeading)", () => {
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
    const f = m.headingGeojson.features[0].properties;
    expect(f?.icon).toBe(AIS_SURFACE_COMBATANT_ICON_ID);
    expect(f?.rotate).toBe(300);
    expect(f?.opacity).toBe(1);
  });

  it("침로가 진짜로 없으면(COG/trueHeading 둘 다 null) 침로선 뺀 아이콘·-20°·반투명 — 방향을 지어내지 않는다", () => {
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
    const f = m.headingGeojson.features[0].properties;
    expect(f?.icon).toBe(AIS_SURFACE_COMBATANT_NO_HEADING_ICON_ID);
    expect(f?.rotate).toBe(-20);
    expect(f?.opacity).toBe(0.72);
  });

  it("침로는 있는데 360 이상이라 무효면 침로 미상으로 떨어진다", () => {
    const m = buildAisSymbolModel(
      [
        vessel({
          category: "military",
          militaryKind: "destroyer",
          courseOverGround: 400,
          trueHeading: null,
        }),
      ],
      0,
    );
    const f = m.headingGeojson.features[0].properties;
    expect(f?.icon).toBe(AIS_SURFACE_COMBATANT_NO_HEADING_ICON_ID);
    expect(f?.rotate).toBe(-20);
  });

  it("index는 heading·aspect 두 레이어가 공유하는 items 배열을 가리킨다", () => {
    const m = buildAisSymbolModel(
      [
        vessel({ mmsi: "a" }), // heading (commercial)
        vessel({ mmsi: "b", category: "military", militaryKind: "destroyer" }), // heading (수상전투함 B안)
        vessel({ mmsi: "c", disguised: true }), // heading (disguised) + aspect (느낌표)
      ],
      0,
    );
    expect(m.items.map((v) => v.mmsi)).toEqual(["a", "b", "c"]);
    const headingIdx = m.headingGeojson.features.map((f) => Number(f.properties?.index));
    const aspectIdx = m.aspectGeojson.features.map((f) => Number(f.properties?.index));
    expect(headingIdx.sort()).toEqual([0, 1, 2]);
    expect(aspectIdx.sort()).toEqual([2]); // 2 = 위장선 느낌표(회전 없는 레이어)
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


describe("aisSymbolBearingFor — 카메라 방위에 따라 바뀌는 AIS 표지가 없어 항상 0이다", () => {
  it("선박이 0척이면 방위가 5°씩 돌아도 의존 값이 0이다", () => {
    expect(aisSymbolBearingFor([], 0)).toBe(0);
    expect(aisSymbolBearingFor([], 45)).toBe(0);
    expect(aisSymbolBearingFor([], 270)).toBe(0);
  });

  it("선박이 있어도 방위가 돌아도 0 — 회전 중 GeoJSON 재빌드가 없다", () => {
    expect(aisSymbolBearingFor([vessel()], 47)).toBe(0);
    expect(aisSymbolBearingFor([vessel()], 183)).toBe(0);
    expect(
      aisSymbolBearingFor([vessel({ category: "military", militaryKind: "destroyer" })], 47),
    ).toBe(0);
  });

  it("빈 모델은 모듈 상수 하나를 돌려주고 features가 비어 있다", () => {
    expect(EMPTY_AIS_SYMBOL_MODEL.headingGeojson.features).toEqual([]);
    expect(EMPTY_AIS_SYMBOL_MODEL.aspectGeojson.features).toEqual([]);
    expect(EMPTY_AIS_SYMBOL_MODEL.items).toEqual([]);
    expect(buildAisSymbolModel([], 0)).toBe(EMPTY_AIS_SYMBOL_MODEL);
    expect(buildAisSymbolModel([], 90)).toBe(EMPTY_AIS_SYMBOL_MODEL);
  });
});

describe("ensureAisSymbolImages — B안 전술 화살표형 아이콘 등록", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("수상전투함 아이콘 2종(침로 있음·미상)을 36×36 박스 그대로, 2배(72×72)·pixelRatio 2로 굽는다", async () => {
    const loaded: { svg: string; width: number; height: number }[] = [];
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
      }
      set src(value: string) {
        const svg = decodeURIComponent(value.replace(/^data:image\/svg\+xml;charset=utf-8,/, ""));
        loaded.push({ svg, width: this.width, height: this.height });
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", FakeImage);

    const images = new Map<string, { pixelRatio?: number }>();
    const map = {
      hasImage: (id: string) => images.has(id),
      addImage: (id: string, _image: unknown, options?: { pixelRatio?: number }) => {
        images.set(id, options ?? {});
      },
    };
    await ensureAisSymbolImages(map);

    // 예전 E/W 옆모습 아이콘 2종은 더 이상 등록하지 않는다
    expect(images.has("ais-surface-e-ink3")).toBe(false);
    expect(images.has("ais-surface-w-ink3")).toBe(false);
    expect(images.has(AIS_SURFACE_COMBATANT_ICON_ID)).toBe(true);
    expect(images.has(AIS_SURFACE_COMBATANT_NO_HEADING_ICON_ID)).toBe(true);
    // 잠수함 아이콘 등록은 유지한다 — 지구본 마커에서만 숨기고 submarineSideIconSvg 유틸은 보존
    expect(images.has(AIS_SUBMARINE_ICON_ID)).toBe(true);
    expect(SURFACE_COMBATANT_TACTICAL_SIZE).toEqual({ width: 36, height: 36 });
    expect(images.get(AIS_SURFACE_COMBATANT_ICON_ID)?.pixelRatio).toBe(2);
    expect(images.get(AIS_SURFACE_COMBATANT_NO_HEADING_ICON_ID)?.pixelRatio).toBe(2);

    // 승인 시안 B안 기하 — 64×64 viewBox·화살촉 헐·크림슨 링, 2배(72×72)로 로드
    const tactical = loaded.filter((l) => l.svg.includes(SURFACE_COMBATANT_TACTICAL_HULL));
    expect(tactical).toHaveLength(2);
    for (const icon of tactical) {
      // 원본 이미지는 2배(72×72)로 로드하고 pixelRatio 2로 올려 화면에는 36×36
      expect(icon.width).toBe(72);
      expect(icon.height).toBe(72);
      expect(icon.svg).toContain('width="36" height="36"');
      expect(icon.svg).toContain('viewBox="0 0 64 64"');
      expect(icon.svg).toContain('stroke="#ef4444"');
      expect(icon.svg).toContain('fill="#dbe4ee"');
      // 정적 SVG만 — 저사양에서도 부담되는 필터·애니메이션이 없다
      expect(icon.svg).not.toMatch(/filter|blur|animate|animation/i);
    }
    // 한 장은 침로선이 있고(침로 있음), 다른 한 장은 침로선을 뺐다(침로 미상)
    expect(tactical.filter((l) => l.svg.includes("<line "))).toHaveLength(1);
    expect(tactical.filter((l) => !l.svg.includes("<line "))).toHaveLength(1);

    // 두 번째 호출은 이미 있는 아이콘을 다시 굽지 않는다
    const calls: string[] = [];
    const map2 = {
      hasImage: (id: string) => images.has(id),
      addImage: (id: string) => {
        calls.push(id);
      },
    };
    await ensureAisSymbolImages(map2);
    expect(calls).toEqual([]);
  });
});
