/**
 * 시차 연출 컨트롤러(Choreography) — 「극도로 동적인 웹」 4대 기반 ④.
 *
 * ── 무엇 ───────────────────────────────────────────────────────────
 * 사건이 터졌을 때 네 단계를 한꺼번에 그리지 않고 시차를 두고 드러낸다.
 *
 *   0ms   focus   — 포커스 테두리·살짝 줌
 *   120ms beam    — 발광선/아크
 *   240ms chip    — 배지·시세 칩(콜아웃)
 *   360ms ripple  — 파동/림
 *
 * ── 원칙 ───────────────────────────────────────────────────────────
 *  · 90% 정적 · 10% 집중: 화면 대부분은 가만히 두고, 동시에 도는 연출은
 *    `CHOREOGRAPHY_MAX_ACTIVE` 개까지만 허용한다.
 *  · 새 주요 사건(높은 priority)이 오면 이전 낮은 우선순위 시퀀스는 취소한다.
 *  · 즉시 모드(ultraLite · prefers-reduced-motion · 숨은 탭)에서는 단계를
 *    건너뛰고 곧바로 최종 상태(애니메이션 0ms)로 세운 뒤 잠깐 유지하고 치운다.
 *  · 취소·언마운트·완료 시 타이머를 하나도 남기지 않는다.
 *
 * 이 파일은 React를 모른다 — 타이머 주입이 가능한 순수 컨트롤러다.
 */

export const CHOREOGRAPHY_STEPS = [
  { id: "focus", delayMs: 0, durationMs: 180 },
  { id: "beam", delayMs: 120, durationMs: 300 },
  { id: "chip", delayMs: 240, durationMs: 280 },
  { id: "ripple", delayMs: 360, durationMs: 560 },
] as const;

export type ChoreographyStep = (typeof CHOREOGRAPHY_STEPS)[number];
export type ChoreographyStepId = ChoreographyStep["id"];

export const CHOREOGRAPHY_STEP_IDS: readonly ChoreographyStepId[] = CHOREOGRAPHY_STEPS.map(
  (s) => s.id,
);

/** 마지막 단계가 시작되는 시각(ms) — 360ms */
export const CHOREOGRAPHY_LAST_STEP_AT_MS = CHOREOGRAPHY_STEPS[CHOREOGRAPHY_STEPS.length - 1].delayMs;
/** 마지막 단계 애니메이션까지 끝나는 시각(ms) — 360 + 560 = 920ms */
export const CHOREOGRAPHY_TOTAL_MS = Math.max(
  ...CHOREOGRAPHY_STEPS.map((s) => s.delayMs + s.durationMs),
);
/** 동시에 살아 있을 수 있는 최대 연출 수 — 「90% 정적 · 10% 집중」 */
export const CHOREOGRAPHY_MAX_ACTIVE = 2;
/** 마지막 단계가 드러난 뒤 정리하기까지 유지(파동이 끝날 시간 포함) */
export const CHOREOGRAPHY_HOLD_AFTER_SETTLED_MS = 600;
/** 즉시 모드에서 최종 상태를 보여 주는 시간 */
export const CHOREOGRAPHY_INSTANT_HOLD_MS = 700;

export const CHOREOGRAPHY_PRIORITY = {
  ambient: 0,
  normal: 1,
  breaking: 2,
} as const;

