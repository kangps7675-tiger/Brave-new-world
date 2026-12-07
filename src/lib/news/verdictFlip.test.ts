import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  FLIP_SHOW_FOR_MS,
  FLIP_STORAGE_KEY,
  readFlashVerdicts,
  recordFlashVerdicts,
} from "./verdictFlip";

/**
 * 판정 변경 기록 — 브라우저 저장소만 갈아 끼워 검사한다.
 * 판정 자체(독립 매체 세기)는 여기서 다시 검사하지 않는다(flashVerdict.test가 맡는다).
 */

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

const T0 = Date.UTC(2026, 11, 7, 6, 0, 0);

beforeEach(() => {
  const storage = memoryStorage();
  (globalThis as unknown as { window: unknown }).window = { localStorage: storage };
});

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe("recordFlashVerdicts", () => {
  it("처음 본 사건은 기준선만 남기고 배지를 달지 않는다", () => {
    const flips = recordFlashVerdicts([{ id: "a", verdict: "likely" }], T0);
    expect(flips.size).toBe(0);
    const store = readFlashVerdicts();
    expect(store.a?.v).toBe("likely");
    expect(store.a?.flip).toBeUndefined();
  });

  it("판정이 실제로 달라진 사건만 배지를 돌려준다", () => {
    recordFlashVerdicts(
      [
        { id: "a", verdict: "likely" },
        { id: "b", verdict: "confirmed" },
      ],
      T0,
    );
    const flips = recordFlashVerdicts(
      [
        { id: "a", verdict: "confirmed" },
        { id: "b", verdict: "confirmed" },
      ],
      T0 + 60_000,
    );
    expect([...flips.keys()]).toEqual(["a"]);
    expect(flips.get("a")).toEqual({ from: "likely", to: "confirmed", observedAt: T0 + 60_000 });
  });

  it("바뀐 뒤 같은 판정이 이어져도 배지는 유지된다(새로고침해도)", () => {
    recordFlashVerdicts([{ id: "a", verdict: "nodata" }], T0);
    recordFlashVerdicts([{ id: "a", verdict: "likely" }], T0 + 1_000);
    const again = recordFlashVerdicts([{ id: "a", verdict: "likely" }], T0 + 2_000);
    expect(again.get("a")).toEqual({ from: "nodata", to: "likely", observedAt: T0 + 1_000 });
  });

  it("보여 주는 기간이 지나면 배지를 지운다", () => {
    recordFlashVerdicts([{ id: "a", verdict: "nodata" }], T0);
    recordFlashVerdicts([{ id: "a", verdict: "confirmed" }], T0 + 1_000);
    const stale = recordFlashVerdicts([{ id: "a", verdict: "confirmed" }], T0 + FLIP_SHOW_FOR_MS + 2_000);
    expect(stale.size).toBe(0);
    expect(readFlashVerdicts().a?.flip).toBeUndefined();
  });

  it("저장소가 막혀 있어도(사생활 모드) 던지지 않는다", () => {
    (globalThis as unknown as { window: unknown }).window = {
      get localStorage(): Storage {
        throw new Error("blocked");
      },
    };
    expect(() => recordFlashVerdicts([{ id: "a", verdict: "likely" }], T0)).not.toThrow();
    expect(recordFlashVerdicts([{ id: "a", verdict: "likely" }], T0).size).toBe(0);
  });

  it("저장 키는 straitdesk 접두사를 지킨다(방문자 설정 초기화 방지)", () => {
    expect(FLIP_STORAGE_KEY.startsWith("straitdesk-")).toBe(true);
  });
});
