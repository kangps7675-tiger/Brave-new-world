import { describe, expect, it } from "vitest";
import type { UsCarrier } from "@/data/usCarriers";
import { US_CARRIERS_SEED, US_CARRIER_STATUS_COLORS } from "@/data/usCarriers";
import {
  FOREIGN_CARRIER_CLASS_KIND_LABELS,
  FOREIGN_CARRIER_LOCATION_BADGE,
  FOREIGN_CARRIER_PALETTES,
  type ForeignCarrierCountry,
} from "@/data/foreignCarrierMeta";
import {
  FOREIGN_CARRIER_EXCLUDED_FLAGSHIPS,
  FOREIGN_CARRIERS_SEED,
  filterVisibleForeignCarriers,
  isForeignCarrier,
} from "@/data/foreignCarriers";
import {
  FOREIGN_CARRIER_DECK_SILHOUETTES,
  FOREIGN_DECK_VIEWBOX,
  KIROV_SIDE_RATIO,
  KIROV_SIDE_SILHOUETTE,
  KIROV_SIDE_VIEWBOX,
} from "@/data/foreignCarrierSilhouette";
import {
  CARRIER_HULL_OUTLINE_PATH,
  CARRIER_ISLAND_PATH,
  CARRIER_MARKER_ICON_SIZE,
  FORD_EMALS_PATHS,
  FORD_HULL_OUTLINE_PATH,
  FORD_ISLAND_PATH,
  US_CARRIER_FULL_LOAD,
  US_CARRIER_MARKER_SIZE,
  usCarrierDeckClass,
} from "@/data/usCarrierDeckSilhouette";
import {
  FOREIGN_CARRIER_DECK_SIZES,
  foreignCarrierIconSize,
  foreignCarrierIconSvg,
  kirovSideIconHeight,
} from "@/lib/foreignCarrierIcon";
import { carrierDeckIconSvg } from "@/lib/usCarrierDeckIcon";
import { buildForeignCarrierHoverCard } from "@/lib/foreignCarrierCard";
import { createUsCarrierBadge } from "@/lib/usCarrierMarkers";
import { buildNavalActivity } from "@/lib/maritime/navalActivity";

const COUNTRIES: ForeignCarrierCountry[] = ["CN", "RU", "GB", "FR", "IN", "JP"];

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe("주요국 다크/저채도 국가 팔레트 (사용자 확정값)", () => {
  it("6개국 색상이 확정값과 정확히 같다", () => {
    expect(FOREIGN_CARRIER_PALETTES.CN).toMatchObject({ fill: "#09090b", stroke: "#64748b" });
    expect(FOREIGN_CARRIER_PALETTES.RU).toMatchObject({ fill: "#6b111c", stroke: "#b53342" });
    expect(FOREIGN_CARRIER_PALETTES.GB).toMatchObject({ fill: "#1d3f5e", stroke: "#4e83b3" });
    expect(FOREIGN_CARRIER_PALETTES.FR).toMatchObject({ fill: "#4a2559", stroke: "#8c57a3" });
    expect(FOREIGN_CARRIER_PALETTES.IN).toMatchObject({ fill: "#5c3b1e", stroke: "#9e6e42" });
    expect(FOREIGN_CARRIER_PALETTES.JP).toMatchObject({ fill: "#284038", stroke: "#588274" });
  });

  it("국가마다 채움·테두리가 서로 다르고 중국만 진짜 검은색이다", () => {
    const fills = COUNTRIES.map((c) => FOREIGN_CARRIER_PALETTES[c].fill);
    const strokes = COUNTRIES.map((c) => FOREIGN_CARRIER_PALETTES[c].stroke);
    expect(new Set(fills).size).toBe(6);
    expect(new Set(strokes).size).toBe(6);
    expect(FOREIGN_CARRIER_PALETTES.CN.fill).toBe("#09090b");
    expect(relativeLuminance(FOREIGN_CARRIER_PALETTES.CN.fill)).toBeLessThan(0.01);
  });

  it("밝은 색·네온이 없다 — 채움은 모두 어둡고 테두리도 저채도", () => {
    for (const country of COUNTRIES) {
      const { fill, stroke } = FOREIGN_CARRIER_PALETTES[country];
      expect(relativeLuminance(fill)).toBeLessThan(0.08);
      expect(relativeLuminance(stroke)).toBeLessThan(0.3);
      // RGB 최댓값이 255 근처인 네온은 없다
      const [r, g, b] = hexToRgb(stroke);
      expect(Math.max(r, g, b)).toBeLessThan(200);
    }
  });

  it("미국은 이 팔레트에 없다 — 기존 US Navy 색·데이터 그대로", () => {
    expect(Object.keys(FOREIGN_CARRIER_PALETTES)).toEqual(COUNTRIES);
    expect(US_CARRIER_STATUS_COLORS).toEqual({
      deployed: "#dc2626",
      home: "#f59e0b",
      maintenance: "#6b7280",
    });
    expect(US_CARRIERS_SEED).toHaveLength(11);
    expect(US_CARRIERS_SEED.every((carrier) => carrier.foreign === undefined)).toBe(true);
    expect(US_CARRIERS_SEED.every((carrier) => !isForeignCarrier(carrier))).toBe(true);
  });
});

