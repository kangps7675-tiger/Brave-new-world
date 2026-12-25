import { describe, expect, it } from "vitest";
import type { LaunchHazardPrecursor } from "./globalMissileWatch";
import {
  LAUNCH_HAZARD_DISCLAIMER,
  buildLaunchHazardZones,
  findLaunchHazardZone,
  isLaunchHazardPath,
  launchHazardAuthority,
  launchHazardCardTitle,
  launchHazardGeometryLabel,
  launchHazardHoverRows,
  launchHazardWindowLabel,
  launchHazardZonesToPaths,
  parseLaunchHazardsApiPayload,
  shapesFromLaunchText,
} from "./launchHazardZones";
import { buildLaunchHazardBriefingContent } from "./navareaSecurity";
import type { NavareaFeaturePoint } from "./navareaHatch";

function navFeature(partial: Partial<NavareaFeaturePoint> & { id: string }): NavareaFeaturePoint {
  return {
    region: "XI",
    source: "jhod",
    date: "2026-12-20T01:00:00Z",
    areaHint: "EAST CHINA SEA",
    description: "",
    geometryType: "Point",
    radiusNm: null,
    lat: null,
    lng: null,
    geometry: { type: "Point", coordinates: [125, 30] },
    ...partial,
  };
}

function precursor(partial: Partial<LaunchHazardPrecursor> & { id: string }): LaunchHazardPrecursor {
  return {
    source: "navarea",
    kind: "ballistic",
    labelKo: "NAVAREA XI 탄도미사일 위험구역",
    labelEn: "NAVAREA XI Ballistic missile hazard area",
    region: "XI",
    lat: null,
    lng: null,
    text: "",
    windowFrom: null,
    windowTo: null,
    sourceKey: "jhod",
    sourceUrl: null,
    geometry: null,
    geometryType: null,
    radiusNm: null,
    ...partial,
  };
}

const POLY_TEXT =
  "EAST CHINA SEA. BALLISTIC MISSILE TEST FIRING IN AREA BOUNDED BY 30-00.0N 125-00.0E, 31-00.0N 126-00.0E, 30-00.0N 126-00.0E.";

