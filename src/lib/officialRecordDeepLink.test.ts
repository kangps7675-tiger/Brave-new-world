import { describe, expect, it } from "vitest";
import { a4DeepLink, recordIdFromSearch } from "./officialRecordDeepLink";

describe("1차 공식 원문 A4 깊은 링크", () => {
  it("메일 링크는 /?enter=1&record=<id> — id는 주소에 맞게 인코딩한다", () => {
    expect(a4DeepLink("https://site.test", "unsc:SC16550")).toBe("https://site.test/?enter=1&record=unsc%3ASC16550");
    // 끝 슬래시가 붙어도 한 번만 붙는다
    expect(a4DeepLink("https://site.test/", "iaea:380")).toBe("https://site.test/?enter=1&record=iaea%3A380");
  });

  it("화면은 주소에서 record id를 읽는다 — 없거나 이상하면 null", () => {
    expect(recordIdFromSearch("?enter=1&record=unsc%3ASC16550")).toBe("unsc:SC16550");
    expect(recordIdFromSearch("?record=dod-contracts%3AA1%3A01")).toBe("dod-contracts:A1:01");
    expect(recordIdFromSearch("?enter=1")).toBeNull();
    expect(recordIdFromSearch("?record=%20%20")).toBeNull();
    // 너무 긴 값은 잘라 낸다
    expect(recordIdFromSearch(`?record=${"x".repeat(300)}`)!.length).toBe(200);
  });

  it("메일 링크를 화면이 그대로 다시 읽는다 — 왕복이 같은 id로 돌아온다", () => {
    const link = a4DeepLink("https://site.test", "federal-register:2026-29500");
    const search = link.slice(link.indexOf("?"));
    expect(recordIdFromSearch(search)).toBe("federal-register:2026-29500");
  });
});
