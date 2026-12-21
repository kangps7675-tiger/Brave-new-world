import { afterEach, describe, expect, it, vi } from "vitest";
import { SEC_USER_AGENT } from "@/lib/secFilings";
import {
  SEC_FORM4_WINDOW_DAYS,
  __resetSecForm4CachesForTests,
  form4XmlDocumentUrl,
  loadSecForm4,
  parseSecForm4Xml,
  pickForm4XmlFromIndex,
  selectRecentForm4Filings,
  summarizeForm4Documents,
  type ParsedForm4Document,
  type SecForm4FilingRef,
} from "./secForm4";

const NOW = Date.parse("2026-12-21T09:00:00Z");

function txnBlock(
  options: {
    code: string;
    shares: number;
    price?: number | null;
    date: string;
    acquired?: "A" | "D" | "";
    title?: string;
    derivative?: boolean;
  },
): string {
  const tag = options.derivative ? "derivativeTransaction" : "nonDerivativeTransaction";
  const price =
    options.price === undefined || options.price === null
      ? "<transactionPricePerShare><footnoteId id=\"F1\"/></transactionPricePerShare>"
      : `<transactionPricePerShare><value>${options.price}</value></transactionPricePerShare>`;
  return `
    <${tag}>
      <securityTitle><value>${options.title ?? "Common Stock"}</value></securityTitle>
      <transactionDate><value>${options.date}</value></transactionDate>
      <transactionCoding>
        <transactionFormType>4</transactionFormType>
        <transactionCode>${options.code}</transactionCode>
      </transactionCoding>
      <transactionAmounts>
        <transactionShares><value>${options.shares}</value><footnoteId id="F1"/></transactionShares>
        ${price}
        <transactionAcquiredDisposedCode><value>${options.acquired ?? (options.code === "S" ? "D" : "A")}</value></transactionAcquiredDisposedCode>
      </transactionAmounts>
    </${tag}>`;
}

function form4Xml(options: {
  owner?: { cik: string; name: string };
  aff10b5One?: boolean;
  symbol?: string;
  transactions: string[];
}): string {
  const owner = options.owner ?? { cik: "0001218672", name: "TAICLET JAMES D JR" };
  return `<?xml version="1.0"?>
<ownershipDocument>
  <documentType>4</documentType>
  <periodOfReport>2026-12-04</periodOfReport>
  <issuer>
    <issuerCik>0000936468</issuerCik>
    <issuerName>LOCKHEED MARTIN CORP</issuerName>
    <issuerTradingSymbol>${options.symbol ?? "LMT"}</issuerTradingSymbol>
  </issuer>
  <reportingOwner>
    <reportingOwnerId>
      <rptOwnerCik>${owner.cik}</rptOwnerCik>
      <rptOwnerName>${owner.name}</rptOwnerName>
    </reportingOwnerId>
    <reportingOwnerRelationship>
      <isDirector>1</isDirector>
      <isOfficer>1</isOfficer>
      <officerTitle>Chairman, President &amp; CEO</officerTitle>
    </reportingOwnerRelationship>
  </reportingOwner>
  <aff10b5One>${options.aff10b5One ? 1 : 0}</aff10b5One>
  <nonDerivativeTable>
    ${options.transactions.join("\n")}
  </nonDerivativeTable>
</ownershipDocument>`;
}

function filing(overrides: Partial<SecForm4FilingRef> = {}): SecForm4FilingRef {
  return {
    accessionNumber: "0001225208-26-009522",
    form: "4",
    filingDate: "2026-12-08",
    reportDate: "2026-12-04",
    acceptanceDateTime: "2026-12-08T12:00:00.000Z",
    primaryDocument: "xslF345X06/doc4.xml",
    ...overrides,
  };
}

