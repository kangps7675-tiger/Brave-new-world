import { describe, expect, it } from "vitest";
import { findQuote, locateQuote, normalizeSpace, occurrenceAt, shortQuote } from "@/lib/userIndexAnchor";

describe("형광펜 자리 찾기", () => {
  it("같은 문장을 글자 그대로 찾는다", () => {
    const text = "이란 혁명수비대가 유조선을 나포했다. 선원 25명이 타고 있었다.";
    const hit = findQuote(text, "유조선을 나포했다");
    expect(hit).toEqual({ start: text.indexOf("유조선을 나포했다"), end: text.indexOf("유조선을 나포했다") + "유조선을 나포했다".length });
  });

  it("줄바꿈·여러 칸 공백이 달라져도 같은 문장으로 본다", () => {
    const text = "이란 혁명수비대가\n   유조선을   나포했다.";
    const hit = findQuote(text, "혁명수비대가 유조선을 나포했다");
    expect(hit).not.toBeNull();
    expect(text.slice(hit!.start, hit!.end).replace(/\s+/g, " ")).toBe("혁명수비대가 유조선을 나포했다");
  });

  it("같은 문장이 여러 번이면 occurrence로 고른다", () => {
    const text = "경보가 울렸다. 잠시 뒤 경보가 울렸다.";
    const first = findQuote(text, "경보가 울렸다", 0);
    const second = findQuote(text, "경보가 울렸다", 1);
    expect(first!.start).toBe(0);
    expect(second!.start).toBeGreaterThan(first!.end);
  });

  it("occurrence가 범위를 넘으면 마지막 것을 쓴다 — 사라지느니 붙는다", () => {
    const text = "경보가 울렸다. 잠시 뒤 경보가 울렸다.";
    expect(findQuote(text, "경보가 울렸다", 9)).toEqual(findQuote(text, "경보가 울렸다", 1));
  });

  it("없는 문장은 null", () => {
    expect(findQuote("짧은 글", "전혀 없는 문장")).toBeNull();
    expect(findQuote("짧은 글", "   ")).toBeNull();
  });

  it("저장한 문단이 밀리면 가장 가까운 문단에서 찾는다", () => {
    const blocks = ["첫 문단이다.", "둘째 문단에 유조선 이야기가 있다.", "셋째 문단이다."];
    const exact = locateQuote(blocks, "유조선 이야기", { block: 1, occurrence: 0 });
    expect(exact).toEqual({ block: 1, ...findQuote(blocks[1], "유조선 이야기")! });
    // 문단 번호가 낡아 1 → 0을 가리켜도, 전체에서 찾아 1번 문단에 붙는다
    const drifted = locateQuote(blocks, "유조선 이야기", { block: 0, occurrence: 0 });
    expect(drifted?.block).toBe(1);
  });

  it("문서에 그 문장이 아예 없으면 null — 엉뚱한 곳에 칠하지 않는다", () => {
    expect(locateQuote(["가", "나"], "다라마", { block: 0, occurrence: 0 })).toBeNull();
  });

  it("occurrenceAt은 선택 지점 앞에 같은 문장이 몇 번 나왔는지 센다", () => {
    const text = "경보가 울렸다. 잠시 뒤 경보가 울렸다.";
    const second = text.indexOf("경보가 울렸다", 5);
    expect(occurrenceAt(text, "경보가 울렸다", 0)).toBe(0);
    expect(occurrenceAt(text, "경보가 울렸다", second)).toBe(1);
  });

  it("normalizeSpace·shortQuote는 화면 미리보기용으로 접는다", () => {
    expect(normalizeSpace("  가   나  ")).toBe("가 나");
    expect(shortQuote("가".repeat(120), 10)).toHaveLength(10);
    expect(shortQuote("가".repeat(120), 10).endsWith("…")).toBe(true);
  });
});
