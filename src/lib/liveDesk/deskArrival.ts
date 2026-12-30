/**
 * 우측 「속보·시그널」 창 — 새 항목이 도착하면 짧게 깜빡인 뒤 내려앉는 2단계 모션 (2026-12-28,
 * 필성 지시 「우측에 신규 속보 뜨면 깜빡임후 적재 모션」).
 *
 * 지키는 것
 *  - 첫 마운트(초기 로드)에는 깜빡이지 않는다 — 처음 본 목록은 기준선으로만 기억한다.
 *    아직 불러오는 중(`loading`)이고 목록이 비어 있으면 기준선도 미룬다. 첫 목록이 도착했을 때가 기준선이다.
 *  - 탭 전환(속보 ↔ 시그널)에 기존 항목이 다시 깜빡이지 않는다 — 갈래마다 기준 집합을 따로 들고,
 *    탭을 옮기는 순간 그 갈래의 지금 목록은 모션 없이 기준선으로만 받는다.
 *  - 1단계 깜빡임(0 ~ 0.55초, 강조 펄스 2회) → 2단계 적재(0.55 ~ 0.85초, 위 -8px에서 제자리로).
 *    색은 cards: 속보 고긴급(확인 타격·동맹 조항 발동)은 크림슨 #ef4444, 일반 속보는 오렌지 #ff6a2b ·
 *    앰버 글로우 #f59e0b, 시그널은 시안 #38d6ff.
 *  - 한 갱신에 여러 건이 들어와도 모션은 최신 앞의 DESK_ARRIVAL_MAX건까지만, 55ms씩 차례로 붙는다.
 *    나머지는 기준선에만 넣고 조용히 지나간다.
 *  - 모션 줄이기(`prefers-reduced-motion: reduce`)는 globals.css가 이동·깜빡임을 끄고 정적 강조로 바꾼다.
 *
 * 화면(React) 없이 그대로 시험한다(`deskArrival.test.ts`).
 */

import type { DeskFeedKind } from "@/lib/liveDesk/deskKind";
import { takeFreshCardIds } from "@/lib/liveDesk/cardBlink";

/** 1단계 깜빡임 — 강조 펄스 2회 (0 ~ 0.55초) */
export const DESK_ARRIVAL_BLINK_MS = 550;
/** 2단계 적재 — 위(-8px)에서 제자리로 내려앉기 (0.55 ~ 0.85초) */
export const DESK_ARRIVAL_SETTLE_MS = 300;
/** 모션 전체 길이 — 이 뒤에는 클래스를 뗀다 */
export const DESK_ARRIVAL_TOTAL_MS = DESK_ARRIVAL_BLINK_MS + DESK_ARRIVAL_SETTLE_MS;
/** 타이머가 렌더·프레임 지연보다 먼저 끝나지 않게 두는 여유 */
export const DESK_ARRIVAL_HOLD_PAD_MS = 60;
/** 한 번에 새로 들어온 카드들을 차례로 내려앉히는 간격 */
export const DESK_ARRIVAL_STAGGER_MS = 55;
/** 한 갱신에서 모션을 붙이는 최대 건수 — 나머지는 기준선에만 넣는다 */
export const DESK_ARRIVAL_MAX = 6;

export type DeskArrivalTone = "urgent" | "flash" | "signal";

/** 카드가 CSS 변수(--desk-arrival-ink/glow/tint)로 넘기는 색 */
export const DESK_ARRIVAL_TONE: Record<DeskArrivalTone, { ink: string; glow: string; tint: string }> = {
  /** 속보 고긴급 — 크림슨 */
  urgent: { ink: "#ef4444", glow: "rgba(239,68,68,0.55)", tint: "rgba(239,68,68,0.16)" },
  /** 일반 속보 — 블룸버그 오렌지 테두리 · 앰버 글로우 */
  flash: { ink: "#ff6a2b", glow: "rgba(245,158,11,0.55)", tint: "rgba(245,158,11,0.14)" },
  /** 시그널 — 시안 */
  signal: { ink: "#38d6ff", glow: "rgba(56,214,255,0.5)", tint: "rgba(56,214,255,0.14)" },
};

/** 갈래와 긴급도에 따른 모션 색 — 시그널은 늘 시안, 속보는 고긴급만 크림슨 */
export function deskArrivalTone(kind: DeskFeedKind, urgent: boolean): DeskArrivalTone {
  if (kind === "signal") return "signal";
  return urgent ? "urgent" : "flash";
}

/** 모션 클래스를 이 id에 붙여 둘 시간 — 모션 길이 + 차례 지연 + 여유 */
export function deskArrivalHoldMs(delayMs: number = 0): number {
  return DESK_ARRIVAL_TOTAL_MS + Math.max(0, delayMs) + DESK_ARRIVAL_HOLD_PAD_MS;
}

export type DeskArrivalStep = {
  /** 이번에 모션을 붙일 id — 앞의 최대 max건 */
  fresh: string[];
  /** 다음 비교용 기준 집합 (새 id를 모두 더한 집합) */
  seen: Set<string>;
  /** 첫 기준선이었는가 */
  initial: boolean;
};

/**
 * 기준 집합과 지금 목록 id를 견줘 새 id만 골라 낸다.
 * `seen`이 null이면 첫 기준선이다 — fresh는 비고 지금 목록이 기준선이 된다.
 */
