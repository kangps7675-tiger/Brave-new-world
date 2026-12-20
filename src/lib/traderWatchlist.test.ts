import { describe, expect, it } from "vitest";
import {
  MAX_TRADER_WATCH_PINS,
  TRADER_WATCHLIST_KEY,
  isTraderWatchPinned,
  parseTraderWatchlist,
  readTraderWatchlist,
  removeTraderWatchPin,
  toggleTraderWatchPin,
  traderWatchPinKey,
  writeTraderWatchlist,
  type TraderWatchPin,
  type TraderWatchStorage,
} from "@/lib/traderWatchlist";

const NOW = Date.parse("2026-12-21T00:00:00Z");

function memoryStorage(initial: Record<string, string> = {}): TraderWatchStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key]! : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe("트레이더 워치리스트 핀 저장소", () => {
  it("SSR(window 없음)에서는 빈 목록으로 답하고 저장도 조용히 넘긴다", () => {
    expect(typeof window).toBe("undefined");
    expect(readTraderWatchlist()).toEqual([]);
    expect(() => writeTraderWatchlist([{ kind: "ticker", id: "CL=F", addedAt: NOW }])).not.toThrow();
  });

  it("한 번 누르면 핀을 더하고, 다시 누르면 해제한다", () => {
    const one = toggleTraderWatchPin([], { kind: "ticker", id: "CL=F", label: "WTI 원유" }, NOW);
    expect(one).toEqual([{ kind: "ticker", id: "CL=F", label: "WTI 원유", addedAt: NOW }]);
    const two = toggleTraderWatchPin(one, { kind: "ticker", id: "CL=F" }, NOW);
    expect(two).toEqual([]);
  });

  it("종류가 다르면 같은 id라도 다른 핀이다", () => {
    expect(traderWatchPinKey("ticker", "X")).toBe("ticker:X");
    expect(traderWatchPinKey("polymarket", "X")).toBe("polymarket:X");
    const pins = toggleTraderWatchPin([], { kind: "ticker", id: "pm-1" }, NOW);
    expect(isTraderWatchPinned(pins, "ticker", "pm-1")).toBe(true);
    expect(isTraderWatchPinned(pins, "polymarket", "pm-1")).toBe(false);
    const both = toggleTraderWatchPin(pins, { kind: "polymarket", id: "pm-1" }, NOW);
    expect(both).toHaveLength(2);
  });

  it("빈 id는 더하지 않는다", () => {
    const pins = toggleTraderWatchPin([], { kind: "flashpoint", id: "   " }, NOW);
    expect(pins).toEqual([]);
  });

  it("상한을 넘겨 더하려 하면 원래 목록을 그대로 돌려준다", () => {
    let pins: TraderWatchPin[] = [];
    for (let i = 0; i < MAX_TRADER_WATCH_PINS; i += 1) {
      pins = toggleTraderWatchPin(pins, { kind: "ticker", id: `S${i}` }, NOW + i);
    }
    expect(pins).toHaveLength(MAX_TRADER_WATCH_PINS);
    const full = toggleTraderWatchPin(pins, { kind: "ticker", id: "ONE_TOO_MANY" }, NOW);
    expect(full).toBe(pins);
    expect(full).toHaveLength(MAX_TRADER_WATCH_PINS);
    expect(isTraderWatchPinned(full, "ticker", "ONE_TOO_MANY")).toBe(false);
  });

  it("저장한 목록을 그대로 다시 읽고, 버전 키에 남긴다", () => {
    const storage = memoryStorage();
    const pins: TraderWatchPin[] = [
      { kind: "flashpoint", id: "fp-cuba-caribbean", label: "쿠바", addedAt: NOW },
      { kind: "ticker", id: "CL=F", addedAt: NOW },
      { kind: "polymarket", id: "pm-hormuz", addedAt: NOW },
      { kind: "kalshi", id: "KXHORMUZ-27", addedAt: NOW },
    ];
    writeTraderWatchlist(pins, storage);
    expect(storage.data[TRADER_WATCHLIST_KEY]).toBeTruthy();
    expect(readTraderWatchlist(storage)).toEqual(pins);
  });

  it("깨진 JSON·잘못된 항목·중복·상한 초과분은 읽을 때 버린다", () => {
    expect(parseTraderWatchlist("{not json")).toEqual([]);
    expect(parseTraderWatchlist('{"kind":"ticker"}')).toEqual([]);
    const raw = JSON.stringify([
      { kind: "ticker", id: "CL=F", addedAt: NOW },
      { kind: "ticker", id: "CL=F", addedAt: NOW + 1 },
      { kind: "bogus", id: "X" },
      { kind: "ticker", id: "" },
      null,
      { kind: "flashpoint", id: "fp-taiwan-strait", label: "대만해협", addedAt: NOW },
      ...Array.from({ length: 20 }, (_, i) => ({ kind: "polymarket", id: `m${i}`, addedAt: NOW })),
    ]);
    const parsed = parseTraderWatchlist(raw);
    expect(parsed).toHaveLength(MAX_TRADER_WATCH_PINS);
    expect(parsed[0]).toEqual({ kind: "ticker", id: "CL=F", addedAt: NOW });
    expect(parsed[1]).toEqual({ kind: "flashpoint", id: "fp-taiwan-strait", label: "대만해협", addedAt: NOW });
    expect(new Set(parsed.map((p) => traderWatchPinKey(p.kind, p.id))).size).toBe(parsed.length);
  });

  it("저장소가 던져도 읽기·쓰기는 화면을 막지 않는다", () => {
    const broken: TraderWatchStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(readTraderWatchlist(broken)).toEqual([]);
    expect(() => writeTraderWatchlist([{ kind: "ticker", id: "CL=F", addedAt: NOW }], broken)).not.toThrow();
  });

  it("없는 핀을 해제하면 원래 목록 참조를 그대로 돌려준다", () => {
    const pins: TraderWatchPin[] = [{ kind: "ticker", id: "CL=F", addedAt: NOW }];
    expect(removeTraderWatchPin(pins, "ticker", "NOPE")).toBe(pins);
    expect(removeTraderWatchPin(pins, "ticker", "CL=F")).toEqual([]);
  });
});
