/**
 * 지구본 뒤 우주에 그리는 실제 하늘: Hipparcos 별(6등성까지), 은하수, 수성~토성.
 * 별 위치는 J2000 적도 좌표를 그 시각으로 세차시키고 그리니치 항성시만큼 돌려서
 * 지구 위 위도·경도 틀에 맞춘 뒤, 지구본 카메라(`GlobeCamera`)로 옮긴다.
 * 별은 무한히 먼 방향이라 카메라가 지구에 가까워지든 멀어지든 하늘 위치는 변하지 않는다.
 */
import { greenwichSiderealDeg, planetPoints, daysSinceJ2000, type PlanetName } from "./celestial";
import { directionMatrix, directionToScreen, type GlobeCamera } from "./celestialView";

const RAD = Math.PI / 180;

export type StarCatalog = {
  /** J2000 적도 직교 단위벡터. 밝은 별부터 */
  xyz: Float32Array;
  mag: Float32Array;
  /** 색 구간 번호(`STAR_COLORS` 인덱스) */
  tint: Uint8Array;
  /** 등급에서 미리 계산한 점 반지름(CSS px) — 매 프레임 다시 계산하지 않는다 */
  radius: Float32Array;
  /** 밝기 알파 단계(0..STAR_ALPHA_STEPS-1) — 색·알파 버킷으로 묶어 한 번에 그린다 */
  alphaStep: Uint8Array;
};

export type MilkyWayCells = {
  xyz: Float32Array;
  level: Uint8Array;
  /** 칸 간격(도) */
  step: number;
};

export type SkyData = { stars: StarCatalog; milkyWay: MilkyWayCells };

type RawStars = { ra: number[]; dec: number[]; mag: number[]; bv: number[] };
type RawMilkyWay = { step: number; cells: number[][] };

/** B−V 색지수를 흑체 색으로 바꾼 32단계 */
export const STAR_COLORS: string[] = buildStarColors();
const BV_MIN = -0.4;
const BV_MAX = 2.0;

function buildStarColors(): string[] {
  const out: string[] = [];
  for (let i = 0; i < 32; i++) {
    const bv = -0.4 + (2.4 * i) / 31;
    out.push(bvToRgb(bv));
  }
  return out;
}

/** Ballesteros(2012)로 온도를 구하고, 흑체 색 근사식으로 RGB를 만든다 */
export function bvToRgb(bv: number): string {
  const t = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  const k = t / 100;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = k <= 66 ? 255 : 329.698727446 * Math.pow(k - 60, -0.1332047592);
  const g = k <= 66 ? 99.4708025861 * Math.log(k) - 161.1195681661 : 288.1221695283 * Math.pow(k - 60, -0.0755148492);
  const b = k >= 66 ? 255 : k <= 19 ? 0 : 138.5177312231 * Math.log(k - 10) - 305.0447927307;
  return `${clamp(r)}, ${clamp(g)}, ${clamp(b)}`;
}

function eqToVec(raDeg: number, decDeg: number): [number, number, number] {
  const a = raDeg * RAD;
  const d = decDeg * RAD;
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}

export function parseSkyData(rawStars: RawStars, rawMilkyWay: RawMilkyWay): SkyData {
  const n = rawStars.ra.length;
  const xyz = new Float32Array(n * 3);
  const mag = new Float32Array(n);
  const tint = new Uint8Array(n);
  const radius = new Float32Array(n);
  const alphaStep = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = eqToVec(rawStars.ra[i], rawStars.dec[i]);
    xyz[i * 3] = x;
    xyz[i * 3 + 1] = y;
    xyz[i * 3 + 2] = z;
    mag[i] = rawStars.mag[i];
    const bv = Number.isFinite(rawStars.bv[i]) ? rawStars.bv[i] : 0.6;
    tint[i] = Math.max(0, Math.min(31, Math.round(((bv - BV_MIN) / (BV_MAX - BV_MIN)) * 31)));
    radius[i] = starRadius(rawStars.mag[i]);
    alphaStep[i] = starAlphaStep(rawStars.mag[i]);
  }
  const m = rawMilkyWay.cells.length;
  const mxyz = new Float32Array(m * 3);
  const level = new Uint8Array(m);
  for (let i = 0; i < m; i++) {
    const [ra, dec, lv] = rawMilkyWay.cells[i];
    const [x, y, z] = eqToVec(ra, dec);
    mxyz[i * 3] = x;
    mxyz[i * 3 + 1] = y;
    mxyz[i * 3 + 2] = z;
    level[i] = lv;
  }
  return { stars: { xyz, mag, tint, radius, alphaStep }, milkyWay: { xyz: mxyz, level, step: rawMilkyWay.step } };
}

