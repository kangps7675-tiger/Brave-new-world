/**
 * 새 속보가 도착하면 화면 상단 중앙에서 우측 「속보」 창 머리말(닫혀 있으면 「속보」 여는 단추)까지
 * 작은 속보 칩이 날아가 안착하는 모션 (2026-12-26, 필성 지시 「그 새로운 속보가 뜨면 속보창으로
 * 상단중앙에서 날아가는 효과까지」).
 *
 * 지키는 것 (defenseDocFiled.ts와 같은 규칙)
 *  - 첫 스냅샷(초기 로드)은 기준선으로만 기억한다 — `nextFlashArrivalState`가 fresh 0을 돌려준다.
 *  - 데스크톱 전용 — 폰(`isPhoneDevice`)에서는 조용히 생략한다.
 *  - `prefers-reduced-motion: reduce`·탭 숨김(`document.hidden`)이면 조용히 생략한다.
 *  - 움직이는 속성은 `transform`·`opacity` 두 개뿐(WAAPI, 합성 레이어) — 레이아웃·페인트 없음.
 *  - 속보가 올 때마다 한 건에 칩 하나가 난다(2027-01-02 필성 지시 「속보 올 때마다로 바꾸자」). 한꺼번에 여러 건이
 *    들어오면 `FLASH_ARRIVAL_STAGGER_MS` 간격으로 차례로 날리고, 한 묶음에서 `FLASH_ARRIVAL_MAX_PER_BATCH`건까지만 날린다.
 *  - 도착 지점은 `data-` 선택자 두 개로만 찾는다 — 열림: `[data-live-flash-desk] [data-flash-desk-header]`,
 *    닫힘: `[data-desk-inbox-toggle]`.
 */

import { isPhoneDevice } from "@/hooks/usePhoneUi";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { z } from "@/lib/uiStack";

/** 새 속보가 도착했다 — GlobeDashboard가 보내고 FlashArrivalWatcher가 듣는다 */
export const FLASH_ARRIVAL_EVENT = "flash-arrival";

/** 열린 속보 창의 머리말 */
export const FLASH_DESK_HEADER_SELECTOR = "[data-live-flash-desk] [data-flash-desk-header]";
/** 닫힌 속보 창을 다시 여는 우측 단추 (DeskInboxToggle) */
export const FLASH_DESK_TOGGLE_SELECTOR = "[data-desk-inbox-toggle]";

/** 안착한 도착 지점에 붙는 반짝임 클래스(globals.css의 flash-desk-pulse) */
export const FLASH_ARRIVAL_PULSE_CLASS = "flash-desk-pulse";

/** 비행 시간 — 0.45~0.6초 안 */
export const FLASH_ARRIVAL_FLY_MS = 520;
/** 안착 반짝임 지속 */
export const FLASH_ARRIVAL_PULSE_MS = 720;
/** 한꺼번에 여러 건이 들어오면 이 간격으로 차례로 날린다 */
export const FLASH_ARRIVAL_STAGGER_MS = 180;
/** 한 묶음에서 날리는 칩의 상한 — 넘는 건은 조용히 지나간다(화면이 칩으로 덮이지 않게) */
export const FLASH_ARRIVAL_MAX_PER_BATCH = 6;

/** 날아가는 작은 칩 글자 */
export const FLASH_ARRIVAL_LABEL = { ko: "새 속보", en: "NEW FLASH" } as const;

/** 날아가는 칩 색 — 레드(2026-12-26 지시 「레드」: 강렬한 속보 빨간 톤, 테두리·발광·점 포함) */
export const FLASH_ARRIVAL_CHIP_COLORS = {
  background: "#b91c1c",
  backgroundTop: "#dc2626",
  backgroundBottom: "#991b1b",
  border: "#fca5a5",
  text: "#fff1f2",
  glow: "rgba(239,68,68,0.85)",
  dot: "#ffffff",
  dotGlow: "#fecaca",
} as const;

export type FlashArrivalPoint = { x: number; y: number };

export type FlashArrivalDetail = {
  /** 이번에 새로 들어온 속보 수 */
  count?: number;
  /** 대표 제목(이미 번역된 것만 — 여기서 번역하지 않는다) */
  title?: string | null;
  /** 출발점을 직접 지정할 때(테스트·상단 배너 위치) */
  from?: FlashArrivalPoint | null;
};

export type FlashArrivalEnv = {
  phone?: boolean;
  reduced?: boolean;
  hidden?: boolean;
};

