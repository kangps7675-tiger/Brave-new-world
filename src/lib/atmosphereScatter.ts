/**
 * 지구본 테두리의 대기 산란. 지구본 윤곽(`globeDisc`)을 따라 얇은 띠를 그리고, 띠 위 각 방향의 색을 해와
 * 이루는 각으로 정한다. 해 쪽은 푸른 빛, 낮밤 경계는 옅은 앰버·피치, 밤 쪽은 거의 꺼진다.
 *
 * MapLibre 지도 안에서 계산하지 않고 2D 캔버스 하나로 그린다. 값이 모두 카메라와 해 위치뿐이라 지도가 움직일 때만
 * 다시 그리면 된다. 색·두께·세기는 화면을 보고 잡은 값이 아니라 시작값이다.
 */
import { sunPoint } from "./celestial";
import { directionMatrix, globeDisc, worldVector, type GlobeCamera } from "./celestialView";

/** 윤곽 바깥으로 번지는 두께(윤곽 반지름 대비) */
export const ATMOSPHERE_OUTER = 0.1;
/** 윤곽 안쪽으로 들어오는 두께(윤곽 반지름 대비) */
export const ATMOSPHERE_INNER = 0.022;
/** 둘레를 나누는 색 정지점 수 */
const SAMPLES = 72;

type Rgb = readonly [number, number, number];
const DAY_RGB: Rgb = [112, 172, 255];
/**
 * 낮밤 경계의 노을 — 선명한 주황(예전 255,146,72)은 구름과 겹쳐 screen으로 얹히면 불덩이·폭격 구름처럼 튀었다.
 * 채도와 밝기를 낮춘 소프트 앰버·피치 톤으로 은은하게 넘어가게 한다.
 */
const TWILIGHT_RGB: Rgb = [226, 172, 134];
const NIGHT_RGB: Rgb = [40, 78, 150];
/** 방향별 세기 — 낮 쪽이 가장 세고 경계 노을은 그보다 은은하다. 밤 쪽은 거의 꺼진다 */
const DAY_WEIGHT = 0.95;
const TWILIGHT_WEIGHT = 0.4;
const NIGHT_WEIGHT = 0.1;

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
export function limbColorStops(cam: GlobeCamera, date: Date): LimbStop[] {
  const disc = globeDisc(cam);
  const sun = sunDirectionInCamera(cam, date);
  const stops: LimbStop[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const phi = (i / SAMPLES) * Math.PI * 2;
    const light = limbLightFromDot(limbDot(phi, sun, cam.radiusPx, disc.dist));
    const wDay = light.day * DAY_WEIGHT;
    const wTw = light.twilight * TWILIGHT_WEIGHT;
    const wNight = light.night * NIGHT_WEIGHT;
    const total = wDay + wTw + wNight;
    const mix = (k: 0 | 1 | 2) => (DAY_RGB[k] * wDay + TWILIGHT_RGB[k] * wTw + NIGHT_RGB[k] * wNight) / (total || 1);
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

type Ctx = Pick<
  CanvasRenderingContext2D,
  "clearRect" | "fillRect" | "createRadialGradient" | "globalCompositeOperation" | "fillStyle" | "save" | "restore"
> & { createConicGradient?: CanvasRenderingContext2D["createConicGradient"] };

/**
 * 대기 띠를 그린다. 지구본이 화면에 없거나(카메라가 안쪽) 콘 그라데이션을 못 쓰는 브라우저면 비우고 false를 돌려준다.
 * 둘레 색을 콘 그라데이션으로 먼저 깔고 `destination-in`으로 반지름 방향 세기 곡선을 곱한다.
 */
export function drawAtmosphere(ctx: Ctx, cam: GlobeCamera, date: Date): boolean {
  ctx.clearRect(0, 0, cam.width, cam.height);
  const disc = globeDisc(cam);
  if (!(disc.radius > 4) || typeof ctx.createConicGradient !== "function") return false;
  const r0 = disc.radius * (1 - ATMOSPHERE_INNER);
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
