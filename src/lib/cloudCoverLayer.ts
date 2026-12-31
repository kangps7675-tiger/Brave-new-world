/**
 * 실시간 구름 레이어 — NOAA/NESDIS GMGSI 장파 적외(≈12µm) 전 지구 합성.
 *
 * ── 왜 이 소스인가 ───────────────────────────────────────────────
 * 2026-12-15 확인. 후보를 실제 타일로 받아 픽셀을 열어 본 결과:
 *
 *  · NASA GIBS 구름 계열(MODIS_*_Cloud_Fraction_Day 등) → **과학용 컬러맵**(빨강·자홍)
 *    이라 "구름"이 아니라 열지도로 보인다. 위성 사진 계열(TrueColor)은 **불투명**이라
 *    지구본 육지·바다를 통째로 덮는다. 둘 다 이 레이어의 목적과 맞지 않아 버린다.
 *  · RainViewer 위성 적외 → 공개 API의 `satellite.infrared` 가 **빈 배열**이다(무료 공개 중단).
 *  · SSEC RealEarth `globalir` → 시간당 갱신은 좋지만 타일 전체가 중간 회색(휘도 122~176)으로
 *    균일하게 구워져 있어 밝기→알파로 바꾸면 "구름"이 아니라 **회색 안개**가 된다.
 *  · **NOAA GMGSI 장파 적외**(nowCOAST GeoServer WMS) → 검은 배경에 흰 구름 소용돌이가
 *    그대로 담긴다. 1시간 간격, 전 지구, 키 불필요, CORS 허용, 미국 정부 공개 자료(퍼블릭 도메인).
 *    이 레이어는 이걸 고른다.
 *
 * ── 타일이 불투명한 문제 ─────────────────────────────────────────
 * GMGSI 타일은 **알파가 없는 회색조 PNG**다(맑은 하늘도 중간 회색). 그대로 얹으면
 * 지구본 전체에 회색 막이 씌워진다. 그래서 타일을 받은 브라우저 안에서
 *  ① 밝기(구름 상단 고도) → 알파, ② 색은 높이에 따라 청회색~순백(`cloudTintForLuma`)
 * 으로 다시 구워 쓴다. MapLibre 커스텀 프로토콜(`addProtocol`)이 ImageBitmap을
 * 돌려주는 경로라 서버·프록시가 필요 없다(타일 한 장 45~65ms, 512px).
 *
 * ③ 순백(255)은 합성 범위 밖(위도 ±72.7° 너머)의 **자료 없음** 채움색이다.
 *    지우지 않으면 극지방이 흰 사각형으로 뜬다. 그래서 250~255 구간을 서서히 0으로 떨어뜨리고
 *    그 경계를 2px 페더로 눅인다(구름 꼭대기는 240~249라 손실이 거의 없다 — 실측 0.02%).
 * ④ 정지궤도 시야 한계로 60~72° 구간은 비스듬히 본 밝고 번진 자료다. 메르카토르에서
 *    구면으로 넘길 때 부채살처럼 늘어나 구름으로 안 보이므로 위도 58°→70°로 서서히 지운다.
 *
 * ── 보이는 방식 ─────────────────────────────────────────────────
 * 기본 OFF. 켜면 저줌(0~3.5)에서 최대 0.34, 확대할수록 옅어져 **줌 6에서 0**.
 * 다크 워룸 지구본의 지형 색감과 섞이도록 알파 상한을 낮게 잡았다 — 마커·라벨·전선을
 * 절대 가리지 않는다.
 */

import { activeBasemapTone } from "@/lib/basemapTone";

/** MapLibre 커스텀 프로토콜 이름 — 소스 URL이 `noaacloud://` 로 시작한다 */
export const CLOUD_TILE_PROTOCOL = "noaacloud";

export const CLOUD_SOURCE_ID = "cloud-cover";
export const CLOUD_LAYER_ID = "cloud-cover-layer";

/**
 * 구름 **위에** 남겨야 하는 레이어 — 속보 핀과 지명.
 * 구름은 항공기·선박·기지 위에 얹혀 "구름 너머로 비치는" 리얼리즘 뷰를 만든다.
 * 최대 불투명도가 0.34라 항공기가 사라지지 않고, 확대해 구름이 걷히면 또렷해진다.
 * 클릭·호버는 이 레이어들 몫이라 구름이 가로채지 않는다(구름 레이어는 hit-test 대상이 아님).
 */
export const CLOUD_ABOVE_ANCHORS = ["flash-neon-hit", "map-labels-text"] as const;

