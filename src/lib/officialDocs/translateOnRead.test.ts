import { describe, expect, it, vi } from "vitest";
import {
  READ_TRANSLATE_MAX,
  needsTitleTranslation,
  rowsNeedingTitle,
  serverDocTranslator,
  translateTitlesOnRead,
} from "./translateOnRead";
import type { Translator } from "./translate";

/**
 * 목록 조회 자리에서 제목 번역을 채우는 보조 경로.
 * 워커가 손대기 전 새 문서와, gtx가 막혀 제목이 빈 채로 남은 문서가 영어 제목으로 보이지 않게 한다.
 */

const doc = (over: Partial<{ id: string; title: string; titleKo: string; titleEn: string }> = {}) => ({
  id: "d1",
  title: "Joint Statement on the Strait of Hormuz",
  titleKo: "",
  titleEn: "",
  ...over,
});

const fake: Translator = async (text, target) => (target === "ko" ? `[ko] ${text}` : `[en] ${text}`);
const korean = (text: string): Translator => async () => `번역: ${text}`;

describe("needsTitleTranslation", () => {
  it("제목 번역이 비어 있으면 대상이다", () => {
    expect(needsTitleTranslation(doc())).toBe(true);
    expect(needsTitleTranslation(doc({ titleKo: "호르무즈 해협 공동성명" }))).toBe(true);
  });

  it("두 칸이 다 차 있으면 건드리지 않는다", () => {
    expect(needsTitleTranslation(doc({ titleKo: "호르무즈 해협 공동성명", titleEn: "Joint Statement" }))).toBe(false);
  });

  it("제목 자체가 비어 있으면 번역할 것이 없다", () => {
    expect(needsTitleTranslation(doc({ title: "   " }))).toBe(false);
  });
});

describe("rowsNeedingTitle", () => {
  it("목록 순서대로 상한까지만 고른다", () => {
    const rows = [doc({ id: "a" }), doc({ id: "b", titleKo: "가", titleEn: "ga" }), doc({ id: "c" }), doc({ id: "d" })];
    expect(rowsNeedingTitle(rows, 2).map((r) => r.id)).toEqual(["a", "c"]);
    expect(rowsNeedingTitle(rows).length).toBe(3);
    expect(READ_TRANSLATE_MAX).toBeLessThanOrEqual(4);
  });
});