describe("외국 항모·키로프급 시드", () => {
  it("12척: 중국 3 · 러시아 2 · 영국 2 · 프랑스 1 · 인도 2 · 일본 2", () => {
    expect(FOREIGN_CARRIERS_SEED).toHaveLength(12);
    const byCountry = FOREIGN_CARRIERS_SEED.reduce<Record<string, number>>((acc, carrier) => {
      acc[carrier.foreign.country] = (acc[carrier.foreign.country] ?? 0) + 1;
      return acc;
    }, {});
    expect(byCountry).toEqual({ CN: 3, RU: 2, GB: 2, FR: 1, IN: 2, JP: 2 });
    expect(FOREIGN_CARRIERS_SEED.map((c) => c.hull)).toEqual([
      "CV-16",
      "CV-17",
      "CV-18",
      "080",
      "099",
      "R08",
      "R09",
      "R91",
      "R11",
      "R33",
      "DDH-183",
      "DDH-184",
    ]);
    expect(FOREIGN_CARRIERS_SEED.every(isForeignCarrier)).toBe(true);
  });

  it("모든 항목에 기준 시각(asOf)·근거 출처 URL·모항 기준 표기가 있다", () => {
    for (const carrier of FOREIGN_CARRIERS_SEED) {
      const f = carrier.foreign;
      expect(f.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(f.asOf))).toBe(false);
      expect(f.evidenceUrl.startsWith("https://")).toBe(true);
      expect(carrier.asOf).toBe(f.asOf);
      expect(carrier.evidenceUrl).toBe(f.evidenceUrl);
      expect(carrier.location.length).toBeGreaterThan(0);
      expect(f.locationEn.length).toBeGreaterThan(0);
      expect(f.nameKo.length).toBeGreaterThan(0);
      expect(f.nameEn.length).toBeGreaterThan(0);
      expect(f.statusLabelKo.length).toBeGreaterThan(0);
      expect(f.statusLabelEn.length).toBeGreaterThan(0);
      expect(FOREIGN_CARRIER_CLASS_KIND_LABELS[f.classKind]).toBeTruthy();
      expect(Number.isFinite(carrier.lat)).toBe(true);
      expect(Number.isFinite(carrier.lng)).toBe(true);
    }
    expect(FOREIGN_CARRIER_LOCATION_BADGE.ko).toBe("모항 기준 · 실시간 위치 아님");
  });

  it("함급 구분: 중국·영·프·인은 정규 항모, 일본은 경항모급, 러시아는 미사일순양함 기함", () => {
    const kinds = Object.fromEntries(
      FOREIGN_CARRIERS_SEED.map((c) => [c.hull, c.foreign.classKind]),
    );
    expect(kinds["CV-16"]).toBe("carrier");
    expect(kinds["R08"]).toBe("carrier");
    expect(kinds["R91"]).toBe("carrier");
    expect(kinds["R11"]).toBe("carrier");
    expect(kinds["DDH-183"]).toBe("light-carrier");
    expect(kinds["DDH-184"]).toBe("light-carrier");
    expect(kinds["080"]).toBe("cruiser-flagship");
    expect(kinds["099"]).toBe("cruiser-flagship");
    expect(FOREIGN_CARRIER_CLASS_KIND_LABELS["light-carrier"].ko).toBe("경항모급");
    expect(FOREIGN_CARRIER_CLASS_KIND_LABELS["cruiser-flagship"].ko).toBe(
      "핵추진 미사일순양함 기함",
    );
  });

  it("러시아 기함 마커는 키로프급 080·099 — 나히모프와 표트르 벨리키", () => {
    const ru = FOREIGN_CARRIERS_SEED.filter((c) => c.foreign.country === "RU");
    expect(ru.map((c) => c.hull)).toEqual(["080", "099"]);
    expect(ru.map((c) => c.name)).toEqual(["Admiral Nakhimov", "Pyotr Velikiy"]);
    expect(ru.every((c) => c.foreign.silhouette === "ru-kirov-side")).toBe(true);
    expect(ru[0].foreign.statusLabelKo).toContain("시운전");
    expect(ru[1].foreign.statusLabelKo).toContain("계류");
  });

  it("쿠즈네초프는 기함 마커에서 빼고 별도 기록만 남긴다(장기 수리·도크 대기)", () => {
    expect(
      FOREIGN_CARRIERS_SEED.some((c) => /kuznetsov/i.test(c.name) || c.hull === "063"),
    ).toBe(false);
    expect(FOREIGN_CARRIER_EXCLUDED_FLAGSHIPS).toHaveLength(1);
    expect(FOREIGN_CARRIER_EXCLUDED_FLAGSHIPS[0].name).toBe("Admiral Kuznetsov");
    expect(FOREIGN_CARRIER_EXCLUDED_FLAGSHIPS[0].statusLabelKo).toContain("장기 수리·도크 대기");
  });

  it("표시 규칙: 전체면 12척, 작전중만이면 0척 — 현재 공개 확인된 작전 배치 함정은 없다", () => {
    expect(filterVisibleForeignCarriers(FOREIGN_CARRIERS_SEED, true)).toHaveLength(12);
    // 모든 외국 함정은 모항·도크·개수 기준이다 — 바다 한가운데로 찍지 않는다
    expect(FOREIGN_CARRIERS_SEED.every((c) => c.status !== "deployed")).toBe(true);
    expect(filterVisibleForeignCarriers(FOREIGN_CARRIERS_SEED, false)).toHaveLength(0);
  });
});

