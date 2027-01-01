import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FLASH_ARRIVAL_CHIP_COLORS,
  FLASH_ARRIVAL_MAX_PER_BATCH,
  FLASH_ARRIVAL_STAGGER_MS,
  FLASH_ARRIVAL_EVENT,
  FLASH_ARRIVAL_FLY_MS,
  FLASH_ARRIVAL_LABEL,
  FLASH_ARRIVAL_PULSE_CLASS,
  FLASH_ARRIVAL_PULSE_MS,
  FLASH_DESK_HEADER_SELECTOR,
  FLASH_DESK_TOGGLE_SELECTOR,
  __resetFlashArrivalFlightForTests,
  emitFlashArrivalEvent,
  emitFlashArrivalEvents,
  findFlashArrivalTarget,
  flashArrivalArcPoint,
  flashArrivalKeyframes,
  flashArrivalMotionAllowed,
  flashArrivalStartPoint,
  flyFlashArrivalChip,
  nextFlashArrivalState,
  runFlashArrivalFlight,
} from "@/lib/liveDesk/flashArrivalFlight";

/**
 * 새 속보 도착 비행 모션 — 2026-12-26 지시 「그 새로운 속보가 뜨면 속보창으로 상단중앙에서 날아가는 효과까지」.
 *  - 첫 스냅샷(초기 로드)은 기준선으로만 기억한다 — 새 속보가 아니다.
 *  - prefers-reduced-motion·폰·숨김 탭에서는 조용히 생략.
 *  - transform·opacity만 움직이고, 쿨다운으로 한 번에 한 개만 날아간다.
 *  - 도착 지점: 열림 = `[data-live-flash-desk] [data-flash-desk-header]`, 닫힘 = `[data-desk-inbox-toggle]`.
 */

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

type FakeEl = {
  attrs: Map<string, string>;
  style: Record<string, string>;
  textContent: string;
  innerHTML: string;
  removed: boolean;
  classes: Set<string>;
  classList: { add: (c: string) => void; remove: (c: string) => void; contains: (c: string) => boolean };
  animate: ReturnType<typeof vi.fn>;
  setAttribute: (n: string, v: string) => void;
  getAttribute: (n: string) => string | null;
  getBoundingClientRect: () => DOMRect;
  remove: () => void;
};

function rect(l: number, t: number, w: number, h: number): DOMRect {
  return { left: l, top: t, width: w, height: h, right: l + w, bottom: t + h, x: l, y: t, toJSON: () => ({}) } as DOMRect;
}

function fakeEl(box: DOMRect, animateImpl?: ReturnType<typeof vi.fn>): FakeEl {
  const classes = new Set<string>();
  const el: FakeEl = {
    attrs: new Map(),
    style: {},
    textContent: "",
    innerHTML: "",
    removed: false,
    classes,
    classList: {
      add: (c: string) => void classes.add(c),
      remove: (c: string) => void classes.delete(c),
      contains: (c: string) => classes.has(c),
    },
    animate: animateImpl ?? vi.fn(() => ({ addEventListener: vi.fn() })),
    setAttribute: (n: string, v: string) => void el.attrs.set(n, v),
    getAttribute: (n: string) => el.attrs.get(n) ?? null,
    getBoundingClientRect: () => box,
    remove: () => {
      el.removed = true;
    },
  };
  return el;
}

