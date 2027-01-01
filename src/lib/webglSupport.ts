/**
 * WebGL 지원 감지 (P0-1).
 *
 * `maplibre-gl` v5는 **WebGL2를 요구**한다. WebGL2가 없으면 지도는 아예 렌더되지
 * 않는데, 지금까지 앱은 그 사실을 사용자에게 알리지 않고 검은 화면만 보여줬다.
 * (`GlobeLoadingScreen`도 `if (!gl) return;` 으로 조용히 빠져나갔다.)
 *
 * 이 모듈은 실제 컨텍스트를 만들어 보고 결과를 캐시한다.
 * 컨텍스트 생성은 비싸고, 만든 즉시 `WEBGL_lose_context`로 반납해야 GPU 메모리를
 * 붙잡지 않는다.
 *
 * 2026-12-29: 내장 그래픽(Intel UHD 620)에서 GPU가 잠깐 멈추거나 바쁠 때 첫 시도 한 번이
 * 실패하면, 브라우저는 멀쩡한데도 불가 창이 떴다(chrome://gpu는 WebGL 정상).
 * 그래서 WebGL2 성공만 끝까지 캐시하고, 실패는 `FAILED_PROBE_TTL_MS` 동안만 기억한다.
 * 부트는 `resolveWebglSupport()`로 몇 초 간격을 두고 다시 시도한 뒤에만 불가로 판정한다.
 */

export type WebglSupport =
  /** maplibre-gl v5 정상 동작 */
  | "webgl2"
  /** WebGL1만 — 로딩 셰이더는 되지만 지도는 불가 */
  | "webgl1"
  /** WebGL 자체 불가 (정책 차단·구형 브라우저·GPU 블랙리스트) */
  | "none";

let cached: WebglSupport | null = null;
/** cached를 정한 시각(ms). 실패 결과의 유효 시간을 재는 데만 쓴다 */
let cachedAt = 0;

/**
 * 실패(webgl1·none) 결과를 기억하는 시간. 이 시간이 지나면 다시 컨텍스트를 만들어 본다.
 * 0이면 매번 새로 만드는데, `detectGpuRenderer` 같은 동기 호출이 여러 곳이라 짧게 둔다.
 */
export const FAILED_PROBE_TTL_MS = 5_000;

/**
 * 부트 판정에서 첫 시도가 WebGL2를 못 열었을 때 다시 시도하기 전 기다리는 시간.
 * 합계 약 4.3초 — GPU 프로세스가 다시 뜨는 데 걸리는 시간을 넉넉히 덮는다. 실측값은 아니다.
 */
export const WEBGL_PROBE_RETRY_DELAYS_MS: readonly number[] = [300, 1_000, 3_000];
/** probe가 만든 컨텍스트에서 읽은 그래픽 카드 이름. 못 읽으면 빈 문자열 */
let cachedRenderer = "";

/** 컨텍스트에서 그래픽 카드 이름을 읽는다. 브라우저가 막아 두었으면 빈 문자열 */
function readRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    if (!ext) return "";
    const value = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
}

/** 만든 컨텍스트를 즉시 반납 — GPU 메모리 점유 방지 */
export function releaseWebglContext(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null,
) {
  if (!gl) return;
  try {
    const ext = gl.getExtension("WEBGL_lose_context");
    ext?.loseContext();
  } catch {
    /* 확장 미지원 브라우저 — 무시 */
  }
}

function probe(): WebglSupport {
  if (typeof document === "undefined") return "none";

  let canvas: HTMLCanvasElement;
  try {
    canvas = document.createElement("canvas");
  } catch {
    return "none";
  }

  // 실제 렌더가 아니라 생성 가능 여부만 본다 — 옵션은 최소로.
  const attrs: WebGLContextAttributes = {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    failIfMajorPerformanceCaveat: false,
  };

  try {
    const gl2 = canvas.getContext("webgl2", attrs) as WebGL2RenderingContext | null;
    if (gl2) {
      cachedRenderer = readRenderer(gl2);
      releaseWebglContext(gl2);
      return "webgl2";
    }
  } catch {
    /* fallthrough */
  }

  try {
    const gl1 = (canvas.getContext("webgl", attrs) ||
      canvas.getContext("experimental-webgl", attrs)) as WebGLRenderingContext | null;
    if (gl1) {
      cachedRenderer = readRenderer(gl1);
      releaseWebglContext(gl1);
      return "webgl1";
    }
  } catch {
    /* fallthrough */
  }

  return "none";
}

