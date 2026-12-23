import { describe, expect, it } from "vitest";
import {
  readVerdictSnapshot,
  summarizeSituations,
  theaterChangesSince,
  verdictChangesSince,
  writeVerdictSnapshot,
  VERDICT_SNAPSHOT_KEY,
  type SituationCase,
} from "@/lib/intel/situationSummary";

const T = Date.UTC(2026, 11, 11, 3);

function c(partial: Partial<SituationCase> & Pick<SituationCase, "id">): SituationCase {
  return { title: partial.id, at: T, verdict: "likely", kind: "conventional", level: 1, ...partial };
}

describe("상황 요약", () => {
  it("계단별 사건 수를 센다 — 핵·전략은 따로", () => {
    const s = summarizeSituations(
      [c({ id: "a" }), c({ id: "b", level: 2 }), c({ id: "c", level: 3 }), c({ id: "d", kind: "nuclear", level: 3 })],
      null,
    );
    expect(s.counts).toEqual({ diplomatic: 1, local: 1, infrastructure: 1, nuclear: 1 });
    expect(s.total).toBe(4);
    expect(s.newlyConfirmed).toBeNull();
  });

  it("지난 확인 이후 새로 확인된 사건을 센다", () => {
    const s = summarizeSituations(
      [
        c({ id: "new", verdict: "confirmed", at: T + 10 }),
        c({ id: "upgraded", verdict: "confirmed", at: T - 100 }),
        c({ id: "same", verdict: "confirmed", at: T - 100 }),
        c({ id: "unconfirmed", verdict: "likely", at: T + 10 }),
      ],
      T,
      { upgraded: "likely", same: "confirmed" },
    );
    expect(s.newlyConfirmed).toBe(2);
  });
});

describe("지난 확인 이후 변화", () => {
  it("판정이 바뀐 사건만 고른다", () => {
    const rows = [c({ id: "a", verdict: "confirmed" }), c({ id: "b", verdict: "likely" }), c({ id: "new" })];
    expect(verdictChangesSince({ a: "likely", b: "likely" }, rows)).toEqual([
      { id: "a", title: "a", from: "likely", to: "confirmed" },
    ]);
    expect(verdictChangesSince(null, rows)).toEqual([]);
  });

  it("기준 시각 이후 계단이 바뀐 전장만 고른다", () => {
    const log = [
      { at: T + 5, from: 1 as const, to: 2 as const, causeId: "x", causeTitle: "x" },
      { at: T - 5, from: 0 as const, to: 1 as const, causeId: "y", causeTitle: "y" },
    ];
    expect(theaterChangesSince([{ theater: "korea", log }, { theater: "japan", log: [log[1]] }], T)).toEqual([
      { theater: "korea", change: log[0] },
    ]);
    expect(theaterChangesSince([{ theater: "korea", log }], null)).toEqual([]);
  });

  it("판정 스냅숏을 저장하고 깨진 값은 버린다", () => {
    const map: Record<string, string> = {};
    const storage = { getItem: (k: string) => map[k] ?? null, setItem: (k: string, v: string) => void (map[k] = v) };
    writeVerdictSnapshot(storage, [c({ id: "a", verdict: "confirmed" })]);
    expect(readVerdictSnapshot(storage)).toEqual({ a: "confirmed" });
    map[VERDICT_SNAPSHOT_KEY] = JSON.stringify({ a: "maybe", b: "nodata" });
    expect(readVerdictSnapshot(storage)).toEqual({ b: "nodata" });
    map[VERDICT_SNAPSHOT_KEY] = "{";
    expect(readVerdictSnapshot(storage)).toBeNull();
  });
});
