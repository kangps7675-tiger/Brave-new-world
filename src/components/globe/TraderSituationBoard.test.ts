import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  TraderSituationBoard,
  type TraderSituationBoardProps,
} from "@/components/globe/TraderSituationBoard";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

function props(over: Partial<TraderSituationBoardProps> = {}): TraderSituationBoardProps {
  return {
    lang: "ko",
    hidden: false,
    active: true,
    onClose: () => {},
    onSelectMode: () => {},
    onViewOnGlobe: () => {},
    ukmtoIncidents: [],
    portWatchByChokeId: {},
    energyState: { kind: "loading" },
    aisVessels: [],
    secFeed: { kind: "loading" },
    dscaFeed: { kind: "loading" },
    newsPool: [],
    marketMacroItems: [],
    markets: [],
    moverNews: [],
    onOpenMarket: () => {},
    onOpenSignal: () => {},
    onOpenMarketWindow: () => {},
    compact: false,
    ...over,
  };
}

function render(over: Partial<TraderSituationBoardProps> = {}) {
  return renderToStaticMarkup(createElement(TraderSituationBoard, props(over)));
}

describe("트레이더 상황판 — 정적 렌더", () => {
  it("풀스크린 불투명 터미널 보드로 서고, 닫기·1/2/3 모드 단추가 있다", () => {
    const html = render();
    expect(html).toContain("data-trader-situation-board");
    expect(html).toContain('role="region"');
    expect(html).toContain("트레이더 상황판");
    expect(html).toContain("fixed inset-0");
    expect(html).toContain("z-[700]");
    expect(html).toContain("bg-cv-termBg");
    expect(html).not.toContain("backdrop-blur");
    expect(html).toContain("data-trader-board-close");
    expect(html).toContain("지구본으로 돌아가기");
    expect(html).toContain('data-trader-board-mode="observe"');
    expect(html).toContain('data-trader-board-mode="tactical"');
    expect(html).toContain('data-trader-board-mode="trader"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("투자 권유 아님");
  });

  it("10개 카드가 모두 있고, 5대 해협은 자료가 없을 때 미확인·관측 부족으로 적는다", () => {
    const html = render();
    for (const title of [
      "5대 해협 · 물류 스트레스",
      "에너지 · 지진",
      "해양 · 전쟁위험 · 해역",
      "회랑",
      "차단",
      "시장 · 거시",
      "원자재 · 국채 · 환율",
      "예측시장 급변",
      "공급망 불가항력 · 수출통제 트리거",
      "긴급공시(8-K) · 무기수출",
    ]) {
      expect(html).toContain(title);
    }
    for (const id of [
      "choke-hormuz",
      "choke-suez",
      "choke-bab-el-mandeb",
      "choke-malacca",
      "choke-taiwan",
    ]) {
      expect(html).toContain(`data-trader-chokepoint="${id}"`);
    }
    // PortWatch 자료가 없으면 숫자를 지어내지 않고 미확인으로 적는다
    expect(html).toContain("미확인");
    expect(html).toContain("관측 부족 5");
    // 해협 다섯 곳 모두 지구본으로 돌아가는 단추가 있다
    expect(html.split("지구본에서 위치 보기 →").length - 1).toBeGreaterThanOrEqual(5);
    expect(html).toContain("data-trader-go-globe");
  });

  it("예측시장 자료가 없으면 급변 없음·칼시 확인 중으로 비워 둔다", () => {
    const html = render();
    expect(html).toContain("5%p 이상 움직인 폴리마켓 마켓이 없습니다");
    expect(html).toContain("칼시를 확인하는 중…");
    expect(html).toContain("data-trader-prediction-movers");
    expect(html).toContain("data-trader-prediction-spreads");
  });

  it("PortWatch 통과량이 있으면 그 값(사실)을 보여 준다", () => {
    const html = render({
      portWatchByChokeId: {
        "choke-hormuz": { changePct: -23.5, observedAt: "2026-12-25", isDemo: false },
      },
    });
    expect(html).toContain("-23.5%");
    expect(html).toContain("IMF PortWatch 2026-12-25");
  });

  it("시장 큰 창에 가려지면 hidden + aria-hidden + 자료 요청 꺼짐으로 그린다", () => {
    const html = render({ hidden: true, active: false });
    expect(html).toContain("data-trader-board-hidden=\"true\"");
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('data-trader-board-active="true"');
    const shown = render({ hidden: false, active: true });
    expect(shown).toContain('data-trader-board-active="true"');
    expect(shown).not.toContain('data-trader-board-hidden="true"');
  });

  it("영어 화면에서는 머리·카드 이름이 영어다", () => {
    const html = render({ lang: "en" });
    expect(html).toContain("Trader situation board");
    expect(html).toContain("Five straits · logistics stress");
    expect(html).toContain("Prediction markets · sharp moves");
    expect(html).toContain("Back to globe");
    expect(html).toContain("not investment advice");
  });
});

describe("트레이더 상황판 — 과금·안전 배선(소스 검사)", () => {
  const src = read("./TraderSituationBoard.tsx");

  it("새 유료 API·AI·번역 호출이 없다(fetch·translate·claude 없음)", () => {
    expect(src).not.toContain("fetch(");
    expect(src).not.toContain("/api/");
    expect(src.toLowerCase()).not.toContain("translate");
    expect(src.toLowerCase()).not.toContain("claude");
    expect(src.toLowerCase()).not.toContain("anthropic");
  });

  it("투자 권유 표현을 쓰지 않는다", () => {
    for (const word of ["매수", "매도", "추천", "목표주가", "수혜주", "buy ", "sell "]) {
      expect(src).not.toContain(word);
    }
    expect(src).toContain("투자 권유 아님");
  });

  it("기존 패널·기존 계산만 재사용한다", () => {
    expect(src).toContain("EnergyAnomalyPanel");
    expect(src).toContain("SeaRegionPanel");
    expect(src).toContain("WarRiskStrip");
    expect(src).toContain("CorridorTextPanel");
    expect(src).toContain("InternetOutagePanel");
    expect(src).toContain("SecDscaLivePanel");
    expect(src).toContain("MacroDeskTerminal");
    expect(src).toContain("MarketGridDesk");
    expect(src).toContain("TraderTriggersStrip");
    expect(src).toContain("useKalshiFeed");
    expect(src).toContain("buildTraderBoardChokepoints");

    const lib = read("../../lib/traderSituationBoard.ts");
    expect(lib).toContain("pickMarketMovers");
    expect(lib).toContain("pickSpreadBadges");
    expect(lib).toContain("selectTraderTriggers");
    expect(lib).toContain("stressForChokepoint");
  });

  it("단축키 1/2/3·닫기·위치 보기·안내 자리 양보가 배선돼 있다", () => {
    expect(src).toContain("globeModeHotkeyFromEvent(event, event.target, document.activeElement)");
    expect(src).toContain("onSelectMode(mode)");
    expect(src).toContain('data-trader-board-close');
    expect(src).toContain("onViewOnGlobe({");
    expect(src).toContain('claimNonUrgentNotice("traderSituationBoard")');
    expect(src).toContain("data-trader-board-open={attr}");
    expect(src).toContain('attr="macro"');
    expect(src).toContain('attr="orderbook"');
    expect(src).toContain('attr="prediction"');
  });

  it("불투명 터미널 토큰만 쓰고 임의 px·z를 쓰지 않는다", () => {
    expect(src).not.toMatch(/text-\[\d+px\]/);
    expect(src).not.toMatch(/z-\[\d+\]/);
    expect(src).not.toMatch(/bg-cv-termBg\/\d/);
    expect(src).not.toMatch(/backdrop-blur/);
  });
});

describe("GlobeDashboard · 모드 선택 배선", () => {
  const dashboard = read("../GlobeDashboard.tsx");

  it("globeMode 상태와 트레이더 보드 마운트가 있다", () => {
    expect(dashboard).toContain('const [globeMode, setGlobeMode] = useState<GlobeModeId>("observe")');
    expect(dashboard).toContain('const traderBoardOpen = globeMode === "trader"');
    expect(dashboard).toContain("<TraderSituationBoard");
    expect(dashboard).toContain("onSelectMode={applyGlobeModePreset}");
    expect(dashboard).toContain("hidden={polymarketPanelOpen}");
    expect(dashboard).toContain("selectedMode={traderBoardOpen ? \"trader\" : null}");
  });

  it("첫 화면 모드 복원은 ?mode= 쿼리 우선, 저장값 복원, 첫 방문은 손대지 않는다", () => {
    expect(dashboard).toContain("resolveInitialGlobeMode(window.location.search)");
    expect(dashboard).toContain('if (resolved.source === "default") return;');
    expect(dashboard).toContain('if (resolved.source === "query") {');
    expect(dashboard).toContain("rememberGlobeMode(resolved.mode)");
    expect(dashboard).toContain("rememberGlobeMode(modeId)");
  });

  it("보드의 위치 보기·마켓 열기·사건 파일 열기가 기존 핸들러에 붙어 있다", () => {
    expect(dashboard).toContain("onTraderBoardViewOnGlobeStable");
    expect(dashboard).toContain("onTraderBoardOpenMarketStable");
    expect(dashboard).toContain("onTraderBoardOpenMarketWindowStable");
    expect(dashboard).toContain("onTraderBoardOpenSignalStable");
    expect(dashboard).toContain("onTraderBoardCloseStable");
    expect(dashboard).toContain("openNewsDossier(item, { fly: false })");
    expect(dashboard).toContain("applyGlobeModePreset(target.mode)");
    expect(dashboard).toContain("unifiedFlyTo(target.lat, target.lng, target.altitude ?? 0.9)");
  });
});
