/**
 * GPU 전용 모션 정책 — 「극도로 동적인 웹」 4대 기반 ①.
 *
 * ── 왜 ────────────────────────────────────────────────────────────
 * 브라우저가 매 프레임 다시 계산하지 않고 합성 레이어(GPU)에서만 처리하는
 * 속성은 `transform` 과 `opacity` 둘뿐이다. `top`·`left`·`width`·`height`·
 * `margin` 같은 속성을 애니메이션하면 매 프레임 레이아웃(reflow)을 다시 돌려
 * 60fps 가 깨진다 — 지구본 위 마커·패널이 많은 이 앱에서는 특히 치명적이다.
 *
 * 이 파일이 「무엇이 GPU 안전한 모션인가」의 단일 출처다.
 *  - 허용 속성/시간 토큰
 *  - 레이아웃 스래싱 위험 속성 분류·선언 감사(회귀 테스트용)
 *  - `ultraLite` · `prefers-reduced-motion` · `document.hidden` 을 합쳐
 *    모션을 끄거나 즉시 최종 상태로 줄이는 게이트 계산
 *
 * 새 애니메이션을 넣을 때는 `MOTION_TOKENS`의 시간을 쓰고 이 정책의
 * `classifyMotionProperty`가 `gpu-safe`로 판정하는 속성만 움직인다.
 */

import { loadPerfPrefs } from "@/lib/ultraLiteMode";
import { PERF_PREFS_CHANGED_EVENT } from "@/lib/perfPrefsEvent";

/* ── 허용 속성 ─────────────────────────────────────────────────── */

/** 합성 전용으로 움직여도 되는 속성 — 이 둘만 모션에 쓴다. */
export const GPU_MOTION_PROPERTIES = ["transform", "opacity"] as const;
export type GpuMotionProperty = (typeof GPU_MOTION_PROPERTIES)[number];

/**
 * 레이아웃을 다시 계산하게 만드는 속성(스래싱 위험).
 * 모션 금지 목록 — 값이 변하면 주변 요소의 배치까지 다시 계산된다.
 */
export const LAYOUT_THRASH_PROPERTIES = new Set<string>([
  "top",
  "left",
  "right",
  "bottom",
  "inset",
  "inset-block",
  "inset-inline",
  "width",
  "height",
  "min-width",
  "min-height",
  "max-width",
  "max-height",
  "margin",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "border-width",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "font-size",
  "line-height",
  "letter-spacing",
  "flex-basis",
  "flex-grow",
  "flex-shrink",
  "gap",
  "row-gap",
  "column-gap",
  "grid-template-columns",
  "grid-template-rows",
]);

/**
 * 레이아웃은 안 건드리지만 매 프레임 페인트(래스터)를 다시 하는 속성.
 * GPU 합성만으로는 안 되므로 모션에 쓰지 않는다(색 전환 정도의 짧은 상태 변화만 허용).
 */
export const PAINT_HEAVY_PROPERTIES = new Set<string>([
  "background",
  "background-color",
  "background-position",
  "background-size",
  "border-color",
  "border-radius",
  "box-shadow",
  "color",
  "fill",
  "stroke",
  "filter",
  "backdrop-filter",
  "clip-path",
  "text-shadow",
  "outline",
  "outline-color",
  "outline-width",
]);

export type MotionPropertyRisk = "gpu-safe" | "paint" | "layout" | "unknown";

function normalizeProperty(prop: string): string {
  return prop.trim().toLowerCase().replace(/_/g, "-");
}

/** 속성 하나를 모션 관점에서 분류한다. */
export function classifyMotionProperty(prop: string): MotionPropertyRisk {
  const p = normalizeProperty(prop);
  if (p === "transform" || p === "opacity") return "gpu-safe";
  if (LAYOUT_THRASH_PROPERTIES.has(p)) return "layout";
  if (PAINT_HEAVY_PROPERTIES.has(p)) return "paint";
  return "unknown";
}

/** 모션에 써도 되는(GPU 합성 전용) 속성인가. */
export function isGpuSafeMotionProperty(prop: string): boolean {
  return classifyMotionProperty(prop) === "gpu-safe";
}

