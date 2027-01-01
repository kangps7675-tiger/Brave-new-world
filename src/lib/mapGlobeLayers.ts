import type { FeatureCollection, LineString, Point, Polygon } from "geojson";
import { splitAntimeridianCoordinates } from "@/lib/antimeridianLine";

type Accessor<T, R> = (item: T) => R;

/** MapLibre paint/layout expression (zoom-aware sizing) */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ZoomExpr = any;

function asFn<T, R>(value: unknown, fallback: Accessor<T, R>): Accessor<T, R> {
  return typeof value === "function" ? (value as Accessor<T, R>) : fallback;
}

/**
 * 2026-12-27 필성 지시 — 「확대하면 레이어들이 커져」 → 「낮춰 극단적으로」.
 *
 * 예전에는 angular × 2^zoom 식이라 상한(점 반지름 48px · 선 26px)이 있어도 지구본에서
 * 줌 4~5만 넘으면 바로 걸려, 점이 96px 원으로 번지고 선이 26px 띠가 되어 화면을 덮었다.
 * 이제는 저줌~고줌의 화면 픽셀 크기를 표로 정하고, 어느 줌에서도 아래 상한을 넘지 않는다.
 * (초정밀 OSINT 터미널 시안 — 확대해도 레이어가 커지지 않는다)
 */
export const MAX_POINT_RADIUS_PX = 2.8;
/** 항구·공항 점 상한 */
export const MAX_TINY_POINT_RADIUS_PX = 2.2;
/** 군사기지 점 상한 */
export const MAX_SMALL_POINT_RADIUS_PX = 2.4;
/** map-points-glow 후광 반지름 상한 — 작고 또렷한 pinpoint 빛(2027-01-01 지시로 8 → 5.5px) */
export const MAX_GLOW_HALO_RADIUS_PX = 5.5;
/** map-rings 일반 링(열점·클러스터) 반지름 상한 */
export const MAX_RING_RADIUS_PX = 12;
/** map-paths 선 굵기 상한 */
export const MAX_PATH_LINE_WIDTH_PX = 1.4;

/** 해저 케이블만 — 줌인 시 가늘어짐. */
const CABLE_KINDS = new Set(["submarine-cable"]);
/** 송유·가스·해저관 */
const PIPELINE_KINDS = new Set([
  "oil-pipeline",
  "gas-pipeline",
  "subsea-pipeline",
]);
/** 축 연결 호 */
const FLOW_ARC_KINDS = new Set(["axis-link"]);
/** DFC·BRI */
const CORRIDOR_KINDS = new Set(["bri-trade", "us-dfc-supply"]);
/** 상업 해상 항로(shipping-lane·maritime-route) — maritime-flow 전용 레이어 */
const MARITIME_KINDS = new Set(["shipping-lane", "maritime-route"]);

/**
 * 해저 케이블 — 일반 path와 반대:
 * 줌아웃(멀리) 0.6px → 줌인(가까이) 0.42px로 가늘어짐.
 */
export function cableInverseLineWidth(zoom: number): number {
  const z = Number.isFinite(zoom) ? zoom : 2;
  const t = Math.max(0, Math.min(1, (z - 1.2) / 12.8));
  const farPx = 0.6;
  const nearPx = 0.42;
  return farPx + (nearPx - farPx) * t;
}

/**
 * ⚠️ MapLibre 표현식 규칙 (실측으로 발견한 버그, 2026-07-29)
 *
 * `["zoom"]`은 **최상위 `interpolate`/`step`의 직접 입력**으로만 쓸 수 있다.
 * 산술식 안에 중첩하면 `addLayer`가 검증에서 던지고 **레이어가 지도에 아예
 * 올라가지 않는다.** 프로덕션 콘솔에 이 에러가 반복 기록되고 있었다:
 *
 *   layers.map-paths.paint.line-width: "zoom" expression may only be used as
 *   input to a top-level "step" or "interpolate" expression.
 *
 * 이전 코드는 `["*", ["^", 2, ["-", ["zoom"], 0.5]], 14]`처럼 zoom을 중첩해서
 * 썼다. TypeScript는 `ZoomExpr = any`라 못 잡고, tsc·vitest·build도 전부
 * 통과한다 — **런타임 스타일 검증에서만 드러난다.**
 *
 * ── 수정 방식 ──────────────────────────────────────────────────────
 * 최상위 `interpolate`로 바꾸고, **각 줌 스톱의 출력값**에서 feature 속성
 * (`angularRadius` 등)과 클램프를 계산한다.
 *
 * 클램프를 interpolate **밖**에 두면(`["min", MAX, [interpolate…]]`) zoom이
 * 최상위가 아니게 되어 **같은 에러가 난다.** 반드시 스톱 안쪽에 둘 것.
 */

/** 줌 스톱 — 지구본에서 실제로 쓰이는 범위 */
const ZOOM_STOPS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22];

