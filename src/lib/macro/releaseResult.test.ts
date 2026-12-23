import { describe, expect, it } from "vitest";
import type { AnnouncementEvent } from "@/lib/announcementCalendar";
import type { FredObservation } from "@/lib/macro/fredCsv";
import {
  bojStatementUrl,
  buildBojResult,
  buildCpiResult,
  buildFomcResult,
  buildNfpResult,
  buildPceResult,
  expectedReferenceDate,
  fomcStatementUrl,
  htmlToPlainText,
  parseBojDecision,
  parseFomcDecision,
  parseRateNumber,
} from "@/lib/macro/releaseResult";

const ev = (kind: AnnouncementEvent["kind"], date: string): AnnouncementEvent => ({
  id: `${kind}-${date.slice(0, 7)}`,
  kind,
  label: { ko: kind, en: kind },
  date,
});

const rows = (pairs: Array<[string, number]>): FredObservation[] =>
  pairs.map(([date, value]) => ({ date, value }));

describe("금리 숫자 읽기", () => {
  it("분수 표기를 소수로 바꾼다", () => {
    expect(parseRateNumber("3-1/2")).toBe(3.5);
    expect(parseRateNumber("4-1/4")).toBe(4.25);
    expect(parseRateNumber("1/4")).toBe(0.25);
    expect(parseRateNumber("4")).toBe(4);
    expect(parseRateNumber("0.75")).toBe(0.75);
    expect(parseRateNumber("abc")).toBeNull();
  });
});

describe("FOMC 성명", () => {
  const raise =
    "The Committee decided to raise the target range for the federal funds rate by 1/4 percentage point to 4 to 4-1/4 percent, in support of the dual mandate.";
  it("인상 문장에서 범위·폭·표결을 읽는다", () => {
    const html = `<p>The Federal Open Market Committee approved the following statement for release by a 12-0 vote:</p><p>${raise}</p>`;
    expect(parseFomcDecision(html)).toEqual({ action: "raise", lower: 4, upper: 4.25, byPoints: 0.25, vote: "12-0" });
  });

  it("동결 문장과 태그·공백 문자가 섞인 본문을 읽는다", () => {
    const html =
      "<p>The Committee decided to maintain&nbsp;the target range for the federal funds rate at <b>3-1/2</b> to 3&#8209;3/4 percent.</p>";
    expect(parseFomcDecision(html)).toMatchObject({ action: "hold", lower: 3.5, upper: 3.75, byPoints: null });
  });

  it("인하 문장을 읽는다", () => {
    const html =
      "The Committee decided to lower the target range for the federal funds rate by 1/2 percentage point to 3-1/2 to 3-3/4 percent.";
    expect(parseFomcDecision(html)).toMatchObject({ action: "lower", lower: 3.5, upper: 3.75, byPoints: 0.5 });
  });

  it("결정 문장이 없으면 짐작하지 않고 null이다", () => {
    expect(parseFomcDecision("<p>Federal Reserve issues FOMC statement</p>")).toBeNull();
    expect(parseFomcDecision("")).toBeNull();
  });

  it("결과 한 줄에 직전 범위와 출처 주소가 붙는다", () => {
    const event = ev("fomc", "2026-12-09");
    const up = buildFomcResult(event, { action: "raise", lower: 4, upper: 4.25, byPoints: 0.25, vote: "12-0" });
    expect(up.headline.ko).toBe("연준, 기준금리 25bp 인상 4.00~4.25%");
    expect(up.detail.ko).toBe("FOMC 성명 · 표결 12-0 · 직전 3.75~4.00%");
    expect(up.headline.en).toBe("Fed raises rates 25bp to 4.00~4.25%");
    expect(up.sourceUrl).toBe("https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm");

    const hold = buildFomcResult(event, { action: "hold", lower: 3.5, upper: 3.75, byPoints: null, vote: null });
    expect(hold.headline.ko).toBe("연준, 기준금리 동결 3.50~3.75%");
    expect(hold.detail.ko).toBe("FOMC 성명");
    expect(fomcStatementUrl("2027-01-27")).toContain("monetary20270127a.htm");
  });
});

describe("BOJ 성명", () => {
  it("동결 문장에서 목표 콜금리를 읽는다", () => {
    const html = "<p>The Bank will encourage the uncollateralized overnight call rate to remain at around 0.75 percent.</p>";
    expect(parseBojDecision(html)).toEqual({ rate: 0.75, hold: true });
  });

  it("바뀐 문장은 동결이 아니다", () => {
    const html = "The Bank will encourage the uncollateralized overnight call rate to rise to around 1.0 percent.";
    expect(parseBojDecision(html)).toEqual({ rate: 1, hold: false });
  });

  it("문장이 없으면 null", () => {
    expect(parseBojDecision("<p>Statement on Monetary Policy</p>")).toBeNull();
  });

  it("전망 보고서가 붙는 달은 PDF라 주소를 만들지 않는다", () => {
    expect(bojStatementUrl("2026-12-18")).toBe("https://www.boj.or.jp/en/mopo/mpmdeci/state_2026/k261218a.htm");
    expect(bojStatementUrl("2027-01-22")).toBe("https://www.boj.or.jp/en/mopo/mpmdeci/state_2027/k270122a.htm");
    expect(bojStatementUrl("2027-04-28")).toBeNull();
    expect(bojStatementUrl("2027-07-22")).toBeNull();
    expect(bojStatementUrl("2027-10-29")).toBeNull();
  });

  it("결과 한 줄은 방향을 지어내지 않는다", () => {
    const event = ev("boj", "2026-12-18");
    expect(buildBojResult(event, { rate: 0.75, hold: true }, "u").headline.ko).toBe("BOJ, 정책금리 동결 0.75% 안팎");
    expect(buildBojResult(event, { rate: 1, hold: false }, "u").headline.ko).toBe("BOJ, 정책금리 1% 안팎으로 변경");
  });
});

