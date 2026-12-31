/**
 * 바다·호수·하천의 햇빛 반사(오션 글린트).
 *
 * ── 2,000km 상공에서 본 햇빛 반사 ────────────────────────────────
 * 실제 물은 해 방향 S와 카메라 방향 V의 이등분 벡터 H = normalize(V + S)가 가리키는
 * 자리(정반사점) 주변만 밝다. 표면 법선 n(지구 중심에서 바깥)이 H에 가까울수록
 * (n·H)^k 로 번쩍인다. 2,000km 상공처럼 높은 궤도에서는 파도 면의 기울기 분포와
 * 대기 산란이 섞여 두 갈래 모양이 된다.
 *   · 넓고 부드러운 따뜻한 헤일로  (n·H)^24  — 반짝이는 바람결 전체
 *   · 좁고 밝은 은금빛 코어         (n·H)^140 — 정반사점 한가운데
 * 해가 지평선 아래(sunUp≤0)거나 그 점이 카메라 반대편(림)이면 0이다. 림과 박명
 * 근처는 smoothstep으로 서서히 꺼서 지구본 가장자리가 칼로 자른 듯 보이지 않는다.
 *
 * ── 왜 타일 굽기에서 WebGL 커스텀 레이어로 바꿨나 ───────────────
 * 예전에는 밤 음영처럼 타일을 64×64로 구워 raster 레이어로 얹었다. 카메라 아래 점을
 * 2도 단위로 양자화해서 타일 주소에 박았기 때문에 지구본을 돌리는 동안 반사광이
 * 따라오지 못했고(movestart에서 알파를 0으로 껐다), 줌 6.5 위에서는 아예 숨겼다.
 * 이제 MapLibre 커스텀 레이어(`ocean-glint`)가 매 프레임 화면 전체에 프래그먼트
 * 셰이더 한 장을 그린다.
 *   · 프레임마다 지도의 투영 행렬(적응형 globe의 구 렌더링 구간 — 줌 11 아래 vertical-perspective: 단위 구 → 클립)의
 *     역행렬로 화면 픽셀의 시선 광선을 만들고, 단위 구(지구)와 교차시켜 그 픽셀의
 *     법선 n과 카메라 방향 V를 정확히 구한다. 중심·베어링·피치·고도가 모두 행렬에
 *     들어 있으므로 드래그·회전·줌 중에도 반사광이 표면에 붙어 실시간으로 미끄러진다.
 *   · 태양 방향은 `solarTerminator.ts`의 subsolarPoint(실제 시각)를 쓴다.
 *   · 물 마스크는 GPU 텍스처 두 장이다.
 *       ① 전역 `public/data/water-mask-4096.png` — Natural Earth 1:10m 육지·호수·하천
 *          (등장방형 4096×2048, 0.088도≈10km, 255=수면). 궤도 줌을 맡는다.
 *       ② 지역 마스크 — 줌 5.5 위에서는 지도 스타일의 벡터 `water`/`waterway` 레이어를
 *          `queryRenderedFeatures`로 받아 현재 시야의 메르카토르 사각형에 1024×1024
 *          캔버스로 다시 그린다. 바탕지도와 같은 해안선·호수·하천(강)이라 가까이서도
 *          물 위에만 반사광이 앉는다. 두 마스크는 모두 경위도 좌표로 표본하므로 드래그
 *          중에도 지리 위치에 붙어 있고, 지역 마스크 밖은 전역 마스크가 덮는다.
 *   · 줌과 무관하게 끄지 않는다. 카메라가 가까워질수록 시야가 좁아져 반사광이 화면을
 *     다 덮을 수 있으므로(현실의 반사광이 그렇다), 과하게 하얗게 번지지 않도록 줌별
 *     세기 계수(`glintZoomStrength`, 1 → 0.48)만 완만히 낮춘다. 꺼지지는 않는다.
 *   · 밤 음영(`night-side-shade`) 바로 아래에 놓여 밤 쪽 어둠이 반사광을 누른다.
 * 계산은 전부 브라우저 안이고 외부 호출은 없다(물 마스크 PNG는 같은 출처 정적 파일).
 */
import type { CustomLayerInterface, CustomRenderMethodInput } from "maplibre-gl";
import { subsolarPoint, type SubsolarPoint } from "@/lib/solarTerminator";

/** 커스텀 레이어 id — 밤 음영 바로 아래에 놓인다 */
export const OCEAN_GLINT_LAYER_ID = "ocean-glint";

/** 전역 물 마스크 텍스처 (등장방형, 255=수면) — scripts/build-water-mask.py가 굽는다 */
export const OCEAN_GLINT_WATER_MASK_URL = "/data/water-mask-4096.png";

/** 두 갈래 반사 프로필 — 넓은 헤일로와 좁은 코어
 * 2026-12-31 ISS 톤 — 번쩍이는 SF 원판·하얀 글로우를 없앴다: 헤일로 지수 24 → 20(은빛이 부드럽게 퍼지는 넓은 감쇠),
 * 코어 지수 140 → 150(더 좁고 단단한 심지). */
export const OCEAN_GLINT_HALO_EXPONENT = 20;
export const OCEAN_GLINT_CORE_EXPONENT = 150;
/** 각 갈래가 정반사점에서 더하는 알파 — 2026-12-31 ISS 톤: 0.18 → 0.10, 0.40 → 0.14로 낮춰 먼 바다 위 은은한 사광만 남긴다 */
export const OCEAN_GLINT_HALO_ALPHA = 0.1;
export const OCEAN_GLINT_CORE_ALPHA = 0.14;
/** 두 갈래를 합친 알파 상한 — 0.52 → 0.22 */
export const OCEAN_GLINT_MAX_ALPHA = 0.22;
/** 반사광 색 — 2026-12-31 ISS 톤: 진한 금빛(255,229,187)·흰색(255,246,218) 대신 은빛~연금빛(웜 화이트) */
export const OCEAN_GLINT_HALO_COLOR = { r: 236, g: 228, b: 206 } as const;
export const OCEAN_GLINT_CORE_COLOR = { r: 250, g: 245, b: 232 } as const;
/** 해가 지평선 위로 이만큼(sin) 올라오면 완전히 켠다 — 박명 부근에서 서서히 (0.14 → 0.22, 더 부드러운 감쇠) */
export const OCEAN_GLINT_SUN_FADE = { from: 0.0, to: 0.22 } as const;
/** 지구본 가장자리(림)에서 이만큼(sin) 안쪽이면 완전히 켠다 (0.10 → 0.16) */
export const OCEAN_GLINT_LIMB_FADE = { from: 0.0, to: 0.16 } as const;

