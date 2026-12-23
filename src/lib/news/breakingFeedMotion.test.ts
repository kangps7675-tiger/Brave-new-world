import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BREAKING_FEED_ROW_HIGHLIGHT_MS,
  EMPTY_BREAKING_FEED_SEEN,
  advanceBreakingFeedSeen,
  breakingFeedRowMotionEnabled,
} from "@/lib/news/breakingFeedMotion";

/**
 * 하단 「속보 피드」 상단 적재 모션 — 첫 목록은 기준선, 폴링으로 새로 온 id만 새 행.
 * 기존 행은 다시 마운트되지 않고(key 고정) 새 행에만 transform/opacity 모션이 붙는다.
 */

describe("속보 피드 새 행 추적 — 첫 묶음은 기준선, 이후 새 id만 fresh", () => {
  it("첫 목록의 모든 항목은 seen으로만 표시하고 fresh는 비어 있다 — 첫 화면 전체가 새 소식처럼 튀지 않는다", () => {
    const first = advanceBreakingFeedSeen(EMPTY_BREAKING_FEED_SEEN, ["n-new", "n-old", "n-mid"]);
    expect(first.fresh).toEqual([]);
    expect(first.state.hydrated).toBe(true);
    expect([...first.state.seen].sort()).toEqual(["n-mid", "n-new", "n-old"]);
  });

  it("첫 응답이 비어 있다가 첫 실제 묶음이 와도 그 묶음은 애니메이션하지 않는다", () => {
    const empty = advanceBreakingFeedSeen(EMPTY_BREAKING_FEED_SEEN, []);
    expect(empty.state).toBe(EMPTY_BREAKING_FEED_SEEN);
    expect(empty.fresh).toEqual([]);

    const firstReal = advanceBreakingFeedSeen(empty.state, ["a", "b"]);
    expect(firstReal.fresh).toEqual([]);
    expect(firstReal.state.hydrated).toBe(true);
    expect([...firstReal.state.seen].sort()).toEqual(["a", "b"]);
  });

  it("다음 폴링에서는 새로 들어온 id만 fresh로 돌려주고 기존 id는 seen에 남는다", () => {
    const first = advanceBreakingFeedSeen(EMPTY_BREAKING_FEED_SEEN, ["n-old", "n-mid"]);
    const poll = advanceBreakingFeedSeen(first.state, ["n-newest", "n-old", "n-mid"]);
    expect(poll.fresh).toEqual(["n-newest"]);
    expect([...poll.state.seen].sort()).toEqual(["n-mid", "n-newest", "n-old"]);
  });

  it("중복·재정렬된 기존 id는 다시 애니메이션하지 않고, 변화가 없으면 state 참조도 유지한다", () => {
    const first = advanceBreakingFeedSeen(EMPTY_BREAKING_FEED_SEEN, ["n-old", "n-mid"]);
    const poll = advanceBreakingFeedSeen(first.state, ["n-newest", "n-old", "n-mid"]);
    const reordered = advanceBreakingFeedSeen(poll.state, [
      "n-old",
      "n-newest",
      "n-mid",
      "n-newest",
    ]);
    expect(reordered.fresh).toEqual([]);
    expect(reordered.state).toBe(poll.state);
  });

  it("목록에서 빠졌다 돌아온 id는 다시 새 행으로 치지 않는다", () => {
    const first = advanceBreakingFeedSeen(EMPTY_BREAKING_FEED_SEEN, ["a", "b"]);
    const withNew = advanceBreakingFeedSeen(first.state, ["c", "a", "b"]);
    expect(withNew.fresh).toEqual(["c"]);

    const dropped = advanceBreakingFeedSeen(withNew.state, ["b", "a"]);
    expect(dropped.fresh).toEqual([]);
    const returned = advanceBreakingFeedSeen(dropped.state, ["c", "b", "a"]);
    expect(returned.fresh).toEqual([]);
    expect(returned.state).toBe(dropped.state);
  });
});

