/**
 * 바다 반사광(해가 비치는 자리의 번쩍임).
 *
 * 실제 바다는 해와 보는 사람 사이의 반사 각도가 맞는 자리만 밝다. 그 자리는 해의 방향 S와
 * 카메라 방향 V의 이등분 벡터 H = normalize(V + S)가 가리키는 점이고, 표면 법선 n(지구 반지름 방향)이
 * H에 가까울수록 센 (n·H)^k 로 번쩍인다. 해가 지평선 아래거나 카메라 반대편이면 없다.
 *
 * MapLibre에는 픽셀별 반사광이 없어서 밤 음영과 같은 방식으로 타일을 직접 굽는다
 * (`nightSideLayer.ts`의 프로토콜). 타일 주소에 해 위치(0.5도)와 카메라 아래 점(2도)을 박아
 * 둘 중 하나가 바뀔 때만 `setTiles`로 주소를 갈아 끼운다. 육지에는 반사광이 없으므로
 * `oceanMaskData.ts`의 0.5도 육지 격자(Natural Earth 110m)를 쌍선형으로 읽어 해안을 부드럽게 끊는다.
 * 계산은 전부 브라우저 안이고 외부 호출은 없다. 숫자(k, 알파, 줌 구간)는 화면을 보고 잡은 값이 아니라 시작값이다.
 */
import { latitudeForTileRow, longitudeForTileCol, type SubsolarPoint } from "@/lib/solarTerminator";
import { OCEAN_MASK_HEIGHT, OCEAN_MASK_LAND_BASE64, OCEAN_MASK_WIDTH } from "@/lib/oceanMaskData";

export const OCEAN_GLINT_PROTOCOL = "oceanglint";
export const OCEAN_GLINT_SOURCE_ID = "ocean-glint-source";
export const OCEAN_GLINT_LAYER_ID = "ocean-glint";
export const OCEAN_GLINT_TILE_PX = 256;
export const OCEAN_GLINT_MAX_ZOOM = 4;
/**
 * 반사광 타일을 굽는 해상도 — 256×256 대신 64×64로 굽고 선형 보간으로 늘린다.
 * 반사광은 "부드럽게 번지는 느낌"만 주면 되므로 픽셀 연산(삼각함수·pow·육지 보간)이 16배 준다.
 */
export const OCEAN_GLINT_BAKE_PX = 64;
/** 이 줌 이상에서는 레이어 불투명도가 0이라 타일을 다시 구울 이유가 없다 */
export const OCEAN_GLINT_HIDE_ZOOM = 6.5;

/** 이 줌에서 반사광이 보이는가 — 아닌 줄에서는 setTiles 교체도 건너뛴다 */
export function isOceanGlintVisibleAtZoom(zoom: number): boolean {
  return zoom < OCEAN_GLINT_HIDE_ZOOM;
}
/** 해 위치를 주소에 박는 단위(도) */
export const OCEAN_GLINT_SUN_STEP_DEG = 0.5;
/** 카메라 아래 점을 주소에 박는 단위(도). 카메라를 돌릴 때마다 타일을 굽지 않게 거칠게 둔다 */
export const OCEAN_GLINT_VIEW_STEP_DEG = 2;
/** 거울 반사 지수. 클수록 번쩍이는 자리가 좁다. 220(반값 반경 약 4도). 2026-12-19에 150에서 올려 번쩍임을 좁혔다 */
export const OCEAN_GLINT_EXPONENT = 220;
/** 반사광 최대 알파 */
export const OCEAN_GLINT_MAX_ALPHA = 0.38;
/** 타일을 갈아 끼우거나 돌리기 시작·멈출 때 반사광이 켜지고 꺼지는 시간(ms). 0이면 타일이 바뀔 때 깜빡인다 */
export const OCEAN_GLINT_FADE_MS = 450;
/** 반사광 색(따뜻한 흰색) */
export const OCEAN_GLINT_RGB = { r: 255, g: 238, b: 208 } as const;

/** 줌에 따른 레이어 불투명도. 가까이서는 바탕지도 자체 색이 읽히도록 서서히 뺀다 */
export const OCEAN_GLINT_OPACITY_EXPR = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  1,
  3,
  0.9,
  5,
  0.35,
  6.5,
  0,
] as const;

