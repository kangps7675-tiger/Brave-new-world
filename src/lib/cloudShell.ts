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
 * ── 2027-01-01 실사 궤도 구름 ────────────────────────────────────
 * · 원본은 NOAA GMGSI 장파 적외를 **메르카토르 전 지구 2048² 한 장**으로 받는다(`loadCloudWorldBitmap`).
 *   타일 16장을 하나로 이어 붙이던 JS 픽셀 루프(첫 토글 멈춤의 큰 몫)가 사라지고,
 *   요청별 자동 스트레치 때문에 타일 경계마다 밝기가 튀던 이음매도 없어졌다.
 * · 밝기(구름 상단 고도) → 알파 곡선, 구름 가장자리 샤프닝(밉맵 차이), 높이별 색,
 *   해 쪽 자체 음영(밝은 윗면 · 은은한 밑면), 지평선(림) 두께용 낮은 껍데기, 땅 그림자를 전부 GPU에서 한다.
 * · 확대하면 자연스럽게 옅어져(줌 3.6에서 0) 지도 라벨·핀 가독성을 해치지 않는다.
 */
import type { CustomLayerInterface, CustomRenderMethodInput } from "maplibre-gl";
import {
  clearCloudShellExpected,
  cloudBeforeId,
  CLOUD_LAYER_ID,
  CLOUD_WORLD_PX,
  loadCloudWorldBitmap,
  setCloudShellActive,
  setCloudShellExpected,
  type CloudLayerMap,
} from "@/lib/cloudCoverLayer";
import { invertMat4, sunDirection } from "@/lib/oceanGlint";
import { activeBasemapTone } from "@/lib/basemapTone";
import { subsolarPoint } from "@/lib/solarTerminator";

export const CLOUD_SHELL_LAYER_ID = "cloud-shell";

/** 텍스처 한 변(px) — 전 지구 원본(`CLOUD_WORLD_PX`)과 같은 한 장이 곧 껍데기 텍스처다 */
export const CLOUD_SHELL_TEXTURE_PX = CLOUD_WORLD_PX;

/**
 * 구름 높이를 지구 반지름 비로 적은 값. 2027-01-02 필성 「대각선일 때 실제 높이 수준으로」에 따라
 * 과장(2.6배, 29km)을 걷고 실제 구름 꼭대기 10~12km(반지름의 약 0.0017)에 맞췄다: 11.5km ≈ 0.0018.
 * 비스듬히 볼수록 윤곽 위로 솟는 높이와 땅과의 어긋남이 이 값에서 나온다.
 */
export const CLOUD_SHELL_ALTITUDE = 0.0018;
export const CLOUD_SHELL_RADIUS = 1 + CLOUD_SHELL_ALTITUDE;
/** 낮은 껍데기(구름 바닥) 고도 — 지평선(림) 근처에서만 두께를 채운다 */
export const CLOUD_SHELL_BASE_ALTITUDE = 0.0004;

/** 밤 쪽 구름 밝기 배수 — 2027-01-01: 0.18은 어두운 지구 위에서 구름을 지웠다. 은회색 실루엣이 남게 0.62 */
export const CLOUD_SHELL_NIGHT_DIM = 0.62;
/** 땅에 비치는 구름 그림자의 최대 불투명도 */
export const CLOUD_SHELL_SHADOW_ALPHA = 0.16;

/**
 * 구름 껍데기 색조 — 낮은 따뜻한 아이보리, 낮밤 경계(해가 낮게 걸린 쪽)는 옅은 금빛.
 * 셰이더의 CLOUD_TINT_DAY·CLOUD_TINT_TWILIGHT 상수와 같은 값이어야 한다.
 */
export const CLOUD_SHELL_TINT_DAY = { r: 246, g: 242, b: 230 } as const;
export const CLOUD_SHELL_TINT_TWILIGHT = { r: 255, g: 232, b: 198 } as const;
/** 해가 지평선 위로 이만큼(sin) 올라오면 경계 금빛이 빠지고 낮 아이보리로 굳는다 */
export const CLOUD_SHELL_TWILIGHT_FADE = { from: 0.02, to: 0.24 } as const;
/** 지형(위성) 모드에서 껍데기 불투명도에 곱하는 배수 — 12-31 0.72가 구름을 지워 0.92로 되살렸다 */
export const CLOUD_SHELL_TERRAIN_OPACITY_SCALE = 0.92;
/** 지형 모드는 낮 위성사진(블루마블)이라 실제 태양 위치로 밤을 만들지 않는다 — 구름도 낮 밝기를 유지 */
export const CLOUD_SHELL_TERRAIN_NIGHT_DIM = 1;
/** 해 쪽으로 한 걸음 옮겨 견준 밀도 차이에 곱하는 음영 세기(밝은 윗면 · 그늘 밑면) */
export const CLOUD_SHELL_RELIEF_GAIN = 3.4;
/** 그 비교 한 걸음의 각도(라디안) — 2048 텍스처 3~4텍셀 ≈ 60~80km 뭉게구름 한 덩이 */
export const CLOUD_SHELL_SELF_OFFSET = 0.01;
/** 시선이 구면에 닿는 각의 코사인(mu)이 이 아래면 지평선(림)으로 보고 낮은 껍데기를 겹친다 */
export const CLOUD_SHELL_LIMB_FROM = 0.42;

