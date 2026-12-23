import { describe, expect, it } from "vitest";
import {
  TRANSLATION_BATCH_MAX_CHARS,
  TRANSLATION_BATCH_MAX_ITEMS,
  groupTranslationBatches,
  splitTranslationChunks,
} from "./translationChunks";

describe("긴 A4 원문 전문 번역 덩어리 나누기", () => {
  it("24,000자 전문을 1,100자 안의 문장 덩어리로 나누고 합치면 원문과 같다", () => {
    const sentence = "The Department of State announced a sanctions package on 12 entities and $250 million in assets. ";
    const text = Array.from({ length: 260 }, () => sentence.trim()).join(" ");
    expect(text.length).toBeGreaterThan(24_000);
    const chunks = splitTranslationChunks(text);
    expect(chunks.length).toBeGreaterThan(20);
    expect(chunks.every((c) => c.length <= 1100)).toBe(true);
    expect(chunks.join(" ")).toBe(text);
  });

  it("요청 한 벌은 항목 수와 글자 수 상한을 모두 넘지 않는다", () => {
    const sentence = "This sentence describes an official action in detail and keeps the translation chunk under the limit. ";
    const text = Array.from({ length: 300 }, () => sentence.trim()).join(" ");
    const chunks = splitTranslationChunks(text);
    expect(chunks.length).toBeGreaterThan(TRANSLATION_BATCH_MAX_ITEMS);
    const items = chunks.map((chunk, i) => ({ key: `full:${i}`, text: chunk }));
    const batches = groupTranslationBatches(items);
    expect(batches.length).toBeGreaterThan(1);
    for (const batch of batches) {
      expect(batch.length).toBeLessThanOrEqual(TRANSLATION_BATCH_MAX_ITEMS);
      const chars = batch.reduce((n, item) => n + item.text.trim().length, 0);
      expect(chars).toBeLessThanOrEqual(TRANSLATION_BATCH_MAX_CHARS);
    }
    expect(batches.flat().map((item) => item.key)).toEqual(items.map((item) => item.key));
    expect(batches.flat().every((item) => item.text.length <= 1100)).toBe(true);
  });

  it("상한보다 긴 항목 하나도 버리지 않고 단독 한 벌로 보낸다", () => {
    const batches = groupTranslationBatches([
      { key: "a", text: "x".repeat(5000) },
      { key: "b", text: "short" },
    ]);
    expect(batches).toHaveLength(2);
    expect(batches[0]).toEqual([{ key: "a", text: "x".repeat(5000) }]);
    expect(batches[1]).toEqual([{ key: "b", text: "short" }]);
  });

  it("빈 목록은 빈 배열을 돌려준다", () => {
    expect(groupTranslationBatches([])).toEqual([]);
  });
});
