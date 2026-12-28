import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DESK_ARRIVAL_BLINK_MS,
  DESK_ARRIVAL_HOLD_PAD_MS,
  DESK_ARRIVAL_MAX,
  DESK_ARRIVAL_SETTLE_MS,
  DESK_ARRIVAL_STAGGER_MS,
  DESK_ARRIVAL_TONE,
  DESK_ARRIVAL_TOTAL_MS,
  createDeskArrivalQueue,
  createDeskArrivalTracker,
  deskArrivalHoldMs,
  deskArrivalTone,
  nextDeskArrival,
  type DeskArrivalScheduler,
} from "./deskArrival";

afterEach(() => {
  vi.useRealTimers();
});

describe("우측 창 새 카드 도착 판정", () => {
  it("① 첫 로드 — 기준선만 세우고 모션을 붙일 id는 없다", () => {
    const tracker = createDeskArrivalTracker();
    const first = tracker.observe("flash", ["a", "b", "c"]);
    expect(first.fresh).toEqual([]);
    expect(first.baseline).toBe(true);
    expect(first.seeded).toBe(true);
    expect(first.switched).toBe(false);

    // 같은 목록이 폴링으로 다시 와도 깜빡이지 않는다
    expect(tracker.observe("flash", ["a", "b", "c"]).fresh).toEqual([]);
  });

  it("① 아직 불러오는 중이고 비어 있으면 기준선을 미루고, 첫 목록이 도착했을 때 조용히 기준선이 된다", () => {
    const tracker = createDeskArrivalTracker();
    const waiting = tracker.observe("flash", [], { loading: true });
    expect(waiting.fresh).toEqual([]);
    expect(waiting.seeded).toBe(false);

    const loaded = tracker.observe("flash", ["a", "b"], { loading: false });
    expect(loaded.fresh).toEqual([]);
    expect(loaded.seeded).toBe(true);

    // 그 다음 새 id부터 모션이 붙는다
    expect(tracker.observe("flash", ["n1", "a", "b"]).fresh).toEqual(["n1"]);
  });

  it("② 새 id가 도착하면 그 id만 fresh로 돌려주고 지연은 55ms씩 차례로 붙는다", () => {
    const tracker = createDeskArrivalTracker();
    tracker.observe("flash", ["a", "b"]);
    const step = tracker.observe("flash", ["n2", "n1", "a", "b"]);
    expect(step.fresh).toEqual(["n2", "n1"]);
    expect(step.delays).toEqual([0, DESK_ARRIVAL_STAGGER_MS]);

    // 한 번 모션이 붙은 id는 다음 폴링에서 다시 오지 않는다
    expect(tracker.observe("flash", ["n2", "n1", "a", "b"]).fresh).toEqual([]);
  });

  it("② 한 번에 많이 쏟아져도 최신 상위 DESK_ARRIVAL_MAX건에만 모션을 붙이고, 나머지는 기준선에만 넣는다", () => {
    const tracker = createDeskArrivalTracker();
    tracker.observe("flash", ["old"]);
    const burst = ["n10", "n9", "n8", "n7", "n6", "n5", "n4", "n3", "n2", "n1", "old"];
    const step = tracker.observe("flash", burst);
    expect(step.fresh).toEqual(["n10", "n9", "n8", "n7", "n6", "n5"]);
    expect(step.fresh).toHaveLength(DESK_ARRIVAL_MAX);
    expect(step.delays[DESK_ARRIVAL_MAX - 1]).toBe((DESK_ARRIVAL_MAX - 1) * DESK_ARRIVAL_STAGGER_MS);
    // 남은 4건은 나중에 다시 흔들리지 않는다
    expect(tracker.observe("flash", burst).fresh).toEqual([]);
  });

  it("② 카테고리 칩으로 가려진 카드는 모션을 붙이지 않고, 나중에 칩을 바꿔도 뒤늦게 흔들리지 않는다", () => {
    const tracker = createDeskArrivalTracker();
    tracker.observe("flash", ["a"], { visible: new Set(["a"]) });
    const hidden = tracker.observe("flash", ["h1", "a"], { visible: new Set(["a"]) });
    expect(hidden.fresh).toEqual([]);
    // 칩을 전체로 바꿔 h1이 보이게 되어도 새 id가 아니므로 모션이 없다
    expect(tracker.observe("flash", ["h1", "a"], { visible: new Set(["h1", "a"]) }).fresh).toEqual([]);
  });

  it("③ 탭 전환(속보 ↔ 시그널)에는 기존 항목이 다시 깜빡이지 않는다 — 갈래마다 기준선을 따로 든다", () => {
    const tracker = createDeskArrivalTracker();
    expect(tracker.observe("flash", ["f1", "f2"]).fresh).toEqual([]);

    // 시그널 탭으로 처음 넘어갈 때 기존 시그널 항목은 조용하다
    const toSignal = tracker.observe("signal", ["s1", "s2"]);
    expect(toSignal.switched).toBe(true);
    expect(toSignal.fresh).toEqual([]);

    // 시그널 탭에 머무는 동안 새 시그널만 깜빡인다
    expect(tracker.observe("signal", ["s3", "s1", "s2"]).fresh).toEqual(["s3"]);

    // 속보 탭으로 돌아오면 기존 속보는 다시 깜빡이지 않고, 안 보는 동안 들어온 속보(f3)도
    // 탭 전환 순간에 기준선으로만 받는다
    const back = tracker.observe("flash", ["f3", "f1", "f2"]);
    expect(back.switched).toBe(true);
    expect(back.fresh).toEqual([]);
    // 그 뒤 새로 들어온 f4만 깜빡인다
    expect(tracker.observe("flash", ["f4", "f3", "f1", "f2"]).fresh).toEqual(["f4"]);
  });
});

