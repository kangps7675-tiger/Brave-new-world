/**
 * 착지 지점 타겟 펄스 — 동심원이 두 번 퍼지는 링. 순수 코드. 그리는 일은 MapGlobeView.
 *
 * 왜 필요한가: 2단 아크로 날아가 착지해도, 화면에는 늘 보던 지도가 있을 뿐이다. 카드를 눌러
 * 도착했다는 사실을 알려 주는 표시가 없으면 "어디로 왔지"에서 끝난다. 착지한 좌표 위에 고리만
 * 두 번 퍼뜨려도 시선이 그 점에 꽂힌다.
 *
 * 규칙:
 *  - 짧다. 2.4초 뒤에는 흔적도 남기지 않는다(지도가 조용해야 다른 레이어가 읽힌다).
 *  - 판정이 아니다. 색·모양은 "여기로 왔다"는 표시일 뿐, 확인·유력·자료 없음과 무관하다.
 *  - 모션 줄이기면 그리지 않는다. MapGlobeView가 prefersReducedMotion을 먼저 본다.
 */

/** 펄스가 살아 있는 시간 */
export const TARGET_PULSE_MS = 2_400;
/** 한 번 퍼지는 시간 — 두 번 돈다 */
export const TARGET_PULSE_CYCLES = 2;
/** 고리 하나가 시작되는 간격(주기의 비율) */
const RING_STAGGER = 0.16;
/** 동시에 보이는 고리 수 */
const RING_COUNT = 3;
/** 고리 색 — 속보 점의 호박색 계열과 같은 값 */
export const TARGET_PULSE_COLOR = "rgba(251, 191, 36, 1)";

export type TargetPulseRing = {
  radiusPx: number;
  opacity: number;
  widthPx: number;
};

export type TargetPulseFrame = {
  /** 바깥에서 안으로 퍼지는 동심원. 바깥 것이 먼저 그려지도록 반지름 큰 순서 */
  rings: TargetPulseRing[];
  /** 중심점 — 고리가 다 퍼진 뒤에도 시선을 붙잡는 작은 점 */
  core: { radiusPx: number; opacity: number };
};

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

/**
 * 울린 뒤 ageMs가 지난 시점의 한 프레임. 수명이 끝났으면 null.
 * radius는 화면 픽셀(circle-pitch-alignment: viewport) 기준이라 줌과 무관하게 같은 크기로 보인다.
 */
export function targetPulseFrame(ageMs: number): TargetPulseFrame | null {
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs >= TARGET_PULSE_MS) return null;

  const fade = 1 - ageMs / TARGET_PULSE_MS;
  const cycleMs = TARGET_PULSE_MS / TARGET_PULSE_CYCLES;
  const withinCycle = (ageMs % cycleMs) / cycleMs;

  const rings: TargetPulseRing[] = [];
  for (let i = RING_COUNT - 1; i >= 0; i -= 1) {
    const local = withinCycle - i * RING_STAGGER;
    if (local < 0) continue;
    const eased = easeOutCubic(Math.min(1, local));
    const opacity = 0.7 * (1 - Math.min(1, local)) ** 1.6;
    if (opacity <= 0.02) continue;
    rings.push({
      radiusPx: 5 + 40 * eased,
      opacity,
      // 퍼질수록 얇아진다 — 굵은 고리가 지도를 가리지 않게
      widthPx: 2.4 - 1.4 * Math.min(1, local),
    });
  }

  return {
    rings,
    core: {
      radiusPx: 3.2,
      opacity: 0.35 + 0.5 * fade,
    },
  };
}

/** GeoJSON feature 목록 — 소스에 그대로 넣는다. 반지름·투명도는 style expression이 읽는다 */
export function targetPulseFeatures(
  lng: number,
  lat: number,
  frame: TargetPulseFrame,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const features: GeoJSON.Feature<GeoJSON.Point>[] = frame.rings.map((ring) => ({
    type: "Feature" as const,
    properties: { r: ring.radiusPx, o: ring.opacity, w: ring.widthPx, kind: "ring" },
    geometry: { type: "Point" as const, coordinates: [lng, lat] },
  }));
  features.push({
    type: "Feature" as const,
    properties: { r: frame.core.radiusPx, o: frame.core.opacity, w: 0, kind: "core" },
    geometry: { type: "Point" as const, coordinates: [lng, lat] },
  });
  return { type: "FeatureCollection" as const, features };
}
