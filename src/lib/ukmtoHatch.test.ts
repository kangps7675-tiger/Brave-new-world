import { describe, expect, it } from "vitest";

import {
  localizeUkmtoPlaceText,
  ukmtoRadiusDegForZoom,
  ukmtoIncidentToHatchPaths as _hatch,
} from "@/lib/ukmtoHatch";
describe("ukmtoRadiusDegForZoom", () => {
  it("낮은 줌은 기본 반경, 줌인할수록 작아진다", () => {
    expect(ukmtoRadiusDegForZoom(2)).toBe(0.4);
    expect(ukmtoRadiusDegForZoom(5)).toBeLessThan(ukmtoRadiusDegForZoom(4));
    expect(ukmtoRadiusDegForZoom(4)).toBeLessThan(0.4);
    expect(ukmtoRadiusDegForZoom(20)).toBeGreaterThan(0);
  });
  it("반경이 작으면 외곽선 bbox도 작다", () => {
    const inc = { id: "x", lat: 12, lng: 43, incidentTypeName: "Attack" };
    const big = _hatch(inc, 0.4)[0]!.bbox;
    const small = _hatch(inc, 0.05)[0]!.bbox;
    expect(small.maxLat - small.minLat).toBeLessThan(big.maxLat - big.minLat);
  });
});

describe("localizeUkmtoPlaceText — 해역 이름 반한글 방지", () => {
  it("Gulf of Oman은 '오만만'으로 옮기고 'Gulf of 오만'을 남기지 않는다", () => {
    expect(localizeUkmtoPlaceText("Gulf of Oman", "ko")).toBe("오만만");
    expect(localizeUkmtoPlaceText("Gulf of 오만", "ko")).toBe("오만만");
    expect(localizeUkmtoPlaceText("Off Oman", "ko")).toBe("앞바다 오만");
  });
  it("이웃 해역 표기는 그대로다 — Gulf of Aden은 아덴만, 영어 표시는 원문 유지", () => {
    expect(localizeUkmtoPlaceText("Gulf of Aden", "ko")).toBe("아덴만");
    expect(localizeUkmtoPlaceText("Gulf of Oman", "en")).toBe("Gulf of Oman");
    expect(localizeUkmtoPlaceText("Gulf of Mexico", "ko")).toBe("Gulf of Mexico");
  });
});