const DEG = Math.PI / 180;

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

function unit(lat: number, lon: number): [number, number, number] {
  const la = lat * DEG;
  const lo = lon * DEG;
  return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
}

/** 해 아래 점과 카메라 아래 점으로 반사 이등분 벡터를 구한다. 둘이 정반대면 null(반사 자리가 없다) */
export function glintDirections(sun: SubsolarPoint, view: { lat: number; lon: number }): GlintDirections | null {
  if (![sun.lat, sun.lon, view.lat, view.lon].every(Number.isFinite)) return null;
  const [sx, sy, sz] = unit(sun.lat, sun.lon);
  const [vx, vy, vz] = unit(view.lat, view.lon);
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

/**
 * 한 점의 반사 세기 0~1. 해가 지평선 위, 그 점이 카메라 쪽 반구일 때만 값이 있다.
 * 가장자리(림)에서 급히 꺼지지 않게 해와 카메라 고도 sin 0.05~0.25 구간에서 서서히 켠다.
 */
export function glintIntensity(dirs: GlintDirections, lat: number, lon: number): number {
  const [nx, ny, nz] = unit(lat, lon);
  const sunUp = nx * dirs.sx + ny * dirs.sy + nz * dirs.sz;
  const facing = nx * dirs.vx + ny * dirs.vy + nz * dirs.vz;
  if (sunUp <= 0.02 || facing <= 0.02) return 0;
  const nh = nx * dirs.hx + ny * dirs.hy + nz * dirs.hz;
  if (nh <= 0) return 0;
  const lobe = Math.pow(nh, OCEAN_GLINT_EXPONENT);
  const sunFade = smooth(0.02, 0.25, sunUp);
  const viewFade = smooth(0.02, 0.25, facing);
  return lobe * sunFade * viewFade;
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

let landBits: Uint8Array | null = null;

function landGrid(): Uint8Array {
  if (landBits) return landBits;
  const raw = typeof atob === "function" ? atob(OCEAN_MASK_LAND_BASE64) : Buffer.from(OCEAN_MASK_LAND_BASE64, "base64").toString("binary");
  const bits = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bits[i] = raw.charCodeAt(i);
  landBits = bits;
  return bits;
}

function landCell(bits: Uint8Array, col: number, row: number): number {
  const c = ((col % OCEAN_MASK_WIDTH) + OCEAN_MASK_WIDTH) % OCEAN_MASK_WIDTH;
  const r = Math.min(OCEAN_MASK_HEIGHT - 1, Math.max(0, row));
  const n = r * OCEAN_MASK_WIDTH + c;
  return (bits[n >> 3] >> (n & 7)) & 1;
}

/** 육지 비율 0(바다)~1(육지). 격자 네 칸을 쌍선형으로 섞어 해안을 부드럽게 한다 */
export function landFraction(lat: number, lon: number): number {
  const bits = landGrid();
  const fx = ((lon + 180) / 360) * OCEAN_MASK_WIDTH - 0.5;
  const fy = ((90 - lat) / 180) * OCEAN_MASK_HEIGHT - 0.5;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const a = landCell(bits, x0, y0);
  const b = landCell(bits, x0 + 1, y0);
  const c = landCell(bits, x0, y0 + 1);
  const d = landCell(bits, x0 + 1, y0 + 1);
  return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty;
}

/** 타일 한 장의 RGBA. 반사 세기 × 바다 비율로 알파를 정한다 */
export function paintOceanGlintPixels(
  z: number,
  x: number,
  y: number,
  dirs: GlintDirections,
  size = OCEAN_GLINT_BAKE_PX,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const lons = new Float64Array(size);
  for (let col = 0; col < size; col += 1) lons[col] = longitudeForTileCol(z, x, col, size);
  for (let row = 0; row < size; row += 1) {
    const lat = latitudeForTileRow(z, y, row, size);
    for (let col = 0; col < size; col += 1) {
      const lon = lons[col];
      const glint = glintIntensity(dirs, lat, lon);
      if (glint <= 0.002) continue;
      const sea = 1 - landFraction(lat, lon);
      const alpha = glint * sea * OCEAN_GLINT_MAX_ALPHA;
      if (alpha <= 0.002) continue;
      const o = (row * size + col) * 4;
      out[o] = OCEAN_GLINT_RGB.r;
      out[o + 1] = OCEAN_GLINT_RGB.g;
      out[o + 2] = OCEAN_GLINT_RGB.b;
      out[o + 3] = Math.round(Math.min(1, alpha) * 255);
    }
  }
  return out;
}

export type GlintKey = { sun: SubsolarPoint; view: { lat: number; lon: number } };

export function glintKey({ sun, view }: GlintKey): string {
  const s = OCEAN_GLINT_SUN_STEP_DEG;
  const v = OCEAN_GLINT_VIEW_STEP_DEG;
  return `${Math.round(sun.lat / s)}_${Math.round(sun.lon / s)}_${Math.round(view.lat / v)}_${Math.round(view.lon / v)}`;
}

export function glintFromKey(key: string): GlintKey | null {
  const m = /^(-?\d+)_(-?\d+)_(-?\d+)_(-?\d+)$/.exec(key ?? "");
  if (!m) return null;
  const s = OCEAN_GLINT_SUN_STEP_DEG;
  const v = OCEAN_GLINT_VIEW_STEP_DEG;
  return {
    sun: { lat: Number(m[1]) * s, lon: Number(m[2]) * s },
    view: { lat: Number(m[3]) * v, lon: Number(m[4]) * v },
  };
}

export function oceanGlintTileUrl(k: GlintKey): string {
  return `${OCEAN_GLINT_PROTOCOL}://g/${glintKey(k)}/{z}/{x}/{y}`;
}

export function parseGlintTileUrl(url: string): (GlintKey & { z: number; x: number; y: number }) | null {
  const m = new RegExp(`^${OCEAN_GLINT_PROTOCOL}:\\/\\/g\\/(-?\\d+_-?\\d+_-?\\d+_-?\\d+)\\/(\\d+)\\/(\\d+)\\/(\\d+)$`).exec(url ?? "");
  if (!m) return null;
  const k = glintFromKey(m[1]);
  if (!k) return null;
  return { ...k, z: Number(m[2]), x: Number(m[3]), y: Number(m[4]) };
}

type Protocol = (params: { url: string }, abort: AbortController) => Promise<{ data: ImageBitmap }>;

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
    const ctx = canvas.getContext("2d");
    if (ctx) return { canvas, ctx };
  }
  return null;
}