export type FlashArrivalTargetKind = "header" | "toggle";

/* ── 새 속보 판별 (순수) ───────────────────────────────────────────────── */

export type FlashArrivalState = {
  /** 이번 변경에서 새로 들어온 id — 많아도 날아가는 칩은 한 개다 */
  fresh: string[];
  /** 다음 비교용 기준 집합 */
  seen: Set<string>;
  /** 첫 스냅샷이었는가 — 첫 스냅샷은 기준선으로만 기억하고 날리지 않는다 */
  initial: boolean;
};

/**
 * 이전에 본 id 집합과 지금 목록을 견줘 새 id만 골라 낸다.
 * `seen`이 null이면 첫 스냅샷이다 — fresh는 비어 있고 지금 목록이 기준선이 된다.
 */
export function nextFlashArrivalState(
  seen: ReadonlySet<string> | null,
  ids: readonly string[],
): FlashArrivalState {
  const next = new Set(seen ?? []);
  const fresh: string[] = [];
  for (const id of ids) {
    if (!next.has(id)) {
      next.add(id);
      fresh.push(id);
    }
  }
  if (seen === null) return { fresh: [], seen: next, initial: true };
  return { fresh, seen: next, initial: false };
}

/* ── 가능 여부 ─────────────────────────────────────────────────────────── */

/** 이 모션을 해도 되는가 — 데스크톱이고, 모션 줄이기·탭 숨김이 아닐 때만 */
export function flashArrivalMotionAllowed(env: FlashArrivalEnv = {}): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  const phone = env.phone ?? isPhoneDevice();
  const reduced = env.reduced ?? prefersReducedMotion();
  const hidden = env.hidden ?? Boolean(document.hidden);
  return !phone && !reduced && !hidden;
}

/* ── 궤적 · 키프레임 (순수) ───────────────────────────────────────────── */

/** 2차 베지어 호 위의 점 — 중간에 살짝 솟았다가 목적지로 내려앉는다 */
export function flashArrivalArcPoint(
  from: FlashArrivalPoint,
  to: FlashArrivalPoint,
  t: number,
): FlashArrivalPoint {
  const u = 1 - t;
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const lift = Math.min(110, Math.max(28, distance * 0.18));
  const ctrlX = midX;
  const ctrlY = midY - lift;
  return {
    x: u * u * from.x + 2 * u * t * ctrlX + t * t * to.x,
    y: u * u * from.y + 2 * u * t * ctrlY + t * t * to.y,
  };
}

export type FlashArrivalKeyframe = {
  offset: number;
  transform: string;
  opacity: number;
};

const FLY_STOPS: ReadonlyArray<{ t: number; scale: number; rotate: number; opacity: number }> = [
  { t: 0, scale: 1.1, rotate: 4, opacity: 0 },
  { t: 0.14, scale: 1, rotate: 1, opacity: 1 },
  { t: 0.4, scale: 0.96, rotate: -3, opacity: 1 },
  { t: 0.68, scale: 0.9, rotate: -5, opacity: 1 },
  { t: 0.86, scale: 0.82, rotate: -2, opacity: 0.95 },
  { t: 1, scale: 0.66, rotate: 0, opacity: 0 },
];

