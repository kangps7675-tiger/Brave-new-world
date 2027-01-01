import { describe, expect, it, vi } from "vitest";
import {
  CHOREOGRAPHY_HOLD_AFTER_SETTLED_MS,
  CHOREOGRAPHY_INSTANT_HOLD_MS,
  CHOREOGRAPHY_LAST_STEP_AT_MS,
  CHOREOGRAPHY_MAX_ACTIVE,
  CHOREOGRAPHY_STEPS,
  CHOREOGRAPHY_TOTAL_MS,
  createChoreographyController,
  getSharedChoreographyController,
  resetSharedChoreographyController,
  triggerEventChoreography,
  type ChoreographyStepId,
} from "@/lib/motion/eventChoreography";

function fakeTimers() {
  let now = 0;
  let seq = 1;
  const queue = new Map<number, { at: number; fn: () => void }>();
  const timers = {
    setTimeout: (fn: () => void, ms: number) => {
      const id = seq++;
      queue.set(id, { at: now + Math.max(0, ms), fn });
      return id;
    },
    clearTimeout: (id: unknown) => {
      queue.delete(id as number);
    },
    now: () => now,
  };
  const advance = (ms: number) => {
    const target = now + ms;
    for (;;) {
      let nextId: number | null = null;
      let nextAt = Infinity;
      for (const [id, t] of queue) {
        if (t.at <= target && (t.at < nextAt || (t.at === nextAt && id < (nextId ?? Infinity)))) {
          nextAt = t.at;
          nextId = id;
        }
      }
      if (nextId == null) break;
      const entry = queue.get(nextId)!;
      queue.delete(nextId);
      now = entry.at;
      entry.fn();
    }
    now = target;
  };
  return { timers, advance, pending: () => queue.size, now: () => now };
}

const stepsOf = (id: string, ctrl: ReturnType<typeof createChoreographyController>): ChoreographyStepId[] => {
  const run = ctrl.getSnapshot().runs.find((r) => r.id === id);
  return run ? [...run.revealed] : [];
};

