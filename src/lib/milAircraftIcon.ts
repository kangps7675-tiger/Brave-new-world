import type { MilAircraftRole } from "@/lib/milAircraftKind";
import {
  AIRCRAFT_STROKE,
  CIVIL_FILL,
  CIVIL_SILHOUETTES,
  MIL_AIRCRAFT_MARKER_ICON_SIZE,
  MIL_AIRCRAFT_VIEWBOX,
  MIL_ROLE_COLORS,
  MIL_SILHOUETTES,
  type MilAircraftIconSize,
} from "@/data/milAircraftSilhouettes";

/** 실루엣 한 벌 — 동체 외곽 + 엔진·로터 같은 보조 디테일 */
type SilhouetteShape = {
  body: string;
  accents?: string[];
  /** 로터 허브·로토돔처럼 기체 색으로 칠하고 윤곽을 주는 부품 */
  plates?: string[];
  /** 로터 블레이드 — 아주 가늘어서 윤곽을 주면 알맹이가 묻힌다. 채우기만 한다 */
  rotors?: string[];
  rings?: string[];
};

const VIEWBOX = `${MIL_AIRCRAFT_VIEWBOX.width} ${MIL_AIRCRAFT_VIEWBOX.height}`;

/**
 * 화면에서 윤곽이 보여야 하는 두께(CSS px).
 * 28px 마커든 132px 확대든 **같은 굵기**로 보이게 하려고, viewBox 단위가 아니라 화면 픽셀 기준으로 잡는다.
 */
const SCREEN_STROKE_PX = 0.95;

/**
 * 아이콘을 화면에 그릴 크기(cssSize)를 알면 윤곽 두께를 화면 픽셀 기준으로 환산한다.
 *
 * 예전엔 viewBox 단위 1.1 고정이라, 28px 마커에서는 0.77px로 얇고 132px 확대에서는 3.6px로
 * 뭉툭해졌다. 같은 도형을 크게만 키우면 테두리만 두꺼워지는 그림이 됐던 것.
 * cssSize를 넘기면 어떤 크기에서도 0.95px 근처로 유지된다(최소·최대는 클램프).
 */
function strokeUnits(cssSize: number | undefined, screenPx: number): number | null {
  if (!cssSize || !Number.isFinite(cssSize) || cssSize <= 0) return null;
  const scale = MIL_AIRCRAFT_VIEWBOX.width / cssSize;
  return Math.min(1.6, Math.max(0.16, screenPx * scale));
}

/**
 * Flightradar24식 플랫 실루엣 — 단색 채우기 + 가는 검정 윤곽, 디테일은 반투명 검정.
 *
 * 예전 군용기는 `feGaussianBlur` SVG 필터로 붉은 네온 번짐을 얹고 있었는데,
 * 확대하면 뭉개지고 민항 노랑과 나란히 놓으면 군용만 흐려 보였다. 그래서
 * **군용·민항이 같은 레시피**를 쓰고 **채우기 색만** 팔레트가 정한다.
 * 글로우 필터·defs 는 넣지 않는다.
 */
function flatAircraftSvg(
  shape: SilhouetteShape,
  fill: string,
  size: MilAircraftIconSize,
  cssSize?: number,
): string {
  const { width, height } = size;
  const bodyStroke = strokeUnits(cssSize, SCREEN_STROKE_PX) ?? 1.1;
  const plateStroke = strokeUnits(cssSize, SCREEN_STROKE_PX * 0.82) ?? 0.9;
  const ringStroke = strokeUnits(cssSize, SCREEN_STROKE_PX * 0.78) ?? 0.9;
  const sw = (v: number) => Number(v.toFixed(3));
  const accents = (shape.accents ?? [])
    .map((d) => `<path d="${d}" fill="rgba(0, 0, 0, 0.3)" stroke="none"/>`)
    .join("");
  // 부품(로터 블레이드·로토돔)은 기체 색 채우기 + 같은 검정 윤곽 — 사방 어디 위에서도 형태가 남는다
  const plates = (shape.plates ?? [])
    .map(
      (d) =>
        `<path d="${d}" fill="${fill}" stroke="${AIRCRAFT_STROKE}" stroke-width="${sw(plateStroke)}" stroke-linejoin="round"/>`,
    )
    .join("");
  // 로터 블레이드는 윤곽 없이 채우기만 — 검정 테두리가 붉은 알맹이를 덮어 어두운 바다에서 사라지던 문제
  const rotors = (shape.rotors ?? [])
    .map((d) => `<path d="${d}" fill="${fill}" stroke="none"/>`)
    .join("");
  const rings = (shape.rings ?? [])
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${AIRCRAFT_STROKE}" stroke-width="${sw(ringStroke)}" stroke-opacity="0.75"/>`,
    )
    .join("");
  return `
    <svg width="${width}" height="${height}" viewBox="0 0 ${VIEWBOX}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="${shape.body}" fill="${fill}" stroke="${AIRCRAFT_STROKE}" stroke-width="${sw(bodyStroke)}" stroke-linejoin="round" stroke-linecap="round"/>
      ${accents}
      ${rotors}
      ${plates}
      ${rings}
    </svg>
  `.trim();
}

/** 역할 → 민간 실루엣. helicopter·trainer(경항공기)만 갈리고 나머지는 여객기. */
function civilShape(role: MilAircraftRole): keyof typeof CIVIL_SILHOUETTES {
  if (role === "helicopter") return "helicopter";
  if (role === "trainer") return "light";
  return "airliner";
}

/**
 * 탑다운 항공기 실루엣 SVG (항모 갑판 아이콘과 동일 계열).
 * 코가 viewBox 위쪽(+Y)을 향함 → 마커에서 track으로 회전.
 *
 * military: 역할별 실루엣 + 군용 빨강(MIL_ROLE_COLORS)
 * civil:    여객기/경항공기/헬기 + FR24 노랑(CIVIL_FILL)
 * 두 팔레트의 윤곽·두께·디테일·그림자 처리는 같고 채우기 색만 다르다.
 *
 * options.cssSize 를 넘기면 그 화면 크기에 맞춰 윤곽 두께를 화면 픽셀 기준으로 맞춘다
 * (심볼 레이어는 2배 해상도로 굽지만 cssSize에는 1배 크기를 넘긴다).
 */
export function milAircraftIconSvg(
  role: MilAircraftRole,
  size: MilAircraftIconSize = MIL_AIRCRAFT_MARKER_ICON_SIZE,
  options?: { palette?: "military" | "civil"; cssSize?: number },
): string {
  const palette = options?.palette ?? "military";
  if (palette === "civil") {
    return flatAircraftSvg(
      CIVIL_SILHOUETTES[civilShape(role)],
      CIVIL_FILL,
      size,
      options?.cssSize,
    );
  }
  return flatAircraftSvg(MIL_SILHOUETTES[role], MIL_ROLE_COLORS[role], size, options?.cssSize);
}
