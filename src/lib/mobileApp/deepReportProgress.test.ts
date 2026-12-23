import { describe, expect, it } from "vitest";
import {
  DEEP_REPORT_READ_STORAGE_KEY,
  countRead,
  countReadToday,
  emptyProgress,
  isRead,
  loadProgress,
  markRead,
  markUnread,
  parseProgress,
  saveProgress,
  serializeProgress,
  startOfDay,
} from "@/lib/mobileApp/deepReportProgress";

/** localStorage 대신 쓰는 그릇 — 브라우저 없이 저장 동작을 본다 */
function fakeStorage(initial: Record<string, string> = {}) {
  const box = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => box.get(key) ?? null,
    setItem: (key: string, value: string) => void box.set(key, value),
    removeItem: (key: string) => void box.delete(key),
    clear: () => box.clear(),
    key: (i: number) => [...box.keys()][i] ?? null,
    get length() {
      return box.size;
    },
  } as Storage;
}

describe("심층 보고서 읽음 기록", () => {
  it("기록을 저장했다 읽으면 그대로 돌아온다", () => {
    const progress = markRead(emptyProgress(), "doc:a", 1_000);
    expect(parseProgress(serializeProgress(progress))).toEqual(progress);
  });

  it("깨진 저장값은 빈 기록으로 넘어간다", () => {
    expect(parseProgress("not json")).toEqual({ read: {} });
    expect(parseProgress(JSON.stringify({ read: { a: "x", b: 5 } }))).toEqual({ read: { b: 5 } });
    expect(parseProgress(null)).toEqual({ read: {} });
  });

  it("읽음·풀기·개수 세기", () => {
    let p = emptyProgress();
    expect(isRead(p, "doc:a")).toBe(false);
    p = markRead(p, "doc:a", 10);
    expect(isRead(p, "doc:a")).toBe(true);
    p = markRead(p, "research:https://x/y", 20);
    expect(countRead(p)).toBe(2);
    expect(countRead(p, ["doc:a", "doc:b"])).toBe(1);
    p = markUnread(p, "doc:a");
    expect(isRead(p, "doc:a")).toBe(false);
    expect(countRead(p)).toBe(1);
  });

  it("빈 열쇠는 세지 않는다", () => {
    const p = markRead(emptyProgress(), "", 10);
    expect(countRead(p)).toBe(0);
  });

  it("오늘 확인한 근거만 센다", () => {
    const now = new Date("2026-12-10T19:00:00+09:00").getTime();
    const yesterday = startOfDay(now) - 60_000;
    let p = markRead(emptyProgress(), "doc:old", yesterday);
    p = markRead(p, "doc:new", now);
    expect(countReadToday(p, now)).toBe(1);
    expect(countRead(p)).toBe(2);
  });

  it("상한을 넘으면 가장 오래된 기록부터 버린다", () => {
    let p = emptyProgress();
    for (let i = 0; i < 405; i += 1) p = markRead(p, `doc:${i}`, i);
    expect(countRead(p)).toBe(400);
    expect(isRead(p, "doc:0")).toBe(false);
    expect(isRead(p, "doc:404")).toBe(true);
  });

  it("저장소가 없어도(서버 렌더) 빈 기록으로 조용히 넘어간다", () => {
    expect(loadProgress(fakeStorage())).toEqual({ read: {} });
    expect(() => saveProgress(emptyProgress(), fakeStorage())).not.toThrow();
  });

  it("저장·불러오기는 같은 열쇠를 쓴다", () => {
    const storage = fakeStorage();
    saveProgress(markRead(emptyProgress(), "doc:a", 5), storage);
    expect(storage.getItem(DEEP_REPORT_READ_STORAGE_KEY)).toContain("doc:a");
    expect(loadProgress(storage)).toEqual({ read: { "doc:a": 5 } });
  });

  it("저장소가 던져도 읽기를 막지 않는다", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    } as unknown as Storage;
    expect(loadProgress(broken)).toEqual({ read: {} });
    expect(() => saveProgress(emptyProgress(), broken)).not.toThrow();
  });
});
