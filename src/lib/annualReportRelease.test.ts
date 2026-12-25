import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ANNUAL_REPORTS } from "@/data/annualReports";
import {
  ANNUAL_REPORT_SEEN_KEY,
  freshReports,
  markReportSeen,
  pickReleaseToOpen,
  readSeenReportIds,
  type SeenStorage,
} from "./annualReportRelease";

const NOW = Date.parse("2026-12-26T03:00:00Z");

function memory(initial?: string): SeenStorage & { raw: () => string | null } {
  let v: string | null = initial ?? null;
  return { getItem: () => v, setItem: (_k, val) => void (v = val), raw: () => v };
}

describe("새 보고서 자동 열기", () => {
  it("모든 보고서에 읽을 수 있는 발행일이 있다", () => {
    for (const r of ANNUAL_REPORTS) {
      expect(r.publishedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isFinite(Date.parse(`${r.publishedOn}T00:00:00Z`))).toBe(true);
    }
  });

  it("2026-12-26 기준 45일 안은 CFR(12/16)과 USCC(11/18)뿐이고 새 것부터다", () => {
    expect(freshReports(ANNUAL_REPORTS, NOW).map((r) => r.id)).toEqual(["cfr-pps-2027", "uscc-annual-2026"]);
  });

  it("발행일이 미래이거나 창 밖이면 뺀다", () => {
    const future = { ...ANNUAL_REPORTS[0]!, id: "future", publishedOn: "2027-01-05" };
    const old = { ...ANNUAL_REPORTS[0]!, id: "old", publishedOn: "2026-10-01" };
    expect(freshReports([future, old], NOW)).toEqual([]);
  });

  it("한 번에 하나만 고르고, 본 것은 건너뛴다", () => {
    expect(pickReleaseToOpen(ANNUAL_REPORTS, NOW, [])?.id).toBe("cfr-pps-2027");
    expect(pickReleaseToOpen(ANNUAL_REPORTS, NOW, ["cfr-pps-2027"])?.id).toBe("uscc-annual-2026");
    expect(pickReleaseToOpen(ANNUAL_REPORTS, NOW, ["cfr-pps-2027", "uscc-annual-2026"])).toBeNull();
  });

  it("본 목록을 저장하고, 깨진 저장값이면 빈 목록으로 읽는다", () => {
    const store = memory();
    markReportSeen("a", store);
    markReportSeen("b", store);
    markReportSeen("a", store);
    expect(readSeenReportIds(store)).toEqual(["a", "b"]);
    expect(store.raw()).toContain("a");
    expect(readSeenReportIds(memory("{깨짐"))).toEqual([]);
    expect(readSeenReportIds(memory('{"x":1}'))).toEqual([]);
    expect(ANNUAL_REPORT_SEEN_KEY).toBe("cv-annual-report-seen-v1");
  });

  it("저장소가 없으면 읽기·쓰기 모두 조용히 넘어간다", () => {
    expect(readSeenReportIds(null)).toEqual([]);
    expect(() => markReportSeen("a", null)).not.toThrow();
  });
});

describe("자동 열기 감시자는 대시보드를 다시 그리게 하지 않는다", () => {
  const dashboard = readFileSync("src/components/GlobeDashboard.tsx", "utf8");
  const watcher = readFileSync("src/components/globe/AnnualReportReleaseWatcher.tsx", "utf8");

  it("감시자는 화면에 아무것도 그리지 않고 상태도 들지 않는다", () => {
    expect(watcher).toMatch(/return null;/);
    expect(watcher).not.toMatch(/useState\(/);
  });

  it("대시보드가 넘기는 값은 true/false 하나뿐이다", () => {
    const start = dashboard.indexOf("<AnnualReportReleaseWatcher");
    const end = dashboard.indexOf("/>", start);
    const tag = dashboard.slice(start, end);
    expect(tag).toMatch(/enabled=\{/);
    expect(tag.match(/\b\w+=\{/g)).toEqual(["enabled={"]);
    expect(tag).not.toMatch(/\[\]|new Set|=>/);
  });
});