/**
 * 줌별 반사광 세기 계수. 궤도(저줌)에서는 1이고, 가까이 들어가면 화면이 반사 영역으로
 * 가득 차지 않도록 완만하게 낮춘다. 어느 줌에서도 0이 되지 않는다.
 * [줌, 계수] 쌍은 단조 감소.
 */
export const OCEAN_GLINT_ZOOM_STOPS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [4, 1],
  [5.5, 0.88],
  [8, 0.72],
  [10, 0.62],
  [13, 0.54],
  [16, 0.48],
];

export function glintZoomStrength(zoom: number): number {
  const stops = OCEAN_GLINT_ZOOM_STOPS;
  if (!Number.isFinite(zoom)) return 1;
  if (zoom <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i += 1) {
    const [z1, s1] = stops[i];
    const [z0, s0] = stops[i - 1];
    if (zoom <= z1) {
      const t = (zoom - z0) / (z1 - z0);
      return s0 + (s1 - s0) * t;
    }
  }
  return stops[stops.length - 1][1];
}

/**
 * 미세 물결(마이크로 리플) — 반사광을 계산할 때 법선을 살짝 흔드는 파라미터.
 * - freq: 파수(cycles/radian). 화면에서 파장이 일정해 보이도록 줌 1단계마다 2배씩 커지고,
 *   float 정밀도를 지키는 상한에서 멈춘다.
 * - amp: 법선 기울기(radian). 2,000km 궤도에서는 잔잔한 미세 반짝임으로 시작해,
 *   가까이 들어갈수록 자연스러운 잔물결 결이 되도록 완만하게 커진다.
 */
export const OCEAN_GLINT_RIPPLE = {
  orbitZoom: 2.6,
  baseFreq: 110,
  maxFreq: 140000,
  minAmp: 0.016,
  maxAmp: 0.04,
  ampFullZoom: 9.5,
  /** 가까이 들어가면 파장을 살짝 늘린다(파수를 이 비율만큼 낮춤) — 4.5px 결이 아니라 잔물결로 읽히게 */
  closeFreqDamp: 0.35,
} as const;

export type GlintRippleParams = { freq: number; amp: number };

/** out을 주면 새 객체를 만들지 않고 그 안에 채운다(프레임마다 재사용하는 스크래치용) */
export function glintRippleParams(zoom: number, out?: GlintRippleParams): GlintRippleParams {
  const z = Number.isFinite(zoom) ? Math.max(0, zoom) : OCEAN_GLINT_RIPPLE.orbitZoom;
  const span = OCEAN_GLINT_RIPPLE.ampFullZoom - OCEAN_GLINT_RIPPLE.orbitZoom;
  const t = Math.min(1, Math.max(0, (z - OCEAN_GLINT_RIPPLE.orbitZoom) / span));
  const eased = t * t * (3 - 2 * t);
  const damp = 1 - OCEAN_GLINT_RIPPLE.closeFreqDamp * eased;
  const freq = Math.min(
    OCEAN_GLINT_RIPPLE.maxFreq,
    OCEAN_GLINT_RIPPLE.baseFreq * Math.pow(2, z - OCEAN_GLINT_RIPPLE.orbitZoom) * damp,
  );
  const amp = OCEAN_GLINT_RIPPLE.minAmp + (OCEAN_GLINT_RIPPLE.maxAmp - OCEAN_GLINT_RIPPLE.minAmp) * eased;
  if (out) {
    out.freq = freq;
    out.amp = amp;
    return out;
  }
  return { freq, amp };
}

/** 지역 물 마스크 캔버스 한 변(px) — 흰색이 수면 */
export const OCEAN_GLINT_REGION_MASK_PX = 1024;
/** 이 줌 위에서만 지역 벡터 마스크를 굽는다 */
export const OCEAN_GLINT_REGION_MIN_ZOOM = 5.5;
/** 현재 시야 사각형을 이만큼 넓혀 굽는다 — 드래그 중 가장자리까지 버티게 */
export const OCEAN_GLINT_REGION_PAD = 1.35;
/** 드래그 중 지역 마스크를 다시 굽는 최소 간격(ms) */
export const OCEAN_GLINT_REGION_THROTTLE_MS = 500;

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
/** 메르카토르가 유효한 최대 위도 */
const MAX_MERCATOR_LAT = 85.0511;

export type GlintDirections = {
  /** 반사 이등분 벡터 H (단위) */
  hx: number;
  hy: number;
  hz: number;
  /** 해 방향 S (단위) */
  sx: number;
  sy: number;
  sz: number;
  /** 카메라 방향 V (단위) */
  vx: number;
  vy: number;
  vz: number;
};

/** 위경도 → 지구본 좌표(단위 구). MapLibre globe 셰이더의 projectToSphere와 같은 축이다 */
export function unitVector(lat: number, lon: number): [number, number, number] {
  const la = lat * DEG;
  const lo = lon * DEG;
  return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
}

