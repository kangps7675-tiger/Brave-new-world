/**
 * A4 원문 창(`OfficialRecordA4Modal`)이 닫힐 때 시그널 데스크 「국방부」 탭으로
 * 작은 공문 배지([공문])가 호(arc)를 그리며 날아가, 착지한 탭이 2~3회 반짝이는 모션.
 *
 * 지키는 것
 *  - 데스크톱 전용 — 폰(`isPhoneDevice`)에서는 조용히 생략한다(모바일은 시그널 데스크 자체가 없다).
 *  - `prefers-reduced-motion: reduce`·탭 숨김(`document.hidden`)이면 조용히 생략한다.
 *  - 날아가는 동안 움직이는 속성은 `transform`과 `opacity` 두 개뿐(WAAPI, 합성 레이어).
 *  - A4 ↔ 시그널 데스크는 `window` 커스텀 이벤트(`defense-doc-filed`) 한 줄로만 잇는다 —
 *    전역 상태·공용 컨텍스트 리렌더를 만들지 않는다.
 */

import { isPhoneDevice } from "@/hooks/usePhoneUi";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { z } from "@/lib/uiStack";

/** A4가 국방부 문서를 닫았다 — 시그널 데스크가 듣는다 */
export const DEFENSE_DOC_FILED_EVENT = "defense-doc-filed";

/** 시그널 서랍(=옛 시그널 데스크) 카테고리 탭/알약의 「국방부」 버튼 선택자 */
export const DEFENSE_TAB_SELECTOR = '[data-desk-cat-tab="defense"]';

/** 착지한 「국방부」 탭에 붙는 반짝임 클래스(globals.css의 defense-tab-pulse) */
export const DEFENSE_TAB_PULSE_CLASS = "defense-tab-pulse";

/** 비행 시간 — 0.45~0.55초 안(지시) */
export const DEFENSE_FLY_MS = 500;

/** 반짝임 지속 — 300ms 펄스 3회 + 여유 */
export const DEFENSE_TAB_PULSE_MS = 1_000;

/** 날아가는 작은 공문 배지 글자 */
export const DEFENSE_FLY_LABEL = { ko: "공문", en: "OFFICIAL" } as const;

export type DefenseDocFiledDetail = {
  docNumber?: string | null;
  sourceId?: string | null;
  /** A4 창이 떠 있던 자리 — 모달 중앙(뷰포트 px). 없으면 화면 가운데에서 출발 */
  from?: { x: number; y: number } | null;
};

export type DefenseDocFiledEnv = {
  phone?: boolean;
  reduced?: boolean;
  hidden?: boolean;
};

/** 착지 펄스를 켜고 끄는 데 쓰는 타이머 두 개 — 테스트에서 가짜 타이머를 넣는다 */
export type DefensePulseScheduler = {
  setTimeout: (fn: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
};

export type DefensePulseController = {
  /** 배지가 착지했다 — 탭을 켜고 DEFENSE_TAB_PULSE_MS 뒤 스스로 끈다(연속 착지면 시간을 다시 잰다) */
  land: () => void;
  cancel: () => void;
};

/** 「국방부」 탭 반짝임 상태 토글 — 켜짐 true → 펄스 시간 뒤 false */
export function pulseDefenseTabState(
  onChange: (pulsing: boolean) => void,
  scheduler: DefensePulseScheduler,
): DefensePulseController {
  let timer: number | null = null;
  return {
    land() {
      if (timer != null) scheduler.clearTimeout(timer);
      onChange(true);
      timer = scheduler.setTimeout(() => {
        timer = null;
        onChange(false);
      }, DEFENSE_TAB_PULSE_MS);
    },
    cancel() {
      if (timer != null) {
        scheduler.clearTimeout(timer);
        timer = null;
      }
    },
  };
}

/** 이 모션을 해도 되는가 — 데스크톱이고, 모션 줄이기·탭 숨김이 아닐 때만 */
export function defenseDocFiledMotionAllowed(env: DefenseDocFiledEnv = {}): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  const phone = env.phone ?? isPhoneDevice();
  const reduced = env.reduced ?? prefersReducedMotion();
  const hidden = env.hidden ?? Boolean(document.hidden);
  return !phone && !reduced && !hidden;
}

