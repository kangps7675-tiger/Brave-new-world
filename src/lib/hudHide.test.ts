import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HudHideToggle } from "@/components/globe/HudHideToggle";
import {
  HUD_HIDDEN_BODY_ATTR,
  HUD_KEEP_ATTR,
  isHudHideKey,
  shouldIgnoreHudHideKey,
  shouldToggleHudHideOnKeyDown,
  syncHudHiddenAttribute,
  toggleHudHidden,
} from "@/lib/hudHide";

const read = (f: string) => readFileSync(join(__dirname, "..", "..", f), "utf8");

function fakeElement(opts: { matches?: boolean; contentEditable?: boolean } = {}): Element {
  const el = {
    isContentEditable: opts.contentEditable === true,
    closest: (selector: string) => (opts.matches && selector.includes("input") ? el : null),
  };
  return el as unknown as Element;
}

describe("HUD 숨김 토글 상태", () => {
  it("켜면 꺼지고 다시 켜면 원래대로 돌아온다", () => {
    expect(toggleHudHidden(false)).toBe(true);
    expect(toggleHudHidden(true)).toBe(false);
    expect(toggleHudHidden(toggleHudHidden(false))).toBe(false);
  });

  it("body 속성을 켜고 끈다", () => {
    const attrs = new Map<string, string>();
    const body = {
      setAttribute: (name: string, value: string) => {
        attrs.set(name, value);
      },
      removeAttribute: (name: string) => {
        attrs.delete(name);
      },
    };
    syncHudHiddenAttribute(true, body);
    expect(attrs.get(HUD_HIDDEN_BODY_ATTR)).toBe("true");
    syncHudHiddenAttribute(false, body);
    expect(attrs.has(HUD_HIDDEN_BODY_ATTR)).toBe(false);
    expect(() => syncHudHiddenAttribute(true, null)).not.toThrow();
  });
});

describe("H 단축키", () => {
  it("h · H · 한글 자판(KeyH) 모두 받는다", () => {
    expect(isHudHideKey({ key: "h", code: "KeyH" })).toBe(true);
    expect(isHudHideKey({ key: "H", code: "KeyH" })).toBe(true);
    expect(isHudHideKey({ key: "ㅗ", code: "KeyH" })).toBe(true);
  });

  it("다른 키와 수정키 조합, 키 반복, 조합 중 입력은 받지 않는다", () => {
    expect(isHudHideKey({ key: "g", code: "KeyG" })).toBe(false);
    expect(isHudHideKey({ key: "h", code: "KeyH", ctrlKey: true })).toBe(false);
    expect(isHudHideKey({ key: "h", code: "KeyH", metaKey: true })).toBe(false);
    expect(isHudHideKey({ key: "h", code: "KeyH", altKey: true })).toBe(false);
    expect(isHudHideKey({ key: "h", code: "KeyH", repeat: true })).toBe(false);
    expect(isHudHideKey({ key: "h", code: "KeyH", isComposing: true })).toBe(false);
    expect(isHudHideKey({ key: "h", code: "KeyH", defaultPrevented: true })).toBe(false);
  });

  it("입력창·텍스트 영역·contentEditable에 포커스가 있으면 무시한다", () => {
    const plain = fakeElement();
    const input = fakeElement({ matches: true });
    const editable = fakeElement({ contentEditable: true });
    expect(shouldIgnoreHudHideKey(plain, plain)).toBe(false);
    expect(shouldIgnoreHudHideKey(input, plain)).toBe(true);
    expect(shouldIgnoreHudHideKey(plain, input)).toBe(true);
    expect(shouldIgnoreHudHideKey(editable, plain)).toBe(true);
    expect(shouldIgnoreHudHideKey(plain, editable)).toBe(true);
  });

  it("입력 중이 아니면 H로 뒤집고, 입력 중이면 가만히 둔다", () => {
    const plain = fakeElement();
    const input = fakeElement({ matches: true });
    expect(shouldToggleHudHideOnKeyDown({ key: "h", code: "KeyH" }, plain, plain)).toBe(true);
    expect(shouldToggleHudHideOnKeyDown({ key: "h", code: "KeyH" }, input, input)).toBe(false);
    expect(shouldToggleHudHideOnKeyDown({ key: "x", code: "KeyX" }, plain, plain)).toBe(false);
  });
});

describe("HUD 숨김 연결", () => {
  it("지구본 캔버스는 숨김 중에도 남는 data-hud-keep 표시를 단다", () => {
    expect(read("src/components/globe/GlobeMapCanvas.tsx")).toContain(`data-hud-keep`);
    expect(read("src/app/globals.css")).toContain(`body[${HUD_HIDDEN_BODY_ATTR}="true"] *`);
    expect(read("src/app/globals.css")).toContain(`[${HUD_KEEP_ATTR}]`);
    expect(read("src/components/GlobeDashboard.tsx")).toContain("<HudHideToggle");
    expect(read("src/components/GlobeDashboard.tsx")).toContain("shouldToggleHudHideOnKeyDown");
  });

  it("토글 단추는 숨김 상태에 따라 아이콘과 눌림 상태를 바꾼다", () => {
    const shown = renderToStaticMarkup(
      createElement(HudHideToggle, { hidden: false, lang: "ko", onToggle: () => {} }),
    );
    expect(shown).toContain('aria-pressed="false"');
    expect(shown).toContain("화면 UI 숨기기 (H)");
    expect(shown).toContain(`${HUD_KEEP_ATTR}="true"`);
    expect(shown).not.toContain("M3 3l18 18");

    const hidden = renderToStaticMarkup(
      createElement(HudHideToggle, { hidden: true, lang: "en", onToggle: () => {} }),
    );
    expect(hidden).toContain('aria-pressed="true"');
    expect(hidden).toContain("Show the interface (H)");
    expect(hidden).toContain("M3 3l18 18");
  });
});