/**
 * 한 타일 픽셀 크기. GeoServer가 요청마다 밝기 범위를 다시 잡기 때문에(요청 간 평균 차이 ~4%)
 * 작은 타일을 많이 받으면 타일 경계가 밝기 계단으로 남는다. 512로 받으면 요청 수가 1/4로 줄고
 * 한 번에 넓은 영역을 같은 범위로 그려 경계가 눈에 덜 띈다(해상도 손실 없음).
 */
export const CLOUD_TILE_PX = 512;

/** GMGSI 원본 해상도(약 3km)를 넘겨 요청해도 서버가 보간할 뿐이다 — 줌 6에서 이미 투명 */
export const CLOUD_MAX_ZOOM = 6;

/** NOAA nowCOAST GeoServer — GMGSI 레이어가 올라 있는 WMS */
export const CLOUD_WMS_ENDPOINT =
  "https://nowcoast.noaa.gov/geoserver/observations/satellite/ows";
export const CLOUD_WMS_LAYER = "global_longwave_imagery_mosaic";

/**
 * 자료 지연 2~3시간(문서 기준). 3시간 전 정시로 프레임을 고정한다.
 * 고정하지 않으면 타일마다 다른 시각이 와서 경계가 어긋난다.
 */
export const CLOUD_FRAME_LAG_HOURS = 3;

export const CLOUD_ATTRIBUTION =
  "NOAA/NESDIS GMGSI (전 지구 장파 적외 합성)";
export const CLOUD_ATTRIBUTION_URL =
  "https://www.ospo.noaa.gov/products/imagery/gmgsi/";

/** 휘도→알파 곡선: 이 아래는 맑은 하늘, 이 위는 꼭대기 */
export const CLOUD_CLEAR_LUMA = 118;
export const CLOUD_FULL_LUMA = 238;
export const CLOUD_ALPHA_GAMMA = 1.7;
/** 타일 안에서 굽는 알파 상한 — 실제 표시는 raster-opacity가 한 번 더 곱한다 */
export const CLOUD_PEAK_ALPHA = 0.92;
/** 자료 없음(순백) 채움색을 지우는 구간 */
export const CLOUD_FILL_FROM = 250;
export const CLOUD_FILL_TO = 255;
/** 자료 없음 경계를 부드럽게 지우는 타일 안 페더 반경(px) */
export const CLOUD_FILL_FEATHER_PX = 2;
/**
 * 극지 소거 — GMGSI는 정지궤도 위성 합성이라 위도 ±72° 너머가 비고,
 * 그 직전 구간은 비스듬히 본 자료라 밝고 번지다. 메르카토르에서 구면으로 넘길 때
 * 그 띠가 부채살처럼 길게 늘어나 구름처럼 보이지 않는다. 그래서 위도로 서서히 지운다.
 */
export const CLOUD_POLAR_FADE_FROM_DEG = 58;
export const CLOUD_POLAR_FADE_TO_DEG = 70;

/**
 * 3D 입체감 — 구름이 지구본 위에 붙어 있지 않고 살짝 떠 보이게.
 * 둘 다 타일 안에서 픽셀만 굴리므로 추가 요청·비용이 없다.
 */
/** 지표면 그림자 — 남동쪽으로 밀어 깔고, 아주 옅게 */
export const CLOUD_SHADOW_OFFSET_PX = 4;
export const CLOUD_SHADOW_ALPHA = 0.5;
export const CLOUD_SHADOW_RGB: readonly [number, number, number] = [7, 11, 22];
/** 볼록 음영 — 북서→남동 기울기로 능선은 밝게, 사면은 옅게 */
export const CLOUD_RELIEF_GAIN = 3;
export const CLOUD_RELIEF_HIGHLIGHT = 0.7;
export const CLOUD_RELIEF_SHADE = 0.55;
/** 빛 받는 면은 아주 살짝 짙게, 그늘면은 살짝 옅게 — 색만 바꾸면 납작해 보인다 */
export const CLOUD_RELIEF_DENSITY = 0.28;
/** 남동쪽 사면에 섞는 옅은 회백색 — 2026-12-31 ISS 톤: 청회색(150,166,186) → 따뜻한 회색(166,158,144) */
export const CLOUD_SHADE_RGB: readonly [number, number, number] = [166, 158, 144];

