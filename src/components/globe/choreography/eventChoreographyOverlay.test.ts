import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveChoreographyTarget } from "@/lib/motion/choreographyTarget";
import { CHOREOGRAPHY_PRIORITY } from "@/lib/motion/eventChoreography";

const root = join(__dirname, "../../../..");
const read = (relative: string) => readFileSync(join(root, relative), "utf8");

/** 최소 가짜 Element — closest/querySelector/속성만 흉내 낸다 */
type FakeEl = {
  attrs: Record<string, string>;
  text?: string;
  rect?: { left: number; top: number; width: number; height: number };
  matches: Set<string>;
  children?: Record<string, FakeEl[]>;
  parent?: FakeEl | null;
  closest(sel: string): FakeEl | null;
  getAttribute(name: string): string | null;
  querySelector(sel: string): FakeEl | null;
  querySelectorAll(sel: string): FakeEl[];
  getBoundingClientRect(): { left: number; top: number; right: number; bottom: number; width: number; height: number };
  textContent: string | null;
};

function fakeEl(init: {
  matches: string[];
  attrs?: Record<string, string>;
  text?: string;
  rect?: { left: number; top: number; width: number; height: number };
  children?: Record<string, FakeEl[]>;
  parent?: FakeEl | null;
}): FakeEl {
  const el: FakeEl = {
    attrs: init.attrs ?? {},
    text: init.text,
    rect: init.rect,
    matches: new Set(init.matches),
    children: init.children ?? {},
    parent: init.parent ?? null,
    closest(sel: string) {
      const parts = sel.split(",").map((s) => s.trim());
      let cur: FakeEl | null = el;
      while (cur) {
        if (parts.some((p) => cur!.matches.has(p))) return cur;
        cur = cur.parent ?? null;
      }
      return null;
    },
    getAttribute: (name) => el.attrs[name] ?? null,
    querySelector: (sel) => el.children?.[sel]?.[0] ?? null,
    querySelectorAll: (sel) => el.children?.[sel] ?? [],
    getBoundingClientRect() {
      const r = el.rect ?? { left: 0, top: 0, width: 0, height: 0 };
      return { ...r, right: r.left + r.width, bottom: r.top + r.height };
    },
    get textContent() {
      return el.text ?? null;
    },
  };
  return el;
}

describe("시차 연출 대상 해석 — 실제 클릭 요소에서 앵커·우선순위를 읽는다", () => {
  it("속보 카드: 판정 배지 + 시세 칩 + 안 읽은 속보는 최우선(2)", () => {
    const verdict = fakeEl({ matches: ["[data-flash-verdict]"], text: "확인" });
    const nvda = fakeEl({
      matches: ["[data-flash-ref-symbol]"],
      attrs: { "data-flash-ref-symbol": "NVDA", "data-flash-ref-change": "-1.2%" },
    });
    const card = fakeEl({
      matches: ["[data-flash-card]"],
      rect: { left: 900, top: 120, width: 320, height: 90 },
      children: { "[data-flash-verdict]": [verdict], "[data-flash-ref-symbol]": [nvda] },
    });
    const inner = fakeEl({ matches: ["span"], parent: card });
    const hit = resolveChoreographyTarget(inner as unknown as Element, 1000, 140, {
      width: 1280,
      height: 800,
    });
    expect(hit).not.toBeNull();
    expect(hit!.priority).toBe(CHOREOGRAPHY_PRIORITY.breaking);
    expect(hit!.anchor.kind).toBe("rect");
    expect(hit!.anchor.label).toBe("확인");
    expect(hit!.anchor.tickers).toEqual([{ symbol: "NVDA", change: "-1.2%" }]);
    expect(hit!.anchor.left).toBe(900);
    expect(hit!.anchor.width).toBe(320);
  });

  it("읽은 속보 카드는 일반 우선순위(1)", () => {
    const card = fakeEl({
      matches: ["[data-flash-card]"],
      attrs: { "data-flash-read": "1" },
      rect: { left: 100, top: 100, width: 300, height: 80 },
    });
    const hit = resolveChoreographyTarget(card as unknown as Element, 150, 150, {
      width: 1280,
      height: 800,
    });
    expect(hit!.priority).toBe(CHOREOGRAPHY_PRIORITY.normal);
  });

  it("하단 속보 줄: kind가 war면 최우선, 분류 이름을 콜아웃에 쓴다", () => {
    const row = fakeEl({
      matches: ["[data-breaking-feed-row]"],
      attrs: { "data-breaking-feed-row": "war" },
      rect: { left: 20, top: 600, width: 400, height: 44 },
    });
    const hit = resolveChoreographyTarget(row as unknown as Element, 30, 610, {
      width: 1280,
      height: 800,
    });
    expect(hit!.priority).toBe(CHOREOGRAPHY_PRIORITY.breaking);
    expect(hit!.anchor.label).toBe("전쟁·전선");
    expect(hit!.anchor.kind).toBe("rect");
  });

  it("지도 캔버스 클릭: 클릭 지점(point) 앵커", () => {
    const canvas = fakeEl({ matches: ["canvas"] });
    const hit = resolveChoreographyTarget(canvas as unknown as Element, 640, 400, {
      width: 1280,
      height: 800,
    });
    expect(hit!.anchor).toMatchObject({ kind: "point", left: 640, top: 400 });
    expect(hit!.priority).toBe(CHOREOGRAPHY_PRIORITY.normal);
  });

  it("관계없는 요소는 null — 아무 데나 클릭해도 연출이 뜨지 않는다", () => {
    const plain = fakeEl({ matches: ["div"] });
    expect(
      resolveChoreographyTarget(plain as unknown as Element, 10, 10, { width: 1280, height: 800 }),
    ).toBeNull();
  });

  it("화면 밖으로 걸친 큰 요소는 뷰포트 안으로 자른다", () => {
    const row = fakeEl({
      matches: ["[data-breaking-feed-row]"],
      attrs: { "data-breaking-feed-row": "market" },
      rect: { left: 1200, top: 790, width: 400, height: 100 },
    });
    const hit = resolveChoreographyTarget(row as unknown as Element, 1210, 795, {
      width: 1280,
      height: 800,
    });
    expect(hit!.anchor.left! + hit!.anchor.width!).toBeLessThanOrEqual(1280);
    expect(hit!.anchor.top! + hit!.anchor.height!).toBeLessThanOrEqual(800);
  });
});