describe("parseSecForm4Xml", () => {
  it("취득·처분·파생 거래의 코드·주식 수·단가와 보고자를 읽는다", () => {
    const xml = form4Xml({
      aff10b5One: true,
      transactions: [
        txnBlock({ code: "P", shares: 1000, price: 500.5, date: "2026-12-04" }),
        txnBlock({ code: "S", shares: 250.5, price: 510, date: "2026-12-03" }),
        txnBlock({ code: "M", shares: 100, price: null, date: "2026-12-02" }),
        txnBlock({ code: "S", shares: 50, price: 505, date: "2026-12-01", derivative: true }),
      ],
    });
    const doc = parseSecForm4Xml(xml);
    expect(doc).not.toBeNull();
    expect(doc!.documentType).toBe("4");
    expect(doc!.issuerSymbol).toBe("LMT");
    expect(doc!.aff10b5One).toBe(true);
    expect(doc!.owners).toEqual([{ cik: "0001218672", name: "TAICLET JAMES D JR" }]);
    expect(doc!.transactions).toHaveLength(4);
    expect(doc!.transactions[0]).toMatchObject({
      code: "P",
      shares: 1000,
      pricePerShare: 500.5,
      acquiredDisposed: "A",
      transactionDate: "2026-12-04",
      derivative: false,
    });
    expect(doc!.transactions[1]).toMatchObject({
      code: "S",
      shares: 250.5,
      pricePerShare: 510,
      acquiredDisposed: "D",
    });
    // 단가가 비어 있고 각주만 붙은 거래
    expect(doc!.transactions[2]).toMatchObject({ code: "M", pricePerShare: null });
    // 파생상품 거래도 코드 S를 읽는다
    expect(doc!.transactions[3]).toMatchObject({ code: "S", derivative: true, pricePerShare: 505 });
  });

  it("Form 4 ownership 문서가 아니면 null이다", () => {
    expect(parseSecForm4Xml("<html><body>not form 4</body></html>")).toBeNull();
    expect(parseSecForm4Xml("")).toBeNull();
  });

  it("여러 보고자가 있으면 모두 읽는다", () => {
    const xml = form4Xml({
      transactions: [txnBlock({ code: "P", shares: 10, price: 10, date: "2026-12-04" })],
    }).replace(
      "</reportingOwner>",
      "</reportingOwner><reportingOwner><reportingOwnerId><rptOwnerCik>0000000002</rptOwnerCik><rptOwnerName>SECOND OWNER</rptOwnerName></reportingOwnerId></reportingOwner>",
    );
    const doc = parseSecForm4Xml(xml);
    expect(doc!.owners).toHaveLength(2);
    expect(doc!.owners[1]).toEqual({ cik: "0000000002", name: "SECOND OWNER" });
  });
});

describe("selectRecentForm4Filings", () => {
  const submissions = {
    name: "LOCKHEED MARTIN CORP",
    filings: {
      recent: {
        form: ["4", "4/A", "8-K", "4", "4"],
        filingDate: ["2026-12-08", "2026-12-05", "2026-12-01", "2026-06-01", "2026-12-09"],
        reportDate: ["2026-12-04", "2026-12-04", "", "2026-05-30", "2026-12-08"],
        acceptanceDateTime: [
          "2026-12-08T12:00:00.000Z",
          "2026-12-05T12:00:00.000Z",
          "2026-12-01T09:00:00.000Z",
          "2026-06-01T12:00:00.000Z",
          "2026-12-09T12:00:00.000Z",
        ],
        accessionNumber: [
          "0001225208-26-009522",
          "0001225208-26-009520",
          "0001225208-26-009500",
          "0001225208-26-001111",
          "0001225208-26-009600",
        ],
        primaryDocument: [
          "xslF345X06/doc4.xml",
          "xslF345X06/doc4a.xml",
          "lmt-8k.htm",
          "xslF345X06/doc4.xml",
          "xslF345X06/doc4.xml",
        ],
      },
    },
  };

  it("90일 창 안 Form 4·4/A만 고르고 최신순으로 자른다", () => {
    const result = selectRecentForm4Filings(submissions, {
      fromDate: "2026-09-22",
      toDate: "2026-12-21",
      max: 2,
    });
    expect(result.companyName).toBe("LOCKHEED MARTIN CORP");
    expect(result.filingsInWindow).toBe(3);
    expect(result.filings.map((f) => f.accessionNumber)).toEqual([
      "0001225208-26-009600",
      "0001225208-26-009522",
    ]);
    expect(result.filings[1]!.form).toBe("4");
  });

  it("submissions 형식이 어긋나면 빈 목록이다", () => {
    const result = selectRecentForm4Filings({ filings: {} }, {
      fromDate: "2026-09-22",
      toDate: "2026-12-21",
      max: 5,
    });
    expect(result.filings).toEqual([]);
    expect(result.filingsInWindow).toBe(0);
  });
});

