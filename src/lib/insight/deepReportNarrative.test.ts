import { describe, expect, it } from "vitest";
import { buildDeepNarrative, narrativeHeadings, type NarrativeInput } from "./deepReportNarrative";

/**
 * 7단 줄글의 뼈대 — 차례가 고정인지, 없는 자료를 만들지 않는지, 출처 번호가 겹치지 않는지 본다.
 * 메일이 실제로 이 값을 어떻게 그리는지는 deepReportMail.test.ts가 본다.
 */

const NOW = Date.parse("2026-12-10T12:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

const base: NarrativeInput = {
  lang: "ko",
  categoryLabel: "핵·군비통제",
  now: NOW,
  windowLabel: "지난 7일",
  windowDays: 7,
  widened: false,
  news: [
    { title: "North Korea expands enrichment site", source: "Reuters", link: "https://news.test/1", at: NOW - 3_600_000 },
    { title: "IAEA repeats call for access", source: "AP", link: "https://news.test/2", at: NOW - 7_200_000 },
  ],
  docs: [{ title: "Statement on the DPRK", issuer: "State Department", kind: "statement", date: "2026-12-09", link: "https://docs.test/1" }],
  research: {
    state: "ok",
    quotes: [
      { org: "ISW", title: "DPRK assessment", url: "https://isw.test/a", at: iso(NOW - 86_400_000), quote: "North Korea has not tested a nuclear device this year." },
      { org: "CSIS", title: "The North's fuel cycle", url: "https://csis.test/b", at: iso(NOW - 2 * 86_400_000), quote: "The enrichment site appears to have expanded since the spring." },
    ],
  },
};

describe("심층 보고서 7단 줄글", () => {
  it("차례가 1~6번과 출처로 고정된다", () => {
    const n = buildDeepNarrative(base);
    expect(n.summaryHeading).toBe("한 문단 요약");
    expect(n.sections.map((s) => s.heading)).toEqual(narrativeHeadings("ko"));
    expect(n.sections).toHaveLength(6);
    expect(n.sourcesHeading).toBe("주석 (원문 제목·문장 출처)");
    expect(narrativeHeadings("en")[0]).toBe("1. What happened");
  });

  it("출처는 처음 인용한 순서로 번호를 매기고 같은 주소는 한 번만 센다", () => {
    const twice = { ...base, news: [base.news[0]!, { ...base.news[0]!, at: NOW - 9_000_000 }] };
    const n = buildDeepNarrative(twice);
    expect(n.sources.map((s) => s.n)).toEqual([1, 2, 3, 4]);
    expect(n.sources[0]?.url).toBe("https://news.test/1");
    // 같은 주소를 다시 인용해도 새 번호를 만들지 않는다
    const body = n.sections[0]!.paragraphs.join(" ");
    expect(body.split("[1]").length - 1).toBe(2);
  });

  it("자료가 없으면 출처도 없고, 그 자리를 지어내지 않는다", () => {
    const n = buildDeepNarrative({ ...base, news: [], docs: [], research: { state: "empty", quotes: [] } });
    expect(n.sources).toHaveLength(0);
    expect(n.sections[0]!.paragraphs.join(" ")).toContain("원문 주소가 확인된 보도나 공식 문서가 없습니다");
    expect(n.sections[5]!.paragraphs.join(" ")).toContain("빠진 자료는 그 일이 없었다는 뜻이 아닙니다");
    expect(n.sections[1]!.paragraphs.join(" ")).toContain("독립 분석이라 부르지 않습니다");
    expect(n.sections[2]!.paragraphs.join(" ")).toBe("비교할 독립 기관 글이 없습니다.");
    expect(n.summary).not.toContain("라고 썼습니다");
  });

  it("연구기관 인용은 본문이 아니라 주석에 받은 문장 그대로 실리고, 기관이 갈리는지는 단정하지 않는다", () => {
    const n = buildDeepNarrative(base);
    const body = n.sections.map((s) => s.paragraphs.join(" ")).join(" ");
    expect(body).not.toContain("North Korea has not tested a nuclear device this year.");
    expect(body).not.toContain("The enrichment site appears to have expanded since the spring.");
    const notes = n.sources.map((row) => row.quote ?? "").join(" ");
    expect(notes).toContain("North Korea has not tested a nuclear device this year.");
    expect(notes).toContain("The enrichment site appears to have expanded since the spring.");
    expect(body).not.toContain("갈린다");
    expect(body).toContain("단정하지 않습니다");
    expect(n.notice).toContain("인용문 2개");
    expect(n.notice).toContain("기준일은 2026년 12월 10일입니다");
  });

  it("영어 판에는 한글이 남지 않는다", () => {
    const n = buildDeepNarrative({ ...base, lang: "en", categoryLabel: "Nuclear & arms control", windowLabel: "the last 7 days" });
    const all = [n.notice, n.summary, ...n.sections.flatMap((s) => [s.heading, ...s.paragraphs]), ...n.sources.map((s) => s.note)].join(" ");
    expect(all).not.toMatch(/[가-힣]/);
  });

  it("못 받은 연구기관 자료와 묶음이 빈 경우를 구분한다", () => {
    const down = buildDeepNarrative({ ...base, research: { state: "unavailable", quotes: [] } });
    expect(down.notice).toContain("받아 오지 못해");
    expect(down.sections[1]!.paragraphs.join(" ")).toContain("다시 시도합니다");
    const empty = buildDeepNarrative({ ...base, research: { state: "empty", quotes: [] } });
    expect(empty.notice).toContain("모이지 않아");
    expect(empty.notice).not.toContain("받아 오지 못해");
  });

  it("제목은 주석으로 보내고, 본문은 매체 요약과 문서의 성격을 풀어 쓴다", () => {
    const n = buildDeepNarrative({
      ...base,
      news: [{ ...base.news[0]!, summary: "Satellite images show new construction at the site." }],
      docs: [{ ...base.docs[0]!, summary: "The United States remains committed to denuclearization." }],
    });
    const what = n.sections[0]!.paragraphs.join(" ");
    expect(what).toContain("원문 주소가 확인된 보도는 1건입니다");
    // 제목과 요약 원문은 주석에, 본문에는 따옴표로 옮기지 않는다
    expect(what).not.toContain("“Satellite images show new construction at the site.”");
    expect(what).not.toContain("「");
    expect(n.sources[0]?.title).toBeTruthy();
    expect(n.sources[0]?.summary).toBe("Satellite images show new construction at the site.");
    expect(what).toContain("문서가 밝힌 요지는");
    expect(what).toContain("정부·국제기구 문서는 당사자가 자기 입장을 적은 글");
    expect(what).toContain("제목과 요약에는 사건의 경위와 책임 소재가 빠지는 일이 많아");
  });

  it("본문이 자료를 하나씩 읊지 않고, 요약을 한 문단으로 엮어 속 내용을 보여 준다", () => {
    const n = buildDeepNarrative({
      ...base,
      news: [
        { ...base.news[0]!, summary: "Satellite images show new construction at the site." },
        { ...base.news[1]!, summary: "The agency asked again for access to the plant." },
      ],
    });
    const paragraphs = n.sections[0]!.paragraphs;
    const substance = paragraphs.find((row) => row.includes("보도가 전한 속 내용은 이렇습니다"))!;
    expect(substance).toContain("Satellite images show new construction at the site");
    expect(substance).toContain("The agency asked again for access to the plant");
    expect(paragraphs.join(" ")).not.toContain("이 분야 소식을 보도했습니다");
  });

  it("연구기관은 기관마다 문장을 세우지 않고 한 문장으로 묶어 밝힌다", () => {
    const first = buildDeepNarrative(base).sections[1]!.paragraphs[0]!;
    expect(first).toContain("이 사안을 다룬 연구기관은");
    expect(first).toContain("ISW");
    expect(first).toContain("CSIS");
    expect(first).not.toContain("낸 글에서 이 사안을 다뤘습니다");
  });

  it("인용문의 쓸모와 원문 확인 지점, 날짜 순서를 짚는다", () => {
    const n = buildDeepNarrative(base);
    expect(n.sections[1]!.paragraphs.join(" ")).toContain("보도가 전한 내용을 독립 기관이 어떻게 받아들이는지");
    expect(n.sections[1]!.paragraphs.join(" ")).toContain("원문 언어로 아래 주석에 두었습니다");
    expect(n.sections[4]!.paragraphs.join(" ")).toContain("보도는 12월 10일까지, 문서는 12월 9일까지");
    expect(n.sections[5]!.paragraphs.join(" ")).toContain("주석의 원문 문장은 원문 언어 그대로 두었습니다");
  });

  it("자동 해설이 없는 보고서는 5번 절에서 그 사실을 밝히고, 억지 추론 문장을 쓰지 않는다", () => {
    const off = buildDeepNarrative(base);
    const offBody = off.sections[4]!.paragraphs.join(" ");
    expect(offBody).toContain("자동 해설은 넣지 않았습니다");
    // 근거와 상관없이 나오던 고정 템플릿은 남아 있지 않다
    expect(offBody).not.toContain("앞으로 볼 신호는 셋");
    expect(offBody).not.toContain("다음 주에 늘어나는지");

    const failed = buildDeepNarrative({ ...base, assist: "failed" });
    const failedBody = failed.sections[4]!.paragraphs.join(" ");
    expect(failedBody).toContain("호출이 실패해");
    // 실패해도 자료에서 바로 읽히는 것은 그대로 적는다
    expect(failedBody).toContain("보도는 12월 10일까지, 문서는 12월 9일까지");
  });

  it("기관 한 곳의 글만 붙으면 교차 비교를 못 했다고 적는다 — 독립 분석이라 부르지 않는다", () => {
    const one = buildDeepNarrative({
      ...base,
      research: { state: "ok", singleOrg: true, quotes: [base.research.quotes[0]!] },
    });
    const analysis = one.sections[1]!.paragraphs.join(" ");
    expect(analysis).not.toContain("North Korea has not tested a nuclear device this year.");
    expect(one.sources.find((row) => row.quote)?.quote).toContain("North Korea has not tested a nuclear device this year.");
    expect(analysis).toContain("한 곳의 분석이므로 다른 기관과 교차 비교는 아직 못 했습니다");
    expect(one.sections[2]!.paragraphs.join(" ")).toContain("한 곳뿐이라");
    expect(one.sections[2]!.paragraphs.join(" ")).toContain("교차 비교는 아직 못 했고");
    expect(one.notice).toContain("연구기관 1곳이 남긴 인용문 1개로 썼습니다");
  });
});