/** 표 보간 — 스톱 밖은 양 끝값으로 고정 */
function lerpTable(stops: Array<[number, number]>, z: number): number {
  if (z <= stops[0]![0]) return stops[0]![1];
  const last = stops[stops.length - 1]!;
  if (z >= last[0]) return last[1];
  for (let i = 0; i < stops.length - 1; i += 1) {
    const [z0, v0] = stops[i]!;
    const [z1, v1] = stops[i + 1]!;
    if (z >= z0 && z <= z1) {
      const t = z1 === z0 ? 0 : (z - z0) / (z1 - z0);
      return v0 + (v1 - v0) * t;
    }
  }
  return last[1];
}

/** MapLibre paint — 줌 중에도 끊김 없이 점 크기 추적 (GeoJSON 재빌드 불필요) */
/** 항구·공항 점의 각반경(이 값 미만이면 아주 작은 점) — MapGlobeView의 PORT_AIRPORT_ANGULAR_RADIUS와 맞춘다 */
export const TINY_DOT_ANGULAR_RADIUS_MAX = 0.0002;
/** 군사기지 점 각반경(0.0003) 상한 — MapGlobeView의 SMALL_DOT_ANGULAR_RADIUS와 맞춘다 */
export const SMALL_DOT_ANGULAR_RADIUS_MAX = 0.001;

/**
 * map-points 코어 점 반지름(px) — 저줌 1.0~1.5px → 고줌 최대 2.2~2.8px.
 * 항구·공항(tiny) · 군사기지(small) · 글로우 코어(glow) · 일반 점 순으로 조금씩 크다.
 */
const POINT_RADIUS_TABLES: Record<"tiny" | "small" | "glow" | "generic", Array<[number, number]>> = {
  tiny: [[1.5, 1.0], [2, 1.0], [6, 1.15], [9, 1.5], [11, 1.9], [13, 2.2], [22, 2.2]],
  small: [[1.5, 1.2], [2, 1.2], [6, 1.45], [9, 1.8], [11, 2.15], [13, 2.4], [22, 2.4]],
  glow: [[1.5, 1.4], [2, 1.4], [4, 1.7], [6, 2.0], [8, 2.4], [10, 2.7], [13, 2.8], [22, 2.8]],
  generic: [[1.5, 1.5], [2, 1.5], [4, 1.8], [6, 2.1], [8, 2.4], [10, 2.7], [13, 2.8], [22, 2.8]],
};

export const CIRCLE_RADIUS_BY_ZOOM: ZoomExpr = (() => {
  const stops: unknown[] = [];
  for (const z of ZOOM_STOPS) {
    stops.push(z, [
      "case",
      ["<", ["get", "angularRadius"], TINY_DOT_ANGULAR_RADIUS_MAX],
      lerpTable(POINT_RADIUS_TABLES.tiny, z),
      ["<", ["get", "angularRadius"], SMALL_DOT_ANGULAR_RADIUS_MAX],
      lerpTable(POINT_RADIUS_TABLES.small, z),
      ["has", "glow"],
      lerpTable(POINT_RADIUS_TABLES.glow, z),
      lerpTable(POINT_RADIUS_TABLES.generic, z),
    ]);
  }
  return ["interpolate", ["linear"], ["zoom"], ...stops];
})();

/**
 * map-points-glow — 인프라 점 뒤 pinpoint 빛무리 반지름(px).
 * 2027-01-01 지시(「인프라 포인트 원형 글로우도 … 작고 또렷한 pinpoint 빛으로 절제」) —
 * 저줌 2~3px → 고줌 최대 5.2px(상한 5.5px). 예전 8px 호광보다 한 사이즈 작아 마커가 뭉치지 않는다.
 */
export const GLOW_HALO_RADIUS_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"],
  1.5, 2, 3, 2.4, 5, 3, 8, 3.8, 12, 4.6, 16, 5.2,
];

/** map-points-glow 불투명도 — pinpoint 빛은 은은하게만 (고줌엔 더 옅게) */
export const GLOW_HALO_OPACITY_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"],
  1.5, 0.32, 4, 0.28, 8, 0.22, 12, 0.18,
];

/** 해역 경보 링 — 지리를 가리지 않게 줌인할수록 화면 반지름이 줄어든다 */
export const SEA_ALERT_RING_KINDS = new Set(["choke-glow", "ship-movement"]);

export const SEA_ALERT_RING_RADIUS_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"],
  1.5, 22, 3, 24, 4, 20, 5, 15, 6, 11, 7, 8.5, 8, 7, 10, 5.5, 12, 4.5,
];

/**
 * 해역 경보 링 채움 — 줌인할수록 옅게(아래 지리·선박이 비쳐 보이게).
 * 전역 저줌(1.5~3.4)에서는 링끼리 겹쳐 덩어리로 보이지 않게 가장 옅게 둔다(2026-12-26).
 */
export const SEA_ALERT_RING_OPACITY_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"],
  1.5, 0.16, 3.4, 0.2, 4, 0.26, 6, 0.16, 8, 0.08, 10, 0.05,
];

/**
 * 지구본 저줌의 채움 링(클러스터·분쟁·열점 반경 · `map-rings`) — 2026-12-26, 필성 지시.
 *
 * 예전엔 줌과 무관하게 `circle-opacity: 0.35`라 우크라이나·중동에서 여러 링이 겹쳐 꽉 찬
 * 주황·빨강 원 덩어리가 됐다. 전역 저줌에서는 채움을 크게 낮추고 얇은 반투명 테두리 위주로
 * 둔다. 고줌에서도 채움은 0.2 이하로 낮게 유지한다(2026-12-27 「낮춰 극단적으로」).
 */