/**
 * 높이별 색 — 적외 밝기는 구름 꼭대기 높이다. 낮은 구름(층운·해무)은 회백색으로 가라앉히고,
 * 높이 솟은 대류운·권운은 따뜻한 아이보리빛으로 띄워 한 장의 흰 막이 아니라 층이 읽히게 한다.
 * 2026-12-31 ISS 톤: 차가운 청회색(196,210,228)·순백(255,255,255) 대신 따뜻한 아이보리·회백으로 정돈했다.
 */
export const CLOUD_LOW_TINT_RGB: readonly [number, number, number] = [214, 206, 192];
export const CLOUD_HIGH_TINT_RGB: readonly [number, number, number] = [252, 245, 230];
export const CLOUD_TINT_LOW_LUMA = 150;
export const CLOUD_TINT_HIGH_LUMA = 214;

/**
 * 줌별 표시 불투명도. 2026-12-31 ISS 톤 — 두꺼운 흰 솜사탕처럼 지형·도시 불빛을 덮지 않도록
 * 전 구간을 낮췄다(0.52 → 0.36, 0.5 → 0.34, 0.45 → 0.3, 0.22 → 0.15). 확대하면 마커·전선이 선명하도록
 * 줌 6에서 완전히 사라지는 것은 그대로다.
 */
export const CLOUD_RASTER_OPACITY = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  0.36,
  2,
  0.34,
  3.5,
  0.3,
  4.4,
  0.15,
  6,
  0,
] as const;

/**
 * 구름 껍데기(`cloudShell.ts`)가 멀리서 구름을 맡는 동안의 평면 구름 불투명도.
 * 줌 2.4 아래는 껍데기가 그리고(0), 3.6에서 평면 타일이 이어받는다. 껍데기를 못 올린 환경은 위 CLOUD_RASTER_OPACITY 그대로다.
 * 2026-12-31 ISS 톤: 0.45 → 0.3, 0.22 → 0.15.
 */
export const CLOUD_RASTER_OPACITY_WITH_SHELL = [
  "interpolate",
  ["linear"],
  ["zoom"],
  2.4,
  0,
  3.6,
  0.3,
  4.4,
  0.15,
  6,
  0,
] as const;

/**
 * 지형(위성) 모드에서 구름을 한 번 더 옅게 누르는 배수 — ISS 톤은 “특히 지형/위성 모드에서”
 * 땅·바다 윤곽과 도시 불빛이 구름에 묻히지 않게 하는 것이 핵심이다.
 * 일반(intel) 다크 지구본은 기존 세기를 유지한다.
 */
export const CLOUD_TERRAIN_OPACITY_SCALE = 0.72;

/**
 * 모드별 평면 구름 불투명도 식. 지형(터레인) 모드면 모든 불투명도 값에 배수를 곱한 새 interpolate 식을 준다.
 * 맨 앞 세 원소(interpolate·linear·[zoom]) 다음부터가 [줌, 값, 줌, 값, …] 쌍이다.
 */
export function cloudRasterOpacityExpr(withShell: boolean, terrain: boolean): unknown {
  const base = withShell ? CLOUD_RASTER_OPACITY_WITH_SHELL : CLOUD_RASTER_OPACITY;
  if (!terrain) return base;
  return (base as readonly unknown[]).map((v, i) =>
    i >= 4 && i % 2 === 0 && typeof v === "number" ? Number((v * CLOUD_TERRAIN_OPACITY_SCALE).toFixed(4)) : v,
  );
}

/** 웹 메르카토르 세계 반폭(m) — EPSG:3857 */
const MERCATOR_HALF_WORLD = 20037508.342789244;

