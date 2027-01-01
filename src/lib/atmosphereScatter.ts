/**
 * 지구본 테두리의 대기 산란. 지구본 윤곽(`globeDisc`)을 따라 얇은 띠를 그리고, 띠 위 각 방향의 색을 해와
 * 이루는 각으로 정한다. 해 쪽은 푸른 빛, 낮밤 경계는 옅은 앰버·피치, 밤 쪽은 거의 꺼진다.
 *
 * 2026-12-28부터 띠는 한 겹이 아니라 고도 층 넷이다. 대류권(0~12km)·성층권(12~50km)·중간권(50~85km)·
 * 열권(85~600km)을 층마다 따로 칠하고, 밤 쪽에는 고도 95km 부근의 대기광(airglow)을 얇게 얹는다.
 * 실제 두께 비율로는 아래층이 1~2px뿐이라 보이지 않아서, 고도를 제곱근으로 눌러 반지름 비율로 옮긴다
 * (`atmosphereAltitudeFraction`). 층 순서·상대 폭은 실제와 같고 아래층만 부풀린 것이다.
 *
 * MapLibre 지도 안에서 계산하지 않고 2D 캔버스 하나로 그린다. 값이 모두 카메라와 해 위치뿐이라 지도가 움직일 때만
 * 다시 그리면 된다. 색·두께·세기는 화면을 보고 잡은 값이 아니라 시작값이다.
 */
import { sunPoint } from "./celestial";
import { directionMatrix, globeDisc, worldVector, type GlobeCamera } from "./celestialView";

/**
 * 윤곽 바깥으로 번지는 두께(윤곽 반지름 대비).
 * 2026-12-31 ISS 톤 조정 — 0.1 → 0.055. 실제 ISS 사진의 대기 림은 지평선에 붙은 얇은 띠라,
 * 지구 반지름의 10%나 번지던 두꺼운 SF 할로를 줄여 “얇고 선명한 푸른 대기 띠”로 조정했다.
 * 고도층 비율(제곱근)은 그대로라 층 구조는 유지되고 바깥 번짐만 줄어든다.
 */
export const ATMOSPHERE_OUTER = 0.055;
/** 윤곽 안쪽으로 들어오는 두께(윤곽 반지름 대비) — 0.022 → 0.016, 지평선 안개를 얇게 */
export const ATMOSPHERE_INNER = 0.016;
/** 둘레를 나누는 색 정지점 수 */
const SAMPLES = 72;

type Rgb = readonly [number, number, number];

/** 한 겹의 색: 낮·노을·밤 색과 각 방향 세기 */
export type LimbPalette = {
  day: Rgb;
  twilight: Rgb;
  night: Rgb;
  dayWeight: number;
  twilightWeight: number;
  nightWeight: number;
};

const DAY_RGB: Rgb = [98, 168, 255];
/**
 * 낮밤 경계의 노을 — 선명한 주황(예전 255,146,72)은 구름과 겹쳐 screen으로 얹히면 불덩이·폭격 구름처럼 튀었다.
 * 채도와 밝기를 낮춘 소프트 앰버·피치 톤으로 은은하게 넘어가게 한다.
 */
const TWILIGHT_RGB: Rgb = [226, 172, 134];
const NIGHT_RGB: Rgb = [34, 70, 148];
/** 방향별 세기 — 낮 쪽이 가장 세고 경계 노을은 그보다 은은하다. 밤 쪽은 거의 꺼진다 */
const DAY_WEIGHT = 0.95;
const TWILIGHT_WEIGHT = 0.4;
const NIGHT_WEIGHT = 0.1;

/** 층을 나누기 전의 한 겹 팔레트. 층 정보가 없는 환경의 대체 경로와 기존 시험이 쓴다 */
export const LEGACY_LIMB_PALETTE: LimbPalette = {
  day: DAY_RGB,
  twilight: TWILIGHT_RGB,
  night: NIGHT_RGB,
  dayWeight: DAY_WEIGHT,
  twilightWeight: TWILIGHT_WEIGHT,
  nightWeight: NIGHT_WEIGHT,
};

