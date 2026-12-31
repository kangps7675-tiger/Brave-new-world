/**
 * 구름 껍데기 — 구름을 땅에 붙은 평면이 아니라 지표 위 일정 높이의 구면에 띄운다(2026-12-28, 필성 지시:
 * 「사선으로 멀리 볼 때 구름도 제 위치에 있는 것처럼」).
 *
 * 평면 래스터(`cloudCoverLayer.ts`)는 땅 위에 그려져서 지평선 가까이에서 보면 구름이 땅무늬처럼 납작하다.
 * 이 레이어는 바다 반사광(`oceanGlint.ts`)과 같은 방식으로 화면 픽셀마다 시선 광선을 지구 중심 기준으로
 * 되돌려 반지름 `CLOUD_SHELL_RADIUS`인 구와 교차시키고, 그 점의 위도·경도로 구름 텍스처를 읽는다.
 * 그래서 비스듬히 볼수록 구름이 땅에서 떠 보이고, 지구 윤곽 위로 구름 층이 얇게 솟는다.
 * 같은 구름 텍스처를 해 방향으로 땅에 비추어 옅은 그림자도 깐다.
 *
 * 텍스처는 새 주소 없이 평면 구름이 이미 쓰는 NOAA 타일(`noaacloud://`, 줌 2, 16장)을 한 장의
 * 2048×2048 웹 메르카토르 캔버스로 이어 붙인 것이다. 메르카토르→위도 변환은 셰이더가 한다.
 * 텍스처를 못 받으면 아무것도 그리지 않고 평면 구름이 예전처럼 전부 맡는다.
 */
import type { CustomLayerInterface, CustomRenderMethodInput } from "maplibre-gl";
import {
  cloudBeforeId,
  CLOUD_LAYER_ID,
  loadCloudTile,
  setCloudShellActive,
  type CloudLayerMap,
} from "@/lib/cloudCoverLayer";
import { invertMat4, sunDirection } from "@/lib/oceanGlint";
import { activeBasemapTone } from "@/lib/basemapTone";
import { subsolarPoint } from "@/lib/solarTerminator";

export const CLOUD_SHELL_LAYER_ID = "cloud-shell";

/** 텍스처로 이어 붙이는 타일 줌 — 2면 4×4 = 16장, 한 변 2048px(적도에서 1px ≈ 20km) */
export const CLOUD_SHELL_TILE_ZOOM = 2;
export const CLOUD_SHELL_TILES_PER_SIDE = 4;
export const CLOUD_SHELL_TILE_PX = 512;
export const CLOUD_SHELL_TEXTURE_PX = CLOUD_SHELL_TILES_PER_SIDE * CLOUD_SHELL_TILE_PX;
/** 이만큼 못 받으면 텍스처를 올리지 않는다(빈 칸이 많은 지구는 어색하다) */
export const CLOUD_SHELL_MIN_TILES = 13;

/**
 * 구름 높이를 지구 반지름 비로 적은 값. 실제 구름 꼭대기는 10~12km(반지름의 0.0017)인데, 그대로면 시차가 거의
 * 안 보여서 약 2.6배 키웠다(시작값, 화면으로 못 봤다). 29km쯤에 해당한다.
 */
export const CLOUD_SHELL_ALTITUDE = 0.0045;
export const CLOUD_SHELL_RADIUS = 1 + CLOUD_SHELL_ALTITUDE;
/** 밤 쪽 구름 밝기 배수(0이면 밤 구름이 사라진다) — 2026-12-31 ISS 톤: 0.3 → 0.18, 밤 구름을 더 눌러 도시 불빛이 비쳐 보이게 */
export const CLOUD_SHELL_NIGHT_DIM = 0.18;
/** 땅에 비치는 구름 그림자의 최대 불투명도 — 2026-12-31 ISS 톤: 0.26 → 0.18, 지형·해협 윤곽을 가리지 않게 */
export const CLOUD_SHELL_SHADOW_ALPHA = 0.18;

/**
 * 구름 껍데기 색조 — 2026-12-31 ISS 톤.
 * 낮은 따뜻한 아이보리(회백에 기운을 준 색), 낮밤 경계(해가 낮게 걸린 쪽)는 옅은 금빛.
 * 셰이더의 CLOUD_TINT_DAY·CLOUD_TINT_TWILIGHT 상수와 같은 값이어야 한다.
 */
