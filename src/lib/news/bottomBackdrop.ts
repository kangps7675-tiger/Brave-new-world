/**
 * 하단 뉴스·속보 창 자동 다크 전환 — 창 뒤 지구본이 밝은지 판정한다.
 *
 * ── 왜 readPixels 가 아닌가 ─────────────────────────────────────────
 * 지도 캔버스는 `preserveDrawingBuffer: false` 로 그린다(프레임 예산 절감).
 * 프레임을 벗어나 WebGL 버퍼를 읽으면 빈 값(0,0,0)이 돌아오므로 캔버스 픽셀은 보지 않는다.
 * 대신 지도가 실제로 그리는 바탕과 정확히 같은 규칙을 쓴다:
 *  · 인텔 베이스맵 = 다크 벡터(#161b23 육지 · 낮 햇빛도 알파 0.2 이하의 슬레이트) → 언제나 어둡다.
 *  · 지형 베이스맵 = Blue Marble · Esri 위성 · 밝은 Liberty 벡터 → 낮에 사막·설원·도시가 모두 밝다.
 *    밤이 되면 `night-side-shade` 레이어가 태양 고도로 계산한 알파(0.94)로 지형을 눌러 어두워진다.
 * 그 레이어가 쓰는 `subsolarPoint` · `solarSinElevation` · `nightShadeWeight` 를 그대로 불러
 * 화면 아래(하단 창이 덮는 자리)의 태양 고도만 본다. 외부 호출·프레임 비용은 0 이다.
 */

import {
  nightShadeWeight,
  solarSinElevation,
  subsolarPoint,
  type SubsolarPoint,
} from "@/lib/solarTerminator";
import type { BasemapMode } from "@/lib/basemapMode";

export type BackdropPoint = { lat: number; lng: number };

/**
 * 밤 정도(nightShadeWeight, 0=한낮 ~ 1=한밤)가 이 값보다 낮으면 "밝은 배경".
 * 0.5 는 태양 고도 약 −4.6°(민간 박명) 언저리다 — 해가 진 저녁에도 지형이 아직 밝아
 * 흰 글자가 묻히므로 창을 짙게 간다.
 */
export const BRIGHT_BACKDROP_NIGHT_WEIGHT_MAX = 0.5;

/** 이 베이스맵이 낮에 밝아질 수 있는가. 인텔(다크 벡터)은 낮에도 어둡다 */
export function basemapCanBeBright(basemapMode: BasemapMode): boolean {
  return basemapMode === "terrain";
}

/** 한 지점의 태양 고도가 낮 시간대인가 */
export function isBackdropPointBright(point: BackdropPoint, sun: SubsolarPoint): boolean {
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return false;
  const sin = solarSinElevation(point.lat, point.lng, sun);
  return nightShadeWeight(sin) < BRIGHT_BACKDROP_NIGHT_WEIGHT_MAX;
}

/**
 * 하단 창 뒤가 밝은가 — 지형 베이스맵의 낮 쪽 표본이 하나라도 있으면 참.
 * 표본들은 창이 실제로 덮는 화면 아래 띠에서 뽑는다(`bottomNewsBackdropSamplePoints`).
 */
export function isBottomBackdropBright(options: {
  basemapMode: BasemapMode;
  points: readonly BackdropPoint[];
  atMs: number;
  /** 시험용 주입 — 없으면 atMs 의 태양 직하점 */
  sun?: SubsolarPoint;
}): boolean {
  if (!basemapCanBeBright(options.basemapMode)) return false;
  if (options.points.length === 0) return false;
  const sun = options.sun ?? subsolarPoint(options.atMs);
  return options.points.some((point) => isBackdropPointBright(point, sun));
}

/**
 * 하단 뉴스·속보 창이 덮는 화면 자리 — 아래 띠 가운데의 좌표(px).
 * 창은 가운데 정렬 `min(96vw, 720px)` 이고 바닥에서 ~190px 쯤 솟는다.
 * 그 안의 왼·가운데·오른쪽과 바닥 가까이·조금 위, 여섯 점을 뽑는다.
 */
export function bottomNewsBackdropSamplePoints(
  width: number,
  height: number,
): Array<{ x: number; y: number }> {
  if (!(width > 0) || !(height > 0)) return [];
  const cx = width / 2;
  const half = Math.min(width * 0.44, 320);
  const xs = [cx - half, cx, cx + half];
  const ys = [
    height - Math.min(44, height * 0.06),
    height - Math.min(124, height * 0.16),
  ];
  const out: Array<{ x: number; y: number }> = [];
  for (const y of ys) {
    for (const x of xs) {
      out.push({
        x: Math.max(4, Math.min(width - 4, x)),
        y: Math.max(4, Math.min(height - 4, y)),
      });
    }
  }
  return out;
}

/**
 * 화면 좌표 표본 → 지구본 좌표. 지구본 밖(우주)으로 떨어지는 점은 버린다.
 * `project` 로 되돌렸을 때 화면에서 너무 멀어지면 우주로 나간 점(외삽)으로 본다.
 * 남는 점이 없으면 `fallback`(지도 중심)을 쓴다.
 */
export function sampleBottomBackdropPoints(options: {
  width: number;
  height: number;
  toGlobeCoords: (x: number, y: number) => BackdropPoint | null;
  project?: (point: BackdropPoint) => { x: number; y: number } | null;
  fallback?: BackdropPoint | null;
}): BackdropPoint[] {
  const { width, height, toGlobeCoords, project, fallback } = options;
  const out: BackdropPoint[] = [];
  const slack = Math.max(64, width * 0.08);
  for (const screenPoint of bottomNewsBackdropSamplePoints(width, height)) {
    const ll = toGlobeCoords(screenPoint.x, screenPoint.y);
    if (!ll || !Number.isFinite(ll.lat) || !Number.isFinite(ll.lng)) continue;
    if (project) {
      const back = project(ll);
      if (!back || Math.hypot(back.x - screenPoint.x, back.y - screenPoint.y) > slack) continue;
    }
    out.push(ll);
  }
  if (
    out.length === 0 &&
    fallback &&
    Number.isFinite(fallback.lat) &&
    Number.isFinite(fallback.lng)
  ) {
    return [fallback];
  }
  return out;
}
