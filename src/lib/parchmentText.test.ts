import { describe, expect, it } from "vitest";
import { stripRawUrls } from "@/lib/parchmentText";

describe("stripRawUrls — 양피지 본문의 생 URL 제거", () => {
  it("문장 안의 http(s) 주소만 걷어 내고 글자는 남긴다", () => {
    expect(stripRawUrls("General Staff reports clashes https://example.com/b")).toBe(
      "General Staff reports clashes",
    );
    expect(stripRawUrls("Strike near depot\nhttps://example.com/a")).toBe("Strike near depot");
    expect(stripRawUrls("Body text https://example.com/c, then more")).toBe("Body text, then more");
  });

  it("www 주소와 주소 때문에 생긴 빈 괄호도 남기지 않는다", () => {
    expect(stripRawUrls("report (www.example.org/x) said")).toBe("report said");
    expect(stripRawUrls("see (https://example.com/x) now")).toBe("see now");
  });

  it("주소가 없으면 그대로 두고, 주소뿐이면 빈 문자열을 돌려준다", () => {
    expect(stripRawUrls("일반 문장입니다.")).toBe("일반 문장입니다.");
    expect(stripRawUrls("https://example.com/only")).toBe("");
    expect(stripRawUrls(null)).toBe("");
  });
});
