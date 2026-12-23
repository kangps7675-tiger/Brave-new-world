import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { flashVerdictLabel, type FlashVerdict } from "@/lib/news/flashVerdict";

const src = readFileSync(join(__dirname, "LiveFlashDesk.tsx"), "utf8");
const VERDICTS: FlashVerdict[] = ["confirmed", "likely", "solo", "nodata"];

describe("속보 수신함의 판정 표시", () => {
  it("카드마다 판정 칩이 있고 맨 앞에 나온다", () => {
    expect(src).toContain("data-flash-verdict={v}");
    const chip = src.indexOf("data-flash-verdict={v}");
    const category = src.indexOf("CAT_LABEL[c].ink", chip);
    expect(chip).toBeGreaterThan(0);
    expect(category).toBeGreaterThan(chip);
  });

  it("목록 위에 네 판정의 집계 줄이 있다", () => {
    expect(src).toContain("data-flash-verdict-summary");
    expect(src).toContain("VERDICT_ORDER.map");
  });

  it("네 판정 모두 칩 색이 정의돼 있고 라벨이 한국어·영어로 나온다", () => {
    for (const v of VERDICTS) {
      expect(src).toContain(`${v}: {`);
      expect(flashVerdictLabel(v, "ko").length).toBeGreaterThan(0);
      expect(flashVerdictLabel(v, "en").length).toBeGreaterThan(0);
    }
  });

  it("도착 알림 배지는 판정 칩보다 작다(text-caption·border-2를 쓰지 않는다)", () => {
    const i = src.indexOf("data-flash-new-badge");
    const around = src.slice(Math.max(0, i - 400), i);
    expect(around).not.toContain("text-caption");
    expect(around).not.toContain("border-2");
  });
});