export const RING_FILL_OPACITY_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"],
  1.5, 0.06, 3.4, 0.1, 5, 0.16, 7, 0.2, 10, 0.16, 14, 0.12,
];

/** 지구본 저줌의 링 테두리 — 얇은 선이 남아 “어디가 끓는지”를 그린다 */
export const RING_STROKE_OPACITY_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"],
  1.5, 0.5, 3.4, 0.62, 5, 0.85, 7, 1,
];

/** 링 테두리 굵기(px) — 0.7~1px 얇은 고리 */
export const RING_STROKE_WIDTH_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"],
  1.5, 0.7, 8, 1,
];

/**
 * 일반 열점·클러스터 링 반지름(px) — 각반경 비례는 유지하되 어느 줌에서도 12px 상한.
 * (줌 4~5에서 48px로 고정되던 링이 확대하면 원 덩어리로 화면을 덮었다)
 */
const RING_FACTOR_TABLE: Array<[number, number]> = [
  [0, 14], [1.5, 14], [3, 15], [5, 15], [7, 14], [10, 13], [14, 12], [22, 12],
];

export const RING_RADIUS_BY_ZOOM: ZoomExpr = (() => {
  const stops: unknown[] = [];
  for (const z of ZOOM_STOPS) {
    stops.push(z, [
      "min",
      MAX_RING_RADIUS_PX,
      ["max", 4, ["*", ["get", "angularRadius"], lerpTable(RING_FACTOR_TABLE, z)]],
    ]);
  }
  return ["interpolate", ["linear"], ["zoom"], ...stops];
})();

/**
 * 기본 path 굵기 계수 — strokeAngular(0.4~3.6)에 곱해 저줌 0.4~0.65px · 고줌 ≤1.4px.
 */
const DEFAULT_PATH_FACTOR_TABLE: Array<[number, number]> = [
  [0, 0.16], [1.5, 0.18], [3, 0.22], [5, 0.3], [7, 0.42], [10, 0.6], [14, 0.72], [22, 0.72],
];
/** 기본 path 굵기 바닥(px) */
const PATH_WIDTH_FLOOR_PX = 0.4;

/** 일반 path 굵기(px) — 저줌 0.4~0.65 → 고줌 최대 1.4 */
export const LINE_WIDTH_BY_ZOOM: ZoomExpr = (() => {
  const stops: unknown[] = [];
  for (const z of ZOOM_STOPS) {
    const factor = lerpTable(DEFAULT_PATH_FACTOR_TABLE, z);
    stops.push(z, [
      "min",
      MAX_PATH_LINE_WIDTH_PX,
      ["max", PATH_WIDTH_FLOOR_PX, ["*", ["get", "strokeAngular"], factor]],
    ]);
  }
  return ["interpolate", ["linear"], ["zoom"], ...stops];
})();

/**
 * 케이블 core — 2027-01-01 「인프라 레이어도 은은하게」 지시로 1~1.2px 얇은 실선.
 * 예전 0.6→0.42px 은 서브픽셀이라 넓은 aura 없이는 끊게 보였다 — 이제 aura(아래 glow)가 빛을 만들고
 * 코어는 1px 안팎의 또렷한 실선으로 자리를 잡는다. 고줌에서도 1.15px을 넘지 않는다.
 */
export const CABLE_LINE_WIDTH_BY_ZOOM: ZoomExpr = [
  "interpolate",
  ["linear"],
  ["zoom"],
  1.2, 1.0,
  5, 1.05,
  9, 1.1,
  14, 1.15,
];

/** DFC·BRI 코리도어 — 지도에서는 회랑 탭으로 빠졌지만, 만약 그려져도 1.3px 상한 */
export const CORRIDOR_LINE_WIDTH_BY_ZOOM: ZoomExpr = [
  "interpolate",
  ["linear"],
  ["zoom"],
  1, 1.0,
  3, 1.1,
  6, 1.2,
  10, 1.3,
];

/** 축 연결 — 지도에서는 회랑 탭으로 빠졌지만, 만약 그려져도 1.3px 상한 */
export const FLOW_ARC_LINE_WIDTH_BY_ZOOM: ZoomExpr = [
  "interpolate",
  ["linear"],
  ["zoom"],
  1, 1.0,
  3, 1.1,
  6, 1.2,
  10, 1.3,
];

