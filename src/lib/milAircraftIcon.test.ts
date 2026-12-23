import { describe, expect, it } from "vitest";
import {
  AIRCRAFT_STROKE,
  CIVIL_FILL,
  MIL_ROLE_COLORS,
  MIL_SILHOUETTES,
} from "@/data/milAircraftSilhouettes";
import { milAircraftIconSvg } from "@/lib/milAircraftIcon";
import type { MilAircraftRole } from "@/lib/milAircraftKind";

const ROLES: MilAircraftRole[] = [
  "fighter",
  "bomber",
  "helicopter",
  "tanker",
  "transport",
  "awacs",
  "recon",
  "patrol",
  "gunship",
  "trainer",
  "uav",
  "other",
];

/** FR24 플랫 레시피 — 두 팔레트가 똑같이 지켜야 하는 값들 */
const FR24_STROKE_WIDTH = "1.1";
const FR24_DETAIL_FILL = "rgba(0, 0, 0, 0.3)";

describe("milAircraftIconSvg — FR24 플랫 스타일", () => {
  it("군용기는 번지는 글로우 필터를 쓰지 않는다", () => {
    for (const role of ROLES) {
      const svg = milAircraftIconSvg(role);
      expect(svg).not.toContain("<filter");
      expect(svg).not.toContain("feGaussianBlur");
      expect(svg).not.toContain("filter=");
      expect(svg).not.toContain("url(#");
    }
  });

  it("군용기 채우기는 항모·군함과 같은 빨강이다", () => {
    for (const role of ROLES) {
      expect(milAircraftIconSvg(role)).toContain(`fill="${MIL_ROLE_COLORS[role]}"`);
    }
    expect(milAircraftIconSvg("fighter")).toContain('fill="#ef4444"');
  });

  it("민항기 채우기는 FR24 노랑 그대로다", () => {
    expect(milAircraftIconSvg("transport", undefined, { palette: "civil" })).toContain(
      `fill="${CIVIL_FILL}"`,
    );
  });

  it("군용·민항이 같은 윤곽(색·두께)과 디테일 처리를 쓴다 — 다른 건 채우기 색뿐", () => {
    for (const role of ROLES) {
      for (const svg of [
        milAircraftIconSvg(role),
        milAircraftIconSvg(role, undefined, { palette: "civil" }),
      ]) {
        expect(svg).toContain(`stroke="${AIRCRAFT_STROKE}"`);
        expect(svg).toContain(`stroke-width="${FR24_STROKE_WIDTH}"`);
        expect(svg).toContain('stroke-linejoin="round"');
      }
    }
    // 디테일(엔진·로터 돔)은 두 팔레트 모두 반투명 검정 — 예전 군용의 흰색 하이라이트는 없다
    expect(milAircraftIconSvg("fighter")).toContain(FR24_DETAIL_FILL);
    expect(milAircraftIconSvg("fighter", undefined, { palette: "civil" })).toContain(
      FR24_DETAIL_FILL,
    );
    expect(milAircraftIconSvg("fighter")).toContain('stroke="none"');
    expect(milAircraftIconSvg("fighter")).not.toContain("rgba(255, 255, 255, 0.22)");
    expect(milAircraftIconSvg("fighter")).not.toContain("rgba(15, 23, 42, 0.38)");
  });

  it("팔레트 차이는 채우기 색 하나뿐 — 동체 path의 표현 속성이 같다", () => {
    const mainPathAttrs = (svg: string) => {
      const m = svg.match(/stroke="[^"]*"\s+stroke-width="[^"]*"\s+stroke-linejoin="[^"]*"/);
      return m?.[0] ?? "";
    };
    const svgTag = (svg: string) => svg.match(/^<svg[^>]*>/)?.[0] ?? "";
    for (const role of ROLES) {
      const military = milAircraftIconSvg(role, { width: 40, height: 40 });
      const civil = milAircraftIconSvg(role, { width: 40, height: 40 }, { palette: "civil" });
      expect(mainPathAttrs(military)).toBe(mainPathAttrs(civil));
      expect(svgTag(military)).toBe(svgTag(civil));
    }
  });

  it("크기를 넘기면 그 크기로 굽는다 (심볼 레이어 2배 해상도)", () => {
    const svg = milAircraftIconSvg("bomber", { width: 76, height: 76 });
    expect(svg).toContain('width="76"');
    expect(svg).toContain('height="76"');
    expect(svg).toContain('viewBox="0 0 40 40"');
  });

  it("부품(plates)은 기체 색으로 칠하고 공통 검정 윤곽을 준다 — 로터·로토돔이 배경과 무관하게 남는다", () => {
    const heli = milAircraftIconSvg("helicopter");
    // 4엽 로터 블레이드(윤곽 없는 rotors) + 허브(plates)
    expect((MIL_SILHOUETTES.helicopter.rotors ?? []).length).toBe(4);
    expect((MIL_SILHOUETTES.helicopter.plates ?? []).length).toBe(1);
    expect(heli).toContain(`fill="${MIL_ROLE_COLORS.helicopter}" stroke="${AIRCRAFT_STROKE}"`);
    // 로토돔(원형 plate)이 있고, 나셀 plate도 같은 레시피로 칠해진다
    expect((MIL_SILHOUETTES.awacs.plates ?? []).length).toBeGreaterThan(0);
    // 민항(노랑)도 같은 레시피로 칠한다
    expect(milAircraftIconSvg("helicopter", undefined, { palette: "civil" })).toContain(
      `fill="${CIVIL_FILL}" stroke="${AIRCRAFT_STROKE}"`,
    );
  });
});

