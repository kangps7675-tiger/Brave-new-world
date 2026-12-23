/**
 * 구름 레이어를 처음 방문자에게 자동으로 켜도 되는 기기인가.
 *
 * 구름은 해상도가 큰 래스터 타일이라 내장 그래픽(Intel UHD 620 같은)에서는 그래픽 메모리를
 * 많이 쓰고, 다른 레이어와 겹치면 WebGL 컨텍스트가 죽는다(2026-12-16 실제로 겪었다).
 * 그래서 사양이 되는 기기에서만 켠다. 사양이 모자라면 꺼 두고, 사용자는 레이어 패널에서 켤 수 있다.
 *
 * 저장된 레이어 설정이 있는 재방문자에게는 쓰지 않는다. 그 값이 항상 우선이다.
 */

import { detectGpuRenderer } from "@/lib/webglSupport";

export type CloudDeviceEnv = {
  /** navigator.hardwareConcurrency */
  cores: number | null;
  /** navigator.deviceMemory(GB, 브라우저가 8로 잘라서 준다) */
  memoryGb: number | null;
  /** WebGL 그래픽 카드 이름. 모르면 빈 문자열 */
  renderer: string;
};

/**
 * 내장·모바일·소프트웨어 렌더러. Intel Iris Xe와 UHD 7xx(데스크톱 12세대 이상)는 뺀다.
 * 이름은 "ANGLE (Intel, Intel(R) UHD Graphics 620 (0x…) Direct3D11 …)" 꼴로 온다.
 */
const WEAK_RENDERER_RE =
  /Intel\(R\) (?:UHD|HD) Graphics(?! ?7\d\d)|Mali|Adreno|PowerVR|SwiftShader|llvmpipe|Basic Render|Software/i;

export function isWeakGpuRenderer(renderer: string): boolean {
  return WEAK_RENDERER_RE.test(renderer ?? "");
}

/** 순수 판단 — 환경을 받아서 구름을 켜도 되는지 돌려준다 */
export function cloudsFitDevice(env: CloudDeviceEnv): boolean {
  if (env.cores != null && env.cores > 0 && env.cores <= 4) return false;
  if (env.memoryGb != null && env.memoryGb > 0 && env.memoryGb <= 4) return false;
  if (isWeakGpuRenderer(env.renderer)) return false;
  return true;
}

/** 브라우저에서 환경을 읽는다. 서버 렌더에서는 켜지 않는다 */
export function readCloudDeviceEnv(): CloudDeviceEnv | null {
  if (typeof navigator === "undefined") return null;
  const cores = navigator.hardwareConcurrency;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return {
    cores: typeof cores === "number" && Number.isFinite(cores) ? cores : null,
    memoryGb: typeof mem === "number" && Number.isFinite(mem) ? mem : null,
    renderer: "",
  };
}

let cachedExtrasFit: boolean | null = null;

/**
 * 별·은하수·행성, 야경 불빛, 폴리마켓 미리받기처럼 없어도 되는 장식과 선로딩을 켜도 되는 기기인가.
 * 구름과 같은 기준이다. 저장된 레이어 설정과 상관없이 매번 적용한다(2026-12-16, 내장 그래픽에서
 * 메모리가 모자라 WebGL 컨텍스트가 죽었다). 서버 렌더에서는 true를 돌려준다.
 */
export function deviceFitsExtras(): boolean {
  if (cachedExtrasFit != null) return cachedExtrasFit;
  const env = readCloudDeviceEnv();
  if (env == null) return true;
  cachedExtrasFit = cloudsFitDevice({ ...env, renderer: detectGpuRenderer() });
  return cachedExtrasFit;
}

/** 테스트 전용 */
export function __resetDeviceFitCache() {
  cachedExtrasFit = null;
}