const CABLE_TABLE: Array<[number, number]> = [
  [1.2, 1.0],
  [5, 1.05],
  [9, 1.1],
  [14, 1.15],
];
const FLOW_TABLE: Array<[number, number]> = [
  [1, 1.0],
  [3, 1.1],
  [6, 1.2],
  [10, 1.3],
];
/** DFC·BRI — 지도 오버레이에서는 걷어 냈지만 표는 1.3px 상한으로 맞춰 둔다 */
const CORRIDOR_TABLE: Array<[number, number]> = [
  [1, 1.0],
  [3, 1.1],
  [6, 1.2],
  [10, 1.3],
];
/** 파이프 — 2027-01-01 은은한 인프라 지시로 1.0→1.3px 얇은 실선 */
const PIPELINE_TABLE: Array<[number, number]> = [
  [1.2, 1.0],
  [4, 1.05],
  [7, 1.15],
  [10, 1.25],
  [14, 1.3],
];
/**
 * 해상 항로(maritime-flow) 코어 — 2026-12-27 「해상항로 레이어는 끊어지게 말고 부드럽게」.
 * #1326 픽셀 상한(≤1.4px)은 그대로 지키되, 0.4px 바닥에 걸려 저투명과 겹쳐 점선처럼
 * 끊겨 보이던 코어를 0.85px 이상으로 올려 이어지게 한다.
 * Major(0.72) > Middle(0.52) > Minor(0.38) 위계는 strokeAngular 계수로 유지.
 */
const MARITIME_FACTOR_TABLE: Array<[number, number]> = [
  [1.5, 0.95],
  [3, 1.05],
  [5, 1.2],
  [7, 1.4],
  [10, 1.65],
  [14, 1.9],
  [22, 1.9],
];
/** 해상 항로 코어 굵기 바닥(px) — 이 아래로 내려가면 서브픽셀 안티에일리어싱으로 끊겨 보인다 */
export const MARITIME_PATH_WIDTH_FLOOR_PX = 0.85;

/**
 * ⚠️ 중첩 순서가 중요하다.
 *
 * 이전 코드는 `case` **안에** zoom interpolate를 넣었다:
 *   ["case", …, CABLE_LINE_WIDTH_BY_ZOOM, …]   ← zoom이 최상위가 아님 = 위반
 *
 * 그래서 `interpolate`를 밖으로 빼고 각 줌 스톱 **안에서** `case`로 분기한다.
 * 케이블·flow·corridor·pipeline은 feature 속성과 무관한 순수 줌 함수라 JS에서 미리 평가해
 * 스칼라로 박고, 기본 path만 feature 속성(`strokeAngular`)을 쓴다.
 */
export const PATH_LINE_WIDTH_BY_ZOOM: ZoomExpr = (() => {
  const stops: unknown[] = [];
  for (const z of ZOOM_STOPS) {
    const defaultFactor = lerpTable(DEFAULT_PATH_FACTOR_TABLE, z);
    stops.push(z, [
      "case",
      ["==", ["get", "widthMode"], "cable"],
      lerpTable(CABLE_TABLE, z),
      ["==", ["get", "widthMode"], "flow"],
      lerpTable(FLOW_TABLE, z),
      ["==", ["get", "widthMode"], "corridor"],
      lerpTable(CORRIDOR_TABLE, z),
      ["==", ["get", "widthMode"], "pipeline"],
      lerpTable(PIPELINE_TABLE, z),
      ["==", ["get", "widthMode"], "maritime"],
      [
        "min",
        MAX_PATH_LINE_WIDTH_PX,
        [
          "max",
          MARITIME_PATH_WIDTH_FLOOR_PX,
          ["*", ["get", "strokeAngular"], lerpTable(MARITIME_FACTOR_TABLE, z)],
        ],
      ],
      [
        "min",
        MAX_PATH_LINE_WIDTH_PX,
        ["max", PATH_WIDTH_FLOOR_PX, ["*", ["get", "strokeAngular"], defaultFactor]],
      ],
    ]);
  }
  return ["interpolate", ["linear"], ["zoom"], ...stops];
})();

/**
 * 해상 항로 뒤 후광 굵기(px) — 코어(0.85~1.4px)를 감싸는 은은한 실 띠. 2.8px 상한 유지.
 * (예전엔 strokeAngular × 5.6까지 그대로 커져 해상 항로가 굵은 띠로 번졌다 — #1326에서 2.8px로 막음)
 * 2026-12-27: 코어가 #1326에서 0.4px로 내려가 끊겨 보이던 것을 올리며, 후광을 줌 표 기반으로
 * 넓게(1.9→2.8px) 두어 코어 가장자리를 부드럽게 감싼다.
 */
export const MARITIME_GLOW_LINE_WIDTH_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"],
  1.5, 1.9, 4, 2.1, 7, 2.4, 10, 2.6, 14, 2.8, 22, 2.8,
];

/** 해상 항로 후광 불투명도 — 색 alpha(≈0.46)와 곱해져 실효 0.07~0.16의 은은한 번짐 */
export const MARITIME_GLOW_OPACITY_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"],
  1.5, 0.35, 3, 0.32, 6, 0.28, 10, 0.24, 14, 0.2, 22, 0.16,
];
export const MARITIME_GLOW_BLUR_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"],
  1.5, 0.6, 6, 0.85, 12, 1.0,
];
/**
 * 해상 항로 코어 가장자리 번짐(px) — 0.85~1.4px 얇은 선의 픽셀 계단(끊김)을 눕힌다.
 * 값이 크면 선이 뿌옇게 번지므로 0.35px 이하로만 둔다.
 */
export const MARITIME_CORE_BLUR_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"],
  1.5, 0.2, 8, 0.3, 14, 0.35,
];