describe("launchHazardZones — 실제 도형만 그린다(가짜 도형 금지)", () => {
  it("원문 'AREA BOUNDED BY' 꼭짓점 → 실제 폴리곤", () => {
    const desc = `${POLY_TEXT} IN FORCE UNTIL FURTHER NOTICE.`;
    const features = [
      navFeature({
        id: "XI-26-0601",
        description: desc,
        lat: 30.6,
        lng: 125.5,
        geometry: { type: "Point", coordinates: [125.5, 30.6] },
      }),
    ];
    const zones = buildLaunchHazardZones(
      [precursor({ id: "XI-26-0601", text: desc, windowFrom: "2026-12-20T01:00:00Z" })],
      features,
    );
    expect(zones).toHaveLength(1);
    const z = zones[0]!;
    expect(z.geometryType).toBe("polygon");
    expect(z.shapeSource).toBe("text-vertices");
    expect(z.radiusNm).toBeNull();
    expect(z.shapes).toHaveLength(1);
    const shape = z.shapes[0]!;
    expect(shape.type).toBe("polygon");
    if (shape.type === "polygon") {
      expect(shape.ring).toHaveLength(4);
      expect(shape.ring[0]).toEqual(shape.ring[3]);
    }
    expect(z.warningDate).toBe("2026-12-20T01:00:00Z");
    // 발효 시각을 원문에서 못 읽으면 지어내지 않는다
    expect(z.windowFrom).toBeNull();
    expect(z.windowTo).toBeNull();

    const paths = launchHazardZonesToPaths(zones);
    expect(paths.length).toBeGreaterThan(2);
    const boundary = paths.filter((p) => p.meta?.launchHazardBoundary === 1);
    expect(boundary.length).toBe(1);
    expect(boundary[0]!.meta?.launchHazardId).toBe("XI-26-0601");
    const hatch = paths.filter((p) => p.kind === "conflict-hatch");
    expect(hatch.length).toBeGreaterThan(0);
    expect(hatch.every((p) => p.meta?.launchHazardId === "XI-26-0601")).toBe(true);
    expect(isLaunchHazardPath(boundary[0]!)).toBe(true);
    expect(isLaunchHazardPath({ id: "dispute-zone-other", meta: {} })).toBe(false);
    expect(findLaunchHazardZone(zones, boundary[0]!)).toBe(zones[0]);
  });

  it("원문 'RADIUS OF 5 NM' → 그 반경의 원", () => {
    const desc = "BALLISTIC MISSILE FIRING IN AREA RADIUS OF 5 NM AROUND 35-00.0N 125-00.0E.";
    const features = [
      navFeature({
        id: "XI-26-0602",
        description: desc,
        lat: 35,
        lng: 125,
        geometry: { type: "Point", coordinates: [125, 35] },
      }),
    ];
    const zones = buildLaunchHazardZones(
      [precursor({ id: "XI-26-0602", text: desc, windowFrom: "2026-12-20T01:00:00Z" })],
      features,
    );
    const z = zones[0]!;
    expect(z.geometryType).toBe("circle");
    expect(z.radiusNm).toBe(5);
    expect(z.shapes[0]).toMatchObject({ type: "circle", lat: 35, lng: 125, radiusNm: 5 });
    expect(launchHazardGeometryLabel(z, "ko")).toBe("원 · 반경 5 NM");
    expect(launchHazardGeometryLabel(z, "en")).toBe("Circle · 5 NM radius");
  });

  it("좌표만 있고 반경이 없으면 점 표식만 — 도형을 지어내지 않는다", () => {
    const desc = "BALLISTIC MISSILE FIRING IN 35-00.0N 125-00.0E.";
    const features = [
      navFeature({
        id: "XI-26-0603",
        description: desc,
        lat: 35,
        lng: 125,
        geometry: { type: "Point", coordinates: [125, 35] },
      }),
    ];
    const zones = buildLaunchHazardZones(
      [precursor({ id: "XI-26-0603", text: desc, windowFrom: "2026-12-20T01:00:00Z" })],
      features,
    );
    const z = zones[0]!;
    expect(z.geometryType).toBe("point");
    expect(z.shapes).toEqual([{ type: "point", lat: 35, lng: 125 }]);
    expect(launchHazardGeometryLabel(z, "ko")).toBe("점 위치만 (반경 미기재)");
    expect(launchHazardGeometryLabel(z, "en")).toBe("Point only (no radius stated)");

    const paths = launchHazardZonesToPaths(zones);
    // 십자 표식 두 선분만 — 폴리곤·빗금 없음
    expect(paths).toHaveLength(2);
    expect(paths.every((p) => p.meta?.launchHazardPoint === 1)).toBe(true);
    expect(paths.some((p) => p.kind === "conflict-hatch")).toBe(false);
  });

  it("좌표가 전혀 없으면 아무것도 그리지 않는다(geometryType none)", () => {
    const z = buildLaunchHazardZones(
      [
        precursor({
          id: "XI-26-0604",
          text: "BALLISTIC MISSILE LAUNCH HAZARD. SEE CHART.",
          sourceUrl: "https://www1.kaiho.mlit.go.jp/TUHO/keiho/navarea11_en.html",
        }),
      ],
      [],
    )[0]!;
    expect(z.geometryType).toBe("none");
    expect(z.shapes).toEqual([]);
    expect(z.shapeSource).toBe("none");
    expect(launchHazardZonesToPaths([z])).toEqual([]);
    expect(launchHazardGeometryLabel(z, "ko")).toBe("좌표 없음");
  });

  it("원문에 도형 문구가 없으면 저장된 실제 지오메트리로 넘어간다", () => {
    const features = [
      navFeature({
        id: "IV-26-0701",
        region: "IV",
        source: "nga",
        description: "BALLISTIC MISSILE HAZARD AREA",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [125, 30],
              [126, 30],
              [126, 31],
              [125, 30],
            ],
          ],
        },
        lat: 30.3,
        lng: 125.3,
      }),
    ];
    const z = buildLaunchHazardZones(
      [
        precursor({
          id: "IV-26-0701",
          region: "IV",
          sourceKey: "nga",
          text: "BALLISTIC MISSILE HAZARD AREA",
        }),
      ],
      features,
    )[0]!;
    expect(z.geometryType).toBe("polygon");
    expect(z.shapeSource).toBe("geometry");
    expect(z.shapes[0]!.type).toBe("polygon");
  });

  it("`#N.M` 꼭짓점으로 쪼개진 같은 경보는 기본 id 하나로 합친다", () => {
    const features = [
      navFeature({
        id: "IV-26-0700#0.0",
        region: "IV",
        source: "nga",
        description: "BALLISTIC MISSILE TEST FIRING AREA",
        lat: 30,
        lng: 125,
        geometry: { type: "Point", coordinates: [125, 30] },
      }),
      navFeature({
        id: "IV-26-0700#0.1",
        region: "IV",
        source: "nga",
        description: "BALLISTIC MISSILE TEST FIRING AREA",
        lat: 31,
        lng: 126,
        geometry: { type: "Point", coordinates: [126, 31] },
      }),
    ];
    const zones = buildLaunchHazardZones(
      [
        precursor({ id: "IV-26-0700#0.0", region: "IV", sourceKey: "nga", lat: 30, lng: 125 }),
        precursor({ id: "IV-26-0700#0.1", region: "IV", sourceKey: "nga", lat: 31, lng: 126 }),
      ],
      features,
    );
    expect(zones).toHaveLength(1);
    expect(zones[0]!.id).toBe("IV-26-0700");
    // 꼭짓점 점 두 개를 점 표식 두 개로 뿌리지 않는다 — 한 점 표식만
    expect(zones[0]!.shapes).toHaveLength(1);
    expect(zones[0]!.geometryType).toBe("point");
  });

  it("'A. … B. …' 여러 구역은 각각 실제 폴리곤으로 읽는다", () => {
    const text =
      "SULU SEA. SPACE DEBRIS. AREAS BOUNDED BY A. 09-16.8N 118-59.4E 09-24.0N 119-09.0E 09-06.0N 119-22.2E 08-59.4N 119-12.6E. B. 09-16.2N 118-57.0E 09-28.2N 119-12.6E 08-57.0N 119-36.0E 08-45.0N 119-19.8E.";
    const { shapes } = shapesFromLaunchText(text);
    expect(shapes).toHaveLength(2);
    expect(shapes.every((s) => s.type === "polygon")).toBe(true);
    const z = buildLaunchHazardZones(
      [precursor({ id: "XI-26-0548", kind: "launch-hazard", text, region: "XI" })],
      [],
    )[0]!;
    expect(z.geometryType).toBe("multipolygon");
    expect(launchHazardGeometryLabel(z, "ko")).toBe("구역(폴리곤) 2곳");
  });
});