describe("Form 4 XML 주소 찾기", () => {
  it("xsl 경로가 붙은 primaryDocument에서 ownership XML 주소를 만든다", () => {
    const url = form4XmlDocumentUrl("0000936468", filing());
    expect(url).toBe(
      "https://www.sec.gov/Archives/edgar/data/936468/000122520826009522/doc4.xml",
    );
  });

  it("XML이 아닌 문서면 null이다", () => {
    expect(form4XmlDocumentUrl("0000936468", filing({ primaryDocument: "lmt-8k.htm" }))).toBeNull();
    expect(form4XmlDocumentUrl("0000936468", filing({ primaryDocument: "" }))).toBeNull();
  });

  it("index.json에서 분할·첨부 XML을 빼고 form4 XML을 고른다", () => {
    const index = {
      directory: {
        item: [
          { name: "FilingSummary.xml" },
          { name: "R1.xml" },
          { name: "wk-form4_1766016000.xml" },
          { name: "wk-form4_1766016000_cal.xml" },
          { name: "doc4.jpg" },
        ],
      },
    };
    expect(pickForm4XmlFromIndex(index)).toBe("wk-form4_1766016000.xml");
    expect(pickForm4XmlFromIndex({ directory: { item: [{ name: "FilingSummary.xml" }] } })).toBeNull();
  });
});

describe("summarizeForm4Documents", () => {
  const opts = {
    fromDate: "2026-09-22",
    toDate: "2026-12-21",
    windowDays: SEC_FORM4_WINDOW_DAYS,
    filingsInWindow: 2,
    filingsTruncated: 0,
    filingsFailed: 0,
  };

  function docFor(xml: string): ParsedForm4Document {
    const doc = parseSecForm4Xml(xml);
    if (!doc) throw new Error("fixture xml invalid");
    return doc;
  }

  it("장내 취득(P)·장내 처분(S) 건수·주식 수·금액과 그 외 코드를 합산한다", () => {
    const entries = [
      {
        filing: filing(),
        doc: docFor(
          form4Xml({
            transactions: [
              txnBlock({ code: "P", shares: 1000, price: 500, date: "2026-12-04" }),
              txnBlock({ code: "P", shares: 500, price: 505, date: "2026-12-04" }),
              txnBlock({ code: "S", shares: 200, price: 510, date: "2026-12-03" }),
              txnBlock({ code: "M", shares: 100, price: 0, date: "2026-12-02" }),
              txnBlock({ code: "A", shares: 50, price: 0, date: "2026-12-02" }),
            ],
          }),
        ),
      },
      {
        filing: filing({
          accessionNumber: "0001225208-26-009600",
          filingDate: "2026-12-09",
        }),
        doc: docFor(
          form4Xml({
            owner: { cik: "0000000002", name: "SECOND OWNER" },
            transactions: [txnBlock({ code: "S", shares: 100, price: 520, date: "2026-12-08" })],
          }),
        ),
      },
    ];
    const summary = summarizeForm4Documents(entries, opts);
    expect(summary.filingsInWindow).toBe(2);
    expect(summary.filingsProcessed).toBe(2);
    expect(summary.insiderCount).toBe(2);
    expect(summary.transactionCount).toBe(6);
    expect(summary.acquisitions).toEqual({ count: 2, shares: 1500, amountUsd: 752_500, unpricedCount: 0 });
    expect(summary.dispositions).toEqual({ count: 2, shares: 300, amountUsd: 154_000, unpricedCount: 0 });
    expect(summary.otherCount).toBe(2);
    expect(summary.otherCodes).toEqual([
      { code: "A", count: 1 },
      { code: "M", count: 1 },
    ]);
    expect(summary.filingsWithTransactions).toBe(2);
  });

  it("단가가 비면 금액에서 빼고 unpricedCount로 센다", () => {
    const entries = [
      {
        filing: filing(),
        doc: docFor(
          form4Xml({
            transactions: [
              txnBlock({ code: "S", shares: 100, price: null, date: "2026-12-03" }),
              txnBlock({ code: "S", shares: 100, price: 400, date: "2026-12-03" }),
            ],
          }),
        ),
      },
    ];
    const summary = summarizeForm4Documents(entries, { ...opts, filingsInWindow: 1 });
    expect(summary.dispositions.count).toBe(2);
    expect(summary.dispositions.shares).toBe(200);
    expect(summary.dispositions.amountUsd).toBe(40_000);
    expect(summary.dispositions.unpricedCount).toBe(1);
  });

  it("90일 창 밖 거래는 세지 않고 0건을 지어내지 않는다", () => {
    const entries = [
      {
        filing: filing({ filingDate: "2026-06-01", reportDate: "2026-05-30" }),
        doc: docFor(
          form4Xml({
            transactions: [txnBlock({ code: "P", shares: 100, price: 100, date: "2026-05-30" })],
          }),
        ),
      },
    ];
    const summary = summarizeForm4Documents(entries, { ...opts, filingsInWindow: 0 });
    expect(summary.transactionCount).toBe(0);
    expect(summary.acquisitions).toEqual({ count: 0, shares: 0, amountUsd: 0, unpricedCount: 0 });
    expect(summary.dispositions.count).toBe(0);
    expect(summary.insiderCount).toBe(0);
  });

  it("4/A 정정의 같은 거래가 4에 이미 있으면 두 번 세지 않는다", () => {
    const txns = [txnBlock({ code: "S", shares: 100, price: 500, date: "2026-12-03" })];
    const entries = [
      { filing: filing(), doc: docFor(form4Xml({ transactions: txns })) },
      {
        filing: filing({
          accessionNumber: "0001225208-26-009530",
          form: "4/A",
          filingDate: "2026-12-10",
        }),
        doc: docFor(form4Xml({ transactions: txns })),
      },
    ];
    const summary = summarizeForm4Documents(entries, { ...opts, filingsInWindow: 2 });
    expect(summary.dispositions.count).toBe(1);
    expect(summary.transactionCount).toBe(1);
  });

  it("10b5-1 표시 제출 건 수를 센다", () => {
    const entries = [
      {
        filing: filing(),
        doc: docFor(
          form4Xml({
            aff10b5One: true,
            transactions: [txnBlock({ code: "S", shares: 10, price: 100, date: "2026-12-03" })],
          }),
        ),
      },
    ];
    const summary = summarizeForm4Documents(entries, { ...opts, filingsInWindow: 1 });
    expect(summary.tenB5OneFilings).toBe(1);
  });
});

