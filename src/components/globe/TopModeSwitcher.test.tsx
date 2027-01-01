import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TopModeSwitcher, topModeOptionLabel, topModeSubtitle } from "@/components/globe/TopModeSwitcher";
import { DEFAULT_LAYER_PREFS, type LayerPrefs } from "@/lib/layerPrefs";

function html(prefs: Partial<LayerPrefs> = DEFAULT_LAYER_PREFS, compact = false, selectedMode: "tactical" | null = null): string {
  return renderToStaticMarkup(
    createElement(TopModeSwitcher, {
      lang: "ko",
      prefs,
      selectedMode,
      onSelectMode: () => undefined,
      compact,
    }),
  ).replace(/<!-- -->/g, "");
}

describe("TopModeSwitcher — 상단 4모드 한 줄", () => {
  it("1 시장 · 2 예측 | 3 전황 · 4 인프라 네 칸과 가운데 구분선이 늘 보인다", () => {
    const out = html();
    expect(out).toContain("data-top-mode-switcher");
    for (const id of ["trader", "prediction", "tactical", "observe"]) {
      expect(out).toContain(`data-top-mode-option="${id}"`);
    }
    expect(out).toContain("data-top-mode-divider=\"physical\"");
    expect(out).toContain("시장");
    expect(out).toContain("예측");
    // 모드 3은 사용자가 확정한 이름 「전황」 — 「분쟁」이 아니다
    expect(out).toContain("전황");
    expect(out).not.toContain("분쟁");
    expect(out).toContain("인프라");
    // 번호 1·2·3·4
    for (const n of ["1", "2", "3", "4"]) expect(out).toContain(`>${n}<`);
  });

  it("지금 모드 버튼만 aria-pressed=true 이고 1줄 부제가 붙는다", () => {
    const out = html(DEFAULT_LAYER_PREFS, false, "tactical");
    const tacticalBtn = out.slice(out.indexOf('data-top-mode-option="tactical"'), out.indexOf('data-top-mode-option="observe"'));
    expect(tacticalBtn).toContain('aria-pressed="true"');
    const traderBtn = out.slice(out.indexOf('data-top-mode-option="trader"'), out.indexOf('data-top-mode-option="prediction"'));
    expect(traderBtn).toContain('aria-pressed="false"');
    expect(out).toContain("data-top-mode-subtitle");
    expect(out).toContain("지금 창 · 3 전황 — 전선·교전·타격 실시간");
  });

  it("좁은 화면(compact)에서는 부제를 접고 버튼 줄만 남긴다", () => {
    const out = html(DEFAULT_LAYER_PREFS, true, "tactical");
    expect(out).toContain("data-top-mode-switcher");
    expect(out).not.toContain("data-top-mode-subtitle");
  });

  it("부제·이름 도우미 — 직접 맞춘 레이어도 사람 말로", () => {
    expect(topModeOptionLabel("tactical", "ko")).toBe("3 전황");
    expect(topModeOptionLabel("observe", "en")).toBe("4 Infra");
    expect(topModeSubtitle(null, "ko")).toContain("직접 맞춘 레이어");
    expect(topModeSubtitle("observe", "ko")).toContain("해저케이블");
  });
});