export type CloudTileRef = {
  /** 프레임 시각(epoch ms, 정시) */
  frameMs: number;
  z: number;
  x: number;
  y: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * 한 픽셀의 밝기 → 알파. 순수 함수(테스트 대상).
 *
 * 맑은 하늘(휘도 104 이하)은 0, 두꺼운 구름 꼭대기(236 이상)는 CLOUD_PEAK_ALPHA.
 * 250 위로는 자료 없음 채움색이라 0으로 떨어뜨린다.
 */
export function cloudAlphaForLuma(luma: number): number {
  const normalized = clamp(
    (luma - CLOUD_CLEAR_LUMA) / (CLOUD_FULL_LUMA - CLOUD_CLEAR_LUMA),
    0,
    1,
  );
  const cloud = Math.pow(normalized, CLOUD_ALPHA_GAMMA) * CLOUD_PEAK_ALPHA;
  const keep = 1 - smoothstep(CLOUD_FILL_FROM, CLOUD_FILL_TO, luma);
  return cloud * keep;
}

/** 0~255 조회표 — 픽셀마다 pow를 부르지 않으려고 한 번만 채운다 */
const CLOUD_ALPHA_LUT = (() => {
  const table = new Float32Array(256);
  for (let value = 0; value < 256; value += 1) {
    table[value] = cloudAlphaForLuma(value);
  }
  return table;
})();

/** 0~255 밝기 → 구름 기본색(R,G,B). 픽셀마다 보간하지 않도록 한 번만 만든다 */
export function cloudTintForLuma(luma: number): [number, number, number] {
  const t = smoothstep(CLOUD_TINT_LOW_LUMA, CLOUD_TINT_HIGH_LUMA, luma);
  return [
    CLOUD_LOW_TINT_RGB[0] + (CLOUD_HIGH_TINT_RGB[0] - CLOUD_LOW_TINT_RGB[0]) * t,
    CLOUD_LOW_TINT_RGB[1] + (CLOUD_HIGH_TINT_RGB[1] - CLOUD_LOW_TINT_RGB[1]) * t,
    CLOUD_LOW_TINT_RGB[2] + (CLOUD_HIGH_TINT_RGB[2] - CLOUD_LOW_TINT_RGB[2]) * t,
  ];
}

const CLOUD_TINT_LUT = (() => {
  const table = new Float32Array(256 * 3);
  for (let value = 0; value < 256; value += 1) {
    const [r, g, b] = cloudTintForLuma(value);
    table[value * 3] = r;
    table[value * 3 + 1] = g;
    table[value * 3 + 2] = b;
  }
  return table;
})();

/**
 * 메르카토르 타일 행 → 위도(도).
 * z/x/y 타일의 row번째 행(0=타일 위)이 지구 어느 위도인지 돌려준다.
 */
export function latitudeForTileRow(
  z: number,
  y: number,
  row: number,
  height = 256,
): number {
  const tiles = Math.pow(2, z);
  const worldY = (y * height + row + 0.5) / (height * tiles);
  return Math.atan(Math.sinh(Math.PI * (1 - 2 * worldY))) * (180 / Math.PI);
}

/** 타일 행별 극지 소거 계수(1 → 0) */
export function cloudPolarFade(z: number, y: number, height = 256): Float32Array {
  const fade = new Float32Array(height);
  for (let row = 0; row < height; row += 1) {
    const latitude = Math.abs(latitudeForTileRow(z, y, row, height));
    fade[row] = 1 - smoothstep(CLOUD_POLAR_FADE_FROM_DEG, CLOUD_POLAR_FADE_TO_DEG, latitude);
  }
  return fade;
}

/**
 * RGBA 버퍼를 제자리에서 다시 굽는다 — 회색조 적외 → 높이별 색 + 밝기 알파.
 * 캔버스 없이도 돌기 때문에 vitest에서 그대로 검증한다.
 *
 * `NOAA GMGSI` 합성 범위 밖은 **순백 채움색**이다. 그 경계가 그대로 남으면
 * 톱니 같은 흰 선·사각형 테두리가 보이므로, 채움 마스크를 한 번 불려
 * 경계 몇 픽셀을 서서히 비운다(타일이 확대되면 그 폭도 같이 늘어나 부드럽다).
 * 원본 알파가 있는 타일(누락 구역이 투명한 경우)은 그 알파를 곱해 살린다.
 */
export function applyCloudAlpha(
  data: Uint8ClampedArray | number[],
  width?: number,
  height?: number,
  rowFade?: Float32Array,
): void {
  const pixels = data.length / 4;
  const w = width ?? Math.round(Math.sqrt(pixels));
  const h = height ?? Math.ceil(pixels / w);
  const count = Math.min(pixels, w * h);

  /**
   * 1단계 — 밝기 곡선은 0~255 조회표로 한 번만 만든다(pow는 픽셀마다 부르기 비싸다).
   * 채움(순백) 픽셀이 하나도 없는 타일이 흔하므로 그때는 페더 블러를 통째로 건너뛴다.
   */
  const body = new Float32Array(count);
  const lumaIndex = new Uint8Array(count);
  const fill = new Float32Array(count);
  let fillPixels = 0;
  for (let i = 0; i < count; i += 1) {
    const o = i * 4;
    const luma = data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114;
    body[i] = CLOUD_ALPHA_LUT[luma | 0] ?? 0;
    lumaIndex[i] = luma > 255 ? 255 : luma | 0;
    if (luma >= CLOUD_FILL_FROM) {
      fill[i] = 1;
      fillPixels += 1;
    }
  }
  const feather = fillPixels > 0 ? boxBlur(fill, w, h, CLOUD_FILL_FEATHER_PX) : null;

  /** 2단계 — 그릴 수 있는지(마스크). 극지 소거는 행 단위라 행마다 한 번만 읽는다. */
  const mask = new Float32Array(count);
  for (let y = 0; y < h; y += 1) {
    const polar = rowFade ? (rowFade[y] ?? 1) : 1;
    const row = y * w;
    for (let x = 0; x < w; x += 1) {
      const i = row + x;
      if (i >= count) break;
      const keep = feather ? 1 - feather[i] : 1;
      mask[i] = keep * (data[i * 4 + 3] / 255) * polar;
    }
  }

  const [shadowR, shadowG, shadowB] = CLOUD_SHADOW_RGB;
  const [shadeR, shadeG, shadeB] = CLOUD_SHADE_RGB;
  const dx = CLOUD_SHADOW_OFFSET_PX;
  const dy = CLOUD_SHADOW_OFFSET_PX;

  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    for (let x = 0; x < w; x += 1) {
      const i = row + x;
      if (i >= count) break;
      const o = i * 4;
      const alpha = Math.min(1, body[i] * mask[i]);

      // 맑은 하늘이 대부분인 타일에서 계산을 통째로 건너뛴다(이웃 그림자만 확인)
      if (alpha < 0.002 && (x < dx || y < dy || body[i - dy * w - dx] * mask[i - dy * w - dx] < 0.002)) {
        data[o] = 0;
        data[o + 1] = 0;
        data[o + 2] = 0;
        data[o + 3] = 0;
        continue;
      }

      /**
       * 그림자 — 이 픽셀의 남동쪽(+x, +y)에 깔리므로 여기에는 북서쪽
       * (x-dx, y-dy) 구름의 그림자가 내려온다. 구름 윤곽에서만 보이게 해서
       * 고른 구름판 전체가 탁해지지 않는다(떠 보이는 느낌은 가장자리에서 온다).
       */
      let shadow = 0;
      if (x >= dx && y >= dy) {
        const si = i - dy * w - dx;
        const edge = body[si] * mask[si] - alpha;
        if (edge > 0) shadow = edge * CLOUD_SHADOW_ALPHA * mask[i];
      }

      /**
       * 볼록 음영 — 북서 이웃이 두껍고 남동 이웃이 얇으면 그 면은 빛을 받는
       * 능선이다. 반대면은 그늘. 두께 차이만 보므로 구름이 없는 곳은 0.
       */
      let slope = 0;
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) {
        const nw = i - w - 1;
        const se = i + w + 1;
        slope = body[nw] * mask[nw] - body[se] * mask[se];
      }
      const light = slope > 0.0001 || slope < -0.0001
        ? Math.max(-1, Math.min(1, slope * CLOUD_RELIEF_GAIN))
        : 0;
      const lit = light > 0 ? light * CLOUD_RELIEF_HIGHLIGHT : 0;
      const shade = light < 0 ? -light * CLOUD_RELIEF_SHADE : 0;
      // 빛 받는 면은 살짝 짙게, 그늘면은 살짝 옅게 — 볼록함은 밀도 차이에서 온다
      const dense = Math.max(0, Math.min(1, alpha * (1 + light * CLOUD_RELIEF_DENSITY)));
      const tintOffset = lumaIndex[i] * 3;
      const tintR = CLOUD_TINT_LUT[tintOffset];
      const tintG = CLOUD_TINT_LUT[tintOffset + 1];
      const tintB = CLOUD_TINT_LUT[tintOffset + 2];
      const cloudR = tintR + (255 - tintR) * lit + (shadeR - tintR) * shade;
      const cloudG = tintG + (255 - tintG) * lit + (shadeG - tintG) * shade;
      const cloudB = tintB + (255 - tintB) * lit + (shadeB - tintB) * shade;

      // 그림자를 구름 밑에 먼저 깔고, 그 위에 구름을 얹는다
      const weight = shadow * (1 - dense);
      const outAlpha = dense + weight;
      if (outAlpha <= 0.0001) {
        data[o] = 0;
        data[o + 1] = 0;
        data[o + 2] = 0;
        data[o + 3] = 0;
        continue;
      }
      const inv = 1 / outAlpha;
      data[o] = Math.round((cloudR * dense + shadowR * weight) * inv);
      data[o + 1] = Math.round((cloudG * dense + shadowG * weight) * inv);
      data[o + 2] = Math.round((cloudB * dense + shadowB * weight) * inv);
      data[o + 3] = Math.round(outAlpha * 255);
    }
  }
}