describe("실루엣 — 탑다운 48×22 · 키로프급 옆모습 5.0:1", () => {
  it("탑다운 실루엣은 미군 항모와 같은 48×22 뷰박스를 쓴다", () => {
    expect(FOREIGN_DECK_VIEWBOX).toEqual(CARRIER_MARKER_ICON_SIZE);
    expect(FOREIGN_DECK_VIEWBOX).toEqual({ width: 48, height: 22 });
    for (const shape of Object.values(FOREIGN_CARRIER_DECK_SILHOUETTES)) {
      expect(shape.viewBox).toEqual({ width: 48, height: 22 });
      // 함체 외곽 좌표가 뷰박스 안에 있다
      const pairs = [...shape.hull.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(
        (m) => [Number(m[1]), Number(m[2])] as const,
      );
      expect(pairs.length).toBeGreaterThan(4);
      for (const [x, y] of pairs) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(48);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(22);
      }
    }
  });

  it("함급별 디테일: 영국 쌍아일랜드 · 인도 스키점프 · 일본 직선 덱 · 중국·프랑스 앵글드 덱", () => {
    expect(FOREIGN_CARRIER_DECK_SILHOUETTES["gb-twin-island"].islands).toHaveLength(2);
    expect(FOREIGN_CARRIER_DECK_SILHOUETTES["cn-angled-ski"].lines.some((d) => d.includes("17.2"))).toBe(true);
    expect(FOREIGN_CARRIER_DECK_SILHOUETTES["cn-angled-cat"].marks).toHaveLength(3);
    expect(FOREIGN_CARRIER_DECK_SILHOUETTES["fr-angled"].lines.length).toBeGreaterThanOrEqual(2);
    expect(FOREIGN_CARRIER_DECK_SILHOUETTES["in-ski-jump"].marks.length).toBeGreaterThan(0);
    expect(FOREIGN_CARRIER_DECK_SILHOUETTES["jp-flat-top"].marks).toHaveLength(0);
    for (const carrier of FOREIGN_CARRIERS_SEED) {
      if (carrier.foreign.silhouette === "ru-kirov-side") continue;
      expect(
        FOREIGN_CARRIER_DECK_SILHOUETTES[
          carrier.foreign.silhouette as keyof typeof FOREIGN_CARRIER_DECK_SILHOUETTES
        ],
      ).toBeTruthy();
    }
  });

  it("키로프급은 100×20 뷰박스로 전장:높이 = 5.0:1", () => {
    expect(KIROV_SIDE_VIEWBOX).toEqual({ width: 100, height: 20 });
    expect(KIROV_SIDE_RATIO).toBeCloseTo(5.0, 5);
    expect(KIROV_SIDE_VIEWBOX.width / KIROV_SIDE_VIEWBOX.height).toBeCloseTo(5.0, 5);
    // 마스트 꼭대기(y=0)부터 수면선(y=20)까지가 뷰박스 높이 전체를 쓰고, 함미 x=0 → 선수 끝 x=100
    expect(KIROV_SIDE_SILHOUETTE.hiLines.some((d) => d.includes("32.86,0.0"))).toBe(true);
    expect(KIROV_SIDE_SILHOUETTE.hiLines.some((d) => d.includes("32.86,1.43"))).toBe(true);
    expect(KIROV_SIDE_SILHOUETTE.hull).toContain("L 100.0,14.2");
    expect(KIROV_SIDE_SILHOUETTE.hull).toContain("L 91.73,20.0 Z");
    expect(KIROV_SIDE_SILHOUETTE.hull).toContain("L 0.0,17.32");
    expect(kirovSideIconHeight(72)).toBeCloseTo(14.4, 2);
    expect(kirovSideIconHeight(78)).toBeCloseTo(15.6, 2);
    expect(kirovSideIconHeight(72) / 72).toBeCloseTo(1 / 5, 5);
  });

  it("렌더 크기는 실측 만재배수량 등급: 49×22(8만) ~ 38×17(2.7만) · 미 항모 52×24 · 키로프 72×14.4", () => {
    // 8만 톤급 — 중국 푸젠 CV-18
    expect(foreignCarrierIconSize("cn-angled-cat", false)).toEqual({ width: 49, height: 22 });
    // 6.5만 톤급 — 중국 랴오닝 CV-16 · 산둥 CV-17 · 영국 R08 · R09
    expect(foreignCarrierIconSize("cn-angled-ski", false)).toEqual({ width: 46, height: 21 });
    expect(foreignCarrierIconSize("gb-twin-island", false)).toEqual({ width: 46, height: 21 });
    // 4~4.5만 톤급 — 프랑스 샤를 드 골 R91 · 인도 비크란트 R11 · 비크라마디티야 R33
    expect(foreignCarrierIconSize("fr-angled", false)).toEqual({ width: 42, height: 19 });
    expect(foreignCarrierIconSize("in-ski-jump", false)).toEqual({ width: 42, height: 19 });
    // 2.7~2.8만 톤급 — 일본 이즈모 DDH-183 · 가가 DDH-184
    expect(foreignCarrierIconSize("jp-flat-top", false)).toEqual({ width: 38, height: 17 });
    // 탑다운 크기는 상태(deployed)와 무관하게 고정 — 만재배수량 등급만 본다
    expect(foreignCarrierIconSize("cn-angled-ski", true)).toEqual({ width: 46, height: 21 });
    expect(FOREIGN_CARRIER_DECK_SIZES).toEqual({
      "cn-angled-cat": { width: 49, height: 22 },
      "cn-angled-ski": { width: 46, height: 21 },
      "gb-twin-island": { width: 46, height: 21 },
      "fr-angled": { width: 42, height: 19 },
      "in-ski-jump": { width: 42, height: 19 },
      "jp-flat-top": { width: 38, height: 17 },
    });
    // 러시아 키로프급은 절대 바꾸지 않는다 — 72×14.4 (5.0:1), deployed 78×15.6
    expect(foreignCarrierIconSize("ru-kirov-side", false)).toEqual({ width: 72, height: 14.4 });
    expect(foreignCarrierIconSize("ru-kirov-side", true)).toEqual({ width: 78, height: 15.6 });
    // 미 항모(10만 톤급)는 52×24
    expect(US_CARRIER_MARKER_SIZE).toEqual({ width: 52, height: 24 });
  });

  it("시드 12척의 렌더 크기가 함번별 만재배수량 등급과 1:1로 맞다", () => {
    const sizeOf = (hull: string) => {
      const carrier = FOREIGN_CARRIERS_SEED.find((c) => c.hull === hull)!;
      return foreignCarrierIconSize(carrier.foreign.silhouette, false);
    };
    expect(sizeOf("CV-18")).toEqual({ width: 49, height: 22 });
    for (const hull of ["CV-16", "CV-17", "R08", "R09"]) {
      expect(sizeOf(hull)).toEqual({ width: 46, height: 21 });
    }
    for (const hull of ["R91", "R11", "R33"]) {
      expect(sizeOf(hull)).toEqual({ width: 42, height: 19 });
    }
    for (const hull of ["DDH-183", "DDH-184"]) {
      expect(sizeOf(hull)).toEqual({ width: 38, height: 17 });
    }
    for (const hull of ["080", "099"]) {
      expect(sizeOf(hull)).toEqual({ width: 72, height: 14.4 });
    }
  });

  it("모든 외국 함정에 만재배수량(톤) 메타가 있고, 등급 순서가 맞다", () => {
    for (const carrier of FOREIGN_CARRIERS_SEED) {
      const f = carrier.foreign;
      expect(f.displacementTons).toBeGreaterThan(0);
      expect(f.displacementKo).toMatch(/t/);
      expect(f.displacementEn).toMatch(/t/);
    }
    const tons = (hull: string) =>
      FOREIGN_CARRIERS_SEED.find((c) => c.hull === hull)!.foreign.displacementTons;
    expect(tons("CV-18")).toBeGreaterThan(tons("CV-16"));
    expect(tons("CV-16")).toBeGreaterThan(tons("R91"));
    expect(tons("R91")).toBeGreaterThan(tons("DDH-183"));
    expect(tons("080")).toBe(28000);
    // 랴오닝·산둥·푸젠은 중국 공개 수치 범위 안에 있다
    expect(tons("CV-16")).toBe(60900);
    expect(tons("CV-17")).toBeGreaterThanOrEqual(60000);
    expect(tons("CV-18")).toBeLessThanOrEqual(85000);
    expect(tons("R91")).toBe(42500);
    expect(tons("R11")).toBe(45000);
    expect(tons("R33")).toBe(45000);
  });
});