describe("군용기 실루엣 — 실제 기체 도면 기준", () => {
  /** path에서 점을 순서대로 뽑는다 (M=1점, L=1점, C=3점) */
  const points = (d: string): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    const re = /([MLC])([^MLCZ]+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(d))) {
      const nums = m[2].split(",").map(Number);
      for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i], nums[i + 1]]);
    }
    return out;
  };

  it("12개 역할이 모두 서로 다른 동체 path를 쓴다 (복붙 없음)", () => {
    const bodies = ROLES.map((r) => MIL_SILHOUETTES[r].body);
    expect(new Set(bodies).size).toBe(ROLES.length);
  });

  it("모든 path가 viewBox(0~40) 안에 들어간다", () => {
    for (const role of ROLES) {
      const shape = MIL_SILHOUETTES[role];
      for (const d of [shape.body, ...(shape.accents ?? []), ...(shape.plates ?? [])]) {
        for (const [x, y] of points(d)) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(40);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(40);
        }
      }
    }
  });

  it("동체는 좌우 대칭이다 (x=20 축) — 자동 미러 생성물 검증", () => {
    for (const role of ROLES) {
      const pts = points(MIL_SILHOUETTES[role].body);
      const mirrored = (p: [number, number]): boolean =>
        pts.some((q) => Math.abs(q[0] + p[0] - 40) < 0.02 && Math.abs(q[1] - p[1]) < 0.02);
      for (const p of pts) {
        expect(mirrored(p)).toBe(true);
      }
    }
  });

  it("기수는 위(+Y), 꼬리는 아래(+Y) — 마커 회전 규약", () => {
    for (const role of ROLES) {
      const pts = points(MIL_SILHOUETTES[role].body);
      const ys = pts.map((p) => p[1]);
      expect(Math.min(...ys)).toBeLessThan(12);
      expect(Math.max(...ys)).toBeGreaterThan(28);
    }
  });

  it("전투기 쌍수직미익은 꼬리(y>25)에 2장, 폭격기는 동체 옆 엔진 나셀 plate를 쓴다", () => {
    const fins = MIL_SILHOUETTES.fighter.plates ?? [];
    expect(fins).toHaveLength(2);
    for (const d of fins) {
      expect(Math.min(...points(d).map((p) => p[1]))).toBeGreaterThan(25);
    }
    const nacelles = MIL_SILHOUETTES.bomber.plates ?? [];
    expect(nacelles.length).toBeGreaterThanOrEqual(2);
    for (const d of nacelles) {
      const xs = points(d).map((p) => p[0]);
      // 나셀은 동체 바로 옆(중심선에서 6 이내)에 붙는다
      expect(Math.max(...xs.map((x) => Math.abs(x - 20)))).toBeLessThan(7);
    }
  });
});