/**
 * 줌별 껍데기 불투명도 — 평면 구름(`CLOUD_RASTER_OPACITY_WITH_SHELL`)과 합이 거의 일정하도록 서로 엇갈린다.
 * 밝기 곡선이 맑은 하늘을 0으로 비우므로 전역 불투명도를 0.9대로 올려도 바다·대륙을 덮지 않는다.
 */
export const CLOUD_SHELL_OPACITY_STOPS: ReadonlyArray<readonly [number, number]> = [
  [0, 0.92],
  [2, 0.88],
  [2.4, 0.86],
  [3.6, 0],
];

/** 모드별 껍데기 불투명도 — 지형(위성) 모드면 배수를 곱한다 */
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
      if (zoom >= z1) return v1;
      const [z0, v0] = stops[i - 1];
      return v0 + ((v1 - v0) * (zoom - z0)) / (z1 - z0);
    }
  }
  return stops[stops.length - 1][1];
}

/** 껍데기 텍스처를 받는다 — 전 지구 원본 ImageBitmap 하나. 실패하면 null */
export async function loadCloudShellTexture(
  frameMs: number,
  loadWorld: (frame: number) => Promise<ImageBitmap> = loadCloudWorldBitmap,
): Promise<ImageBitmap | null> {
  try {
    return await loadWorld(frameMs);
  } catch {
    return null;
  }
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
uniform sampler2D u_cloud;   // GMGSI 장파 적외 원본(rgb = 밝기, a = 자료 범위)
uniform float u_radius;      // 구름 껍데기(윗면) 반지름
uniform float u_opacity;
uniform float u_night_dim;
uniform float u_shadow;
uniform float u_twilight;    // 1이면 실제 태양 위치로 박명 금빛, 0이면 지형 모드(낮 고정)

const float PI = 3.141592653589793;
const float TWO_PI = 6.283185307179586;
const float MAX_LAT = 1.4844222;   // 웹 메르카토르 한계 85.0511°
const float TEX_PX = 2048.0;
// 밝기 → 구름 밀도 — cloudCoverLayer.ts의 cloudAlphaForLuma와 같은 값이어야 한다
const float CLEAR_LUMA = 116.0 / 255.0;
const float FULL_LUMA = 204.0 / 255.0;
const float ALPHA_GAMMA = 1.05;
const float PEAK_ALPHA = 0.96;
const float FILL_FROM = 250.0 / 255.0;
const float POLAR_FROM = 58.0;
const float POLAR_TO = 70.0;
// 실사 궤도 구름 — 가장자리 샤프닝·자체 음영·림 두께
const float SHARPEN_GAIN = 0.85;
const float RELIEF_GAIN = 3.4;
const float SELF_OFFSET = 0.01;
const float LIMB_FROM = 0.42;
const float BASE_SHELL_RADIUS = 1.0018;
// 따뜻한 아이보리·회백, 경계에 걸친 해는 옅은 금빛, 두꺼운 구름 밑면은 은은한 회청색
const vec3 CLOUD_TINT_DAY = vec3(0.965, 0.949, 0.902);
const vec3 CLOUD_TINT_TWILIGHT = vec3(1.0, 0.910, 0.776);
const vec3 CLOUD_SHADE_COLOR = vec3(0.70, 0.74, 0.82);

// 위·경도를 메르카토르 uv로. 극지(한계 위도 밖)와 정지궤도 자료 한계(58→70°)는 마스크로 지운다.
vec2 cloudUv(vec3 n, out float mask) {
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float lon = atan(n.x, n.z);
  float latDeg = abs(degrees(lat));
  mask = step(latDeg, 85.0511) * (1.0 - smoothstep(POLAR_FROM, POLAR_TO, latDeg));
  float safeLat = clamp(lat, -MAX_LAT, MAX_LAT);
  float my = 0.5 - log(tan(PI * 0.25 + safeLat * 0.5)) / TWO_PI;
  return vec2(lon / TWO_PI + 0.5, my);
}

// 밝기(구름 꼭대기 고도) → 밀도. 소프트 스레시홀드로 맑은 하늘을 완전히 비우고 꼭대기를 꽉 채운다.
float cloudDensity(float luma) {
  float t = clamp((luma - CLEAR_LUMA) / (FULL_LUMA - CLEAR_LUMA), 0.0, 1.0);
  float soft = t * t * (3.0 - 2.0 * t);
  float keep = 1.0 - smoothstep(FILL_FROM, 1.0, luma);
  return pow(soft, ALPHA_GAMMA) * PEAK_ALPHA * keep;
}

// 지평선 위 하늘 구름 띠용 값 노이즈·fbm (2027-01-02). 시간 uniform 없이 정적으로만 그린다.
float skyHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float skyNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = skyHash(i);
  float b = skyHash(i + vec2(1.0, 0.0));
  float c = skyHash(i + vec2(0.0, 1.0));
  float d = skyHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float skyFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * skyNoise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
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

  float maskS;
  vec2 uvS = cloudUv(nS, maskS);
  // 날짜변경선에서 uv가 1→0으로 뛰면 mip 계산이 틀어진다 — 이음매를 옮긴 uv로 기울기를 따로 잡는다
  vec2 uvS2 = vec2(fract(uvS.x + 0.5) - 0.5, uvS.y);
  bool useA = fwidth(uvS.x) <= fwidth(uvS2.x);
  vec2 gx = useA ? dFdx(uvS) : dFdx(uvS2);
  vec2 gy = useA ? dFdy(uvS) : dFdy(uvS2);
  float lod = clamp(log2(max(length(gx), length(gy)) * TEX_PX + 1.0), 0.0, 6.0);

  vec4 c = textureGrad(u_cloud, uvS, gx, gy);
  // 한 단계 뭉갠 밝기를 빼서 뭉게구름 가장자리와 내부 결을 세운다 — 얇은 안개는 얇게, 두꺼운 속은 또렷하게
  float blurred = textureLod(u_cloud, uvS, min(lod + 1.25, 7.0)).r;
  float luma = clamp(c.r + (c.r - blurred) * SHARPEN_GAIN, 0.0, 1.0);
  float density = cloudDensity(luma) * c.a * maskS * hitS;

  // 해 쪽으로 한 걸음 옮긴 점의 밀도와 견준다 — 해를 보는 가장자리는 밝은 윗면, 두꺼운 속은 은은한 그늘.
  // 구름이 지구 위에 떠 있다는 3D 단서라 납작한 스티커처럼 보이지 않는다.
  float sunUp = dot(nS, u_sun);
  vec3 toSun = u_sun - nS * sunUp;
  float sunLen = length(toSun);
  float lit = 0.0;
  float shade = 0.0;
  if (sunLen > 0.0005) {
    vec3 nSun = normalize(nS + (toSun / sunLen) * SELF_OFFSET);
    float maskSun;
    vec2 uvSun = cloudUv(nSun, maskSun);
    float lumaSun = textureLod(u_cloud, uvSun, min(lod + 0.5, 7.0)).r;
    float densitySun = cloudDensity(clamp(lumaSun, 0.0, 1.0)) * maskSun * hitS;
    float diff = density - densitySun;
    lit = clamp(diff * RELIEF_GAIN, 0.0, 1.0);
    shade = clamp(-diff * RELIEF_GAIN, 0.0, 1.0);
  }
  density *= 1.0 + lit * 0.18 - shade * 0.12;

  // 지평선(림)에서는 시선이 구름 층을 비스듬히 통과한다 — 구름 바닥 껍데기를 한 겹 더 겹쳐 두께를 보여 준다.
  float mu = clamp(dot(nS, -rd), 0.0, 1.0);
  float limb = 1.0 - smoothstep(0.0, LIMB_FROM, mu);
  if (limb > 0.02) {
    float discB = b * b - (oo - BASE_SHELL_RADIUS * BASE_SHELL_RADIUS);
    float tB = -b - sqrt(max(discB, 0.0));
    float hitB = step(0.0, discB) * step(1e-4, tB);
    vec3 nB = hitB > 0.5 ? normalize(o + tB * rd) : vec3(0.0, 0.0, 1.0);
    float maskB;
    vec2 uvB = cloudUv(nB, maskB);
    vec4 cb = textureLod(u_cloud, uvB, min(lod + 0.5, 7.0));
    float densityB = cloudDensity(clamp(cb.r, 0.0, 1.0)) * cb.a * maskB * hitB;
    density = density + densityB * limb * 0.55 * (1.0 - density);
  }

  density = clamp(density, 0.0, 1.0);
  float aCloud = density * u_opacity;
  float dim = mix(u_night_dim, 1.0, smoothstep(-0.12, 0.15, sunUp));
  // 해가 낮게 걸린 경계 쪽은 따뜻한 금빛, 해가 올라오면 아이보리로 굳는다(지형 모드는 낮 고정)
  float twilight = (1.0 - smoothstep(0.02, 0.24, sunUp)) * u_twilight;
  vec3 tint = mix(CLOUD_TINT_DAY, CLOUD_TINT_TWILIGHT, twilight);
  vec3 rgb = tint * dim;
  rgb = mix(rgb, vec3(1.0) * dim, lit * 0.30);
  rgb = mix(rgb, CLOUD_SHADE_COLOR * dim, shade * 0.30);
  rgb = mix(rgb, vec3(0.985, 0.975, 0.95) * dim, limb * 0.18);

  // 그림자 — 땅 점에서 해 쪽으로 올라가 껍데기와 만나는 곳의 구름 밀도를 땅에 옅게 깐다
  float d = dot(nG, u_sun);
  float s = -d + sqrt(max(d * d + u_radius * u_radius - 1.0, 0.0));
  vec3 nSh = normalize(nG + u_sun * s);
  float maskSh;
  vec2 uvSh = cloudUv(nSh, maskSh);
  vec4 cs = textureGrad(u_cloud, uvSh, gx, gy);
  float shadowDensity = cloudDensity(cs.r) * cs.a * maskSh;
  float shadowA = shadowDensity * hitG * u_shadow * u_opacity * smoothstep(0.08, 0.35, d);

  // ── 지평선 위 하늘의 구름 띠 ────────────────────────────────────────
  // 카메라가 기울어 하늘을 볼 때(지구·구름 껍데기를 빗나간 시선)만, 태양·밤 톤에 맞춘 얇은 원근 층운/권운을
  // 하늘 위에 은은하게 얹는다. 평평한 구름 판을 비스듬히 내려다보는 원근(1/tan el)이라 지평선 쪽은 촘촘하게
  // 접히고 위로 갈수록 옅어진다. 정적 계산이라 프레임 루프가 늘지 않는다.
  float skyAlpha = 0.0;
  vec3 skyRgb = vec3(0.0);
  float skyRay = (1.0 - hitS) * (1.0 - hitG);
  if (skyRay > 0.5) {
    vec3 up = normalize(o);
    float sinEl = dot(rd, up);
    if (sinEl > 0.0) {
      vec3 east = cross(vec3(0.0, 1.0, 0.0), up);
      float eastLen = length(east);
      east = eastLen > 0.0001 ? east / eastLen : vec3(1.0, 0.0, 0.0);
      vec3 north = cross(up, east);
      float az = atan(dot(rd, east), dot(rd, north));
      float el = asin(clamp(sinEl, 0.0, 1.0));
      float dist = 1.0 / max(tan(el), 0.045);
      vec2 q = vec2(cos(az) * dist * 0.55, sin(az) * dist * 1.15) * 0.55;
      float n1 = skyFbm(q + vec2(11.3, 4.7));
      float n2 = skyFbm(q * 2.1 + vec2(3.1, 9.2));
      float band = smoothstep(0.46, 0.78, n1 * 0.72 + n2 * 0.28);
      float elFade = smoothstep(0.015, 0.14, el) * (1.0 - smoothstep(0.32, 0.85, el));
      float sunLocal = dot(up, u_sun);
      float skyDim = mix(u_night_dim, 1.0, smoothstep(-0.12, 0.15, sunLocal));
      float twil = (1.0 - smoothstep(0.02, 0.24, sunLocal)) * u_twilight;
      vec3 skyTint = mix(CLOUD_TINT_DAY, CLOUD_TINT_TWILIGHT, twil) * skyDim;
      skyAlpha = clamp(band * elFade * u_opacity * 0.42, 0.0, 0.6);
      skyRgb = mix(skyTint, vec3(0.985, 0.975, 0.95) * skyDim, 0.25);
    }
  }

  float cloudAlpha = aCloud + shadowA * (1.0 - aCloud);
  float alpha = cloudAlpha + skyAlpha * (1.0 - cloudAlpha);
  if (alpha <= 0.002) discard;
  // MapLibre 알파 블렌딩([ONE, ONE_MINUS_SRC_ALPHA])이라 미리 곱해서 낸다. 그림자는 색 없이 알파만 더한다.
  // 하늘 구름은 구름 층 뒤에 깔린다(구름이 있으면 그 위를 덮지 않는다).
  vec3 premul = rgb * aCloud + skyRgb * skyAlpha * (1.0 - cloudAlpha);
  outColor = vec4(premul, alpha);
}
`;

type ShellMap = CloudLayerMap & {
  getZoom?: () => number;
  triggerRepaint?: () => void;
};

export class CloudShellLayer implements CustomLayerInterface {
  readonly id = CLOUD_SHELL_LAYER_ID;
  readonly type = "custom" as const;
  readonly renderingMode = "2d" as const;

  /** 텍스처를 끝내 못 받았을 때 알린다 — 평면 구름을 저줌까지 되살리는 데 쓴다 */
  onTextureFailed: (() => void) | null = null;

  private map: ShellMap | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private tex: WebGLTexture | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  private requestedFrame = -1;
  private pending: ImageBitmap | null = null;
  private uploaded = false;
  private disposed = false;

  private sunCache: { at: number; dir: [number, number, number] | null } = { at: -Infinity, dir: null };
  // render(매 프레임)에서 반복 할당하지 않도록 재사용하는 스크래치 버퍼
  private readonly invScratch = new Float64Array(16);
  private readonly invFloatScratch = new Float32Array(16);

  /** 지금 띄울 구름 프레임. 바뀌면 전 지구 원본을 다시 받는다(실패하면 다음 호출에 다시 시도한다) */
  setFrame(frameMs: number): void {
    if (frameMs === this.requestedFrame) return;
    this.requestedFrame = frameMs;
    void loadCloudShellTexture(frameMs).then((bitmap) => {
      // 원본 비트맵은 전 지구 캐시가 소유한다 — 여기서 닫지 않는다(평면 타일·스타일 재장착이 다시 쓴다)
      if (this.disposed || this.requestedFrame !== frameMs) return;
      if (!bitmap) {
        this.requestedFrame = -1;
        try {
          this.onTextureFailed?.();
        } catch {
          /* 정리 중 */
        }
        return;
      }
      // 이전 프레임 텍스처가 아직 안 올라갔으면 새것으로 바꾼다
      this.pending = bitmap;
      try {
        this.map?.triggerRepaint?.();
      } catch {
        /* 정리 중 */
      }
    });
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
    for (const name of [
      "u_inv_matrix",
      "u_sun",
      "u_cloud",
      "u_radius",
      "u_opacity",
      "u_night_dim",
      "u_shadow",
      "u_twilight",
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
    this.tex = gl.createTexture();
  }

  private uploadIfPending(gl: WebGL2RenderingContext): void {
    const bitmap = this.pending;
    if (!bitmap || !this.tex) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap as unknown as TexImageSource);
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

    const terrain = activeBasemapTone() === "light";
    const opacity = cloudShellOpacityFor(map.getZoom?.() ?? 0, terrain);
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
    gl.uniform1f(this.uniforms.u_night_dim ?? null, terrain ? CLOUD_SHELL_TERRAIN_NIGHT_DIM : CLOUD_SHELL_NIGHT_DIM);
    gl.uniform1f(this.uniforms.u_shadow ?? null, CLOUD_SHELL_SHADOW_ALPHA);
    gl.uniform1f(this.uniforms.u_twilight ?? null, terrain ? 0 : 1);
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
    layer.onTextureFailed = () => {
      try {
        setCloudShellActive(map, false);
        // 껍데기를 못 올렸으니 평면 구름이 저줌까지 전부 맡는다
        setCloudShellExpected(map, false, options.frameMs);
      } catch {
        /* 정리 중 */
      }
    };
    // 껍데기가 저줌을 맡을 예정이라고 먼저 알린다 — 평면 타일 소스가 줌 3.0부터만 요청된다
    setCloudShellExpected(map, true, options.frameMs);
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
  // 껍데기를 내리면 평면 구름 소스가 다시 줌 0부터 받게 표시만 지운다(평면 구름도 함께 내려가는 자리다)
  clearCloudShellExpected(map as unknown as CloudLayerMap);
}

export { CLOUD_LAYER_ID };