/**
 * J2000 → 그 시각 평균 분점의 세차 행렬(IAU 1976, 행 우선).
 * `n`은 J2000부터 지난 날수.
 */
export function precessionMatrix(n: number): number[] {
  const t = n / 36525;
  const arc = RAD / 3600;
  const zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t ** 3) * arc;
  const z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t ** 3) * arc;
  const theta = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t ** 3) * arc;
  const cz = Math.cos(zeta);
  const sz = Math.sin(zeta);
  const cZ = Math.cos(z);
  const sZ = Math.sin(z);
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  return [
    cz * ct * cZ - sz * sZ, -sz * ct * cZ - cz * sZ, -st * cZ,
    cz * ct * sZ + sz * cZ, -sz * ct * sZ + cz * cZ, -st * sZ,
    cz * st, -sz * st, ct,
  ];
}

function mul3(a: number[], b: number[]): number[] {
  const o = new Array<number>(9).fill(0);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
  return o;
}

/**
 * 적도 좌표 직교벡터 → 지구 중심 좌표(x 동쪽, y 북쪽, z 경도 0)로 가는 행렬.
 * 그 시각의 평균 분점 기준 벡터에 쓴다(별은 먼저 세차 행렬을 곱한다).
 */
export function equatorialToGlobe(gmstDeg: number): number[] {
  const g = gmstDeg * RAD;
  const c = Math.cos(g);
  const s = Math.sin(g);
  // ECEF X = x·c + y·s, Y = −x·s + y·c, Z = z → (동쪽, 북쪽, 경도 0) = (Y, Z, X)
  return [
    -s, c, 0,
    0, 0, 1,
    c, s, 0,
  ];
}

export type PlanetStyle = { color: string; label: string };
export const PLANET_STYLE: Record<PlanetName, PlanetStyle> = {
  mercury: { color: "205, 196, 184", label: "수성" },
  venus: { color: "255, 247, 224", label: "금성" },
  mars: { color: "255, 150, 110", label: "화성" },
  jupiter: { color: "255, 238, 205", label: "목성" },
  saturn: { color: "240, 220, 170", label: "토성" },
};

const MW_GRID = 6;
let mwCanvas: HTMLCanvasElement | null = null;
let mwImage: ImageData | null = null;
type MilkyWayScratch = { gw: number; gh: number; density: Float32Array };
let mwScratch: MilkyWayScratch | null = null;

/**
 * 은하수 밀도 버퍼를 재사용한다 — 매 move 프레임 새 Float32Array를 만들면 GC가 계속 돈다.
 * 크기가 바뀔 때만 새로 잡고, 같은 크기면 0으로 비워 돌려준다.
 */
export function acquireMilkyWayDensity(gw: number, gh: number): Float32Array {
  if (!mwScratch || mwScratch.gw !== gw || mwScratch.gh !== gh) {
    mwScratch = { gw, gh, density: new Float32Array(gw * gh) };
  } else {
    mwScratch.density.fill(0);
  }
  return mwScratch.density;
}

/**
 * 은하수는 작은 격자(6px)에 실수로 더해서 그린 뒤 늘려 붙인다. 겹치는 번짐을 8비트 캔버스에
 * 하나씩 얹으면 값이 반올림되어 칸 무늬가 비친다.
 */