/** GPU 합성 전용 키프레임 — 각 프레임에 `transform`과 `opacity`만 담는다 */
export function flashArrivalKeyframes(
  from: FlashArrivalPoint,
  to: FlashArrivalPoint,
): FlashArrivalKeyframe[] {
  return FLY_STOPS.map((stop) => {
    const point = flashArrivalArcPoint(from, to, stop.t);
    const dx = point.x - from.x;
    const dy = point.y - from.y;
    return {
      offset: stop.t,
      transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${stop.scale}) rotate(${stop.rotate}deg)`,
      opacity: stop.opacity,
    };
  });
}

/** 상단 중앙 출발점 — 뷰포트 위쪽 가운데 */
export function flashArrivalStartPoint(viewportW: number, viewportH: number): FlashArrivalPoint {
  const x = (Number.isFinite(viewportW) ? viewportW : 0) / 2;
  const rawY = (Number.isFinite(viewportH) ? viewportH : 0) * 0.075;
  return { x, y: Math.max(44, Math.min(120, rawY)) };
}

/* ── 도착 지점 찾기 ────────────────────────────────────────────────────── */

function visibleBox(el: Element | null): DOMRect | null {
  if (!el) return null;
  try {
    const rect = (el as HTMLElement).getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return null;
    const style =
      typeof window !== "undefined" && typeof window.getComputedStyle === "function"
        ? window.getComputedStyle(el as HTMLElement)
        : null;
    if (style && (style.display === "none" || style.visibility === "hidden")) return null;
    return rect;
  } catch {
    return null;
  }
}

/** 열린 속보 창 머리말을 먼저, 없으면 닫힌 창을 여는 우측 단추를 돌려준다 */
export function findFlashArrivalTarget(
  root: ParentNode | null,
): { el: HTMLElement; kind: FlashArrivalTargetKind; rect: DOMRect } | null {
  if (!root) return null;
  try {
    const header = root.querySelector<HTMLElement>(FLASH_DESK_HEADER_SELECTOR);
    const headerBox = visibleBox(header);
    if (header && headerBox) return { el: header, kind: "header", rect: headerBox };
    const toggle = root.querySelector<HTMLElement>(FLASH_DESK_TOGGLE_SELECTOR);
    const toggleBox = visibleBox(toggle);
    if (toggle && toggleBox) return { el: toggle, kind: "toggle", rect: toggleBox };
    return null;
  } catch {
    return null;
  }
}

/* ── 비행 · 착지 ───────────────────────────────────────────────────────── */

/** 예전 쿨다운 상태를 비우던 자리 — 쿨다운이 없어져 할 일이 없다(테스트 호환용) */
export function __resetFlashArrivalFlightForTests(): void {
  /* 상태 없음 */
}

function makeFlashChip(en: boolean): HTMLElement {
  const chip = document.createElement("div");
  chip.setAttribute("aria-hidden", "true");
  chip.setAttribute("data-flash-arrival-fly", "1");
  const label = en ? FLASH_ARRIVAL_LABEL.en : FLASH_ARRIVAL_LABEL.ko;
  const c = FLASH_ARRIVAL_CHIP_COLORS;
  // 레드 속보 칩 — 빨간 발광 점 + 빨간 그라데이션 바탕 + 밝은 빨강 테두리·발광
  chip.innerHTML = `<span aria-hidden="true" data-flash-arrival-dot="1" style="display:inline-block;width:7px;height:7px;margin-right:5px;border-radius:50%;background:${c.dot};box-shadow:0 0 6px 1px ${c.dotGlow};vertical-align:middle"></span>${label}`;
  Object.assign(chip.style, {
    position: "fixed",
    left: "0px",
    top: "0px",
    zIndex: String(z("toast")),
    margin: "0",
    padding: "3px 8px",
    pointerEvents: "none",
    userSelect: "none",
    whiteSpace: "nowrap",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    fontSize: "11px",
    fontWeight: "700",
    lineHeight: "1",
    letterSpacing: "0.08em",
    color: c.text,
    backgroundColor: c.background,
    backgroundImage: `linear-gradient(180deg, ${c.backgroundTop} 0%, ${c.backgroundBottom} 100%)`,
    border: `1.5px solid ${c.border}`,
    borderRadius: "2px",
    boxShadow: `0 0 0 1px rgba(239,68,68,0.55), 0 0 16px ${c.glow}, 0 6px 18px rgba(0, 0, 0, 0.55)`,
    textShadow: `0 0 8px ${c.dotGlow}`,
    transformOrigin: "50% 50%",
    willChange: "transform, opacity",
  });
  return chip;
}

function pulseFlashTarget(target: HTMLElement): void {
  try {
    if (!target.classList) return;
    target.classList.add(FLASH_ARRIVAL_PULSE_CLASS);
    window.setTimeout(() => target.classList.remove(FLASH_ARRIVAL_PULSE_CLASS), FLASH_ARRIVAL_PULSE_MS);
  } catch {
    /* 펄스는 덤이다 — 실패해도 모션은 끝났다 */
  }
}

/**
 * 작은 속보 칩을 상단 중앙(또는 주어진 `from`)에서 `target`까지 호를 그리며 날린다.
 * 날릴 수 없으면(모션 줄이기·폰·숨김 탭·목적지 없음) false — 아무것도 하지 않는다.
 */
export function flyFlashArrivalChip(opts: {
  from?: FlashArrivalPoint | null;
  target: HTMLElement;
  en?: boolean;
  onLanded?: () => void;
}): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") return false;
  if (!flashArrivalMotionAllowed()) return false;
  const targetRect = visibleBox(opts.target);
  if (!targetRect) return false;
  const to: FlashArrivalPoint = {
    x: targetRect.left + targetRect.width / 2,
    y: targetRect.top + targetRect.height / 2,
  };
  const viewportX = Number(window.innerWidth) || 0;
  const viewportY = Number(window.innerHeight) || 0;
  const from: FlashArrivalPoint =
    opts.from && Number.isFinite(opts.from.x) && Number.isFinite(opts.from.y)
      ? opts.from
      : flashArrivalStartPoint(viewportX, viewportY);
  if (!Number.isFinite(from.x) || !Number.isFinite(from.y)) return false;

  const chip = makeFlashChip(Boolean(opts.en));
  const startFrame = flashArrivalKeyframes(from, to)[0]!;
  chip.style.left = `${from.x}px`;
  chip.style.top = `${from.y}px`;
  chip.style.transform = startFrame.transform;
  chip.style.opacity = String(startFrame.opacity);
  document.body.appendChild(chip);

  if (typeof (chip as HTMLElement & { animate?: unknown }).animate !== "function") {
    chip.remove();
    pulseFlashTarget(opts.target);
    opts.onLanded?.();
    return false;
  }
  const anim = chip.animate(flashArrivalKeyframes(from, to) as Keyframe[], {
    duration: FLASH_ARRIVAL_FLY_MS,
    easing: "cubic-bezier(0.25, 0.6, 0.35, 1)",
    fill: "forwards",
  });
  anim.addEventListener(
    "finish",
    () => {
      chip.remove();
      pulseFlashTarget(opts.target);
      opts.onLanded?.();
    },
    { once: true },
  );
  anim.addEventListener("cancel", () => chip.remove(), { once: true });
  return true;
}

/**
 * 새 속보 도착 모션 한 번 — 도착 지점을 찾고 칩 하나를 날린다.
 * 쿨다운은 없다. 연달아 들어오는 건 차례는 `emitFlashArrivalEvents`가 시차로 맞춘다.
 */
export function runFlashArrivalFlight(
  opts: {
    en?: boolean;
    root?: ParentNode | null;
    /** 예전 쿨다운 계산용 — 지금은 쓰지 않는다(호출부 호환) */
    now?: number;
    detail?: FlashArrivalDetail | null;
    onLanded?: (target: { el: HTMLElement; kind: FlashArrivalTargetKind }) => void;
  } = {},
): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (!flashArrivalMotionAllowed()) return false;
  const root = opts.root ?? document;
  const target = findFlashArrivalTarget(root);
  if (!target) return false;
  const ok = flyFlashArrivalChip({
    from: opts.detail?.from ?? null,
    target: target.el,
    en: opts.en,
    onLanded: () => opts.onLanded?.({ el: target.el, kind: target.kind }),
  });
  return ok;
}

/**
 * 새 속보가 도착했다고 알린다. 모바일·모션 줄이기·탭 숨김에서는 아무 일도 일으키지 않고
 * false를 돌려준다(조용히 생략). 첫 스냅샷은 부르는 쪽(`nextFlashArrivalState`)이 거른다.
 */
export function emitFlashArrivalEvent(detail: FlashArrivalDetail = {}): boolean {
  if (typeof window === "undefined") return false;
  if (!flashArrivalMotionAllowed()) return false;
  window.dispatchEvent(new CustomEvent<FlashArrivalDetail>(FLASH_ARRIVAL_EVENT, { detail }));
  return true;
}

/**
 * 새 속보 여러 건이 들어왔을 때 건마다 칩 하나씩 시차를 두고 날린다.
 * 상한(`FLASH_ARRIVAL_MAX_PER_BATCH`)을 넘는 건은 날리지 않는다. 날리기로 한 건수를 돌려준다.
 */
export function emitFlashArrivalEvents(titles: ReadonlyArray<string | null | undefined>): number {
  if (typeof window === "undefined") return 0;
  if (!flashArrivalMotionAllowed()) return 0;
  const n = Math.min(titles.length, FLASH_ARRIVAL_MAX_PER_BATCH);
  for (let i = 0; i < n; i += 1) {
    const title = titles[i] ?? null;
    if (i === 0) emitFlashArrivalEvent({ count: 1, title });
    else window.setTimeout(() => void emitFlashArrivalEvent({ count: 1, title }), i * FLASH_ARRIVAL_STAGGER_MS);
  }
  return n;
}