describe("translateTitlesOnRead", () => {
  it("영어 문서는 한국어 제목만 부르고, 저장하고, 응답 행에도 바로 반영한다", async () => {
    const save = vi.fn();
    const tr = vi.fn(async () => "호르무즈 해협 공동성명");
    const rows = [doc()];
    const out = await translateTitlesOnRead(rows, { translator: tr as unknown as Translator, save });
    expect(tr.mock.calls.length).toBe(1);
    expect((tr.mock.calls[0] as unknown[])[1]).toBe("ko");
    expect(save.mock.calls[0]).toEqual([
      "d1",
      { titleKo: "호르무즈 해협 공동성명", titleEn: "Joint Statement on the Strait of Hormuz" },
    ]);
    expect(out[0]).toMatchObject({
      titleKo: "호르무즈 해협 공동성명",
      titleEn: "Joint Statement on the Strait of Hormuz",
    });
    // 원본 배열은 건드리지 않는다
    expect(rows[0].titleKo).toBe("");
  });

  it("한국어 문서는 영어 제목만 부르고, 원문 한국어 제목은 그대로 둔다", async () => {
    const tr = vi.fn(async () => "Joint Statement on the Strait of Hormuz");
    const rows = [{ id: "k1", title: "한미 외교장관 공동성명", titleKo: "", titleEn: "" }];
    const out = await translateTitlesOnRead(rows, { translator: tr as unknown as Translator });
    expect(tr.mock.calls.length).toBe(1);
    expect((tr.mock.calls[0] as unknown[])[1]).toBe("en");
    expect(out[0]).toMatchObject({ titleKo: "한미 외교장관 공동성명", titleEn: "Joint Statement on the Strait of Hormuz" });
  });

  it("번역기가 없으면 아무것도 하지 않고 원문 제목을 그대로 둔다", async () => {
    const save = vi.fn();
    const rows = [doc()];
    const out = await translateTitlesOnRead(rows, { translator: null, save });
    expect(save.mock.calls.length).toBe(0);
    expect(out[0].titleKo).toBe("");
  });

  it("번역이 실패하면 빈 칸을 덮어쓰지 않고 저장도 하지 않는다", async () => {
    const save = vi.fn();
    const fail: Translator = async () => null;
    const rows = [doc({ titleKo: "", titleEn: "already" })];
    const out = await translateTitlesOnRead(rows, { translator: fail, save });
    expect(save.mock.calls.length).toBe(0);
    expect(out[0].titleKo).toBe("");
  });

  it("이미 번역이 있는 문서는 부르지 않는다", async () => {
    const tr = vi.fn(fake);
    const rows = [doc({ titleKo: "호르무즈 해협 공동성명", titleEn: "Joint Statement" })];
    const out = await translateTitlesOnRead(rows, { translator: tr as unknown as Translator });
    expect(tr.mock.calls.length).toBe(0);
    expect(out[0].titleKo).toBe("호르무즈 해협 공동성명");
  });

  it("한국어 목표 번역이 한글이 아니면(모델이 원문을 돌려준 경우) 그 칸을 비워 둔다", async () => {
    const save = vi.fn();
    const rows = [doc({ titleKo: "", titleEn: "already" })];
    const out = await translateTitlesOnRead(rows, { translator: async () => "Joint Statement", save });
    expect(save.mock.calls.length).toBe(0);
    expect(out[0].titleKo).toBe("");
  });

  it("저장이 실패해도 응답 행에는 번역이 실린다", async () => {
    const save = vi.fn(async () => {
      throw new Error("D1 down");
    });
    const logs: string[] = [];
    const out = await translateTitlesOnRead([doc()], {
      translator: korean("호르무즈 해협 공동성명"),
      save,
      log: (m) => logs.push(m),
    });
    expect(logs.length).toBe(1);
    expect(out[0]).toMatchObject({ titleEn: "Joint Statement on the Strait of Hormuz" });
  });

  it("한 요청에서 상한까지만 부른다", async () => {
    const tr = vi.fn(fake);
    const rows = Array.from({ length: 9 }, (_, i) => doc({ id: `d${i}`, titleKo: "", titleEn: "" }));
    await translateTitlesOnRead(rows, { translator: tr as unknown as Translator, limit: 3 });
    expect(tr.mock.calls.length).toBe(3);
  });
});

describe("serverDocTranslator", () => {
  const json = (body: unknown, ok = true) => ({ ok, json: async () => body }) as unknown as Response;

  it("키가 없으면 null — 화면은 원문 제목을 그대로 쓴다", () => {
    expect(serverDocTranslator({})).toBeNull();
  });

  it("OFFICIAL_DOCS_READ_TRANSLATE=false 면 키가 있어도 부르지 않는다", () => {
    expect(serverDocTranslator({ ANTHROPIC_API_KEY: "k", OFFICIAL_DOCS_READ_TRANSLATE: "false" })).toBeNull();
  });

  it("Anthropic 키만 있어도 Anthropic 으로 제목을 사 오지 않는다 — gtx 가 막히면 원문 유지", async () => {
    const f = vi.fn(async () => json({}, false));
    const tr = serverDocTranslator({ ANTHROPIC_API_KEY: "sk-ant-test" }, f as unknown as typeof fetch);
    expect(tr).not.toBeNull();
    expect(await tr!("Joint Statement on the Strait of Hormuz", "ko")).toBeNull();
    expect(
      f.mock.calls.every((call) => !String((call as unknown as string[])[0]).includes("api.anthropic.com")),
    ).toBe(true);
  });

  it("gtx 가 살아 있으면 제목을 채운다(값이 들지 않는 경로)", async () => {
    const f = vi.fn(async () => json([[ ["호르무즈 해협 공동성명"] ]]));
    const tr = serverDocTranslator({ ANTHROPIC_API_KEY: "sk-ant-test" }, f as unknown as typeof fetch);
    expect(await tr!("Joint Statement on the Strait of Hormuz", "ko")).toBe("호르무즈 해협 공동성명");
  });

  it("DeepL 키만 있어도 그 공급자로 번역한다", async () => {
    const f = vi.fn(async () => json({ translations: [{ text: "안녕하세요" }] }));
    const tr = serverDocTranslator({ DEEPL_API_KEY: "abc:fx" }, f as unknown as typeof fetch);
    expect(await tr!("hello", "ko")).toBe("안녕하세요");
  });
});
