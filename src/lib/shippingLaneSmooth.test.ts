import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { TransportPath, TransportPathPoint } from "@/data/geoTypes";
import { expandTransportPaths } from "@/lib/compactData";
import { isLandLngLat } from "@/lib/landMask1deg";
import {
  bridgeShippingLaneGaps,
  densifyShippingLanePoints,
  roundShippingLaneCorners,
  shippingBridgeLandFree,
  shippingSegmentDeg,
  smoothShippingLanes,
  smoothShippingLanePath,
  SHIPPING_CORNER_FILLET_RATIO,
  SHIPPING_CORNER_MAX_FILLET_DEG,
  SHIPPING_DENSIFY_MAX_SEGMENT_DEG,
  SHIPPING_GAP_BRIDGE_MAX_DEG,
  type ShippingLngLat,
} from "@/lib/shippingLaneSmooth";

function lane(id: string, pts: Array<[number, number]>): TransportPath {
  const points: TransportPathPoint[] = pts.map(([lng, lat]) => ({ lng, lat }));
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return {
    id,
    kind: "shipping-lane",
    name: null,
    scalerank: 2,
    lengthKm: null,
    bbox: {
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
      minLng: Math.min(...lngs),
      maxLng: Math.max(...lngs),
    },
    points,
  };
}

function xy(p: TransportPathPoint): ShippingLngLat {
  return [p.lng, p.lat];
}

/** 점에서 원본 폴리라인(경위도, 위도 cos 보정)까지 최소 거리(도) — 원본 선분 위인지 판정용 */
function pointToPolylineDeg(p: ShippingLngLat, poly: TransportPathPoint[]): number {
  const k = Math.cos((p[1] * Math.PI) / 180);
  const px = p[0] * k;
  const py = p[1];
  let best = Infinity;
  for (let i = 1; i < poly.length; i += 1) {
    const a = poly[i - 1]!;
    const b = poly[i]!;
    const ax = a.lng * k;
    const ay = a.lat;
    const bx = b.lng * k;
    const by = b.lat;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
    const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    if (d < best) best = d;
  }
  return best;
}

describe("해상 항로 연속화 — 긴 선분 세분화(원본 선분 위에서만)", () => {
  it("긴 선분을 ≤0.5° 간격으로 나누고 원본 꼭짓점·끝점은 정확히 보존한다", () => {
    const out = densifyShippingLanePoints([[0, 0], [10, 0], [10, 10]]);
    expect(out[0]).toEqual([0, 0]);
    expect(out[out.length - 1]).toEqual([10, 10]);
    expect(out).toContainEqual([10, 0]);
    expect(out.length).toBeGreaterThan(20);
    for (let i = 1; i < out.length; i += 1) {
      expect(shippingSegmentDeg(out[i - 1]!, out[i]!)).toBeLessThanOrEqual(
        SHIPPING_DENSIFY_MAX_SEGMENT_DEG + 1e-9,
      );
    }
    // 중간점은 전부 원본 선분 위(위도 0 또는 경도 10) — 새로운 우회 좌표는 만들지 않는다
    for (const [lng, lat] of out) expect(lat === 0 || lng === 10).toBe(true);
  });

  it("날짜변경선을 넘는 선분도 ±180 안에서 짧게 이어진다", () => {
    const out = densifyShippingLanePoints([[179.6, 10], [-179.6, 10]]);
    for (const [lng] of out) {
      expect(lng).toBeGreaterThanOrEqual(-180);
      expect(lng).toBeLessThanOrEqual(180);
    }
    for (let i = 1; i < out.length; i += 1) {
      expect(shippingSegmentDeg(out[i - 1]!, out[i]!)).toBeLessThanOrEqual(
        SHIPPING_DENSIFY_MAX_SEGMENT_DEG + 1e-9,
      );
    }
    expect(out[out.length - 1]).toEqual([-179.6, 10]);
  });

  it("연속 중복 좌표는 하나만 남긴다", () => {
    const out = densifyShippingLanePoints([[0, 0], [0, 0], [0.2, 0]]);
    expect(out).toEqual([[0, 0], [0.2, 0]]);
  });
});

