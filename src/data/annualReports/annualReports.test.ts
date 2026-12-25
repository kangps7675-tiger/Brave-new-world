import { describe, expect, it } from "vitest";
import { ANNUAL_REPORTS, getAnnualReport } from "./index";
import { CFR_PPS_2027 } from "./cfrPps2027";

describe("연례 보고서 노트 자료", () => {
  it("보고서마다 출처 주소·확인일·쪽수가 있고 id가 겹치지 않는다", () => {
    const ids = new Set<string>();
    for (const r of ANNUAL_REPORTS) {
      expect(ids.has(r.id)).toBe(false);
      ids.add(r.id);
      expect(r.reportUrl).toMatch(/^https:\/\//);
      expect(r.pdfUrl).toMatch(/^https:\/\//);
      expect(r.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.pdfPages).toBeGreaterThan(0);
    }
    expect(getAnnualReport("없는-id")).toBeNull();
  });

  it("줄마다 쪽수가 범위 안이고 인용은 15낱말 이하다", () => {
    for (const r of ANNUAL_REPORTS) {
      const noteIds = new Set<string>();
      for (const n of r.notes) {
        expect(noteIds.has(n.id)).toBe(false);
        noteIds.add(n.id);
        expect(n.pdfPage).toBeGreaterThanOrEqual(1);
        expect(n.pdfPage).toBeLessThanOrEqual(r.pdfPages);
        if (n.quote) expect(n.quote.replace(/\*\*/g, "").split(/\s+/).length).toBeLessThanOrEqual(15);
        // 한 줄 요약이 길어지지 않게
        expect(n.summary.length).toBeLessThanOrEqual(130);
      }
    }
  });

  it("CFR 2027: 30건, 등급 9·9·12, 칸별 4·2·3·5·4·12", () => {
    const c = CFR_PPS_2027.contingencies;
    expect(c).toHaveLength(30);
    expect(new Set(c.map((x) => x.id)).size).toBe(30);
    const tier = (t: string) => c.filter((x) => x.tier === t).length;
    expect([tier("I"), tier("II"), tier("III")]).toEqual([9, 9, 12]);
    const cell = (l: string, i: string) => c.filter((x) => x.likelihood === l && x.impact === i).length;
    expect(cell("high", "high")).toBe(4);
    expect(cell("high", "moderate")).toBe(2);
    expect(cell("moderate", "high")).toBe(3);
    expect(cell("moderate", "moderate")).toBe(5);
    expect(cell("low", "high")).toBe(4);
    expect(cell("moderate", "low")).toBe(12);
    for (const x of c) expect(x.pdfPage).toBeLessThanOrEqual(CFR_PPS_2027.pdfPages);
  });

  it("전망 줄은 보고서 자체 문장에 기대고, 「사라·팔라」 낱말을 쓰지 않는다", () => {
    const outlook = CFR_PPS_2027.notes.filter((n) => n.section === "outlook");
    for (const n of outlook) expect(n.quote).toBeTruthy();
    const all = JSON.stringify(CFR_PPS_2027);
    expect(all).not.toMatch(/매수|매도|사라|팔라|확실히|명백히/);
  });
});
