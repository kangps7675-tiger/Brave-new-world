import { beforeEach, describe, expect, it } from "vitest";
import {
  HIGHLIGHT_MAX,
  HIGHLIGHT_STORAGE_KEY,
  HIGHLIGHT_WINDOW_MS,
  appendHighlightRecord,
  getHighlightRecords,
  getHighlightTourEnabled,
  planHighlightTour,
  readHighlightRecords,
  recordHighlightFromUpgrade,
  resetHighlightsForTest,
  setHighlightTourEnabled,
  subscribeHighlightRecords,
  subscribeHighlightTour,
  type HighlightRecord,
} from "./highlights";

const NOW = 1_800_000_000_000;

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    dump: () => Object.fromEntries(map),
  };
}

const rec = (id: string, ageMs: number, extra: Partial<HighlightRecord> = {}): HighlightRecord => ({
  id,
  title: `title ${id}`,
  lat: 37,
  lng: 127,
  to: "confirmed",
  at: NOW - ageMs,
  ...extra,
});

describe("하이라이트 24시간 기록", () => {
  beforeEach(() => resetHighlightsForTest());

  it("승급은 실제 좌표가 있을 때만 기록하고 localStorage에 남긴다", () => {
    const storage = fakeStorage();
    const r1 = appendHighlightRecord(
      { id: "e1", title: "t1", to: "confirmed", lat: 37, lng: 127, at: NOW },
      [],
      NOW,
      storage,
    );
    expect(r1.added).toBe(true);
    const r2 = appendHighlightRecord(
      { id: "e2", title: "t2", to: "likely", lat: null, lng: null, at: NOW },
      r1.records,
      NOW,
      storage,
    );
    expect(r2.added).toBe(false);
    // 확인·유력 승급이 아닌 것은 기록하지 않는다
    const r3 = appendHighlightRecord(
      { id: "e3", title: "t3", to: "solo" as unknown as "likely", lat: 38, lng: 128, at: NOW },
      r1.records,
      NOW,
      storage,
    );
    expect(r3.added).toBe(false);
    const stored = JSON.parse(storage.dump()[HIGHLIGHT_STORAGE_KEY]!);
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe("e1");
  });

  it("24시간이 지난 기록은 읽을 때와 더할 때 모두 빠진다", () => {
    const storage = fakeStorage();
    storage.setItem(
      HIGHLIGHT_STORAGE_KEY,
      JSON.stringify([rec("old", HIGHLIGHT_WINDOW_MS + 1), rec("fresh", 60_000)]),
    );
    expect(readHighlightRecords(NOW, storage).map((r) => r.id)).toEqual(["fresh"]);
    const next = appendHighlightRecord(
      { id: "new", title: "n", to: "confirmed", lat: 38, lng: 128, at: NOW },
      readHighlightRecords(NOW, storage),
      NOW,
      storage,
    );
    expect(next.records.map((r) => r.id)).toEqual(["new", "fresh"]);
  });

  it("기록은 상한을 넘지 않는다", () => {
    const storage = fakeStorage();
    let records: HighlightRecord[] = [];
    for (let i = 0; i < HIGHLIGHT_MAX + 5; i += 1) {
      records = appendHighlightRecord(
        { id: `e${i}`, title: "t", to: "confirmed", lat: 30 + i * 0.01, lng: 127, at: NOW + i },
        records,
        NOW + i,
        storage,
      ).records;
    }
    expect(records).toHaveLength(HIGHLIGHT_MAX);
  });

  it("투어 계획은 24시간 안 좌표 있는 기록만 확인 먼저, 최신순으로 최대 8곳", () => {
    const records = [
      rec("a", 60_000, { to: "likely" }),
      rec("b", 120_000, { to: "confirmed" }),
      rec("c", 30_000, { to: "confirmed" }),
      rec("old", HIGHLIGHT_WINDOW_MS + 1, { to: "confirmed" }),
      rec("bad", 10_000, { lat: 0, lng: 0 }),
    ];
    expect(planHighlightTour(records, NOW).map((r) => r.id)).toEqual(["c", "b", "a"]);
  });

  it("승급 기록과 투어 켜기/끄기는 저장소 구독자에게 알린다", () => {
    let recCalls = 0;
    let tourCalls = 0;
    subscribeHighlightRecords(() => {
      recCalls += 1;
    });
    subscribeHighlightTour(() => {
      tourCalls += 1;
    });
    expect(recordHighlightFromUpgrade({ id: "u1", title: "u", to: "confirmed", lat: 37, lng: 127, at: NOW }, NOW)).toBe(true);
    expect(getHighlightRecords(NOW).map((r) => r.id)).toEqual(["u1"]);
    expect(recCalls).toBe(1);
    setHighlightTourEnabled(true);
    expect(getHighlightTourEnabled()).toBe(true);
    expect(tourCalls).toBe(1);
  });
});
