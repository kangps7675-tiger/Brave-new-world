import { describe, expect, it } from "vitest";
import { hasVerifiedExcerpt, isHttpUrl, isSubstantiveExcerpt, repeatsTitle } from "./evidenceGrounding";

describe("검증된 본문·인용문 판별", () => {
  it("http(s) 주소만 원문 주소로 본다", () => {
    expect(isHttpUrl("https://example.org/a")).toBe(true);
    expect(isHttpUrl("http://example.org/a")).toBe(true);
    expect(isHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpUrl("example.org/a")).toBe(false);
    expect(isHttpUrl("https://")).toBe(false);
    expect(isHttpUrl(null)).toBe(false);
  });

  it("제목을 되풀이하거나 제목 낱말만 모은 발췌는 거른다", () => {
    expect(repeatsTitle("Statement on Orikhiv", "Statement on Orikhiv")).toBe(true);
    expect(repeatsTitle("Statement on Orikhiv.", "Statement on orikhiv")).toBe(true);
    expect(repeatsTitle("Orikhiv captured", "Gerasimov claims Orikhiv captured")).toBe(true);
    expect(repeatsTitle("Russian forces captured Orikhiv, officials said.", "Gerasimov claims Orikhiv captured")).toBe(false);
  });

  it("실질 내용이 있는 발췌인가", () => {
    expect(isSubstantiveExcerpt("Too short.", "Any title")).toBe(false);
    expect(isSubstantiveExcerpt("", "Any title")).toBe(false);
    expect(isSubstantiveExcerpt("1234567890 1234567890 12", "Any title")).toBe(false);
    expect(isSubstantiveExcerpt("Neither Russian nor Ukrainian sources reported ground activity.", "Assessment")).toBe(true);
    expect(isSubstantiveExcerpt("호르무즈 해협 통항이 줄었다고 이란 당국이 밝혔다.", "통항")).toBe(true);
    expect(isSubstantiveExcerpt("통항 위험 상승", "통항 위험 상승")).toBe(false);
  });

  it("원문 주소와 실질 발췌를 함께 갖춰야 검증된 자료다", () => {
    expect(
      hasVerifiedExcerpt({
        title: "Hormuz and the Gulf",
        url: "https://example.org/hormuz",
        quote: "Transit risk has risen since the strikes.",
      }),
    ).toBe(true);
    expect(
      hasVerifiedExcerpt({
        title: "Hormuz and the Gulf",
        url: "https://example.org/hormuz",
        quote: "",
        summary: "Transit risk has risen since the strikes.",
      }),
    ).toBe(true);
    expect(
      hasVerifiedExcerpt({
        title: "Hormuz and the Gulf",
        url: null,
        quote: "Transit risk has risen since the strikes.",
      }),
    ).toBe(false);
    expect(
      hasVerifiedExcerpt({
        title: "Hormuz and the Gulf",
        url: "javascript:alert(1)",
        quote: "Transit risk has risen since the strikes.",
      }),
    ).toBe(false);
    expect(
      hasVerifiedExcerpt({
        title: "Hormuz and the Gulf",
        url: "https://example.org/hormuz",
        quote: null,
        summary: null,
      }),
    ).toBe(false);
  });
});