export const CLOUD_SHELL_TINT_DAY = { r: 246, g: 242, b: 230 } as const;
export const CLOUD_SHELL_TINT_TWILIGHT = { r: 255, g: 232, b: 198 } as const;
/** 해가 지평선 위로 이만큼(sin) 올라오면 경계 금빛이 빠지고 낮 아이보리로 굳는다 */
export const CLOUD_SHELL_TWILIGHT_FADE = { from: 0.02, to: 0.24 } as const;
/** 지형(위성) 모드에서 껍데기 불투명도에 곱하는 배수 — 땅·바다 윤곽이 또렷하게 */
export const CLOUD_SHELL_TERRAIN_OPACITY_SCALE = 0.72;

/**
 * 줌별 껍데기 불투명도 — 평면 구름(`CLOUD_RASTER_OPACITY_WITH_SHELL`)과 합이 거의 일정하도록 서로 엇갈린다.
 * 2026-12-31 ISS 톤: 0.55·0.52·0.49 → 0.4·0.38·0.36 (두꺼운 흰 솜사탕처럼 땅을 덮지 않게).
 */
export const CLOUD_SHELL_OPACITY_STOPS: ReadonlyArray<readonly [number, number]> = [
  [0, 0.4],
  [2, 0.38],
  [2.4, 0.36],
  [3.6, 0],
];

/** 모드별 껍데기 불투명도 — 지형(위성) 모드면 한 번 더 옅게 */
export function cloudShellOpacityFor(zoom: number, terrain: boolean): number {
  const base = cloudShellOpacity(zoom);
  return terrain ? base * CLOUD_SHELL_TERRAIN_OPACITY_SCALE : base;
}

export function cloudShellOpacity(zoom: number): number {
  const stops = CLOUD_SHELL_OPACITY_STOPS;
  if (!Number.isFinite(zoom) || zoom <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i += 1) {
    const [z1, v1] = stops[i];
    if (zoom <= z1) {
      const [z0, v0] = stops[i - 1];
      return v0 + ((v1 - v0) * (zoom - z0)) / (z1 - z0);
    }
  }
  return stops[stops.length - 1][1];
}

/** 텍스처를 이루는 타일 16장의 주소 — 평면 구름과 같은 프로토콜·같은 프레임 */
export function cloudShellTileUrls(frameMs: number): { url: string; x: number; y: number }[] {
  const out: { url: string; x: number; y: number }[] = [];
  for (let y = 0; y < CLOUD_SHELL_TILES_PER_SIDE; y += 1) {
    for (let x = 0; x < CLOUD_SHELL_TILES_PER_SIDE; x += 1) {
      out.push({ url: `noaacloud://gmgs/${Math.round(frameMs)}/${CLOUD_SHELL_TILE_ZOOM}/${x}/${y}`, x, y });
    }
  }
  return out;
}

