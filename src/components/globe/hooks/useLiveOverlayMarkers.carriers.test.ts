import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 2026-12-28 필성 「항모랑 주요함선 전술창에서 보여야함. 왜 안보임」.
 * 항모 마커가 GPS 교란 레이어(첫 화면·관측창 기본 ON)가 켜져 있으면 통째로 빈 목록이 되던
 * 옛 「GPSJam 솔로」 규칙이 남아 있었다. 전술창은 이 레이어를 끄지 않아 항모가 늘 숨었다.
 */
const src = readFileSync(join(__dirname, "useLiveOverlayMarkers.ts"), "utf8");

describe("항모 마커 · GPS 교란 레이어와 무관", () => {
  it("미국·타국 항모 목록이 GPS 교란 값으로 비워지지 않는다", () => {
    expect(src).not.toMatch(/isEconomyViewer \|\| showGpsInterference/);
    expect(src).toMatch(/isEconomyViewer \? \[\] : filterVisibleCarriers\(/);
    expect(src).toMatch(/isEconomyViewer \? \[\] : filterVisibleForeignCarriers\(/);
  });
});
