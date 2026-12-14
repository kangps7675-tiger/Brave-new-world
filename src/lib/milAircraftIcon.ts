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
  /** 로터 블레이드·로토돔처럼 기체 색으로 칠하는 부품 */
  plates?: string[];
  rings?: string[];
};

const VIEWBOX = `${MIL_AIRCRAFT_VIEWBOX.width} ${MIL_AIRCRAFT_VIEWBOX.height}`;

/**
 * Flightradar24식 플랫 실루엣 — 단색 채우기 + 1.1px 검정 윤곽, 디테일은 반투명 검정.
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
): string {
  const { width, height } = size;
  const accents = (shape.accents ?? [])
    .map((d) => `<path d="${d}" fill="rgba(0, 0, 0, 0.3)" stroke="none"/>`)
    .join("");
  // 부품(로터 블레이드·로토돔)은 기체 색 채우기 + 같은 검정 윤곽 — 사방 어디 위에서도 형태가 남는다
  const plates = (shape.plates ?? [])
    .map(
      (d) =>
        `<path d="${d}" fill="${fill}" stroke="${AIRCRAFT_STROKE}" stroke-width="0.9" stroke-linejoin="round"/>`,
    )
    .join("");
  const rings = (shape.rings ?? [])
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${AIRCRAFT_STROKE}" stroke-width="0.9" stroke-opacity="0.75"/>`,
    )
    .join("");
  return `
    <svg width="${width}" height="${height}" viewBox="0 0 ${VIEWBOX}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="${shape.body}" fill="${fill}" stroke="${AIRCRAFT_STROKE}" stroke-width="1.1" stroke-linejoin="round"/>
      ${accents}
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
 */
export function milAircraftIconSvg(
  role: MilAircraftRole,
  size: MilAircraftIconSize = MIL_AIRCRAFT_MARKER_ICON_SIZE,
  options?: { palette?: "military" | "civil" },
): string {
  const palette = options?.palette ?? "military";
  if (palette === "civil") {
    return flatAircraftSvg(CIVIL_SILHOUETTES[civilShape(role)], CIVIL_FILL, size);
  }
  return flatAircraftSvg(MIL_SILHOUETTES[role], MIL_ROLE_COLORS[role], size);
}