/** 여러 속성 중 레이아웃 스래싱 위험만 골라낸다. */
export function findLayoutThrashingProperties(properties: readonly string[]): string[] {
  const out: string[] = [];
  for (const prop of properties) {
    if (classifyMotionProperty(prop) === "layout" && !out.includes(prop.trim())) out.push(prop.trim());
  }
  return out;
}

/** 여러 속성 중 GPU 안전이 아닌 것 전부(페인트·레이아웃·미분류). */
export function findNonGpuMotionProperties(properties: readonly string[]): string[] {
  const out: string[] = [];
  for (const prop of properties) {
    if (!isGpuSafeMotionProperty(prop) && !out.includes(prop.trim())) out.push(prop.trim());
  }
  return out;
}

/* ── 선언 감사 ─────────────────────────────────────────────────── */

export type MotionDeclarationViolation = {
  /** 위반이 나온 CSS 속성 이름 (transition · will-change · animation) */
  declaration: string;
  /** 모션에 쓰인 속성 */
  property: string;
  risk: MotionPropertyRisk;
  /** 원래 선언 문자열 */
  value: string;
};

const CONTAINS_KEYWORDS = new Set([
  "all",
  "none",
  "inherit",
  "initial",
  "unset",
  "revert",
  "revert-layer",
  "step-start",
  "step-end",
  "linear",
  "ease",
  "ease-in",
  "ease-out",
  "ease-in-out",
  "normal",
  "reverse",
  "alternate",
  "alternate-reverse",
  "forwards",
  "backwards",
  "both",
  "running",
  "paused",
  "infinite",
]);