describe("nextDeskArrival 순수 규칙", () => {
  it("seen이 null이면 첫 기준선이다", () => {
    const step = nextDeskArrival(null, ["a", "b"]);
    expect(step.initial).toBe(true);
    expect(step.fresh).toEqual([]);
    expect([...step.seen]).toEqual(["a", "b"]);
  });

  it("목록에서 빠졌다 돌아온 id도 다시 새 카드가 아니다", () => {
    const step = nextDeskArrival(new Set(["a", "b"]), ["a", "c"]);
    expect(step.fresh).toEqual(["c"]);
    expect(nextDeskArrival(step.seen, ["b", "a"]).fresh).toEqual([]);
    expect(nextDeskArrival(step.seen, ["c", "a", "b"]).fresh).toEqual([]);
  });
});

describe("모션 색과 타이밍", () => {
  it("속보 고긴급은 크림슨, 일반 속보는 오렌지/앰버, 시그널은 시안", () => {
    expect(deskArrivalTone("flash", true)).toBe("urgent");
    expect(DESK_ARRIVAL_TONE.urgent.ink).toBe("#ef4444");
    expect(deskArrivalTone("flash", false)).toBe("flash");
    expect(DESK_ARRIVAL_TONE.flash.ink).toBe("#ff6a2b");
    expect(DESK_ARRIVAL_TONE.flash.glow).toContain("245,158,11");
    expect(deskArrivalTone("signal", true)).toBe("signal");
    expect(deskArrivalTone("signal", false)).toBe("signal");
    expect(DESK_ARRIVAL_TONE.signal.ink).toBe("#38d6ff");
  });

  it("깜빡임 0.55초 + 적재 0.3초 = 0.85초 안에 모션이 끝난다", () => {
    expect(DESK_ARRIVAL_BLINK_MS).toBe(550);
    expect(DESK_ARRIVAL_SETTLE_MS).toBe(300);
    expect(DESK_ARRIVAL_TOTAL_MS).toBe(850);
    expect(DESK_ARRIVAL_TOTAL_MS).toBeGreaterThanOrEqual(600);
    expect(DESK_ARRIVAL_TOTAL_MS).toBeLessThanOrEqual(900);
    expect(deskArrivalHoldMs(0)).toBe(DESK_ARRIVAL_TOTAL_MS + DESK_ARRIVAL_HOLD_PAD_MS);
    expect(deskArrivalHoldMs(110)).toBe(DESK_ARRIVAL_TOTAL_MS + 110 + DESK_ARRIVAL_HOLD_PAD_MS);
  });
});