export type ChoreographyTimers = {
  setTimeout: (handler: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
  now: () => number;
};

const DEFAULT_TIMERS: ChoreographyTimers = {
  setTimeout: (handler, ms) => globalThis.setTimeout(handler, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id as ReturnType<typeof globalThis.setTimeout>),
  now: () => Date.now(),
};

export type ChoreographyRun = {
  readonly id: string;
  readonly priority: number;
  /** 지금까지 드러난 단계 — 없으면 아직 안 보인다 */
  readonly revealed: ReadonlySet<ChoreographyStepId>;
  /** 마지막 단계까지 드러났는가 */
  readonly settled: boolean;
  /** 즉시 모드(애니메이션 0ms)로 시작했는가 */
  readonly instant: boolean;
  readonly startedAt: number;
};

export type ChoreographySnapshot = {
  readonly runs: readonly ChoreographyRun[];
};

export type ChoreographyTriggerInput = {
  id: string;
  priority?: number;
};

export type ChoreographyTriggerResult = {
  accepted: boolean;
  /** 새 사건 때문에 취소된 이전 시퀀스 id */
  preempted: string[];
};

export type ChoreographyController = {
  trigger(input: ChoreographyTriggerInput): ChoreographyTriggerResult;
  /** id를 주면 그 시퀀스만, 생략하면 전부 취소 */
  cancel(id?: string): void;
  /** 환경(모션 게이트)이 바뀌었을 때 즉시 모드로 전환 */
  setImmediate(immediate: boolean): void;
  isImmediate(): boolean;
  getSnapshot(): ChoreographySnapshot;
  subscribe(listener: () => void): () => void;
  dispose(): void;
};

type InternalRun = {
  id: string;
  priority: number;
  revealed: Set<ChoreographyStepId>;
  settled: boolean;
  instant: boolean;
  startedAt: number;
  timers: unknown[];
  settledAt: number | null;
};

const EMPTY_SNAPSHOT: ChoreographySnapshot = Object.freeze({ runs: [] });

export function createChoreographyController(options?: {
  immediate?: boolean;
  maxActive?: number;
  timers?: Partial<ChoreographyTimers>;
  holdAfterSettledMs?: number;
  instantHoldMs?: number;
}): ChoreographyController {
  const timers: ChoreographyTimers = { ...DEFAULT_TIMERS, ...options?.timers };
  const maxActive = Math.max(1, options?.maxActive ?? CHOREOGRAPHY_MAX_ACTIVE);
  const holdAfterSettledMs =
    options?.holdAfterSettledMs ?? CHOREOGRAPHY_HOLD_AFTER_SETTLED_MS;
  const instantHoldMs = options?.instantHoldMs ?? CHOREOGRAPHY_INSTANT_HOLD_MS;

  let immediate = Boolean(options?.immediate);
  let disposed = false;
  let runs: InternalRun[] = [];
  let snapshot: ChoreographySnapshot = EMPTY_SNAPSHOT;
  const listeners = new Set<() => void>();

  const emit = () => {
    snapshot = Object.freeze({
      runs: Object.freeze(
        runs.map((r) =>
          Object.freeze({
            id: r.id,
            priority: r.priority,
            revealed: new Set(r.revealed),
            settled: r.settled,
            instant: r.instant,
            startedAt: r.startedAt,
          }),
        ),
      ),
    });
    for (const listener of listeners) listener();
  };

  const clearRunTimers = (run: InternalRun) => {
    for (const t of run.timers) timers.clearTimeout(t);
    run.timers = [];
  };

  const removeRun = (run: InternalRun) => {
    clearRunTimers(run);
    const before = runs.length;
    runs = runs.filter((r) => r !== run);
    return runs.length !== before;
  };

  const cancelRun = (run: InternalRun): boolean => {
    const removed = removeRun(run);
    return removed;
  };

  const scheduleRemoval = (run: InternalRun, holdMs: number) => {
    const timer = timers.setTimeout(() => {
      if (disposed) return;
      if (removeRun(run)) emit();
    }, holdMs);
    run.timers.push(timer);
  };

  const settleNow = (run: InternalRun, holdMs: number) => {
    clearRunTimers(run);
    for (const step of CHOREOGRAPHY_STEPS) run.revealed.add(step.id);
    run.settled = true;
    run.settledAt = timers.now();
    scheduleRemoval(run, holdMs);
  };

  const trigger = (input: ChoreographyTriggerInput): ChoreographyTriggerResult => {
    if (disposed || !input || typeof input.id !== "string" || input.id.length === 0) {
      return { accepted: false, preempted: [] };
    }
    const priority = Number.isFinite(input.priority) ? Number(input.priority) : CHOREOGRAPHY_PRIORITY.normal;

    // 같은 id가 이미 살아 있으면 정리하고 새로 시작한다.
    const duplicate = runs.find((r) => r.id === input.id);
    if (duplicate) cancelRun(duplicate);

    // 새 주요 사건이 오면 이전 낮은 우선순위 시퀀스는 취소한다.
    const preempted: string[] = [];
    if (duplicate) preempted.push(duplicate.id);
    for (const run of [...runs]) {
      if (run.priority < priority) {
        cancelRun(run);
        preempted.push(run.id);
      }
    }

    // 최대 활성 수 — 자리가 없으면 새 연출을 거절한다(낮은 우선순위는 위에서 이미 밀려났다).
    if (runs.length >= maxActive) {
      const lowest = [...runs].sort((a, b) => a.priority - b.priority)[0];
      if (lowest && lowest.priority < priority) {
        cancelRun(lowest);
        preempted.push(lowest.id);
      } else {
        if (preempted.length > 0) emit();
        return { accepted: false, preempted };
      }
    }

    const run: InternalRun = {
      id: input.id,
      priority,
      revealed: new Set(),
      settled: false,
      instant: immediate,
      startedAt: timers.now(),
      timers: [],
      settledAt: null,
    };
    runs.push(run);

    if (immediate) {
      settleNow(run, instantHoldMs);
      emit();
      return { accepted: true, preempted };
    }

    // 0ms 단계는 지금 바로 드러낸다.
    for (const step of CHOREOGRAPHY_STEPS) {
      if (step.delayMs <= 0) {
        run.revealed.add(step.id);
        continue;
      }
      const timer = timers.setTimeout(() => {
        if (disposed || !runs.includes(run)) return;
        run.revealed.add(step.id);
        const isLast = step.id === CHOREOGRAPHY_STEPS[CHOREOGRAPHY_STEPS.length - 1].id;
        if (isLast) {
          run.settled = true;
          run.settledAt = timers.now();
          scheduleRemoval(run, holdAfterSettledMs);
        }
        emit();
      }, step.delayMs);
      run.timers.push(timer);
    }
    emit();
    return { accepted: true, preempted };
  };

  const cancel = (id?: string) => {
    if (runs.length === 0) return;
    const before = runs.length;
    for (const run of [...runs]) {
      if (id == null || run.id === id) cancelRun(run);
    }
    if (runs.length !== before) emit();
  };

  const setImmediate = (next: boolean) => {
    const value = Boolean(next);
    if (value === immediate) return;
    immediate = value;
    if (!value) return;
    // 진행 중인 연출은 곧바로 최종 상태로 단축한다(애니메이션 0ms).
    let changed = false;
    for (const run of [...runs]) {
      if (!run.settled) {
        settleNow(run, instantHoldMs);
        run.instant = true;
        changed = true;
      }
    }
    if (changed) emit();
  };

  return {
    trigger,
    cancel,
    setImmediate,
    isImmediate: () => immediate,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      if (disposed) return () => undefined;
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      if (disposed) return;
      for (const run of [...runs]) clearRunTimers(run);
      runs = [];
      snapshot = EMPTY_SNAPSHOT;
      disposed = true;
      const pending = [...listeners];
      listeners.clear();
      for (const listener of pending) listener();
    },
  };
}

/* ── 앱 공용 싱글턴 ─────────────────────────────────────────────── */

let sharedController: ChoreographyController | null = null;

/** 오버레이(EventChoreographyOverlay)가 쓰는 앱 공용 컨트롤러. */
export function getSharedChoreographyController(): ChoreographyController {
  if (!sharedController) sharedController = createChoreographyController();
  return sharedController;
}

/**
 * 다른 컴포넌트에서도 같은 시차 연출을 부를 수 있는 입구.
 * (오버레이는 클릭을 직접 듣지만, 프로그램적으로 띄우고 싶을 때도 같은 컨트롤러를 쓴다.)
 */
export function triggerEventChoreography(input: ChoreographyTriggerInput): ChoreographyTriggerResult {
  return getSharedChoreographyController().trigger(input);
}

/** @internal tests */
export function resetSharedChoreographyController(): void {
  sharedController?.dispose();
  sharedController = null;
}