function isFinitePoint(point: { x: number; y: number } | null | undefined): point is { x: number; y: number } {
  return Boolean(point) && Number.isFinite(point!.x) && Number.isFinite(point!.y);
}

/** 지금 화면에 떠 있는 A4 원문 창의 중앙 — 닫기 직전에 재어 이벤트에 싣는다 */
function a4CenterOnScreen(): { x: number; y: number } | null {
  try {
    const el = document.querySelector<HTMLElement>("[data-official-record-a4]");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  } catch {
    return null;
  }
}

/**
 * A4가 닫혔다고 시그널 데스크에 알린다.
 * 모바일·모션 줄이기·탭 숨김에서는 아무 일도 일으키지 않고 false를 돌려준다(조용히 생략).
 */
export function emitDefenseDocFiledEvent(detail: DefenseDocFiledDetail = {}): boolean {
  if (typeof window === "undefined") return false;
  if (!defenseDocFiledMotionAllowed()) return false;
  const from = isFinitePoint(detail.from) ? detail.from : a4CenterOnScreen();
  const payload: DefenseDocFiledDetail = { ...detail, from: from ?? null };
  window.dispatchEvent(new CustomEvent<DefenseDocFiledDetail>(DEFENSE_DOC_FILED_EVENT, { detail: payload }));
  return true;
}

/* ── 호(arc) 궤적 · 키프레임 ──────────────────────────────────────────── */

export type DefenseFlyPoint = { x: number; y: number };

/**
 * 2차 베지어 호 위의 점(0≤t≤1). 직선 중간점보다 위로 한 번 솟았다가 내려앉는다 —
 * 곧은 선으로 가면 "누가 어디로 갔는지" 눈이 못 따라간다.
 */
export function defenseFlyArcPoint(from: DefenseFlyPoint, to: DefenseFlyPoint, t: number): DefenseFlyPoint {
  const u = 1 - t;
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const lift = Math.min(120, Math.max(36, distance * 0.22));
  const ctrlX = midX;
  const ctrlY = midY - lift;
  return {
    x: u * u * from.x + 2 * u * t * ctrlX + t * t * to.x,
    y: u * u * from.y + 2 * u * t * ctrlY + t * t * to.y,
  };
}

type DefenseFlyKeyframe = {
  offset: number;
  transform: string;
  opacity: number;
};

const FLY_STOPS: ReadonlyArray<{ t: number; scale: number; rotate: number; opacity: number }> = [
  { t: 0, scale: 1.12, rotate: -8, opacity: 0 },
  { t: 0.12, scale: 1, rotate: -4, opacity: 1 },
  { t: 0.36, scale: 0.95, rotate: 2, opacity: 1 },
  { t: 0.62, scale: 0.88, rotate: 6, opacity: 1 },
  { t: 0.84, scale: 0.78, rotate: 8, opacity: 0.9 },
  { t: 1, scale: 0.62, rotate: 6, opacity: 0 },
];

/**
 * GPU 합성 전용 키프레임 — 각 프레임에 `transform`과 `opacity`만 담는다.
 * (left/top/filter/box-shadow를 움직이면 매 프레임 레이아웃·페인트가 다시 돈다)
 */
