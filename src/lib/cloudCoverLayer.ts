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
 * 지구본 전체에 회색 막이 씌워진다. 그래서 브라우저 안에서 밝기(구름 상단 고도)를 알파로,
 * 색은 높이에 따라 회백~아이보리(`cloudTintForLuma`)로 다시 구워 쓴다.
 *
 * ── 2027-01-01: 전 지구 한 장(2048²) 요청으로 바꾼 이유 ────────────
 * GeoServer는 **요청마다 밝기 범위를 다시 잡는다**(자동 대비 스트레치). 512px 타일 16장을
 * 따로 받으면 타일 경계마다 밝기가 10~24 계단으로 튀어, 알파를 또렷하게 올린 순간
 * 구름 위에 직사각형 이음매가 드러났다(실측: 경계 편차 23.9 vs 내부 3.3).
 * 이제 같은 WMS를 **메르카토르 전 지구 2048×2048 한 장**(`cloudWorldWmsUrl`)으로 받아
 *  ① 구름 껍데기 셰이더가 이 원본 텍스처를 GPU에서 직접 읽고(껍데기 경로는 JS 픽셀 루프 없음),
 *  ② 평면 래스터 타일은 같은 한 장을 잘라(`cloudTileSourceRect`) 굽는다.
 * 요청은 프레임마다 한 번, 밝기 기준도 전 지구에서 하나라 이음매가 없다.
 *
 * ③ 순백(255)은 합성 범위 밖(위도 ±72.7° 너머)의 **자료 없음** 채움색이다.
 *    지우지 않으면 극지방이 흰 사각형으로 뜬다. 그래서 250~255 구간을 서서히 0으로 떨어뜨리고
 *    그 경계를 2px 페더로 눅인다.
 * ④ 정지궤도 시야 한계로 60~72° 구간은 비스듬히 본 밝고 번진 자료다. 메르카토르에서
 *    구면으로 넘길 때 부채살처럼 늘어나 구름으로 안 보이므로 위도 58°→70°로 서서히 지운다.
 *
 * ── 보이는 방식 (2027-01-01 실사 궤도 구름) ───────────────────────
 * 기본 OFF. 밝기 곡선을 소프트 스레시홀드+감마로 세워 **맑은 하늘은 완전히 투명하고,
 * 두꺼운 전선·소용돌이·열대수렴대만 또렷한 흰 구름으로** 뜬다. 줌이 커지면 옅어져
 * **줌 6에서 0**이라 확대 시 마커·라벨·전선을 가리지 않는다.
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

/**
 * 전 지구 텍스처 한 변(px). 껍데기(`cloudShell.ts`)와 평면 타일이 같은 원본을 쓴다.
 * 2048이면 적도에서 1px ≈ 20km — GMGSI 원본(3km)을 화면 크기에서 충분히 담는 선.
 */
export const CLOUD_WORLD_PX = 2048;

/**
 * 휘도→알파 곡선: 이 아래는 맑은 하늘, 이 위는 구름 꼭대기.
 * 2027-01-01 — 전 지구 한 장 스트레치 기준으로 실측 보정(맑은 바다 70~95, 사하라 101~114,
 * 폭풍 140~190, 깊은 대류 185~200). 소프트 스레시홀드 + 감마 1.05로 얇은 안개는 옅게,
 * 두꺼운 구름은 거의 불투명하게 세운다.
 */
export const CLOUD_CLEAR_LUMA = 116;
export const CLOUD_FULL_LUMA = 204;
export const CLOUD_ALPHA_GAMMA = 1.05;
/** 텍스처에 굽는 알파 상한 — 실제 표시는 raster-opacity가 한 번 더 곱한다 */
export const CLOUD_PEAK_ALPHA = 0.96;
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
export const CLOUD_TINT_LOW_LUMA = 132;
export const CLOUD_TINT_HIGH_LUMA = 186;

/**
 * 줌별 표시 불투명도. 2027-01-01 실사 궤도 구름 — 밝기 곡선이 이미 맑은 하늘을 0으로 만들기
 * 때문에 전역 불투명도를 낮춰 두면 두꺼운 구름까지 안개처럼 사라진다(12-31 0.36의 원인).
 * 껍데기가 없는 기기에서도 같은 세기로 보이게 올리고, 확대하면 마커·전선이 선명하도록
 * 줌 6에서 완전히 사라지는 것은 그대로다.
 */
export const CLOUD_RASTER_OPACITY = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  0.9,
  2,
  0.88,
  3.5,
  0.82,
  4.4,
  0.5,
  6,
  0,
] as const;

/**
 * 구름 껍데기(`cloudShell.ts`)가 멀리서 구름을 맡는 동안의 평면 구름 불투명도.
 * 줌 2.4 아래는 껍데기가 그리고(0), 3.6에서 평면 타일이 이어받는다. 껍데기를 못 올린 환경은 위 CLOUD_RASTER_OPACITY 그대로다.
 */
