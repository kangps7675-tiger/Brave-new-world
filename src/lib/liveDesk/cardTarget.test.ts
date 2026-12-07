import { describe, expect, it } from "vitest";
import { deskCardOriginalUrl } from "@/lib/liveDesk/cardTarget";

describe("deskCardOriginalUrl", () => {
  it("라이브유에이맵 원 게시물 주소를 먼저 쓴다", () => {
    expect(
      deskCardOriginalUrl({
        url: "https://example.com/aggregate",
        liveua: { sourceUrl: "https://t.me/source/1" },
      }),
    ).toBe("https://t.me/source/1");
  });

  it("원 게시물 주소가 없으면 카드의 url로 간다", () => {
    expect(deskCardOriginalUrl({ url: "https://press.example/a", liveua: null })).toBe(
      "https://press.example/a",
    );
  });

  it("http(s)가 아닌 주소는 열지 않는다 — 사건 파일은 앱 안에 그대로 남는다", () => {
    expect(deskCardOriginalUrl({ url: "javascript:alert(1)", liveua: null })).toBeNull();
    expect(deskCardOriginalUrl({ url: "/relative/path", liveua: { sourceUrl: "mailto:a@b.c" } })).toBeNull();
  });

  it("주소가 아예 없으면 아이콘을 달지 않는다", () => {
    expect(deskCardOriginalUrl({ url: null, liveua: null })).toBeNull();
    expect(deskCardOriginalUrl({ url: "   ", liveua: { sourceUrl: "" } })).toBeNull();
  });
});
