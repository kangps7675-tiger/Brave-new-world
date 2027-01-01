import { describe, expect, it } from "vitest";
import { ANNUAL_REPORTS, getAnnualReport, reportCadence, reportsByCadence } from "./index";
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

import { summarizeTierMoves, tierMove } from "./compare";

describe("지난해판 대비", () => {
  it("2027 대 2026: 올라감 1·내려감 7·신규 3·그대로 19·빠짐 3", () => {
    const sum = summarizeTierMoves(CFR_PPS_2027)!;
    expect(sum.up.map((c) => c.id)).toEqual(["yemen"]);
    expect(sum.down.map((c) => c.id).sort()).toEqual(
      ["haiti", "north-korea", "russia-nato", "somalia", "south-sudan", "sudan", "venezuela"].sort(),
    );
    expect(sum.fresh.map((c) => c.id).sort()).toEqual(["colombia", "cuba", "terror"]);
    expect(sum.same).toBe(19);
    expect(sum.dropped).toHaveLength(3);
    expect(sum.up.length + sum.down.length + sum.fresh.length + sum.same).toBe(30);
  });

  it("지난해 등급 건수가 지난해판 3·3·3 분포와 맞다(10·10·10 중 올해 남은 것)", () => {
    const c = CFR_PPS_2027.contingencies;
    const had = (t: string) => c.filter((x) => x.prevTier === t).length + CFR_PPS_2027.previous!.dropped.filter((d) => d.prevTier === t).length;
    expect([had("I"), had("II"), had("III")]).toEqual([10, 10, 10]);
    expect(tierMove({ ...c[0]!, prevTier: undefined })).toBeNull();
  });
});

describe("지도 좌표", () => {
  it("장소 없는 둘(AI 사이버·대형 테러)만 비고, 나머지 28건은 위경도 범위 안이다", () => {
    const noGeo = CFR_PPS_2027.contingencies.filter((c) => !c.geo).map((c) => c.id).sort();
    expect(noGeo).toEqual(["ai-cyber", "terror"]);
    for (const c of CFR_PPS_2027.contingencies) {
      if (!c.geo) continue;
      expect(Math.abs(c.geo.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(c.geo.lng)).toBeLessThanOrEqual(180);
      expect(c.geo.lat === 0 && c.geo.lng === 0).toBe(false);
    }
  });
});

describe("격자가 없는 보고서 4편", () => {
  const others = ANNUAL_REPORTS.filter((r) => r.id !== CFR_PPS_2027.id && reportCadence(r) === "annual");

  it("4편이 더해졌고 격자·지난해판 칸이 비어 있다", () => {
    expect(others.map((r) => r.id)).toEqual(["odni-ata-2026", "uscc-annual-2026", "sipri-yearbook-2026", "usgs-mcs-2026"]);
    for (const r of others) {
      expect(r.contingencies).toEqual([]);
      expect(r.previous).toBeUndefined();
    }
  });

  it("묶음마다 줄이 있고 한계 줄이 두 건 이상이며 쪽수가 앞 보고서와 겹치지 않는 범위다", () => {
    for (const r of others) {
      expect(r.notes.filter((n) => n.section === "results").length).toBeGreaterThanOrEqual(8);
      expect(r.notes.filter((n) => n.kind === "limit").length).toBeGreaterThanOrEqual(2);
      expect(r.notes.filter((n) => n.core).length).toBeGreaterThanOrEqual(3);
      expect(r.method.length).toBeGreaterThan(0);
      for (const step of r.method) {
        expect(step.pdfPage).toBeGreaterThanOrEqual(1);
        expect(step.pdfPage).toBeLessThanOrEqual(r.pdfPages);
      }
    }
  });

  it("기관이 직접 낸 평가는 주장으로, 요약본만 읽었다는 한계를 적었다", () => {
    for (const id of ["odni-ata-2026", "uscc-annual-2026"]) {
      const r = getAnnualReport(id)!;
      expect(r.authorNote).toContain("「주장」");
      expect(r.notes.some((n) => n.kind === "claim")).toBe(true);
    }
    expect(getAnnualReport("sipri-yearbook-2026")!.notes.some((n) => n.id === "summary-only")).toBe(true);
    expect(getAnnualReport("uscc-annual-2026")!.notes.some((n) => n.id === "summary-only")).toBe(true);
  });

  it("전망 묶음은 보고서가 직접 적은 것만 둔다: 위협평가·USCC·SIPRI·USGS가 각각 있거나 비어도 된다", () => {
    expect(getAnnualReport("odni-ata-2026")!.notes.some((n) => n.section === "outlook")).toBe(true);
    expect(getAnnualReport("uscc-annual-2026")!.notes.some((n) => n.section === "outlook")).toBe(true);
  });

  it("묶음 이름으로 화면에 나오지 않는 stance 묶음은 쓰지 않는다", () => {
    for (const r of ANNUAL_REPORTS) {
      expect(r.notes.some((n) => n.section === "stance")).toBe(false);
    }
  });
});

describe("월례 기획보고서 갈래", () => {
  it("월례 노트는 모두 한계 줄(읽은 범위 또는 추정 한계)이 둘 이상이고 표지·로고를 쓰지 않는다", () => {
    for (const r of ANNUAL_REPORTS.filter((x) => reportCadence(x) === "monthly")) {
      expect(r.notes.filter((n) => n.kind === "limit").length).toBeGreaterThanOrEqual(2);
      expect(r.method.some((m) => m.when === "읽은 범위")).toBe(true);
      expect(JSON.stringify(r)).not.toMatch(/cover|표지 이미지|logo/i);
    }
  });

  it("연례·월례 두 갈래로 나뉘고 월례에 CSIS 워게임 노트가 있다", () => {
    const groups = reportsByCadence();
    expect(groups.map((g) => g.cadence)).toEqual(["annual", "monthly"]);
    expect(groups[0]!.reports.length).toBe(5);
    // 월례 노트는 정기 갱신으로 늘어난다 — 개수는 고정하지 않고 첫 노트가 있고 모두 월례로 표시됐는지만 본다
    const monthly = groups[1]!.reports.map((r) => r.id);
    expect(monthly).toContain("csis-first-battle-2023");
    expect(monthly.length).toBeGreaterThanOrEqual(1);
    expect(groups[0]!.reports.length + monthly.length).toBe(ANNUAL_REPORTS.length);
    // 갈래를 비운 보고서는 연례로 센다
    expect(reportCadence(CFR_PPS_2027)).toBe("annual");
  });

  it("CSIS 노트는 요약만 읽었다는 한계와 모의 전쟁이 예측이 아니라는 한계를 적는다", () => {
    const r = getAnnualReport("csis-first-battle-2023")!;
    expect(r.notes.some((n) => n.id === "scope-of-read")).toBe(true);
    expect(r.notes.some((n) => n.id === "not-inevitable")).toBe(true);
    expect(r.contingencies).toEqual([]);
    expect(r.notes.every((n) => n.section !== "stance")).toBe(true);
    for (const step of r.method) expect(step.pdfPage).toBeLessThanOrEqual(r.pdfPages);
  });
});
