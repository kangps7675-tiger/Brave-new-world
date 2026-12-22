import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DomainGateOverlay } from "@/components/DomainGateOverlay";
import { PurposeJobOverlay } from "@/components/PurposeJobOverlay";
import { LiteModeChip, liteModeChipLabel } from "@/components/globe/LiteModeChip";
import { t } from "@/lib/uiStrings";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

describe("라이트 모드(저사양) — 이름 통일", () => {
  it("입장 화면 라벨은 「라이트 모드 (저사양)」 / 「Lite mode」이고 「초기화」 표현은 없다", () => {
    expect(t("domainUltraLiteLabel", "ko")).toBe("라이트 모드 (저사양)");
    expect(t("domainUltraLiteLabel", "en")).toBe("Lite mode");
    expect(t("domainGateDetailHint", "ko")).not.toMatch(/초기화/);
    expect(t("domainGateDetailHint", "en")).not.toMatch(/Init mode/i);
    expect(t("domainUltraLiteOnHint", "ko")).toContain("라이트 모드");
    expect(t("domainUltraLiteOnHint", "en")).toContain("Lite mode");
    expect(t("domainUltraLiteOffHint", "ko")).toContain("일반 모드");
    expect(t("domainUltraLiteOffHint", "en")).toContain("Standard mode");
    expect(t("domainUltraLiteHook", "ko")).not.toMatch(/초기화/);
    expect(t("domainUltraLiteHook", "en")).not.toMatch(/Init mode/i);
  });

  it("레이어 패널·경고·자동 전환 문구도 「라이트 모드」 / 「Lite mode」로 맞춘다", () => {
    expect(t("layerUltraLiteToggle", "ko")).toBe("라이트 모드 (저사양)");
    expect(t("layerUltraLiteToggle", "en")).toBe("Lite mode");
    expect(t("layerUltraLiteHint", "ko")).toContain("라이트 모드");
    expect(t("layerUltraLiteHint", "en")).toContain("Lite mode");
    expect(t("entryCautionLagBody", "ko")).toContain("라이트 모드");
    expect(t("entryCautionLagBody", "en")).toContain("Lite mode");
    expect(t("layerCapWarnUltra", "ko")).toContain("라이트 모드");
    expect(t("ultraLiteOfferTitle", "ko")).toContain("라이트 모드");
    expect(t("ultraLiteOfferTitle", "en")).toContain("Lite mode");
  });

  it("uiStrings에 옛 이름(초기화 모드 / Init mode / Ultra-Lite 노출 문구)이 남아 있지 않다", () => {
    const src = read("../../lib/uiStrings.ts");
    expect(src).not.toMatch(/초기화 모드/);
    expect(src).not.toMatch(/Init mode/);
    expect(src).not.toMatch(/["']Ultra-Lite/);
    expect(src).not.toMatch(/Ultra-Lite 모드/);
  });

  it("DomainGateOverlay는 새 라벨을 노출하고 옛 「초기화 모드」를 쓰지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(DomainGateOverlay, { onSelect: () => undefined }),
    );
    expect(html).toContain("라이트 모드 (저사양)");
    expect(html).not.toContain("초기화 모드");
    expect(html).not.toContain("Init mode");
  });
});