/** 해 아래 점과 카메라 아래 점으로 반사 이등분 벡터를 구한다. 둘이 정반대면 null(반사 자리가 없다) */
export function glintDirections(sun: SubsolarPoint, view: { lat: number; lon: number }): GlintDirections | null {
  if (![sun.lat, sun.lon, view.lat, view.lon].every(Number.isFinite)) return null;
  const [sx, sy, sz] = unitVector(sun.lat, sun.lon);
  const [vx, vy, vz] = unitVector(view.lat, view.lon);
  let hx = sx + vx;
  let hy = sy + vy;
  let hz = sz + vz;
  const len = Math.hypot(hx, hy, hz);
  if (len < 1e-6) return null;
  hx /= len;
  hy /= len;
  hz /= len;
  return { hx, hy, hz, sx, sy, sz, vx, vy, vz };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * 표면 한 점의 반사 알파(0~OCEAN_GLINT_MAX_ALPHA). 셰이더와 같은 식이고 시험에서 대조한다.
 * 법선 n = unit(lat, lon), 해 방향 S, 카메라 방향 V(= 표면 → 카메라).
 */
export function glintIntensity(dirs: GlintDirections, lat: number, lon: number): number {
  const [nx, ny, nz] = unitVector(lat, lon);
  return glintIntensityAtNormal(dirs, nx, ny, nz);
}

/** 법선 벡터(단위)로 바로 계산하는 같은 식 — 셰이더의 픽셀별 계산과 1:1 */
export function glintIntensityAtNormal(
  dirs: GlintDirections,
  nx: number,
  ny: number,
  nz: number,
): number {
  const sunUp = nx * dirs.sx + ny * dirs.sy + nz * dirs.sz;
  const facing = nx * dirs.vx + ny * dirs.vy + nz * dirs.vz;
  if (sunUp <= 0 || facing <= 0) return 0;
  let hx = dirs.vx + dirs.sx;
  let hy = dirs.vy + dirs.sy;
  let hz = dirs.vz + dirs.sz;
  const len = Math.hypot(hx, hy, hz);
  if (len < 1e-9) return 0;
  hx /= len;
  hy /= len;
  hz /= len;
  const nh = nx * hx + ny * hy + nz * hz;
  if (nh <= 0) return 0;
  const halo = Math.pow(nh, OCEAN_GLINT_HALO_EXPONENT) * OCEAN_GLINT_HALO_ALPHA;
  const core = Math.pow(nh, OCEAN_GLINT_CORE_EXPONENT) * OCEAN_GLINT_CORE_ALPHA;
  const sunFade = smoothstep(OCEAN_GLINT_SUN_FADE.from, OCEAN_GLINT_SUN_FADE.to, sunUp);
  const limbFade = smoothstep(OCEAN_GLINT_LIMB_FADE.from, OCEAN_GLINT_LIMB_FADE.to, facing);
  return Math.min(halo + core, OCEAN_GLINT_MAX_ALPHA) * sunFade * limbFade;
}

/** 태양 직하점 → 지구본 좌표의 해 방향 (단위) */
export function sunDirection(sun: SubsolarPoint): [number, number, number] {
  return unitVector(sun.lat, sun.lon);
}

/** 전역 물 마스크의 등장방형 uv. u = (lon+180)/360, v = (90-lat)/180 */
export function waterMaskUv(lat: number, lon: number): { u: number; v: number } {
  return {
    u: ((lon + 180) / 360 + 1) % 1,
    v: Math.min(1, Math.max(0, (90 - lat) / 180)),
  };
}

/** 경도 → 메르카토르 x(0~1) */
export function lonToMercatorX(lon: number): number {
  return (lon + 180) / 360;
}

/** 위도 → 메르카토르 y(0~1, 북쪽이 0) */
export function latToMercatorY(lat: number): number {
  const clamped = Math.min(MAX_MERCATOR_LAT, Math.max(-MAX_MERCATOR_LAT, lat));
  const s = Math.sin(clamped * DEG);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
}

/** 메르카토르 y(0~1) → 위도 */
export function mercatorYToLat(y: number): number {
  return Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * RAD;
}

export type MercatorRect = {
  /** 왼쪽 메르카토르 x. 날짜변경선을 넘으면 1을 넘거나 음수일 수 있다 */
  x0: number;
  /** 위쪽 메르카토르 y(북쪽 경계, 0~1) */
  y0: number;
  /** 너비(메르카토르 x 단위) */
  width: number;
  /** 높이(메르카토르 y 단위) */
  height: number;
};

export type BoundsLike = {
  getWest: () => number;
  getSouth: () => number;
  getEast: () => number;
  getNorth: () => number;
};

function mod1(x: number): number {
  return x - Math.floor(x);
}

/**
 * 현재 시야 경계 → 지역 마스크 메르카토르 사각형.
 * 시야보다 PAD배 넓게 잡고, 위경도 ±85.05와 메르카토르 [0,1] 안으로 자른다.
 */
export function regionFromBounds(bounds: BoundsLike, pad = OCEAN_GLINT_REGION_PAD): MercatorRect {
  const west = bounds.getWest();
  const east = bounds.getEast();
  let x0 = lonToMercatorX(west);
  const x1 = lonToMercatorX(east);
  // 날짜변경선을 넘으면 동쪽이 서쪽보다 작게 온다
  let width = x1 - x0;
  if (!(width > 0)) width += 1;
  const p = Math.max(1, pad);
  // 지역 마스크 그리기는 가장 가까운 날짜변경선 복사본으로 펼치므로 반바퀴를 넘기지 않는다
  const paddedWidth = Math.min(0.5, width * p);
  const cx = x0 + width / 2;
  x0 = cx - paddedWidth / 2;

  const north = Math.min(MAX_MERCATOR_LAT, Math.max(-MAX_MERCATOR_LAT, bounds.getNorth()));
  const south = Math.min(MAX_MERCATOR_LAT, Math.max(-MAX_MERCATOR_LAT, bounds.getSouth()));
  const yTop = latToMercatorY(north);
  const yBot = latToMercatorY(south);
  const cy = (yTop + yBot) / 2;
  const half = Math.max(1e-6, (yBot - yTop) / 2) * p;
  const y0 = Math.max(0, cy - half);
  const y1 = Math.min(1, cy + half);
  return { x0, y0, width: paddedWidth, height: Math.max(1e-6, y1 - y0) };
}

/** 점(위경도)이 지역 사각형 안에 있는가 — 날짜변경선 감김을 고려한다 */
export function regionContainsLngLat(rect: MercatorRect, lat: number, lon: number): boolean {
  const mx = lonToMercatorX(lon);
  const my = latToMercatorY(lat);
  const dx = mod1(mx - rect.x0);
  return dx <= rect.width + 1e-9 && my >= rect.y0 - 1e-9 && my <= rect.y0 + rect.height + 1e-9;
}

/** 시야 경계 네 모서리와 중심이 지역 사각형 안에 있는가 */
export function regionCoversBounds(rect: MercatorRect, bounds: BoundsLike): boolean {
  const west = bounds.getWest();
  const east = bounds.getEast();
  const south = bounds.getSouth();
  const north = bounds.getNorth();
  let midLon = (west + east) / 2;
  if (east < west) midLon = ((west + east + 360) / 2) % 360;
  const samples: Array<[number, number]> = [
    [south, west],
    [north, west],
    [south, east],
    [north, east],
    [(south + north) / 2, midLon],
  ];
  return samples.every(([lat, lon]) => regionContainsLngLat(rect, lat, lon));
}

/**
 * 4×4 행렬 반전 (열 우선, gl-matrix와 같은 배열 순서). 역행렬이 없으면 null.
 * 지도의 투영 행렬(64비트 Float64Array/Number[])을 그대로 받는다.
 */
export function invertMat4(m: ArrayLike<number>, out?: Float64Array): Float64Array | null {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-30) return null;
  det = 1 / det;

  const target = out && out.length >= 16 ? out : new Float64Array(16);
  target[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  target[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  target[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  target[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  target[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  target[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  target[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  target[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  target[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  target[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  target[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  target[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  target[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  target[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  target[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  target[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return target;
}

/** 4×4 행렬 곱 (열 우선) */
export function multiplyMat4(a: ArrayLike<number>, b: ArrayLike<number>): number[] {
  const out = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = sum;
    }
  }
  return out;
}

/**
 * 지도 스타일에서 물 관련 벡터 레이어 id를 찾는다.
 * OpenFreeMap dark는 `water`(fill)·`waterway`(line), liberty는 `water`·`waterway_river`·
 * `waterway_other`·`waterway_tunnel`이다. source-layer 이름으로 고른다.
 */
export function waterLayerIdsFromStyle(
  style: { layers?: ReadonlyArray<Record<string, unknown>> } | undefined | null,
): string[] {
  const out: string[] = [];
  for (const layer of style?.layers ?? []) {
    const sourceLayer = String(layer["source-layer"] ?? "");
    const type = String(layer.type ?? "");
    if (sourceLayer === "water" && type === "fill") out.push(String(layer.id));
    else if (sourceLayer === "waterway" && type === "line") out.push(String(layer.id));
  }
  return out;
}

export type WaterFeatureLike = {
  geometry?: { type?: string; coordinates?: unknown } | null;
  properties?: Record<string, unknown> | null;
};

type Mask2DContext = {
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  beginPath: () => void;
  moveTo: (x: number, y: number) => void;
  lineTo: (x: number, y: number) => void;
  closePath: () => void;
  fill: (fillRule?: CanvasFillRule) => void;
  stroke: () => void;
};

/**
 * waterway 선으로 그리는 강·수로의 대략적인 실제 폭(km) — OpenMapTiles class별.
 * 넓은 강(한강 본류·템스·아마존 등)은 `water` 면 폴리곤이 실제 굵기 그대로 그려 주므로,
 * 선 피처는 폴리곤이 덮지 못하는 좁은 지류·수로 기준으로 훨씬 가늘게 잡는다.
 */
export const OCEAN_GLINT_WATERWAY_KM: Readonly<Record<string, number>> = {
  river: 0.12,
  canal: 0.05,
  stream: 0.02,
  drain: 0.012,
  ditch: 0.008,
};
/** class가 없거나 모르는 값일 때의 기본 폭(km) */
export const OCEAN_GLINT_WATERWAY_DEFAULT_KM = 0.03;
/** 선으로 그리기 시작하는 최소 줌 — 작은 수로일수록 가까이 왔을 때만 그린다 */
export const OCEAN_GLINT_WATERWAY_MIN_ZOOM: Readonly<Record<string, number>> = {
  stream: 10.5,
  drain: 11.5,
  ditch: 12,
};
/** 마스크 캔버스 선폭 하한·상한(px). 하한은 클래스 간 순서를 지킬 만큼 작게, 상한은 고줌 과대 확장을 막는다 */
export const OCEAN_GLINT_WATERWAY_MIN_PX = 0.3;
export const OCEAN_GLINT_WATERWAY_MAX_PX = 10;
/** 마른·계절 하천(intermittent)은 같은 class라도 더 가늘게 */
export const OCEAN_GLINT_WATERWAY_INTERMITTENT_FACTOR = 0.6;

function waterwayIsIntermittent(props: Record<string, unknown> | null | undefined): boolean {
  const value = props?.intermittent;
  return value === true || Number(value) > 0;
}

/**
 * 하천 중심선을 마스크에 긋는 굵기(마스크 px). class별 실제 폭(km)을 현재 확대 배율(km/px)로
 * 나눠 줌에 비례하게 만들고, 낮은 줌에서는 작은 수로를 생략한다. 지하 터널(brunnel=tunnel)
 * 구간은 지표수가 아니므로 그리지 않는다.
 */
export function riverMaskWidthPx(
  feature: WaterFeatureLike,
  degPerPxLon: number,
  centerLat: number,
  zoom: number,
): number {
  const props = feature.properties ?? {};
  if (String(props.brunnel ?? "") === "tunnel") return 0;
  const cls = String(props.class ?? "");
  const minZoom = OCEAN_GLINT_WATERWAY_MIN_ZOOM[cls];
  if (minZoom !== undefined && !(zoom >= minZoom)) return 0;
  const km = OCEAN_GLINT_WATERWAY_KM[cls] ?? OCEAN_GLINT_WATERWAY_DEFAULT_KM;
  const kmPerPx = degPerPxLon * 111.32 * Math.max(0.15, Math.cos(centerLat * DEG));
  if (!(kmPerPx > 0)) return OCEAN_GLINT_WATERWAY_MIN_PX;
  let px = km / kmPerPx;
  if (waterwayIsIntermittent(props)) px *= OCEAN_GLINT_WATERWAY_INTERMITTENT_FACTOR;
  return Math.min(OCEAN_GLINT_WATERWAY_MAX_PX, Math.max(OCEAN_GLINT_WATERWAY_MIN_PX, px));
}

function toMaskPoint(
  rect: MercatorRect,
  size: number,
  lon: number,
  lat: number,
): [number, number] {
  // 사각형 가장 가까운 날짜변경선 복사본으로 펼친다 — 서쪽으로 걸친 타일 다각형이
  // mod로 반대편 끝으로 감기지 않게 부호 있는 상대 좌표를 쓴다(사각형 너비 ≤ 0.5).
  let dx = lonToMercatorX(lon) - rect.x0;
  if (dx > 0.5) dx -= 1;
  else if (dx < -0.5) dx += 1;
  const u = dx / rect.width;
  const v = (latToMercatorY(lat) - rect.y0) / rect.height;
  return [u * size, v * size];
}

/**
 * `queryRenderedFeatures`로 받은 water(면)·waterway(선) 피처를 검은 캔버스에 흰색 수면으로
 * 그린다. 폴리곤 구멍은 evenodd로 비운다. 좌표는 지역 사각형 메르카토르 좌표로 옮긴다.
 */
export function paintWaterFeatures(
  ctx: Mask2DContext,
  features: ReadonlyArray<WaterFeatureLike>,
  rect: MercatorRect,
  size: number,
  options: { degPerPxLon: number; centerLat: number; zoom: number; fill?: boolean },
): number {
  const fill = options.fill ?? true;
  if (fill) {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#ffffff";
  }
  let painted = 0;

  for (const feature of features) {
    const geometry = feature.geometry;
    if (!geometry || !geometry.type || !geometry.coordinates) continue;
    const type = geometry.type;
    if (type === "Polygon" || type === "MultiPolygon") {
      const polys = (type === "Polygon" ? [geometry.coordinates] : geometry.coordinates) as unknown[];
      for (const poly of polys) {
        if (!Array.isArray(poly)) continue;
        let drew = false;
        ctx.beginPath();
        for (const ring of poly as unknown[]) {
          if (!Array.isArray(ring) || ring.length < 3) continue;
          // 닫는 점이 따로 없는 폴리곤이 있어도 closePath로 닫는다
          let first = true;
          for (const point of ring as unknown[]) {
            if (!Array.isArray(point) || point.length < 2) continue;
            const lon = Number(point[0]);
            const lat = Number(point[1]);
            if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
            const [x, y] = toMaskPoint(rect, size, lon, lat);
            if (first) {
              ctx.moveTo(x, y);
              first = false;
            } else {
              ctx.lineTo(x, y);
            }
          }
          if (!first) {
            ctx.closePath();
            drew = true;
          }
        }
        if (drew) {
          ctx.fill("evenodd");
          painted += 1;
        }
      }
    } else if (type === "LineString" || type === "MultiLineString") {
      const width = riverMaskWidthPx(feature, options.degPerPxLon, options.centerLat, options.zoom);
      if (!(width > 0)) continue;
      const lines = (type === "LineString" ? [geometry.coordinates] : geometry.coordinates) as unknown[];
      ctx.strokeStyle = "#ffffff";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = width;
      for (const line of lines) {
        if (!Array.isArray(line) || line.length < 2) continue;
        ctx.beginPath();
        let started = false;
        for (const point of line as unknown[]) {
          if (!Array.isArray(point) || point.length < 2) continue;
          const lon = Number(point[0]);
          const lat = Number(point[1]);
          if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
          const [x, y] = toMaskPoint(rect, size, lon, lat);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        if (started) {
          ctx.stroke();
          painted += 1;
        }
      }
    }
  }
  return painted;
}

/** 디코딩된 전역 물 마스크 */
export type DecodedWaterMask = { width: number; height: number; data: Uint8Array };

type MaskCanvas = OffscreenCanvas | HTMLCanvasElement;

function createMaskCanvas(width: number, height: number): MaskCanvas | null {
  if (typeof OffscreenCanvas !== "undefined") {
    try {
      return new OffscreenCanvas(width, height);
    } catch {
      /* OffscreenCanvas 미지원 환경은 DOM 캔버스로 */
    }
  }
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  return null;
}

type PixelReadableMaskContext = Mask2DContext & {
  getImageData?: (x: number, y: number, w: number, h: number) => ImageData;
  drawImage?: (img: CanvasImageSource, x: number, y: number) => void;
};

function maskContext(canvas: MaskCanvas): PixelReadableMaskContext | null {
  const ctx = canvas.getContext("2d") as unknown as PixelReadableMaskContext | null;
  return ctx ?? null;
}

let globalMaskPromise: Promise<DecodedWaterMask | null> | null = null;

/** 같은 출처의 물 마스크 PNG를 한 번만 받아 R채널(0~255)만 뽑는다 */
export function loadGlobalWaterMask(): Promise<DecodedWaterMask | null> {
  if (globalMaskPromise) return globalMaskPromise;
  globalMaskPromise = (async (): Promise<DecodedWaterMask | null> => {
    if (typeof fetch !== "function" || typeof createImageBitmap !== "function") return null;
    try {
      const res = await fetch(OCEAN_GLINT_WATER_MASK_URL, { cache: "force-cache" });
      if (!res.ok) return null;
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob);
      const width = bitmap.width;
      const height = bitmap.height;
      const canvas = createMaskCanvas(width, height);
      if (!canvas) return null;
      const ctx = maskContext(canvas);
      if (!ctx || typeof ctx.drawImage !== "function" || typeof ctx.getImageData !== "function") return null;
      ctx.drawImage(bitmap as unknown as CanvasImageSource, 0, 0);
      const rgba = ctx.getImageData(0, 0, width, height).data;
      const data = new Uint8Array(width * height);
      for (let i = 0, j = 0; i < data.length; i += 1, j += 4) data[i] = rgba[j];
      if (typeof bitmap.close === "function") bitmap.close();
      return { width, height, data };
    } catch {
      return null;
    }
  })();
  return globalMaskPromise;
}

/** 해 방향을 구하는 함수 — 프레임마다 실제 시각을 읽되 15초 캐시한다 */
export type SunProvider = () => SubsolarPoint;

export const GLINT_GLSL_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
out vec2 v_ndc;
void main() {
  v_ndc = a_pos;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

export const GLINT_GLSL_FRAGMENT = `#version 300 es
precision highp float;

in vec2 v_ndc;
out vec4 outColor;

uniform mat4 u_inv_matrix;      // 클립 → 지구본 월드(단위 구, 반지름 1)
uniform vec3 u_sun;             // 해 방향(단위 구 좌표)
uniform sampler2D u_water_global;  // 등장방형 물 마스크 (R=수면)
uniform sampler2D u_water_region;  // 현재 시야 메르카토르 물 마스크 (R=수면)
uniform vec4 u_region;          // (x0, y0, width, height) 메르카토르 [0,1]
uniform float u_region_on;
uniform float u_zoom_strength;
uniform vec2 u_ripple;          // (파수 cycles/radian, 법선 기울기 rad)

const float PI = 3.141592653589793;
const float TWO_PI = 6.283185307179586;
const float K_HALO = 20.0;
const float K_CORE = 150.0;
const float A_HALO = 0.10;
const float A_CORE = 0.14;
const float A_MAX = 0.22;
// 2026-12-31 ISS 톤 — 은빛~연금빛(웜 화이트). 예전 진한 금빛(1.0,0.898,0.733)·흰색(1.0,0.965,0.855)에서 낮춤
const vec3 COLOR_HALO = vec3(0.925, 0.894, 0.808);
const vec3 COLOR_CORE = vec3(0.980, 0.961, 0.910);
// 물결 마루/골에 따른 밝기 변화 배수 — 법선 흔들기만으로는 포화된 반사 코어가 평평해 보여서,
// 같은 물결 위상(sin)으로 밝기를 은은하게 흔든다(과한 노이즈 없이 결이 보이도록).
const float RIPPLE_SHIMMER_GAIN = 5.0;

void main() {
  vec4 nearH = u_inv_matrix * vec4(v_ndc, -1.0, 1.0);
  vec4 farH = u_inv_matrix * vec4(v_ndc, 1.0, 1.0);
  vec3 o = nearH.xyz / nearH.w;
  vec3 f = farH.xyz / farH.w;
  vec3 rd = f - o;
  float rdLen = length(rd);
  if (rdLen <= 0.0) discard;
  rd /= rdLen;

  float b = dot(o, rd);
  float c = dot(o, o) - 1.0;
  float disc = b * b - c;
  if (disc <= 0.0) discard;
  float t = -b - sqrt(disc);
  if (t <= 0.0) discard;

  vec3 p = o + t * rd;
  vec3 n = normalize(p);
  vec3 v = normalize(o - p);
  float facing = dot(n, v);
  float sunUp = dot(n, u_sun);
  float sunFade = smoothstep(0.0, 0.22, sunUp);
  float limbFade = smoothstep(0.0, 0.16, facing);
  float fade = sunFade * limbFade;
  if (fade <= 0.001) discard;

  // 미세 물결 — 구면 위 파면 여러 겹의 접선 기울기로 법선을 살짝 흔든다.
  // 위상은 낮은 주파수의 굽힘(warp)으로 구겨 평행 줄무늬가 아닌 유기적인 잔물결 결이 된다.
  // 반사각(n·h)에만 적용하고 물 마스크·페드는 원래 법선 n을 쓴다.
  float k = TWO_PI * u_ripple.x;
  vec3 warpD1 = normalize(vec3(0.271, -0.588, 0.762));
  vec3 warpD2 = normalize(vec3(-0.742, 0.311, 0.592));
  float warp = 0.9 * sin(k * 0.17 * dot(warpD1, p) + 2.2) + 0.45 * sin(k * 0.29 * dot(warpD2, p) + 0.7);
  vec3 ripple = vec3(0.0);
  float crest = 0.0;
  float ph;
  vec3 d;
  d = normalize(vec3(0.913, 0.272, 0.303));
  ph = k * 0.31 * dot(d, p) + 0.4 + warp;
  ripple += 0.34 * cos(ph) * (d - n * dot(d, n));
  crest += 0.34 * sin(ph);
  d = normalize(vec3(-0.212, 0.846, 0.489));
  ph = k * 0.47 * dot(d, p) + 1.9 + warp;
  ripple += 0.30 * cos(ph) * (d - n * dot(d, n));
  crest += 0.30 * sin(ph);
  d = normalize(vec3(0.531, -0.407, 0.744));
  ph = k * 0.67 * dot(d, p) + 4.2 - warp;
  ripple += 0.27 * cos(ph) * (d - n * dot(d, n));
  crest += 0.27 * sin(ph);
  d = normalize(vec3(-0.672, 0.318, -0.669));
  ph = k * 0.89 * dot(d, p) + 2.7 + warp;
  ripple += 0.24 * cos(ph) * (d - n * dot(d, n));
  crest += 0.24 * sin(ph);
  d = normalize(vec3(0.188, 0.901, -0.391));
  ph = k * 1.13 * dot(d, p) + 5.1 - warp;
  ripple += 0.21 * cos(ph) * (d - n * dot(d, n));
  crest += 0.21 * sin(ph);
  d = normalize(vec3(0.762, -0.540, -0.356));
  ph = k * 1.39 * dot(d, p) + 0.9 + warp;
  ripple += 0.18 * cos(ph) * (d - n * dot(d, n));
  crest += 0.18 * sin(ph);
  d = normalize(vec3(-0.344, -0.771, 0.535));
  ph = k * 1.71 * dot(d, p) + 3.3 + warp;
  ripple += 0.15 * cos(ph) * (d - n * dot(d, n));
  crest += 0.15 * sin(ph);
  d = normalize(vec3(0.607, 0.169, 0.777));
  ph = k * 2.03 * dot(d, p) + 4.9 - warp;
  ripple += 0.13 * cos(ph) * (d - n * dot(d, n));
  crest += 0.13 * sin(ph);
  vec3 wn = normalize(n + u_ripple.y * ripple);

  vec3 h = normalize(v + u_sun);
  float nh = clamp(dot(wn, h), 0.0, 1.0);
  if (nh <= 0.0) discard;
  // nh^20 와 nh^150 — pow 대신 제곱 곱셈(20 = 16+4, 150 = 128+16+4+2)
  float a2 = nh * nh;
  float a4 = a2 * a2;
  float a16 = a4 * a4;
  float halo = a16 * a4;
  float a32 = a16 * a16;
  float a64 = a32 * a32;
  float a128 = a64 * a64;
  float core = a128 * a16 * a4 * a2;
  float haloA = halo * A_HALO;
  float coreA = core * A_CORE;
  float alpha = min(haloA + coreA, A_MAX) * fade;
  if (alpha <= 0.002) discard;

  float lat = asin(clamp(n.y, -1.0, 1.0));
  float lon = atan(n.x, n.z);
  float water = texture(u_water_global, vec2(lon / TWO_PI + 0.5, 0.5 - lat / PI)).r;
  if (u_region_on > 0.5) {
    float mx = lon / TWO_PI + 0.5;
    float my = 0.5 - log(tan(PI * 0.25 + lat * 0.5)) / TWO_PI;
    float du = mod(mx - u_region.x, 1.0) / u_region.z;
    float dv = (my - u_region.y) / u_region.w;
    if (du >= 0.0 && du <= 1.0 && dv >= 0.0 && dv <= 1.0) {
      water = texture(u_water_region, vec2(du, dv)).r;
    }
  }
  alpha *= water * u_zoom_strength;
  // 마루는 밝게, 골은 살짝 어둡게 — 반사 코어가 포화돼도 물결 결이 은은하게 보인다
  alpha *= max(0.0, 1.0 + crest * u_ripple.y * RIPPLE_SHIMMER_GAIN);
  if (alpha <= 0.002) discard;

  vec3 col = (COLOR_HALO * haloA + COLOR_CORE * coreA) / max(haloA + coreA, 1e-5);
  // MapLibre 알파 블렌딩([ONE, ONE_MINUS_SRC_ALPHA])이라 미리 곱해서 낸다
  outColor = vec4(col * alpha, alpha);
}
`;

/** 커스텀 레이어가 쓰는 지도 메서드 — MapLibre Map의 필요한 부분만 추린다 */
export type OceanGlintMap = {
  getLayer: (id: string) => unknown;
  addLayer: (layer: unknown, beforeId?: string) => void;
  removeLayer: (id: string) => void;
  moveLayer?: (id: string, beforeId?: string) => void;
  getStyle?: () => { layers?: ReadonlyArray<Record<string, unknown>> } | undefined;
  getZoom?: () => number;
  getCenter?: () => { lat: number; lng: number };
  getBounds?: () => BoundsLike;
  queryRenderedFeatures?: (options?: { layers?: string[] }) => ReadonlyArray<WaterFeatureLike>;
  on?: (event: string, handler: () => void) => void;
  off?: (event: string, handler: () => void) => void;
  triggerRepaint?: () => void;
};

function layerAlreadyBefore(map: OceanGlintMap, layerId: string, beforeId: string): boolean {
  try {
    const layers = map.getStyle?.()?.layers ?? [];
    const layerIndex = layers.findIndex((layer) => layer.id === layerId);
    if (layerIndex < 0) return false;
    const beforeIndex = layers.findIndex((layer) => layer.id === beforeId);
    return beforeIndex >= 0 && layerIndex + 1 === beforeIndex;
  } catch {
    return false;
  }
}

/**
 * 실시간 반사광 WebGL 커스텀 레이어.
 * 한 장의 전체 화면 삼각형 위에서 픽셀마다 시선 광선 → 지구 교차 → 두 갈래 반사 프로필 →
 * 물 마스크 순으로 계산한다. 드래그·회전·줌 중에도 매 프레임 같은 식이 다시 돌 뿐,
 * 타일을 다시 굽거나 레이어를 껐다 켜지 않는다.
 */
export class OceanGlintLayer implements CustomLayerInterface {
  readonly id = OCEAN_GLINT_LAYER_ID;
  readonly type = "custom" as const;
  readonly renderingMode = "2d" as const;

  private map: OceanGlintMap | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private texGlobal: WebGLTexture | null = null;
  private texRegion: WebGLTexture | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  private globalUpload: DecodedWaterMask | null = null;
  private globalRequested = false;
  private regionUpload: MaskCanvas | null = null;
  private regionRect: MercatorRect | null = null;
  private regionZoom = -1;
  private lastRegionAttemptAt = 0;
  private pendingIdleRebuild = false;

  private sunCache: { at: number; dir: [number, number, number] | null } = { at: -Infinity, dir: null };
  private sunProvider: SunProvider = () => subsolarPoint(Date.now());
  private globalUploaded = false;
  private regionUploaded = false;

  // render(매 프레임)에서 반복 할당하지 않도록 재사용하는 스크래치 버퍼
  private readonly invScratch = new Float64Array(16);
  private readonly invFloatScratch = new Float32Array(16);
  private readonly rippleScratch: GlintRippleParams = { freq: 0, amp: 0 };

  private readonly onMoveEnd = () => {
    // moveend 시점에는 새 시야의 벡터 타일이 아직 안 왔을 수 있다 — 다 불어온 idle에서 한 번 더 굽는다
    this.pendingIdleRebuild = true;
    this.maybeRebuildRegion(true);
  };
  private readonly onIdle = () => {
    if (this.pendingIdleRebuild) {
      this.pendingIdleRebuild = false;
      this.rebuildRegionMask(true);
      return;
    }
    this.maybeRebuildRegion(false);
  };

  /** 테스트용 — 지금 적용된 지역 마스크 사각형/줌 */
  get appliedRegion(): { rect: MercatorRect | null; zoom: number } {
    return { rect: this.regionRect, zoom: this.regionZoom };
  }

  onAdd(map: unknown, gl: WebGL2RenderingContext): void {
    this.map = map as OceanGlintMap;
    this.gl = gl;
    this.initGL(gl);
    this.attachMapEvents();
    this.requestGlobalMask();
    this.pendingIdleRebuild = true;
    this.maybeRebuildRegion(true);
  }

  onRemove(): void {
    this.detachMapEvents();
    const gl = this.gl;
    if (gl) {
      try {
        if (this.program) gl.deleteProgram(this.program);
        if (this.vbo) gl.deleteBuffer(this.vbo);
        if (this.vao) gl.deleteVertexArray(this.vao);
        if (this.texGlobal) gl.deleteTexture(this.texGlobal);
        if (this.texRegion) gl.deleteTexture(this.texRegion);
      } catch {
        /* 컨텍스트가 이미 사라졌으면 정리할 것도 없다 */
      }
    }
    this.program = null;
    this.vbo = null;
    this.vao = null;
    this.texGlobal = null;
    this.texRegion = null;
    this.uniforms = {};
    this.gl = null;
    this.map = null;
    // 스타일 교체로 다시 붙을 때 텍스처를 새로 올리도록 상태를 되돌린다(디코딩한 전역 마스크는 모듈 캐시에 남는다)
    this.globalRequested = false;
    this.globalUploaded = false;
    this.regionUploaded = false;
    this.regionUpload = null;
    this.regionRect = null;
    this.regionZoom = -1;
    this.pendingIdleRebuild = false;
  }

  private attachMapEvents(): void {
    const map = this.map;
    if (!map || typeof map.on !== "function") return;
    // 드래그 중(move)에는 지역 마스크(1024×1024 캔버스 재생성 + queryRenderedFeatures + 텍스처 업로드)를
    // 다시 굽지 않는다 — 옛 마스크는 지리 좌표에 붙어 버티고, 안 덮인 곳은 전역 마스크가 맡는다.
    // 굽기는 이동이 끝난 moveend와 타일이 다 온 idle에서만 한다.
    map.on?.("moveend", this.onMoveEnd);
    map.on?.("idle", this.onIdle);
  }

  private detachMapEvents(): void {
    const map = this.map;
    if (!map || typeof map.off !== "function") return;
    map.off?.("moveend", this.onMoveEnd);
    map.off?.("idle", this.onIdle);
  }

  private requestGlobalMask(): void {
    if (this.globalRequested || this.globalUpload) return;
    this.globalRequested = true;
    void loadGlobalWaterMask().then((mask) => {
      if (!mask) return;
      this.globalUpload = mask;
      try {
        this.map?.triggerRepaint?.();
      } catch {
        /* 지도가 정리되는 중 */
      }
    });
  }

  private initGL(gl: WebGL2RenderingContext): void {
    const compile = (type: number, source: string): WebGLShader | null => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn("[ocean-glint] shader compile failed:", gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };
    const vs = compile(gl.VERTEX_SHADER, GLINT_GLSL_VERTEX);
    const fs = compile(gl.FRAGMENT_SHADER, GLINT_GLSL_FRAGMENT);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }
    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("[ocean-glint] program link failed:", gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return;
    }
    this.program = program;
    for (const name of [
      "u_inv_matrix",
      "u_sun",
      "u_water_global",
      "u_water_region",
      "u_region",
      "u_region_on",
      "u_zoom_strength",
      "u_ripple",
    ]) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (vao && vbo) {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
    }
    this.vao = vao;
    this.vbo = vbo;

    this.texGlobal = gl.createTexture();
    this.texRegion = gl.createTexture();
    for (const tex of [this.texGlobal, this.texRegion]) {
      if (!tex) continue;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    }
    if (this.texGlobal) {
      gl.bindTexture(gl.TEXTURE_2D, this.texGlobal);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    if (this.texRegion) {
      gl.bindTexture(gl.TEXTURE_2D, this.texRegion);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  /** 지역 마스크를 지금 시야로 다시 굽는다. 실제로 구웠으면 true */
  rebuildRegionMask(force: boolean): boolean {
    const map = this.map;
    if (!map || !map.getBounds || !map.queryRenderedFeatures || !map.getStyle) return false;
    const zoom = map.getZoom?.() ?? 0;
    if (zoom < OCEAN_GLINT_REGION_MIN_ZOOM) return false;
    const now = Date.now();
    if (!force && now - this.lastRegionAttemptAt < OCEAN_GLINT_REGION_THROTTLE_MS) return false;
    this.lastRegionAttemptAt = now;
    let bounds: BoundsLike;
    try {
      bounds = map.getBounds();
    } catch {
      return false;
    }
    if (!bounds) return false;
    if (
      !force &&
      this.regionRect &&
      Math.abs(this.regionZoom - zoom) < 0.75 &&
      regionCoversBounds(this.regionRect, bounds)
    ) {
      return false;
    }
    try {
      const ids = waterLayerIdsFromStyle(map.getStyle?.());
      if (ids.length === 0) return false;
      const size = OCEAN_GLINT_REGION_MASK_PX;
      const rect = regionFromBounds(bounds);
      const canvas = createMaskCanvas(size, size);
      if (!canvas) return false;
      const ctx = maskContext(canvas);
      if (!ctx) return false;
      const center = map.getCenter?.() ?? { lat: 0, lng: 0 };
      const features = map.queryRenderedFeatures({ layers: ids });
      const degPerPxLon = (rect.width * 360) / size;
      const painted = paintWaterFeatures(ctx, features, rect, size, { degPerPxLon, centerLat: center.lat, zoom });
      // 물 피처가 하나도 없으면 타일이 아직 안 온 것이다 — 옛 마스크/전역 마스크로 버티고 idle에서 다시 굽는다
      if (painted === 0) {
        this.pendingIdleRebuild = true;
        return false;
      }
      this.regionUpload = canvas;
      this.regionRect = rect;
      this.regionZoom = zoom;
      try {
        map.triggerRepaint?.();
      } catch {
        /* 무시 */
      }
      return true;
    } catch {
      /* 벡터 타일이 아직 없거나 스타일 교체 중이면 다음 기회에 */
      return false;
    }
  }

  private maybeRebuildRegion(force: boolean): void {
    this.rebuildRegionMask(force);
  }

  private sunAt(nowMs: number): [number, number, number] | null {
    if (this.sunCache.dir && nowMs - this.sunCache.at < 15_000) return this.sunCache.dir;
    try {
      const [x, y, z] = sunDirection(this.sunProvider());
      this.sunCache = { at: nowMs, dir: [x, y, z] };
      return [x, y, z];
    } catch {
      return this.sunCache.dir;
    }
  }

  /** 태양 위치 공급자를 바꾼다(기본값은 solarTerminator.subsolarPoint) */
  setSunProvider(provider: SunProvider): void {
    this.sunProvider = provider;
    this.sunCache.at = -Infinity;
  }

  private uploadGlobalIfPending(gl: WebGL2RenderingContext): void {
    if (!this.globalUpload || !this.texGlobal) return;
    const { width, height, data } = this.globalUpload;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texGlobal);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    this.globalUpload = null;
    this.globalUploaded = true;
  }

  private uploadRegionIfPending(gl: WebGL2RenderingContext): void {
    if (!this.regionUpload || !this.texRegion) return;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texRegion);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.regionUpload as unknown as TexImageSource,
    );
    this.regionUpload = null;
    this.regionUploaded = true;
  }

  render(gl: WebGL2RenderingContext, options: CustomRenderMethodInput): void {
    const map = this.map;
    if (!this.program || !this.vao || !this.texGlobal || !map) return;
    // 지구본(globe) 렌더링 구간에만 — 적응형 globe가 mercator로 넘어가면(shader variant 'mercator') 비운다
    const variant = options.shaderData?.variantName;
    const mainMatrix = options.defaultProjectionData?.mainMatrix;
    if (variant && variant !== "globe") return;
    if (!mainMatrix) return;

    this.uploadGlobalIfPending(gl);
    this.uploadRegionIfPending(gl);
    if (!this.globalUploaded) return;

    const inv = invertMat4(mainMatrix, this.invScratch);
    if (!inv) return;
    const zoom = map.getZoom?.() ?? 0;
    const sun = this.sunAt(Date.now());
    if (!sun) return;

    const regionOn = this.regionUploaded && this.regionRect ? 1 : 0;
    const region = this.regionRect ?? UNIT_REGION;

    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.STENCIL_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const invFloat = this.invFloatScratch;
    for (let i = 0; i < 16; i += 1) invFloat[i] = inv[i];
    gl.uniformMatrix4fv(this.uniforms.u_inv_matrix ?? null, false, invFloat);
    gl.uniform3f(this.uniforms.u_sun ?? null, sun[0], sun[1], sun[2]);
    gl.uniform4f(this.uniforms.u_region ?? null, region.x0, region.y0, region.width, region.height);
    gl.uniform1f(this.uniforms.u_region_on ?? null, regionOn);
    gl.uniform1f(this.uniforms.u_zoom_strength ?? null, glintZoomStrength(zoom));
    const ripple = glintRippleParams(zoom, this.rippleScratch);
    gl.uniform2f(this.uniforms.u_ripple ?? null, ripple.freq, ripple.amp);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texGlobal);
    gl.uniform1i(this.uniforms.u_water_global ?? null, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texRegion);
    gl.uniform1i(this.uniforms.u_water_region ?? null, 1);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}

const UNIT_REGION: MercatorRect = { x0: 0, y0: 0, width: 1, height: 1 };

const layersByMap = new WeakMap<object, OceanGlintLayer>();

/** 지도에 반사광 커스텀 레이어를 올리고 밤 음영 바로 아래에 둔다 */
export function applyOceanGlint(
  map: OceanGlintMap,
  options: { on: boolean; beforeId?: string },
): void {
  if (!options.on) {
    removeOceanGlint(map);
    return;
  }
  try {
    let layer = layersByMap.get(map as object);
    if (!layer) {
      layer = new OceanGlintLayer();
      layersByMap.set(map as object, layer);
    }
    const beforeId = options.beforeId && map.getLayer(options.beforeId) ? options.beforeId : undefined;
    if (!map.getLayer(OCEAN_GLINT_LAYER_ID)) {
      map.addLayer(layer, beforeId);
    } else if (beforeId && !layerAlreadyBefore(map, OCEAN_GLINT_LAYER_ID, beforeId)) {
      map.moveLayer?.(OCEAN_GLINT_LAYER_ID, beforeId);
    }
  } catch {
    /* 스타일을 바꾸는 중이면 다음 styledata에서 다시 올린다 */
  }
}

export function removeOceanGlint(map: OceanGlintMap): void {
  try {
    if (map.getLayer(OCEAN_GLINT_LAYER_ID)) map.removeLayer(OCEAN_GLINT_LAYER_ID);
  } catch {
    /* 이미 지워졌을 수 있다 */
  }
  layersByMap.delete(map as object);
}

export function resetOceanGlintForTests(): void {
  globalMaskPromise = null;
}
