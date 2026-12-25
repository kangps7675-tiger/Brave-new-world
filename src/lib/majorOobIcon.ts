/**
 * 전군 편제 지도 마커 — 군종별 다이아몬드 아이콘과 GeoJSON.
 *
 * 디자인: IBM/Bloomberg 터미널 계열의 단색 + 어두운 윤곽. 지도는 어두운 바탕 하나라
 * 군종 색 여섯만 쓰고, 초경량·일반 모드 모두 같은 심볼 레이어를 쓴다.
 * 같은 본부를 공유하는 지휘부는 사이트 하나(점 하나)로 묶는다.
 */
import {
  MAJOR_OOB_SITES,
  type MajorOobBranch,
  type MajorOobSite,
} from "@/data/majorMilitaryOob";

export const MAJOR_OOB_BRANCH_COLOR: Record<MajorOobBranch, string> = {
  joint: "#fbbf24",
  strategic: "#f87171",
  navy: "#60a5fa",
  air: "#38bdf8",
  space: "#c084fc",
  army: "#4ade80",
};

export const MAJOR_OOB_OUTLINE = "#0b1220";
export const MAJOR_OOB_ICON_PX = 22;
export const MAJOR_OOB_SOURCE_ID = "major-oob-source";
export const MAJOR_OOB_LAYER_ID = "major-oob-symbol";

export const MAJOR_OOB_BRANCHES: readonly MajorOobBranch[] = [
  "joint",
  "army",
  "navy",
  "air",
  "space",
  "strategic",
];

export function majorOobIconId(branch: MajorOobBranch): string {
  return `major-oob-${branch}`;
}

export function buildMajorOobFc(
  sites: readonly MajorOobSite[] = MAJOR_OOB_SITES,
  lang: "ko" | "en" = "ko",
) {
  return {
    type: "FeatureCollection" as const,
    features: sites.map((site) => ({
      type: "Feature" as const,
      id: site.siteId,
      properties: {
        siteId: site.siteId,
        country: site.country,
        branch: site.branch,
        label: lang === "en" ? site.hqEn : site.hqKo,
        count: site.nodeIds.length,
      },
      geometry: { type: "Point" as const, coordinates: [site.lng, site.lat] },
    })),
  };
}

/** 다이아몬드(45° 회전 사각형) + 안쪽 점. 2배 해상도로 구워 `pixelRatio: 2`로 등록한다. */
export function drawMajorOobDiamond(branch: MajorOobBranch, px = MAJOR_OOB_ICON_PX): ImageData | null {
  if (typeof document === "undefined") return null;
  const size = px * 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.44;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.lineJoin = "miter";
  ctx.lineWidth = 5;
  ctx.strokeStyle = MAJOR_OOB_OUTLINE;
  ctx.stroke();
  ctx.fillStyle = MAJOR_OOB_BRANCH_COLOR[branch];
  ctx.fill();

  // 안쪽 작은 점 — 합동은 흰 점, 나머지는 어두운 점
  ctx.beginPath();
  ctx.arc(cx, cy, size * (branch === "joint" ? 0.09 : 0.07), 0, Math.PI * 2);
  ctx.fillStyle = branch === "joint" ? "#111827" : MAJOR_OOB_OUTLINE;
  ctx.fill();
  return ctx.getImageData(0, 0, size, size);
}