describe("launchHazardZones — NOTAM · 중국 MSA", () => {
  it("NOTAM 발효/만료 시각과 실제 TFR 폴리곤을 그대로 쓴다", () => {
    const p = precursor({
      id: "faa-tfr-6-1403",
      source: "notam",
      sourceKey: "faa-tfr",
      region: "SPACE",
      kind: "space-launch",
      text: "Space launch TFR",
      lat: 28.4,
      lng: -80.6,
      windowFrom: "2026-12-25T00:00:00Z",
      windowTo: "2026-12-26T00:00:00Z",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-81, 28],
            [-80, 28],
            [-80, 29],
            [-81, 28],
          ],
        ],
      },
      sourceUrl: "https://tfr.faa.gov/save_pages/detail_6_1403.html",
    });
    const z = buildLaunchHazardZones([p], [])[0]!;
    expect(z.geometryType).toBe("polygon");
    expect(z.radiusNm).toBeNull();
    expect(launchHazardWindowLabel(z, "en")).toBe("2026-12-25 00:00Z ~ 2026-12-26 00:00Z");
    expect(launchHazardAuthority(z, "en")).toBe("FAA TFR (NOTAM)");
    expect(launchHazardCardTitle(z, "ko")).toBe("낙하 위험구역 · FAA TFR");
    expect(z.sourceUrl).toBe("https://tfr.faa.gov/save_pages/detail_6_1403.html");
  });

  it("NOTAM 점 + 반경 → 원, 반경 없는 점 → 점", () => {
    const base = precursor({ id: "faa-tfr-6-1404", source: "notam", sourceKey: "faa-tfr" });
    const withRadius = buildLaunchHazardZones(
      [
        {
          ...base,
          lat: 10,
          lng: 20,
          radiusNm: 5,
          geometry: { type: "Point", coordinates: [20, 10] },
        },
      ],
      [],
    )[0]!;
    expect(withRadius.geometryType).toBe("circle");
    expect(withRadius.radiusNm).toBe(5);

    const pointOnly = buildLaunchHazardZones(
      [{ ...base, lat: 10, lng: 20, geometry: { type: "Point", coordinates: [20, 10] } }],
      [],
    )[0]!;
    expect(pointOnly.geometryType).toBe("point");
    expect(pointOnly.radiusNm).toBeNull();
  });

  it("중국 해사국 공고 — 원형 반경 5.4 NM · 중국 해사국 기관명 · 발효 시각", () => {
    const desc =
      "HN274/26 SOUTH CHINA SEA .ROCKET FIRING IN AREA WITHIN 5.4 SEA MILES RADIUS OF 19-36.00N 110-55.80E FROM 2340 UTC TO 0140 UTC DAILY FROM 20 TO 22 DEC. ENTERING PROHIBITED. HAINAN MSA CHINA.";
    const features = [
      navFeature({
        id: "CN-26-HN274",
        region: "CN",
        source: "msa",
        date: "2026-12-20T12:00:00Z",
        areaHint: "SOUTH CHINA SEA",
        description: desc,
        radiusNm: 5.4,
        lat: 19.6,
        lng: 110.93,
        geometryType: "Point",
        geometry: { type: "Point", coordinates: [110.93, 19.6] },
      }),
    ];
    const zones = buildLaunchHazardZones(
      [
        precursor({
          id: "CN-26-HN274",
          region: "CN",
          sourceKey: "msa",
          sourceUrl: "https://www.msa.gov.cn/",
          kind: "ballistic",
          text: desc,
          windowFrom: "2026-12-20T12:00:00Z",
          lat: 19.6,
          lng: 110.93,
          radiusNm: 5.4,
        }),
      ],
      features,
    );
    const z = zones[0]!;
    expect(z.geometryType).toBe("circle");
    expect(z.radiusNm).toBe(5.4);
    expect(launchHazardAuthority(z, "ko")).toBe("중국 해사국 · 하이난 해사국");
    expect(launchHazardCardTitle(z, "ko")).toBe("낙하 위험구역 · 중국 해사국");
    expect(z.windowFrom).toBe("2026-12-20T23:40:00Z");
    expect(z.windowTo).toBe("2026-12-23T01:40:00Z");
    expect(launchHazardWindowLabel(z, "ko")).toBe(
      "2026-12-20 23:40Z ~ 2026-12-23 01:40Z",
    );
  });
});

