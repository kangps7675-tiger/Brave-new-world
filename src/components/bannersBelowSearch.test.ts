import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** 위쪽 가운데에 뜨는 경보·제안 배너는 검색창 아래에서 시작해야 한다. 맨 위에 붙으면 검색창을 덮는다. */
const FILES = [
  "src/components/AirRaidOfferBanner.tsx",
  "src/components/AdsbEmergencyBanner.tsx",
  "src/components/ExerciseOfferBanner.tsx",
  "src/components/MaritimeAlertOfferBanner.tsx",
  "src/components/NatoPerimeterAlertChip.tsx",
  "src/components/globe/DashboardOverlayHost.tsx",
];

describe("상단 배너 위치", () => {
  for (const file of FILES) {
    it(`${file}은 검색창 높이 아래에서 시작한다`, () => {
      const text = readFileSync(file, "utf8");
      expect(text).toContain("--hover-nav-height");
      expect(text).not.toMatch(/fixed left-1\/2 top-\[max\(0\.(65|75)rem,env\(safe-area-inset-top\)\)\]/);
    });
  }
});