function nowMs(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function remember(result: WebglSupport) {
  cached = result;
  cachedAt = nowMs();
}

/** 캐시한 결과를 아직 믿어도 되는가. WebGL2 성공은 끝까지, 실패는 잠깐만 */
function cacheFresh(): boolean {
  if (cached == null) return false;
  if (cached === "webgl2") return true;
  return nowMs() - cachedAt < FAILED_PROBE_TTL_MS;
}

/**
 * 캐시된 감지 결과(동기). 실패 결과는 `FAILED_PROBE_TTL_MS`가 지나면 다시 재 본다.
 * 지도를 띄울지 말지는 이 값 하나로 정하지 말고 `resolveWebglSupport()`를 쓴다.
 */
export function detectWebglSupport(): WebglSupport {
  if (cacheFresh()) return cached as WebglSupport;
  remember(probe());
  return cached as WebglSupport;
}

/** 여러 번 재 본 결과 중 가장 나은 것 */
function better(a: WebglSupport, b: WebglSupport): WebglSupport {
  const rank: Record<WebglSupport, number> = { none: 0, webgl1: 1, webgl2: 2 };
  return rank[b] > rank[a] ? b : a;
}

export type ResolveWebglOptions = {
  /** 시도 사이 대기(ms). 길이가 곧 재시도 횟수다 */
  delaysMs?: readonly number[];
  /** 테스트용 — 실제 컨텍스트 생성 대신 쓸 함수 */
  probe?: () => WebglSupport;
  /** 테스트용 — 대기 함수 */
  wait?: (ms: number) => Promise<void>;
  /** 중간에 그만둘지(컴포넌트가 내려갔을 때) */
  isCancelled?: () => boolean;
  /**
   * 캐시된 WebGL2 성공을 믿지 않고 지금 새로 만들어 본다.
   * 쓰던 지도가 컨텍스트를 잃은 뒤, 새로 열어도 되는지 확인할 때 쓴다.
   */
  fresh?: boolean;
};

function defaultWait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 부트 판정용. WebGL2가 열리면 바로 끝내고, 못 열면 `delaysMs` 간격으로 다시 시도한다.
 * 모두 실패했을 때만 그중 가장 나은 결과(webgl1 또는 none)를 돌려준다.
 * 진짜로 WebGL2가 없는 브라우저는 몇 초 늦게 같은 불가 창을 본다.
 */
export async function resolveWebglSupport(options: ResolveWebglOptions = {}): Promise<WebglSupport> {
  const delays = options.delaysMs ?? WEBGL_PROBE_RETRY_DELAYS_MS;
  const run = options.probe ?? probe;
  const wait = options.wait ?? defaultWait;

  // 이미 WebGL2를 확인했으면 다시 만들지 않는다
  if (cached === "webgl2" && !options.fresh) return cached;

  let best = run();
  remember(best);
  if (best === "webgl2") return best;

  for (const ms of delays) {
    await wait(ms);
    if (options.isCancelled?.()) return best;
    const next = run();
    remember(next);
    if (next === "webgl2") return next;
    best = better(best, next);
  }
  return best;
}

/** 그래픽 카드 이름(예: "ANGLE (Intel, Intel(R) UHD Graphics 620 …)"). 알 수 없으면 빈 문자열 */
export function detectGpuRenderer(): string {
  detectWebglSupport();
  return cachedRenderer;
}

/** 지도(maplibre-gl v5) 렌더 가능 여부 */
export function canRenderMap(): boolean {
  return detectWebglSupport() === "webgl2";
}

/** 로딩 셰이더(WebGL1) 렌더 가능 여부 */
export function canRenderLoadingShader(): boolean {
  const s = detectWebglSupport();
  return s === "webgl2" || s === "webgl1";
}

/** 테스트 전용 — 캐시 초기화 */
export function __resetWebglSupportCache() {
  cached = null;
  cachedAt = 0;
  cachedRenderer = "";
}