describe("SVG 아이콘 — 국가 팔레트가 그대로 들어가고 탑다운/키로프 문법이 갈린다", () => {
  it("모든 배의 아이콘에 자기 국가 fill·stroke가 들어간다", () => {
    for (const carrier of FOREIGN_CARRIERS_SEED) {
      const size = foreignCarrierIconSize(carrier.foreign.silhouette, false);
      const svg = foreignCarrierIconSvg({
        silhouette: carrier.foreign.silhouette,
        country: carrier.foreign.country,
        size,
      });
      const palette = FOREIGN_CARRIER_PALETTES[carrier.foreign.country];
      expect(svg).toContain(`fill="${palette.fill}"`);
      expect(svg).toContain(`stroke="${palette.stroke}"`);
      expect(svg).toContain(`width="${size.width}"`);
      expect(svg).toContain(`height="${size.height}"`);
    }
  });

  it("탑다운은 viewBox 0 0 48 22 유지(렌더 크기만 49×22), 키로프는 viewBox 0 0 100 20(5.0:1)", () => {
    const cn = foreignCarrierIconSvg({
      silhouette: "cn-angled-cat",
      country: "CN",
      size: foreignCarrierIconSize("cn-angled-cat", false),
    });
    expect(cn).toContain('viewBox="0 0 48 22"');
    expect(cn).toContain('width="49"');
    expect(cn).toContain('height="22"');

    const jp = foreignCarrierIconSvg({
      silhouette: "jp-flat-top",
      country: "JP",
      size: foreignCarrierIconSize("jp-flat-top", false),
    });
    expect(jp).toContain('viewBox="0 0 48 22"');
    expect(jp).toContain('width="38"');
    expect(jp).toContain('height="17"');

    const ru = foreignCarrierIconSvg({
      silhouette: "ru-kirov-side",
      country: "RU",
      size: foreignCarrierIconSize("ru-kirov-side", false),
    });
    expect(ru).toContain('viewBox="0 0 100 20"');
    expect(ru).toContain('width="72"');
    expect(ru).toContain('height="14.4"');
    expect(ru).toContain('fill="#6b111c"');
    expect(ru).toContain('stroke="#b53342"');
  });
});

