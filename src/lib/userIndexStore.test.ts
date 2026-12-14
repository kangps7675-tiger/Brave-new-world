import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  EMPTY_INDEX,
  USER_INDEX_STORAGE_KEY,
  addEntry,
  clearIndex,
  collectTags,
  exportFileName,
  filterEntries,
  importFromJson,
  parseIndex,
  readIndex,
  removeEntry,
  sortEntries,
  toJson,
  toMarkdown,
  updateEntry,
  type IndexEntry,
} from "@/lib/userIndexStore";

/**
 * localStorage 스텁 — vitest는 environment: "node"라 브라우저 저장소가 없다.
 * 실제 브라우저의 최소 동작(문자열 저장·삭제·길이)만 흉내 낸다.
 */
function installStorage(limit = Number.POSITIVE_INFINITY) {
  const map = new Map<string, string>();
  const store = {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (value.length > limit) {
        const error = new Error("QuotaExceededError");
        error.name = "QuotaExceededError";
        throw error;
      }
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
  };
  Object.defineProperty(globalThis, "window", {
    value: { localStorage: store, dispatchEvent: () => true, addEventListener: () => undefined, removeEventListener: () => undefined },
    configurable: true,
    writable: true,
  });
  return map;
}

function sample(overrides: Partial<Parameters<typeof addEntry>[0]> = {}) {
  return {
    kind: "highlight" as const,
    docId: "event-1",
    docKind: "event" as const,
    docTitle: "호르무즈 해협 유조선 피격",
    sourceLabel: "Reuters",
    sourceUrl: "https://example.com/a",
    coord: { lat: 26.5, lng: 56.2 },
    quote: "이란 혁명수비대가 유조선을 나포했다.",
    color: "yellow" as const,
    ...overrides,
  };
}

