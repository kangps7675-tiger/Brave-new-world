import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..", "..");
const read = (relative: string) => readFileSync(join(root, relative), "utf8");

describe("시장·거시 뉴스 탭 · 속보수신함 급보 배선", () => {
  it("하단 뉴스탭에 「시장·거시 뉴스」 탭이 있다 (웹·모바일 공용 IntelNewsSheet)", () => {
    const stack = read("components/BottomIntelStack.tsx");
    expect(stack).toContain('| "market-macro"');
    expect(stack).toContain('intelSheetMarketMacroTab');
    expect(stack).toContain("MarketMacroNewsPanel");
    expect(stack).toContain("marketMacroEmpty");
    expect(stack).toContain("marketMacroOpenOriginal");
    expect(stack).toContain("useMarketMacroFeed");
    // 생 URL 문자열 노출 없이 「원문 열기」 버튼으로만 연결한다
    expect(stack).toContain("marketMacroCategoryLabel");
  });

  it("우측 속보수신함은 경제·시장 RSS 가운데 급보만 남긴다", () => {
    const desk = read("components/globe/LiveFlashDesk.tsx");
    expect(desk).toContain("isDeskInboxEligible");
    const dashboard = (read("components/GlobeDashboard.tsx") + read("components/globe/DashboardWatchers.tsx"));
    // 속보 탭 공급은 `buildFlashDeskItems`가 맡고, 경제·시장 RSS 급보 판정은 거기서 건다
    expect(dashboard).toContain("buildFlashDeskItems");
    expect(read("lib/liveDesk/flashDeskFeed.ts")).toContain("shouldKeepRssFlashInInbox");
    expect(dashboard).toContain("useMarketMacroFeed");
    expect(dashboard).toContain("marketMacroDeskItems");
    const build = read("lib/incidentStack/build.ts");
    expect(build).toContain("isMarketMacroUrgentFlash");
    expect(build).toContain("marketMacroUrgent");
  });

  it("3 시장 FLASH 전용 순수 거시 후보 — 같은 경제 피드 풀에서 서버가 추려 3키 배너로만 내려간다", () => {
    const route = read("app/api/market-macro-news/route.ts");
    expect(route).toContain("selectTraderMacroFlashPool");
    expect(route).toContain("flashCandidates");
    // 기존 items·urgent(탭·속보수신함)는 그대로 남는다
    expect(route).toContain("selectMarketMacroNews");
    expect(route).toContain("selectUrgentMarketMacroFlashes");
    const store = read("lib/news/marketMacroStore.ts");
    expect(store).toContain("flashCandidates");
    const dashboard = (read("components/GlobeDashboard.tsx") + read("components/globe/DashboardWatchers.tsx"));
    expect(dashboard).toContain("macroFlashItems={marketMacroFeed.flashCandidates}");
    const board = read("components/globe/TraderSituationBoard.tsx");
    expect(board).toContain("macroItems: marketMacroItems");
    expect(board).toContain("macroFlashItems");
    // 1·2키 문턱 파일은 이 PR에서 손대지 않는다 (3키 전용 모듈로만 연다)
    const traderWall = read("lib/traderWall.ts");
    expect(traderWall).toContain("isTraderMacroUrgentFlash");
    expect(traderWall).toContain("buildTraderMacroFlashHeroes");
  });

  it("시장·거시 뉴스는 무료 RSS 두 묶음만 읽는다 (추가 유료 API 없음)", () => {
    const route = read("app/api/market-macro-news/route.ts");
    expect(route).toContain('packages: ["geo-trader"]');
    expect(route).toContain('packages: ["frontline-live"]');
    expect(route).not.toMatch(/api[_-]?key|API_KEY|paid/i);
  });

  it("탭 문구에 투자 자문 표현(매수·매도·추천·유망·수혜주)이 없다", () => {
    const ui = read("lib/uiStrings.ts");
    const keys = [
      "intelSheetMarketMacro",
      "intelSheetMarketMacroTab",
      "hoverSheetMarketMacro",
      "hoverSheetMarketMacroHint",
      "marketMacroHint",
      "marketMacroEmpty",
      "marketMacroLoading",
      "marketMacroFilterAria",
      "marketMacroOpenOriginal",
    ];
    for (const key of keys) {
      const lines = ui.split("\n");
      const idx = lines.findIndex((l) => l.trim().startsWith(`${key}:`));
      expect(idx, key).toBeGreaterThanOrEqual(0);
      const block = lines.slice(idx, idx + 4).join(" ");
      expect(block, key).not.toMatch(/매수|매도|추천|유망|수혜주/);
    }
  });
});