describe("launchHazardZones — 호버 카드 · 클릭 브리프(KO/EN)", () => {
  const desc = POLY_TEXT;
  const zone = buildLaunchHazardZones(
    [
      precursor({
        id: "XI-26-0601",
        text: desc,
        windowFrom: "2026-12-20T01:00:00Z",
        sourceUrl: "https://www1.kaiho.mlit.go.jp/TUHO/keiho/navarea11_en.html",
      }),
    ],
    [navFeature({ id: "XI-26-0601", description: desc, lat: 30.6, lng: 125.5 })],
  )[0]!;

  it("제목 — '낙하 위험구역 · {기관/구역}' / 'Impact / Hazard Zone · {Source/Region}'", () => {
    expect(launchHazardCardTitle(zone, "ko")).toBe("낙하 위험구역 · NAVAREA XI");
    expect(launchHazardCardTitle(zone, "en")).toBe("Impact / Hazard Zone · NAVAREA XI");
  });

  it("사실 행 — 기관 · 경보 번호 · 시각 · 도형 · 원문", () => {
    const ko = launchHazardHoverRows(zone, "ko");
    expect(ko.map((r) => r.label)).toEqual(["기관", "경보", "시각", "형태", "원문"]);
    expect(ko[0]!.value).toContain("JHOD");
    expect(ko[0]!.value).toContain("NAVAREA XI");
    expect(ko[1]!.value).toBe("XI-26-0601");
    expect(ko[2]!.value).toBe("발행 2026-12-20 01:00Z");
    expect(ko[3]!.value).toBe("구역(폴리곤)");
    expect(ko[4]!.value).toContain("BALLISTIC MISSILE TEST FIRING");

    const en = launchHazardHoverRows(zone, "en");
    expect(en.map((r) => r.label)).toEqual(["Src", "ID", "Time", "Shape", "Text"]);
    expect(en[0]!.value).toBe("JHOD (NAVAREA XI)");
    expect(en[2]!.value).toBe("Issued 2026-12-20 01:00Z");
  });

  it("날짜를 못 읽으면 '공식 원문 확인' — 날짜를 지어내지 않는다", () => {
    const noDate = buildLaunchHazardZones(
      [precursor({ id: "XI-26-0999", text: "BALLISTIC MISSILE FIRING AREA", lat: 30, lng: 125 })],
      [],
    )[0]!;
    expect(noDate.warningDate).toBeNull();
    expect(launchHazardWindowLabel(noDate, "ko")).toBe("공식 원문 확인");
    expect(launchHazardWindowLabel(noDate, "en")).toBe("Check official notice");
  });

  it("클릭 브리프 — 기관·번호·시각·도형·원문 + 고정 면책 문구", () => {
    const briefKo = buildLaunchHazardBriefingContent(zone, "ko");
    expect(briefKo).not.toBeNull();
    expect(briefKo!.title).toBe("낙하 위험구역 · NAVAREA XI");
    expect(briefKo!.kind).toBe("missile");
    expect(briefKo!.featureId).toBe("XI-26-0601");
    // 브리프 중심은 실제 폴리곤 꼭짓점 평균
    expect(briefKo!.lat).toBeCloseTo(91 / 3, 3);
    expect(briefKo!.lng).toBeCloseTo(377 / 3, 3);
    const allKo = briefKo!.paragraphs.join("\n");
    expect(allKo).toContain("JHOD");
    expect(allKo).toContain("XI-26-0601");
    expect(allKo).toContain("구역(폴리곤)");
    expect(allKo).toContain(LAUNCH_HAZARD_DISCLAIMER.ko);

    const briefEn = buildLaunchHazardBriefingContent(zone, "en")!;
    const allEn = briefEn.paragraphs.join("\n");
    expect(briefEn.title).toBe("Impact / Hazard Zone · NAVAREA XI");
    expect(allEn).toContain("JHOD (NAVAREA XI)");
    expect(allEn).toContain(LAUNCH_HAZARD_DISCLAIMER.en);
  });

  it("좌표가 없는 구역은 브리프를 열지 않는다", () => {
    const noCoords = buildLaunchHazardZones(
      [precursor({ id: "XI-26-0998", text: "BALLISTIC MISSILE HAZARD" })],
      [],
    )[0]!;
    expect(buildLaunchHazardBriefingContent(noCoords, "ko")).toBeNull();
  });
});