describe("내 색인함 저장소", () => {
  beforeEach(() => {
    installStorage();
  });
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
  });

  it("항목을 더하면 localStorage에 남고 다시 읽힌다", () => {
    const entry = addEntry(sample({ note: "9월에도 같은 배가 지나갔다" }));
    expect(entry).not.toBeNull();
    const again = readIndex();
    expect(again.version).toBe(1);
    expect(again.entries).toHaveLength(1);
    expect(again.entries[0].quote).toContain("나포");
    expect(again.entries[0].note).toContain("9월");
    expect(again.entries[0].color).toBe("yellow");
  });

  it("같은 자리에 같은 색으로 또 그으면 항목을 늘리지 않는다", () => {
    const anchor = { block: 3, occurrence: 1, start: 10, end: 24 };
    addEntry(sample({ anchor }));
    const dup = addEntry(sample({ anchor }));
    expect(readIndex().entries).toHaveLength(1);
    expect(dup?.id).toBe(readIndex().entries[0].id);
  });

  it("메모·태그를 고치고 지울 수 있다", () => {
    const entry = addEntry(sample());
    const updated = updateEntry(entry!.id, { note: "원문 확인 필요", tags: ["호르무즈", "유조선", "호르무즈"] });
    expect(updated?.note).toBe("원문 확인 필요");
    // 같은 태그는 한 번만
    expect(updated?.tags).toEqual(["호르무즈", "유조선"]);
    expect(removeEntry(entry!.id)).toBe(true);
    expect(readIndex().entries).toHaveLength(0);
  });

  it("빈 따옴표는 담지 않는다 — 빈 형광펜이 색인함에 쌓이지 않게", () => {
    expect(addEntry(sample({ quote: "   " }))).toBeNull();
    expect(readIndex().entries).toHaveLength(0);
  });

  it("깨진 JSON·모르는 모양은 빈 색인으로 돌아간다", () => {
    window.localStorage.setItem(USER_INDEX_STORAGE_KEY, "{not json");
    expect(readIndex()).toEqual(EMPTY_INDEX);
    window.localStorage.setItem(USER_INDEX_STORAGE_KEY, JSON.stringify({ entries: [{ id: "x" }] }));
    expect(readIndex().entries).toHaveLength(0);
  });

  it("저장 용량이 차면 오래된 항목을 덜어 내고 남은 것을 쓴다", () => {
    // 항목 하나가 대략 300바이트 — 1200바이트면 두어 개만 들어간다
    installStorage(1_200);
    for (let i = 0; i < 6; i += 1) {
      addEntry(sample({ quote: `${i}번째 줄 — ${"가".repeat(60)}` , anchor: { block: i, occurrence: 0, start: 0, end: 4 } }));
    }
    const kept = readIndex().entries;
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.length).toBeLessThan(6);
  });

  it("검색어·태그·색·갈래로 거른다", () => {
    addEntry(sample({ docTitle: "해협 통행량", quote: "해협 통행량이 줄었다", tags: ["해협"], color: "blue" }));
    addEntry(
      sample({
        docTitle: "보험료",
        quote: "유조선 보험료가 뛰었다",
        color: "pink",
        anchor: { block: 1, occurrence: 0, start: 0, end: 3 },
      }),
    );
    addEntry(sample({ kind: "scrap", docTitle: "해양법", quote: "유엔해양법협약 전문", tags: ["해협"] } as never));
    const all = readIndex().entries;
    expect(filterEntries(all, { query: "유조선" })).toHaveLength(1);
    expect(filterEntries(all, { colors: ["pink"] })).toHaveLength(1);
    expect(filterEntries(all, { tags: ["해협"] })).toHaveLength(2);
    expect(filterEntries(all, { kinds: ["scrap"] })).toHaveLength(1);
    expect(collectTags(all)[0]).toEqual({ tag: "해협", count: 2 });
  });

  it("최근에 손댄 항목이 먼저 온다", () => {
    const a = addEntry(sample({ quote: "가", at: "2026-12-01T00:00:00.000Z" }));
    const b = addEntry(sample({ quote: "나", at: "2026-12-02T00:00:00.000Z" }));
    const sorted = sortEntries(readIndex().entries);
    // b가 더 최근(at 12-02)이므로 b가 먼저다
    expect(sorted[0].id).toBe(b?.id);
    expect(sorted[1].id).toBe(a?.id);
    updateEntry(b!.id, { note: "다시 봄" });
    const again = sortEntries(readIndex().entries);
    expect(again[0].id).toBe(b?.id);
  });

  it("Markdown·JSON으로 내보내고 JSON은 그대로 되읽는다", () => {
    addEntry(sample({ note: "메모", tags: ["호르무즈"] }));
    const entries = readIndex().entries;
    const md = toMarkdown(entries, "내 색인함");
    expect(md).toContain("# 내 색인함");
    expect(md).toContain("> ");
    expect(md).toContain("#호르무즈");
    expect(md).toContain("https://example.com/a");
    const json = toJson(entries);
    expect(importFromJson(json)).toEqual(entries);
    expect(exportFileName("md", new Date("2026-12-14T10:00:00"))).toBe("내-색인함-2026-12-14.md");
  });

  it("브라우저 저장소가 없으면(SSR) 아무것도 던지지 않는다", () => {
    Reflect.deleteProperty(globalThis, "window");
    expect(readIndex()).toEqual(EMPTY_INDEX);
    expect(addEntry(sample())).not.toBeNull(); // 값은 만들되 저장만 건너뛴다
    expect(clearIndex()).toBe(false);
  });
});

describe("parseIndex", () => {
  it("모르는 색은 노랑으로, 스크랩은 앵커·색을 버린다", () => {
    const raw = JSON.stringify({
      entries: [
        {
          id: "a",
          kind: "scrap",
          docId: "d",
          docTitle: "문서",
          quote: "첫 문장",
          color: "purple",
          anchor: { block: 2, occurrence: 0, start: 0, end: 3 },
        },
      ],
    });
    const parsed = parseIndex(raw);
    const entry: IndexEntry = parsed.entries[0];
    expect(entry.color).toBeNull();
    expect(entry.anchor).toBeNull();
  });
});