export const CLOUD_SHELL_GLSL_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
out vec2 v_ndc;
void main() {
  v_ndc = a_pos;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

export const CLOUD_SHELL_GLSL_FRAGMENT = `#version 300 es
precision highp float;

in vec2 v_ndc;
out vec4 outColor;

uniform mat4 u_inv_matrix;   // 클립 → 지구본 월드(단위 구, 반지름 1)
uniform vec3 u_sun;          // 해 방향(단위 구 좌표)
uniform sampler2D u_cloud;   // 웹 메르카토르 구름(RGBA, 알파 = 구름 밀도)
uniform float u_radius;      // 구름 껍데기 반지름
uniform float u_opacity;
uniform float u_night_dim;
uniform float u_shadow;

const float PI = 3.141592653589793;
const float TWO_PI = 6.283185307179586;
const float MAX_LAT = 1.4844222;   // 웹 메르카토르 한계 85.0511°
// 2026-12-31 ISS 톤 — 차가운 순백 대신 따뜻한 아이보리·회백, 경계에 걸친 해는 옅은 금빛
const vec3 CLOUD_TINT_DAY = vec3(0.965, 0.949, 0.902);
const vec3 CLOUD_TINT_TWILIGHT = vec3(1.0, 0.910, 0.776);

// 위·경도를 메르카토르 uv로. 극지(한계 위도 밖)는 알파 0으로 막는다.
vec2 cloudUv(vec3 n, out float inside) {
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float lon = atan(n.x, n.z);
  inside = step(abs(lat), MAX_LAT);
  float safeLat = clamp(lat, -MAX_LAT, MAX_LAT);
  float my = 0.5 - log(tan(PI * 0.25 + safeLat * 0.5)) / TWO_PI;
  return vec2(lon / TWO_PI + 0.5, my);
}

void main() {
  vec4 nearH = u_inv_matrix * vec4(v_ndc, -1.0, 1.0);
  vec4 farH = u_inv_matrix * vec4(v_ndc, 1.0, 1.0);
  vec3 o = nearH.xyz / nearH.w;
  vec3 f = farH.xyz / farH.w;
  vec3 rd = f - o;
  rd /= max(length(rd), 1e-9);

  float b = dot(o, rd);
  float oo = dot(o, o);

  // 구름 껍데기와 땅, 두 구에 모두 교차시킨다. 미분(textureGrad)이 갈라지는 분기 없이 계산되도록
  // 맞지 않은 픽셀도 안전한 값으로 끝까지 돌리고, 마지막에 한 번에 버린다.
  float discS = b * b - (oo - u_radius * u_radius);
  float tS = -b - sqrt(max(discS, 0.0));
  float hitS = step(0.0, discS) * step(1e-4, tS);
  vec3 nS = hitS > 0.5 ? normalize(o + tS * rd) : vec3(0.0, 0.0, 1.0);

  float discG = b * b - (oo - 1.0);
  float tG = -b - sqrt(max(discG, 0.0));
  float hitG = step(0.0, discG) * step(1e-4, tG);
  vec3 nG = hitG > 0.5 ? normalize(o + tG * rd) : vec3(0.0, 0.0, 1.0);

  float insideS;
  vec2 uvS = cloudUv(nS, insideS);
  // 날짜변경선에서 uv가 1→0으로 뛰면 mip 계산이 틀어진다 — 이음매를 옮긴 uv로 기울기를 따로 잡는다
  vec2 uvS2 = vec2(fract(uvS.x + 0.5) - 0.5, uvS.y);
  bool useA = fwidth(uvS.x) <= fwidth(uvS2.x);
  vec2 gx = useA ? dFdx(uvS) : dFdx(uvS2);
  vec2 gy = useA ? dFdy(uvS) : dFdy(uvS2);

  // 구름 — 껍데기 위의 점에서 읽는다
  vec4 c = textureGrad(u_cloud, uvS, gx, gy);
  float aCloud = c.a * u_opacity * hitS * insideS;
  float sunUp = dot(nS, u_sun);
  float dim = mix(u_night_dim, 1.0, smoothstep(-0.12, 0.15, sunUp));
  // 해가 낮게 걸린 경계 쪽은 따뜻한 금빛, 해가 올라오면 아이보리로 굳는다(낮/밤 경계 색조)
  float twilight = 1.0 - smoothstep(0.02, 0.24, sunUp);
  vec3 tint = mix(CLOUD_TINT_DAY, CLOUD_TINT_TWILIGHT, twilight);
  vec3 rgb = c.rgb * tint * dim;

  // 그림자 — 땅 점에서 해 쪽으로 올라가 껍데기와 만나는 곳의 구름 밀도를 땅에 옅게 깐다
  float d = dot(nG, u_sun);
  float s = -d + sqrt(max(d * d + u_radius * u_radius - 1.0, 0.0));
  vec3 nSh = normalize(nG + u_sun * s);
  float insideSh;
  vec2 uvSh = cloudUv(nSh, insideSh);
  vec4 cs = textureGrad(u_cloud, uvSh, gx, gy);
  float shadowA = cs.a * insideSh * hitG * u_shadow * u_opacity * smoothstep(0.08, 0.35, d);

  float alpha = aCloud + shadowA * (1.0 - aCloud);
  if (alpha <= 0.002) discard;
  // MapLibre 알파 블렌딩([ONE, ONE_MINUS_SRC_ALPHA])이라 미리 곱해서 낸다. 그림자는 색 없이 알파만 더한다.
  outColor = vec4(rgb * aCloud, alpha);
}
`;

type ShellMap = CloudLayerMap & {
  getZoom?: () => number;
  triggerRepaint?: () => void;
};

type TextureCanvas = OffscreenCanvas | HTMLCanvasElement;

function createTextureCanvas(px: number): TextureCanvas | null {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(px, px);
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = px;
    canvas.height = px;
    return canvas;
  }
  return null;
}