function setupEnv(opts: {
  reduced?: boolean;
  phone?: boolean;
  hidden?: boolean;
  header?: FakeEl | null;
  toggle?: FakeEl | null;
  chip?: FakeEl;
  headerVisible?: boolean;
  toggleVisible?: boolean;
} = {}) {
  const appended: FakeEl[] = [];
  const events: CustomEvent[] = [];
  const header = opts.header ?? null;
  const toggle = opts.toggle ?? null;
  const windowStub = {
    matchMedia: (q: string) => ({
      matches: q.includes("prefers-reduced-motion")
        ? Boolean(opts.reduced)
        : q.includes("pointer: coarse")
          ? Boolean(opts.phone)
          : false,
    }),
    getComputedStyle: (el: unknown) => {
      if (el === header && opts.headerVisible === false) return { display: "none", visibility: "hidden" };
      if (el === toggle && opts.toggleVisible === false) return { display: "none", visibility: "hidden" };
      return { display: "block", visibility: "visible" };
    },
    innerWidth: 1440,
    innerHeight: 900,
    setTimeout: () => 1,
    clearTimeout: () => undefined,
    dispatchEvent: (e: Event) => {
      events.push(e as CustomEvent);
      return true;
    },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  const documentStub = {
    hidden: Boolean(opts.hidden),
    querySelector: (sel: string) => {
      if (sel === FLASH_DESK_HEADER_SELECTOR) return header;
      if (sel === FLASH_DESK_TOGGLE_SELECTOR) return toggle;
      return null;
    },
    createElement: () => opts.chip ?? fakeEl(rect(0, 0, 0, 0)),
    body: { appendChild: (n: FakeEl) => void appended.push(n) },
  };
  vi.stubGlobal("window", windowStub);
  vi.stubGlobal("document", documentStub);
  return { appended, events, windowStub };
}

beforeEach(() => __resetFlashArrivalFlightForTests());
afterEach(() => vi.unstubAllGlobals());

describe("새 속보 판별 — 첫 스냅샷은 날리지 않는다", () => {
  it("첫 스냅샷(seen=null)은 기준선으로만 기억하고 fresh는 0건이다", () => {
    const first = nextFlashArrivalState(null, ["a", "b", "c"]);
    expect(first.initial).toBe(true);
    expect(first.fresh).toEqual([]);
    expect([...first.seen].sort()).toEqual(["a", "b", "c"]);
  });

  it("그 뒤 새 id만 fresh로 돌려준다 — 같은 목록·순서 바뀜은 새 속보가 아니다", () => {
    const first = nextFlashArrivalState(null, ["a", "b"]);
    const same = nextFlashArrivalState(first.seen, ["b", "a"]);
    expect(same.initial).toBe(false);
    expect(same.fresh).toEqual([]);

    const grown = nextFlashArrivalState(same.seen, ["new-1", "b", "a", "new-2"]);
    expect(grown.fresh).toEqual(["new-1", "new-2"]);
    expect(grown.seen.has("new-1")).toBe(true);

    const again = nextFlashArrivalState(grown.seen, ["new-2", "new-1", "b", "a"]);
    expect(again.fresh).toEqual([]);
  });
});

describe("가능 여부 가드", () => {
  it("데스크톱·모션 허용·탭 보임일 때만", () => {
    setupEnv();
    expect(flashArrivalMotionAllowed()).toBe(true);
    expect(flashArrivalMotionAllowed({ phone: true })).toBe(false);
    expect(flashArrivalMotionAllowed({ reduced: true })).toBe(false);
    expect(flashArrivalMotionAllowed({ hidden: true })).toBe(false);
  });

  it("prefers-reduced-motion: reduce — 이벤트도 비행도 조용히 생략", () => {
    const { events } = setupEnv({
      reduced: true,
      header: fakeEl(rect(1180, 120, 320, 36)),
    });
    expect(emitFlashArrivalEvent({ count: 1 })).toBe(false);
    expect(events).toHaveLength(0);
    expect(runFlashArrivalFlight({ now: 1000 })).toBe(false);
  });

  it("모바일(폰)·숨김 탭 — 조용히 생략", () => {
    const phoneEnv = setupEnv({ phone: true, toggle: fakeEl(rect(1300, 120, 110, 28)) });
    expect(emitFlashArrivalEvent({ count: 1 })).toBe(false);
    expect(phoneEnv.events).toHaveLength(0);
    expect(runFlashArrivalFlight({ now: 1000 })).toBe(false);

    const hiddenEnv = setupEnv({ hidden: true, toggle: fakeEl(rect(1300, 120, 110, 28)) });
    expect(emitFlashArrivalEvent({ count: 1 })).toBe(false);
    expect(hiddenEnv.events).toHaveLength(0);
  });

  it("데스크톱에서는 flash-arrival 이벤트를 상세와 함께 보낸다", () => {
    const { events } = setupEnv();
    expect(emitFlashArrivalEvent({ count: 2, title: "새 속보 제목" })).toBe(true);
    expect(events).toHaveLength(1);
    expect(events[0]!.type).toBe(FLASH_ARRIVAL_EVENT);
    expect(events[0]!.detail).toMatchObject({ count: 2, title: "새 속보 제목" });
  });
});

describe("궤적 · 키프레임", () => {
  it("출발점은 상단 중앙 — 뷰포트 위쪽 가운데(44~120px)", () => {
    const p = flashArrivalStartPoint(1440, 900);
    expect(p.x).toBe(720);
    expect(p.y).toBeGreaterThanOrEqual(44);
    expect(p.y).toBeLessThanOrEqual(120);
    expect(p.y).toBe(67.5);
    expect(flashArrivalStartPoint(0, 0).x).toBe(0);
  });

  it("호(arc) 궤적 — 중간점이 직선보다 위로 솟는다", () => {
    const from = { x: 720, y: 68 };
    const to = { x: 1300, y: 140 };
    const mid = flashArrivalArcPoint(from, to, 0.5);
    expect(mid.x).toBeCloseTo((from.x + to.x) / 2, 5);
    expect(mid.y).toBeLessThan((from.y + to.y) / 2);
    expect(flashArrivalArcPoint(from, to, 0)).toEqual(from);
    const end = flashArrivalArcPoint(from, to, 1);
    expect(end.x).toBeCloseTo(to.x, 5);
    expect(end.y).toBeCloseTo(to.y, 5);
  });

  it("키프레임은 transform·opacity만 — GPU 합성 전용이고 비행 시간은 0.45~0.6초", () => {
    expect(FLASH_ARRIVAL_FLY_MS).toBeGreaterThanOrEqual(450);
    expect(FLASH_ARRIVAL_FLY_MS).toBeLessThanOrEqual(600);
    const frames = flashArrivalKeyframes({ x: 720, y: 68 }, { x: 1300, y: 140 });
    expect(frames.length).toBeGreaterThanOrEqual(4);
    for (const frame of frames) {
      expect(Object.keys(frame).sort()).toEqual(["offset", "opacity", "transform"]);
      expect(frame.transform).toContain("translate3d(");
      expect(frame.transform).not.toContain("left");
      expect(frame.opacity).toBeGreaterThanOrEqual(0);
      expect(frame.opacity).toBeLessThanOrEqual(1);
    }
    expect(frames[0]!.offset).toBe(0);
    expect(frames[frames.length - 1]!.offset).toBe(1);
    expect(frames[0]!.opacity).toBe(0);
    expect(frames[frames.length - 1]!.opacity).toBe(0);
  });
});

describe("도착 지점 찾기 — 열림은 머리말, 닫힘은 우측 단추", () => {
  it("열린 속보 창이 보이면 머리말이 도착 지점이다", () => {
    const header = fakeEl(rect(1140, 110, 330, 36));
    const toggle = fakeEl(rect(1300, 120, 110, 28));
    setupEnv({ header, toggle });
    const target = findFlashArrivalTarget(globalThis.document);
    expect(target?.kind).toBe("header");
    expect(target?.el).toBe(header as unknown as HTMLElement);
  });

  it("창이 닫혀 머리말이 없거나 숨겨지면 토글 단추로 날아간다", () => {
    const toggle = fakeEl(rect(1300, 120, 110, 28));
    setupEnv({ header: null, toggle });
    expect(findFlashArrivalTarget(globalThis.document)?.kind).toBe("toggle");

    const hiddenHeader = fakeEl(rect(1140, 110, 330, 36));
    setupEnv({ header: hiddenHeader, toggle, headerVisible: false });
    const t = findFlashArrivalTarget(globalThis.document);
    expect(t?.kind).toBe("toggle");
    expect(t?.el).toBe(toggle as unknown as HTMLElement);
  });

  it("둘 다 없으면 null — 아무것도 날리지 않는다", () => {
    const { appended } = setupEnv({});
    expect(findFlashArrivalTarget(globalThis.document)).toBeNull();
    expect(runFlashArrivalFlight({ now: 1000 })).toBe(false);
    expect(appended).toHaveLength(0);
  });
});

describe("비행 · 착지 · 쿨다운", () => {
  it("상단 중앙에서 머리말까지 날리고, 끝나면 칩을 지우고 반짝임을 켠다", () => {
    const anim = { listeners: {} as Record<string, Array<() => void>>, addEventListener: (n: string, fn: () => void) => void ((anim.listeners[n] ||= []).push(fn)) };
    const animateImpl = vi.fn((...args: [unknown, { duration: number }]) => {
      expect(args[1].duration).toBe(FLASH_ARRIVAL_FLY_MS);
      return anim;
    });
    const chip = fakeEl(rect(0, 0, 0, 0), animateImpl);
    const header = fakeEl(rect(1140, 110, 330, 36));
    const { appended } = setupEnv({ header, chip });

    expect(runFlashArrivalFlight({ now: 1_000, en: false })).toBe(true);
    expect(appended).toHaveLength(1);
    expect(appended[0]).toBe(chip);
    expect(chip.getAttribute("data-flash-arrival-fly")).toBe("1");
    expect(chip.getAttribute("aria-hidden")).toBe("true");
    expect(chip.innerHTML).toContain(FLASH_ARRIVAL_LABEL.ko);
    // 레드 속보 칩 — 점·테두리·발광
    expect(chip.innerHTML).toContain("data-flash-arrival-dot");
    expect(chip.style.border).toContain(FLASH_ARRIVAL_CHIP_COLORS.border);
    expect(chip.style.boxShadow).toContain(FLASH_ARRIVAL_CHIP_COLORS.glow);
    expect(chip.style.backgroundColor).toBe(FLASH_ARRIVAL_CHIP_COLORS.background);
    expect(chip.style.backgroundImage).toContain(FLASH_ARRIVAL_CHIP_COLORS.backgroundTop);
    expect(chip.style.position).toBe("fixed");
    expect(chip.style.pointerEvents).toBe("none");
    // 출발점은 상단 중앙(720, 67.5)
    expect(chip.style.left).toBe("720px");
    expect(chip.style.top).toBe("67.5px");
    expect(animateImpl).toHaveBeenCalledTimes(1);

    // 착지
    for (const fn of anim.listeners.finish ?? []) fn();
    expect(chip.removed).toBe(true);
    expect(header.classList.contains(FLASH_ARRIVAL_PULSE_CLASS)).toBe(true);
  });

  it("영문 화면은 NEW FLASH 칩으로 날고, onLanded에 도착 지점 종류를 넘긴다", () => {
    const anim = { listeners: {} as Record<string, Array<() => void>>, addEventListener: (n: string, fn: () => void) => void ((anim.listeners[n] ||= []).push(fn)) };
    const chip = fakeEl(rect(0, 0, 0, 0), vi.fn(() => anim));
    const toggle = fakeEl(rect(1300, 120, 110, 28));
    setupEnv({ toggle, chip });
    const onLanded = vi.fn();
    expect(runFlashArrivalFlight({ now: 1_000, en: true, onLanded })).toBe(true);
    expect(chip.innerHTML).toContain(FLASH_ARRIVAL_LABEL.en);
    for (const fn of anim.listeners.finish ?? []) fn();
    expect(toggle.classes.has(FLASH_ARRIVAL_PULSE_CLASS)).toBe(true);
    expect(onLanded).toHaveBeenCalledWith({ el: toggle, kind: "toggle" });
  });

  it("쿨다운이 없다 — 연달아 불러도 부를 때마다 칩이 하나씩 난다", () => {
    const chip = fakeEl(rect(0, 0, 0, 0));
    const header = fakeEl(rect(1140, 110, 330, 36));
    const { appended } = setupEnv({ header, chip });
    expect(runFlashArrivalFlight({ now: 1_000 })).toBe(true);
    expect(runFlashArrivalFlight({ now: 1_001 })).toBe(true);
    expect(runFlashArrivalFlight({ now: 1_002 })).toBe(true);
    expect(appended).toHaveLength(3);
  });

  it("여러 건이 한꺼번에 오면 건마다 이벤트를 시차로 보내고 상한을 넘기면 자른다", () => {
    vi.useFakeTimers();
    try {
      const { events, windowStub } = setupEnv();
      (windowStub as { setTimeout: unknown }).setTimeout = (fn: () => void, ms: number) => globalThis.setTimeout(fn, ms);
      const titles = Array.from({ length: FLASH_ARRIVAL_MAX_PER_BATCH + 4 }, (_, i) => `속보 ${i}`);
      expect(emitFlashArrivalEvents(titles)).toBe(FLASH_ARRIVAL_MAX_PER_BATCH);
      // 첫 건은 바로, 나머지는 시차를 두고
      expect(events).toHaveLength(1);
      vi.advanceTimersByTime(FLASH_ARRIVAL_STAGGER_MS * FLASH_ARRIVAL_MAX_PER_BATCH);
      expect(events).toHaveLength(FLASH_ARRIVAL_MAX_PER_BATCH);
      expect(events.map((e) => (e.detail as { title?: string }).title)).toEqual(
        titles.slice(0, FLASH_ARRIVAL_MAX_PER_BATCH),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("모션을 할 수 없으면 여러 건도 조용히 0건", () => {
    const { events } = setupEnv({ reduced: true });
    expect(emitFlashArrivalEvents(["a", "b"])).toBe(0);
    expect(events).toHaveLength(0);
  });

  it("모션 줄이기면 flyFlashArrivalChip 도 false", () => {
    const chip = fakeEl(rect(0, 0, 0, 0));
    const header = fakeEl(rect(1140, 110, 330, 36));
    const { appended } = setupEnv({ reduced: true, header, chip });
    expect(flyFlashArrivalChip({ target: header as unknown as HTMLElement })).toBe(false);
    expect(appended).toHaveLength(0);
  });
});

describe("레드 속보 칩 색 (2026-12-26 지시 「레드」)", () => {
  it("칩 색은 강렬한 빨강 톤 — 바탕·테두리·발광·점 모두 레드 계열이다", () => {
    const hexToRgb = (hex: string) => {
      const h = hex.replace("#", "");
      return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    };
    // 빨강 계열 — 초록·파랑보다 확실히 붉고(hue<15°) 밝기가 충분한 톤
    const isRed = (hex: string) => {
      const [r, g, b] = hexToRgb(hex);
      return r! >= 150 && r! > g! && r! >= b! && r! - Math.max(g!, b!) >= 40;
    };
    expect(isRed(FLASH_ARRIVAL_CHIP_COLORS.background)).toBe(true);
    expect(isRed(FLASH_ARRIVAL_CHIP_COLORS.backgroundTop)).toBe(true);
    expect(isRed(FLASH_ARRIVAL_CHIP_COLORS.backgroundBottom)).toBe(true);
    expect(isRed(FLASH_ARRIVAL_CHIP_COLORS.border)).toBe(true);
    expect(FLASH_ARRIVAL_CHIP_COLORS.glow).toContain("239,68,68");
    const chip = fakeEl(rect(0, 0, 0, 0));
    const header = fakeEl(rect(1140, 110, 330, 36));
    setupEnv({ header, chip });
    expect(runFlashArrivalFlight({ now: 1_000 })).toBe(true);
    expect(chip.style.backgroundImage).toContain("linear-gradient");
    expect(chip.style.boxShadow).toContain("0 0 16px");
    expect(chip.innerHTML).toContain("border-radius:50%");
    expect(chip.style.color).toBe(FLASH_ARRIVAL_CHIP_COLORS.text);
  });
});

describe("배선 · CSS — 안정 선택자와 reduced-motion", () => {
  it("속보 창 머리말·닫힌 속보 단추에 data- 선택자가 있다", () => {
    const desk = read("../../components/globe/LiveFlashDesk.tsx");
    expect(desk).toContain("data-flash-desk-header");
    expect(desk).toContain("data-live-flash-desk");
    const toggle = read("../../components/globe/DeskInboxToggle.tsx");
    expect(toggle).toContain("data-desk-inbox-toggle");
    expect(FLASH_DESK_HEADER_SELECTOR).toBe('[data-live-flash-desk] [data-flash-desk-header]');
    expect(FLASH_DESK_TOGGLE_SELECTOR).toBe("[data-desk-inbox-toggle]");
  });

  it("GlobeDashboard 가 첫 스냅샷을 거르고 새 속보 때만 이벤트를 보낸다 — 감시자도 늘 마운트", () => {
    const dash = read("../../components/GlobeDashboard.tsx");
    expect(dash).toContain("nextFlashArrivalState(");
    expect(dash).toContain("if (state.initial || state.fresh.length === 0) return;");
    expect(dash).toContain("emitFlashArrivalEvents(");
    expect(dash).toContain("<FlashArrivalWatcher lang={labelLanguage} />");
    const watcher = read("../../components/globe/FlashArrivalWatcher.tsx");
    expect(watcher).toContain("FLASH_ARRIVAL_EVENT");
    expect(watcher).toContain("runFlashArrivalFlight(");
  });

  it("반짝임 CSS — 240ms 펄스 2회, 모션 줄이기면 끈다", () => {
    const css = read("../../app/globals.css");
    expect(css).toMatch(/@keyframes\s+flash-desk-pulse\s*\{/);
    const rule = new RegExp(`\\.${FLASH_ARRIVAL_PULSE_CLASS}\\s*\\{[^}]*\\}`).exec(css)?.[0] ?? "";
    expect(rule).toContain("animation: flash-desk-pulse");
    expect(rule).toMatch(/\b2\b/);
    expect(css).toMatch(
      new RegExp(`@media \\(prefers-reduced-motion: reduce\\)\\s*\\{\\s*\\.${FLASH_ARRIVAL_PULSE_CLASS}\\s*\\{\\s*animation: none;`),
    );
    expect(FLASH_ARRIVAL_PULSE_MS).toBeGreaterThan(0);
  });
});