/**
 * 4 인프라 이중 발광선 (2027-01-01) — 해저케이블·회랑·파이프라인 선 아래에 까는 soft aura.
 * 2027-01-01 「은은하게」 지시로 두 겹의 역할을 분리했다: 위층 코어(`map-paths-solid`)가 1~1.3px 얇은
 * 실선이고, 아래층(glow)은 **넓고 부드럽지만 아주 낮은 불투명도(0.12~0.18)** 의 빛무리다.
 * 두꺼운 불투명 블러 덩어리(예전 opacity 0.22·좁은 폭) 대신 넓게 퍼진 옅은 aura 로 발광을 만든다.
 * 무거운 3D 셰이더 없이 MapLibre line-blur 두겹만 쓴다.
 */
export const INFRA_GLOW_WIDTH_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 2, 5, 6, 7.5, 10, 9,
];
export const INFRA_GLOW_OPACITY_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 2, 0.12, 6, 0.15, 10, 0.18,
];
export const INFRA_GLOW_BLUR_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 2, 4, 8, 6,
];
/** glow 색 — 파이프라인은 웜 화이트, 케이블·회랑은 크림슨 */
export const INFRA_GLOW_COLOR_EXPR: ZoomExpr = [
  "match",
  ["get", "widthMode"],
  "pipeline",
  "#f4e3c8",
  "#e5484d",
];

/**
 * CRINK 인프라 — 파이프라인·송전선 halo/core와 점. 줄곧 고줌에서만 켜지지만
 * 선 굵기 상한(코어 ≤1.4px · 후광 ≤2.4px)과 점 반지름 상한(≤2px · 후광 ≤6px)을 지킨다.
 */
export const CRINK_PIPELINE_GLOW_WIDTH_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 9, 1.0, 12, 1.6, 16, 2.4,
];
export const CRINK_PIPELINE_WIDTH_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 9, 0.5, 12, 0.85, 16, 1.2,
];
export const CRINK_PIPELINE_GLOW_OPACITY_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 9, 0.1, 12, 0.14, 16, 0.18,
];
export const CRINK_PIPELINE_GLOW_BLUR_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 9, 0.6, 16, 1.0,
];
export const CRINK_POWER_GLOW_WIDTH_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 6, 0.8, 10, 1.4, 14, 2.0, 16, 2.4,
];
export const CRINK_POWER_WIDTH_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 6, 0.4, 10, 0.55, 16, 1.1,
];
export const CRINK_POWER_GLOW_OPACITY_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 6, 0.1, 10, 0.14, 16, 0.18,
];
export const CRINK_POWER_GLOW_BLUR_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 6, 0.6, 16, 1.0,
];
export const CRINK_POINTS_GLOW_RADIUS_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 9, 2.5, 12, 4, 16, 6,
];
export const CRINK_POINTS_GLOW_OPACITY_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 9, 0.12, 16, 0.2,
];
export const CRINK_POINTS_RADIUS_BY_ZOOM: ZoomExpr = [
  "interpolate", ["linear"], ["zoom"], 9, 1.0, 16, 2.0,
];

export const LABEL_TEXT_SIZE_BY_ZOOM: ZoomExpr = [
  "interpolate",
  ["linear"],
  ["zoom"],
  // baseSize는 예전 globe °(≈0.06–0.15) — px로 환산하지 않으면 max(9,…)에 항상 걸림
  2,
  ["max", 12, ["*", ["get", "baseSize"], 100]],
  6,
  ["max", 14, ["*", ["get", "baseSize"], 120]],
  10,
  ["max", 16, ["*", ["get", "baseSize"], 145]],
  13,
  ["max", 18, ["*", ["get", "baseSize"], 165]],
];

/** 도시 라벨 점 — zoom이 `^`/`*` 안에 있어 같은 위반이었다 (위 주석 참조) */
export const LABEL_DOT_RADIUS_BY_ZOOM: ZoomExpr = (() => {
  const stops: unknown[] = [];
  for (const z of ZOOM_STOPS) {
    const factor = Math.pow(2, (z - 2) * 0.1);
    stops.push(z, ["max", 1.5, ["*", ["get", "baseDotRadius"], factor]]);
  }
  return ["interpolate", ["linear"], ["zoom"], ...stops];
})();

/**
 * FIRMS — 줌별 열감지 안개 점 기준 크기(64px 스프라이트·pixelRatio 2 → 표시 32px 의 icon-size 배율).
 * 2026-12-27 「자연스럽게」 — 스프라이트 코어 반지름 3.9/32 가 되도록
 * 표시 크기를 6~8px(icon-size 0.19~0.25)로 묶었다. 코어 지름 1.4~2.0px · 후광 6~8px.
 * 확대해도 드론·공습 마커보다 커지지 않는다(딥 크림슨 마커가 위에 포커스된다).
 */
const FIRMS_ZOOM_TABLE: Array<[number, number]> = [
  [1.5, 0.19],
  [4, 0.2],
  [7, 0.22],
  [10, 0.23],
  [14, 0.25],
  [18, 0.25],
];

