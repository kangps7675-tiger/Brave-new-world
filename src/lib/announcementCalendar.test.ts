import { describe, expect, it } from "vitest";
import {
  ANNOUNCEMENT_CALENDAR,
  ANNOUNCEMENT_CALENDAR_2026,
  ANNOUNCEMENT_CALENDAR_2027,
  upcomingAnnouncements,
} from "@/lib/announcementCalendar";

const at = (iso: string) => new Date(iso);

describe("공개 발표 캘린더 · upcomingAnnouncements", () => {
  it("2026-12-16에는 ECB(12/17)·BOJ(12/18)·미 PCE(12/23)가 D-1·D-2·D-7로 선다", () => {
    const next = upcomingAnnouncements(at("2026-12-16T04:00:00Z"), 3);
    expect(next.map((ev) => [ev.id, ev.kind, ev.date, ev.daysUntil])).toEqual([
      ["ecb-2026-12", "ecb", "2026-12-17", 1],
      ["boj-2026-12", "boj", "2026-12-18", 2],
      ["pce-2026-12", "pce", "2026-12-23", 7],
    ]);
  });

  it("이달 지난 일정(FOMC 12/9 등)은 빠지고 오늘 일정은 D-0으로 남는다", () => {
    const ids = upcomingAnnouncements(at("2026-12-16T23:59:00Z"), 20).map((ev) => ev.id);
    expect(ids).not.toContain("fomc-2026-12");
    expect(ids).not.toContain("opec-2026-08");
    const onEcbDay = upcomingAnnouncements(at("2026-12-17T00:00:00Z"), 1);
    expect(onEcbDay[0]).toMatchObject({ id: "ecb-2026-12", daysUntil: 0 });
  });

  it("2027년으로 넘어가면 1월 고용·CPI·BOJ가 이어진다", () => {
    const next = upcomingAnnouncements(at("2026-12-24T00:00:00Z"), 3);
    expect(next.map((ev) => [ev.id, ev.date, ev.daysUntil])).toEqual([
      ["nfp-2027-01", "2027-01-08", 15],
      ["cpi-2027-01", "2027-01-13", 20],
      ["boj-2027-01", "2027-01-22", 29],
    ]);
  });

  it("2027년 FOMC 8회 일정이 공식 날짜(둘째 날) 그대로 실린다", () => {
    const fomc = ANNOUNCEMENT_CALENDAR_2027.filter((ev) => ev.kind === "fomc").map((ev) => ev.date);
    expect(fomc).toEqual([
      "2027-01-27",
      "2027-03-17",
      "2027-04-28",
      "2027-06-09",
      "2027-07-28",
      "2027-09-15",
      "2027-10-27",
      "2027-11-17",
    ]);
  });

  it("2027년 일정은 종류별 개수가 원문과 같고 모두 2027년 안에 있다", () => {
    const byKind = new Map<string, number>();
    for (const ev of ANNOUNCEMENT_CALENDAR_2027) {
      byKind.set(ev.kind, (byKind.get(ev.kind) ?? 0) + 1);
      expect(ev.date.startsWith("2027-")).toBe(true);
    }
    expect(Object.fromEntries(byKind)).toEqual({
      fomc: 8,
      cpi: 12,
      nfp: 12,
      pce: 12,
      ecb: 8,
      boj: 8,
      opec: 1,
    });
  });

  it("OPEC+ 43차 각료회의(2027-06-06)가 실리고, id는 겹치지 않는다", () => {
    const opec = ANNOUNCEMENT_CALENDAR_2027.find((ev) => ev.kind === "opec");
    expect(opec).toMatchObject({ id: "opec-2027-06", date: "2027-06-06" });
    const ids = ANNOUNCEMENT_CALENDAR.map((ev) => ev.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("캘린더 끝(2027-12-22 다음 날)이면 남은 일정이 없다", () => {
    expect(upcomingAnnouncements(at("2027-12-23T00:00:00Z"), 3)).toEqual([]);
  });

  it("2026년 배열에는 12월 16일 뒤에 남은 세 일정이 들어 있다", () => {
    const tail = ANNOUNCEMENT_CALENDAR_2026.filter((ev) => ev.date >= "2026-12-16");
    expect(tail.map((ev) => [ev.kind, ev.date])).toEqual([
      ["ecb", "2026-12-17"],
      ["boj", "2026-12-18"],
      ["pce", "2026-12-23"],
    ]);
  });
});
