import { describe, expect, it } from "vitest";
import {
  acknowledgeWatch,
  sortedWatchEntries,
  toggleWatch,
  watchChangeKind,
  watchChanges,
  type WatchMap,
} from "@/lib/mobileApp/watchlist";

const NOW = Date.parse("2026-12-08T08:00:00Z");

describe("지켜보기 별표", () => {
  it("별표를 달면 지금 확인 상태가 적힌다", () => {
    const map = toggleWatch({}, "case-1", { verdict: "likely", docCount: 0 }, NOW);
    expect(map["case-1"]).toEqual({ id: "case-1", verdict: "likely", docCount: 0, addedAt: NOW });
  });

  it("한 번 더 누르면 별표가 빠진다", () => {
    const once = toggleWatch({}, "case-1", { verdict: "likely", docCount: 0 }, NOW);
    const twice = toggleWatch(once, "case-1", { verdict: "likely", docCount: 0 }, NOW);
    expect(twice["case-1"]).toBeUndefined();
  });

  it("원래 목록은 건드리지 않는다", () => {
    const base: WatchMap = {};
    toggleWatch(base, "case-1", { verdict: "likely", docCount: 0 }, NOW);
    expect(Object.keys(base)).toHaveLength(0);
  });

  it("판정이 바뀌면 판정 변화로 센다", () => {
    expect(watchChangeKind({ verdict: "likely", docCount: 0 }, { verdict: "confirmed", docCount: 0 })).toBe(
      "verdict",
    );
  });

  it("공식 문서가 늘면 새 문서로 센다", () => {
    expect(watchChangeKind({ verdict: "confirmed", docCount: 1 }, { verdict: "confirmed", docCount: 2 })).toBe(
      "docs",
    );
  });

  it("아무 것도 안 바뀌면 조용하다", () => {
    expect(watchChangeKind({ verdict: "likely", docCount: 0 }, { verdict: "likely", docCount: 0 })).toBe("none");
    // 문서가 줄었다고 알리지는 않는다
    expect(watchChangeKind({ verdict: "likely", docCount: 3 }, { verdict: "likely", docCount: 1 })).toBe("none");
    expect(watchChangeKind(undefined, { verdict: "likely", docCount: 0 })).toBe("none");
  });

  it("지금 목록에 있는 별표만 달라진 것으로 추린다", () => {
    const map = toggleWatch({}, "case-1", { verdict: "likely", docCount: 0 }, NOW);
    const withDoc = toggleWatch(map, "case-2", { verdict: "confirmed", docCount: 1 }, NOW);
    const changes = watchChanges(withDoc, [
      { id: "case-1", verdict: "confirmed", docCount: 0 },
      { id: "case-2", verdict: "confirmed", docCount: 3 },
      { id: "case-3", verdict: "confirmed", docCount: 0 },
    ]);
    expect(changes).toHaveLength(2);
    expect(changes.find((c) => c.id === "case-1")?.kind).toBe("verdict");
    expect(changes.find((c) => c.id === "case-2")).toMatchObject({ kind: "docs", newDocs: 2 });
  });

  it("달라진 것을 확인하면 다시 조용해진다", () => {
    const map = toggleWatch({}, "case-1", { verdict: "likely", docCount: 0 }, NOW);
    const acked = acknowledgeWatch(map, "case-1", { verdict: "confirmed", docCount: 2 });
    expect(acked["case-1"]).toMatchObject({ verdict: "confirmed", docCount: 2, addedAt: NOW });
    expect(watchChanges(acked, [{ id: "case-1", verdict: "confirmed", docCount: 2 }])).toEqual([]);
  });

  it("알림 줄에 쓸 제목과 지금 상태를 함께 준다", () => {
    const map = toggleWatch({}, "case-1", { verdict: "likely", docCount: 0 }, NOW);
    const [change] = watchChanges(map, [
      { id: "case-1", title: "호르무즈 통항 중단", verdict: "confirmed", docCount: 1 },
    ]);
    expect(change.title).toBe("호르무즈 통항 중단");
    expect(change.now).toEqual({ verdict: "confirmed", docCount: 1 });
  });

  it("별표에 없는 사건을 확인해도 목록은 그대로다", () => {
    const map: WatchMap = {};
    expect(acknowledgeWatch(map, "case-9", { verdict: "confirmed", docCount: 1 })).toBe(map);
  });

  it("최근에 단 별표가 앞에 온다", () => {
    const a = toggleWatch({}, "old", { verdict: "likely", docCount: 0 }, NOW - 1000);
    const b = toggleWatch(a, "new", { verdict: "likely", docCount: 0 }, NOW);
    expect(sortedWatchEntries(b).map((e) => e.id)).toEqual(["new", "old"]);
  });
});
