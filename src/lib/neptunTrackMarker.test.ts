import { afterEach, describe, expect, it, vi } from "vitest";
import type { NeptunLiveThreat } from "@/lib/neptun";
import { createNeptunThreatBadge, neptunMarkerTypeToken } from "@/lib/neptunTrackMarker";

type FakeEl = {
  className: string;
  dataset: Record<string, string>;
  style: { cssText: string };
  innerHTML: string;
  addEventListener: () => void;
};

function makeFakeDocument() {
  const createElement = (): FakeEl => ({
    className: "",
    dataset: {},
    style: { cssText: "" },
    innerHTML: "",
    addEventListener: () => {},
  });
  return { createElement } as unknown as Document;
}

describe("createNeptunThreatBadge — 상류 JSON 삽입 방어", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("알 수 없는 타입은 unknown 으로 고정한다", () => {
    expect(neptunMarkerTypeToken("uav")).toBe("uav");
    expect(neptunMarkerTypeToken("fpv")).toBe("fpv");
    expect(neptunMarkerTypeToken('uav" onclick="alert(1)')).toBe("unknown");
    expect(neptunMarkerTypeToken(123)).toBe("unknown");
  });

  it("속성 탈출·스크립트 문자열이 innerHTML 에 들어가지 않는다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const hostile = {
      id: 'x"><img src=x onerror=alert(1)>',
      type: 'uav" onmouseover="alert(1)',
      lat: 50,
      lon: 30,
      predictedHeading: '0deg" onmouseover="alert(2)',
      heading: 0,
      count: '<img src=x onerror=alert(3)>',
      flying: false,
    } as unknown as NeptunLiveThreat;

    const el = createNeptunThreatBadge(hostile, {}) as unknown as FakeEl;
    expect(el.dataset.threatType).toBe("unknown");
    expect(el.innerHTML).toContain('data-threat-shape="unknown"');
    expect(el.innerHTML).toContain("transform:rotate(0deg)");
    expect(el.innerHTML).not.toContain("onmouseover");
    expect(el.innerHTML).not.toContain("onerror");
    expect(el.innerHTML).not.toContain("<img");
    expect(el.innerHTML).not.toContain("×");
  });

  it("정상 타입·숫자는 그대로 그린다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const threat = {
      id: "t-1",
      type: "ballistic",
      lat: 50,
      lon: 30,
      predictedHeading: 405,
      count: 3.9,
      flying: true,
    } as unknown as NeptunLiveThreat;
    const el = createNeptunThreatBadge(threat, {}) as unknown as FakeEl;
    expect(el.innerHTML).toContain('data-threat-shape="ballistic"');
    expect(el.innerHTML).toContain("transform:rotate(45deg)");
    expect(el.innerHTML).toContain("×3");
  });
});