describe("발표 기준 월", () => {
  it("발표 전달 첫날이다", () => {
    expect(expectedReferenceDate("2026-12-10")).toBe("2026-11-01");
    expect(expectedReferenceDate("2027-01-08")).toBe("2026-12-01");
  });
});

describe("FRED 월간 지표", () => {
  const cpi = ev("cpi", "2026-12-10");
  // 2025-10~2026-11. 전월비는 SA, 전년비는 NSA로 잰다
  const sa = rows([
    ["2025-10-01", 320],
    ["2025-11-01", 321],
    ["2026-10-01", 330],
    ["2026-11-01", 330.66],
  ]);
  const ns = rows([
    ["2025-10-01", 319],
    ["2025-11-01", 320],
    ["2026-10-01", 327],
    ["2026-11-01", 328],
  ]);

  it("CPI: 전월비는 SA, 전년비는 NSA 지수에서 계산한다", () => {
    const result = buildCpiResult(cpi, { CPIAUCSL: sa, CPIAUCNS: ns, CPILFESL: sa, CPILFENS: ns });
    expect(result?.headline.ko).toBe("미 CPI 11월 전년비 2.5%, 전월비 +0.2%");
    expect(result?.detail.ko).toBe("근원 전년비 2.5%·전월비 +0.2% · 10월 전년비 2.5% · BLS 지수로 계산");
    expect(result?.source).toBe("BLS via FRED");
  });

  it("마지막 관측월이 기준 월이 아니면 아직 안 나온 것이다", () => {
    const old = sa.slice(0, 3);
    expect(buildCpiResult(cpi, { CPIAUCSL: old, CPIAUCNS: ns, CPILFESL: old, CPILFENS: ns })).toBeNull();
  });

  it("비교할 달이 비면 값을 만들지 않는다", () => {
    const hole = ns.filter((row) => row.date !== "2025-11-01");
    expect(buildCpiResult(cpi, { CPIAUCSL: sa, CPIAUCNS: hole, CPILFESL: sa, CPILFENS: ns })).toBeNull();
  });

  it("PCE: 같은 방식으로 한 계열에서 전월비와 전년비를 읽는다", () => {
    const pce = ev("pce", "2026-12-23");
    const idx = rows([
      ["2025-10-01", 100],
      ["2025-11-01", 100.5],
      ["2026-10-01", 102.5],
      ["2026-11-01", 103],
    ]);
    const result = buildPceResult(pce, { PCEPI: idx, PCEPILFE: idx });
    expect(result?.headline.ko).toBe("미 PCE 11월 전년비 2.5%, 전월비 +0.5%");
    expect(result?.detail.ko).toContain("BEA 지수로 계산");
  });

  it("고용: 증감은 수정된 직전 월 대비이고 실업률과 같이 나온다", () => {
    const nfp = ev("nfp", "2026-12-04");
    const jobs = rows([
      ["2026-10-01", 159_100],
      ["2026-11-01", 159_164],
    ]);
    const unrate = rows([
      ["2026-10-01", 4.1],
      ["2026-11-01", 4],
    ]);
    const result = buildNfpResult(nfp, { PAYEMS: jobs, UNRATE: unrate });
    expect(result?.headline.ko).toBe("미 비농업 고용 11월 +64,000명, 실업률 4.0%");
    expect(result?.detail.ko).toContain("직전 실업률 4.1%");
    expect(result?.headline.en).toBe("US payrolls (Nov) +64K, unemployment 4.0%");
  });

  it("고용: 실업률만 먼저 나온 계열이면 만들지 않는다", () => {
    const nfp = ev("nfp", "2026-12-04");
    const jobs = rows([["2026-10-01", 159_100]]);
    const unrate = rows([
      ["2026-10-01", 4.1],
      ["2026-11-01", 4],
    ]);
    expect(buildNfpResult(nfp, { PAYEMS: jobs, UNRATE: unrate })).toBeNull();
  });
});

describe("원문 정리", () => {
  it("태그와 특수 공백·하이픈을 걷어 한 줄로 만든다", () => {
    expect(htmlToPlainText("<p>3&nbsp;to 3‑3/4</p><script>x()</script>")).toBe("3 to 3-3/4");
    expect(htmlToPlainText("4 ¼")).toBe("4-1/4");
  });
});