describe("시차 연출 오버레이 배선(소스 검사)", () => {
  const overlay = read("src/components/globe/choreography/EventChoreographyOverlay.tsx");
  const css = read("src/components/globe/choreography/EventChoreographyOverlay.module.css");
  const host = read("src/components/globe/DashboardOverlayHost.tsx");
  const pulse = read("src/components/globe/realtime/LiveStreamPulse.tsx");
  const pulseCss = read("src/components/globe/realtime/LiveStreamPulse.module.css");
  const hook = read("src/hooks/useGlobeStaticLayers.ts");

  it("대시보드 오버레이 호스트가 시차 연출과 스트림 펄스를 실제로 마운트한다", () => {
    expect(host).toContain('<EventChoreographyOverlay />');
    expect(host).toContain('<LiveStreamPulse />');
    expect(host).toContain('from "@/components/globe/choreography/EventChoreographyOverlay"');
    expect(host).toContain('from "@/components/globe/realtime/LiveStreamPulse"');
  });

  it("오버레이는 문서 클릭을 캡처해 실제 요소(속보 카드·피드 줄·목록·캔버스)에 연출을 건다", () => {
    expect(overlay).toContain('document.addEventListener("click", onClick, true)');
    expect(overlay).toContain("resolveChoreographyTarget(target, event.clientX, event.clientY)");
    expect(overlay).toContain("controller.trigger({ id, priority: found.priority })");
    expect(overlay).toContain("getSharedChoreographyController()");
    expect(overlay).toContain("useSyncExternalStore(");
    expect(overlay).toContain("controller.setImmediate(!gate.animationsEnabled)");
    expect(overlay).toContain('className={`pointer-events-none fixed inset-0 overflow-hidden ${zc("toast")}`}');
    expect(overlay).toContain('data-choreo-step="focus"');
    expect(overlay).toContain('data-choreo-step="beam"');
    expect(overlay).toContain('data-choreo-step="chip"');
    expect(overlay).toContain('data-choreo-step="ripple"');
    // reduced/ultraLite(instant)면 발광선·파동은 건너뛰고 최종 상태만 남긴다
    expect(overlay).toContain('run.revealed.has("beam") && !instant');
    expect(overlay).toContain('run.revealed.has("ripple") && !instant');
  });

  it("시차 연출 CSS @keyframes는 transform·opacity만 움직인다(GPU 전용)", () => {
    const blocks = [...css.matchAll(/@keyframes\s+[\w-]+\s*\{([\s\S]*?)\n\}/g)];
    expect(blocks.length).toBeGreaterThanOrEqual(4);
    for (const [, body] of blocks) {
      const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      for (const prop of props) {
        expect(["transform", "opacity"]).toContain(prop);
      }
    }
    // 프레임 위치는 한 번만 정하는 정적 값이며 애니메이션 대상이 아니다
    expect(css).not.toMatch(/transition\s*:/);
  });

  it("스트림 펄스 CSS도 transform·opacity만 움직이고, 활동 이벤트만 듣는다(구독자 수 0 유지)", () => {
    const blocks = [...pulseCss.matchAll(/@keyframes\s+[\w-]+\s*\{([\s\S]*?)\n\}/g)];
    expect(blocks.length).toBeGreaterThanOrEqual(2);
    for (const [, body] of blocks) {
      const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      for (const prop of props) expect(["transform", "opacity"]).toContain(prop);
    }
    expect(pulse).toContain("subscribeStreamActivity(");
    expect(pulse).not.toContain(".subscribe(");
    expect(pulse).toContain("useGpuMotionGate()");
    expect(pulse).toContain("if (!pulse || !gate.animationsEnabled) return null;");
    expect(pulse).toContain("data-live-stream-pulse");
  });

  it("정적 레이어 점 필터는 Web Worker 훅(useStaticPointsForView)으로 옮겼다", () => {
    expect(hook).toContain("useStaticPointsForView(");
    expect(hook).toContain("mergedStaticPoints");
    expect(hook).not.toContain("filterStaticPointsForView(\n      merged,");
  });
});
