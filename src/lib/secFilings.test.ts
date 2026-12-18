import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SEC_BATCH_PAUSE_MS,
  SEC_COMPANIES,
  SEC_FETCH_BATCH,
  SEC_MAX_PER_TICKER,
  SEC_USER_AGENT,
  buildEdgarDocumentUrl,
  buildEdgarIndexUrl,
  loadSecFilingsFeed,
  parseSecSubmissions,
  secItemLabel,
  type SecCompany,
} from "./secFilings";

function company(ticker: string): SecCompany {
  const found = SEC_COMPANIES.find((c) => c.ticker === ticker);
  if (!found) throw new Error(`missing test company ${ticker}`);
  return found;
}

const LMT = company("LMT");
const TSM = company("TSM");

function recentFixture() {
  return {
    filings: {
      recent: {
        accessionNumber: [
          "0001628280-26-066780",
          "0001628280-26-000001",
          "0001193125-26-371750",
          "0001628280-26-049277",
          "0000936468-26-000011",
          "0000936468-26-000009",
        ],
        filingDate: ["2026-10-22", "2026-08-01", "2026-08-28", "2026-07-23", "2026-05-13", "2026-02-01"],
        reportDate: ["2026-10-22", "2026-08-01", "2026-08-24", "2026-07-23", "2026-05-12", ""],
        acceptanceDateTime: [
          "2026-10-22T16:05:00.000Z",
          "2026-08-01T10:00:00.000Z",
          "2026-08-28T11:30:00.000Z",
          "2026-07-23T12:00:00.000Z",
          "2026-05-13T09:00:00.000Z",
          "2026-02-01T09:00:00.000Z",
        ],
        form: ["8-K", "10-Q", "8-K", "8-K", "8-K", "8-K"],
        items: ["2.02,9.01", "", "1.01,9.01", "2.02,9.01", "5.07", "8.01"],
        primaryDocument: [
          "lmt-20261022.htm",
          "lmt-10q.htm",
          "d177255d8k.htm",
          "lmt-20260723.htm",
          "lmt-20260512.htm",
          "d9999d8k.htm",
        ],
      },
    },
  };
}

describe("parseSecSubmissions", () => {
  it("8-K만 고르고 회사당 최근 3건에서 멈춘다", () => {
    const items = parseSecSubmissions(LMT, recentFixture());
    expect(items).toHaveLength(SEC_MAX_PER_TICKER);
    expect(items.map((i) => i.form)).toEqual(["8-K", "8-K", "8-K"]);
    expect(items[0]).toMatchObject({
      id: "0001628280-26-066780",
      ticker: "LMT",
      company: "Lockheed Martin",
      sector: "defense",
      form: "8-K",
      filingDate: "2026-10-22",
      reportDate: "2026-10-22",
      accessionNumber: "0001628280-26-066780",
      items: ["2.02", "9.01"],
      primaryDocument: "lmt-20261022.htm",
      documentUrl:
        "https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/lmt-20261022.htm",
      filingIndexUrl:
        "https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/0001628280-26-066780-index.htm",
    });
    expect(items[1]).toMatchObject({
      filingDate: "2026-08-28",
      reportDate: "2026-08-24",
      items: ["1.01", "9.01"],
    });
    expect(items[2]).toMatchObject({ filingDate: "2026-07-23", items: ["2.02", "9.01"] });
    // 4번째 8-K(2026-05-13)는 회사당 상한 3건에 밀려 난다
    expect(items.some((i) => i.filingDate === "2026-05-13")).toBe(false);
  });

  it("TSM은 6-K를 읽고 항목 코드는 빈 배열이다", () => {
    const tsmFixture = {
      filings: {
        recent: {
          accessionNumber: ["0001046179-26-000878", "0001046179-26-000800"],
          filingDate: ["2026-12-17", "2026-11-25"],
          reportDate: ["2026-12-17", "2026-11-25"],
          acceptanceDateTime: ["2026-12-17T06:00:00.000Z", "2026-11-25T06:00:00.000Z"],
          form: ["6-K", "6-K"],
          items: ["", ""],
          primaryDocument: ["a20261217.htm", "tsm-dividendadjustmentx202.htm"],
        },
      },
    };
    const items = parseSecSubmissions(TSM, tsmFixture);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      ticker: "TSM",
      form: "6-K",
      filingDate: "2026-12-17",
      reportDate: "2026-12-17",
      items: [],
      documentUrl:
        "https://www.sec.gov/Archives/edgar/data/1046179/000104617926000878/a20261217.htm",
    });
  });

  it("형태가 어긋난 응답은 빈 배열이다", () => {
    expect(parseSecSubmissions(LMT, null)).toEqual([]);
    expect(parseSecSubmissions(LMT, {})).toEqual([]);
    expect(parseSecSubmissions(LMT, { filings: { recent: {} } })).toEqual([]);
    expect(parseSecSubmissions(LMT, { filings: { recent: { form: "8-K" } } })).toEqual([]);
  });
});

