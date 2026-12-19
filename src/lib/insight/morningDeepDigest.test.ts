import { describe, expect, it } from "vitest";
import { d1DeepDigestStore, digestToMailRef, memoryDeepDigestStore } from "./morningDeepDigest";

const DIGEST = {
  dateKey: "2026-12-21",
  category: "diplomacy" as const,
  lang: "ko" as const,
  title: "외교·동맹",
  summary: "미·중 외교 채널이 다시 열리고 동맹국 방위비 협상이 같은 주에 겹쳤다.",
  sections: 6,
  source: "ai" as const,
};

describe("아침 한 통이 싣는 심층 보고서 다이제스트", () => {
  it("같은 키에 한 번만 남고, 같은 날·분야·언어면 다시 읽힌다", async () => {
    const store = memoryDeepDigestStore();
    await store.put(DIGEST);
    await store.put({ ...DIGEST, summary: "덮어쓰지 않는다" });
    const hit = await store.get("2026-12-21", "diplomacy", "ko");
    expect(hit).toEqual(DIGEST);
    expect(await store.get("2026-12-21", "diplomacy", "en")).toBeNull();
    expect(store.keys()).toEqual(["2026-12-21|diplomacy|ko"]);
  });

  it("메일 절 항목으로 바꾸면 전문·PDF 딥링크가 붙는다", () => {
    const ref = digestToMailRef(DIGEST, "https://site.test/");
    expect(ref).toMatchObject({ id: "2026-12-21:diplomacy", label: "외교·동맹", date: "2026-12-21" });
    expect(ref.url).toBe("https://site.test/?enter=1&deep=1");
    expect(ref.pdfUrl).toBe("https://site.test/?enter=1&deep=1&print=1");
    expect(ref.summary).toContain("미·중 외교 채널");
  });

  it("아주 긴 요약은 520자 안쪽으로 자른다", () => {
    const ref = digestToMailRef({ ...DIGEST, summary: "가".repeat(900) }, "https://site.test");
    expect(ref.summary.length).toBeLessThanOrEqual(520);
    expect(ref.summary.endsWith("…")).toBe(true);
  });

  it("표가 없는 DB라도 읽기는 null, 쓰기는 예외 없이 넘어간다", async () => {
    const throwingDb = {
      prepare() {
        return {
          bind() {
            return this;
          },
          async first() {
            throw new Error("no such table: trader_mail_deep_digests");
          },
          async run() {
            throw new Error("no such table: trader_mail_deep_digests");
          },
          async all() {
            return { results: [] };
          },
        };
      },
    };
    const store = d1DeepDigestStore(throwingDb as never);
    expect(await store.get("2026-12-21", "diplomacy", "ko")).toBeNull();
    await expect(store.put(DIGEST)).resolves.toBeUndefined();
  });
});
