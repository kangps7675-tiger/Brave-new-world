import { describe, expect, it } from "vitest";
import {
  CARRIER_MARKER_ZOOM_SCALE_VAR,
  applyCarrierMarkerZoomScale,
  carrierMarkerZoomScale,
} from "@/lib/carrierMarkerScale";

/**
 * 전역뷰(zoom 1~4)에서 항모·키로프급 아이콘이 수백 km를 덮어
 * 정확한 항구 좌표에서도 육지로 넘쳐 보이던 착시의 배율 곡선.
 */
describe("carrierMarkerZoomScale — 항모 저줌 스케일 보간", () => {
  it("zoom ≤ 2.5는 0.48~0.55×로 고정된다", () => {
    for (const z of [1, 1.5, 2.2, 2.5]) {
      const s = carrierMarkerZoomScale(z);
      expect(s).toBeGreaterThanOrEqual(0.48);
      expect(s).toBeLessThanOrEqual(0.55);
      expect(s).toBe(0.5);
    }
  });

  it("zoom 4.0은 약 0.78×다", () => {
    expect(carrierMarkerZoomScale(4.0)).toBeCloseTo(0.78, 5);
  });

  it("zoom ≥ 5.5는 원크기 1.0×로 돌아온다", () => {
    for (const z of [5.5, 6, 8, 12, 22]) {
      expect(carrierMarkerZoomScale(z)).toBe(1);
    }
  });

  it("구간 사이는 선형 보간이고 zoom이 커질수록 단조 증가한다", () => {
    // 2.5→4.0 구간 중간(3.25) = 0.5 + 0.14
    expect(carrierMarkerZoomScale(3.25)).toBeCloseTo(0.64, 5);
    // 4.0→5.5 구간 중간(4.75) = 0.78 + 0.11
    expect(carrierMarkerZoomScale(4.75)).toBeCloseTo(0.89, 5);

    let prev = -Infinity;
    for (let z = 1; z <= 7; z += 0.1) {
      const s = carrierMarkerZoomScale(z);
      expect(s).toBeGreaterThanOrEqual(prev);
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThanOrEqual(1);
      prev = s;
    }
  });

  it("유한하지 않은 zoom은 원크기로 둔다", () => {
    expect(carrierMarkerZoomScale(Number.NaN)).toBe(1);
    expect(carrierMarkerZoomScale(Number.POSITIVE_INFINITY)).toBe(1);
  });

  it("지도 컨테이너의 CSS 변수에 배율을 심는다", () => {
    const props = new Map<string, string>();
    const target = {
      style: {
        setProperty(name: string, value: string) {
          props.set(name, value);
        },
      },
    };
    applyCarrierMarkerZoomScale(target, 2.2);
    expect(props.get(CARRIER_MARKER_ZOOM_SCALE_VAR)).toBe("0.500");
    applyCarrierMarkerZoomScale(target, 4.0);
    expect(props.get(CARRIER_MARKER_ZOOM_SCALE_VAR)).toBe("0.780");
    applyCarrierMarkerZoomScale(target, 6.0);
    expect(props.get(CARRIER_MARKER_ZOOM_SCALE_VAR)).toBe("1.000");
    // 대상이 없어도 던지지 않는다
    expect(() => applyCarrierMarkerZoomScale(null, 3)).not.toThrow();
  });

  it("직전에 심은 값과 같으면 style.setProperty를 다시 부르지 않는다", () => {
    const calls: Array<[string, string]> = [];
    const target = {
      style: {
        setProperty(name: string, value: string) {
          calls.push([name, value]);
        },
      },
    };
    // 저줌 고정 구간(0.500)은 zoom이 바뀌어도 같은 값 — 처음 한 번만 쓴다
    applyCarrierMarkerZoomScale(target, 1.2);
    applyCarrierMarkerZoomScale(target, 2.0);
    applyCarrierMarkerZoomScale(target, 2.5);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual([CARRIER_MARKER_ZOOM_SCALE_VAR, "0.500"]);

    // 값이 실제로 달라지면 그때만 쓴다
    applyCarrierMarkerZoomScale(target, 4.0);
    expect(calls).toHaveLength(2);
    expect(calls[1]![1]).toBe("0.780");

    // 원크기 구간도 고정
    applyCarrierMarkerZoomScale(target, 5.5);
    applyCarrierMarkerZoomScale(target, 9);
    expect(calls).toHaveLength(3);
    expect(calls[2]![1]).toBe("1.000");
  });

  it("다른 대상은 각자 직전 값을 따로 기억한다", () => {
    const make = () => {
      const calls: string[] = [];
      return {
        calls,
        target: {
          style: {
            setProperty(_name: string, value: string) {
              calls.push(value);
            },
          },
        },
      };
    };
    const a = make();
    const b = make();
    applyCarrierMarkerZoomScale(a.target, 2.0);
    applyCarrierMarkerZoomScale(b.target, 2.0);
    expect(a.calls).toEqual(["0.500"]);
    expect(b.calls).toEqual(["0.500"]);
    applyCarrierMarkerZoomScale(b.target, 4.0);
    expect(a.calls).toEqual(["0.500"]);
    expect(b.calls).toEqual(["0.500", "0.780"]);
  });

  it("유한하지 않은 zoom은 1.000을 한 번만 심는다", () => {
    const calls: string[] = [];
    const target = {
      style: {
        setProperty(_name: string, value: string) {
          calls.push(value);
        },
      },
    };
    expect(applyCarrierMarkerZoomScale(target, Number.NaN)).toBe(1);
    applyCarrierMarkerZoomScale(target, Number.POSITIVE_INFINITY);
    expect(calls).toEqual(["1.000"]);
  });
});
