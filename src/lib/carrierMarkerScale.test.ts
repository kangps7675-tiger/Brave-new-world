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
});
