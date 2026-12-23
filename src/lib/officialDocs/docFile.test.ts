import { describe, expect, it } from "vitest";
import { docFileHeaders, docFileLinks } from "./docFile";

describe("docFileLinks", () => {
  it("띄워도 되는 문서는 우리 보관본 주소를 준다", () => {
    const links = docFileLinks({
      id: "abc123",
      url: "https://www.state.gov/x",
      fileAvailable: true,
      fileRendered: true,
    });
    expect(links.savedFile).toBe("/api/official-docs/file/abc123");
    expect(links.publisherPage).toBe("https://www.state.gov/x");
    expect(links.rendered).toBe(true);
  });

  it("이용 조건 확인 전 나라는 보관본 주소를 만들지 않지만 발행처·아카이브 링크는 남긴다", () => {
    const links = docFileLinks({
      id: "def456",
      url: "https://www.mofa.go.jp/a",
      archiveUrl: "https://web.archive.org/web/20261201000000/https://www.mofa.go.jp/a",
      fileAvailable: false,
    });
    expect(links.savedFile).toBe("");
    expect(links.publisherPage).toBe("https://www.mofa.go.jp/a");
    expect(links.archive).toContain("web.archive.org");
  });

  it("발행처 PDF가 페이지와 같은 주소면 따로 내놓지 않는다", () => {
    expect(docFileLinks({ id: "x", url: "https://a.gov/x.pdf", pdfUrl: "https://a.gov/x.pdf" }).publisherPdf).toBe("");
    expect(docFileLinks({ id: "x", url: "https://a.gov/x", pdfUrl: "https://a.gov/x.pdf" }).publisherPdf).toBe(
      "https://a.gov/x.pdf",
    );
  });

  it("주소가 비어 있으면 빈 문자열(화면이 링크를 만들지 않게)", () => {
    const links = docFileLinks({ id: "x" });
    expect(links).toMatchObject({ savedFile: "", publisherPage: "", publisherPdf: "", archive: "", rendered: false });
  });
});

describe("docFileHeaders", () => {
  const headers = docFileHeaders({ id: "abc123", url: "https://www.state.gov/x", sha256: "f".repeat(64) });

  it("같은 사이트의 iframe에서 열리도록 SAMEORIGIN / frame-ancestors 'self'", () => {
    expect(headers["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(headers["Content-Security-Policy"]).toBe("frame-ancestors 'self'");
  });

  it("받은 그대로의 PDF로 내려준다는 표시를 달고 둔다", () => {
    expect(headers["Content-Type"]).toBe("application/pdf");
    expect(headers["Content-Disposition"]).toBe('inline; filename="abc123.pdf"');
    expect(headers["X-Original-Url"]).toBe(encodeURI("https://www.state.gov/x"));
    expect(headers.ETag).toBe(`"${"f".repeat(64)}"`);
    expect(headers["Cache-Control"]).toContain("immutable");
    expect(headers["Accept-Ranges"]).toBe("bytes");
  });
});