describe("시차 연출 컨트롤러 — 0 → 120 → 240 → 360ms", () => {
  it("단계 눈금이 focus·beam·chip·ripple 순서다", () => {
    expect(CHOREOGRAPHY_STEPS.map((s) => [s.id, s.delayMs])).toEqual([
      ["focus", 0],
      ["beam", 120],
      ["chip", 240],
      ["ripple", 360],
    ]);
    expect(CHOREOGRAPHY_LAST_STEP_AT_MS).toBe(360);
    expect(CHOREOGRAPHY_TOTAL_MS).toBe(920);
  });

  it("trigger 직후엔 focus만, 120·240·360ms에 한 단계씩 드러난다", () => {
    const t = fakeTimers();
    const ctrl = createChoreographyController({ timers: t.timers });
    const listener = vi.fn();
    ctrl.subscribe(listener);

    const res = ctrl.trigger({ id: "e1", priority: 1 });
    expect(res).toEqual({ accepted: true, preempted: [] });
    expect(stepsOf("e1", ctrl)).toEqual(["focus"]);
    expect(ctrl.getSnapshot().runs[0].settled).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);

    t.advance(119);
    expect(stepsOf("e1", ctrl)).toEqual(["focus"]);
    t.advance(1);
    expect(stepsOf("e1", ctrl)).toEqual(["focus", "beam"]);
    t.advance(120);
    expect(stepsOf("e1", ctrl)).toEqual(["focus", "beam", "chip"]);
    t.advance(120);
    expect(stepsOf("e1", ctrl)).toEqual(["focus", "beam", "chip", "ripple"]);
    expect(ctrl.getSnapshot().runs[0].settled).toBe(true);
    expect(t.pending()).toBe(1); // 정리 타이머 하나

    // 마지막 단계 뒤 hold 동안은 남고, 지나면 사라진다 — 남는 타이머 0
    t.advance(CHOREOGRAPHY_HOLD_AFTER_SETTLED_MS - 1);
    expect(ctrl.getSnapshot().runs).toHaveLength(1);
    t.advance(1);
    expect(ctrl.getSnapshot().runs).toHaveLength(0);
    expect(t.pending()).toBe(0);
  });

  it("최대 활성 수를 넘으면 같은 우선순위 새 연출은 거절한다", () => {
    const t = fakeTimers();
    const ctrl = createChoreographyController({ timers: t.timers });
    expect(CHOREOGRAPHY_MAX_ACTIVE).toBe(2);
    expect(ctrl.trigger({ id: "a", priority: 1 }).accepted).toBe(true);
    expect(ctrl.trigger({ id: "b", priority: 1 }).accepted).toBe(true);
    const third = ctrl.trigger({ id: "c", priority: 1 });
    expect(third.accepted).toBe(false);
    expect(ctrl.getSnapshot().runs.map((r) => r.id)).toEqual(["a", "b"]);
    // 거절된 연출의 타이머는 생기지 않았다(남은 것은 a·b 각 3개 = 6)
    expect(t.pending()).toBe(6);
  });

  it("새 주요 사건(높은 우선순위)이 오면 이전 낮은 우선순위 시퀀스를 취소한다", () => {
    const t = fakeTimers();
    const ctrl = createChoreographyController({ timers: t.timers });
    ctrl.trigger({ id: "rumor", priority: 1 });
    ctrl.trigger({ id: "minor", priority: 1 });
    const res = ctrl.trigger({ id: "breaking", priority: 2 });
    expect(res.accepted).toBe(true);
    expect(res.preempted.sort()).toEqual(["minor", "rumor"]);
    expect(ctrl.getSnapshot().runs.map((r) => r.id)).toEqual(["breaking"]);

    // 취소된 시퀀스의 타이머는 남지 않는다 — breaking 몫 3개만
    expect(t.pending()).toBe(3);
    t.advance(360);
    expect(stepsOf("breaking", ctrl)).toEqual(["focus", "beam", "chip", "ripple"]);
  });

  it("자리가 꽉 찬 상태에서 더 높은 우선순위가 오면 낮은 것들을 모두 밀어내고 새 연출만 남는다", () => {
    const t = fakeTimers();
    const ctrl = createChoreographyController({ timers: t.timers });
    ctrl.trigger({ id: "n1", priority: 1 });
    ctrl.trigger({ id: "n2", priority: 1 });
    const res = ctrl.trigger({ id: "big", priority: 2 });
    expect(res.accepted).toBe(true);
    expect(res.preempted).toEqual(["n1", "n2"]);
    expect(ctrl.getSnapshot().runs.map((r) => r.id)).toEqual(["big"]);
    expect(t.pending()).toBe(3);
  });

  it("새 일반 사건(priority 1)도 더 낮은 ambient 연출은 밀어낸다", () => {
    const t = fakeTimers();
    const ctrl = createChoreographyController({ timers: t.timers });
    ctrl.trigger({ id: "ambient", priority: 0 });
    const res = ctrl.trigger({ id: "norm", priority: 1 });
    expect(res.accepted).toBe(true);
    expect(res.preempted).toEqual(["ambient"]);
    expect(ctrl.getSnapshot().runs.map((r) => r.id)).toEqual(["norm"]);
  });

  it("같은 id로 다시 trigger하면 이전 것을 정리하고 새로 시작한다", () => {
    const t = fakeTimers();
    const ctrl = createChoreographyController({ timers: t.timers });
    ctrl.trigger({ id: "same", priority: 1 });
    t.advance(130);
    const res = ctrl.trigger({ id: "same", priority: 1 });
    expect(res.accepted).toBe(true);
    expect(res.preempted).toEqual(["same"]);
    expect(stepsOf("same", ctrl)).toEqual(["focus"]);
    expect(ctrl.getSnapshot().runs).toHaveLength(1);
    expect(t.pending()).toBe(3);
  });
});

