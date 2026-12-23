import { beforeEach, describe, expect, it } from "vitest";
import { upcomingAnnouncements } from "@/lib/announcementCalendar";
import {
  closeMacroReport,
  getMacroReportState,
  openMacroReport,
  resetMacroReport,
  subscribeMacroReport,
} from "@/lib/macroReportStore";
import type { MacroCountdownRow } from "@/lib/polymarket/macroMarkets";

const row: MacroCountdownRow = {
  event: upcomingAnnouncements(new Date("2026-12-16T04:00:00Z"), 1)[0]!,
  match: null,
  liveProbability: null,
};

beforeEach(() => {
  resetMacroReport();
});

describe("macroReportStore · 리포트 열기", () => {
  it("openMacroReport는 일정 한 벌을 싣고 구독자에게 알린다", () => {
    let calls = 0;
    const off = subscribeMacroReport(() => {
      calls += 1;
    });
    openMacroReport(row, 1_000);
    expect(getMacroReportState()?.row.event.id).toBe("ecb-2026-12");
    expect(getMacroReportState()?.at).toBe(1_000);
    expect(calls).toBe(1);
    off();
    closeMacroReport();
    expect(getMacroReportState()).toBeNull();
    expect(calls).toBe(1);
  });

  it("보는 사람이 없을 때 닫아도 아무 일도 하지 않는다", () => {
    let calls = 0;
    subscribeMacroReport(() => {
      calls += 1;
    });
    closeMacroReport();
    expect(calls).toBe(0);
    expect(getMacroReportState()).toBeNull();
  });

  it("일정 id가 없는 빈 값으로는 열지 않는다", () => {
    openMacroReport({ ...row, event: { ...row.event, id: "" } });
    expect(getMacroReportState()).toBeNull();
  });
});
