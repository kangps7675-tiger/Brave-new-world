import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MobileAppTabBar } from "@/components/mobile/MobileAppTabBar";
import { LeftIconDock } from "@/components/globe/LeftIconDock";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

/**
 * 예측시장 입구 깜빡임 — 어디에 붙나(데스크톱 독 · 컴팩트 상단 칩 · 모바일 「증시」 탭).
 *
 *  - 시장 관련 Flash가 뜨면 입구가 잠깐 깜빡인다(opacity 애니메이션 `.pm-flash-pulse`).
 *  - 모션 줄이기·저사양이면 정지 점(`.pm-flash-pulse-static`).
 *  - 예측시장 화면을 열면 지운다(acknowledged).
 */
describe("MobileAppTabBar — 「증시」 탭만 깜빡인다", () => {
  const render = (marketsPulse?: "none" | "pulse" | "static") =>
    renderToStaticMarkup(
      createElement(MobileAppTabBar, {
        tab: "alerts",
        onTabChange: () => {},
        en: false,
        ...(marketsPulse ? { marketsPulse } : {}),
      }),
    );

  it("marketsPulse='pulse'면 증시 칸에 깜빡임 클래스·표식이 붙는다", () => {
    const html = render("pulse");
    expect(html).toMatch(/data-mobile-app-tab="markets"[^>]*data-pm-flash-pulse="pulse"|data-pm-flash-pulse="pulse"[^>]*data-mobile-app-tab="markets"/);
    const marketsButton = html.slice(html.indexOf('data-mobile-app-tab="markets"'));
    expect(marketsButton.slice(0, 400)).toContain("pm-flash-pulse");
  });

  it("marketsPulse='static'이면 애니메이션 대신 정지 점 클래스", () => {
    const html = render("static");
    const marketsButton = html.slice(html.indexOf('data-mobile-app-tab="markets"'));
    expect(marketsButton.slice(0, 400)).toContain("pm-flash-pulse-static");
    expect(marketsButton.slice(0, 400)).not.toContain("pm-flash-pulse ");
  });

  it("기본(없음)에는 깜빡임 표식이 없다", () => {
    const html = render();
    expect(html).not.toContain("data-pm-flash-pulse");
    expect(html).not.toContain("pm-flash-pulse");
  });
});

describe("LeftIconDock — 예측시장 칸의 깜빡임", () => {
  const item = {
    id: "dock-polymarket",
    label: "예측시장",
    hint: "예측 시장 · 시장 호가창 · 방산주식",
    icon: createElement("span", { "data-test-icon": "market" }),
    active: false,
    onPress: () => {},
  };

  it("pulse면 단추에 깜빡임 클래스와 표식이 붙는다", () => {
    const html = renderToStaticMarkup(
      createElement(LeftIconDock, { en: false, items: [{ ...item, pulse: "pulse" as const }] }),
    );
    expect(html).toContain('data-pm-flash-pulse="pulse"');
    expect(html).toContain("pm-flash-pulse");
  });

  it("static이면 정지 점 클래스, none/없음이면 표식이 없다", () => {
    const stat = renderToStaticMarkup(
      createElement(LeftIconDock, { en: false, items: [{ ...item, pulse: "static" as const }] }),
    );
    expect(stat).toContain('data-pm-flash-pulse="static"');
    expect(stat).toContain("pm-flash-pulse-static");

    const none = renderToStaticMarkup(
      createElement(LeftIconDock, { en: false, items: [{ ...item, pulse: "none" as const }] }),
    );
    expect(none).not.toContain("data-pm-flash-pulse");
    expect(none).not.toContain("pm-flash-pulse");
  });
});

describe("연결 — Flash 저장소를 구독해 입구 깜빡임을 켜고, 예측시장 창을 열면 지운다", () => {
  it("왼쪽 독(DashboardTopChrome): 시장 보드 또는 큰 창이 열리면 깜빡임을 지운다", () => {
    const chrome = read("./DashboardTopChrome.tsx");
    expect(chrome).toContain("usePredictionMarketFlashPulse({");
    expect(chrome).toContain("acknowledged: marketBoardOpen || predictionMarketOpen,");
    expect(chrome).toContain("pulse: pmFlashPulse.mode,");
  });

  it("상단 칩(PolymarketNavChip): 창을 열면(open) 지우고, 버튼 없는 headless는 감시하지 않는다", () => {
    const chip = read("./PolymarketNavChip.tsx");
    expect(chip).toContain("usePredictionMarketFlashPulse({");
    expect(chip).toContain("acknowledged: open,");
    expect(chip).toContain("enabled: variant !== \"headless\",");
    expect(chip).toContain("data-pm-flash-pulse={pmFlashPulse.mode === \"none\" ? undefined : pmFlashPulse.mode}");
    expect(chip).toContain("pm-flash-pulse");
  });

  it("모바일(MobileHomeView): 「증시」 탭을 보고 있으면 지우고, 깜빡이다 누르면 예측시장 갈래를 바로 연다", () => {
    const home = read("../MobileHomeView.tsx");
    expect(home).toContain("usePredictionMarketFlashPulse({ acknowledged: tab === \"markets\", ultraLite })");
    expect(home).toContain("marketsPulse={pmFlashPulse.mode}");
    expect(home).toContain("initialTab={marketsInitialTab}");
    expect(home).toContain("setMarketsInitialTab(pmFlashPulse.alertId != null ? \"prediction\" : \"all\")");
    // 모바일에는 Flash 경보 오버레이가 없다(2026-12-21) — 깜빡임은 탭에만 붙는다
    expect(home).not.toContain("FlashAlertOverlay");
    expect(home).not.toContain("BreakingFlashParchment");
  });

  it("MobileMarketDesk: initialTab으로 「예측시장」 갈래를 바로 열 수 있다", () => {
    const desk = read("../mobile/MobileMarketDesk.tsx");
    expect(desk).toContain("initialTab?: MobileMarketTab;");
    expect(desk).toContain("export function MobileMarketDesk({ lang, items = [], initialTab = \"all\" }: MobileMarketDeskProps)");
    expect(desk).toContain("useState<MobileMarketTab>(initialTab)");
  });

  it("GlobeDashboard: ultraLite를 세 입구에 내려 준다", () => {
    const dash = read("../GlobeDashboard.tsx");
    const chip = dash.slice(dash.indexOf("<PolymarketNavChip"), dash.indexOf("<PolymarketNavChip") + 500);
    expect(chip).toContain("ultraLite={ultraLite}");
    const chrome = dash.slice(dash.indexOf("<DashboardTopChrome"), dash.indexOf("<DashboardTopChrome") + 4000);
    expect(chrome).toContain("ultraLite={ultraLite}");
    const home = dash.slice(dash.indexOf("<MobileHomeView"), dash.indexOf("<MobileHomeView") + 800);
    expect(home).toContain("ultraLite={ultraLite}");
  });
});
