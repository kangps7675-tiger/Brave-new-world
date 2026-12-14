import { describe, expect, it } from "vitest";
import { applyCall, callForDoc, MY_CALL_NOTE_MAX, normalizeCall, parseCalls, summarizeCalls, type NewCall } from "@/lib/myCalls";

const base: NewCall = { docId: "d1", docTitle: "t", sourceLabel: "Reuters", sourceUrl: null, call: "real" };
const T1 = new Date("2026-12-15T00:00:00Z");
const T2 = new Date("2026-12-16T00:00:00Z");

describe("내 판단", () => {
  it("판단을 넣으면 소식당 하나만 남는다", () => {
    const a = applyCall([], base, T1);
    const b = applyCall(a, { ...base, call: "doubt" }, T2);
    expect(b).toHaveLength(1);
    expect(b[0]!.call).toBe("doubt");
    expect(b[0]!.id).toBe(a[0]!.id);
    expect(b[0]!.at).toBe(T2.toISOString());
  });

  it("같은 판단을 다시 누르면 지운다", () => {
    const a = applyCall([], base, T1);
    expect(applyCall(a, base, T2)).toEqual([]);
  });

  it("메모는 140자까지만 남고, 판단을 바꿔도 메모는 유지된다", () => {
    const a = applyCall([], { ...base, note: "x".repeat(300) }, T1);
    expect(a[0]!.note).toHaveLength(MY_CALL_NOTE_MAX);
    const b = applyCall(a, { ...base, call: "unsure" }, T2);
    expect(b[0]!.note).toHaveLength(MY_CALL_NOTE_MAX);
  });

  it("깨진 저장값은 빈 목록, 허용 밖 판단은 버린다", () => {
    expect(parseCalls("{x")).toEqual([]);
    expect(normalizeCall({ id: "1", docId: "d", call: "yes", at: T1.toISOString() })).toBeNull();
    expect(normalizeCall({ id: "1", docId: "d", call: "real", at: "??" })).toBeNull();
  });

  it("요약과 조회", () => {
    const list = applyCall(applyCall([], base, T1), { ...base, docId: "d2", call: "doubt" }, T2);
    expect(summarizeCalls(list)).toEqual({ real: 1, doubt: 1, unsure: 0, total: 2 });
    expect(callForDoc(list, "d2")?.call).toBe("doubt");
    expect(callForDoc(list, "zz")).toBeNull();
  });
});