/* ── loadSecForm4 (네트워크 스텁) ───────────────────────────── */

function directoryJson(): unknown {
  return {
    "0": { cik_str: 936468, ticker: "LMT", title: "LOCKHEED MARTIN CORP" },
  };
}

function submissionsJson(): unknown {
  return {
    cik: 936468,
    name: "LOCKHEED MARTIN CORP",
    filings: {
      recent: {
        form: ["4", "4", "8-K"],
        filingDate: ["2026-12-08", "2026-11-10", "2026-12-01"],
        reportDate: ["2026-12-04", "2026-11-06", ""],
        acceptanceDateTime: [
          "2026-12-08T12:00:00.000Z",
          "2026-11-10T12:00:00.000Z",
          "2026-12-01T12:00:00.000Z",
        ],
        accessionNumber: [
          "0001225208-26-009522",
          "0001225208-26-008538",
          "0001225208-26-009500",
        ],
        primaryDocument: [
          "xslF345X06/doc4.xml",
          "xslF345X06/doc4.xml",
          "lmt-8k.htm",
        ],
      },
    },
  };
}

type StubOptions = {
  failSubmissions?: boolean;
  failXml?: boolean;
  directory?: unknown;
  submissions?: unknown;
};

function stubSecFetch(options: StubOptions = {}) {
  return vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    void _init;
    const url = String(input);
    if (url === "https://www.sec.gov/files/company_tickers.json") {
      return new Response(JSON.stringify(options.directory ?? directoryJson()), { status: 200 });
    }
    if (url === "https://data.sec.gov/submissions/CIK0000936468.json") {
      if (options.failSubmissions) return new Response("down", { status: 503 });
      return new Response(JSON.stringify(options.submissions ?? submissionsJson()), { status: 200 });
    }
    if (url === "https://www.sec.gov/Archives/edgar/data/936468/000122520826009522/doc4.xml") {
      if (options.failXml) return new Response("missing", { status: 404 });
      return new Response(
        form4Xml({
          transactions: [
            txnBlock({ code: "P", shares: 1000, price: 500, date: "2026-12-04" }),
            txnBlock({ code: "S", shares: 200, price: 510, date: "2026-12-03" }),
          ],
        }),
        { status: 200 },
      );
    }
    if (url === "https://www.sec.gov/Archives/edgar/data/936468/000122520826008538/doc4.xml") {
      if (options.failXml) return new Response("missing", { status: 404 });
      return new Response(
        form4Xml({
          transactions: [txnBlock({ code: "S", shares: 100, price: 520, date: "2026-11-06" })],
        }),
        { status: 200 },
      );
    }
    return new Response("not found", { status: 404 });
  });
}