export const CLOUD_RASTER_OPACITY_WITH_SHELL = [
  "interpolate",
  ["linear"],
  ["zoom"],
  2.4,
  0,
  3.6,
  0.82,
  4.4,
  0.5,
  6,
  0,
] as const;

/**
 * 지형(위성) 모드에서 구름 불투명도에 곱하는 배수. 12-31의 0.72는 지형 화면의 구름을
 * 거의 지웠다(최대 0.26×구름 밀도) — 지금은 밝기 곡선이 맑은 곳을 0으로 비우므로
 * 0.92로 살짝만 눌러 땅·바다 윤곽을 지키면서 구름 띠가 입체적으로 보이게 둔다.
 */
export const CLOUD_TERRAIN_OPACITY_SCALE = 0.92;

/**
 * 구름 껍데기가 저줌 구름을 맡을 수 있는 기기에서 평면 타일 소스를 이 줌부터만 요청한다.
 * 궤도 저줌에서 켤 때 16장 타일을 한꺼번에 받아 굽던 일(첫 토글 멈춤의 큰 몫)을 없앤다.
 * 껍데기가 텍스처를 못 받으면 `setCloudShellExpected(map, false)`로 0까지 다시 내린다.
 */
export const CLOUD_RASTER_SHELL_MINZOOM = 3.0;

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
  // 소프트 스레시홀드(가장자리를 부드럽게 세우고) + 감마(얇은 구름은 옅게, 꼭대기는 꽉 차게)
  const soft = normalized * normalized * (3 - 2 * normalized);
  const cloud = Math.pow(soft, CLOUD_ALPHA_GAMMA) * CLOUD_PEAK_ALPHA;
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

/** 실제로 GET 하는 타일 WMS 주소(옛 타일 경로 — 테스트·호환용) */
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

/** 전 지구 한 장(메르카토르)의 bbox — EPSG:3857 세계 전체 */
export function cloudWorldBbox3857(): string {
  return [-MERCATOR_HALF_WORLD, -MERCATOR_HALF_WORLD, MERCATOR_HALF_WORLD, MERCATOR_HALF_WORLD]
    .map((v) => v.toFixed(2))
    .join(",");
}

/**
 * 프레임당 한 번만 받는 전 지구 구름 원본 주소. 껍데기 텍스처와 평면 타일이 같은 응답을 나눠 쓴다.
 * 타일마다 따로 받을 때 생기던 밝기 이음매(요청별 자동 스트레치)가 없다.
 */
export function cloudWorldWmsUrl(frameMs: number): string {
  const params = new URLSearchParams({
    service: "WMS",
    version: "1.3.0",
    request: "GetMap",
    layers: CLOUD_WMS_LAYER,
    styles: "",
    format: "image/png",
    transparent: "true",
    width: String(CLOUD_WORLD_PX),
    height: String(CLOUD_WORLD_PX),
    crs: "EPSG:3857",
    bbox: cloudWorldBbox3857(),
    time: cloudFrameIso(frameMs),
  });
  return `${CLOUD_WMS_ENDPOINT}?${params.toString()}`;
}

