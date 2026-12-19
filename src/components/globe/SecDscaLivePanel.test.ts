import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SecDscaLivePanel, type FilingFilter } from "./SecDscaLivePanel";
import type { SecFeedState, DscaFeedState } from "@/components/globe/hooks/useSecDscaLive";
import type { SecFilingsFeedPayload, SecFilingItem } from "@/lib/secFilings";
import type { DscaFmsFeedPayload, DscaFmsItem } from "@/lib/dscaFms";

/** React SSR은 이웃한 텍스트 노드 사이에 <!-- -->를 넣는다 — 문구를 찾을 때는 걷어 낸다 */
function render(
  lang: "ko" | "en",
  sec: SecFeedState,
  dsca: DscaFeedState,
  initialFilter: FilingFilter = "all",
): string {
  return renderToStaticMarkup(
    createElement(SecDscaLivePanel, { lang, sec, dsca, initialFilter }),
  ).replace(/<!--\s*-->/g, "");
}

const SEC_ITEM: SecFilingItem = {
  id: "0001628280-26-066780",
  ticker: "LMT",
  company: "Lockheed Martin",
  sector: "defense",
  form: "8-K",
  filingDate: "2026-10-22",
  reportDate: "2026-10-22",
  acceptanceDateTime: "2026-10-22T16:05:00.000Z",
  accessionNumber: "0001628280-26-066780",
  items: ["2.02", "9.01"],
  primaryDocument: "lmt-20261022.htm",
  documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/lmt-20261022.htm",
  filingIndexUrl:
    "https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/0001628280-26-066780-index.htm",
};

const SEC_PAYLOAD: SecFilingsFeedPayload = {
  ok: true,
  fetchedAt: "2026-12-19T02:00:00.000Z",
  items: [SEC_ITEM],
  sources: [{ ticker: "LMT", ok: true, count: 1 }],
};

const DSCA_ITEM: DscaFmsItem = {
  id: "2026-23656",
  documentNumber: "2026-23656",
  transmittalNo: "26-103",
  kind: "proposed",
  purchaser: "Government of Australia",
  country: "Australia",
  title: "Australia--Tomahawk Capability Development",
  system: "Tomahawk Capability Development",
  valueUsd: 300_000_000,
  valueText: "$300 million",
  congressNotified: "October 8, 2026",
  summary: "",
  publishedDate: "2026-11-20",
  sourceUrl:
    "https://www.federalregister.gov/documents/2026/11/20/2026-23656/arms-sales-notification",
};

const DSCA_PAYLOAD: DscaFmsFeedPayload = {
  ok: true,
  fetchedAt: "2026-12-19T02:00:00.000Z",
  items: [DSCA_ITEM],
  sources: [
    {
      id: "dsca-direct",
      name: "DSCA Major Arms Sales (direct)",
      ok: false,
      httpStatus: 403,
      count: 0,
      note: "blocked or unavailable from this server",
    },
    { id: "federal-register", name: "Federal Register — DSCA arms sales notices", ok: true, count: 1 },
  ],
};

const loadingSec: SecFeedState = { kind: "loading" };
const loadingDsca: DscaFeedState = { kind: "loading" };
const errorSec: SecFeedState = { kind: "error" };
const errorDsca: DscaFeedState = { kind: "error" };
const okSec: SecFeedState = { kind: "ok", payload: SEC_PAYLOAD };
const okDsca: DscaFeedState = { kind: "ok", payload: DSCA_PAYLOAD };

