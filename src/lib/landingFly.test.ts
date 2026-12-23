import { describe, expect, it } from "vitest";
import { LANDING_FLY_ALTITUDE, isLandingFlyTarget, landingFlyHref } from "@/lib/landingFly";
import { parseSceneFromSearch } from "@/lib/sceneLink";

/**
 * 랜딩에서 고른 점이 지구본 카메라까지 실제로 닿는지 — 만든 주소를 지구본의 장면 해석기에게
 * 그대로 먹여 본다. 형식이 어긋나면 여기서 먼저 걸린다(눌렀는데 안 날아가는 회귀).
 */
describe("랜딩 → 지구본 좌표", () => {
  const base = "https://conflict-view.vercel.app";

  it("만든 주소를 지구본 장면 해석기가 그대로 읽는다", () => {
    const href = landingFlyHref({ lat: 26.58, lng: 56.25 });
    const url = new URL(href, base);
    const scene = parseSceneFromSearch(url.search);

    expect(scene).not.toBeNull();
    expect(scene?.lat).toBeCloseTo(26.58, 3);
    expect(scene?.lng).toBeCloseTo(56.25, 3);
    expect(scene?.altitude).toBeCloseTo(LANDING_FLY_ALTITUDE, 3);
    expect(scene?.mode).toBe("conflict");
  });

  it("소개 막을 다시 세우지 않는 표식(enter=1)을 함께 단다", () => {
    const url = new URL(landingFlyHref({ lat: 12.61, lng: 43.35 }), base);
    expect(url.searchParams.get("enter")).toBe("1");
    expect(url.searchParams.get("scene")).toBe("1");
  });

  it("고도는 주면 쓰고, 지구본 범위 밖이면 자른다", () => {
    const own = parseSceneFromSearch(new URL(landingFlyHref({ lat: 1, lng: 2, altitude: 0.42 }), base).search);
    expect(own?.altitude).toBeCloseTo(0.42, 3);

    const tooClose = parseSceneFromSearch(new URL(landingFlyHref({ lat: 1, lng: 2, altitude: 0 }), base).search);
    expect(tooClose?.altitude).toBeCloseTo(0.05, 3);

    const tooFar = parseSceneFromSearch(new URL(landingFlyHref({ lat: 1, lng: 2, altitude: 99 }), base).search);
    expect(tooFar?.altitude).toBeCloseTo(4, 3);
  });

  it("지구본이 받지 않는 좌표는 목표로 삼지 않는다", () => {
    expect(isLandingFlyTarget({ lat: 26.58, lng: 56.25 })).toBe(true);
    expect(isLandingFlyTarget({ lat: 91, lng: 0 })).toBe(false);
    expect(isLandingFlyTarget({ lat: 0, lng: 181 })).toBe(false);
    expect(isLandingFlyTarget({ lat: Number.NaN, lng: 0 })).toBe(false);
    expect(isLandingFlyTarget(null)).toBe(false);
  });
});