function drawMilkyWay(
  ctx: CanvasRenderingContext2D,
  cam: GlobeCamera,
  cells: MilkyWayCells,
  project: (x: number, y: number, z: number) => { x: number; y: number; depth: number } | null,
): void {
  const gw = Math.max(2, Math.ceil(cam.width / MW_GRID));
  const gh = Math.max(2, Math.ceil(cam.height / MW_GRID));
  const density = acquireMilkyWayDensity(gw, gh);
  const cellRad = cells.step * RAD;
  const f = cam.cameraToCenterPx;
  for (let i = 0; i < cells.level.length; i++) {
    const p = project(cells.xyz[i * 3], cells.xyz[i * 3 + 1], cells.xyz[i * 3 + 2]);
    if (!p) continue;
    const radius = (1.8 * cellRad * f) / p.depth / MW_GRID;
    const cx = p.x / MW_GRID;
    const cy = p.y / MW_GRID;
    if (cx < -radius || cx > gw + radius || cy < -radius || cy > gh + radius) continue;
    const peak = 0.011 * Math.pow(cells.level[i], 1.6);
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(gw - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(gh - 1, Math.ceil(cy + radius));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / radius;
        const dy = (y + 0.5 - cy) / radius;
        const q = dx * dx + dy * dy;
        if (q < 1) density[y * gw + x] += peak * Math.exp(-3.97 * q);
      }
    }
  }
  if (!mwCanvas) mwCanvas = document.createElement("canvas");
  if (mwCanvas.width !== gw || mwCanvas.height !== gh) {
    mwCanvas.width = gw;
    mwCanvas.height = gh;
  }
  const mctx = mwCanvas.getContext("2d");
  if (!mctx) return;
  if (!mwImage || mwImage.width !== gw || mwImage.height !== gh) {
    mwImage = mctx.createImageData(gw, gh);
  }
  const img = mwImage;
  for (let i = 0; i < density.length; i++) {
    const a = 1 - Math.exp(-density[i]);
    img.data[i * 4] = 206;
    img.data[i * 4 + 1] = 214;
    img.data[i * 4 + 2] = 240;
    img.data[i * 4 + 3] = Math.round(a * 255);
  }
  mctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(mwCanvas, 0, 0, gw * MW_GRID, gh * MW_GRID);
}

/** 등급 → 점 반지름(CSS px). 6등성은 점 하나, 시리우스는 2px 남짓 */
export function starRadius(mag: number): number {
  return Math.max(0.4, Math.min(2.4, 0.55 + 0.3 * (6 - mag)));
}

export function starAlpha(mag: number): number {
  return Math.max(0.28, Math.min(1, 0.32 + 0.1 * (6 - mag)));
}

/**
 * 별 밝기 알파를 32단계로 접는다. 별 5,044개를 하나씩 beginPath/arc/fill하면
 * 프레임마다 5천 번의 캔버스 호출이 나므로, 같은 색·알파 버킷끼리 한 경로로 모아
 * 버킷당 fill 한 번만 부른다. 알파 오차는 최대 0.012라 눈에 띄지 않는다.
 */
export const STAR_ALPHA_STEPS = 32;
export const STAR_ALPHA_MIN = 0.28;
export const STAR_ALPHA_MAX = 1;
const STAR_ALPHA_SPAN = STAR_ALPHA_MAX - STAR_ALPHA_MIN;

export function starAlphaStep(mag: number): number {
  const t = (starAlpha(mag) - STAR_ALPHA_MIN) / STAR_ALPHA_SPAN;
  return Math.max(0, Math.min(STAR_ALPHA_STEPS - 1, Math.round(t * (STAR_ALPHA_STEPS - 1))));
}

/** (색 구간 × 알파 단계)마다 미리 만들어 둔 fillStyle 문자열 — 매 별 문자열을 새로 만들지 않는다 */
const STAR_FILL_STYLES: string[] = (() => {
  const out: string[] = [];
  for (let tint = 0; tint < STAR_COLORS.length; tint++) {
    for (let step = 0; step < STAR_ALPHA_STEPS; step++) {
      const alpha = STAR_ALPHA_MIN + (step / (STAR_ALPHA_STEPS - 1)) * STAR_ALPHA_SPAN;
      out.push(`rgba(${STAR_COLORS[tint]}, ${alpha.toFixed(3)})`);
    }
  }
  return out;
})();

const STAR_DRAW_BUCKETS = STAR_COLORS.length * STAR_ALPHA_STEPS;
type StarDrawScratch = {
  capacity: number;
  xs: Float32Array;
  ys: Float32Array;
  rs: Float32Array;
  /** 버킷마다 화면에 걸린 별의 인덱스 — 매 프레임 비우고 다시 채운다 */
  buckets: number[][];
};
let starScratch: StarDrawScratch | null = null;