describe("모션 큐 — 클래스 적용과 타이머 종료 뒤 해제", () => {
  function fakeScheduler(): { scheduler: DeskArrivalScheduler; timers: Map<number, { fn: () => void; ms: number }> } {
    let next = 1;
    const timers = new Map<number, { fn: () => void; ms: number }>();
    return {
      scheduler: {
        setTimeout: (fn, ms) => {
          const id = next++;
          timers.set(id, { fn, ms });
          return id;
        },
        clearTimeout: (id) => {
          timers.delete(id);
        },
      },
      timers,
    };
  }

  it("② 새 id에 모션을 걸고, 모션 길이(+지연)가 지나면 스스로 뗀다", () => {
    vi.useFakeTimers();
    const changes: Array<ReadonlyMap<string, number>> = [];
    const queue = createDeskArrivalQueue((active) => changes.push(active), {
      setTimeout: (fn, ms) => setTimeout(fn, ms) as unknown as number,
      clearTimeout: (id) => clearTimeout(id),
    });

    queue.start(["n1", "n2"], [0, DESK_ARRIVAL_STAGGER_MS]);
    expect(queue.activeIds()).toEqual(["n1", "n2"]);
    expect(changes.at(-1)?.get("n1")).toBe(0);
    expect(changes.at(-1)?.get("n2")).toBe(DESK_ARRIVAL_STAGGER_MS);

    // 첫 카드의 모션 시간이 다 되기 전에는 아직 붙어 있다
    vi.advanceTimersByTime(deskArrivalHoldMs(0) - 1);
    expect(queue.activeIds()).toEqual(["n1", "n2"]);

    // 첫 카드만 떨어지고, 차례 지연이 붙은 둘째는 아직 남아 있다
    vi.advanceTimersByTime(1);
    expect(queue.activeIds()).toEqual(["n2"]);

    // 둘째 카드도 모션 길이 + 지연이 지나면 뗀다
    vi.advanceTimersByTime(DESK_ARRIVAL_STAGGER_MS + 1);
    expect(queue.activeIds()).toEqual([]);
    expect(changes.at(-1)?.size).toBe(0);
  });

  it("탭 전환(clear)은 걸어 둔 타이머를 거두고 붙어 있던 모션을 모두 뗀다", () => {
    const { scheduler, timers } = fakeScheduler();
    const changes: Array<ReadonlyMap<string, number>> = [];
    const queue = createDeskArrivalQueue((active) => changes.push(active), scheduler);

    queue.start(["n1"]);
    expect(queue.activeIds()).toEqual(["n1"]);
    expect(timers.size).toBe(1);

    queue.clear();
    expect(queue.activeIds()).toEqual([]);
    expect(timers.size).toBe(0);
    expect(changes.at(-1)?.size).toBe(0);
    // 타이머가 거둬졌으니 더는 상태를 부르지 않는다
    const callsAfterClear = changes.length;
    for (const t of timers.values()) t.fn();
    expect(changes.length).toBe(callsAfterClear);
  });

  it("dispose는 상태를 부르지 않고 타이머만 거둔다", () => {
    const { scheduler, timers } = fakeScheduler();
    const changes: Array<ReadonlyMap<string, number>> = [];
    const queue = createDeskArrivalQueue((active) => changes.push(active), scheduler);
    queue.start(["n1"]);
    const calls = changes.length;
    queue.dispose();
    expect(timers.size).toBe(0);
    expect(changes.length).toBe(calls);
  });
});

describe("2단계 모션 CSS 계약", () => {
  const css = fs.readFileSync(path.resolve(__dirname, "../../app/globals.css"), "utf8");
  const src = fs.readFileSync(path.resolve(__dirname, "../../components/globe/LiveFlashDesk.tsx"), "utf8");

  it("깜빡임(펄스 2회) → 적재(-8px → 0) 키프레임과 클래스가 있다", () => {
    const frames = /@keyframes desk-card-arrival\s*\{([\s\S]*?)\n\}/.exec(css)?.[0] ?? "";
    expect(frames).not.toBe("");
    // 1단계 — 두 번 깜빡이는 강조 지점
    expect(frames.match(/var\(--desk-arrival-ink\)/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(frames.match(/inset 0 0 22px 2px var\(--desk-arrival-glow\)/g)).toHaveLength(2);
    // 2단계 — 위에서 제자리로 내려앉는다
    expect(frames).toContain("translate3d(0, -8px, 0)");
    expect(frames).toContain("translate3d(0, 0, 0)");
    expect(frames).toContain("opacity: 1");

    const rule = /\.desk-card-arrival\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(rule).toContain("animation: desk-card-arrival 850ms");
    expect(rule).toContain("animation-iteration-count: 1");
    expect(rule).not.toContain("infinite");
  });

  it("prefers-reduced-motion에서는 이동·깜빡임을 끄고 정적 강조만 남긴다", () => {
    const reduced = /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.desk-card-arrival\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(reduced).toContain("animation: none");
    expect(reduced).toContain("box-shadow: inset 0 0 0 1px var(--desk-arrival-ink)");
    expect(reduced).toContain("background-color: var(--desk-arrival-tint)");
  });

  it("우측 창 카드는 새 클래스·색 변수·arrival 판정을 쓰고 옛 4초 불꽃 클래스는 쓰지 않는다", () => {
    expect(src).toContain("desk-card-arrival");
    expect(src).toContain("data-desk-arrival");
    expect(src).toContain("--desk-arrival-ink");
    expect(src).not.toContain("flash-card-hot");
    expect(src).not.toContain("flash-card-pop");
    expect(src).toContain("createDeskArrivalTracker");
    expect(src).toContain("createDeskArrivalQueue");
    // 탭 전환에는 모션을 거둔다
    expect(src).toContain("if (obs.switched) {");
    expect(src).toContain("queue.clear();");
  });
});
