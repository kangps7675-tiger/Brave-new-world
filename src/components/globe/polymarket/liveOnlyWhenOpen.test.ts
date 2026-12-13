import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

describe("예측 시장 실시간 갱신은 화면이 열려 있을 때만", () => {
  it("실시간 소켓은 보고서 창이 열려 있을 때만 켠다", () => {
    const src = read("../PolymarketPanel.tsx");
    expect(src).toContain("usePolymarketLive(selected?.tokenId ?? null, focusOpen && Boolean(selected))");
  });

  it("목록은 팝오버가 열려 있을 때만 30초, 닫혀 있으면 10분마다 받는다", () => {
    const src = read("../PolymarketPanel.tsx");
    expect(src).toContain("const LIST_REFRESH_OPEN_MS = 30_000;");
    expect(src).toContain("active ? LIST_REFRESH_OPEN_MS : LIST_REFRESH_IDLE_MS");
    expect(read("../PolymarketNavChip.tsx")).toContain("active={open}");
  });

  it("받은 메시지는 250ms마다 화면에 반영한다", () => {
    expect(read("./usePolymarketLive.ts")).toContain("const FLUSH_MS = 250;");
  });
});