export const loadOceanGlintTile: Protocol = async (params) => {
  const tile = parseGlintTileUrl(params.url);
  if (!tile) throw new Error(`ocean glint tile: 잘못된 주소 ${params.url}`);
  const dirs = glintDirections(tile.sun, tile.view);
  if (!dirs) {
    // 해가 카메라 반대편이면 반사 자리가 없다 — 1×1 투명 타일로 끝낸다(선형 보간이 전체를 덮는다)
    const tiny = createScratchCanvas(1, 1);
    if (!tiny) throw new Error("ocean glint tile: 캔버스를 만들 수 없습니다");
    const image = tiny.ctx.createImageData(1, 1);
    tiny.ctx.putImageData(image, 0, 0);
    return { data: await createImageBitmap(tiny.canvas as OffscreenCanvas) };
  }
  const bake = OCEAN_GLINT_BAKE_PX;
  const low = createScratchCanvas(bake, bake);
  const out = createScratchCanvas(OCEAN_GLINT_TILE_PX, OCEAN_GLINT_TILE_PX);
  if (!low || !out) throw new Error("ocean glint tile: 캔버스를 만들 수 없습니다");
  const image = low.ctx.createImageData(bake, bake);
  image.data.set(paintOceanGlintPixels(tile.z, tile.x, tile.y, dirs, bake));
  low.ctx.putImageData(image, 0, 0);
  out.ctx.imageSmoothingEnabled = true;
  out.ctx.imageSmoothingQuality = "high";
  out.ctx.drawImage(low.canvas, 0, 0, OCEAN_GLINT_TILE_PX, OCEAN_GLINT_TILE_PX);
  return { data: await createImageBitmap(out.canvas as OffscreenCanvas) };
};

