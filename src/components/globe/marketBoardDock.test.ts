import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LeftIconDock } from "./LeftIconDock";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

/**
 * 2026-12-19 — 왼쪽 독 「예측시장」 칸이 시장 호가창 보드(MarketMoversCard)를 여닫는다.
 *
 * 화면 렌더가 아니라 **연결**과 **정리**를 본다(이 프로젝트의 다른 구조 테스트와 같은 방식).
 *  ① 독의 「예측시장」 칸이 누를 수 있는 단추이고, 열림 상태가 선택 표시로 이어진다
 *  ② GlobeDashboard가 그 단추로 MarketMoversCard를 열고 닫으며, 닫혀 있으면 아무것도 그리지 않는다
 *  ③ 큰 창(호가창 격자 · 폴리마켓·칼시)은 보드 머리의 「전체 창」에서 연다
 *  ④ 하단 뉴스 시트의 「방산」 탭과 방산 티커 띠는 사라졌고, 방산 종목은 보드의 「방산·주식」 탭에 있다
 */
describe("왼쪽 독 「예측시장」 칸 — 시장 호가창 보드 여닫기", () => {
  it("독 칸은 누르는 단추다 — 이름·힌트·선택 표시(aria-pressed)가 상태를 따른다", () => {
    const items = [
      {
        id: "dock-polymarket",
        label: "예측시장",
        hint: "예측 시장 · 시장 호가창 · 방산주식",
        icon: createElement("span", { "data-test-icon": "market" }),
        active: true,
        onPress: () => {},
      },
    ];
    const open = renderToStaticMarkup(createElement(LeftIconDock, { en: false, items }));
    expect(open).toContain("data-left-icon-dock");
    expect(open).toContain('data-left-dock-item="dock-polymarket"');
    expect(open).toContain('id="dock-polymarket"');
    expect(open).toContain('aria-pressed="true"');
    expect(open).toContain('aria-label="예측 시장 · 시장 호가창 · 방산주식"');
    expect(open).toContain("예측시장");
    expect(open).toContain("data-test-icon");

    const closed = renderToStaticMarkup(
      createElement(LeftIconDock, {
        en: false,
        items: [{ ...items[0]!, active: false }],
      }),
    );
    expect(closed).toContain('data-left-dock-item="dock-polymarket"');
    expect(closed).toContain('aria-pressed="false"');

    expect(renderToStaticMarkup(createElement(LeftIconDock, { en: false, items, hidden: true }))).toBe("");
  });

  it("상단 크롬 독의 「예측시장」 칸은 이제 예측시장 큰 창을 바로 연다 — 작은 보드는 큰 창 안 「보조 창」이 여닫는다", () => {
    const chrome = read("./DashboardTopChrome.tsx");
    const item = chrome.slice(chrome.indexOf('id: "dock-polymarket"'), chrome.indexOf("].filter((item)"));
    expect(item).toContain('label: en ? "Markets" : "예측시장"');
    expect(item).toContain("icon: MarketIcon");
    expect(item).toContain("active: marketBoardOpen || predictionMarketOpen");
    expect(item).toContain("onPress: onOpenPredictionMarket");
    expect(item).toContain("pulse: pmFlashPulse.mode");
    expect(item).not.toContain("node:");
    expect(chrome).toContain("marketBoardOpen?: boolean");
    expect(chrome).toContain("predictionMarketOpen?: boolean");
    expect(chrome).toContain("onOpenPredictionMarket?: () => void");
    expect(chrome).toContain("marketBoardOpen = false");
    expect(chrome).toContain("import { FlashIcon, IndexIcon, MarketIcon, OrgIcon, ReportIcon, RouteIcon }");
  });

  it("GlobeDashboard는 큰 창을 바로 열고, 작은 보드는 큰 창의 보조 창으로 남겨 둔다", () => {
    const dash = (read("../GlobeDashboard.tsx") + read("../globe/DashboardWatchers.tsx"));
    expect(dash).toContain("const [marketBoardOpen, setMarketBoardOpen] = useState(false)");
    expect(dash).toContain("marketBoardOpen={marketBoardOpen}");
    expect(dash).toContain("predictionMarketOpen={polymarketPanelOpen}");
    expect(dash).toContain("onOpenPredictionMarket={onOpenPredictionMarketStable}");
    // 보조 창 여닫이는 예전 눈금 그대로 — 큰 창 안 「보조 창」 단추가 부른다
    expect(dash).toContain(
      "const onToggleMarketBoardStable = useStableCallback(() => setMarketBoardOpen((open) => !open));",
    );
    // 「예측시장」 칸 누름 — 큰 창을 「폴리마켓·칼시」 칸으로 바로 연다
    expect(dash).toContain("const onOpenPredictionMarketStable = useStableCallback(() => {");
    const opener = dash.slice(
      dash.indexOf("const onOpenPredictionMarketStable = useStableCallback(() => {"),
      dash.indexOf("const onOpenPredictionMarketStable = useStableCallback(() => {") + 400,
    );
    expect(opener).toContain('setMarketWindowRequest({ category: "prediction", nonce: Date.now() });');
    expect(opener).toContain("setPolymarketPanelOpen(true);");
    // 닫혀 있으면 아무것도 남기지 않는다 — 열려 있을 때만(그리고 막·폰·사건 창이 없을 때만) 그린다
    expect(dash).toContain(
      "landingCurtainActive || isPhoneUi || anyCaseWindowOpen || !marketBoardOpen ? null : (",
    );
    const boardCall = dash.slice(dash.indexOf("<MarketMoversCard"), dash.indexOf("<MarketMoversCard") + 600);
    expect(boardCall).toContain("onClose={() => setMarketBoardOpen(false)}");
    expect(boardCall).toContain("onOpenPolymarket={() => setPolymarketPanelOpen(true)}");
    expect(boardCall).not.toContain("stacked");
    // 보드는 더 이상 늘 떠 있는 왼쪽 기둥(data-left-markets-dock) 안에 없다
    const dock = dash.slice(dash.indexOf("data-left-markets-dock"), dash.indexOf("data-left-markets-dock") + 1200);
    expect(dock).toContain("<GpsJamDeltaCard");
    expect(dock).not.toContain("<MarketMoversCard");
  });

  it("작은 보드는 큰 창이 열려 있을 때 스크림·큰 창 위로 올라간다 — 보조 창으로 함께 뜬다", () => {
    const dash = (read("../GlobeDashboard.tsx") + read("../globe/DashboardWatchers.tsx"));
    expect(dash).toContain("elevated={polymarketPanelOpen}");
    const card = read("./MarketMoversCard.tsx");
    expect(card).toContain("elevated?: boolean");
    expect(card).toContain('data-market-board-elevated={elevated && !stacked ? "1" : undefined}');
    expect(card).toContain('style={elevated && !stacked ? { zIndex: z("panel") + 1 } : undefined}');
  });

  it("보드를 열어 둔 동안에는 같은 왼쪽 자리의 「내 나라 영향」·GPS 재밍 기둥을 그리지 않는다 — 둘이 겹치지 않는다", () => {
    const dash = (read("../GlobeDashboard.tsx") + read("../globe/DashboardWatchers.tsx"));
    const at = dash.indexOf("data-left-markets-dock");
    const guard = dash.slice(dash.lastIndexOf("{landingCurtainActive", at), at);
    // 2027-01-01 — 여기에 더해 모드별 격리: 분쟁·인프라(지도 모드)에서만 이 기둥을 그린다(시장 보드·예측 화면은 화면을 덮는다)
    expect(guard).toContain(
      'landingCurtainActive || isPhoneUi || anyCaseWindowOpen || marketBoardOpen || !isModeSurfaceVisible("country-impact-panel", globeMode) ? null : (',
    );
    // 보드와 기둥은 같은 4.5rem 자리를 쓴다 — 그래서 함께 띄우지 않는다
    const card = read("./MarketMoversCard.tsx");
    expect(card).toContain("fixed left-[4.5rem] top-1/2 -translate-y-1/2");
    expect(dash.slice(at, at + 300)).toContain("left-[4.5rem]");
  });

  it("큰 창(호가창 격자 · 폴리마켓·칼시)은 머리의 「보조 창」으로 작은 보드를 함께 띄운다", () => {
    const dash = (read("../GlobeDashboard.tsx") + read("../globe/DashboardWatchers.tsx"));
    expect(dash).toContain("const [polymarketPanelOpen, setPolymarketPanelOpen] = useState(false)");
    // 독이 보이는 데스크톱에서는 단추 없는 headless로 늘 마운트, 컴팩트 화면은 예전처럼 상단 칩
    expect(dash).toContain('variant={isCompactUi ? "chip" : "headless"}');
    expect(dash).toContain("open={polymarketPanelOpen}");
    expect(dash).toContain("onOpenChange={setPolymarketPanelOpen}");
    expect(dash).toContain("autoOpen={!landingCurtainActive}");
    // 보조 창(작은 보드) 토글 — 데스크톱에서만 보이고 컴팩트 화면에서는 단추를 그리지 않는다
    expect(dash).toContain("companionOpen={marketBoardOpen}");
    expect(dash).toContain("onToggleCompanion={isCompactUi ? undefined : onToggleMarketBoardStable}");

    const chip = read("./PolymarketNavChip.tsx");
    expect(chip).toContain('variant?: "chip" | "rail" | "headless"');
    expect(chip).toContain('{variant === "headless" ? null : (');
    expect(chip).toContain("const open = openProp ?? uncontrolledOpen;");
    expect(chip).toContain("onOpenChange?.(next)");
    expect(chip).toContain("companionOpen?: boolean");
    expect(chip).toContain("onToggleCompanion?: () => void");
    expect(chip).toContain("data-pm-companion-toggle");
    expect(chip).toContain("aria-pressed={companionOpen}");
    // 보조 창이 열려 있으면 큰 창이 왼쪽 보드 옆으로 비켜 선다(겹치지 않게)
    expect(chip).toContain('data-pm-companion-open={companionOpen ? "1" : undefined}');
    expect(chip).toContain("left-[calc(4.5rem+22rem+0.75rem)] right-3 mx-auto max-w-[64rem]");
    // 화면에 그대로 남는 표식은 건드리지 않았다(팝오버 열림 표시·급변 감시)
    expect(chip).toContain('data-pm-popover-open={open ? "" : undefined}');
    expect(chip).toContain("usePolymarketMarketsFeed({ active: open, focusTokenId, alertWatch: true })");
    // 첫 진입 보고서 자동 열기는 #944가 꺼 두었다 — 그대로 둔다
    expect(chip).toContain("autoOpenHeadline={false}");

    const card = read("./MarketMoversCard.tsx");
    expect(card).toContain("data-market-board-full");
    expect(card).toContain("onOpenPolymarket?: () => void");
    expect(card).toContain("data-market-board-close");
    expect(card).toContain("onClose?: () => void");
    // 자리는 독 바로 오른쪽 — 왼쪽 아이콘 도크를 가리지 않는 4.5rem(#944의 왼쪽 시장 기둥과 같은 기준)에서
    // 화면 높이 가운데에 선다. 늘 떠 있던 왼쪽 아래 자리를 쓰지 않는다.
    expect(card).toContain("fixed left-[4.5rem] top-1/2 -translate-y-1/2");
    expect(card).not.toContain("bottom-[calc(var(--bottom-intel-stack-clearance,3.25rem)+3.5rem)] left-3");
  });
});

