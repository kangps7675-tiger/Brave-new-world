import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PredictionDesk } from "@/components/globe/PredictionDesk";
import type { PolymarketMarket } from "@/lib/polymarket/types";

const src = readFileSync(new URL("./PredictionDesk.tsx", import.meta.url), "utf8");

function market(over: Partial<PolymarketMarket> = {}): PolymarketMarket {
  return {
    id: "m1",
    eventId: "e1",
    eventSlug: "e1",
    eventTitle: "Iran strike",
    question: "Will Iran strike Israel by December 31, 2026?",
    tags: "",
    topic: "conflict",
    probability: 0.7425,
    change24h: 0.031,
    volume24h: 2_400_000,
    liquidity: 500_000,
    endDate: null,
    daysToClose: 42,
    tokenId: "t1",
    noTokenId: null,
    conditionId: null,
    url: "https://polymarket.com/event/e1",
    focus: null,
    theater: "middle-east",
    keywordIds: ["iran"],
    subjects: { ko: ["이란"], en: ["Iran"] },
    evidence: null,
    resolution: null,
    spark: [0.6, 0.68, 0.7425],
    ...over,
  };
}

function render(over: Partial<Parameters<typeof PredictionDesk>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(PredictionDesk, {
      lang: "ko",
      markets: [market()],
      onClose: () => {},
      onSelectMode: () => {},
      ...over,
    }),
  );
}

describe("「2 예측」 모드 — PredictionDesk 정적 렌더", () => {
  it("매트 지도 + 다크 글라스 예측시장 패널 + Mode 02 머리를 갖춘 전체 화면이다", () => {
    const html = render();
    expect(html).toContain("data-prediction-desk");
    expect(html).toContain("Mode 02");
    expect(html).toContain(">예측</h1>");
    expect(html).toContain("data-prediction-matte-map");
    expect(html).toContain("data-prediction-panel");
    expect(html).toContain("ccg-glass");
    expect(html).toContain("data-prediction-desk-close");
    // 왼쪽 지도 약 68% · 오른쪽 패널 32%
    expect(html).toContain("lg:w-[68%]");
    expect(html).toContain("lg:w-[32%]");
  });

  it("모드 단추는 1 시장 · 2 예측 | 3 분쟁 · 4 인프라 네 개이고 사이에 구분선이 있다", () => {
    const html = render();
    for (const id of ["trader", "prediction", "tactical", "observe"]) {
      expect(html).toContain(`data-prediction-mode="${id}"`);
    }
    expect(html).toContain("data-prediction-mode-divider");
    expect(html).toContain('role="separator"');
    // 지금 모드(예측)가 눌린 상태
    expect(html).toMatch(/data-prediction-mode="prediction"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-prediction-mode="prediction"/);
    expect(html).toContain(">예측</span>");
    expect(html).toContain(">인프라</span>");
  });

  it("계약 카드에 확률·24h 변동·거래량·스파크라인 자리를 보여 준다 — 없는 값은 —로 둔다", () => {
    const html = render({
      markets: [
        market(),
        market({ id: "m2", question: "Will Bitcoin hit $200k?", keywordIds: [], probability: 0.2, change24h: null, volume24h: null, spark: undefined }),
      ],
    });
    expect(html).toContain('data-prediction-contract="m1"');
    expect(html).toContain('data-prediction-contract="m2"');
    expect(html).toContain("74.3%");
    expect(html).toContain("+3.1%p");
    expect(html).toContain("$2.4M");
    expect(html).toContain("data-pm-spark");
    // 값이 없는 마켓 — 변동·거래량은 —, 스파크라인은 안 그린다
    const m2 = html.slice(html.indexOf('data-prediction-contract="m2"'));
    expect(m2).toContain("—");
    expect(m2.slice(0, m2.indexOf("</button>"))).not.toContain("data-pm-spark");
    // 스파크라인 점이 1개면 그리지 않는다
    const onePoint = render({ markets: [market({ spark: [0.5] })] });
    expect(onePoint).not.toContain("data-pm-spark");
  });

  it("질문에서 실제로 나온 주체(이란)를 강조 목록에 올리고 계약에 연결한다", () => {
    const html = render({
      markets: [
        market(),
        market({ id: "m3", eventTitle: "Ukraine NATO", question: "Will Ukraine join NATO in 2027?", keywordIds: [], probability: 0.12, change24h: -0.01, spark: [] }),
        market({ id: "m4", eventTitle: "NATO summit", question: "Will NATO invoke Article 5 in 2027?", keywordIds: [], probability: 0.08, change24h: 0.01, spark: [] }),
      ],
    });
    expect(html).toContain("data-prediction-highlight-legend");
    expect(html).toContain('data-prediction-highlight="iran"');
    expect(html).toContain('data-prediction-highlight="ukraine"');
    expect(html).toContain('data-prediction-contract-highlight="IRN"');
    // 좌표만 있는 주체(NATO)는 국가 강조가 아니라 지역 점으로 표시한다
    expect(html).toContain('data-prediction-highlight="nato"');
    expect(html).toContain("· 지역");
    // NATO는 ISO3가 없으니 국가 코드로 강조되지 않는다
    expect(html).not.toContain('data-prediction-contract-highlight="NATO"');
  });

  it("매트 지도 자료를 아직 못 받았으면 「불러오는 중」만 적고 지도를 지어내지 않는다", () => {
    const html = render();
    expect(html).toContain("data-prediction-map-loading");
    // 국가 path는 자료가 없으면 하나도 없다
    expect(html).not.toContain("data-matte-country=");
  });

  it("예측시장 목록이 비면 빈 상태를 정직하게 적는다 — 확률을 지어내지 않는다", () => {
    const html = render({ markets: [] });
    expect(html).toContain("data-prediction-empty");
    expect(html).toContain("예측시장 자료 없음");
    expect(html).toContain("0건");
    expect(html).not.toContain("data-prediction-contract=");
    expect(html).not.toMatch(/\d+\.\d%/);
  });

  it("EN 렌더에는 한글이 없다", () => {
    const html = render({ lang: "en", markets: [market()] });
    const stripped = html
      .replace(/<[^>]+>/g, " ")
      .replace(/aria-label="[^"]*"/g, "")
      .replace(/title="[^"]*"/g, "");
    expect(stripped).not.toMatch(/[가-힣]/);
    expect(html).toContain("Mode 02");
    expect(html).toContain("Prediction");
  });

  it("임의 px·z 값과 backdrop-blur 유틸리티를 쓰지 않는다 (blur는 ccg-glass 클래스 한 곳)", () => {
    expect(src).not.toMatch(/text-\[\d+px\]/);
    expect(src).not.toMatch(/z-\[\d+\]/);
    expect(src).not.toMatch(/backdrop-blur/);
    expect(src).toContain('claimNonUrgentNotice("predictionDesk")');
    expect(src).toContain("globeModeHotkeyFromEvent(");
  });
});