/** 분리형 박스 블러 (가로 → 세로) — 256px 타일에서 1ms 수준 */
function boxBlur(
  source: Float32Array,
  width: number,
  height: number,
  radius: number,
): Float32Array {
  if (radius <= 0) return source;
  const horizontal = new Float32Array(source.length);
  const window = radius * 2 + 1;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    let sum = 0;
    for (let x = -radius; x <= radius; x += 1) {
      sum += source[row + clampIndex(x, width)];
    }
    for (let x = 0; x < width; x += 1) {
      horizontal[row + x] = sum / window;
      sum -= source[row + clampIndex(x - radius, width)];
      sum += source[row + clampIndex(x + radius + 1, width)];
    }
  }
  const out = new Float32Array(source.length);
  for (let x = 0; x < width; x += 1) {
    let sum = 0;
    for (let y = -radius; y <= radius; y += 1) {
      sum += horizontal[clampIndex(y, height) * width + x];
    }
    for (let y = 0; y < height; y += 1) {
      out[y * width + x] = sum / window;
      sum -= horizontal[clampIndex(y - radius, height) * width + x];
      sum += horizontal[clampIndex(y + radius + 1, height) * width + x];
    }
  }
  return out;
}

function clampIndex(value: number, length: number): number {
  return value < 0 ? 0 : value >= length ? length - 1 : value;
}