export const FIRMS_ICON_SIZE_BY_ZOOM: ZoomExpr = (() => {
  const stops: unknown[] = [];
  for (const z of ZOOM_STOPS) {
    const factor = lerpTable(FIRMS_ZOOM_TABLE, z);
    stops.push(z, [
      "min",
      0.25,
      ["max", 0.18, ["*", ["get", "iconSizeFactor"], factor]],
    ]);
  }
  return ["interpolate", ["linear"], ["zoom"], ...stops];
})();

export function buildPointsGeoJson<T>(
  items: T[],
  accessors: {
    lat: Accessor<T, number>;
    lng: Accessor<T, number>;
    color: Accessor<T, string>;
    radius: Accessor<T, number>;
    kind?: Accessor<T, string | undefined>;
    icon?: Accessor<T, string | undefined>;
    /** true면 작은 코어 + 반투명 글로우 점(시안)으로 그린다 — 정유·LNG·IXP·데이터센터·발전소 등 인프라 점 */
    glow?: Accessor<T, boolean | undefined>;
    /** 지도 위 짧은 이름표 — 없으면 비워 둔다(라벨 레이어가 충돌 없이 고른다) */
    label?: Accessor<T, string | undefined>;
    /** 라벨 우선순위 — 작을수록 먼저 뜬다(symbol-sort-key) */
    labelRank?: Accessor<T, number | undefined>;
  },
): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: items.map((item, index) => {
      const kind = accessors.kind?.(item);
      const icon = accessors.icon?.(item);
      const glow = accessors.glow?.(item);
      const label = accessors.label?.(item);
      return {
        type: "Feature" as const,
        geometry: {
          type: "Point" as const,
          coordinates: [accessors.lng(item), accessors.lat(item)],
        },
        properties: {
          index,
          color: accessors.color(item),
          angularRadius: accessors.radius(item),
          ...(kind ? { kind } : {}),
          ...(icon ? { icon } : {}),
          ...(glow ? { glow: 1 } : {}),
          ...(label ? { label, labelRank: accessors.labelRank?.(item) ?? 99 } : {}),
        },
      };
    }),
  };
}

export function buildPathsGeoJson<T>(
  items: T[],
  accessors: {
    points: Accessor<T, { lat: number; lng: number; alt?: number }[]>;
    color: Accessor<T, string>;
    stroke: Accessor<T, number>;
    dashLength: Accessor<T, number>;
    dashGap: Accessor<T, number>;
    kind?: Accessor<T, string | undefined>;
    /** true면 이 feature가 호버 시 map-paths-glint-* 레이어의 글린트 대상이 된다 */
    glint?: Accessor<T, boolean | undefined>;
    /** 같은 회랑/축 관계에 속한 leg들을 하나로 묶는 키 — 호버·선택 시 이 값이 같으면 같이 반응한다 */
    groupId?: Accessor<T, string | undefined>;
    /** 다구간(육로↔해상 등) 회랑에서 이 feature가 몇 번째 leg인지 (없으면 0 = 단일 구간) */
    legIndex?: Accessor<T, number | undefined>;
    /** axis-link 전용 — 호버 시 기본색(국가색) 대신 드러날 관계 성격 색(군수=빨강 등) */
    hoverColor?: Accessor<T, string | undefined>;
    /** CRINK 인프라(kind="crink-infra") 전용 — power/pipeline/rail 등 세부 카테고리 필터용 */
    crinkCategory?: Accessor<T, string | undefined>;
    /**
     * MapLibre 스타일 버킷 —
     * `"maritime-flow"`: 상업 해상 항로(shipping-lane · maritime-route) 리본
     * `"corridor-sea"`: 전략 물류 회랑의 해상 구간(점선) — 항로와 혼동 금지
     */
    pathStyle?: Accessor<T, string | undefined>;
    /** 지도 위 짧은 이름표 — 없으면 비워 둔다(라벨 레이어가 충돌 없이 고른다) */
    label?: Accessor<T, string | undefined>;
    /** 라벨 우선순위 — 작을수록 먼저 뜬다(symbol-sort-key) */
    labelRank?: Accessor<T, number | undefined>;
  },
): FeatureCollection<LineString> {
  return {
    type: "FeatureCollection",
    features: items.flatMap((item, index) => {
      const pts = accessors.points(item);
      if (!pts || pts.length < 2) return [];
      const kind = accessors.kind?.(item);
      const pathStyle =
        accessors.pathStyle?.(item) ||
        (kind === "maritime-route" || kind === "shipping-lane"
          ? "maritime-flow"
          : "") ||
        "";
      const widthMode =
        kind && CABLE_KINDS.has(kind)
          ? "cable"
          : kind && PIPELINE_KINDS.has(kind)
            ? "pipeline"
            : kind && CORRIDOR_KINDS.has(kind)
              ? "corridor"
              : kind && FLOW_ARC_KINDS.has(kind)
                ? "flow"
                : kind && MARITIME_KINDS.has(kind)
                  ? "maritime"
                  : "angular";
      const label = accessors.label?.(item);
      const properties = {
        index,
        color: accessors.color(item),
        strokeAngular: accessors.stroke(item),
        widthMode,
        dashLength: accessors.dashLength(item),
        dashGap: accessors.dashGap(item),
        kind: kind ?? "",
        pathStyle,
        glint: Boolean(accessors.glint?.(item)),
        groupId: accessors.groupId?.(item) ?? "",
        legIndex: accessors.legIndex?.(item) ?? 0,
        hoverColor: accessors.hoverColor?.(item) ?? "",
        crinkCategory: accessors.crinkCategory?.(item) ?? "",
        ...(label ? { label, labelRank: accessors.labelRank?.(item) ?? 99 } : {}),
      };
      const pieces = splitAntimeridianCoordinates(pts.map((p) => [p.lng, p.lat]));
      return pieces.map((coordinates) => ({
        type: "Feature" as const,
        geometry: {
          type: "LineString" as const,
          coordinates,
        },
        properties,
      }));
    }),
  };
}

