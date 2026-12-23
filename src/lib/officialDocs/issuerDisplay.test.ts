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

  it("의회·조사기관·국제기구 주소는 기관 이름으로 부른다", () => {
    expect(docIssuerName({ issuerId: "gb", agency: "", url: "https://bills.parliament.uk/bills/1" }, "ko")).toBe("영국 의회 법안");
    expect(docIssuerName({ issuerId: "de", agency: "", url: "https://www.bundestag.de/presse/x" }, "ko")).toBe("독일 연방의회");
    expect(docIssuerName({ issuerId: "kr", agency: "", url: "https://www.assembly.go.kr/portal/bbs/x" }, "ko")).toBe("대한민국 국회");
    expect(docIssuerName({ issuerId: "jp", agency: "", url: "https://www.ndl.go.jp/jp/diet/x" }, "en")).toBe("National Diet Library of Japan");
    expect(docIssuerName({ issuerId: "us", agency: "", url: "https://www.gao.gov/products/gao-27-1" }, "ko")).toBe("미 회계감사원(GAO)");
    expect(docIssuerName({ issuerId: "eu", agency: "", url: "https://www.consilium.europa.eu/en/press/x" }, "ko")).toBe("유럽연합 이사회");
    expect(docIssuerName({ issuerId: "eu", agency: "", url: "https://eur-lex.europa.eu/legal-content/x" }, "en")).toBe("EUR-Lex (European Union law)");
    expect(docIssuerName({ issuerId: "wto", agency: "", url: "https://www.wto.org/english/news_e/x.htm" }, "ko")).toBe("세계무역기구(WTO)");
    expect(docIssuerName({ issuerId: "oecd", agency: "", url: "https://www.oecd.org/en/publications/x.html" }, "en")).toBe("OECD");
    expect(docIssuerName({ issuerId: "bis", agency: "", url: "https://www.bis.org/publ/x.htm" }, "ko")).toBe("국제결제은행(BIS)");
    expect(docIssuerName({ issuerId: "opcw", agency: "", url: "https://www.opcw.org/news/x" }, "en")).toBe("Organisation for the Prohibition of Chemical Weapons");
    expect(docIssuerName({ issuerId: "es", agency: "", url: "https://www.exteriores.gob.es/en/x" }, "ko")).toBe("스페인 외교부");
    expect(docIssuerName({ issuerId: "fr", agency: "", url: "https://www2.assemblee-nationale.fr/17/cr-cdef/x.asp" }, "ko")).toBe("프랑스 국민의회");
  });

  it("모르는 주소는 나라 이름에 정부를 붙이고, 국제기구는 기구 이름만 쓴다", () => {
    expect(docIssuerName({ issuerId: "jp", agency: "", url: "https://example.jp/a" }, "ko")).toBe("일본 정부");
    expect(docIssuerName({ issuerId: "jp", agency: "", url: "https://example.jp/a" }, "en")).toBe("Government of Japan");
    expect(docIssuerName({ issuerId: "nato", agency: "", url: "https://example.org/a" }, "ko")).toBe("나토");
    expect(docIssuerName({ issuerId: "", agency: "", url: "" }, "ko")).toBe("");
  });
});
