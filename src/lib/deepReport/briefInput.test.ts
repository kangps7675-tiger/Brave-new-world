import { describe, expect, it } from "vitest";
import { briefInputFromSheet } from "@/lib/deepReport/briefInput";
import { webBriefSourcesOf } from "@/lib/deepReport/webBrief";
import type { DeepEvidence, DeepReportSheet } from "@/lib/mobileApp/deepReport";

const guide = { what: "", caution: "", compare: "" };

const official: DeepEvidence = {
  key: "doc:unsc-1",
  family: "official",
  title: "Resolution on the Strait",
  org: "UN Security Council",
  kindLabel: "관보",
  weightLabel: "합의 문서",
  date: "2026-12-08",
  url: "https://example.org/un",
  quote: null,
  summary: "The Council calls on all parties to stop attacks on shipping.",
  note: null,
  guide,
  pdfDoc: null,
};

const research: DeepEvidence = {
  key: "research:https://example.org/csis",
  family: "research",
  title: "Shipping risk in the Gulf",
  org: "CSIS",
  kindLabel: "연구보고서",
  weightLabel: "해석",
  date: "2026-12-07",
  url: "https://example.org/csis",
  quote: "The strait remains open to commercial traffic.",
  note: null,
  guide,
  pdfDoc: null,
};

const sheet: DeepReportSheet = {
  key: "case:flash-1",
  kind: "case",
  kicker: "사건 심층 보고서",
  title: "호르무즈 유조선 피격",
  meta: ["호르무즈", "2026년 12월 9일"],
  lead: "무슨 일이 있었는가",
  verdict: { label: "유력", hint: "한 곳만 보도", basis: "보도 1건", tone: "likely" },
  conclusion: [],
  conclusionNote: "",
  unknown: ["선박 이름 미확인"],
  unknownNote: "",
  official: [official],
  research: [research],
  researchNote: "",
  evidenceKeys: [official.key, research.key],
};

describe("briefInputFromSheet — 웹과 모바일이 같은 요청을 만든다", () => {
  it("보고서 한 장을 본문 요청 모양으로 옮긴다", () => {
    const input = briefInputFromSheet({ sheet, anchorKind: "case", en: false, verdict: null, matrix: null });
    expect(input.lang).toBe("ko");
    expect(input.anchorKind).toBe("case");
    expect(input.title).toBe("호르무즈 유조선 피격");
    expect(input.place).toBe("호르무즈");
    expect(input.dateLabel).toBe("2026년 12월 9일");
    expect(input.verdict).toMatchObject({ label: "유력", tone: "likely" });
    expect(input.counts).toMatchObject({ articles: 0, official: 1, research: 1 });
    expect(input.gaps).toEqual(["선박 이름 미확인"]);
    expect(input.officialDocs[0]).toMatchObject({
      org: "UN Security Council",
      url: "https://example.org/un",
      summary: "The Council calls on all parties to stop attacks on shipping.",
    });
    expect(input.researchItems[0]).toMatchObject({ org: "CSIS", quote: "The strait remains open to commercial traffic." });
  });

  it("본문 발췌와 원문 주소가 없는 자료는 번호 근거에서 뺀다", () => {
    const titleOnly: DeepReportSheet = {
      ...sheet,
      official: [{ ...official, summary: null }],
      research: [
        { ...research, quote: "Shipping risk in the Gulf", url: "javascript:alert(1)" },
        { ...research, quote: null, summary: null, url: "https://example.org/empty" },
      ],
    };
    const input = briefInputFromSheet({ sheet: titleOnly, anchorKind: "case", en: false, verdict: null, matrix: null });
    expect(webBriefSourcesOf(input)).toEqual([]);
  });

  it("출처 번호가 보도 → 정부 문서 → 연구기관 차례로 붙는다", () => {
    const input = briefInputFromSheet({ sheet, anchorKind: "case", en: false, verdict: null, matrix: null });
    const sources = webBriefSourcesOf(input);
    expect(sources.map((source) => source.n)).toEqual([1, 2]);
    expect(sources.map((source) => source.kind)).toEqual(["official", "research"]);
    // 확인된 인용은 연구기관 글에만 붙는다
    expect(sources[0]!.quote).toBeNull();
    expect(sources[0]!.summary).toContain("stop attacks on shipping");
    expect(sources[1]!.quote).toBe("The strait remains open to commercial traffic.");
  });

  it("근거가 담은 속 내용을 요청에 실어 보낸다 — 제목만 넘기지 않는다", () => {
    const withSummary: DeepReportSheet = {
      ...sheet,
      official: [{ ...official, summary: "The Council calls on all parties to stop attacks on shipping." }],
      research: [{ ...research, summary: "War-risk premiums rose after the strikes." }],
    };
    const input = briefInputFromSheet({ sheet: withSummary, anchorKind: "case", en: false, verdict: null, matrix: null });
    expect(input.officialDocs[0]!.summary).toBe("The Council calls on all parties to stop attacks on shipping.");
    expect(input.researchItems[0]!.summary).toBe("War-risk premiums rose after the strikes.");
    const sources = webBriefSourcesOf(input);
    expect(sources[0]!.summary).toContain("stop attacks on shipping");
  });

  it("영어 화면은 같은 자료를 영어 요청으로 보낸다", () => {
    const input = briefInputFromSheet({ sheet, anchorKind: "doc", en: true, verdict: null, matrix: null });
    expect(input.lang).toBe("en");
    expect(input.anchorKind).toBe("doc");
  });
});