function acquireStarDrawScratch(capacity: number): StarDrawScratch {
  if (!starScratch || starScratch.capacity < capacity) {
    starScratch = {
      capacity,
      xs: new Float32Array(capacity),
      ys: new Float32Array(capacity),
      rs: new Float32Array(capacity),
      buckets: Array.from({ length: STAR_DRAW_BUCKETS }, () => []),
    };
    return starScratch;
  }
  for (const bucket of starScratch.buckets) bucket.length = 0;
  return starScratch;
}

/**
 * 같은 카메라·같은 시간 구간이면 하늘을 다시 그리지 않아도 된다는 판정 키.
 * 별은 30초에 몇 px 움직이므로 시간 구간(bucket)을 넣어 주기 보정을 살린다.
 */
export function skyFrameKey(cam: GlobeCamera, nowMs: number, bucketMs = 30_000): string {
  const bucket = Math.floor(nowMs / bucketMs);
  return `${bucket}|${cam.width}|${cam.height}|${cam.centerLat}|${cam.centerLng}|${cam.bearing}|${cam.pitch}|${cam.radiusPx}|${cam.cameraToCenterPx}`;
}

export type DrawSkyOptions = {
  /** 은하수를 그릴지 */
  milkyWay?: boolean;
};

/**
 * 하늘 한 장을 그린다. `ctx`는 CSS px 좌표계(`setTransform(dpr…)` 적용 뒤)여야 한다.
 */
export function drawSky(
  ctx: CanvasRenderingContext2D,
  cam: GlobeCamera,
  date: Date,
  data: SkyData,
  options: DrawSkyOptions = {},
): void {
  const { width, height } = cam;
  ctx.clearRect(0, 0, width, height);
  const n = daysSinceJ2000(date);
  const gmst = greenwichSiderealDeg(date);
  const toGlobe = equatorialToGlobe(gmst);
  // 별: J2000 → 세차 → 지구 → 카메라
  const starToCam = mul3(directionMatrix(cam), mul3(toGlobe, precessionMatrix(n)));
  // 행성: 이미 그 시각 분점 기준
  const ofDateToCam = mul3(directionMatrix(cam), toGlobe);

  const project = (m: number[], x: number, y: number, z: number) => {
    const cx = m[0] * x + m[1] * y + m[2] * z;
    const cy = m[3] * x + m[4] * y + m[5] * z;
    const cz = m[6] * x + m[7] * y + m[8] * z;
    return directionToScreen(cx, cy, cz, cam);
  };
  const margin = 12;

  if (options.milkyWay !== false) {
    drawMilkyWay(ctx, cam, data.milkyWay, (x, y, z) => project(starToCam, x, y, z));
  }

  const { xyz, mag, tint, radius, alphaStep } = data.stars;
  const starCount = mag.length;
  if (starCount > 0) {
    const scratch = acquireStarDrawScratch(starCount);
    const buckets = scratch.buckets;
    let visible = 0;
    for (let i = 0; i < starCount; i++) {
      const p = project(starToCam, xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]);
      if (!p || p.x < -margin || p.x > width + margin || p.y < -margin || p.y > height + margin) continue;
      const bucket = tint[i] * STAR_ALPHA_STEPS + alphaStep[i];
      buckets[bucket].push(visible);
      scratch.xs[visible] = p.x;
      scratch.ys[visible] = p.y;
      scratch.rs[visible] = radius[i];
      visible++;
    }
    const TWO_PI = Math.PI * 2;
    for (let b = 0; b < buckets.length; b++) {
      const list = buckets[b];
      if (list.length === 0) continue;
      ctx.fillStyle = STAR_FILL_STYLES[b];
      ctx.beginPath();
      for (let k = 0; k < list.length; k++) {
        const idx = list[k];
        const x = scratch.xs[idx];
        const y = scratch.ys[idx];
        const r = scratch.rs[idx];
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, TWO_PI);
      }
      ctx.fill();
    }
  }

  for (const planet of planetPoints(date)) {
    const [x, y, z] = eqToVec(planet.ra, planet.dec);
    const p = project(ofDateToCam, x, y, z);
    if (!p || p.x < -margin || p.x > width + margin || p.y < -margin || p.y > height + margin) continue;
    const style = PLANET_STYLE[planet.name];
    const r = Math.max(1.1, Math.min(3.4, 1.4 + 0.45 * (1.5 - planet.mag)));
    ctx.fillStyle = `rgba(${style.color}, 1)`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}