/** z/x/y 타일이 전 지구 텍스처의 어느 사각형인지 (px) */
export function cloudTileSourceRect(
  tile: { z: number; x: number; y: number },
  worldPx = CLOUD_WORLD_PX,
): { sx: number; sy: number; sw: number; sh: number } {
  const side = Math.pow(2, tile.z);
  const size = worldPx / side;
  return { sx: tile.x * size, sy: tile.y * size, sw: size, sh: size };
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

/** 구름 껍데기가 저줌을 맡기로 한 지도 — 평면 타일 소스를 줌 3.0부터만 요청한다 */
const shellExpectedMaps = new WeakSet<object>();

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

export function isCloudShellExpected(map: CloudLayerMap): boolean {
  return shellExpectedMaps.has(map as object);
}

/** 상태 표시만 지운다(소스는 건드리지 않는다) — 껍데기를 끌 때처럼 평면 구름도 함께 내려가는 자리용 */
export function clearCloudShellExpected(map: CloudLayerMap): void {
  shellExpectedMaps.delete(map as object);
}

/**
 * 구름 껍데기가 저줌 구름을 맡을 예정인지 알린다.
 * 켜면 평면 타일 소스를 CLOUD_RASTER_SHELL_MINZOOM부터만 요청해 첫 토글에 16장 타일을
 * 한꺼번에 굽지 않는다. 껍데기가 텍스처를 못 받으면 false로 되돌려 0부터 다시 받게 한다.
 * 상태가 바뀌면 이미 올라간 소스를 새 minzoom으로 다시 만든다.
 */
export function setCloudShellExpected(map: CloudLayerMap, expected: boolean, frameMs?: number): void {
  const had = shellExpectedMaps.has(map as object);
  if (expected === had) return;
  if (expected) shellExpectedMaps.add(map as object);
  else shellExpectedMaps.delete(map as object);
  const frame = frameMs ?? appliedFrames.get(map as object);
  if (frame === undefined) return;
  try {
    removeCloudCover(map);
    applyCloudCover(map, { on: true, frameMs: frame });
  } catch {
    /* 다음 적용 때 맞춰진다 */
  }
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
        // 껍데기가 저줌을 맡을 기기면 평면 타일은 줌 3.0부터만 받는다(첫 토글 멈춤 완화)
        minzoom: shellExpectedMaps.has(map as object) ? CLOUD_RASTER_SHELL_MINZOOM : 0,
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
 * 전 지구 구름 원본(2048² 메르카토르, LA)을 프레임당 한 번만 받아 캐시한다.
 * 껍데기 텍스처와 평면 타일이 같은 ImageBitmap을 나눠 쓰고, 밝기 기준도 전 지구에서 하나다.
 */
type WorldBitmapLoader = (url: string) => Promise<ImageBitmap>;

async function fetchWorldBitmap(url: string): Promise<ImageBitmap> {
  const response = await fetch(url, { credentials: "omit", mode: "cors" });
  if (!response.ok) throw new Error(`cloud world ${response.status}`);
  return createImageBitmap(await response.blob());
}

const worldBitmaps = new Map<number, Promise<ImageBitmap>>();

export function loadCloudWorldBitmap(
  frameMs: number,
  loadBitmap: WorldBitmapLoader = fetchWorldBitmap,
): Promise<ImageBitmap> {
  const cached = worldBitmaps.get(frameMs);
  if (cached) return cached;
  const pending = loadBitmap(cloudWorldWmsUrl(frameMs));
  worldBitmaps.set(frameMs, pending);
  void pending.then(
    () => {
      // 새 프레임이 오면 옛 프레임 비트맵은 놓아 준다(메모리 가드)
      for (const [key, value] of [...worldBitmaps]) {
        if (key === frameMs) continue;
        worldBitmaps.delete(key);
        void value.then((old) => old.close?.(), () => {});
      }
    },
    () => {
      // 실패한 프레임은 캐시에서 지워 다음 요청이 다시 시도한다
      if (worldBitmaps.get(frameMs) === pending) worldBitmaps.delete(frameMs);
    },
  );
  return pending;
}

/** 테스트용 — 캐시를 비운다 */
export function resetCloudWorldCacheForTests(): void {
  worldBitmaps.clear();
}

type CloudProtocolHandler = (
  params: { url: string },
  abortController: AbortController,
) => Promise<{ data: ImageBitmap }>;

function yieldToMain(): Promise<void> {
  const sched = typeof globalThis !== "undefined"
    ? (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler
    : undefined;
  if (sched && typeof sched.yield === "function") return sched.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** 한 번에 한 장만 굽고 사이사이 메인 스레드에 양보한다 — 토글 직후 UI가 얼지 않는다 */
let recolorTail: Promise<unknown> = Promise.resolve();

function enqueueRecolor<T>(job: () => Promise<T>): Promise<T> {
  const run = recolorTail.then(async () => {
    await yieldToMain();
    return job();
  });
  recolorTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/**
 * 전 지구 원본에서 타일 영역을 잘라 알파 있는 구름 타일로 굽는다.
 * 이음매 없는 밝기 기준을 그대로 쓰고, 픽셀 루프는 타일 한 장(512²) 크기다.
 */
async function buildCloudTile(tile: CloudTileRef): Promise<ImageBitmap> {
  const world = await loadCloudWorldBitmap(tile.frameMs);
  const scratch = createScratchCanvas(CLOUD_TILE_PX, CLOUD_TILE_PX);
  if (!scratch) throw new Error("cloud tile: 2d canvas unavailable");
  const { sx, sy, sw, sh } = cloudTileSourceRect(tile, world.width);
  scratch.ctx.imageSmoothingEnabled = true;
  scratch.ctx.imageSmoothingQuality = "high";
  scratch.ctx.clearRect(0, 0, CLOUD_TILE_PX, CLOUD_TILE_PX);
  scratch.ctx.drawImage(world, sx, sy, sw, sh, 0, 0, CLOUD_TILE_PX, CLOUD_TILE_PX);
  const image = scratch.ctx.getImageData(0, 0, CLOUD_TILE_PX, CLOUD_TILE_PX);
  applyCloudAlpha(image.data, CLOUD_TILE_PX, CLOUD_TILE_PX, cloudPolarFade(tile.z, tile.y, CLOUD_TILE_PX));
  scratch.ctx.putImageData(image, 0, 0);
  return createImageBitmap(scratch.canvas);
}

/** MapLibre가 타일 한 장을 요청할 때 부르는 로더 */
export const loadCloudTile: CloudProtocolHandler = async (params, abortController) => {
  const tile = parseCloudTileUrl(params.url);
  if (!tile) throw new Error(`cloud tile: 잘못된 주소 ${params.url}`);
  abortController?.signal?.throwIfAborted?.();
  const data = await enqueueRecolor(() => buildCloudTile(tile));
  return { data };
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
