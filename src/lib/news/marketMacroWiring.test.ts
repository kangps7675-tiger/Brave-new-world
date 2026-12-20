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
    const dashboard = read("components/GlobeDashboard.tsx");
    expect(dashboard).toContain("shouldKeepRssFlashInInbox");
    expect(dashboard).toContain("useMarketMacroFeed");
    expect(dashboard).toContain("marketMacroDeskItems");
    const build = read("lib/incidentStack/build.ts");
    expect(build).toContain("isMarketMacroUrgentFlash");
    expect(build).toContain("marketMacroUrgent");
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