describe("즉시 모드 — ultraLite · reduced-motion · 숨은 탭", () => {
  it("즉시 모드에서는 단계를 기다리지 않고 전부 최종 상태로 세운다(애니메이션 0ms)", () => {
    const t = fakeTimers();
    const ctrl = createChoreographyController({ immediate: true, timers: t.timers });
    ctrl.trigger({ id: "e", priority: 1 });
    const run = ctrl.getSnapshot().runs[0];
    expect(run.instant).toBe(true);
    expect(run.settled).toBe(true);
    expect([...run.revealed].sort()).toEqual(["beam", "chip", "focus", "ripple"]);
    // 단계 타이머 없이 정리 타이머 하나만
    expect(t.pending()).toBe(1);
    t.advance(CHOREOGRAPHY_INSTANT_HOLD_MS);
    expect(ctrl.getSnapshot().runs).toHaveLength(0);
    expect(t.pending()).toBe(0);
  });

  it("진행 중에 즉시 모드로 바뀌면 곧바로 최종 상태로 단축하고 옛 단계 타이머를 지운다", () => {
    const t = fakeTimers();
    const ctrl = createChoreographyController({ timers: t.timers });
    ctrl.trigger({ id: "e", priority: 1 });
    expect(stepsOf("e", ctrl)).toEqual(["focus"]);
    ctrl.setImmediate(true);
    expect(ctrl.isImmediate()).toBe(true);
    const run = ctrl.getSnapshot().runs[0];
    expect(run.settled).toBe(true);
    expect(run.instant).toBe(true);
    expect([...run.revealed].sort()).toEqual(["beam", "chip", "focus", "ripple"]);
    expect(t.pending()).toBe(1);
    t.advance(CHOREOGRAPHY_INSTANT_HOLD_MS);
    expect(ctrl.getSnapshot().runs).toHaveLength(0);
    expect(t.pending()).toBe(0);
  });
});

describe("취소·정리 — 남는 타이머 0", () => {
  it("cancel(id)은 그 시퀀스만, cancel()은 전부 지운다", () => {
    const t = fakeTimers();
    const ctrl = createChoreographyController({ timers: t.timers });
    ctrl.trigger({ id: "a", priority: 1 });
    ctrl.trigger({ id: "b", priority: 1 });
    ctrl.cancel("a");
    expect(ctrl.getSnapshot().runs.map((r) => r.id)).toEqual(["b"]);
    expect(t.pending()).toBe(3);
    ctrl.cancel();
    expect(ctrl.getSnapshot().runs).toHaveLength(0);
    expect(t.pending()).toBe(0);
    // 취소 뒤 시간이 흘러도 되살아나지 않는다
    t.advance(2000);
    expect(ctrl.getSnapshot().runs).toHaveLength(0);
  });

  it("dispose는 모든 타이머를 지우고 더 이상 trigger·구독을 받지 않는다", () => {
    const t = fakeTimers();
    const ctrl = createChoreographyController({ timers: t.timers });
    const listener = vi.fn();
    ctrl.subscribe(listener);
    ctrl.trigger({ id: "a", priority: 1 });
    ctrl.dispose();
    expect(t.pending()).toBe(0);
    expect(ctrl.getSnapshot().runs).toHaveLength(0);
    ctrl.trigger({ id: "b", priority: 1 });
    expect(ctrl.getSnapshot().runs).toHaveLength(0);
    expect(t.pending()).toBe(0);
  });

  it("구독 해지는 그 리스너만 멈춘다", () => {
    const t = fakeTimers();
    const ctrl = createChoreographyController({ timers: t.timers });
    const a = vi.fn();
    const b = vi.fn();
    const unsubA = ctrl.subscribe(a);
    ctrl.subscribe(b);
    ctrl.trigger({ id: "e", priority: 1 });
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    unsubA();
    t.advance(120);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(2);
  });
});

describe("앱 공용 컨트롤러 입구", () => {
  it("triggerEventChoreography는 같은 싱글턴 컨트롤러를 쓰고, reset으로 정리한다", () => {
    resetSharedChoreographyController();
    const shared = getSharedChoreographyController();
    shared.setImmediate(true);
    const res = triggerEventChoreography({ id: "click-1", priority: 2 });
    expect(res.accepted).toBe(true);
    expect(shared.getSnapshot().runs.map((r) => r.id)).toEqual(["click-1"]);
    expect(getSharedChoreographyController()).toBe(shared);
    resetSharedChoreographyController();
    expect(getSharedChoreographyController()).not.toBe(shared);
    resetSharedChoreographyController();
  });
});