/** 타일 16장을 받아 한 장의 메르카토르 캔버스로 이어 붙인다. 너무 적게 받으면 null */
export async function buildCloudShellCanvas(
  frameMs: number,
  loadTile: typeof loadCloudTile = loadCloudTile,
): Promise<TextureCanvas | null> {
  const canvas = createTextureCanvas(CLOUD_SHELL_TEXTURE_PX);
  const ctx = canvas?.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!canvas || !ctx) return null;
  const tiles = cloudShellTileUrls(frameMs);
  const results = await Promise.allSettled(
    tiles.map(async (tile) => {
      const { data } = await loadTile({ url: tile.url }, new AbortController());
      ctx.drawImage(data, tile.x * CLOUD_SHELL_TILE_PX, tile.y * CLOUD_SHELL_TILE_PX, CLOUD_SHELL_TILE_PX, CLOUD_SHELL_TILE_PX);
      data.close?.();
    }),
  );
  const ok = results.filter((r) => r.status === "fulfilled").length;
  return ok >= CLOUD_SHELL_MIN_TILES ? canvas : null;
}

export class CloudShellLayer implements CustomLayerInterface {
  readonly id = CLOUD_SHELL_LAYER_ID;
  readonly type = "custom" as const;
  readonly renderingMode = "2d" as const;

  private map: ShellMap | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private tex: WebGLTexture | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  private requestedFrame = -1;
  private pending: TextureCanvas | null = null;
  private uploaded = false;
  private disposed = false;

  private sunCache: { at: number; dir: [number, number, number] | null } = { at: -Infinity, dir: null };
  // render(매 프레임)에서 반복 할당하지 않도록 재사용하는 스크래치 버퍼
  private readonly invScratch = new Float64Array(16);
  private readonly invFloatScratch = new Float32Array(16);

  /** 지금 띄울 구름 프레임. 바뀌면 타일을 다시 받는다(실패하면 다음 호출에 다시 시도한다) */
  setFrame(frameMs: number): void {
    if (frameMs === this.requestedFrame) return;
    this.requestedFrame = frameMs;
    void buildCloudShellCanvas(frameMs).then(
      (canvas) => {
        if (this.disposed || this.requestedFrame !== frameMs) return;
        if (!canvas) {
          this.requestedFrame = -1;
          return;
        }
        this.pending = canvas;
        try {
          this.map?.triggerRepaint?.();
        } catch {
          /* 정리 중 */
        }
      },
      () => {
        if (this.requestedFrame === frameMs) this.requestedFrame = -1;
      },
    );
  }

  onAdd(map: unknown, gl: WebGL2RenderingContext): void {
    this.map = map as ShellMap;
    this.gl = gl;
    this.disposed = false;
    this.initGL(gl);
  }

  onRemove(): void {
    this.disposed = true;
    const gl = this.gl;
    if (gl) {
      try {
        if (this.program) gl.deleteProgram(this.program);
        if (this.vbo) gl.deleteBuffer(this.vbo);
        if (this.vao) gl.deleteVertexArray(this.vao);
        if (this.tex) gl.deleteTexture(this.tex);
      } catch {
        /* 컨텍스트가 이미 사라졌으면 정리할 것도 없다 */
      }
    }
    if (this.map) setCloudShellActive(this.map, false);
    this.program = null;
    this.vbo = null;
    this.vao = null;
    this.tex = null;
    this.uniforms = {};
    this.gl = null;
    this.map = null;
    this.uploaded = false;
    this.pending = null;
    // 스타일 교체로 다시 붙으면 텍스처를 새로 받는다
    this.requestedFrame = -1;
  }

