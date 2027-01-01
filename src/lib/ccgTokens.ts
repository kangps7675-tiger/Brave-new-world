import type { GlobeModeId } from "@/lib/globeModes";

/**
 * CCG 통일 다크 글라스·매트 옵시디언 토큰 — 2027-01-01 필성 지시
 * (`"요 이미지 안 사진들 처럼 화려한데 통일성 있게 가자구"`)의 TS 쪽 단일 소스.
 *
 * 같은 값이 `src/app/globals.css` `:root`의 `--ccg-*` 변수에 있다(CSS는 그 이름으로, TS는
 * 이 상수로 읽는다). 4모드가 같은 바다·육지·유리 테두리 한 벌을 쓰고, 모드별 포인트 색은
 * 최대 2색이다 — 세 번째 색이 필요해 보이면 그건 포인트가 아니라 잡음이다.
 */
export const CCG_COLORS = {
  ocean: "#05070a",
  land: "#0e131a",
  border: "rgba(255, 255, 255, 0.08)",
  borderStrong: "rgba(255, 255, 255, 0.14)",
  glassBg: "rgba(9, 12, 17, 0.78)",
  glassBgSolid: "rgba(9, 12, 17, 0.94)",
  text: "#e8edf4",
  textMuted: "#8b97a8",
  crimson: "#e5484d",
  warmWhite: "#f4e3c8",
  amber: "#e8b64c",
  cyan: "#38d6ff",
} as const;

export type CcgModeAccents = {
  /** 모드의 주 포인트 색 — 활성 표시·강조선 */
  primary: string;
  /** 보조 포인트 색 — 두 번째이자 마지막 */
  secondary: string;
  /** 이 모드가 화면에 쓰는 포인트 색 전체(항상 2색 이하) */
  colors: readonly [string, string];
};

/**
 * 모드별 포인트 2색 — 왼쪽 금융(1·2)은 앰버·크림슨, 오른쪽 물리(3·4)는 크림슨·웜 화이트·시안 계열.
 *  · 1 시장    — 앰버(차트·확률 바) + 시안(포커스)
 *  · 2 예측    — 크림슨(국가 강조) + 웜 화이트(확률 코어)
 *  · 3 분쟁    — 크림슨(교전·파동) + 앰버(전선·포인트)
 *  · 4 인프라  — 시안(네트워크) + 크림슨(발광선)
 */
export const CCG_MODE_ACCENTS: Readonly<Record<GlobeModeId, CcgModeAccents>> = {
  trader: {
    primary: CCG_COLORS.amber,
    secondary: CCG_COLORS.cyan,
    colors: [CCG_COLORS.amber, CCG_COLORS.cyan],
  },
  prediction: {
    primary: CCG_COLORS.crimson,
    secondary: CCG_COLORS.warmWhite,
    colors: [CCG_COLORS.crimson, CCG_COLORS.warmWhite],
  },
  tactical: {
    primary: CCG_COLORS.crimson,
    secondary: CCG_COLORS.amber,
    colors: [CCG_COLORS.crimson, CCG_COLORS.amber],
  },
  observe: {
    primary: CCG_COLORS.cyan,
    secondary: CCG_COLORS.crimson,
    colors: [CCG_COLORS.cyan, CCG_COLORS.crimson],
  },
};

/**
 * 4 인프라 이중 발광선 — MapLibre 레이어 두겹(`glow` 아래 + `core` 위).
 * 무거운 3D 셰이더 대신 아래층은 굵고 반투명·블러, 위층은 1px 밝은 실선으로 그린다.
 * `staticLineLayer.ts`의 `StaticLineStyle` 모양과 같아 그대로 넘길 수 있다.
 */
export const INFRA_GLOW_LINE = {
  /** 아래층 — 굵고 반투명한 크림슨 번짐 */
  glow: { color: CCG_COLORS.crimson, widthPx: 4.5, opacity: 0.22, blurPx: 3 },
  /** 위층 — 1px 웜 화이트 실선 */
  core: { color: CCG_COLORS.warmWhite, widthPx: 1, opacity: 0.9 },
} as const;
