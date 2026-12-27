import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TraderBottomStrip } from "@/components/globe/traderWall/TraderBottomStrip";
import { Sp500SearchBox } from "@/components/globe/traderWall/Sp500SearchBox";
import { ObserveLegendView } from "@/components/globe/ObserveLegend";
import { TacticalLegendView } from "@/components/globe/TacticalLegend";
import { TraderCorporateFlash } from "@/components/globe/traderWall/TraderCorporateColumns";
import { PredictionCompareTable } from "@/components/globe/kalshi/PredictionCompareTable";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";
import { applyOsintViewPatch } from "@/lib/osintVisualHierarchy";
import type { CorporateFlashEntry } from "@/lib/corporateFlashModel";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";
import type { Sp500Quote } from "@/lib/sp500Treemap";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");
const ON_PREFS = applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel");

describe("모바일(390×844) 완성도 — 좁은 화면에서만 손대고 PC 는 그대로", () => {
  it("금·은·원/달러 띠: 폰에서는 한 줄씩(grid-cols-1), sm 이상은 기존 3열 그대로", () => {
    const html = renderToStaticMarkup(createElement(TraderBottomStrip, { lang: "ko", tickers: new Map() }));
    expect(html).toContain("grid-cols-1");
    expect(html).toContain("sm:grid-cols-3");
    expect(html).not.toMatch(/className="grid shrink-0 grid-cols-3 /);
    expect(html).toContain('data-bottom-strip-symbol="KRW=X"');
    expect(html).toContain("미확인");
  });

  it("기업 검색: 결과 상자가 화면 밖으로 잘리지 않고 터치에서도 pointerdown 으로 먼저 고른다", () => {
    const src = read("src/components/globe/traderWall/Sp500SearchBox.tsx");
    expect(src).toContain("max-w-[calc(100vw-9.75rem)]");
    expect(src).toContain("sm:max-w-[18rem]");
    expect(src).toContain("max-h-[min(60dvh,22rem)]");
    expect(src).toContain("onPointerDown={(event) => {");
    expect(src).toContain('if (typeof PointerEvent !== "undefined") return;');
    // 결과 줄은 폰에서 36px 이상 터치 영역
    expect(src).toContain("min-h-9");
    expect(src).toContain("sm:min-h-0");
    // SSR 렌더도 기존 검색칸 속성을 유지한다
    const html = renderToStaticMarkup(
      createElement(Sp500SearchBox, { lang: "ko", quotes: new Map(), onSelect: () => undefined }),
    );
    expect(html).toContain("data-sp500-search-input");
    expect(html).toContain("기업 검색 · 종목코드");
  });

  it("관측 범례: compact 에서만 알약 h-9·줄 py-2·스위치 터치 영역 확대, PC 는 h-7 그대로", () => {
    const render = (compact: boolean) =>
      renderToStaticMarkup(
        createElement(ObserveLegendView, {
          en: false,
          compact,
          prefs: ON_PREFS,
          counts: { firms: 12 },
          open: true,
          onToggleOpen: () => undefined,
          onToggle: () => undefined,
        }),
      );
    const mobile = render(true);
    const desktop = render(false);
    const pill = (html: string) => /<button[^>]*data-observe-legend-toggle[\s\S]*?class="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(pill(mobile)).toContain("h-9");
    expect(pill(desktop)).toContain("h-7");
    expect(pill(desktop)).not.toContain("h-9");
    // 스위치 — 보이는 크기 h-4 w-8 은 그대로, 모바일만 투명 after 영역으로 넓힌다
    expect(mobile).toContain("after:-inset-y-2.5");
    expect(desktop).not.toContain("after:-inset-y-2.5");
    expect(mobile).toContain("h-4 w-8");
  });

  it("전술 범례: compact 에서만 알약 h-9·줄 py-2·스위치 터치 영역 확대, PC 는 h-7 그대로", () => {
    const render = (compact: boolean) =>
      renderToStaticMarkup(
        createElement(TacticalLegendView, {
          en: false,
          compact,
          prefs: DEFAULT_LAYER_PREFS,
          counts: {},
          open: true,
          onToggleOpen: () => undefined,
          onToggle: () => undefined,
        }),
      );
    const mobile = render(true);
    const desktop = render(false);
    const pill = (html: string) => /<button[^>]*data-tactical-legend-toggle[\s\S]*?class="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(pill(mobile)).toContain("h-9");
    expect(pill(desktop)).toContain("h-7");
    expect(pill(desktop)).not.toContain("h-9");
    expect(mobile).toContain("after:-inset-y-2.5");
    expect(desktop).not.toContain("after:-inset-y-2.5");
    expect(mobile).toContain("h-4 w-8");
  });

  it("기업 속보: compact 에서 종목 칩·제목·등급 칩이 커지고 PC 는 예전 크기 그대로", () => {
    const entry: CorporateFlashEntry = {
      id: "f1",
      title: "NVIDIA, 신규 AI 칩 공개",
      titleOriginal: "NVIDIA unveils new AI chips",
      link: "https://example.com/a",
      source: "Reuters",
      pubDate: new Date().toISOString(),
      trustTier: 1,
      summary: null,
      symbols: ["NVDA"],
      kind: "operations",
      severity: 2,
      verdict: "confirmed",
      independentCount: 2,
      verdictSources: ["Reuters", "AP"],
      tier1Confirmed: true,
      clusterSize: 2,
    };
    const quotes: ReadonlyMap<string, Sp500Quote> = new Map([
      ["NVDA", { price: 180.4, changePercent: 2.1, marketCap: 3_400_000_000_000, time: null }],
    ]);
    const render = (compact: boolean) =>
      renderToStaticMarkup(
        createElement(TraderCorporateFlash, {
          lang: "ko",
          state: { items: [entry], status: "ready" },
          quotes,
          totalCap: 20_000_000_000_000,
          onOpenDetail: () => undefined,
          onSelectSymbol: () => undefined,
          compact,
        }),
      );
    const mobile = render(true);
    const desktop = render(false);
    const ticker = (html: string) => /<button[^>]*data-corporate-ticker="NVDA"[\s\S]*?class="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(ticker(mobile)).toContain("min-h-9");
    expect(ticker(mobile)).toContain("text-meta");
    expect(ticker(desktop)).toContain("px-1 text-micro");
    expect(ticker(desktop)).not.toContain("min-h-9");
    expect(mobile).toContain("h-6 min-w-[1.5rem]");
    expect(desktop).toContain("h-4 min-w-[1rem]");
    expect(mobile).toContain("min-h-9 py-0.5");
    expect(desktop).not.toContain("min-h-9 py-0.5");
    // 보드가 compact 를 두 기업 칼럼에 넘긴다
    const board = read("src/components/globe/TraderSituationBoard.tsx");
    expect(board).toMatch(/<TraderCorporateFlash[\s\S]*?compact=\{compact\}/);
    expect(board).toMatch(/<TraderCompanyNews[\s\S]*?compact=\{compact\}/);
  });

  it("폴리마켓 ↔ 칼시 표: 폰에서는 질문 아래 4칸으로 접히고, sm 이상은 기존 5열 그대로", () => {
    const match: KalshiSpreadMatch = {
      polymarketId: "pm-a",
      polymarketQuestion: "Will something happen by March?",
      polymarketEndDate: null,
      polymarketProbability: 0.42,
      kalshiTicker: "KX-A",
      kalshiEventTicker: "EV-A",
      kalshiQuestion: "Kalshi A",
      kalshiSubtitle: null,
      kalshiCloseTime: "2027-01-10T00:00:00Z",
      kalshiProbability: 0.38,
      spreadPp: 4,
      url: "https://kalshi.com/markets/KX-A",
      basis: { similarity: 0.8, deadlineGapDays: 0 },
    };
    const html = renderToStaticMarkup(
      createElement(PredictionCompareTable, { matches: [match], en: false, loading: false, onOpenPolymarket: () => undefined }),
    );
    // 머리 줄은 좁은 화면에서 숨기고(sm:grid) 각 칸이 자기 이름을 단다
    expect(html).toContain("hidden gap-x-2 border-b px-3 py-1");
    expect(html).toContain("sm:grid sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_4.5rem_4.5rem]");
    // 줄: 질문은 col-span-2, 값 네 칸은 grid-cols-4 — PC 에서는 sm:contents 로 5열 그대로
    expect(html).toContain("grid grid-cols-2 gap-x-2 gap-y-1.5 border-b px-3 py-2 sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_4.5rem_4.5rem]");
    expect(html).toContain("col-span-2 grid grid-cols-4 items-end gap-x-2 sm:contents");
    // 모바일 전용 칸 이름
    for (const label of ["폴리마켓", "칼시", "괴리", "마감"]) expect(html).toContain(`>${label}</span>`);
    expect(html).toContain("sm:hidden");
    // 정렬 단추는 폰에서 36px
    expect(html).toContain("min-h-9 rounded-[2px] border px-2 py-1 sm:min-h-0");
    // 값 자체는 그대로
    expect(html).toContain("42%");
    expect(html).toContain("38%");
    expect(html).toContain("+4%p");
  });

  it("예측시장 큰 창: 390px 에서 탭 글씨가 세로로 쪼개지지 않게 nowrap·스크롤, 예측시장 칸은 compact 를 받는다", () => {
    const chip = read("src/components/globe/PolymarketNavChip.tsx");
    expect(chip).toContain("whitespace-nowrap border-b-2 px-2.5 py-2");
    expect(chip).toContain("sm:px-4");
    expect(chip).toContain("flex min-w-0 flex-1 items-stretch overflow-x-auto");
    expect(chip).toMatch(/<PolymarketPanel[\s\S]*?compact=\{compact\}/);
    const dash = read("src/components/GlobeDashboard.tsx");
    expect(dash).toMatch(/<PolymarketNavChip[\s\S]{0,200}?compact=\{isCompactUi\}/);
    const panel = read("src/components/globe/PolymarketPanel.tsx");
    expect(panel).toContain("flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-3 py-2");
  });
});