/**
 * 실측 회랑(axis-link 오버라이드) 전용 "글린트" 애니메이션 그라디언트.
 *
 * `line-gradient`는 GeoJSON 소스에 `lineMetrics: true`가 있어야 하고,
 * `["line-progress"]`는 위 zoom 규칙과 동일하게 최상위 interpolate의
 * 직접 입력으로만 써야 한다.
 *
 * phase(0~1)에 따라 밝은 하이라이트 밴드가 선을 따라 흐르듯 이동한다.
 * 밴드 중심을 [0.12, 0.88] 안쪽으로만 움직여, 밴드가 선의 양 끝(0 또는 1)에
 * 닿아 interpolate 스톱이 겹치거나 역전되는 것(→ "input values must be
 * strictly ascending" 런타임 에러로 레이어 전체가 죽음)을 원천 차단한다.
 */
const GLINT_TRANSPARENT = "rgba(255, 255, 255, 0)";
const GLINT_GLOW = "rgba(255, 226, 170, 0.55)";
const GLINT_CORE = "rgba(255, 255, 255, 0.98)";
const GLINT_HALF_WIDTH = 0.035;
const GLINT_CENTER_MIN = 0.12;
const GLINT_CENTER_MAX = 0.88;

export function buildCorridorGlintGradient(phase: number): ZoomExpr {
  const p = Number.isFinite(phase) ? Math.max(0, Math.min(1, phase)) : 0;
  const center = GLINT_CENTER_MIN + p * (GLINT_CENTER_MAX - GLINT_CENTER_MIN);
  const s0 = center - GLINT_HALF_WIDTH * 2;
  const s1 = center - GLINT_HALF_WIDTH;
  const s3 = center + GLINT_HALF_WIDTH;
  const s4 = center + GLINT_HALF_WIDTH * 2;
  return [
    "interpolate",
    ["linear"],
    ["line-progress"],
    0, GLINT_TRANSPARENT,
    s0, GLINT_TRANSPARENT,
    s1, GLINT_GLOW,
    center, GLINT_CORE,
    s3, GLINT_GLOW,
    s4, GLINT_TRANSPARENT,
    1, GLINT_TRANSPARENT,
  ];
}

/** 파도가 아직 도달하지 않았거나 이미 지나간 leg — 완전 투명(구간 자체는 solid/dashed 베이스 레이어로 이미 보임) */
export function buildCorridorGlintOffGradient(): ZoomExpr {
  return [
    "interpolate",
    ["linear"],
    ["line-progress"],
    0, GLINT_TRANSPARENT,
    1, GLINT_TRANSPARENT,
  ];
}

/**
 * 호버 중인 회랑이 가질 수 있는 최대 leg 수 — 이 개수만큼 map-paths-glint-N
 * 레이어를 미리 만들어두고, 실제 leg가 몇 개든(1개짜리 단일 경로 포함) 그 안에서
 * legIndex로 필터링해 쓴다. 현재 데이터의 최대 leg 수(4, INSTC)보다 여유를 둠.
 */
export const CORRIDOR_GLINT_MAX_LEGS = 6;

/** 한 바퀴(선 시작→끝) 도는 데 걸리는 시간 */
export const CORRIDOR_GLINT_PERIOD_MS = 3200;
/** setInterval 틱 — island-chains 애니메이션과 동일 주기(내장 GPU 친화) */
export const CORRIDOR_GLINT_TICK_MS = 100;

export function buildPolygonsGeoJson<T extends { geometry: unknown }>(
  items: T[],
  accessors: {
    geometry: Accessor<T, GeoJSON.Geometry>;
    fillColor: Accessor<T, string>;
    strokeColor: Accessor<T, string>;
    fillOpacity?: Accessor<T, number>;
  },
): FeatureCollection<Polygon | GeoJSON.MultiPolygon> {
  const fillOpacity = accessors.fillOpacity ?? (() => 0.72);
  return {
    type: "FeatureCollection",
    features: items.flatMap((item, index) => {
      const geometry = accessors.geometry(item);
      if (!geometry) return [];
      const type = (geometry as { type?: string }).type;
      if (type !== "Polygon" && type !== "MultiPolygon") return [];
      return [
        {
          type: "Feature" as const,
          geometry: geometry as Polygon | GeoJSON.MultiPolygon,
          properties: {
            index,
            fill: accessors.fillColor(item),
            stroke: accessors.strokeColor(item),
            fillOpacity: fillOpacity(item),
          },
        },
      ];
    }),
  };
}