describe("해상 항로 연속화 — 꺾임 라운딩(육지 마스크 검증)", () => {
  it("바다 위 16°~140° 코너는 2차 베지어 필렛으로 둥글게 — 원본 꺾임점 제거·필렛 반지름 ≤0.08°", () => {
    const out = roundShippingLaneCorners([[140, 20], [145, 20], [145, 25]]);
    expect(out[0]).toEqual([140, 20]);
    expect(out[out.length - 1]).toEqual([145, 25]);
    expect(out.some(([lng, lat]) => lng === 145 && lat === 20)).toBe(false);
    const mid = out.slice(1, -1);
    expect(mid.length).toBeGreaterThanOrEqual(3);
    for (const p of mid) {
      expect(shippingSegmentDeg([145, 20], p)).toBeLessThanOrEqual(
        SHIPPING_CORNER_MAX_FILLET_DEG + 1e-6,
      );
      // 필렛 위 점은 모두 바다(1° 육지 마스크)
      expect(isLandLngLat(p[0], p[1])).toBe(false);
    }
    // 필렛은 인접 선분의 25%를 넘지 않는다
    expect(SHIPPING_CORNER_FILLET_RATIO).toBeLessThanOrEqual(0.25);
  });

  it("육지 코너는 필렛하지 않고 원본 꼭짓점을 그대로 둔다", () => {
    const src: ShippingLngLat[] = [[10, 20], [15, 20], [15, 25]];
    expect(isLandLngLat(15, 20)).toBe(true); // 아프리카 내륙 코너
    expect(roundShippingLaneCorners(src)).toEqual(src);
  });

  it("완만한 굴곡(<16°)과 180° 되돌림 스파이크(>140°)는 건드리지 않는다", () => {
    const gentle: ShippingLngLat[] = [[140, 20], [145, 20.02], [150, 20]];
    expect(roundShippingLaneCorners(gentle)).toEqual(gentle);
    const reversal: ShippingLngLat[] = [[140, 20], [145, 20], [140, 20]];
    expect(roundShippingLaneCorners(reversal)).toEqual(reversal);
  });
});

describe("해상 항로 연속화 — 작은 틈 연속화(상호 최근접·육지 무관통만)", () => {
  it("서로 최근접인 0.002°~0.15° 틈은 상대 끝점을 덧붙여 선이 맞닿는다 (원본 불변)", () => {
    const a = lane("a", [[140, 20], [145, 20]]);
    const b = lane("b", [[145.05, 20], [150, 20]]);
    const out = bridgeShippingLaneGaps([a, b]);
    expect(out[0]!.points.length).toBe(3);
    const joined = out[0]!.points[out[0]!.points.length - 1]!;
    expect(joined).toEqual({ lng: 145.05, lat: 20 });
    expect(shippingSegmentDeg(xy(joined), xy(out[1]!.points[0]!))).toBe(0);
    expect(a.points.length).toBe(2); // 입력 객체는 변형하지 않는다
  });

  it("허용 간격(0.15°)을 넘는 틈은 잇지 않는다", () => {
    const a = lane("a", [[140, 20], [145, 20]]);
    const far = lane("b", [[145.3, 20], [150, 20]]);
    const out = bridgeShippingLaneGaps([a, far]);
    expect(out[0]!.points.length).toBe(2);
    expect(out[1]!.points.length).toBe(2);
    expect(SHIPPING_GAP_BRIDGE_MAX_DEG).toBeLessThanOrEqual(0.15);
  });

  it("최근접이 서로 다르면(삼각 근접) 잇지 않는다", () => {
    // a.end(145,20)의 최근접은 b.start(145.05,20)지만 b.start의 최근접은 c.start(145.06,20) → a-b는 비상호
    const a = lane("a", [[140, 20], [145, 20]]);
    const b = lane("b", [[145.05, 20], [150, 20]]);
    const c = lane("c", [[145.06, 20], [150, 25]]);
    const out = bridgeShippingLaneGaps([a, b, c]);
    expect(out[0]!.points.length).toBe(2); // a는 그대로
  });

  it("육지를 지나는 연결선은 잇지 않는다 (1° 육지 마스크)", () => {
    // (10,40)→(14,43): 양 끝은 바다지만 사이에 육지(이탈리아 반도)를 지난다
    expect(shippingBridgeLandFree([10, 40], [14, 43])).toBe(false);
    expect(shippingBridgeLandFree([145, 20], [145.05, 20])).toBe(true);
    expect(shippingBridgeLandFree([15, 20], [15.05, 20])).toBe(false); // 육지 셀 끝점
  });

  it("해상 항로가 아닌 경로는 손대지 않는다", () => {
    const other: TransportPath = { ...lane("x", [[0, 0], [5, 0], [5, 5]]), kind: "submarine-cable" };
    expect(smoothShippingLanePath(other)).toBe(other);
  });
});

