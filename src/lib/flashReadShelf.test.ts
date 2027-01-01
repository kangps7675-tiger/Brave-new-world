import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";
import {
  FLASH_SHELF_MAX,
  FLASH_SHELF_STORAGE_KEY,
  addFlashShelfEntry,
  flashShelfEntryFromStackItem,
  getFlashShelf,
  getFlashShelfStackItem,
  parseFlashShelf,
  pushFlashShelf,
  resetFlashShelfForTest,
  type FlashShelfEntry,
} from "./flashReadShelf";

function entry(id: string, readAt: number): FlashShelfEntry {
  return { id, title: `제목 ${id}`, source: "Reuters", at: readAt - 1000, readAt };
}

function stack(id: string, extra: Partial<StackItem> = {}): StackItem {
  return {
    id,
    source: "rss",
    at: 1_700_000_000_000,
    title: `속보 ${id}`,
    place: "middle-east",
    lat: 0,
    lng: 0,
    sea: null,
    ...extra,
  } as StackItem;
}

describe("읽은 속보 선반", () => {
  beforeEach(() => {
    resetFlashShelfForTest();
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    });
  });

  it("새 카드는 맨 앞에 쌓이고 같은 id는 다시 쌓이지 않는다", () => {
    const a = addFlashShelfEntry([], entry("a", 10));
    const b = addFlashShelfEntry(a, entry("b", 20));
    expect(b.map((e) => e.id)).toEqual(["b", "a"]);
    expect(addFlashShelfEntry(b, entry("a", 99))).toBe(b);
  });

  it("상한을 넘으면 오래된 것부터 버린다", () => {
    let list: readonly FlashShelfEntry[] = [];
    for (let i = 0; i < FLASH_SHELF_MAX + 5; i += 1) list = addFlashShelfEntry(list, entry(`id${i}`, i));
    expect(list).toHaveLength(FLASH_SHELF_MAX);
    expect(list[0]?.id).toBe(`id${FLASH_SHELF_MAX + 4}`);
    expect(list.some((e) => e.id === "id0")).toBe(false);
  });

  it("저장본을 읽을 때 깨진 줄·중복은 버리고 최근에 읽은 순으로 돌려준다", () => {
    const raw = JSON.stringify({
      version: 1,
      entries: [entry("old", 1), { id: "bad" }, entry("new", 9), entry("new", 5), { ...entry("x", 3), url: "javascript:alert(1)" }],
    });
    const out = parseFlashShelf(raw);
    expect(out.map((e) => e.id)).toEqual(["new", "x", "old"]);
    expect(out.find((e) => e.id === "x")?.url).toBeUndefined();
    expect(parseFlashShelf("not json")).toEqual([]);
    expect(parseFlashShelf(JSON.stringify({ version: 2, entries: [] }))).toEqual([]);
  });

  it("카드에서 선반 줄을 만들 때 http(s) 원문 주소만 남긴다", () => {
    expect(flashShelfEntryFromStackItem(stack("a", { url: "https://a.test/x" }), 5).url).toBe("https://a.test/x");
    expect(flashShelfEntryFromStackItem(stack("b", { url: "javascript:x" }), 5).url).toBeUndefined();
  });

  it("카드를 열면 저장소와 이 탭의 원본 목록에 함께 쌓인다", () => {
    pushFlashShelf(stack("a"), 100);
    pushFlashShelf(stack("a"), 200);
    expect(getFlashShelf().map((e) => e.id)).toEqual(["a"]);
    expect(getFlashShelf()[0]?.readAt).toBe(100);
    expect(getFlashShelfStackItem("a")?.id).toBe("a");
    const saved = (globalThis as unknown as { window: { localStorage: { getItem: (k: string) => string | null } } }).window.localStorage.getItem(
      FLASH_SHELF_STORAGE_KEY,
    );
    expect(parseFlashShelf(saved).map((e) => e.id)).toEqual(["a"]);
  });
});