  private initGL(gl: WebGL2RenderingContext): void {
    const compile = (type: number, source: string): WebGLShader | null => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn("[cloud-shell] shader compile failed:", gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };
    const vs = compile(gl.VERTEX_SHADER, CLOUD_SHELL_GLSL_VERTEX);
    const fs = compile(gl.FRAGMENT_SHADER, CLOUD_SHELL_GLSL_FRAGMENT);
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
      console.warn("[cloud-shell] program link failed:", gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return;
    }
    this.program = program;
    for (const name of ["u_inv_matrix", "u_sun", "u_cloud", "u_radius", "u_opacity", "u_night_dim", "u_shadow"]) {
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
    this.tex = gl.createTexture();
  }

  private uploadIfPending(gl: WebGL2RenderingContext): void {
    if (!this.pending || !this.tex) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.pending as unknown as TexImageSource);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.pending = null;
    if (!this.uploaded) {
      this.uploaded = true;
      // 껍데기가 그릴 수 있게 된 뒤에야 평면 구름이 멀리서 물러난다
      if (this.map) setCloudShellActive(this.map, true);
    }
  }

  private sunAt(nowMs: number): [number, number, number] | null {
    if (this.sunCache.dir && nowMs - this.sunCache.at < 15_000) return this.sunCache.dir;
    try {
      const dir = sunDirection(subsolarPoint(nowMs));
      this.sunCache = { at: nowMs, dir };
      return dir;
    } catch {
      return this.sunCache.dir;
    }
  }

  render(gl: WebGL2RenderingContext, options: CustomRenderMethodInput): void {
    const map = this.map;
    if (!this.program || !this.vao || !this.tex || !map) return;
    // 지구본 구간에서만 — 적응형 globe가 mercator로 넘어가면 비운다
    const variant = options.shaderData?.variantName;
    const mainMatrix = options.defaultProjectionData?.mainMatrix;
    if (variant && variant !== "globe") return;
    if (!mainMatrix) return;

    this.uploadIfPending(gl);
    if (!this.uploaded) return;

    const opacity = cloudShellOpacityFor(map.getZoom?.() ?? 0, activeBasemapTone() === "light");
    if (opacity <= 0.001) return;
    const inv = invertMat4(mainMatrix, this.invScratch);
    if (!inv) return;
    const sun = this.sunAt(Date.now());
    if (!sun) return;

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
    gl.uniform1f(this.uniforms.u_radius ?? null, CLOUD_SHELL_RADIUS);
    gl.uniform1f(this.uniforms.u_opacity ?? null, opacity);
    gl.uniform1f(this.uniforms.u_night_dim ?? null, CLOUD_SHELL_NIGHT_DIM);
    gl.uniform1f(this.uniforms.u_shadow ?? null, CLOUD_SHELL_SHADOW_ALPHA);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(this.uniforms.u_cloud ?? null, 0);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}

const layersByMap = new WeakMap<object, CloudShellLayer>();

/**
 * 구름 껍데기를 올리거나 내린다. 평면 구름과 같은 자리(속보 핀·지명 바로 아래)에 놓고,
 * 프레임이 바뀌면 텍스처를 다시 받는다. 실패해도 지도는 그대로 동작해야 하므로 전부 try 안이다.
 */
export function applyCloudShell(map: ShellMap, options: { on: boolean; frameMs: number }): void {
  if (!options.on) {
    removeCloudShell(map);
    return;
  }
  try {
    let layer = layersByMap.get(map as object);
    if (!layer) {
      layer = new CloudShellLayer();
      layersByMap.set(map as object, layer);
    }
    const beforeIdRaw = cloudBeforeId(map);
    const beforeId = beforeIdRaw && map.getLayer(beforeIdRaw) ? beforeIdRaw : undefined;
    if (!map.getLayer(CLOUD_SHELL_LAYER_ID)) {
      (map as unknown as { addLayer: (l: unknown, b?: string) => void }).addLayer(layer, beforeId);
    } else if (beforeId) {
      map.moveLayer?.(CLOUD_SHELL_LAYER_ID, beforeId);
    }
    layer.setFrame(options.frameMs);
  } catch {
    /* 스타일을 바꾸는 중이면 다음 적용 때 다시 올린다 */
  }
}

export function removeCloudShell(map: ShellMap): void {
  try {
    if (map.getLayer(CLOUD_SHELL_LAYER_ID)) map.removeLayer?.(CLOUD_SHELL_LAYER_ID);
  } catch {
    /* 이미 지워졌을 수 있다 */
  }
  layersByMap.delete(map as object);
  setCloudShellActive(map, false);
}

export { CLOUD_LAYER_ID };