describe("모션 줄이기·저사양 Ultra-Lite — 정적 렌더", () => {
  it("일반 모드에서만 새 행 모션을 켠다", () => {
    expect(breakingFeedRowMotionEnabled({ reducedMotion: false, ultraLite: false })).toBe(true);
    expect(breakingFeedRowMotionEnabled({ reducedMotion: true, ultraLite: false })).toBe(false);
    expect(breakingFeedRowMotionEnabled({ reducedMotion: false, ultraLite: true })).toBe(false);
    expect(breakingFeedRowMotionEnabled({ reducedMotion: true, ultraLite: true })).toBe(false);
  });

  it("컴포넌트는 reduced-motion과 Ultra-Lite를 모두 확인하고, 켤 수 없으면 새 행 표시를 건너뛴다", () => {
    const source = readFileSync(join(__dirname, "../../components/BottomIntelStack.tsx"), "utf8");
    expect(source).toContain("useReducedMotion()");
    expect(source).toContain("loadPerfPrefs().ultraLite");
    expect(source).toContain("breakingFeedRowMotionEnabled({ reducedMotion, ultraLite })");
    // 게이트가 false면 freshRowIds에 넣기 전에 빠져나간다
    const gateAt = source.indexOf("if (!breakingFeedRowMotionEnabled({ reducedMotion, ultraLite })) return;");
    const setAt = source.indexOf("setFreshRowIds((cur) => {", gateAt);
    expect(gateAt).toBeGreaterThan(-1);
    expect(setAt).toBeGreaterThan(gateAt);
  });
});

describe("상단 적재 모션 CSS — transform·opacity만, 모션 줄이기에서 정적", () => {
  const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");
  const enterBlock =
    css.match(/@keyframes breaking-feed-row-enter-keyframes\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const highlightBlock =
    css.match(/@keyframes breaking-feed-row-highlight-keyframes\s*\{[\s\S]*?\n\}/)?.[0] ?? "";

  it("등장 키프레임은 위에서 내려오는 translate3d와 opacity만 움직인다", () => {
    expect(enterBlock).not.toBe("");
    expect(enterBlock).toContain("translate3d(0, -14px, 0)");
    expect(enterBlock).toContain("translate3d(0, 0, 0)");
    expect(enterBlock).toContain("opacity: 0");
    expect(enterBlock).toContain("opacity: 1");
    // 렌더링 최적화 — box-shadow·filter·blur 애니메이션 금지
    expect(enterBlock).not.toMatch(/box-shadow|filter|blur/i);
  });

  it("하이라이트 키프레임은 opacity만 움직인다", () => {
    expect(highlightBlock).not.toBe("");
    expect(highlightBlock).toContain("opacity: 0");
    expect(highlightBlock).toContain("opacity: 1");
    expect(highlightBlock).not.toMatch(/box-shadow|filter|blur|transform/i);
  });

  it("새 행 클래스는 1회 등장 + 1회 하이라이트이고, 시간이 JS 정리 시간과 맞다", () => {
    expect(BREAKING_FEED_ROW_HIGHLIGHT_MS).toBe(2200);
    expect(css).toMatch(
      /\.breaking-feed-row--new\s*\{[^}]*animation:\s*breaking-feed-row-enter-keyframes\s+340ms[^}]*animation-iteration-count:\s*1/,
    );
    expect(css).toMatch(
      /\.breaking-feed-row--new::before\s*\{[^}]*animation:\s*breaking-feed-row-highlight-keyframes\s+2200ms[^}]*animation-iteration-count:\s*1/,
    );
    // ::before 하이라이트는 opacity 0에서 시작·끝난다(정적으로 꺼도 흔적 없음)
    expect(css).toMatch(/\.breaking-feed-row--new::before\s*\{[^}]*opacity:\s*0/);
  });

  it("모션 줄이기에서는 등장 모션과 하이라이트를 animation:none으로 끄고 opacity 0으로 둔다", () => {
    const at = css.indexOf(".breaking-feed-row--new {");
    expect(at).toBeGreaterThan(-1);
    const tail = css.slice(at, at + 2600);
    expect(tail).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{/);
    expect(tail).toMatch(
      /\.breaking-feed-row--new,\s*\.breaking-feed-row--new::before\s*\{\s*animation:\s*none\s*!important;/,
    );
    expect(tail).toMatch(/\.breaking-feed-row--new::before\s*\{\s*opacity:\s*0;/);
  });
});