export function defenseFlyKeyframes(from: DefenseFlyPoint, to: DefenseFlyPoint): DefenseFlyKeyframe[] {
  return FLY_STOPS.map((stop) => {
    const point = defenseFlyArcPoint(from, to, stop.t);
    const dx = point.x - from.x;
    const dy = point.y - from.y;
    return {
      offset: stop.t,
      transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${stop.scale}) rotate(${stop.rotate}deg)`,
      opacity: stop.opacity,
    };
  });
}

/* ── 비행 · 착지 ─────────────────────────────────────────────────────── */

/** 시그널 서랍 안의 「국방부」 탭/알약 버튼 — 보이고 자리가 잡혀 있을 때만 돌려준다 */
export function findDefenseTabButton(root: ParentNode | null): HTMLElement | null {
  if (!root) return null;
  try {
    // 2026-12-26: 국방부 탭이 우측 속보창에서 하단 시그널 서랍으로 옮겨져 바깥 상자 선택자를 걷어 냈다.
    const el = root.querySelector<HTMLElement>(DEFENSE_TAB_SELECTOR);
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return null;
    const style =
      typeof window !== "undefined" && typeof window.getComputedStyle === "function"
        ? window.getComputedStyle(el)
        : null;
    if (style && (style.display === "none" || style.visibility === "hidden")) return null;
    return el;
  } catch {
    return null;
  }
}

function makeFlyChip(en: boolean): HTMLElement {
  const chip = document.createElement("div");
  chip.setAttribute("aria-hidden", "true");
  chip.setAttribute("data-defense-doc-fly", "1");
  chip.textContent = en ? DEFENSE_FLY_LABEL.en : DEFENSE_FLY_LABEL.ko;
  // 다크 앰버 바탕 · 호박 글자 · 크림슨 테두리 — 양피지 A4 위에 얹혀도 읽히는 작은 공문 칩
  Object.assign(chip.style, {
    position: "fixed",
    left: "0px",
    top: "0px",
    zIndex: String(z("toast")),
    margin: "0",
    padding: "3px 7px",
    pointerEvents: "none",
    userSelect: "none",
    whiteSpace: "nowrap",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    fontSize: "11px",
    fontWeight: "700",
    lineHeight: "1",
    letterSpacing: "0.08em",
    color: "#fcd34d",
    backgroundColor: "#2a1c05",
    border: "1.5px solid #b91c1c",
    borderRadius: "2px",
    boxShadow: "0 6px 18px rgba(0, 0, 0, 0.55)",
    transformOrigin: "50% 50%",
    willChange: "transform, opacity",
  });
  return chip;
}

/**
 * 작은 공문 배지를 `from`(A4 모달 중앙)에서 `target`(국방부 탭 버튼)까지 호를 그리며 날린다.
 * 끝나면 배지를 지우고 `onLanded`(탭 반짝임)를 부른다.
 * 날릴 수 없으면(모션 줄이기·폰·숨김 탭·목적지 없음) false — 아무것도 하지 않는다.
 */
export function flyDefenseDocBadge(opts: {
  from?: DefenseFlyPoint | null;
  target: HTMLElement;
  en?: boolean;
  onLanded?: () => void;
}): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") return false;
  if (!defenseDocFiledMotionAllowed()) return false;
  const targetRect = opts.target.getBoundingClientRect();
  if (targetRect.width < 4 || targetRect.height < 4) return false;
  const to: DefenseFlyPoint = {
    x: targetRect.left + targetRect.width / 2,
    y: targetRect.top + targetRect.height / 2,
  };
  const viewportX = Number(window.innerWidth) || 0;
  const viewportY = Number(window.innerHeight) || 0;
  const from: DefenseFlyPoint = isFinitePoint(opts.from)
    ? opts.from
    : { x: viewportX / 2, y: viewportY / 2 };
  if (!isFinitePoint(from)) return false;

  const chip = makeFlyChip(Boolean(opts.en));
  const startFrame = defenseFlyKeyframes(from, to)[0]!;
  chip.style.left = `${from.x}px`;
  chip.style.top = `${from.y}px`;
  chip.style.transform = startFrame.transform;
  chip.style.opacity = String(startFrame.opacity);
  document.body.appendChild(chip);

  if (typeof (chip as HTMLElement & { animate?: unknown }).animate !== "function") {
    chip.remove();
    opts.onLanded?.();
    return false;
  }
  const anim = chip.animate(defenseFlyKeyframes(from, to) as Keyframe[], {
    duration: DEFENSE_FLY_MS,
    easing: "cubic-bezier(0.25, 0.6, 0.35, 1)",
    fill: "forwards",
  });
  const done = () => {
    chip.remove();
    opts.onLanded?.();
  };
  anim.addEventListener("finish", done, { once: true });
  anim.addEventListener("cancel", () => chip.remove(), { once: true });
  return true;
}

/** 이벤트를 받아 실제 모션 한 번을 돌린다 — 목적지(국방부 탭)가 없으면 false */
export function runDefenseDocFiledMotion(
  detail: DefenseDocFiledDetail | null | undefined,
  opts: { en?: boolean; onLanded?: () => void; root?: ParentNode | null } = {},
): boolean {
  const root = opts.root ?? (typeof document !== "undefined" ? document : null);
  const target = findDefenseTabButton(root);
  if (!target) return false;
  return flyDefenseDocBadge({ from: detail?.from ?? null, target, en: opts.en, onLanded: opts.onLanded });
}