describe("미국 항공모함 함급별 갑판 — 니미츠급(CVN-68~77) vs 제럴드 R. 포드급(CVN-78~)", () => {
  it("함번으로 함급을 가른다 — CVN-68~77 니미츠급, CVN-78~ 포드급", () => {
    for (const c of US_CARRIERS_SEED) {
      const n = Number(c.hull.replace(/[^0-9]/g, ""));
      expect(usCarrierDeckClass(c)).toBe(n >= 78 ? "ford" : "nimitz");
    }
    expect(usCarrierDeckClass({ hull: "CVN 68" })).toBe("nimitz");
    expect(usCarrierDeckClass({ hull: "CVN 77" })).toBe("nimitz");
    expect(usCarrierDeckClass({ hull: "CVN 78" })).toBe("ford");
    expect(usCarrierDeckClass({ hull: "CVN 79" })).toBe("ford");
    expect(usCarrierDeckClass({ id: "cvn-80", hull: "" })).toBe("ford");
  });

  it("니미츠급은 기존 실루엣 그대로 — 중후방 아일랜드·활주로 2본+센터라인", () => {
    const svg = carrierDeckIconSvg(US_CARRIER_MARKER_SIZE, undefined, "nimitz");
    expect(svg).toContain('data-deck-class="nimitz"');
    expect(svg).toContain(CARRIER_HULL_OUTLINE_PATH);
    expect(svg).toContain(CARRIER_ISLAND_PATH);
    expect(svg).toContain("M 15.5,17.2 L 39.5,10.6");
    expect(svg).toContain("M 5.5,11 L 43.5,11");
    expect(svg).not.toContain(FORD_HULL_OUTLINE_PATH);
    // 기본값은 니미츠급
    expect(carrierDeckIconSvg(US_CARRIER_MARKER_SIZE)).toBe(svg);
  });

  it("포드급은 아일랜드가 훨씬 후방(함미 쪽)이고 더 작고 날렵하며, 후방 갑판 확장 + EMALS 4기", () => {
    const nimitz = carrierDeckIconSvg(US_CARRIER_MARKER_SIZE, undefined, "nimitz");
    const ford = carrierDeckIconSvg(US_CARRIER_MARKER_SIZE, undefined, "ford");
    expect(ford).toContain('data-deck-class="ford"');
    expect(ford).toContain(FORD_HULL_OUTLINE_PATH);
    expect(ford).toContain(FORD_ISLAND_PATH);
    const xs = (d: string) => [...d.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
    const centerX = (d: string) => xs(d).reduce((a, [x]) => a + x, 0) / xs(d).length;
    const width = (d: string) => Math.max(...xs(d).map(([x]) => x)) - Math.min(...xs(d).map(([x]) => x));
    // 아일랜드가 함미(왼쪽, x=0) 쪽으로 훨씬 이동
    expect(centerX(FORD_ISLAND_PATH)).toBeLessThan(centerX(CARRIER_ISLAND_PATH) - 15);
    // 더 작고 날렵하게
    expect(width(FORD_ISLAND_PATH)).toBeLessThan(width(CARRIER_ISLAND_PATH));
    // 후방 갑판 확장 — 함미 쪽 세로 폭이 니미츠보다 넓다
    const sternHeight = (d: string) => {
      const stern = xs(d).filter(([x]) => x <= 3);
      return Math.max(...stern.map(([, y]) => y)) - Math.min(...stern.map(([, y]) => y));
    };
    expect(sternHeight(FORD_HULL_OUTLINE_PATH)).toBeGreaterThan(sternHeight(CARRIER_HULL_OUTLINE_PATH));
    // EMALS 4기 라인
    expect(FORD_EMALS_PATHS).toHaveLength(4);
    for (const d of FORD_EMALS_PATHS) expect(ford).toContain(`d="${d}"`);
    // 좌표는 모두 48×22 뷰박스 안에 있다
    for (const [, x, y] of ford.matchAll(/[ML]\s+(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)) {
      expect(Number(x)).toBeGreaterThanOrEqual(0);
      expect(Number(x)).toBeLessThanOrEqual(48);
      expect(Number(y)).toBeGreaterThanOrEqual(0);
      expect(Number(y)).toBeLessThanOrEqual(22);
    }
    expect(ford).not.toBe(nimitz);
  });

  it("미 항모 만재배수량 메타 — 니미츠급 약 10.4만 t · 포드급 약 10.2만 t", () => {
    expect(US_CARRIER_FULL_LOAD.nimitz.ko).toContain("10.4만 t");
    expect(US_CARRIER_FULL_LOAD.ford.ko).toContain("10.2만 t");
    expect(US_CARRIER_FULL_LOAD.nimitz.tons).toBeGreaterThan(100000);
    expect(US_CARRIER_FULL_LOAD.ford.tons).toBeGreaterThan(100000);
  });
});

describe("호버 상세 카드 — 함명·함번·함급·소속·상태·확인 해역·기준 시각·근거 출처", () => {
  it("중국 랴오닝(ko): 카드 행과 출처·기준 배지가 모두 있다", () => {
    const carrier = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-16")!;
    const card = buildForeignCarrierHoverCard(carrier, "ko")!;
    expect(card.kind).toBe("carrier");
    expect(card.title).toBe("랴오닝함");
    expect(card.badge).toBe("정규 항모");
    const rowLabels = card.rows.map((r) => r.label);
    expect(rowLabels).toEqual(["함번", "함급", "만재배수량", "소속 국가", "상태", "확인 해역", "기준 시각"]);
    const byLabel = Object.fromEntries(card.rows.map((r) => [r.label, r.value]));
    expect(byLabel["함번"]).toBe("CV-16");
    expect(byLabel["함급"]).toContain("Type 001");
    expect(byLabel["만재배수량"]).toContain("6.1만 t");
    expect(byLabel["소속 국가"]).toBe("중국 인민해군(PLAN)");
    expect(byLabel["상태"]).toContain("현역");
    expect(byLabel["확인 해역"]).toContain("칭다오");
    expect(byLabel["기준 시각"]).toBe("2026-12-22");
    expect(card.hint).toBe("모항 기준 · 실시간 위치 아님");
    expect(card.sourceUrl).toBe(carrier.foreign.evidenceUrl);
    expect(card.accent).toBe("#64748b");
  });

  it("러시아 나히모프는 '핵추진 미사일순양함 기함' 배지로 뜬다", () => {
    const carrier = FOREIGN_CARRIERS_SEED.find((c) => c.id === "ru-080")!;
    const card = buildForeignCarrierHoverCard(carrier, "ko")!;
    expect(card.title).toBe("아드미랄 나히모프");
    expect(card.badge).toBe("핵추진 미사일순양함 기함");
    expect(card.sourceUrl).toBe("https://tass.com/defense/2165487");
    expect(card.accent).toBe("#b53342");
  });

  it("일본 이즈모·가가는 '경항모급' 배지", () => {
    const carrier = FOREIGN_CARRIERS_SEED.find((c) => c.id === "jp-ddh-183")!;
    const card = buildForeignCarrierHoverCard(carrier, "ko")!;
    expect(card.badge).toBe("경항모급");
    expect(card.title).toBe("이즈모함");
  });

  it("영문 모드에서는 행 라벨이 영어로 바뀐다", () => {
    const carrier = FOREIGN_CARRIERS_SEED.find((c) => c.id === "gb-r08")!;
    const card = buildForeignCarrierHoverCard(carrier, "en")!;
    expect(card.title).toBe("HMS Queen Elizabeth");
    expect(card.badge).toBe("Fleet carrier");
    expect(card.rows.map((r) => r.label)).toEqual([
      "Hull no.",
      "Class",
      "Full load",
      "Operator",
      "Status",
      "Confirmed area",
      "As of",
    ]);
    expect(card.rows.find((r) => r.label === "Full load")?.value).toContain("65,000 t");
    expect(card.hint).toBe("Home-port reference · not live position");
  });

  it("미국 항모는 이 카드가 아니라 기존 카드 그대로다(null)", () => {
    for (const us of US_CARRIERS_SEED) {
      expect(buildForeignCarrierHoverCard(us, "ko")).toBeNull();
      expect(buildForeignCarrierHoverCard(us, "en")).toBeNull();
    }
  });
});

/* ── createUsCarrierBadge: 라벨 숨김·국가 팔레트·아이콘 크기 (가짜 DOM) ── */

class FakeElement {
  tagName: string;
  children: FakeElement[] = [];
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  className = "";
  innerHTML = "";
  textContent = "";
  title = "";
  type = "";
  attrs: Record<string, string> = {};
  listeners: Record<string, Array<(...args: unknown[]) => void>> = {};
  constructor(tag: string) {
    this.tagName = tag;
  }
  setAttribute(name: string, value: string) {
    this.attrs[name] = value;
  }
  append(...nodes: Array<FakeElement | string>) {
    for (const node of nodes) {
      if (typeof node === "string") continue;
      this.children.push(node);
    }
  }
  addEventListener(type: string, handler: (...args: unknown[]) => void) {
    (this.listeners[type] ??= []).push(handler);
  }
}

function withFakeDocument<T>(fn: () => T): T {
  const previous = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => new FakeElement(tag),
  };
  try {
    return fn();
  } finally {
    (globalThis as { document?: unknown }).document = previous;
  }
}

function findButtons(node: FakeElement): FakeElement[] {
  const out: FakeElement[] = [];
  if (node.tagName === "button") out.push(node);
  for (const child of node.children) out.push(...findButtons(child));
  return out;
}

describe("지구본 마커 — 외국 항모는 라벨을 숨기고 호버로만 상세를 보여 준다", () => {
  it("랴오닝 마커: 라벨·상태 배지 없이 아이콘 하나만, 국가 팔레트·46×21(뷰박스 48×22)·OSINT CTA·aria-label", () => {
    const carrier = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-16")!;
    const outer = withFakeDocument(() =>
      createUsCarrierBadge(
        carrier,
        { onHover: () => {}, onClick: () => {}, onOpenDossier: () => {} },
        { lang: "ko" },
      ),
    ) as unknown as FakeElement;
    expect(outer.className).toContain("carrier-marker-root--foreign");
    expect(outer.className).not.toContain("carrier-marker-deployed");
    expect(outer.dataset.carrierCountry).toBe("CN");
    expect(outer.dataset.carrierSilhouette).toBe("cn-angled-ski");

    const buttons = findButtons(outer);
    expect(buttons).toHaveLength(2);
    const inner = buttons[0];
    expect(buttons[1].className).toContain("carrier-osint-cta");
    expect(buttons[1].textContent).toContain("OSINT");
    expect(buttons[1].attrs["aria-label"]).toContain("심층 OSINT 보고서");
    expect(inner.className).toContain("carrier-marker--foreign");
    expect(inner.className).not.toContain("carrier-marker--deployed");
    expect(inner.attrs["aria-label"]).toBe("랴오닝함 (CV-16)");
    expect(inner.title).toBe("");
    // 아이콘 랩 하나만 붙는다 — 이름 라벨·「작전중」 배지 없음
    expect(inner.children).toHaveLength(1);
    const iconWrap = inner.children[0];
    expect(iconWrap.style.width).toBe("46px");
    expect(iconWrap.style.height).toBe("21px");
    expect(iconWrap.innerHTML).toContain('viewBox="0 0 48 22"');
    expect(iconWrap.innerHTML).toContain('width="46"');
    expect(iconWrap.innerHTML).toContain('height="21"');
    expect(iconWrap.innerHTML).toContain('fill="#09090b"');
    expect(iconWrap.innerHTML).toContain('stroke="#64748b"');
    expect(iconWrap.innerHTML).not.toContain("#dc2626");

    const text = JSON.stringify(inner.children.map((child) => child.textContent));
    expect(text).not.toContain("Liaoning");
  });

  it("키로프급 마커는 옆모습 5.0:1(72×14.4)로 그려진다", () => {
    const carrier = FOREIGN_CARRIERS_SEED.find((c) => c.id === "ru-080")!;
    const outer = withFakeDocument(() =>
      createUsCarrierBadge(
        carrier,
        { onHover: () => {}, onClick: () => {} },
        { lang: "ko" },
      ),
    ) as unknown as FakeElement;
    expect(outer.dataset.carrierCountry).toBe("RU");
    const inner = findButtons(outer)[0];
    expect(inner.children).toHaveLength(1);
    const iconWrap = inner.children[0];
    expect(iconWrap.style.width).toBe("72px");
    expect(iconWrap.style.height).toBe("14.4px");
    expect(iconWrap.innerHTML).toContain('viewBox="0 0 100 20"');
    expect(iconWrap.innerHTML).toContain('fill="#6b111c"');
    expect(iconWrap.innerHTML).toContain('stroke="#b53342"');
  });

  it("같은 모항에 겹친 외국 마커도 아이콘을 숨기지 않는다(오프셋만 내림)", () => {
    const carrier = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-18")!;
    const outer = withFakeDocument(() =>
      createUsCarrierBadge(
        carrier,
        { onHover: () => {}, onClick: () => {} },
        { lang: "ko", labelOffsetY: 64 },
      ),
    ) as unknown as FakeElement;
    const inner = findButtons(outer)[0];
    expect(inner.children).toHaveLength(1);
    expect(inner.children[0].style.width).toBe("49px");
    expect(outer.dataset.stackOffsetY).toBe("64");
  });

  it("미국 항모는 기존 그대로 — 이름 라벨·작전중 배지·붉은 글로우·10만 톤급 52×24 고정", () => {
    // 2026-12-21 시드 갱신으로 아이젠하워(CVN-69)는 노퍽 home이 되어, 작전중 배지 검사는 배치 중인 루스벨트(CVN-71)로 한다.
    const us = US_CARRIERS_SEED.find((c) => c.id === "cvn-71")!;
    const outer = withFakeDocument(() =>
      createUsCarrierBadge(
        us,
        { onHover: () => {}, onClick: () => {} },
        { lang: "ko" },
      ),
    ) as unknown as FakeElement;
    expect(outer.className).toContain("carrier-marker-deployed");
    expect(outer.dataset.carrierCountry).toBeUndefined();
    expect(outer.dataset.carrierDeckClass).toBe("nimitz");
    const inner = findButtons(outer)[0];
    expect(inner.className).toContain("carrier-marker--deployed");
    expect(inner.attrs["aria-label"]).toBe("USS Theodore Roosevelt (CVN 71)");
    expect(inner.title).toContain("USS Theodore Roosevelt");
    expect(inner.title).toContain("니미츠급");
    expect(inner.title).toContain("만재배수량");
    // 아이콘 + 「작전중」 배지 + 이름 라벨
    expect(inner.children).toHaveLength(3);
    expect(inner.children[2].textContent).toBe("USS Theodore Roosevelt");
    expect(inner.children[1].textContent).toBe("작전중");
    expect(inner.children[0].style.width).toBe("52px");
    expect(inner.children[0].style.height).toBe("24px");
    expect(inner.children[0].innerHTML).toContain('width="52"');
    expect(inner.children[0].innerHTML).toContain('height="24"');
    expect(inner.children[0].innerHTML).toContain(CARRIER_HULL_OUTLINE_PATH);
    expect(inner.children[0].innerHTML).toContain(CARRIER_ISLAND_PATH);
    expect(inner.children[0].innerHTML).toContain('data-deck-class="nimitz"');
  });

  it("미국 항모는 배치·정비 상태와 무관하게 52×24로 그린다(니미츠 CVN-68 정비중)", () => {
    const us = US_CARRIERS_SEED.find((c) => c.id === "cvn-68")!;
    const outer = withFakeDocument(() =>
      createUsCarrierBadge(
        us,
        { onHover: () => {}, onClick: () => {} },
        { lang: "ko" },
      ),
    ) as unknown as FakeElement;
    const inner = findButtons(outer)[0];
    expect(inner.children[0].style.width).toBe("52px");
    expect(inner.children[0].style.height).toBe("24px");
    expect(inner.children[0].innerHTML).toContain('width="52"');
    expect(inner.children[0].innerHTML).toContain('height="24"');
  });

  it("포드급 CVN-78 제럴드 R. 포드 마커는 포드급 갑판(후방 아일랜드·EMALS 4기)으로 그린다", () => {
    const us = US_CARRIERS_SEED.find((c) => c.id === "cvn-78")!;
    const outer = withFakeDocument(() =>
      createUsCarrierBadge(
        us,
        { onHover: () => {}, onClick: () => {} },
        { lang: "ko" },
      ),
    ) as unknown as FakeElement;
    expect(outer.dataset.carrierDeckClass).toBe("ford");
    const inner = findButtons(outer)[0];
    expect(inner.title).toContain("제럴드 R. 포드급");
    expect(inner.title).toContain("10.2만 t");
    const icon = inner.children[0].innerHTML;
    expect(inner.children[0].style.width).toBe("52px");
    expect(inner.children[0].innerHTML).toContain('width="52"');
    expect(icon).toContain('viewBox="0 0 48 22"');
    expect(icon).toContain('data-deck-class="ford"');
    expect(icon).toContain(FORD_HULL_OUTLINE_PATH);
    expect(icon).toContain(FORD_ISLAND_PATH);
    expect(icon).not.toContain(CARRIER_HULL_OUTLINE_PATH);
    expect(icon).not.toContain(CARRIER_ISLAND_PATH);
    for (const d of FORD_EMALS_PATHS) expect(icon).toContain(`d="${d}"`);
    expect(FORD_EMALS_PATHS).toHaveLength(4);
  });

  it("호버하면 기존과 같이 onHover(항모)가 불리고, 호버 카드 빌더가 상세를 만든다", () => {
    const carrier = FOREIGN_CARRIERS_SEED.find((c) => c.id === "fr-r91")!;
    const hovered: UsCarrier[] = [];
    const outer = withFakeDocument(() =>
      createUsCarrierBadge(
        carrier,
        { onHover: (c) => hovered.push(c as UsCarrier), onClick: () => {} },
        { lang: "ko" },
      ),
    ) as unknown as FakeElement;
    const inner = findButtons(outer)[0];
    inner.listeners.mouseenter[0]();
    expect(hovered).toHaveLength(1);
    expect(hovered[0].id).toBe("fr-r91");
    const card = buildForeignCarrierHoverCard(hovered[0], "ko")!;
    expect(card.title).toBe("샤를 드 골");
    expect(card.rows.find((r) => r.label === "함번")?.value).toBe("R91");
    inner.listeners.mouseleave[0]();
    expect(hovered[hovered.length - 1]).toBeNull();
  });
});

describe("/api/naval-activity — 외국 항모·기함은 'foreign-carrier' 출처로 따로 잡힌다", () => {
  it("외국 항모 입력은 국가·상태·기준 시각·출처 URL을 그대로 싣는다", () => {
    const cn = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-16")!;
    const result = buildNavalActivity({
      warnings: [],
      carriers: [
        {
          id: cn.id,
          name: cn.name,
          hull: cn.hull,
          lat: cn.lat,
          lng: cn.lng,
          status: cn.status,
          location: cn.location,
          asOf: cn.foreign.asOf,
          evidenceUrl: cn.foreign.evidenceUrl,
          country: cn.foreign.country,
          statusLabelKo: cn.foreign.statusLabelKo,
          statusLabelEn: cn.foreign.statusLabelEn,
        },
      ],
      reports: [],
    });
    const item = result.items.find((i) => i.id === `carrier-${cn.id}`)!;
    expect(item.sourceType).toBe("foreign-carrier");
    expect(item.country).toBe("CN");
    expect(item.kind).toBe("carrier-deployment");
    expect(item.titleKo).toContain("PLANS Liaoning (CV-16)");
    expect(item.titleKo).toContain(cn.foreign.statusLabelKo);
    expect(item.observedAt).toBe(cn.foreign.asOf);
    expect(item.sourceUrl).toBe(cn.foreign.evidenceUrl);
    expect(item.evidenceQuote).toBe(cn.location);
  });

  it("country 없는 기존 미 항모 입력은 그대로 usni-carrier·US로 남는다", () => {
    const result = buildNavalActivity({
      warnings: [],
      carriers: [
        {
          id: "cvn-69",
          name: "USS Dwight D. Eisenhower",
          hull: "CVN 69",
          lat: 28.5,
          lng: -79.5,
          status: "deployed",
          location: "Western Atlantic",
        },
      ],
      reports: [],
    });
    const item = result.items.find((i) => i.id === "carrier-cvn-69")!;
    expect(item.sourceType).toBe("usni-carrier");
    expect(item.country).toBe("US");
    expect(item.titleKo).toBe("USS Dwight D. Eisenhower (CVN 69) · 배치·작전");
    expect(item.sourceUrl).toBe("https://news.usni.org/category/fleet-tracker");
  });
});
