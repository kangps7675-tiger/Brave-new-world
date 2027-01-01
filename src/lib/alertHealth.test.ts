import { describe, expect, it } from "vitest";
import { assessAlertHealth } from "@/lib/alertHealth";

const now = Date.parse("2027-01-01T05:00:00Z");
const fresh = "2027-01-01T04:50:00Z";
const source = (status: string) => ({ status }) as never;
const check = (kind: string, status: string) => ({ kind, status }) as never;
const run = (sources: string[], freshness: Array<[string, string]>, newsFetchedAt: string | null = fresh, articleDates: string[] = [fresh]) =>
  assessAlertHealth({
    health: { sources: sources.map(source), freshness: freshness.map(([k, s]) => check(k, s)) },
    newsFetchedAt,
    articleDates,
    nowMs: now,
  });

describe("assessAlertHealth", () => {
  it("해역 선박 0척, 출처 한 곳 중단, 시세 확인 못함은 알리지 않는다", () => {
    expect(run(["ok", "down"], [["ais", "down"], ["quote", "unknown"]])).toEqual([]);
  });
  it("뉴스가 1시간 넘게 묵으면 알린다", () => {
    expect(run([], [], "2027-01-01T03:59:00Z")).toEqual(["news_stale"]);
  });
  it("뉴스 시각을 못 읽으면 알린다", () => {
    expect(run([], [], null)).toEqual(["news_unreadable"]);
  });
  it("사본은 새것인데 기사가 없거나 새 기사가 끊기면 알린다", () => {
    expect(run([], [], fresh, [])).toEqual(["news_empty"]);
    expect(run([], [], fresh, ["2027-01-01T01:00:00Z", "2027-01-02T00:00:00Z"])).toEqual(["news_no_new"]);
  });
  it("시세가 묵었거나 출처 두 곳이 중단이면 알린다", () => {
    expect(run(["down", "down"], [["quote", "down"]])).toEqual(["quote_stale", "sources_down"]);
  });
});