describe("loadSecForm4", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("LMT 최근 90일 Form 4 두 건을 원문 XML에서 합산한다", async () => {
    __resetSecForm4CachesForTests();
    const fetchImpl = stubSecFetch();
    const payload = await loadSecForm4("lmt", { fetchImpl: fetchImpl as unknown as typeof fetch, now: NOW, pauseMs: 0 });
    expect(payload.ok).toBe(true);
    expect(payload.supported).toBe(true);
    expect(payload.ticker).toBe("LMT");
    expect(payload.cik).toBe("0000936468");
    expect(payload.companyName).toBe("LOCKHEED MARTIN CORP");
    const s = payload.summary!;
    expect(s.fromDate).toBe("2026-09-22");
    expect(s.toDate).toBe("2026-12-21");
    expect(s.windowDays).toBe(90);
    expect(s.filingsInWindow).toBe(2);
    expect(s.filingsProcessed).toBe(2);
    expect(s.filingsFailed).toBe(0);
    expect(s.filingsTruncated).toBe(0);
    expect(s.acquisitions).toEqual({ count: 1, shares: 1000, amountUsd: 500_000, unpricedCount: 0 });
    expect(s.dispositions).toEqual({ count: 2, shares: 300, amountUsd: 154_000, unpricedCount: 0 });
    expect(s.insiderCount).toBe(1);
    expect(s.recentTransactions[0]!.transactionDate).toBe("2026-12-04");

    // 모든 SEC 요청에 앱 이름·연락처 User-Agent를 붙였다
    for (const call of fetchImpl.mock.calls) {
      const init = call[1] as RequestInit | undefined;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers["User-Agent"]).toBe(SEC_USER_AGENT);
    }
  });

  it("상한을 넘는 공시가 있으면 filingsTruncated로 남긴다", async () => {
    __resetSecForm4CachesForTests();
    const fetchImpl = stubSecFetch();
    const payload = await loadSecForm4("LMT", {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: NOW,
      pauseMs: 0,
      maxFilings: 1,
    });
    const s = payload.summary!;
    expect(s.filingsInWindow).toBe(2);
    expect(s.filingsProcessed).toBe(1);
    expect(s.filingsTruncated).toBe(1);
  });

  it("미국 상장 개별주가 아닌 심볼은 supported:false이고 바깥 요청을 하지 않는다", async () => {
    __resetSecForm4CachesForTests();
    const fetchImpl = vi.fn();
    const payload = await loadSecForm4("CL=F", {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: NOW,
      pauseMs: 0,
    });
    expect(payload.ok).toBe(true);
    expect(payload.supported).toBe(false);
    expect(payload.reason).toBe("not_listed_equity");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("submissions를 못 읽으면 ok:false이고 값을 채우지 않는다", async () => {
    __resetSecForm4CachesForTests();
    const fetchImpl = stubSecFetch({ failSubmissions: true });
    const payload = await loadSecForm4("LMT", {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: NOW,
      pauseMs: 0,
    });
    expect(payload.ok).toBe(false);
    expect(payload.summary).toBeNull();
    expect(payload.sources[0]).toMatchObject({ id: "sec-submissions", ok: false });
  });

  it("XML을 하나도 못 읽으면 요약은 0건으로 두고 원천 실패를 남긴다", async () => {
    __resetSecForm4CachesForTests();
    const fetchImpl = stubSecFetch({ failXml: true });
    const payload = await loadSecForm4("LMT", {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: NOW,
      pauseMs: 0,
    });
    expect(payload.ok).toBe(true);
    const s = payload.summary!;
    expect(s.filingsInWindow).toBe(2);
    expect(s.filingsFailed).toBe(2);
    expect(s.transactionCount).toBe(0);
    expect(s.acquisitions.count).toBe(0);
    expect(payload.sources.find((src) => src.id === "sec-form4-xml")).toMatchObject({ ok: false });
  });

  it("창 안 Form 4 공시가 0건이면 0건으로 남긴다", async () => {
    __resetSecForm4CachesForTests();
    const fetchImpl = stubSecFetch({
      submissions: {
        name: "LOCKHEED MARTIN CORP",
        filings: { recent: { form: ["8-K"], filingDate: ["2026-12-01"], accessionNumber: ["0001225208-26-009500"], reportDate: [""], acceptanceDateTime: [""], primaryDocument: ["x.htm"] } },
      },
    });
    const payload = await loadSecForm4("LMT", {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: NOW,
      pauseMs: 0,
    });
    const s = payload.summary!;
    expect(s.filingsInWindow).toBe(0);
    expect(s.filingsProcessed).toBe(0);
    expect(s.transactionCount).toBe(0);
    expect(s.acquisitions.count).toBe(0);
  });
});
