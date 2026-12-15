import { describe, expect, it } from "vitest";
import cases from "@/lib/news/strategicInvestment.cases.json";
import { isStrategicInvestmentNews } from "@/lib/news/strategicInvestment";

/**
 * 사례집. 실제 피드에서 오탐이나 누락을 찾으면 한 줄을 더하고 판별을 고친다.
 * 형식: { text: 제목, expect: 통과해야 하면 true, why: 왜 그렇게 판정하는지 }
 */
describe("전략 투자 판별 사례집", () => {
  for (const row of cases as { text: string; expect: boolean; why: string }[]) {
    it(`${row.expect ? "통과" : "탈락"}: ${row.text} (${row.why})`, () => {
      expect(isStrategicInvestmentNews(row.text)).toBe(row.expect);
    });
  }
});
