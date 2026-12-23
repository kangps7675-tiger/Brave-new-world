import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

/**
 * 실시간 갱신의 범위 — PR #679의 뜻(백그라운드 트래픽 절제)은 그대로 두고,
 * 소켓은 하나로 모으고 값은 화면이 떠 있는 동안만 흐르게 한다.
 */
describe("예측 시장 실시간 갱신은 화면이 열려 있을 때만, 한 연결로", () => {
  it("한 연결로 여러 토큰을 구독하고 250ms에 한 번만 화면에 반영한다", () => {
    const hook = read("./usePolymarketBatchLive.ts");
    expect(hook).toContain("const FLUSH_MS = 250;");
    expect(hook).toContain("socket.send(buildMarketSubscribe(ids));");
    expect(read("../../../lib/polymarket/liveBatch.ts")).toContain(
      'JSON.stringify({ assets_ids: ids, type: "market" })',
    );
  });

  it("화면이 보이는 동안에는 급변 알림용으로 20건 전체를, 가려지면 대표 마켓만 받는다", () => {
    const feed = read("./usePolymarketMarketsFeed.ts");
    expect(feed).toContain("const LIST_REFRESH_OPEN_MS = 30_000;");
    expect(feed).toContain("active ? LIST_REFRESH_OPEN_MS : LIST_REFRESH_IDLE_MS");
    // 급변 알림은 목록 전체를 봐야 하고, 탭이 가려지면 대표 마켓으로 줄인다
    expect(feed).toContain("if (active || (alertWatch && pageVisible)) return base.map((market) => market.tokenId);");
    // 보고서 창으로 크게 본 마켓은 팝오버가 닫혀도 계속 받는다
    expect(feed).toContain("if (focusTokenId && !ids.includes(focusTokenId)) ids.push(focusTokenId);");
    expect(read("../PolymarketNavChip.tsx")).toContain(
      "usePolymarketMarketsFeed({ active: open, focusTokenId, alertWatch: true })",
    );
  });

  it("칩과 목록은 목록을 한 번만 받는다 — 숫자가 갈라지던 자리를 없앤다", () => {
    expect(read("../PolymarketNavChip.tsx")).not.toContain('fetch("/api/polymarket?limit=20")');
    expect(read("../PolymarketPanel.tsx")).not.toContain('fetch("/api/polymarket?limit=20")');
    expect(read("../PolymarketPanel.tsx")).toContain("feed.live.viewFor(selectedTokenId)");
  });
});
