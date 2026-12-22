import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isImeComposingKey } from "@/lib/imeKeyGuard";

const read = (f: string) => readFileSync(join(__dirname, "..", "..", f), "utf8");

describe("한글 IME 조합 중 키 가드", () => {
  it("isComposing이면 막는다 — 합성 이벤트·네이티브 모두", () => {
    expect(isImeComposingKey({ isComposing: true })).toBe(true);
    expect(isImeComposingKey({ nativeEvent: { isComposing: true } })).toBe(true);
    expect(isImeComposingKey({ isComposing: false, nativeEvent: { isComposing: false } })).toBe(false);
  });

  it("keyCode 229(조합 키)와 key Process도 막는다", () => {
    expect(isImeComposingKey({ keyCode: 229 })).toBe(true);
    expect(isImeComposingKey({ nativeEvent: { keyCode: 229 } })).toBe(true);
    expect(isImeComposingKey({ key: "Process" })).toBe(true);
    expect(isImeComposingKey({ key: "Enter", keyCode: 13, isComposing: false })).toBe(false);
  });

  it("보통 키(Enter·Arrow·Escape·/)는 조합 중이 아니면 통과시킨다", () => {
    for (const key of ["Enter", "ArrowUp", "ArrowDown", "Escape", "/"]) {
      expect(isImeComposingKey({ key, keyCode: key === "Enter" ? 13 : 0 })).toBe(false);
    }
  });
});

describe("HoverNav 검색 입력·단축키 IME 가드 위치", () => {
  it("검색 input onKeyDown은 Escape·Arrow·Enter를 가로채기 전에 IME 조합을 가드한다", () => {
    const nav = read("src/components/HoverNav.tsx");
    expect(nav).toContain("if (isImeComposingKey(event)) return;");
    const inputGuard = nav.indexOf("if (isImeComposingKey(event)) return;");
    const escape = nav.indexOf('if (event.key === "Escape")');
    const arrows = nav.indexOf('if (event.key === "ArrowDown" || event.key === "ArrowUp")');
    const enter = nav.indexOf('if (event.key === "Enter" && paletteOpen)');
    expect(inputGuard).toBeGreaterThan(-1);
    expect(escape).toBeGreaterThan(inputGuard);
    expect(arrows).toBeGreaterThan(inputGuard);
    expect(enter).toBeGreaterThan(inputGuard);
  });

  it("전역 / · ⌘K 핸들러도 조합 중이면 가로채지 않고, 입력창에서는 /를 글자로 둔다", () => {
    const nav = read("src/components/HoverNav.tsx");
    expect(nav).toContain("if (event.defaultPrevented || isImeComposingKey(event)) return;");
    expect(nav).toContain(
      'const isSlash = event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !typing;',
    );
    expect(nav).toContain(
      'target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable',
    );
    expect(nav).toContain('import { isImeComposingKey } from "@/lib/imeKeyGuard";');
  });

  it("가드 헬퍼가 isComposing · keyCode 229 · Process를 모두 본다", () => {
    const guard = read("src/lib/imeKeyGuard.ts");
    expect(guard).toContain("isComposing === true");
    expect(guard).toContain("keyCode === 229");
    expect(guard).toContain('key === "Process"');
    expect(guard).toContain("nativeEvent");
  });
});
