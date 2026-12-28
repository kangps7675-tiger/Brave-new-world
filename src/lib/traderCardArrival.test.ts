import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  TRADER_CARD_ARRIVE_MAX,
  TRADER_CARD_ARRIVE_MS,
  createTraderCardArrival,
} from "@/lib/traderCardArrival";

/**
 * 3키 트레이딩 월 좌측 속보 — 새 카드 흰 깜빡임 → 적재 모션 (2026-12-28 필성 지시).
 *  - 첫 마운트(초기 로드)에는 깜빡이지 않는다 — 기준선만 잡는다
 *  - 그 뒤 폴링·뉴스 갱신으로 처음 보는 id가 들어오면 잠깐 active가 됐다가 타이머가 끝나면 풀린다
 *  - 한 번에 쏟아져도 상한(TRADER_CARD_ARRIVE_MAX)까지만 깜빡인다
 *  - CSS는 선명한 흰색(#ffffff) · 0.6~0.9초 · reduced-motion 정적
 */

afterEach(() => {
  vi.useRealTimers();
});

describe("createTraderCardArrival — 새 카드 id 판정과 타이머", () => {
  it("① 첫 update(초기 로드)는 기준선만 잡고 아무 카드도 깜빡이지 않는다", () => {
    vi.useFakeTimers();
    const changed: Array<ReadonlySet<string>> = [];
    const c = createTraderCardArrival((active) => changed.push(active));

    expect(c.update(["a", "b", "c"])).toEqual([]);
    expect(c.active().size).toBe(0);
    expect(changed).toEqual([]);
    vi.advanceTimersByTime(TRADER_CARD_ARRIVE_MS * 2);
    expect(c.active().size).toBe(0);
    expect(changed).toEqual([]);
  });

  it("② 새 id가 도착하면 발동하고, 타이머가 끝나면 해제된다", () => {
    vi.useFakeTimers();
    const changed: Array<ReadonlySet<string>> = [];
    const c = createTraderCardArrival((active) => changed.push(active));

    c.update(["a", "b"]); // 초기 기준선
    expect(c.update(["new-1", "a", "b"])).toEqual(["new-1"]);
    expect([...c.active()]).toEqual(["new-1"]);
    expect(changed).toHaveLength(1);
    expect([...changed[0]!]).toEqual(["new-1"]);

    // 아직 모션 중 — 타이머가 끝나기 전에는 active 그대로
    vi.advanceTimersByTime(TRADER_CARD_ARRIVE_MS - 1);
    expect(c.active().has("new-1")).toBe(true);

    // 타이머 종료 → 해제 + 변화 통지
    vi.advanceTimersByTime(1);
    expect(c.active().size).toBe(0);
    expect(changed).toHaveLength(2);
    expect(changed[1]!.size).toBe(0);
  });

  it("한 번 본 id는 빠졌다 돌아와도 다시 깜빡이지 않는다", () => {
    vi.useFakeTimers();
    const c = createTraderCardArrival(() => {});
    c.update(["a", "b"]);
    expect(c.update(["c", "a"])).toEqual(["c"]);
    vi.advanceTimersByTime(TRADER_CARD_ARRIVE_MS);
    expect(c.update(["a", "b"])).toEqual([]);
    expect(c.update(["b", "c", "a"])).toEqual([]);
    expect(c.active().size).toBe(0);
  });

  it("한 번에 쏟아지면 상위 안전 상한까지만 깜빡인다", () => {
    vi.useFakeTimers();
    const c = createTraderCardArrival(() => {});
    c.update(["a"]);
    const many = Array.from({ length: 12 }, (_, i) => `n${i}`);
    expect(c.update(["a", ...many])).toEqual(many.slice(0, TRADER_CARD_ARRIVE_MAX));
    expect(c.active().size).toBe(TRADER_CARD_ARRIVE_MAX);
    expect(TRADER_CARD_ARRIVE_MAX).toBeLessThanOrEqual(8);
    vi.advanceTimersByTime(TRADER_CARD_ARRIVE_MS);
    expect(c.active().size).toBe(0);
  });

  it("destroy는 남은 타이머를 정리한다", () => {
    vi.useFakeTimers();
    const changed: Array<ReadonlySet<string>> = [];
    const c = createTraderCardArrival((active) => changed.push(active));
    c.update(["a"]);
    c.update(["a", "fresh"]);
    expect(c.active().has("fresh")).toBe(true);
    const before = changed.length;
    c.destroy();
    expect(c.active().size).toBe(0);
    vi.advanceTimersByTime(TRADER_CARD_ARRIVE_MS * 2);
    expect(changed.length).toBe(before); // 언마운트 뒤에는 상태 통지가 가지 않는다
  });
});