/** now(ms) → 프레임 시각(정시로 내림, CLOUD_FRAME_LAG_HOURS 만큼 과거) */
export function cloudFrameMs(now: number): number {
  const hour = 60 * 60 * 1000;
  const shifted = now - CLOUD_FRAME_LAG_HOURS * hour;
  return Math.floor(shifted / hour) * hour;
}

/** WMS `time=` 값 — ISO8601(UTC) */
export function cloudFrameIso(frameMs: number): string {
  return new Date(frameMs).toISOString();
}

/** MapLibre 소스에 넣는 타일 템플릿 */
export function cloudTileTemplate(frameMs: number): string {
  return `${CLOUD_TILE_PROTOCOL}://gmgs/${Math.round(frameMs)}/{z}/{x}/{y}`;
}

/** `noaacloud://gmgs/<frameMs>/<z>/<x>/<y>` */
export function parseCloudTileUrl(url: string): CloudTileRef | null {
  const match = /^noaacloud:\/\/gmgs\/(\d+)\/(\d+)\/(\d+)\/(\d+)$/.exec(url ?? "");
  if (!match) return null;
  const [, frame, z, x, y] = match;
  const ref = {
    frameMs: Number(frame),
    z: Number(z),
    x: Number(x),
    y: Number(y),
  };
  if (!Number.isFinite(ref.frameMs) || !Number.isFinite(ref.z)) return null;
  return ref;
}

/** 타일 → EPSG:3857 bbox 문자열 (WMS 1.3.0 은 x,y 순서) */
export function cloudTileBbox3857(z: number, x: number, y: number): string {
  const span = (MERCATOR_HALF_WORLD * 2) / Math.pow(2, z);
  const minX = -MERCATOR_HALF_WORLD + x * span;
  const maxY = MERCATOR_HALF_WORLD - y * span;
  const minY = maxY - span;
  const maxX = minX + span;
  // 소수 둘째 자리로 고정 — 같은 타일이 같은 URL이 되어 캐시가 산다
  return [minX, minY, maxX, maxY].map((v) => v.toFixed(2)).join(",");
}

/** 실제로 GET 하는 WMS 주소 */
export function cloudWmsTileUrl(
  frameMs: number,
  z: number,
  x: number,
  y: number,
): string {
  const params = new URLSearchParams({
    service: "WMS",
    version: "1.3.0",
    request: "GetMap",
    layers: CLOUD_WMS_LAYER,
    styles: "",
    format: "image/png",
    transparent: "true",
    width: String(CLOUD_TILE_PX),
    height: String(CLOUD_TILE_PX),
    crs: "EPSG:3857",
    bbox: cloudTileBbox3857(z, x, y),
    time: cloudFrameIso(frameMs),
  });
  return `${CLOUD_WMS_ENDPOINT}?${params.toString()}`;
}