describe("라이트 모드 상단 상시 토글 칩", () => {
  it("꺼짐은 「라이트」, 켜짐은 「라이트 ON」 (EN Lite / Lite ON)이고 툴팁·aria-label이 붙는다", () => {
    expect(liteModeChipLabel(false, "ko")).toBe("라이트");
    expect(liteModeChipLabel(true, "ko")).toBe("라이트 ON");
    expect(liteModeChipLabel(false, "en")).toBe("Lite");
    expect(liteModeChipLabel(true, "en")).toBe("Lite ON");

    const off = renderToStaticMarkup(
      createElement(LiteModeChip, { lang: "ko", on: false, onToggle: () => undefined }),
    );
    expect(off).toContain('data-lite-mode-chip');
    expect(off).toContain('aria-pressed="false"');
    expect(off).toContain('aria-label="버벅이면 켜세요 — 무거운 레이어·효과 자동 OFF"');
    expect(off).toContain('title="버벅이면 켜세요 — 무거운 레이어·효과 자동 OFF"');
    expect(off).toContain(">라이트</span>");
    expect(off).not.toContain("라이트 ON");

    const on = renderToStaticMarkup(
      createElement(LiteModeChip, { lang: "ko", on: true, onToggle: () => undefined }),
    );
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain(">라이트 ON</span>");

    const en = renderToStaticMarkup(
      createElement(LiteModeChip, { lang: "en", on: true, onToggle: () => undefined }),
    );
    expect(en).toContain('aria-label="Turn on if laggy — turns off heavy layers &amp; effects"');
    expect(en).toContain(">Lite ON</span>");
  });

  it("칩 클릭은 기존 핸들러를 뒤집어 부른다 — 새 저장 로직을 만들지 않는다", () => {
    const chip = read("./LiteModeChip.tsx");
    expect(chip).toContain("onClick={() => onToggle(!on)}");
    expect(chip).toContain('variant === "menu"');
    expect(chip).toContain("onToggle(!on);");
    // 저장은 GlobeDashboard의 기존 핸들러가 그대로 한다
    const dash = read("../GlobeDashboard.tsx");
    const chrome = dash.slice(dash.indexOf("<DashboardTopChrome"), dash.indexOf("<DashboardTopChrome") + 4000);
    expect(chrome).toContain("onUltraLiteToggle={handleUltraLiteToggle}");
    const handler = dash.slice(
      dash.indexOf("const handleUltraLiteToggle"),
      dash.indexOf("const handleUltraLiteToggle") + 900,
    );
    expect(handler).toContain("setUltraLite(on)");
    expect(handler).toContain("savePerfPrefs({ ultraLite: on })");
  });

  it("DashboardTopChrome은 넓은 화면엔 상단 칩, 좁은 화면(compact)엔 ☰ 메뉴 항목으로 노출한다", () => {
    const chrome = read("./DashboardTopChrome.tsx");
    expect(chrome).toContain("import { LiteModeChip }");
    expect(chrome).toContain("onUltraLiteToggle?: (on: boolean) => void");
    // 상단 바 오른쪽 — compact가 아닐 때만
    const topMarker = "{!isCompactUi && onUltraLiteToggle ?";
    const topAt = chrome.indexOf(topMarker);
    expect(topAt).toBeGreaterThan(-1);
    const topChip = chrome.slice(topAt, topAt + 400);
    expect(topChip).toContain("<LiteModeChip");
    expect(topChip).toContain("onToggle={onUltraLiteToggle}");
    // PRO 배지·상황 알약과 같은 오른쪽 묶음 안, PRO 배지 바로 앞에 선다
    expect(topAt).toBeLessThan(chrome.indexOf("data-beta-pro-badge"));
    expect(topAt).toBeGreaterThan(chrome.indexOf('<div className="flex shrink-0 items-center gap-2">'));
    // ☰ 메뉴 안 항목
    expect(chrome).toContain('variant="menu"');
    expect(chrome).toContain("onAfterToggle={closeMenu}");
    // 상단 칩과 메뉴 항목 둘 다 있다 — 같은 LiteModeChip을 재사용한다
    expect(chrome.split("<LiteModeChip").length - 1).toBe(2);
  });
});

describe("첫 진입 온보딩 카드 1줄 안내", () => {
  it("「무엇을 볼까요?」 카드에 상단 [라이트] 버튼 안내가 붙는다 (KO/EN)", () => {
    const ko = renderToStaticMarkup(
      createElement(PurposeJobOverlay, { lang: "ko", onSelect: () => undefined }),
    );
    expect(ko).toContain("data-purpose-job-lite-hint");
    expect(ko).toContain("버벅이면 상단 [라이트] 버튼으로 가볍게 전환할 수 있어요.");
    expect(ko).not.toContain("초기화 모드");

    const en = renderToStaticMarkup(
      createElement(PurposeJobOverlay, { lang: "en", onSelect: () => undefined }),
    );
    expect(en).toContain("If it lags, tap the [Lite] chip at the top to switch to a lighter view.");
  });
});
