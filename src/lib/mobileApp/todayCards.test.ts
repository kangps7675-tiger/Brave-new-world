import { describe, expect, it } from "vitest";
import { pickTodayCards, scoreTodayCard } from "@/lib/mobileApp/todayCards";
import type { MobileFeedRow } from "@/lib/mobileFeed/feedModel";

const NOW = Date.parse("2026-12-08T08:00:00Z");

function row(over: Partial<MobileFeedRow> & { id: string }): MobileFeedRow {
  return {
    title: "사건",
    place: "호르무즈",
    at: NOW - 3_600_000,
    lat: 26.6,
    lng: 56.3,
    verdict: "likely",
    sourceCount: 1,
    docCount: 0,
    summary: "",
    ...over,
  };
}

describe("오늘 핵심 3장 고르기", () => {
  it("확인된 사건이 한 곳 보도 사건보다 앞선다", () => {
    const confirmed = row({ id: "a", verdict: "confirmed", sourceCount: 2 });
    const likely = row({ id: "b", verdict: "likely", sourceCount: 1 });
    expect(scoreTodayCard(confirmed, NOW)).toBeGreaterThan(scoreTodayCard(likely, NOW));
  });

  it("공식 문서가 붙은 사건을 올려 본다", () => {
    const withDoc = row({ id: "a", docCount: 1 });
    const without = row({ id: "b", docCount: 0 });
    expect(scoreTodayCard(withDoc, NOW)).toBeGreaterThan(scoreTodayCard(without, NOW));
  });

  it("갓 들어온 사건을 조금 더 본다", () => {
    const fresh = row({ id: "a", at: NOW - 30 * 60_000 });
    const old = row({ id: "b", at: NOW - 30 * 3_600_000 });
    expect(scoreTodayCard(fresh, NOW)).toBeGreaterThan(scoreTodayCard(old, NOW));
  });

  it("세 장까지 고르고 같은 곳 사건은 뒤로 미룬다", () => {
    const rows = [
      row({ id: "a", place: "호르무즈", verdict: "confirmed", sourceCount: 3 }),
      row({ id: "b", place: "호르무즈", verdict: "confirmed", sourceCount: 2 }),
      row({ id: "c", place: "홍해", verdict: "confirmed", sourceCount: 2 }),
      row({ id: "d", place: "한반도", verdict: "likely", sourceCount: 1 }),
    ];
    const picked = pickTodayCards(rows, 3, NOW);
    expect(picked).toHaveLength(3);
    expect(picked.map((r) => r.id)).toEqual(["a", "c", "d"]);
  });

  it("한 곳에 몰린 날에도 세 장은 채운다", () => {
    const rows = [
      row({ id: "a", place: "호르무즈", verdict: "confirmed", sourceCount: 3 }),
      row({ id: "b", place: "호르무즈", verdict: "confirmed", sourceCount: 2 }),
      row({ id: "c", place: "호르무즈", verdict: "likely", sourceCount: 1 }),
    ];
    const picked = pickTodayCards(rows, 3, NOW);
    expect(picked.map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("카드가 모자라면 있는 만큼만 준다", () => {
    expect(pickTodayCards([], 3, NOW)).toEqual([]);
    expect(pickTodayCards([row({ id: "only" })], 3, NOW)).toHaveLength(1);
    expect(pickTodayCards([row({ id: "only" })], 0, NOW)).toEqual([]);
  });

  it("같은 점수면 최신 사건이 앞선다", () => {
    const newer = row({ id: "a", at: NOW - 10 * 60_000 });
    const older = row({ id: "b", place: "홍해", at: NOW - 60 * 60_000 });
    expect(pickTodayCards([older, newer], 2, NOW).map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("들어온 배열은 건드리지 않는다", () => {
    const rows = [row({ id: "a" }), row({ id: "b", place: "홍해", verdict: "confirmed" })];
    const before = rows.map((r) => r.id);
    pickTodayCards(rows, 2, NOW);
    expect(rows.map((r) => r.id)).toEqual(before);
  });
});