export type LimbLight = {
  /** 해가 정면으로 비치는 쪽일수록 1 */
  day: number;
  /** 낮밤 경계 부근에서 1 */
  twilight: number;
  /** 해가 반대쪽일수록 1 */
  night: number;
};

/** 길이 1로 맞춘 벡터를 돌려준다 */
function unit(v: [number, number, number]): [number, number, number] {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
}

/** 지금 해 방향(카메라 좌표 단위 벡터, +z가 카메라 쪽) */
export function sunDirectionInCamera(cam: GlobeCamera, date: Date): [number, number, number] {
  const sun = sunPoint(date);
  const w = worldVector(sun.lat, sun.lng, 1);
  const m = directionMatrix(cam);
  return unit([
    m[0] * w[0] + m[1] * w[1] + m[2] * w[2],
    m[3] * w[0] + m[4] * w[1] + m[5] * w[2],
    m[6] * w[0] + m[7] * w[1] + m[8] * w[2],
  ]);
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** 해와 윤곽점 법선이 이루는 내적 d(−1~1)로 세 가지 빛의 비율을 정한다 */
export function limbLightFromDot(d: number): LimbLight {
  const day = smoothstep(-0.05, 0.55, d);
  const k = (d + 0.02) / 0.2;
  const twilight = Math.exp(-(k * k));
  const night = 1 - smoothstep(-0.35, 0.05, d);
  return { day, twilight, night };
}

/**
 * 화면 윤곽 위 방향 `phi`(캔버스 각도: +x에서 시계 방향, y는 아래)에 있는 윤곽점의 해 내적.
 * 윤곽점의 법선은 화면 평면 성분 √(1−(R/D)²)와 카메라 쪽 성분 R/D를 가진다(D는 카메라에서 지구 중심까지 거리).
 */
export function limbDot(phi: number, sun: [number, number, number], radiusPx: number, distPx: number): number {
  const nz = Math.min(1, radiusPx / Math.max(distPx, radiusPx));
  const nxy = Math.sqrt(Math.max(0, 1 - nz * nz));
  return nxy * (Math.cos(phi) * sun[0] - Math.sin(phi) * sun[1]) + nz * sun[2];
}

export type LimbStop = { offset: number; rgba: string };

/** 윤곽 둘레 색 정지점 `SAMPLES + 1`개. 앞뒤 정지점이 같아 이음새가 보이지 않는다 */
export function limbColorStops(
  cam: GlobeCamera,
  date: Date,
  palette: LimbPalette = LEGACY_LIMB_PALETTE,
): LimbStop[] {
  const disc = globeDisc(cam);
  const sun = sunDirectionInCamera(cam, date);
  const stops: LimbStop[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const phi = (i / SAMPLES) * Math.PI * 2;
    const light = limbLightFromDot(limbDot(phi, sun, cam.radiusPx, disc.dist));
    const wDay = light.day * palette.dayWeight;
    const wTw = light.twilight * palette.twilightWeight;
    const wNight = light.night * palette.nightWeight;
    const total = wDay + wTw + wNight;
    const mix = (k: 0 | 1 | 2) =>
      (palette.day[k] * wDay + palette.twilight[k] * wTw + palette.night[k] * wNight) / (total || 1);
    const alpha = Math.min(1, total);
    stops.push({
      offset: i / SAMPLES,
      rgba: `rgba(${Math.round(mix(0))},${Math.round(mix(1))},${Math.round(mix(2))},${alpha.toFixed(3)})`,
    });
  }
  return stops;
}

/** 윤곽 안팎으로 퍼지는 세기 곡선. 윤곽 바로 바깥이 가장 밝고 바깥으로 갈수록 빠르게 옅어진다 */
export function radialProfile(): Array<{ offset: number; alpha: number }> {
  const span = ATMOSPHERE_INNER + ATMOSPHERE_OUTER;
  const limb = ATMOSPHERE_INNER / span;
  const out = (k: number) => limb + (1 - limb) * k;
  return [
    { offset: 0, alpha: 0 },
    { offset: limb * 0.55, alpha: 0.14 },
    { offset: limb, alpha: 0.82 },
    { offset: out(0.14), alpha: 0.6 },
    { offset: out(0.38), alpha: 0.3 },
    { offset: out(0.68), alpha: 0.09 },
    { offset: 1, alpha: 0 },
  ];
}

/** 고도 층 하나. 고도는 km이고 색·세기는 `LimbPalette`와 같은 뜻이다(시작값, 화면으로 못 본 값) */
export type AtmosphereLayer = {
  id: "troposphere" | "stratosphere" | "mesosphere" | "thermosphere";
  nameKo: string;
  /** 층의 아래·위 경계 고도(km) */
  altKm: readonly [number, number];
  palette: LimbPalette;
  /** 층 안 가장 짙은 곳의 알파 */
  peakAlpha: number;
};

/** 열권 위 끝. 이 고도가 윤곽 바깥 `ATMOSPHERE_OUTER`에 닿는다 */
export const ATMOSPHERE_TOP_KM = 600;

/**
 * 노을 쪽 색은 우주정거장에서 찍은 사진의 순서를 따른다: 아래부터 주황(대류권), 흰 크림(성층권),
 * 파랑(중간권). 낮 쪽은 아래가 옅은 하늘색이고 위로 갈수록 짙은 파랑에서 남보라로 식는다.
 */
export const ATMOSPHERE_LAYERS: readonly AtmosphereLayer[] = [
  {
    // 대류권 — 지평선에 붙는 가장 밝고 얇은 선. ISS 사진의 하늘색 띠의 바탕이다
    id: "troposphere",
    nameKo: "대류권",
    altKm: [0, 12],
    peakAlpha: 0.92,
    palette: {
      day: [150, 202, 255],
      twilight: [236, 138, 78],
      night: [66, 92, 140],
      dayWeight: 0.85,
      twilightWeight: 0.75,
      nightWeight: 0.14,
    },
  },
  {
    // 성층권 — 일렉트릭 블루. 예전보다 진하고 얇게
    id: "stratosphere",
    nameKo: "성층권",
    altKm: [12, 50],
    peakAlpha: 0.62,
    palette: {
      day: [64, 138, 255],
      twilight: [236, 226, 208],
      night: [30, 54, 122],
      dayWeight: 0.8,
      twilightWeight: 0.5,
      nightWeight: 0.12,
    },
  },
  {
    // 중간권 — 보라 기운을 덜어낸 푸른 번짐, 세기를 낮춰 할로를 지운다
    id: "mesosphere",
    nameKo: "중간권",
    altKm: [50, 85],
    peakAlpha: 0.26,
    palette: {
      day: [70, 122, 236],
      twilight: [120, 138, 238],
      night: [40, 52, 120],
      dayWeight: 0.4,
      twilightWeight: 0.5,
      nightWeight: 0.08,
    },
  },
  {
    // 열권 — 가장 바깥의 옅은 푸른 실. 예전 남보라 빛을 덜어 실용적 청색만 남기고 세기를 0.4 → 0.15로 낮췄다
    id: "thermosphere",
    nameKo: "열권",
    altKm: [85, ATMOSPHERE_TOP_KM],
    peakAlpha: 0.15,
    palette: {
      day: [56, 92, 196],
      twilight: [104, 92, 176],
      night: [62, 44, 104],
      dayWeight: 0.28,
      twilightWeight: 0.26,
      nightWeight: 0.12,
    },
  },
];

/** 약한 기기에서 그리는 층. 가장 눈에 띄는 성층권과 가장 바깥인 열권만 남긴다 */
export const ATMOSPHERE_LITE_LAYER_IDS: ReadonlySet<AtmosphereLayer["id"]> = new Set(["stratosphere", "thermosphere"]);

/** 밤 쪽 대기광이 걸리는 고도(km)와 색. 실제로는 중간권 꼭대기의 초록빛 띠다 */
export const AIRGLOW_ALTITUDE_KM = 95;
export const AIRGLOW_RGB: Rgb = [118, 222, 150];

/**
 * 고도(km)를 윤곽 반지름 대비 바깥 거리로 옮긴다. 제곱근으로 눌러 아래층이 보일 만큼 부풀리고
 * 열권 위 끝(600km)이 `ATMOSPHERE_OUTER`에 오게 맞춘다.
 */
export function atmosphereAltitudeFraction(altKm: number): number {
  return ATMOSPHERE_OUTER * Math.sqrt(Math.max(0, altKm) / ATMOSPHERE_TOP_KM);
}

/** 비스듬히 볼수록 지평선 안쪽 안개가 두꺼워 보인다. 피치 60도에서 안쪽 두께가 2.6배 */
export function atmosphereInnerThickness(pitchDeg: number): number {
  const k = Math.min(1, Math.max(0, pitchDeg / 60));
  return ATMOSPHERE_INNER * (1 + 1.6 * k);
}

export type LayerStop = { offset: number; alpha: number };

/**
 * 한 층의 세기 곡선. 위치는 윤곽에서 반지름 방향으로 잰 비율(안쪽은 음수)이고, 그라데이션이 안쪽
 * `inner`부터 바깥 `ATMOSPHERE_OUTER`까지라서 `offset = (f + inner) / (inner + outer)`로 옮긴다.
 * 대류권은 윤곽 안쪽으로도 번져 지평선 안개(대기 원근)가 되고, 열권은 위로 갈수록 길게 옅어진다.
 */
export function layerRadialStops(layer: AtmosphereLayer, inner: number): LayerStop[] {
  const span = inner + ATMOSPHERE_OUTER;
  const toOffset = (f: number) => Math.min(1, Math.max(0, (f + inner) / span));
  const f0 = atmosphereAltitudeFraction(layer.altKm[0]);
  const f1 = atmosphereAltitudeFraction(layer.altKm[1]);
  const peak = layer.peakAlpha;
  const feather = 0.004;
  const raw: Array<[number, number]> = [];
  if (layer.id === "troposphere") {
    raw.push([-inner, 0], [-inner * 0.45, peak * 0.12], [-inner * 0.1, peak * 0.5], [0, peak]);
    raw.push([f1 * 0.5, peak * 0.75], [f1, peak * 0.4], [f1 + feather, 0]);
  } else if (layer.id === "thermosphere") {
    const w = f1 - f0;
    raw.push([f0 - feather, 0], [f0 + w * 0.06, peak], [f0 + w * 0.25, peak * 0.5]);
    raw.push([f0 + w * 0.5, peak * 0.2], [f0 + w * 0.75, peak * 0.06], [f1, 0]);
  } else {
    const w = f1 - f0;
    raw.push([f0 - feather, 0], [f0 + w * 0.15, peak], [f0 + w * 0.55, peak * 0.8]);
    raw.push([f1, peak * 0.3], [f1 + feather, 0]);
  }
  const out: LayerStop[] = [];
  for (const [f, alpha] of raw) {
    const offset = toOffset(f);
    const prev = out[out.length - 1];
    // 가장자리에서 잘려 같은 자리에 겹친 정지점은 뒤쪽 값으로 합친다
    if (prev && offset <= prev.offset) {
      out[out.length - 1] = { offset: prev.offset, alpha };
      continue;
    }
    out.push({ offset, alpha });
  }
  return out;
}

type Ctx = Pick<
  CanvasRenderingContext2D,
  "clearRect" | "fillRect" | "createRadialGradient" | "globalCompositeOperation" | "fillStyle" | "save" | "restore"
> & {
  createConicGradient?: CanvasRenderingContext2D["createConicGradient"];
  drawImage?: CanvasRenderingContext2D["drawImage"];
  beginPath?: CanvasRenderingContext2D["beginPath"];
  arc?: CanvasRenderingContext2D["arc"];
  stroke?: CanvasRenderingContext2D["stroke"];
  strokeStyle?: CanvasRenderingContext2D["strokeStyle"];
  lineWidth?: CanvasRenderingContext2D["lineWidth"];
  globalAlpha?: CanvasRenderingContext2D["globalAlpha"];
};

/** 층을 한 장씩 그릴 때 쓰는 보조 캔버스. 크기와 변환은 본 캔버스와 같아야 한다 */
export type AtmosphereScratch = { canvas: CanvasImageSource; ctx: Ctx };

export type DrawAtmosphereOptions = {
  /** 주면 고도 층별로 그린다. 없으면 층을 나누지 않은 한 겹으로 그린다 */
  scratch?: AtmosphereScratch;
  /** 약한 기기: 성층권과 열권 두 겹만, 대기광은 뺀다 */
  lite?: boolean;
};

/** 밤 쪽에 걸치는 대기광 고리. 밤 방향만 알파를 갖는 콘 그라데이션을 선으로 긋는다 */
function drawAirglow(ctx: Ctx, cam: GlobeCamera, date: Date, disc: ReturnType<typeof globeDisc>): void {
  if (!ctx.beginPath || !ctx.arc || !ctx.stroke || typeof ctx.createConicGradient !== "function") return;
  const sun = sunDirectionInCamera(cam, date);
  const conic = ctx.createConicGradient(0, disc.x, disc.y);
  for (let i = 0; i <= SAMPLES; i++) {
    const phi = (i / SAMPLES) * Math.PI * 2;
    const night = limbLightFromDot(limbDot(phi, sun, cam.radiusPx, disc.dist)).night;
    conic.addColorStop(i / SAMPLES, `rgba(${AIRGLOW_RGB[0]},${AIRGLOW_RGB[1]},${AIRGLOW_RGB[2]},${night.toFixed(3)})`);
  }
  const radius = disc.radius * (1 + atmosphereAltitudeFraction(AIRGLOW_ALTITUDE_KM));
  const unitPx = Math.max(1, disc.radius / 400);
  ctx.strokeStyle = conic;
  const rings: Array<[number, number]> = [
    [7 * unitPx, 0.05],
    [3.5 * unitPx, 0.09],
    [1.4 * unitPx, 0.16],
  ];
  for (const [width, alpha] of rings) {
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(disc.x, disc.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/**
 * 대기 띠를 그린다. 지구본이 화면에 없거나(카메라가 안쪽) 콘 그라데이션을 못 쓰는 브라우저면 비우고 false를 돌려준다.
 * 보조 캔버스가 있으면 층마다 `둘레 색 → destination-in 세기 곡선`을 따로 만들어 본 캔버스에 쌓는다.
 * 없으면 예전처럼 한 겹으로 둘레 색을 깔고 `destination-in`으로 반지름 방향 세기 곡선을 곱한다.
 */
export function drawAtmosphere(
  ctx: Ctx,
  cam: GlobeCamera,
  date: Date,
  options: DrawAtmosphereOptions = {},
): boolean {
  ctx.clearRect(0, 0, cam.width, cam.height);
  const disc = globeDisc(cam);
  if (!(disc.radius > 4) || typeof ctx.createConicGradient !== "function") return false;
  const layered = Boolean(options.scratch && ctx.drawImage);
  const inner = layered ? atmosphereInnerThickness(cam.pitch) : ATMOSPHERE_INNER;
  const r0 = disc.radius * (1 - inner);
  const r1 = disc.radius * (1 + ATMOSPHERE_OUTER);

  // 화면 네 모서리가 모두 띠 안쪽 반지름(r0) 안쪽이면 띠는 화면 밖이다 — 채우지 않고 끝낸다.
  const farX = Math.max(disc.x, cam.width - disc.x);
  const farY = Math.max(disc.y, cam.height - disc.y);
  if (Math.hypot(farX, farY) < r0) return false;

  // 띠가 닿는 사각형만 채운다. 지구본이 작을 때 캔버스 전체를 두 번 채우지 않으려는 것이다.
  const bx = Math.max(0, Math.floor(disc.x - r1));
  const by = Math.max(0, Math.floor(disc.y - r1));
  const bw = Math.min(cam.width, Math.ceil(disc.x + r1)) - bx;
  const bh = Math.min(cam.height, Math.ceil(disc.y + r1)) - by;
  if (!(bw > 0 && bh > 0)) return false;

  ctx.save();
  if (layered && options.scratch) {
    const { scratch } = options;
    const layers = options.lite
      ? ATMOSPHERE_LAYERS.filter((l) => ATMOSPHERE_LITE_LAYER_IDS.has(l.id))
      : ATMOSPHERE_LAYERS;
    // 보조 캔버스는 화면 픽셀 비율(dpr)로 만들어져 있어 원본 사각형을 그 비율로 옮겨 읽는다
    const cw = (scratch.canvas as { width?: number }).width;
    const chh = (scratch.canvas as { height?: number }).height;
    const px = cw && cam.width ? cw / cam.width : 1;
    const py = chh && cam.height ? chh / cam.height : 1;
    for (const layer of layers) {
      const sc = scratch.ctx;
      sc.clearRect(bx, by, bw, bh);
      sc.globalCompositeOperation = "source-over";
      const conic = sc.createConicGradient!(0, disc.x, disc.y);
      for (const stop of limbColorStops(cam, date, layer.palette)) conic.addColorStop(stop.offset, stop.rgba);
      sc.fillStyle = conic;
      sc.fillRect(bx, by, bw, bh);
      const radial = sc.createRadialGradient(disc.x, disc.y, r0, disc.x, disc.y, r1);
      for (const stop of layerRadialStops(layer, inner)) radial.addColorStop(stop.offset, `rgba(0,0,0,${stop.alpha.toFixed(3)})`);
      sc.globalCompositeOperation = "destination-in";
      sc.fillStyle = radial;
      sc.fillRect(bx, by, bw, bh);
      sc.globalCompositeOperation = "source-over";
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage!(scratch.canvas, bx * px, by * py, bw * px, bh * py, bx, by, bw, bh);
    }
    if (!options.lite) drawAirglow(ctx, cam, date, disc);
    ctx.restore();
    return true;
  }

  const conic = ctx.createConicGradient(0, disc.x, disc.y);
  for (const stop of limbColorStops(cam, date)) conic.addColorStop(stop.offset, stop.rgba);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = conic;
  ctx.fillRect(bx, by, bw, bh);

  const radial = ctx.createRadialGradient(disc.x, disc.y, r0, disc.x, disc.y, r1);
  for (const stop of radialProfile()) radial.addColorStop(stop.offset, `rgba(0,0,0,${stop.alpha})`);
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = radial;
  ctx.fillRect(bx, by, bw, bh);
  ctx.restore();
  return true;
}

/** 같은 키면 다시 그리지 않는다. 해는 1분에 0.25도라 분 단위로 충분하다 */
export function atmosphereFrameKey(cam: GlobeCamera, nowMs: number): string {
  const disc = globeDisc(cam);
  return [
    Math.round(disc.x),
    Math.round(disc.y),
    Math.round(disc.radius),
    Math.round(cam.bearing),
    Math.round(cam.pitch),
    Math.round(cam.centerLat * 4),
    Math.round(cam.centerLng * 4),
    Math.floor(nowMs / 60_000),
  ].join("|");
}