describe("EDGAR 주소", () => {
  it("접수번호와 문서 이름으로 원문 주소를 만든다", () => {
    expect(
      buildEdgarDocumentUrl("0000936468", "0001628280-26-066780", "lmt-20261022.htm"),
    ).toBe("https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/lmt-20261022.htm");
    expect(buildEdgarIndexUrl("0000936468", "0001628280-26-066780")).toBe(
      "https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/0001628280-26-066780-index.htm",
    );
  });

  it("문서 이름이 비었거나 경로를 벗어나면 제출 목록(index) 주소로 대신한다", () => {
    const index = "https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/0001628280-26-066780-index.htm";
    expect(buildEdgarDocumentUrl("0000936468", "0001628280-26-066780", "")).toBe(index);
    expect(buildEdgarDocumentUrl("0000936468", "0001628280-26-066780", "../secret.htm")).toBe(index);
    expect(buildEdgarDocumentUrl("0000936468", "0001628280-26-066780", "https://evil.example/x")).toBe(index);
  });

  it("접수번호 형식이 아니면 주소를 만들지 않는다", () => {
    expect(buildEdgarDocumentUrl("0000936468", "not-an-accession", "a.htm")).toBe("");
    expect(buildEdgarIndexUrl("0000936468", "123")).toBe("");
  });
});

describe("secItemLabel", () => {
  it("항목 코드에 짧은 한국어·영어 이름을 준다", () => {
    expect(secItemLabel("2.02", false)).toBe("실적");
    expect(secItemLabel("2.02", true)).toBe("Results");
    expect(secItemLabel("1.01", false)).toBe("중대 계약");
    expect(secItemLabel("9.01", false)).toBe("재무·첨부");
    expect(secItemLabel("0.00", true)).toBe("Other item");
  });
});

describe("loadSecFilingsFeed", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function submissionsFor(ticker: string): Response {
    return new Response(
      JSON.stringify({
        filings: {
          recent: {
            accessionNumber: [`0000000000-26-0000${(SEC_COMPANIES.findIndex((c) => c.ticker === ticker) + 10)}`],
            filingDate: ["2026-12-01"],
            reportDate: ["2026-12-01"],
            acceptanceDateTime: ["2026-12-01T12:00:00.000Z"],
            form: [ticker === "TSM" ? "6-K" : "8-K"],
            items: [ticker === "TSM" ? "" : "2.02"],
            primaryDocument: ["doc.htm"],
          },
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }

  it("8개 회사를 2개씩 묶어 SEC에 요청하고 User-Agent를 붙인다", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const seenHeaders: Array<Record<string, string>> = [];
    const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      seenHeaders.push((init?.headers ?? {}) as Record<string, string>);
      const url = String(input);
      const match = url.match(/CIK(\d{10})\.json$/);
      await new Promise((r) => setTimeout(r, 5));
      inFlight -= 1;
      const ticker = SEC_COMPANIES.find((c) => c.cik === match?.[1])?.ticker;
      if (!ticker) return new Response("not found", { status: 404 });
      return submissionsFor(ticker);
    });
    vi.stubGlobal("fetch", fn);

    const feed = await loadSecFilingsFeed({ fetchImpl: fn as unknown as typeof fetch, pauseMs: 0 });
    expect(fn).toHaveBeenCalledTimes(SEC_COMPANIES.length);
    expect(maxInFlight).toBeLessThanOrEqual(SEC_FETCH_BATCH);
    expect(seenHeaders.every((h) => h["User-Agent"] === SEC_USER_AGENT)).toBe(true);
    expect(feed.ok).toBe(true);
    expect(feed.items).toHaveLength(SEC_COMPANIES.length);
    expect(feed.sources.every((s) => s.ok && s.count === 1)).toBe(true);
    expect(feed.items.every((i) => i.filingDate === "2026-12-01")).toBe(true);
    // 같은 날이면 접수 시각이 같고 티커 알파벳순
    const tickers = feed.items.map((i) => i.ticker);
    expect(tickers).toEqual([...tickers].sort());
    expect(SEC_BATCH_PAUSE_MS).toBeGreaterThan(0);
  });

  it("일부 회사가 실패해도 나머지를 싣고 sources에 실패를 남긴다", async () => {
    const fn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("CIK0000050863") || url.includes("CIK0000093410")) {
        return new Response("rate limited", { status: 429 });
      }
      const match = url.match(/CIK(\d{10})\.json$/);
      const ticker = SEC_COMPANIES.find((c) => c.cik === match?.[1])?.ticker;
      return submissionsFor(ticker ?? "LMT");
    });
    const feed = await loadSecFilingsFeed({ fetchImpl: fn as unknown as typeof fetch, pauseMs: 0 });
    expect(feed.ok).toBe(true);
    expect(feed.items.some((i) => i.ticker === "INTC")).toBe(false);
    expect(feed.items.some((i) => i.ticker === "CVX")).toBe(false);
    expect(feed.items.some((i) => i.ticker === "LMT")).toBe(true);
    expect(feed.sources.find((s) => s.ticker === "INTC")).toMatchObject({ ok: false, count: 0, error: "http_429" });
    expect(feed.sources.find((s) => s.ticker === "CVX")).toMatchObject({ ok: false, count: 0 });
    expect(feed.sources.filter((s) => s.ok)).toHaveLength(SEC_COMPANIES.length - 2);
  });

  it("모두 실패하면 ok:false와 빈 배열이다", async () => {
    const fn = vi.fn(async () => {
      throw new Error("network down");
    });
    const feed = await loadSecFilingsFeed({ fetchImpl: fn as unknown as typeof fetch, pauseMs: 0 });
    expect(feed.ok).toBe(false);
    expect(feed.items).toEqual([]);
    expect(feed.sources).toHaveLength(SEC_COMPANIES.length);
    expect(feed.sources.every((s) => !s.ok && s.error === "network down")).toBe(true);
  });
});