export type GlintLayerMap = {
  getSource: (id: string) => unknown;
  getLayer: (id: string) => unknown;
  addSource?: (id: string, source: Record<string, unknown>) => void;
  removeSource?: (id: string) => void;
  addLayer?: (layer: Record<string, unknown>, beforeId?: string) => void;
  removeLayer?: (id: string) => void;
};

const appliedKeys = new WeakMap<object, string>();

export function removeOceanGlint(map: GlintLayerMap): void {
  try {
    if (map.getLayer(OCEAN_GLINT_LAYER_ID)) map.removeLayer?.(OCEAN_GLINT_LAYER_ID);
    if (map.getSource(OCEAN_GLINT_SOURCE_ID)) map.removeSource?.(OCEAN_GLINT_SOURCE_ID);
  } catch {
    /* 스타일 교체 중이면 이미 정리됐을 수 있다 */
  }
  appliedKeys.delete(map as object);
}

/**
 * 반사광 레이어를 켜고 끈다. 해 키·카메라 키가 바뀔 때만 주소를 갈아 끼운다.
 * `beforeId`는 밤 음영 레이어(`night-side-shade`) — 그 아래에 둬서 밤 쪽 어둠이 반사광을 누른다.
 */
export function applyOceanGlint(
  map: GlintLayerMap,
  options: {
    on: boolean;
    sun: SubsolarPoint;
    view: { lat: number; lon: number };
    beforeId?: string;
    /** 지금 지도 줌 — 투명 구간(6.5 이상)이면 타일 주소 교체·재굽기를 건너뛴다 */
    zoom?: number;
  },
): void {
  if (!options.on) {
    removeOceanGlint(map);
    return;
  }
  // 레이어 불투명도가 0인 줌에서는 소스를 갈아 끼워도 보이지 않는다 — 타일을 다시 굽지 않는다
  if (options.zoom != null && !isOceanGlintVisibleAtZoom(options.zoom)) return;
  const key = glintKey(options);
  try {
    const source = map.getSource(OCEAN_GLINT_SOURCE_ID) as { setTiles?: (t: string[]) => void } | undefined;
    if (source && appliedKeys.get(map as object) !== key) {
      if (typeof source.setTiles === "function") source.setTiles([oceanGlintTileUrl(options)]);
      else removeOceanGlint(map);
    }
    if (!map.getSource(OCEAN_GLINT_SOURCE_ID)) {
      map.addSource?.(OCEAN_GLINT_SOURCE_ID, {
        type: "raster",
        tiles: [oceanGlintTileUrl(options)],
        tileSize: OCEAN_GLINT_TILE_PX,
        minzoom: 0,
        maxzoom: OCEAN_GLINT_MAX_ZOOM,
      });
    }
    if (!map.getLayer(OCEAN_GLINT_LAYER_ID)) {
      map.addLayer?.(
        {
          id: OCEAN_GLINT_LAYER_ID,
          type: "raster",
          source: OCEAN_GLINT_SOURCE_ID,
          paint: {
            "raster-opacity": OCEAN_GLINT_OPACITY_EXPR,
            "raster-resampling": "linear",
            "raster-fade-duration": OCEAN_GLINT_FADE_MS,
            "raster-opacity-transition": { duration: OCEAN_GLINT_FADE_MS, delay: 0 },
          },
        },
        options.beforeId && map.getLayer(options.beforeId) ? options.beforeId : undefined,
      );
    }
    appliedKeys.set(map as object, key);
  } catch {
    /* 실패해도 지도는 그대로 동작한다 */
  }
}

type ProtocolHost = { addProtocol: (name: string, load: Protocol) => void };
let registered = false;

export function registerOceanGlintProtocol(host: ProtocolHost): void {
  if (registered) return;
  registered = true;
  host.addProtocol(OCEAN_GLINT_PROTOCOL, loadOceanGlintTile);
}

export function resetOceanGlintForTests(): void {
  registered = false;
  landBits = null;
}