export function buildRingsGeoJson<T>(
  items: T[],
  accessors: {
    lat: Accessor<T, number>;
    lng: Accessor<T, number>;
    color: Accessor<T, string>;
    maxRadius: Accessor<T, number>;
    /** 링 종류(pulseKind) — 해역 경보 링은 줌인할수록 줄어든다 */
    kind?: Accessor<T, string | undefined>;
  },
): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: items.map((item, index) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [accessors.lng(item), accessors.lat(item)],
      },
      properties: {
        index,
        color: accessors.color(item),
        angularRadius: accessors.maxRadius(item) * 0.35,
        sea: SEA_ALERT_RING_KINDS.has(String(accessors.kind?.(item) ?? "")) ? 1 : 0,
      },
    })),
  };
}

/**
 * NASA FIRMS — 불꽃 글로우 symbol용 GeoJSON (연기 없음, 크기는 줌 표현식).
 * FRP 강도가 불꽃 크기(iconSizeFactor)와 밝기(iconOpacity)를 정한다.
 */
export function buildFirmsFiresGeoJson<T>(
  items: T[],
  accessors: {
    lat: Accessor<T, number>;
    lng: Accessor<T, number>;
    cause: Accessor<T, string>;
    frp: Accessor<T, number | null | undefined>;
    iconId: Accessor<T, string>;
  },
): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: items.map((item, index) => {
      const frp = accessors.frp(item) ?? 0;
      /** FRP 강도 — 20MW 이상 중간, 50MW 이상 강한 불꽃 */
      const intensity = frp >= 50 ? 1.28 : frp >= 20 ? 1.14 : 1;
      return {
        type: "Feature" as const,
        geometry: {
          type: "Point" as const,
          coordinates: [accessors.lng(item), accessors.lat(item)],
        },
        properties: {
          index,
          cause: accessors.cause(item),
          phase: index % 3,
          icon: accessors.iconId(item),
          iconSizeFactor: intensity,
          // 옅은 안개 점 — 후광(스프라이트 0.24)에 곱해져 0.20~0.25 로 깔린다
          iconOpacity: Math.min(0.98, 0.72 + intensity * 0.12),
        },
      };
    }),
  };
}

export function buildLabelsGeoJson<T>(
  items: T[],
  accessors: {
    lat: Accessor<T, number>;
    lng: Accessor<T, number>;
    text: Accessor<T, string>;
    size: Accessor<T, number>;
    color: Accessor<T, string>;
    dotRadius: Accessor<T, number>;
  },
): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: items.map((item, index) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [accessors.lng(item), accessors.lat(item)],
      },
      properties: {
        index,
        label: accessors.text(item),
        baseSize: accessors.size(item),
        color: accessors.color(item),
        baseDotRadius: accessors.dotRadius(item),
      },
    })),
  };
}

export function buildHeatmapGeoJson(
  layers: { points: { lat: number; lng: number; weight: number }[]; tier: string }[],
): FeatureCollection<Point>[] {
  return layers.map((layer) => ({
    type: "FeatureCollection",
    features: layer.points.map((point, index) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [point.lng, point.lat],
      },
      properties: {
        index,
        weight: point.weight,
        tier: layer.tier,
      },
    })),
  }));
}

export { asFn };

export type GlobeLayerProps = Record<string, unknown>;

export function extractLayerAccessors<T>(props: GlobeLayerProps, prefix: string) {
  return {
    lat: asFn<T, number>(props[`${prefix}Lat`], () => 0),
    lng: asFn<T, number>(props[`${prefix}Lng`], () => 0),
    color: asFn<T, string>(props[`${prefix}Color`], () => "rgba(148,163,184,0.8)"),
    radius: asFn<T, number>(props[`${prefix}Radius`], () => 0.15),
    text: asFn<T, string>(props[`${prefix}Text`], () => ""),
    size: asFn<T, number>(props[`${prefix}Size`], () => 0.5),
    dotRadius: asFn<T, number>(props[`${prefix}DotRadius`], () => 0.08),
    points: asFn<T, { lat: number; lng: number; alt?: number }[]>(props[`${prefix}Points`], () => []),
    stroke: asFn<T, number>(props[`${prefix}Stroke`], () => 0.5),
    dashLength: asFn<T, number>(props[`${prefix}DashLength`], () => 0),
    dashGap: asFn<T, number>(props[`${prefix}DashGap`], () => 0),
    maxRadius: asFn<T, number>(props[`${prefix}MaxRadius`], () => 1),
    geometry: asFn<T, GeoJSON.Geometry>(props[`${prefix}GeoJsonGeometry`], () => ({
      type: "Polygon",
      coordinates: [],
    })),
    fillColor: asFn<T, string>(props[`${prefix}CapColor`], () => "rgba(0,0,0,0)"),
    strokeColor: asFn<T, string>(props[`${prefix}StrokeColor`], () => "rgba(0,0,0,0)"),
  };
}
