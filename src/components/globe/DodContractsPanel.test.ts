import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { DodContractAward, DodContractsFeedPayload } from "@/lib/dodContracts";
import {
  DOD_CONTRACTS_GUARD_NOTE,
  loadSamGovOpportunities,
} from "@/lib/dodContracts";
import {
  DOD_CONTRACTS_PANEL_LIMIT,
  DodContractsPanelView,
  dodContractDateLabel,
  dodContractsPanelRows,
  samGovStatusText,
} from "./DodContractsPanel";

function usaAward(over: Partial<DodContractAward> = {}): DodContractAward {
  return {
    id: "usaspending-N0001926F1211-190376998:1",
    articleId: "usaspending-N0001926F1211-190376998",
    articleTitle: "USAspending.gov — N0001926F1211",
    articleUrl: "https://www.usaspending.gov/award/CONT_AWD_N0001926F1211_9700_N0001925D0018_9700",
    publishedAt: "2026-09-23T00:00:00.000Z",
    awardDate: "2026-09-23",
    component: "Department of the Navy",
    contractor: "BAE SYSTEMS INFORMATION & ELECTRONIC SYSTEMS INTEGRATION INC",
    contractorCount: 1,
    amountUsd: 336_919_000,
    amountText: "$336,919,000",
    text: "REFERENCE SECTION A, FRP-15 SUMMARY",
    systemKeywords: ["missile"],
    tickers: ["BAESY"],
    urgent: true,
    sourceKind: "usaspending",
    awardId: "N0001926F1211",
    pscCode: "1420",
    ...over,
  };
}

function warAward(over: Partial<DodContractAward> = {}): DodContractAward {
  return {
    id: "4681998:1",
    articleId: "4681998",
    articleTitle: "Contracts for Dec. 18, 2026",
    articleUrl: "https://www.war.gov/News/Contracts/Contract/Article/4681998/contracts-for-dec-18-2026/",
    publishedAt: "2026-12-18T22:00:09.000Z",
    awardDate: "2026-12-18",
    component: "ARMY",
    contractor: "Lockheed Martin Corp.",
    contractorCount: 1,
    amountUsd: 276_300_000,
    amountText: "$276,300,000",
    text: "Lockheed Martin Corp. is awarded a $276,300,000 modification for F-35 aircraft.",
    systemKeywords: ["F-35"],
    tickers: ["LMT"],
    urgent: true,
    ...over,
  };
}

function payload(over: Partial<DodContractsFeedPayload> = {}): DodContractsFeedPayload {
  return {
    ok: true,
    fetchedAt: "2026-12-24T02:00:00.000Z",
    items: [usaAward()],
    days: [],
    articleStatus: "blocked",
    sources: [],
    usaspending: {
      available: true,
      ok: true,
      count: 1,
      httpStatus: 200,
      windowDays: 180,
      windowStart: "2026-06-27",
      windowEnd: "2026-12-24",
      widened: true,
    },
    samGov: { available: false, ok: false, reason: "api_key_missing", count: 0, items: [] },
    guardNote: DOD_CONTRACTS_GUARD_NOTE,
    ...over,
  };
}