function isTimingOrKeyword(token: string): boolean {
  const t = token.trim().toLowerCase();
  if (!t) return true;
  if (CONTAINS_KEYWORDS.has(t)) return true;
  // 시간·숫자·함수(cubic-bezier(...), steps(...), var(...))
  return /^[-+]?[\d.]+m?s$/.test(t) || /^[-+]?[\d.]+$/.test(t) || /^[a-z-]+\(/.test(t);
}

/** 괄호 안 쉼표(cubic-bezier(…))를 건드리지 않고 최상위 쉼표로만 나눈다. */
export function splitTopLevelCommas(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of value) {
    if (ch === "(") depth += 1;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

/** `transition: top 200ms ease, opacity 120ms` → ["top", "opacity"] */
export function transitionPropertiesFromShorthand(value: string): string[] {
  const out: string[] = [];
  for (const part of splitTopLevelCommas(value)) {
    // 단축형에서는 속성 이름이 시간·곡선 뒤에 올 수도 있다(transition: 200ms ease opacity)
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    const prop = tokens.find((t) => !isTimingOrKeyword(t));
    if (!prop) continue;
    out.push(prop);
  }
  return out;
}

/**
 * transition · transition-property · will-change · animation-name 선언을 감사한다.
 * 모션에 GPU 안전 속성만 쓰는지 확인하는 회귀 검사용.
 */
export function auditMotionDeclaration(
  declaration: string,
  value: string,
): MotionDeclarationViolation[] {
  const decl = normalizeProperty(declaration);
  const violations: MotionDeclarationViolation[] = [];
  const push = (property: string) => {
    const risk = classifyMotionProperty(property);
    if (risk === "gpu-safe") return;
    violations.push({ declaration: decl, property: property.trim(), risk, value });
  };

  if (decl === "transition") {
    for (const p of transitionPropertiesFromShorthand(value)) if (p !== "all") push(p);
  } else if (decl === "transition-property" || decl === "will-change") {
    for (const raw of splitTopLevelCommas(value)) {
      const p = raw.trim();
      if (!p || p === "all" || isTimingOrKeyword(p)) continue;
      push(p);
    }
  }
  return violations;
}

/* ── 모션 토큰 ─────────────────────────────────────────────────── */

/**
 * 모션 시간 토큰(ms). 시차 연출(0 → 120 → 240 → 360)과 같은 눈금을 쓴다.
 * 새 애니메이션에 임의의 ms를 적지 말고 여기서 고른다.
 */
export const MOTION_TOKENS = {
  /** 즉시 — 상태 전환 피드백 */
  instant: 0,
  /** 짧은 강조 */
  fast: 120,
  /** 표준 등장 */
  normal: 240,
  /** 시차 한 칸 · 확장 */
  slow: 360,
  /** 상태 문구 유지 */
  hold: 900,
  easing: {
    /** 빠르게 붙고 부드럽게 멈춤(기존 desk-card-arrival과 같은 곡선) */
    standard: "cubic-bezier(0.22, 0.8, 0.3, 1)",
    /** 등장 후 사라짐 */
    exit: "cubic-bezier(0.4, 0, 1, 1)",
  },
} as const;

/* ── 모션 게이트 ───────────────────────────────────────────────── */

export type MotionGateInput = {
  reducedMotion: boolean;
  ultraLite: boolean;
  hidden: boolean;
};

export type GpuMotionGate = {
  /** full = 모션 허용, off = 정적(애니메이션 0ms · 즉시 최종 상태) */
  tier: "full" | "off";
  reducedMotion: boolean;
  ultraLite: boolean;
  hidden: boolean;
  /** 애니메이션을 실제로 돌릴 수 있는가 */
  animationsEnabled: boolean;
  /** 지속시간 배율 — off면 0 */
  durationScale: 0 | 1;
  /** 꺼진 이유(디버그·데이터 속성용) */
  reason: "reduced-motion" | "ultra-lite" | "hidden-tab" | null;
};

/** 세 신호를 하나의 모션 게이트로 합친다. 하나라도 켜지면 정적(off). */
export function computeMotionGate(input: MotionGateInput): GpuMotionGate {
  const reason = input.reducedMotion
    ? "reduced-motion"
    : input.ultraLite
      ? "ultra-lite"
      : input.hidden
        ? "hidden-tab"
        : null;
  const enabled = reason === null;
  return {
    tier: enabled ? "full" : "off",
    reducedMotion: input.reducedMotion,
    ultraLite: input.ultraLite,
    hidden: input.hidden,
    animationsEnabled: enabled,
    durationScale: enabled ? 1 : 0,
    reason,
  };
}

/** 게이트를 적용한 실제 지속시간(ms) — off면 0(컷 전환). */
export function gateDuration(ms: number, gate: Pick<GpuMotionGate, "animationsEnabled">): number {
  if (!gate.animationsEnabled) return 0;
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

/** 게이트를 적용한 지연(ms). off면 모든 단계가 0ms에 도착한다. */
export function gateDelay(ms: number, gate: Pick<GpuMotionGate, "animationsEnabled">): number {
  return gateDuration(ms, gate);
}

/** transform/opacity만 담은 인라인 스타일 — GPU 합성 전용 보장. */
export function gpuMotionStyle(v: {
  x?: number;
  y?: number;
  scale?: number;
  opacity?: number;
}): { transform?: string; opacity?: number } {
  const parts: string[] = [];
  if (typeof v.x === "number" || typeof v.y === "number") {
    parts.push(`translate3d(${v.x ?? 0}px, ${v.y ?? 0}px, 0)`);
  }
  if (typeof v.scale === "number") parts.push(`scale(${v.scale})`);
  const style: { transform?: string; opacity?: number } = {};
  if (parts.length > 0) style.transform = parts.join(" ");
  if (typeof v.opacity === "number") style.opacity = v.opacity;
  return style;
}

/* ── ultraLite 저장값 실시간 감지 ──────────────────────────────── */

/** 저장된 ultraLite 설정 — SSR·차단 환경에선 false. */
export function readUltraLitePref(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return loadPerfPrefs().ultraLite;
  } catch {
    return false;
  }
}

/**
 * ultraLite 설정 변경 구독 — 같은 탭 이벤트(`PERF_PREFS_CHANGED_EVENT`)와
 * 다른 탭의 `storage` 이벤트를 모두 듣는다.
 */
export function subscribeUltraLitePref(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onStorage = (event: StorageEvent) => {
    if (event.key == null || event.key.startsWith("straitdesk-perf")) onChange();
  };
  window.addEventListener(PERF_PREFS_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(PERF_PREFS_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
