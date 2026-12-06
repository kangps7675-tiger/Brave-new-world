import { describe, expect, it } from "vitest";
import {
  frDateFromUrl,
  frDocNoFromUrl,
  gazetteLinkLabel,
  gazetteLinkNote,
  normalizeGazetteUrl,
} from "./gazetteUrl";

const WEB = "https://www.federalregister.gov/d/2025-16735";
const PDF = "https://www.govinfo.gov/content/pkg/FR-2025-08-15/pdf/2025-16735.pdf";

describe("frDocNoFromUrl", () => {
  it("reads the modern Doc No from a govinfo file name", () => {
    expect(frDocNoFromUrl("https://www.govinfo.gov/content/pkg/FR-2025-08-15/txt/2025-16735.txt")).toBe("2025-16735");
  });

  it("reads legacy and correction Doc Nos", () => {
    expect(frDocNoFromUrl("https://www.gpo.gov/fdsys/pkg/FR-2009-03-02/html/E9-4621.htm")).toBe("E9-4621");
    expect(frDocNoFromUrl("https://www.govinfo.gov/content/pkg/FR-2010-01-05/pdf/2010-1.pdf")).toBe("2010-1");
    expect(frDocNoFromUrl("https://www.govinfo.gov/content/pkg/FR-2025-08-15/pdf/C1-2025-16735.pdf")).toBe("C1-2025-16735");
  });

  it("does not read a publication date as a Doc No", () => {
    expect(frDocNoFromUrl("https://www.govinfo.gov/content/pkg/FR-2025-08-15/txt/FR-2025-08-15.txt")).toBeNull();
  });

  it("returns null for a non-URL or a plain path", () => {
    expect(frDocNoFromUrl("not-a-url")).toBeNull();
    expect(frDocNoFromUrl(null)).toBeNull();
  });
});

describe("frDateFromUrl", () => {
  it("reads the date from an FR package name", () => {
    expect(frDateFromUrl("https://www.govinfo.gov/content/pkg/FR-2025-08-15/pdf/2025-16735.pdf")).toBe("2025-08-15");
  });

  it("reads the date from a federalregister.gov documents path", () => {
    expect(frDateFromUrl("https://www.federalregister.gov/documents/2025/08/15/2025-16735/a-rule")).toBe("2025-08-15");
  });
});

describe("normalizeGazetteUrl — govinfo / GPO raw files", () => {
  it("upgrades a .txt Federal Register file to the clean document view and the 3-column PDF", () => {
    const target = normalizeGazetteUrl("https://www.govinfo.gov/content/pkg/FR-2025-08-15/txt/2025-16735.txt");
    expect(target).not.toBeNull();
    expect(target).toMatchObject({
      docNo: "2025-16735",
      date: "2025-08-15",
      format: "text",
      webUrl: WEB,
      pdfUrl: PDF,
      href: WEB,
      textArchive: false,
      official: true,
      upgraded: true,
    });
  });

  it("upgrades a .htm file the same way", () => {
    const target = normalizeGazetteUrl("https://www.govinfo.gov/content/pkg/FR-2025-08-15/html/2025-16735.htm");
    expect(target).toMatchObject({ webUrl: WEB, pdfUrl: PDF, href: WEB, textArchive: false, upgraded: true });
  });

  it("keeps a legacy GPO fdsys file and still offers web + PDF", () => {
    const target = normalizeGazetteUrl("https://www.gpo.gov/fdsys/pkg/FR-2010-01-05/text/2010-1.txt");
    expect(target).toMatchObject({
      docNo: "2010-1",
      date: "2010-01-05",
      webUrl: "https://www.federalregister.gov/d/2010-1",
      pdfUrl: "https://www.govinfo.gov/content/pkg/FR-2010-01-05/pdf/2010-1.pdf",
      href: "https://www.federalregister.gov/d/2010-1",
      textArchive: false,
    });
  });

  it("swaps an issue-level .txt for the same issue's PDF and never invents a document link", () => {
    const target = normalizeGazetteUrl("https://www.govinfo.gov/content/pkg/FR-2025-08-15/txt/FR-2025-08-15.txt");
    expect(target).toMatchObject({
      docNo: null,
      date: "2025-08-15",
      webUrl: null,
      pdfUrl: "https://www.govinfo.gov/content/pkg/FR-2025-08-15/pdf/FR-2025-08-15.pdf",
      href: "https://www.govinfo.gov/content/pkg/FR-2025-08-15/pdf/FR-2025-08-15.pdf",
      textArchive: false,
    });
  });
});