export function nextDeskArrival(
  seen: ReadonlySet<string> | null,
  ids: readonly string[],
  max: number = DESK_ARRIVAL_MAX,
): DeskArrivalStep {
  if (seen === null) return { fresh: [], seen: new Set(ids), initial: true };
  const next = new Set(seen);
  const all = takeFreshCardIds(next, ids);
  return { fresh: all.slice(0, Math.max(0, max)), seen: next, initial: false };
}

export type DeskArrivalObservation = {
  /** 이번에 모션을 붙일 화면의 id (최대 max건, 목록 순서) */
  fresh: string[];
  /** fresh와 같은 순서의 차례 지연(ms) */
  delays: number[];
  /** 모션 없이 기준선만 섰다(첫 로드·탭 전환·불러오는 중) */
  baseline: boolean;
  /** 보던 갈래가 바뀌었다 — 이전 갈래의 모션은 거둔다 */
  switched: boolean;
  /** 처음으로 이 갈래의 기준선이 섰다 — 첫 목록의 가벼운 낙하 페이드를 붙일 수 있다 */
  seeded: boolean;
};

export type DeskArrivalTracker = {
  observe: (
    kind: DeskFeedKind,
    ids: readonly string[],
    opts?: { loading?: boolean; visible?: ReadonlySet<string>; max?: number },
  ) => DeskArrivalObservation;
  reset: () => void;
};

/**
 * 갈래별 기준 집합을 들고 새 id를 판정한다.
 * `visible`을 주면 그중 지금 화면에 그려지는 카드만 fresh로 돌려준다 — 카테고리 칩으로 가려진
 * 카드는 기준선에만 남기고, 나중에 칩을 바꿨을 때 뒤늦게 깜빡이지 않는다.
 */
export function createDeskArrivalTracker(): DeskArrivalTracker {
  const seen: Partial<Record<DeskFeedKind, Set<string>>> = {};
  let active: DeskFeedKind | null = null;

  return {
    observe(kind, ids, opts = {}) {
      const max = opts.max ?? DESK_ARRIVAL_MAX;
      const loading = Boolean(opts.loading);
      const firstEver = active === null;
      const switched = !firstEver && active !== kind;
      active = kind;

      if (switched) {
        // 탭 전환 — 그 갈래에서 안 보는 동안 들어온 것까지 기준선에만 넣는다(전환 순간에 깜빡이지 않는다)
        if (ids.length > 0 || !loading) seen[kind] = new Set(ids);
        return { fresh: [], delays: [], baseline: true, switched: true, seeded: false };
      }

      const prev = seen[kind];
      if (prev === undefined) {
        // 아직 불러오는 중이고 비어 있으면 기준선을 미룬다 — 첫 목록이 도착했을 때가 초기 로드다
        if (ids.length === 0 && loading) {
          return { fresh: [], delays: [], baseline: true, switched: false, seeded: false };
        }
        seen[kind] = new Set(ids);
        return { fresh: [], delays: [], baseline: true, switched: false, seeded: true };
      }

      const step = nextDeskArrival(prev, ids, max);
      seen[kind] = step.seen;
      if (step.fresh.length === 0) {
        return { fresh: [], delays: [], baseline: false, switched: false, seeded: false };
      }
      const visible = opts.visible;
      const shown = visible ? step.fresh.filter((id) => visible.has(id)) : step.fresh;
      return {
        fresh: shown,
        delays: shown.map((_, i) => i * DESK_ARRIVAL_STAGGER_MS),
        baseline: false,
        switched: false,
        seeded: false,
      };
    },
    reset() {
      delete seen.flash;
      delete seen.signal;
      active = null;
    },
  };
}

export type DeskArrivalScheduler = {
  setTimeout: (fn: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
};

export type DeskArrivalQueue = {
  /** 새 카드들에 모션을 걸고, 모션 길이 + 차례 지연이 지나면 스스로 뗀다 */
  start: (ids: readonly string[], delays?: readonly number[]) => void;
  /** 탭 전환 — 걸어 둔 타이머를 모두 거두고 붙어 있던 모션을 뗀다 */
  clear: () => void;
  /** 언마운트 — 타이머만 거둔다 */
  dispose: () => void;
  activeIds: () => string[];
};

/**
 * 모션 클래스가 붙은 카드 id와 타이머를 들고 있는 작은 큐.
 * 붙일 때마다 `onChange`로 지금 모션 중인 id→지연(ms) 표를 넘기고, 타이머가 끝나면 빼고 다시 넘긴다.
 */
export function createDeskArrivalQueue(
  onChange: (active: ReadonlyMap<string, number>) => void,
  scheduler: DeskArrivalScheduler,
): DeskArrivalQueue {
  const timers = new Map<string, number>();
  let active = new Map<string, number>();

  const emit = () => onChange(new Map(active));

  return {
    start(ids, delays = []) {
      if (ids.length === 0) return;
      ids.forEach((id, i) => {
        const delay = delays[i] ?? i * DESK_ARRIVAL_STAGGER_MS;
        const prev = timers.get(id);
        if (prev !== undefined) scheduler.clearTimeout(prev);
        active.set(id, delay);
        timers.set(
          id,
          scheduler.setTimeout(() => {
            timers.delete(id);
            if (active.delete(id)) emit();
          }, deskArrivalHoldMs(delay)),
        );
      });
      emit();
    },
    clear() {
      for (const timer of timers.values()) scheduler.clearTimeout(timer);
      timers.clear();
      if (active.size > 0) {
        active = new Map();
        emit();
      }
    },
    dispose() {
      for (const timer of timers.values()) scheduler.clearTimeout(timer);
      timers.clear();
      active = new Map();
    },
    activeIds() {
      return [...active.keys()];
    },
  };
}
