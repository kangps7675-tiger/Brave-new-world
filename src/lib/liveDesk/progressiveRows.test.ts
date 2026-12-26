import { describe, expect, it } from "vitest";
import {
  DESK_INITIAL_ROWS,
  DESK_MAX_ROWS,
  DESK_ROW_CHUNK,
  capDeskRows,
  initialDeskRows,
  nextDeskRows,
  revealRowsForIndex,
  sliceDeskRows,
} from "@/lib/liveDesk/progressiveRows";

describe("속보 목록 이어 그리기", () => {
  it("첫 화면은 앞쪽 몇 장만 그린다", () => {
    expect(initialDeskRows(0)).toBe(0);
    expect(initialDeskRows(3)).toBe(3);
    expect(initialDeskRows(80)).toBe(DESK_INITIAL_ROWS);
  });

  it("한 조각씩 늘어나고 목록 장수를 넘지 않는다", () => {
    expect(nextDeskRows(8, 80)).toBe(8 + DESK_ROW_CHUNK);
    expect(nextDeskRows(76, 80)).toBe(80);
    expect(nextDeskRows(80, 80)).toBe(80);
    expect(nextDeskRows(8, 0)).toBe(0);
  });

  it("늘어나는 폭이 0이어도 최소 한 장은 더 그린다(멈추지 않게)", () => {
    expect(nextDeskRows(2, 10, 0)).toBe(3);
  });

  it("고른 사건이 안 그린 자리면 그 자리까지 펼친다", () => {
    expect(revealRowsForIndex(8, 80, 20)).toBe(21);
    expect(revealRowsForIndex(8, 80, 3)).toBe(8);
    expect(revealRowsForIndex(8, 80, -1)).toBe(8);
    expect(revealRowsForIndex(8, 10, 99)).toBe(10);
  });

  it("묶음 순서를 지키며 예산만큼만 덜어 내고, 머리글 숫자는 원래 장수를 남긴다", () => {
    const groups = [
      { cat: "flash", items: ["a", "b", "c"] },
      { cat: "ship", items: ["d", "e"] },
      { cat: "front", items: ["f"] },
    ];
    const first = sliceDeskRows(groups, 4);
    expect(first.total).toBe(6);
    expect(first.shown).toBe(4);
    expect(first.rows.map((r) => [r.cat, r.items, r.count, r.hidden])).toEqual([
      ["flash", ["a", "b", "c"], 3, 0],
      ["ship", ["d"], 2, 1],
    ]);

    const all = sliceDeskRows(groups, 99);
    expect(all.shown).toBe(6);
    expect(all.rows).toHaveLength(3);

    const none = sliceDeskRows(groups, 0);
    expect(none.rows).toEqual([]);
    expect(none.shown).toBe(0);
    expect(none.total).toBe(6);
  });

  it("우측 속보는 최신 100장(DESK_MAX_ROWS)까지만 펼친다 — 그보다 긴 목록은 100에서 멈춘다", () => {
    expect(DESK_MAX_ROWS).toBe(100);
    expect(capDeskRows(0)).toBe(0);
    expect(capDeskRows(37)).toBe(37);
    expect(capDeskRows(100)).toBe(100);
    expect(capDeskRows(150)).toBe(100);
    expect(capDeskRows(150, 120)).toBe(120);
    // 이어 그리기는 상한을 넘지 않는다
    let rows = initialDeskRows(capDeskRows(150));
    expect(rows).toBe(8);
    for (let i = 0; i < 40; i += 1) rows = nextDeskRows(rows, capDeskRows(150));
    expect(rows).toBe(100);
  });

  it("예산이 바닥나면 뒤 묶음은 빈 머리글도 세우지 않는다", () => {
    const groups = [
      { cat: "flash", items: ["a", "b"] },
      { cat: "ship", items: ["c"] },
    ];
    const sliced = sliceDeskRows(groups, 2);
    expect(sliced.rows.map((r) => r.cat)).toEqual(["flash"]);
  });
});