describe("새 카드 흰 깜빡임 → 적재 모션 CSS·배선", () => {
  const css = fs.readFileSync(path.resolve(__dirname, "../app/globals.css"), "utf8");
  const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, "..", rel), "utf8");

  it("선명한 흰색(#ffffff) 테두리·0.6~0.9초 · 한 번만 재생", () => {
    const enter = /\.cv-trader-card-arrive\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(enter).toContain("animation: cv-trader-card-enter 820ms");
    expect(enter).toContain("animation-iteration-count: 1");
    expect(enter).not.toContain("infinite");
    const after = /\.cv-trader-card-arrive::after\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(after).toContain("border: 1px solid #ffffff");
    expect(after).toContain("animation: cv-trader-card-blink");
    expect(after).toContain("animation-iteration-count: 1");
    expect(after).not.toContain("infinite");
    // 820ms — 0.6~0.9초 창 안. 깜빡임(560ms)은 그 안에서 끝난다
    expect(TRADER_CARD_ARRIVE_MS).toBe(820);
    expect(TRADER_CARD_ARRIVE_MS).toBeGreaterThanOrEqual(600);
    expect(TRADER_CARD_ARRIVE_MS).toBeLessThanOrEqual(900);
  });

  it("prefers-reduced-motion에서는 애니메이션·깜빡임 판을 끄고 정적으로 둔다", () => {
    const media = /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.cv-trader-card-arrive\s*\{[^}]*\}[^}]*\.cv-trader-card-arrive::after\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(media).toContain("animation: none");
    expect(media).toContain("display: none");
  });

  it("좌측 속보 두 조각(뉴스 불릿·기업 속보)이 같은 훅과 클래스를 쓴다", () => {
    for (const file of [
      "components/globe/traderWall/TraderNewsColumns.tsx",
      "components/globe/traderWall/TraderCorporateColumns.tsx",
    ]) {
      const src = read(file);
      expect(src, file).toContain("useTraderCardArrival");
      expect(src, file).toContain("cv-trader-card-arrive");
      expect(src, file).toContain("data-trader-card-arrive=");
      expect(src, file).toContain("relative");
    }
    const hook = read("components/globe/traderWall/useTraderCardArrival.ts");
    expect(hook).toContain("useRef<TraderCardArrival | null>(null)");
    expect(hook).toContain("createTraderCardArrival");
    expect(hook).toContain("controllerRef.current?.destroy()");
    expect(hook).toContain("}, [ids]);");
    // 새 타이머 외의 폴링 주기는 건드리지 않는다
    expect(hook).not.toContain("setInterval");
    expect(hook).not.toContain("Math.random");
  });

  it("초기 목록은 기준선으로만 세고 새 id만 발동한다(컨트롤러 소스)", () => {
    const lib = read("lib/traderCardArrival.ts");
    expect(lib).toContain("if (seen === null)");
    expect(lib).toContain("return {");
    expect(lib).toContain("takeFreshCardIds(seen, ids).slice(0, Math.max(0, max))");
    expect(lib).toContain("setTimeout(() => expire(id), clearMs)");
    expect(lib).toContain("clearTimeout(timer)");
  });
});