/** 3D 지구본 위에서도 무대가 되는 최소한의 MapLibre Map 표면 */
export type CloudLayerMap = {
  getStyle: () => { layers?: { id: string; type?: string }[] } | undefined;
  getSource: (id: string) => unknown;
  getLayer: (id: string) => unknown;
  addSource?: (id: string, source: Record<string, unknown>) => void;
  removeSource?: (id: string) => void;
  addLayer?: (layer: Record<string, unknown>, beforeId?: string) => void;
  removeLayer?: (id: string) => void;
  moveLayer?: (id: string, beforeId?: string) => void;
};

/**
 * 구름을 끼워 넣을 자리 — 속보 핀/지명 바로 아래.
 * 둘 다 아직 없으면 베이스맵 라벨(symbol) 앞으로 물러난다.
 */
export function cloudBeforeId(map: CloudLayerMap): string | undefined {
  try {
    const layers = map.getStyle()?.layers ?? [];
    if (layers.length === 0) return undefined;
    const ids = new Set(layers.map((layer) => layer.id));
    const anchor = CLOUD_ABOVE_ANCHORS.find((id) => ids.has(id));
    if (anchor) return anchor;
    return layers.find((layer) => layer.type === "symbol")?.id;
  } catch {
    return undefined;
  }
}

/** 지도별로 지금 올라가 있는 프레임 — 프레임이 바뀌면 소스를 갈아 끼운다 */
const appliedFrames = new WeakMap<object, number>();

/** 구름 껍데기가 텍스처까지 올린 지도 — 이때만 평면 구름이 멀리서 물러난다 */
const shellActiveMaps = new WeakSet<object>();

/**
 * 구름 껍데기가 실제로 그릴 수 있게 되면 true, 내려가면 false. 이미 올라간 평면 구름의 불투명도도 바로 맞춘다.
 * 껍데기가 텍스처를 못 받으면 부르지 않으므로 평면 구름이 예전처럼 전부 맡는다.
 */
export function setCloudShellActive(map: CloudLayerMap, active: boolean): void {
  if (active) shellActiveMaps.add(map as object);
  else shellActiveMaps.delete(map as object);
  try {
    const paintable = map as CloudLayerMap & {
      setPaintProperty?: (layerId: string, name: string, value: unknown) => void;
    };
    if (paintable.getLayer(CLOUD_LAYER_ID)) {
      paintable.setPaintProperty?.(
        CLOUD_LAYER_ID,
        "raster-opacity",
        cloudRasterOpacityExpr(active, activeBasemapTone() === "light"),
      );
    }
  } catch {
    /* 스타일 교체 중이면 다음 적용 때 맞춰진다 */
  }
}

export function isCloudShellActive(map: CloudLayerMap): boolean {
  return shellActiveMaps.has(map as object);
}

export function removeCloudCover(map: CloudLayerMap): void {
  try {
    if (map.getLayer(CLOUD_LAYER_ID)) map.removeLayer?.(CLOUD_LAYER_ID);
    if (map.getSource(CLOUD_SOURCE_ID)) map.removeSource?.(CLOUD_SOURCE_ID);
  } catch {
    /* 스타일 교체(setStyle) 중이면 이미 정리됐을 수 있다 */
  }
  appliedFrames.delete(map as object);
}

/**
 * 구름 레이어를 켜고 끈다. 켤 때 프레임이 지난 것과 다르면 소스를 새로 만든다.
 * 실패해도 지도는 그대로 동작해야 하므로 전부 try 안에서 처리한다.
 */
