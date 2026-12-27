/**
 * NASA FIRMS — MapLibre symbol용 「위성 열감지」 안개 점 스프라이트 (v4, 2026-12-27).
 *
 * 필성 지시(「자연스럽게」 · 「로이터 그래픽스/제인스 디펜스 스타일」):
 *  · FIRMS(위성 열감지) = 옅고 부드러운 앰버/주황 열감지 점. 작은 코어(1.4~2.0px),
 *    낮은 불투명도(0.18~0.25)의 부드러운 후광 → 배경 열 신호처럼 자연스럽게 깔린다.
 *  · 산불·공장 열도 그대로 잡히므로 「폭격 단정 불가」를 툴팁에 명시한다.
 *  · 드론 피격·공습·교전은 이 위에 작고 또렷한 딥 크림슨 단색 마커로 포커스한다
 *    (`src/lib/warEventMarker.ts`). 이 스프라이트는 절대 번쩍이거나 두꺼워지지 않는다.
 */

export type FirmsFireIconCause = "combat" | "exercise" | "none";

/** v4 — 옅은 열감지 안개 점 (구버전 불꽃 스프라이트 캐시 회피) */
export const FIRMS_FIRE_ICON_IDS = {
  combat: "firms-heat-combat-v4",
  exercise: "firms-heat-exercise-v4",
  none: "firms-heat-wildfire-v4",
} as const;

export function firmsFireIconId(cause: string | undefined | null): string {
  if (cause === "combat") return FIRMS_FIRE_ICON_IDS.combat;
  if (cause === "exercise") return FIRMS_FIRE_ICON_IDS.exercise;
  return FIRMS_FIRE_ICON_IDS.none;
}

type FirmsFirePalette = {
  /** 후광 — 옅은 앰버·주황 */
  glow: string;
  /** 후광 바깥 가장자리 — 한 단계 어두운 주황 */
  deep: string;
  /** 코어 둘레 — 부드러운 호박빛 */
  flame: string;
  /** 코어 안쪽 링 — 옅은 금빛 */
  ring: string;
  /** 코어 — 따뜻한 금빛 */
  core: string;
  /** 코어 중심 — 연한 크림 (흰색 아님) */
  hot: string;
};

/** 원인별로 아주 조금씩만 다르다 — 전부 옅은 앰버/주황 계열 */
export const FIRMS_FIRE_PALETTES: Record<FirmsFireIconCause, FirmsFirePalette> = {
  combat: {
    glow: "#e0903a",
    deep: "#b96524",
    flame: "#e59a4a",
    ring: "#eab068",
    core: "#f6d6a0",
    hot: "#fbe9c8",
  },
  exercise: {
    glow: "#e0a04a",
    deep: "#bd7a2c",
    flame: "#e6aa5a",
    ring: "#ecc07a",
    core: "#f7ddb0",
    hot: "#fcf0d4",
  },
  none: {
    glow: "#e0a458",
    deep: "#ba7e34",
    flame: "#e6b06a",
    ring: "#ecc488",
    core: "#f7e0ba",
    hot: "#fcf2da",
  },
};

/** 코어 반지름(32 viewBox) — 표시 크기 32×iconSize 기준 코어 지름 1.4~2.0px 이 나오는 값 */
export const FIRMS_CORE_RADIUS_VB = 3.9;
/** 후광 최대 불투명도 — 「낮은 opacity 0.18~0.25」 */
export const FIRMS_HALO_MAX_OPACITY = 0.24;

function wrap(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 32 32">${body}</svg>`;
}

/**
 * 옅은 안개 점 (앵커 = 중심).
 * 후광(0.24 이하) · 부드러운 코어 그라데이션 · 작은 코어만. 불꽃·연기·번쩍임 없음.
 */
function heatScene(palette: FirmsFirePalette): string {
  const { glow, deep, flame, ring, core, hot } = palette;
  return wrap(`
    <defs>
      <radialGradient id="gGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${glow}" stop-opacity="0.24"/>
        <stop offset="38%" stop-color="${glow}" stop-opacity="0.15"/>
        <stop offset="70%" stop-color="${deep}" stop-opacity="0.06"/>
        <stop offset="100%" stop-color="${deep}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="gCore" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${hot}" stop-opacity="0.94"/>
        <stop offset="30%" stop-color="${core}" stop-opacity="0.82"/>
        <stop offset="58%" stop-color="${ring}" stop-opacity="0.42"/>
        <stop offset="80%" stop-color="${flame}" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="${flame}" stop-opacity="0"/>
      </radialGradient>
    </defs>

    <!-- 옅은 후광 (opacity ≤ 0.24) -->
    <circle cx="16" cy="16" r="15.5" fill="url(#gGlow)"/>

    <!-- 부드러운 코어 + 작은 중심 (1.4~2.0px) -->
    <circle cx="16" cy="16" r="7.2" fill="url(#gCore)"/>
    <circle cx="16" cy="16" r="${FIRMS_CORE_RADIUS_VB}" fill="${core}" opacity="0.78"/>
  `);
}

export const FIRMS_FIRE_SVGS: Record<FirmsFireIconCause, string> = {
  combat: heatScene(FIRMS_FIRE_PALETTES.combat),
  exercise: heatScene(FIRMS_FIRE_PALETTES.exercise),
  none: heatScene(FIRMS_FIRE_PALETTES.none),
};

function loadSvgImage(svg: string, width: number, height: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image(width, height);
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load FIRMS heat SVG"));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

type MapLike = {
  hasImage: (id: string) => boolean;
  addImage: (
    id: string,
    image: HTMLImageElement | ImageBitmap | ImageData,
    options?: { pixelRatio?: number },
  ) => void;
};

/** MapLibre 스타일에 FIRMS 열감지 아이콘 등록 */
export async function ensureFirmsFireImages(map: MapLike): Promise<void> {
  const entries: Array<[FirmsFireIconCause, string]> = [
    ["combat", FIRMS_FIRE_ICON_IDS.combat],
    ["exercise", FIRMS_FIRE_ICON_IDS.exercise],
    ["none", FIRMS_FIRE_ICON_IDS.none],
  ];
  await Promise.all(
    entries.map(async ([cause, id]) => {
      if (map.hasImage(id)) return;
      const img = await loadSvgImage(FIRMS_FIRE_SVGS[cause], 64, 64);
      // 동시에 두 곳이 같은 아이콘을 요청했을 수 있다 — 이미 들어갔으면 다시 더하지 않는다
      if (map.hasImage(id)) return;
      map.addImage(id, img, { pixelRatio: 2 });
    }),
  );
}