describe("normalizeGazetteUrl — federalregister.gov pages", () => {
  it("gives a document page the canonical /d/ address", () => {
    const target = normalizeGazetteUrl("https://www.federalregister.gov/documents/2025/08/15/2025-16735/a-rule");
    expect(target).toMatchObject({ webUrl: WEB, pdfUrl: PDF, href: WEB, format: "web" });
  });

  it("turns the full-text .txt archive into the readable page", () => {
    const target = normalizeGazetteUrl("https://www.federalregister.gov/documents/full_text/text/2025/08/15/2025-16735.txt");
    expect(target).toMatchObject({ docNo: "2025-16735", date: "2025-08-15", webUrl: WEB, href: WEB, textArchive: false });
  });

  it("offers no PDF without a date", () => {
    const target = normalizeGazetteUrl("https://www.federalregister.gov/d/2025-16735");
    expect(target).toMatchObject({ webUrl: WEB, pdfUrl: null, href: WEB });
  });
});

describe("normalizeGazetteUrl — plain-text archives", () => {
  it("labels a government .txt it cannot upgrade as a text archive", () => {
    const target = normalizeGazetteUrl("https://www.whitehouse.gov/wp-content/uploads/2025/09/fact-sheet.txt");
    expect(target).toMatchObject({
      docNo: null,
      webUrl: null,
      pdfUrl: null,
      href: "https://www.whitehouse.gov/wp-content/uploads/2025/09/fact-sheet.txt",
      textArchive: true,
      official: true,
      upgraded: false,
    });
    expect(gazetteLinkLabel(target!, false)).toBe("정부 원문 아카이브(텍스트) ↗");
    expect(gazetteLinkLabel(target!, true)).toBe("Official Text Archive ↗");
  });

  it("calls a non-government .txt just a text file", () => {
    const target = normalizeGazetteUrl("https://example.org/files/2025-16735.txt");
    expect(target).toMatchObject({
      docNo: null,
      webUrl: null,
      textArchive: true,
      official: false,
      href: "https://example.org/files/2025-16735.txt",
    });
    expect(gazetteLinkLabel(target!, false)).toBe("텍스트 파일 ↗");
  });

  it("leaves ordinary web links alone", () => {
    expect(normalizeGazetteUrl("https://example.org/report")).toBeNull();
    expect(normalizeGazetteUrl("https://www.state.gov/press-release")).toBeNull();
    expect(normalizeGazetteUrl("mailto:press@example.org")).toBeNull();
    expect(normalizeGazetteUrl("")).toBeNull();
  });
});

describe("gazetteLinkLabel / gazetteLinkNote", () => {
  it("names the upgraded link by what it opens", () => {
    const web = normalizeGazetteUrl("https://www.govinfo.gov/content/pkg/FR-2025-08-15/txt/2025-16735.txt")!;
    expect(gazetteLinkLabel(web, false)).toBe("관보 원문 열기 ↗");
    expect(gazetteLinkLabel(web, true)).toBe("Official gazette ↗");
    expect(gazetteLinkNote(web, false)).toContain("정식 문서 화면");
  });

  it("explains why a text archive has no formatting", () => {
    const archive = normalizeGazetteUrl("https://www.govinfo.gov/other/notes.txt")!;
    expect(gazetteLinkLabel(archive, false)).toBe("정부 원문 아카이브(텍스트) ↗");
    expect(gazetteLinkNote(archive, false)).toContain("서식이 없는 것이 정상");
  });
});