export function applyCloudCover(
  map: CloudLayerMap,
  options: { on: boolean; frameMs: number },
): void {
  if (!options.on) {
    removeCloudCover(map);
    return;
  }
  const { frameMs } = options;
  const applied = appliedFrames.get(map as object);
  if (applied !== undefined && applied !== frameMs) removeCloudCover(map);

  try {
    if (!map.getSource(CLOUD_SOURCE_ID)) {
      map.addSource?.(CLOUD_SOURCE_ID, {
        type: "raster",
        tiles: [cloudTileTemplate(frameMs)],
        tileSize: CLOUD_TILE_PX,
        minzoom: 0,
        maxzoom: CLOUD_MAX_ZOOM,
        attribution: CLOUD_ATTRIBUTION,
      });
    }
    const beforeId = cloudBeforeId(map);
    // 2026-12-31 ISS 톤 — 지형(위성) 모드에서는 구름을 한 번 더 옆게(CLOUD_TERRAIN_OPACITY_SCALE)
    const toneTerrain = activeBasemapTone() === "light";
    if (!map.getLayer(CLOUD_LAYER_ID)) {
      map.addLayer?.(
        {
          id: CLOUD_LAYER_ID,
          type: "raster",
          source: CLOUD_SOURCE_ID,
          paint: {
            "raster-opacity": cloudRasterOpacityExpr(shellActiveMaps.has(map as object), toneTerrain),
            "raster-resampling": "linear",
            "raster-fade-duration": 300,
          },
        },
        beforeId,
      );
    } else {
      // 이미 올라가 있는 레이어도 모드 톤에 맞춰 불투명도를 다시 칠한다(모드 전환 뒤 스타일이 유지될 때)
      (map as CloudLayerMap & { setPaintProperty?: (id: string, name: string, value: unknown) => void })
        .setPaintProperty?.(
          CLOUD_LAYER_ID,
          "raster-opacity",
          cloudRasterOpacityExpr(shellActiveMaps.has(map as object), toneTerrain),
        );
      if (beforeId) {
        // 항공기 위·핀 아래를 지킨다. React 레이어가 늦게 붙어 순서가 밀렸으면 여기서 되돌린다.
        map.moveLayer?.(CLOUD_LAYER_ID, beforeId);
      }
    }
    appliedFrames.set(map as object, frameMs);
  } catch {
    /* 소스·레이어 조작 실패 — 구름 없이 지도는 정상 동작 */
  }
}

/** 구름 레이어가 지금 지도에 올라가 있는지 (프레임 갱신 판단용) */
export function cloudCoverAppliedFrame(map: CloudLayerMap): number | undefined {
  return appliedFrames.get(map as object);
}

type ScratchCanvas = {
  canvas: OffscreenCanvas | HTMLCanvasElement;
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
};

function createScratchCanvas(width: number, height: number): ScratchCanvas | null {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (ctx) return { canvas, ctx };
  }
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx) return { canvas, ctx };
  }
  return null;
}

/**
 * 받은 회색조 타일을 알파 있는 청백색 구름으로 다시 굽는다.
 * 캔버스를 못 쓰는 환경(아주 오래된 브라우저)에서는 원본을 그대로 돌려준다 —
 * 그때는 회색 막이 끼지만 지도 자체는 멀쩡하고, 원본이 그대로 보이는 편이 낫다.
 */
export async function recolorCloudTile(
  source: ImageBitmap,
  rowFade?: Float32Array,
): Promise<ImageBitmap> {
  const scratch = createScratchCanvas(source.width, source.height);
  if (!scratch) return source;
  try {
    scratch.ctx.drawImage(source, 0, 0);
    const image = scratch.ctx.getImageData(0, 0, source.width, source.height);
    applyCloudAlpha(image.data, source.width, source.height, rowFade);
    scratch.ctx.putImageData(image, 0, 0);
    return await createImageBitmap(scratch.canvas);
  } catch {
    return source;
  }
}

type CloudProtocolHandler = (
  params: { url: string },
  abortController: AbortController,
) => Promise<{ data: ImageBitmap }>;

/** MapLibre가 타일 한 장을 요청할 때 부르는 로더 */
export const loadCloudTile: CloudProtocolHandler = async (params, abortController) => {
  const tile = parseCloudTileUrl(params.url);
  if (!tile) throw new Error(`cloud tile: 잘못된 주소 ${params.url}`);
  const response = await fetch(cloudWmsTileUrl(tile.frameMs, tile.z, tile.x, tile.y), {
    signal: abortController?.signal,
    credentials: "omit",
    mode: "cors",
  });
  if (!response.ok) throw new Error(`cloud tile ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob());
  try {
    return {
      data: await recolorCloudTile(bitmap, cloudPolarFade(tile.z, tile.y, bitmap.height)),
    };
  } finally {
    bitmap.close?.();
  }
};

type ProtocolHost = {
  addProtocol: (name: string, loadFn: CloudProtocolHandler) => void;
};

let protocolRegistered = false;

/** 프로토콜은 전역 한 번만 — 지도가 여러 번 떠도 재등록하지 않는다 */
export function registerCloudTileProtocol(host: ProtocolHost): void {
  if (protocolRegistered) return;
  protocolRegistered = true;
  host.addProtocol(CLOUD_TILE_PROTOCOL, loadCloudTile);
}

/** 테스트용 — 등록 상태를 되돌린다 */
export function resetCloudTileProtocolForTests(): void {
  protocolRegistered = false;
}
