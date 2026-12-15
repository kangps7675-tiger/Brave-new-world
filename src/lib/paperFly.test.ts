import { afterEach, describe, expect, it, vi } from "vitest";
import { flyPaper } from "@/lib/paperFly";

/** 저장소에는 jsdom이 없어서 paperFly가 쓰는 만큼만 흉내 낸 가짜 DOM을 쓴다 */
function rect(l: number, t: number, w: number, h: number): DOMRect {
  return { left: l, top: t, width: w, height: h, right: l + w, bottom: t + h, x: l, y: t, toJSON: () => ({}) } as DOMRect;
}

type FakeEl = {
  attrs: Map<string, string>;
  classList: { remove: (...c: string[]) => void; removed: string[] };
  style: Record<string, string>;
  children: FakeEl[];
  removed: boolean;
  animate: ReturnType<typeof vi.fn>;
  cloneNode: () => FakeEl;
  querySelectorAll: () => FakeEl[];
  removeAttribute: (n: string) => void;
  setAttribute: (n: string, v: string) => void;
  getAttribute: (n: string) => string | null;
  getAttributeNames: () => string[];
  getBoundingClientRect: () => DOMRect;
  remove: () => void;
};

function fakeEl(attrs: Record<string, string> = {}, box = rect(0, 0, 0, 0)): FakeEl {
  const el: FakeEl = {
    attrs: new Map(Object.entries(attrs)),
    classList: { removed: [], remove(...c) { this.removed.push(...c); } },
    style: {},
    children: [],
    removed: false,
    animate: vi.fn(() => ({ addEventListener: vi.fn() })),
    cloneNode: () => fakeEl(Object.fromEntries(el.attrs), box),
    querySelectorAll: () => [],
    removeAttribute: (n) => void el.attrs.delete(n),
    setAttribute: (n, v) => void el.attrs.set(n, v),
    getAttribute: (n) => el.attrs.get(n) ?? null,
    getAttributeNames: () => Array.from(el.attrs.keys()),
    getBoundingClientRect: () => box,
    remove: () => { el.removed = true; },
  };
  return el;
}

function setup(opts: { target?: FakeEl | null; reduced?: boolean; hidden?: boolean } = {}) {
  const appended: FakeEl[] = [];
  const target = opts.target === undefined ? fakeEl({}, rect(900, 20, 120, 30)) : opts.target;
  vi.stubGlobal("window", {
    matchMedia: () => ({ matches: Boolean(opts.reduced) }),
    getComputedStyle: () => ({ display: "block", visibility: "visible" }),
  });
  vi.stubGlobal("document", {
    hidden: Boolean(opts.hidden),
    querySelector: (sel: string) => (sel === "[data-desk-inbox-toggle]" ? target : null),
    body: { appendChild: (n: FakeEl) => void appended.push(n) },
  });
  return { appended, target };
}

afterEach(() => vi.unstubAllGlobals());

const card = () => fakeEl({ role: "alert", "data-ui-dismiss": "", id: "x" });
const opts = { targets: ["[data-desk-inbox-toggle]"] };

describe("flyPaper", () => {
  it("받을 곳이 화면에 없으면 날리지 않는다", () => {
    setup({ target: null });
    expect(flyPaper(card() as unknown as HTMLElement, rect(300, 60, 500, 80), opts)).toBe(false);
  });

  it("앞 목적지가 없으면 다음 목적지로 간다", () => {
    const { appended } = setup();
    const ok = flyPaper(card() as unknown as HTMLElement, rect(300, 60, 500, 80), {
      targets: ["[data-nothing]", "[data-desk-inbox-toggle]"],
    });
    expect(ok).toBe(true);
    expect(appended).toHaveLength(1);
    expect(appended[0].animate).toHaveBeenCalled();
  });

  it("복제본에서 role과 data 속성을 떼고 aria-hidden으로 둔다", () => {
    const { appended } = setup();
    flyPaper(card() as unknown as HTMLElement, rect(300, 60, 500, 80), opts);
    const clone = appended[0];
    expect(clone.getAttribute("role")).toBeNull();
    expect(clone.getAttribute("data-ui-dismiss")).toBeNull();
    expect(clone.getAttribute("aria-hidden")).toBe("true");
    expect(clone.classList.removed).toContain("breaking-banner-pop");
    expect(clone.style.position).toBe("fixed");
  });

  it("모션 줄이기면 날리지 않는다", () => {
    const { appended } = setup({ reduced: true });
    expect(flyPaper(card() as unknown as HTMLElement, rect(300, 60, 500, 80), opts)).toBe(false);
    expect(appended).toHaveLength(0);
  });

  it("탭이 가려져 있거나 카드 자리가 비어 있으면 날리지 않는다", () => {
    setup({ hidden: true });
    expect(flyPaper(card() as unknown as HTMLElement, rect(300, 60, 500, 80), opts)).toBe(false);
    setup();
    expect(flyPaper(card() as unknown as HTMLElement, rect(0, 0, 0, 0), opts)).toBe(false);
  });
});