describe("parseLaunchHazardsApiPayload", () => {
  it("유효한 launchHazards 항목만 남기고 geometry·sourceKey·반경을 보존한다", () => {
    const input = [
      {
        id: "XI-26-0539",
        source: "navarea",
        kind: "space-launch",
        labelKo: "NAVAREA XI 발사체 · 우주발사 위험구역",
        labelEn: "NAVAREA XI Launch vehicle / space launch hazard area",
        region: "XI",
        lat: 35,
        lng: 125,
        text: "SPACE LAUNCH OPERATIONS IN AREA BOUNDED BY ...",
        windowFrom: "2026-12-20T01:00:00Z",
        windowTo: null,
        sourceKey: "jhod",
        sourceUrl: "https://www1.kaiho.mlit.go.jp/TUHO/keiho/navarea11_en.html",
        geometry: { type: "Polygon", coordinates: [[[125, 30], [126, 30], [126, 31], [125, 30]]] },
        geometryType: "Polygon",
        radiusNm: 10,
      },
      { id: "", source: "navarea", kind: "ballistic" },
      { id: "x", source: "unknown", kind: "ballistic" },
      { id: "y", source: "navarea", kind: "weird" },
      null,
      "nope",
    ];
    const out = parseLaunchHazardsApiPayload(input);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      id: "XI-26-0539",
      source: "navarea",
      kind: "space-launch",
      sourceKey: "jhod",
      radiusNm: 10,
      geometryType: "Polygon",
    });
    expect(out[0]!.geometry?.type).toBe("Polygon");
    // 배열이 아니면 빈 배열(스텁 응답 등)
    expect(parseLaunchHazardsApiPayload(undefined)).toEqual([]);
    expect(parseLaunchHazardsApiPayload({ launchHazards: [] })).toEqual([]);
  });
});
