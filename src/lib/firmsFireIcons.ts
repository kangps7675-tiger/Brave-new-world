/**
 * NASA FIRMS — MapLibre symbol용 불꽃 글로우 스프라이트.
 * 짙은 주황~호박~금빛 외곽 번짐 + 중간 불꽃 링 + 밝은 황백색 코어.
 * 연기(회색·검은 번짐)는 그리지 않는다.
 */

export type FirmsFireIconCause = "combat" | "exercise" | "none";

/** v3 — 연기 없는 불꽃 글로우 스타일 (구버전 캐시·연기 스프라이트 회피) */
export const FIRMS_FIRE_ICON_IDS = {
  combat: "firms-fire-combat-v3",
  exercise: "firms-fire-exercise-v3",
  none: "firms-fire-wildfire-v3",
} as const;

export function firmsFireIconId(cause: string | undefined | null): string {
  if (cause === "combat") return FIRMS_FIRE_ICON_IDS.combat;
  if (cause === "exercise") return FIRMS_FIRE_ICON_IDS.exercise;
  return FIRMS_FIRE_ICON_IDS.none;
}

type FirmsFirePalette = {
  /** 외곽 번짐 — 짙은 주황~붉은 주황 */
  glow: string;
  /** 번짐 바깥 가장자리 — 더 붉고 어두운 주황 */
  deep: string;
  /** 불꽃 몸통 — 호박빛 주황 */
  flame: string;
  /** 중간 불꽃 링 — 밝은 호박·금빛 */
  ring: string;
  /** 코어 — 부드러운 금빛 노랑 */
  core: string;
  /** 코어 중심 — 거의 흰 황백색 */
  hot: string;
};

export const FIRMS_FIRE_PALETTES: Record<FirmsFireIconCause, FirmsFirePalette> = {
  combat: {
    glow: "#ff4f1f",
    deep: "#c83e14",
    flame: "#ff7b33",
    ring: "#ff9a45",
    core: "#ffeab8",
    hot: "#fffbe8",
  },
  exercise: {
    glow: "#ff9b2a",
    deep: "#cc7418",
    flame: "#ffb044",
    ring: "#ffc862",
    core: "#fff3c6",
    hot: "#fffdea",
  },
  none: {
    glow: "#ff7a1e",
    deep: "#d0521a",
    flame: "#ff9236",
    ring: "#ffb350",
    core: "#fff0c2",
    hot: "#fffbe6",
  },
};

function wrap(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 32 32">${body}</svg>`;
}

/**
 * 용암처럼 번지는 개별 점 광원 (앵커 = 중심).
 * 한 장 안에 외곽 번짐 글로우 · 중간 불꽃 링 · 밝은 코어를 겹쳐 그린다.
 * 크기는 FIRMS_ICON_SIZE_BY_ZOOM(줌) × iconSizeFactor(FRP 강도)가 함께 키운다.
 */
function fireScene(palette: FirmsFirePalette): string {
  const { glow, deep, flame, ring, core, hot } = palette;
  return wrap(`
    <defs>
      <radialGradient id="gGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${glow}" stop-opacity="0.44"/>
        <stop offset="36%" stop-color="${glow}" stop-opacity="0.3"/>
        <stop offset="68%" stop-color="${deep}" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="${deep}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="gRing" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${ring}" stop-opacity="0.34"/>
        <stop offset="42%" stop-color="${ring}" stop-opacity="0.54"/>
        <stop offset="62%" stop-color="${ring}" stop-opacity="0.86"/>
        <stop offset="80%" stop-color="${flame}" stop-opacity="0.5"/>
        <stop offset="100%" stop-color="${glow}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="gCore" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${hot}" stop-opacity="1"/>
        <stop offset="28%" stop-color="${core}" stop-opacity="1"/>
        <stop offset="52%" stop-color="${core}" stop-opacity="0.86"/>
        <stop offset="74%" stop-color="${ring}" stop-opacity="0.5"/>
        <stop offset="90%" stop-color="${flame}" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="${flame}" stop-opacity="0"/>
      </radialGradient>
    </defs>

    <!-- 외곽 번짐 글로우 -->
    <circle cx="16" cy="16" r="15.5" fill="url(#gGlow)"/>

    <!-- 중간 불꽃 링 -->
    <circle cx="16" cy="16" r="9.2" fill="url(#gRing)"/>

    <!-- 밝은 황백색·금빛 코어 -->
    <circle cx="16" cy="16" r="6.8" fill="url(#gCore)"/>
    <circle cx="16" cy="16" r="2.2" fill="${hot}" opacity="0.95"/>
  `);
}

export const FIRMS_FIRE_SVGS: Record<FirmsFireIconCause, string> = {
  combat: fireScene(FIRMS_FIRE_PALETTES.combat),
  exercise: fireScene(FIRMS_FIRE_PALETTES.exercise),
  none: fireScene(FIRMS_FIRE_PALETTES.none),
};

function loadSvgImage(svg: string, width: number, height: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image(width, height);
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load FIRMS fire SVG"));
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

/** MapLibre 스타일에 FIRMS 불꽃 글로우 아이콘 등록 */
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
