import { createElement, forwardRef, memo } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { resolveComponent } from "@/lib/clientDynamic";

/**
 * dynamic 로더는 컴포넌트를 `typeof === "function"` 으로만 판정하다가
 * `memo(forwardRef(...))` 로 내보낸 하단 뉴스 시트(IntelNewsSheet)를 불러오지 못해
 * 화면 전체가 "dynamic import did not resolve a component" 오류 경계에 걸렸다(2026-12-31).
 */
describe("clientDynamic resolveComponent — memo·forwardRef·lazy 컴포넌트도 인정한다", () => {
  const Plain = () => createElement("div", null, "ok");
  const Memoized = memo(Plain);
  const Forwarded = forwardRef<HTMLDivElement, { label?: string }>(function Forwarded(props, ref) {
    return createElement("div", { ref, "data-label": props.label ?? "x" });
  });
  const MemoForwarded = memo(Forwarded);

  it("일반 함수 컴포넌트·{ default }·이름 있는 내보내기는 그대로 통과한다", () => {
    expect(resolveComponent(Plain)).toBe(Plain);
    expect(resolveComponent({ default: Plain })).toBe(Plain);
    expect(resolveComponent({ A: Memoized, B: Plain } as never)).toBe(Memoized);
  });

  it("memo(forwardRef(...)) 를 직접 넘겨도 컴포넌트로 인정한다", () => {
    expect(resolveComponent(MemoForwarded as never)).toBe(MemoForwarded);
    expect(resolveComponent({ default: MemoForwarded } as never)).toBe(MemoForwarded);
    expect(resolveComponent({ IntelNewsSheet: MemoForwarded } as never)).toBe(MemoForwarded);
  });

  it("memo 컴포넌트는 실제로 렌더된다", () => {
    const resolved = resolveComponent<{ label?: string }>(MemoForwarded as never);
    expect(renderToStaticMarkup(createElement(resolved, { label: "hi" }))).toContain('data-label="hi"');
  });

  it("컴포넌트가 아니면 던진다", () => {
    expect(() => resolveComponent({ nope: 1 } as never)).toThrow(
      "dynamic import did not resolve a component",
    );
    expect(() => resolveComponent(null as never)).toThrow(
      "dynamic import did not resolve a component",
    );
  });
});
