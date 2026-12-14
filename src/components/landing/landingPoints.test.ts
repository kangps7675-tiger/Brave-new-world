import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chokepointSceneHref, getChokepoint } from "@/data/chokepoints";
import { landingCopy } from "@/components/landing/landingCopy";
import { landingFlyHref } from "@/lib/landingFly";
import { hasBatchim } from "@/lib/koreanJosa";
import { parseSceneFromSearch } from "@/lib/sceneLink";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
const base = "https://conflict-view.vercel.app";

/**
 * 랜딩의 점(사건 카드·길목 표시·칩)이 지구본 카메라까지 닿는지.
 *
 * 2026-12-15 지적: "좌표점 있는 거, 카드 누르면 안 날아간다." 좌표는 보여 주면서
 * 누르면 기본 자리에 서는 게 문제였다. 여기서 지키는 것:
 *  - 길목 여덞 곳의 좌표·고도·링크는 지구본 데이터(`@/data/chokepoints`)와 같다
 *  - 그 링크는 지구본이 실제로 읽는 장면 주소다
 *  - 사건 카드·길목 점·막이 그 좌표를 지구본에 건네는 배선이 남아 있다
 */
describe("랜딩의 점 → 지구본", () => {
  it("길목 여덟 곳의 좌표·고도는 지구본 데이터와 같다", () => {
    for (const lang of ["ko", "en"] as const) {
      const chips = landingCopy(lang).maritime.chips;
      expect(chips).toHaveLength(8);
      for (const chip of chips) {
        const cp = getChokepoint(chip.slug);
        expect(cp, chip.slug).toBeDefined();
        expect(chip.lat, chip.slug).toBe(cp!.lat);
        expect(chip.lng, chip.slug).toBe(cp!.lng);
        expect(chip.altitude, chip.slug).toBe(cp!.scene.altitude);
      }
    }
  });

  it("길목 링크는 지구본이 읽는 장면 주소다", () => {
    for (const chip of landingCopy("ko").maritime.chips) {
      const cp = getChokepoint(chip.slug)!;
      expect(chip.href).toBe(chokepointSceneHref(cp));

      const scene = parseSceneFromSearch(new URL(chip.href, base).search);
      expect(scene, chip.slug).not.toBeNull();
      expect(scene?.lat).toBeCloseTo(cp.lat, 2);
      expect(scene?.lng).toBeCloseTo(cp.lng, 2);
      expect(scene?.altitude).toBeCloseTo(cp.scene.altitude, 2);
    }
  });

  it("길목 단추 이름의 조사가 받침에 맞는다", () => {
    const { chipAria } = landingCopy("ko").maritime;
    for (const chip of landingCopy("ko").maritime.chips) {
      const particle = hasBatchim(chip.name) ? "을" : "를";
      expect(chipAria(chip.name), chip.name).toBe(`${chip.name}${particle} 지구본에서 열기`);
    }
  });

  it("사건 카드 링크도 지구본이 읽는 장면 주소다", () => {
    const scene = parseSceneFromSearch(
      new URL(landingFlyHref({ lat: 12.61, lng: 43.35 }), base).search,
    );
    expect(scene?.lat).toBeCloseTo(12.61, 2);
    expect(scene?.lng).toBeCloseTo(43.35, 2);
  });

  it("사건 카드·길목 점·소개 막이 그 좌표를 지구본에 건넨다", () => {
    const card = read("./LandingLiveCaseCard.tsx");
    expect(card).toContain("landingFlyHref");
    expect(card).toContain("renderOpen(ROW_CLASS, body, target)");

    const content = read("./LandingContent.tsx");
    expect(content).toContain("ChokePointAction");
    expect(content).toContain("onFlyPoint");
    expect(content).toContain("onFly={onFlyPoint}");

    const curtain = read("./LandingCurtain.tsx");
    expect(curtain).toContain("requestGlobeFlight(");
    expect(curtain).toContain("<LandingContent\n            onFlyPoint={flyToPoint}");
    expect(curtain).toContain("renderCaseOpen={(className, children, target)");
  });

  it("지구본이 그 요청을 받아 카메라를 옮긴다", () => {
    const dash = read("../GlobeDashboard.tsx");
    expect(dash).toContain("useGlobeFlightRequest({");
    const hook = readFileSync(
      new URL("../globe/hooks/useGlobeFlightRequest.ts", import.meta.url),
      "utf8",
    );
    expect(hook).toContain("subscribeGlobeFlight");
    expect(hook).toContain("takePendingGlobeFlight");
  });
});