describe("해상 항로 연속화 — 실데이터(shipping-lanes.json 239구간)", () => {
  const raw = JSON.parse(
    readFileSync(join(process.cwd(), "public/data/shipping-lanes.json"), "utf8"),
  ) as Parameters<typeof expandTransportPaths>[0];
  const original = expandTransportPaths(raw);
  const smoothed = smoothShippingLanes(original);

  it("모든 선분이 ≤0.6° · 좌표 수 증가 · 239구간 순서 유지 · 좌표 범위 정상", () => {
    expect(original.length).toBe(239);
    expect(smoothed.length).toBe(239);
    expect(smoothed.map((p) => p.id)).toEqual(original.map((p) => p.id));
    let before = 0;
    let after = 0;
    let maxSeg = 0;
    let longBefore = 0;
    for (let i = 0; i < smoothed.length; i += 1) {
      const before1 = original[i]!.points;
      const pts = smoothed[i]!.points;
      before += before1.length;
      after += pts.length;
      for (let k = 1; k < before1.length; k += 1) {
        if (shippingSegmentDeg(xy(before1[k - 1]!), xy(before1[k]!)) > 1) longBefore += 1;
      }
      for (const pt of pts) {
        expect(Number.isFinite(pt.lng)).toBe(true);
        expect(Number.isFinite(pt.lat)).toBe(true);
        expect(Math.abs(pt.lng)).toBeLessThanOrEqual(180);
        expect(Math.abs(pt.lat)).toBeLessThanOrEqual(90);
      }
      for (let k = 1; k < pts.length; k += 1) {
        maxSeg = Math.max(maxSeg, shippingSegmentDeg(xy(pts[k - 1]!), xy(pts[k]!)));
      }
    }
    expect(longBefore).toBeGreaterThan(500); // 원본은 1° 넘는 직선 척추가 수백 개
    expect(before).toBe(28766);
    expect(after).toBeGreaterThan(before);
    expect(maxSeg).toBeLessThanOrEqual(0.6); // 원본 최대 53.7° → 전부 촘촘히
  });

  it("필렛·틈 연결이 새로 밟는 육지 0건 — 육지로 걸린 점은 전부 원본 선분 위(세분화 점)뿐", () => {
    let landPoints = 0;
    for (let i = 0; i < smoothed.length; i += 1) {
      const orig = original[i]!.points;
      const pts = smoothed[i]!.points;
      for (const p of pts) {
        if (!isLandLngLat(p.lng, p.lat)) continue;
        landPoints += 1;
        // 육지 셀에 걸린 점은 원본 선분 위(세분화 점)일 때만 허용 — 필렛·연결점이면 실패
        expect(pointToPolylineDeg(xy(p), orig)).toBeLessThanOrEqual(1e-6);
      }
    }
    expect(landPoints).toBeGreaterThan(0); // 원본 자체가 해안 근처 좌표를 포함
  });

  it("원본 끝점은 그대로거나(틈 연결 시) 0.15° 이내 상대 끝점으로만 이어진다", () => {
    let bridged = 0;
    for (let i = 0; i < smoothed.length; i += 1) {
      const o = original[i]!.points;
      const s = smoothed[i]!.points;
      const oStart = xy(o[0]!);
      const oEnd = xy(o[o.length - 1]!);
      const sStart = xy(s[0]!);
      const sEnd = xy(s[s.length - 1]!);
      const dStart = shippingSegmentDeg(oStart, sStart);
      const dEnd = shippingSegmentDeg(oEnd, sEnd);
      expect(dStart).toBeLessThanOrEqual(SHIPPING_GAP_BRIDGE_MAX_DEG + 1e-9);
      expect(dEnd).toBeLessThanOrEqual(SHIPPING_GAP_BRIDGE_MAX_DEG + 1e-9);
      if (dStart > 1e-9) bridged += 1;
      if (dEnd > 1e-9) bridged += 1;
    }
    // 실데이터에서 안전 조건(상호 최근접·0.15° 이내·육지 무관통)을 만족한 틈만 이어졌다
    expect(bridged).toBeGreaterThan(0);
    expect(bridged).toBeLessThan(12);
  });

  it("같은 입력을 다시 넓혀도(WeakMap 캐시) 같은 결과 — 토글·리렌더에 안정", () => {
    const again = smoothShippingLanes(original);
    expect(again.map((p) => p.points.length)).toEqual(smoothed.map((p) => p.points.length));
    expect(smoothShippingLanePath(original[0]!)).toBe(smoothShippingLanePath(original[0]!));
  });
});