describe("하단 뉴스 시트 「방산」 탭 정리 — 주가는 예측시장 보드로 옮겼다", () => {
  const intel = read("../BottomIntelStack.tsx");

  it("하단 뉴스 시트에는 「방산」 탭이 없다 — 탭·제목·검색창·본문이 모두 빠졌다", () => {
    // 2026-12-26: 시그널 서랍의 「국방부」 알약(defense)은 방산 주식 탭과 다른 것이라 이 검사에서 뺀다
    expect(intel).toContain('data-intel-pill={p.id}');
    expect(intel).not.toContain("intelSheetDefenseTab");
    expect(intel).not.toContain("intelSheetDefense");
    expect(intel).not.toContain("hoverSheetDefenseHint");
    expect(intel).not.toContain("방산 종목·티커 검색");
    expect(intel).not.toContain('themeId="defense"');
    expect(intel).not.toContain('data-intel-sheet-tab="defense"');
  });

  it("하단 바의 방산·선물 티커 띠(StockTickerStrip)는 빠졌다 — 하단은 뉴스·인텔만 남는다", () => {
    expect(intel).not.toContain("StockTickerStrip");
    expect(intel).not.toContain("showCompactTicker");
    expect(intel).not.toContain("highlightSymbols");
    expect(intel).not.toContain("pauseUpdates");
    expect(intel).not.toContain("showTicker");
  });

  it("방산 종목은 보드의 「방산·주식」 탭에 그대로 있다", () => {
    const board = read("../../lib/marketAssetBoard.ts");
    expect(board).toContain('id: "defense"');
    expect(board).toContain("labelKo: \"방산·주식\"");
    expect(board).toContain('"047810.KS"');
    expect(board).toContain('companyThemeSymbols("defense")');
    // 테마 정본에는 방산 종목이 그대로 남아 있다(보드가 이 목록을 쓴다)
    const theme = read("../../lib/themeCompanyAssets.ts");
    expect(theme).toContain('symbols: ["ITA", "LMT", "RTX", "NOC", "GD", "012450.KS"]');
  });
});
