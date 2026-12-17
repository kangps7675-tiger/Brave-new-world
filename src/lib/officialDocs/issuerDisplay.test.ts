import { describe, expect, it } from "vitest";
import { docIssuerName } from "./issuerDisplay";

describe("공식 문서 발행처 이름", () => {
  it("국가 코드 대신 원문 주소의 기관 이름을 쓴다(2026-12-17 심층 보고서의 ir·gb·un)", () => {
    expect(docIssuerName({ issuerId: "ir", agency: "", url: "https://en.irna.ir/news/86351533/Tanker" }, "ko")).toBe(
      "이란 국영 IRNA 통신",
    );
    expect(docIssuerName({ issuerId: "gb", agency: "", url: "https://www.gov.uk/government/speeches/x" }, "ko")).toBe("영국 정부");
    expect(docIssuerName({ issuerId: "un", agency: "", url: "https://press.un.org/en/2026/sc16543.doc.htm" }, "ko")).toBe("유엔");
    expect(docIssuerName({ issuerId: "ir", agency: "", url: "https://en.irna.ir/news/1" }, "en")).toBe(
      "IRNA (Iranian state news agency)",
    );
    expect(docIssuerName({ issuerId: "ir", agency: "", url: "https://president.ir/en/1" }, "ko")).toBe("이란 대통령실");
  });

  it("기관 이름(agency)이 있으면 그것을 먼저 쓰고, 정해진 한국어 표기가 있으면 바꾼다", () => {
    expect(docIssuerName({ issuerId: "us", agency: "Treasury Department", url: "https://www.federalregister.gov/d/1" }, "ko")).toBe(
      "Treasury Department",
    );
    expect(docIssuerName({ issuerId: "us", agency: "Federal Reserve", url: "https://www.federalreserve.gov/x" }, "ko")).toBe(
      "미국 연방준비제도",
    );
  });

  it("모르는 주소는 나라 이름에 정부를 붙이고, 국제기구는 기구 이름만 쓴다", () => {
    expect(docIssuerName({ issuerId: "jp", agency: "", url: "https://example.jp/a" }, "ko")).toBe("일본 정부");
    expect(docIssuerName({ issuerId: "jp", agency: "", url: "https://example.jp/a" }, "en")).toBe("Government of Japan");
    expect(docIssuerName({ issuerId: "nato", agency: "", url: "https://example.org/a" }, "ko")).toBe("나토");
    expect(docIssuerName({ issuerId: "", agency: "", url: "" }, "ko")).toBe("");
  });
});
