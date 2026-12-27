/**
 * 비군사 전략 인프라 별 — 지도 데이터와 아이콘.
 * 색은 `--cv-infra`(라임, #a3e635)와 같은 값이다. 지도는 어두운 바탕 하나라 색도 하나다.
 * 초경량과 일반 모드 모두 같은 심볼 레이어를 쓴다.
 */
import {
  STRATEGIC_INFRA_SITES,
  type StrategicInfraSite,
} from "@/data/strategicInfraSites";

export const INFRA_STAR_COLOR = "#a3e635";
export const INFRA_STAR_OUTLINE = "#14210a";
export const INFRA_STAR_ICON_ID = "strategic-infra-star";
export const INFRA_STAR_SOURCE_ID = "strategic-infra-source";
export const INFRA_STAR_LAYER_ID = "strategic-infra-star";
export const INFRA_STAR_ICON_PX = 28;

export function buildInfraStarFc(
  sites: readonly StrategicInfraSite[] = STRATEGIC_INFRA_SITES,
) {
  return {
    type: "FeatureCollection" as const,
    features: sites.map((s) => ({
      type: "Feature" as const,
      id: s.id,
      properties: { id: s.id },
      geometry: { type: "Point" as const, coordinates: [s.lng, s.lat] },
    })),
  };
}

/** 오각 별의 꼭짓점. 바깥 반지름 R, 안쪽 r. */
export function starPoints(cx: number, cy: number, R: number, r: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? R : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]);
  }
  return pts;
}

/** 캔버스로 별을 굽는다. 2배 해상도로 만들어 `pixelRatio: 2`로 등록한다. */
export function drawInfraStar(px = INFRA_STAR_ICON_PX): ImageData | null {
  if (typeof document === "undefined") return null;
  const size = px * 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const pts = starPoints(size / 2, size / 2 + 1, size * 0.46, size * 0.2);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = INFRA_STAR_OUTLINE;
  ctx.stroke();
  ctx.fillStyle = INFRA_STAR_COLOR;
  ctx.fill();
  return ctx.getImageData(0, 0, size, size);
}
