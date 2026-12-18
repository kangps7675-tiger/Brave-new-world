import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");

/** 지구본 위에 뜨는 오른쪽 도크 계열 면은 불투명해야 한다. 뒤가 비치면 글자가 안 읽힌다. */
const SURFACES = [
  "src/components/globe/RightDock.tsx",
  "src/components/globe/SegmentedDockPanel.tsx",
  "src/components/globe/TrackingToggles.tsx",
  "src/components/globe/DeskInboxToggle.tsx",
  "src/components/globe/desk/DeskPanel.tsx",
  "src/components/globe/ExternalLayerChips.tsx",
  "src/components/globe/ConflictTrendPanel.tsx",
  "src/components/globe/CountryImpactPanel.tsx",
  "src/components/SitrepLog.tsx",
  "src/components/globe/SecDscaLivePanel.tsx",
];

describe("지구본 위 도크 면은 불투명하다", () => {
  for (const file of SURFACES) {
    it(`${file}에 반투명 바탕이 없다`, () => {
      const src = read(file);
      expect(src).not.toMatch(/bg-\[#0d0a06\]\/\d+/);
      expect(src).not.toMatch(/bg-cv-bg\/\d+/);
    });
  }

  it("도크 이름표와 속보 수신함 글자는 흐린 투명도를 쓰지 않는다", () => {
    for (const file of SURFACES.slice(0, 4)) {
      expect(read(file)).not.toMatch(/text-amber-\d+\/\d+/);
    }
  });
});