describe("「2 예측」 — GlobeDashboard 배선", () => {
  const dashboard = (readFileSync(new URL("../GlobeDashboard.tsx", import.meta.url), "utf8") + readFileSync(new URL("../globe/DashboardWatchers.tsx", import.meta.url), "utf8"));

  it("예측 모드에서만 PredictionDesk를 마운트하고 지구본이 받은 마켓 목록을 넘긴다", () => {
    expect(dashboard).toContain('const PredictionDesk = dynamic(');
    expect(dashboard).toContain('const predictionBoardOpen = globeMode === "prediction";');
    expect(dashboard).toContain("<PredictionDesk");
    expect(dashboard).toContain("markets={bannerMarkets}");
    expect(dashboard).toContain("onClose={onPredictionDeskCloseStable}");
    expect(dashboard).toContain("onSelectMode={applyGlobeModePreset}");
  });

  it("모드별 콜아웃·배너 격리 — isModeSurfaceVisible로 감시자·배너를 가른다", () => {
    expect(dashboard).toContain('import { isModeSurfaceVisible } from "@/lib/modeVisibility";');
    for (const surface of [
      "macro-banner",
      "asset-flash",
      "market-session-flash",
      "grid-bgp-flash",
      "physical-anomaly-flash",
      "theater-convergence-flash",
      "convergence-spotlight",
      "conditional-alerts",
      "gps-jam-card",
      "news-spot-sidebar",
      "first-signal-hero",
      "pre-event-scrubber",
      "travel-advisory-beacon",
      "carrier-range-chip",
      "country-impact-panel",
    ]) {
      expect(dashboard, surface).toContain(`isModeSurfaceVisible("${surface}", globeMode)`);
    }
  });

  it("MODE 03 시장 라벨 불일치가 Mode 01로 바로잡혔다", () => {
    const board = readFileSync(new URL("./TraderSituationBoard.tsx", import.meta.url), "utf8");
    expect(board).toContain("CrossCheckGlobe / Mode 01");
    expect(board).not.toContain("CrossCheckGlobe / Mode 03");
  });

  it("인프라 모드는 진입 시 범례를 접고, 예측 모드에서도 뉴스 수신함을 닫는다", () => {
    expect(dashboard).toContain("defaultOpen={false}");
    expect(dashboard).toContain('if (isObserveIntelView || globeMode === "prediction")');
    // LIVE 방송 호스트는 예측 화면이 덮을 때 숨김(display:none — iframe 유지, 재생 끊김 0)
    expect(dashboard).toContain("hidden={predictionBoardOpen}");
    // 예측 화면 뒤 지구본에서 17MB 야간 불빛을 새로 받지 않는다
    expect(dashboard).toContain("showNightSide: layerPrefs.showNightSide && !predictionBoardOpen,");
  });
});