describe("SecDscaLivePanel", () => {
  it("처음에는 두 줄기 모두 확인 중으로 그린다", () => {
    const html = render("ko", loadingSec, loadingDsca);
    expect(html).toContain("긴급 공시 · 무기수출 공고");
    expect(html).toContain("미 상장사 긴급공시를 확인하는 중…");
    expect(html).toContain("미 해외 무기수출 공고를 확인하는 중…");
    expect(html).toContain("data-sec-dsca-panel");
    // 생짜 약어는 화면에 남기지 않는다
    expect(html).not.toContain("SEC 8-K");
    expect(html).not.toContain("DSCA FMS");
  });

  it("실패하면 추측하지 않고 비워 둔다는 문구를 보여 준다", () => {
    const html = render("ko", errorSec, errorDsca);
    expect(html).toContain("data-sec-filings-unverified");
    expect(html).toContain("지금은 미 상장사 긴급공시를 확인할 수 없습니다. 추측해서 채우지 않고 비워 둡니다.");
    expect(html).toContain("data-dsca-fms-unverified");
    expect(html).toContain("지금은 미 해외 무기수출 공고를 확인할 수 없습니다. 추측해서 채우지 않고 비워 둡니다.");
  });

  it("빈 응답이면 없다고 적는다", () => {
    const html = render(
      "ko",
      { kind: "ok", payload: { ...SEC_PAYLOAD, items: [] } },
      { kind: "ok", payload: { ...DSCA_PAYLOAD, items: [] } },
    );
    expect(html).toContain("data-sec-filings-empty");
    expect(html).toContain("data-dsca-fms-empty");
  });

  it("SEC 공시 행에 form·티커·항목·날짜·EDGAR 원문 링크를 그린다", () => {
    const html = render("ko", okSec, okDsca);
    expect(html).toContain('data-sec-filing-id="0001628280-26-066780"');
    expect(html).toContain('data-sec-ticker="LMT"');
    expect(html).toContain('data-sec-form="8-K"');
    expect(html).toContain(">8-K<");
    expect(html).toContain(">LMT<");
    expect(html).toContain("Lockheed Martin");
    expect(html).toContain('data-sec-item="2.02"');
    expect(html).toMatch(/>2\.02<\/span> 실적/);
    expect(html).toContain('data-sec-item="9.01"');
    expect(html).toContain("재무·첨부");
    expect(html).toContain("2026-10-22");
    expect(html).toContain("사건일 ");
    expect(html).toContain("0001628280-26-066780");
    // 줄을 누르면 외부로 튕기지 않고 A4 원문 창(openFilingA4)이 먼저 열린다
    expect(html).toContain("data-sec-open-a4");
    expect(html).toContain("A4 원문 ↗");
    expect(html).not.toContain(`href="${SEC_ITEM.documentUrl}"`);
    expect(html).toContain("공시 1 · 무기수출 1");
    expect(html).toContain("미 상장사 긴급공시");
    expect(html).toContain("title=\"8-K 긴급공시 양식\"");
  });

  it("DSCA 행에 나라·유형·무기·금액·전달번호·의회 통보일·연방관보 링크를 그린다", () => {
    const html = render("ko", okSec, okDsca);
    expect(html).toContain('data-dsca-document="2026-23656"');
    expect(html).toContain('data-dsca-kind="proposed"');
    expect(html).toContain("수출 제안");
    expect(html).toContain("title=\"36(b)(1) 무기수출 제안\"");
    expect(html).toContain("미 해외 무기수출 공고");
    expect(html).toContain("Australia");
    expect(html).toContain("Tomahawk Capability Development");
    expect(html).toContain("$300M");
    expect(html).toContain('title="$300 million"');
    expect(html).toContain("게재 ");
    expect(html).toContain("2026-11-20");
    expect(html).toContain("의회 통보 ");
    expect(html).toContain("October 8, 2026");
    expect(html).toMatch(/전달번호 <span[^>]*>26-103<\/span>/);
    expect(html).toContain("data-dsca-open-a4");
    expect(html).toContain("A4 원문 ↗");
    expect(html).not.toContain(`href="${DSCA_ITEM.sourceUrl}"`);
    expect(html).toContain("data-dsca-direct-blocked");
    expect(html).toContain("HTTP 403");
  });

  it("영어 화면에는 영어 이름표와 문구를 쓴다", () => {
    const html = render("en", okSec, okDsca);
    expect(html).toContain("Corporate Filings · Arms Sales");
    expect(html).toContain("US corporate filings");
    expect(html).toContain("US arms sales notices");
    expect(html).toContain("Sale proposal");
    expect(html).toContain("US Corporate Filings");
    expect(html).toContain("US Arms Sales Notices");
    expect(html).toContain("Results");
    expect(html).toContain("A4 source ↗");
    expect(html).toContain("Congress ");
    expect(html).toMatch(/Transmittal <span[^>]*>26-103<\/span>/);
    expect(html).not.toContain("SEC 8-K");
    expect(html).not.toContain("DSCA FMS");
  });

  it("「전체 | 미 상장사 긴급공시 | 미 해외 무기수출 공고」 필터 칩을 그린다", () => {
    const html = render("ko", okSec, okDsca);
    expect(html).toContain("data-sec-dsca-filters");
    expect(html).toContain('data-sec-dsca-filter="all"');
    expect(html).toContain('data-sec-dsca-filter="sec"');
    expect(html).toContain('data-sec-dsca-filter="dsca"');
    expect(html).toContain("전체");
    expect(html).toContain("미 상장사 긴급공시");
    expect(html).toContain("미 해외 무기수출 공고");
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("data-sec-filings-section");
    expect(html).toContain("data-dsca-fms-section");
  });

  it("SEC 8-K 필터는 DSCA 줄기를 숨기고, DSCA FMS 필터는 SEC 줄기를 숨긴다", () => {
    const secOnly = render("ko", okSec, okDsca, "sec");
    expect(secOnly).toContain("data-sec-filings-section");
    expect(secOnly).not.toContain("data-dsca-fms-section");
    expect(secOnly).not.toContain("data-dsca-direct-blocked");
    expect(secOnly).toMatch(/data-sec-dsca-filter="sec"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-sec-dsca-filter="sec"/);

    const dscaOnly = render("ko", okSec, okDsca, "dsca");
    expect(dscaOnly).not.toContain("data-sec-filings-section");
    expect(dscaOnly).toContain("data-dsca-fms-section");
    expect(dscaOnly).toContain("data-dsca-direct-blocked");
  });

  it("일부 회사가 실패하면 응답 없는 티커를 적는다", () => {
    const html = render(
      "ko",
      {
        kind: "ok",
        payload: {
          ...SEC_PAYLOAD,
          sources: [
            { ticker: "LMT", ok: true, count: 1 },
            { ticker: "INTC", ok: false, count: 0, error: "http_429" },
          ],
        },
      },
      okDsca,
    );
    expect(html).toContain("data-sec-filings-partial");
    expect(html).toContain("응답 없음: ");
    expect(html).toContain("INTC");
  });

  it("기술 민감도 행은 제목 대신 통보 종류를 보여 주고 금액이 없으면 —로 둔다", () => {
    const html = render(
      "ko",
      okSec,
      {
        kind: "ok",
        payload: {
          ...DSCA_PAYLOAD,
          sources: [{ id: "federal-register", name: "Federal Register", ok: true, count: 1 }],
          items: [
            {
              ...DSCA_ITEM,
              id: "2026-23639",
              documentNumber: "2026-23639",
              transmittalNo: "26-1J",
              kind: "sensitivity",
              country: "Korea",
              purchaser: "Republic of Korea",
              title: "",
              system: "",
              valueUsd: null,
              valueText: "",
              congressNotified: "",
              summary: "On July 29, 2019, Congress was notified of the possible sale.",
            },
          ],
        },
      },
    );
    expect(html).toContain("기술 민감도");
    expect(html).toContain("기술 민감도 강화 보고");
    expect(html).toContain("Korea");
    expect(html).toContain("On July 29, 2019, Congress was notified of the possible sale.");
    expect(html).toMatch(/전달번호 <span[^>]*>26-1J<\/span>/);
    expect(html).not.toContain("data-dsca-direct-blocked");
    // 금액 못 읽음 → — (지어내지 않는다)
    expect(html).toMatch(/>—</);
  });

  it("6-K처럼 항목 코드가 없으면 첨부 공시라고 적는다", () => {
    const html = render(
      "ko",
      {
        kind: "ok",
        payload: {
          ...SEC_PAYLOAD,
          items: [{ ...SEC_ITEM, ticker: "TSM", company: "TSMC", form: "6-K", items: [], id: "0001046179-26-000878" }],
        },
      },
      okDsca,
    );
    expect(html).toContain("6-K 첨부 공시");
    expect(html).toContain(">TSM<");
  });
});
