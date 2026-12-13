import { describe, expect, it } from "vitest";
import { GLOBE_RESET_VIEW, shouldOfferGlobeReset } from "./globeResetView";

/** 1280×720에서 화면을 채운 전역 궤도 — 실제 값은 entryBootAltitude(약 7) */
const HOME = 7;

describe("shouldOfferGlobeReset — 창을 닫을 때 전체 지구본 단추를 띄울까", () => {
  it("카드로 들어와 착지한 고도(0.5)에서는 띄운다", () => {
    expect(shouldOfferGlobeReset(0.5, HOME)).toBe(true);
  });

  it("국가 단위로 조금 당긴 정도(1.2)에서도 띄운다", () => {
    expect(shouldOfferGlobeReset(1.2, HOME)).toBe(true);
  });

  it("이미 지구 전체를 보고 있으면 띄우지 않는다", () => {
    expect(shouldOfferGlobeReset(HOME, HOME)).toBe(false);
    expect(shouldOfferGlobeReset(HOME * 1.1, HOME)).toBe(false);
  });

  it("기준선에 붙은 경계에서는 띄우지 않는다 — 살짝 당겼다고 단추를 남발하지 않게", () => {
    expect(shouldOfferGlobeReset(HOME * GLOBE_RESET_VIEW.offerBelowFactor, HOME)).toBe(false);
    expect(shouldOfferGlobeReset(HOME * GLOBE_RESET_VIEW.offerBelowFactor - 0.01, HOME)).toBe(true);
  });

  it("숫자가 아니거나 기준 고도가 없으면 띄우지 않는다", () => {
    expect(shouldOfferGlobeReset(Number.NaN, HOME)).toBe(false);
    expect(shouldOfferGlobeReset(0.5, Number.NaN)).toBe(false);
    expect(shouldOfferGlobeReset(0.5, 0)).toBe(false);
  });
});