describe("국방부 탭 · 최근 DoD 조달 계약 패널", () => {
  it("최신 계약과 [원문 ↗] 링크·가드 문구·SAM.gov 비활성 상태를 한국어로 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(DodContractsPanelView, { payload: payload(), status: "ok", en: false }),
    );
    expect(html).toContain("data-dod-contracts-panel");
    expect(html).toContain('data-dod-contracts-source="usaspending"');
    expect(html).toContain("미 국방부 조달 계약 · USAspending.gov");
    expect(html).toContain("09-23");
    expect(html).toContain("Department of the Navy · BAE SYSTEMS INFORMATION &amp; ELECTRONIC SYSTEMS INTEGRATION INC");
    expect(html).toContain("$336,919,000");
    expect(html).toContain(
      'href="https://www.usaspending.gov/award/CONT_AWD_N0001926F1211_9700_N0001925D0018_9700"',
    );
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("원문 ↗");
    expect(html).toContain("BAESY");
    expect(html).toContain("동시간대 확인된 계약 공시 · 원인 단정 아님");
    expect(html).toContain("SAM.gov 입찰공고 — API 키 미설정으로 비활성");
    expect(html).toContain('data-samgov-available="0"');
  });

  it("영어 화면은 같은 내용을 영어로 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(DodContractsPanelView, {
        payload: payload({
          samGov: {
            available: true,
            ok: true,
            count: 2,
            items: [],
            windowStart: "2026-12-10",
            windowEnd: "2026-12-24",
          },
        }),
        status: "ok",
        en: true,
      }),
    );
    expect(html).toContain("U.S. DoD contracts · USAspending.gov");
    expect(html).toContain("Original ↗");
    expect(html).toContain(DOD_CONTRACTS_GUARD_NOTE.en);
    expect(html).toContain("SAM.gov solicitations 2");
    expect(html).not.toContain("원문 ↗");
  });

  it("아직 못 받았거나 실패하면 아무것도 그리지 않는다 — 계약을 지어내지 않는다", () => {
    const loading = renderToStaticMarkup(
      createElement(DodContractsPanelView, { payload: null, status: "loading", en: false }),
    );
    const failed = renderToStaticMarkup(
      createElement(DodContractsPanelView, { payload: null, status: "unavailable", en: false }),
    );
    const empty = renderToStaticMarkup(
      createElement(DodContractsPanelView, { payload: payload({ items: [] }), status: "ok", en: false }),
    );
    expect(loading).toBe("");
    expect(failed).toBe("");
    expect(empty).toBe("");
  });

  it("USAspending 계약이 없으면 war.gov 계약 항목을 대신 세운다", () => {
    const out = dodContractsPanelRows([warAward()]);
    expect(out.source).toBe("war.gov");
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]!.articleUrl).toContain("war.gov");
  });

  it("USAspending 계약은 최신 기준일 순, 같은 날은 금액 큰 순으로 최대 6건만 세운다", () => {
    const rows = [
      usaAward({ id: "old", awardDate: "2026-07-15", amountUsd: 4_000_000_000, amountText: "$4,000,000,000" }),
      usaAward({ id: "new-small", awardDate: "2026-09-23", amountUsd: 100_000_000, amountText: "$100,000,000" }),
      usaAward({ id: "new-big", awardDate: "2026-09-23", amountUsd: 336_919_000, amountText: "$336,919,000" }),
      ...Array.from({ length: 8 }, (_, i) => usaAward({ id: `mid-${i}`, awardDate: `2026-08-${String(10 + i).padStart(2, "0")}` })),
    ];
    const out = dodContractsPanelRows(rows);
    expect(out.source).toBe("usaspending");
    expect(out.rows).toHaveLength(DOD_CONTRACTS_PANEL_LIMIT);
    expect(out.rows.slice(0, 2).map((r) => r.id)).toEqual(["new-big", "new-small"]);
    expect(out.rows.every((r, i, arr) => i === 0 || arr[i - 1]!.awardDate >= r.awardDate)).toBe(true);
  });

  it("날짜 라벨과 SAM.gov 상태 문구", () => {
    expect(dodContractDateLabel(usaAward())).toBe("09-23");
    expect(samGovStatusText({ available: false, ok: false, reason: "api_key_missing", count: 0, items: [] }, false)).toBe(
      "SAM.gov 입찰공고 — API 키 미설정으로 비활성",
    );
    expect(samGovStatusText({ available: true, ok: false, reason: "http_error", count: 0, items: [] }, false)).toBe(
      "SAM.gov 입찰공고 — 미확인",
    );
    expect(samGovStatusText({ available: true, ok: true, count: 3, items: [] }, true)).toBe("SAM.gov solicitations 3");
  });

  it("국방부 탭이 패널을 그대로 싣는다 (하단 시그널 서랍으로 이관)", () => {
    const desk = readFileSync(new URL("./desk/SignalDrawerSections.tsx", import.meta.url), "utf8");
    expect(desk).toContain("import { DodContractsPanel } from \"@/components/globe/DodContractsPanel\"");
    expect(desk).toContain("<DodContractsPanel en={en} />");
    // API 키가 없는 환경의 상태는 lib가 정직하게 이유를 돌려준다
    expect(loadSamGovOpportunities).toBeTypeOf("function");
  });
});
