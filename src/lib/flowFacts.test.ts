import { describe, expect, it } from "vitest";
import {
  FLOW_FACT_DISCLAIMER,
  FLOW_ASSET_MARKETS,
  buildFlowFactView,
  containsFlowAdviceWording,
  cotZoneLabel,
  flowAssetMarketForSymbol,
  flowFactAssetKind,
  flowProxyNoteForSymbol,
  formatShareCount,
  formatUsdCompact,
  formatUsdExact,
  type FlowFactView,
} from "./flowFacts";
import type { CftcCotPayload, CotMarket, CotPosition, CotZone } from "@/lib/cftcCot";
import { buildVolFuturesContrast } from "@/lib/marketVolFuturesContrast";
import type { SecForm4Payload, SecForm4Transaction } from "@/lib/secForm4";
import type { StockTickerItem } from "@/lib/stockTickers";

const NOW = Date.parse("2026-12-20T09:49:00Z");

function position(overrides: Partial<CotPosition> = {}): CotPosition {
  return {
    long: 250_000,
    short: 150_000,
    net: 100_000,
    weeklyChange: 12_500,
    percentile: 92.4,
    sampleSize: 260,
    zone: "long-extreme",
    history: [1, 2, 3],
    reportDate: "2026-12-15",
    ...overrides,
  };
}

function market(
  id: CotMarket["id"],
  nameKo: string,
  nameEn: string,
  overrides: { nonCommercial?: Partial<CotPosition>; leveraged?: Partial<CotPosition> | null } = {},
): CotMarket {
  return {
    id,
    code: "000000",
    nameKo,
    nameEn,
    reportDate: "2026-12-15",
    openInterest: 1_500_000,
    nonCommercial: position(overrides.nonCommercial),
    leveraged:
      overrides.leveraged === null
        ? null
        : overrides.leveraged
          ? position({ percentile: 61.5, zone: "neutral", ...overrides.leveraged })
          : position({ percentile: 61.5, zone: "neutral" }),
  };
}

function cotPayload(overrides: Partial<CftcCotPayload> = {}): CftcCotPayload {
  return {
    ok: true,
    fetchedAt: "2026-12-20T00:00:00.000Z",
    reportDate: "2026-12-15",
    windowWeeks: 260,
    markets: [
      market("wti", "WTI 원유", "WTI Crude"),
      market("gold", "금", "Gold"),
      market("copper", "구리", "Copper"),
      market("ust10y", "미 10년 국채", "UST 10Y Note", { leveraged: null }),
      market("jpy", "일본 엔", "Japanese Yen", { leveraged: null }),
      market("spx", "S&P 500 E-mini", "S&P 500 E-mini", { leveraged: null }),
    ],
    sources: [
      { id: "cftc-legacy", ok: true, count: 1560 },
      { id: "cftc-disaggregated", ok: true, count: 780 },
    ],
    notes: [],
    ...overrides,
  };
}

function ticker(symbol: string, changePercent: number | null): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price: 100,
    changePercent,
    changeBasis: "prev-day",
    asOf: "2026-12-18",
    sparkline: [],
  };
}

const TICKERS: StockTickerItem[] = [
  ticker("^OVX", 6.4),
  ticker("CL=F", 0.3),
  ticker("BZ=F", -0.1),
  ticker("^GVZ", 1.2),
  ticker("GC=F", 0.2),
  ticker("^VIX", -1.4),
  ticker("ES=F", 0.4),
  ticker("NQ=F", 0.5),
];

function volModel(tickers: StockTickerItem[] = TICKERS) {
  return buildVolFuturesContrast(tickers, { now: NOW });
}

function txn(overrides: Partial<SecForm4Transaction> = {}): SecForm4Transaction {
  return {
    accessionNumber: "0001225208-26-009522",
    form: "4",
    filingDate: "2026-12-08",
    ownerCik: "0001218672",
    ownerName: "TAICLET JAMES D JR",
    securityTitle: "Common Stock",
    transactionDate: "2026-12-04",
    code: "P",
    acquiredDisposed: "A",
    shares: 1000,
    pricePerShare: 500,
    amountUsd: 500_000,
    derivative: false,
    ...overrides,
  };
}

function secForm4Payload(overrides: Partial<SecForm4Payload> = {}): SecForm4Payload {
  return {
    ok: true,
    supported: true,
    ticker: "LMT",
    cik: "0000936468",
    companyName: "LOCKHEED MARTIN CORP",
    fetchedAt: "2026-12-20T00:00:00.000Z",
    sources: [
      { id: "sec-submissions", ok: true, count: 2 },
      { id: "sec-form4-xml", ok: true, count: 2 },
    ],
    summary: {
      windowDays: 90,
      fromDate: "2026-09-22",
      toDate: "2026-12-21",
      filingsInWindow: 2,
      filingsProcessed: 2,
      filingsTruncated: 0,
      filingsFailed: 0,
      filingsWithTransactions: 2,
      insiderCount: 1,
      transactionCount: 4,
      acquisitions: { count: 1, shares: 1000, amountUsd: 500_000, unpricedCount: 0 },
      dispositions: { count: 2, shares: 300, amountUsd: 154_000, unpricedCount: 0 },
      otherCount: 1,
      otherCodes: [{ code: "M", count: 1 }],
      tenB5OneFilings: 1,
      recentTransactions: [
        txn(),
        txn({ code: "S", acquiredDisposed: "D", shares: 200, pricePerShare: 510, amountUsd: 102_000, transactionDate: "2026-12-03" }),
      ],
    },
    ...overrides,
  };
}

function allStrings(view: FlowFactView): string[] {
  const out: string[] = [view.title.ko, view.title.en, view.disclaimer.ko, view.disclaimer.en];
  if (view.assetLabel) out.push(view.assetLabel.ko, view.assetLabel.en);
  if (view.note) out.push(view.note.ko, view.note.en);
  for (const row of view.rows) {
    out.push(row.label.ko, row.label.en, row.value.ko, row.value.en);
    if (row.detail) out.push(row.detail.ko, row.detail.en);
  }
  return out;
}

describe("자산 → 수급 자료 대응", () => {
  it("선물·지수·환율 심볼을 CFTC COT 계약과 변동성 축에 잇는다", () => {
    expect(flowAssetMarketForSymbol("CL=F")?.cotMarketId).toBe("wti");
    expect(flowAssetMarketForSymbol("BZ=F")?.cotMarketId).toBe("wti");
    expect(flowAssetMarketForSymbol("BZ=F")?.volAxisId).toBe("oil");
    expect(flowAssetMarketForSymbol("GC=F")).toMatchObject({ cotMarketId: "gold", volAxisId: "gold" });
    expect(flowAssetMarketForSymbol("HG=F")).toMatchObject({ cotMarketId: "copper", volAxisId: null });
    expect(flowAssetMarketForSymbol("^TNX")).toMatchObject({ cotMarketId: "ust10y", volAxisId: null });
    expect(flowAssetMarketForSymbol("JPY=X")).toMatchObject({ cotMarketId: "jpy", volAxisId: null });
    expect(flowAssetMarketForSymbol("ES=F")).toMatchObject({ cotMarketId: "spx", volAxisId: "index" });
    expect(flowAssetMarketForSymbol("^GSPC")).toMatchObject({ cotMarketId: "spx", volAxisId: "index" });
    expect(flowAssetMarketForSymbol("LMT")).toBeNull();
    expect(flowAssetMarketForSymbol("")).toBeNull();
  });

  it("자산 종류를 미국 개별주·시장 자료·해당 없음으로 가른다", () => {
    expect(flowFactAssetKind("CL=F")).toBe("market");
    expect(flowFactAssetKind("LMT")).toBe("us-equity");
    expect(flowFactAssetKind("NVDA")).toBe("us-equity");
    expect(flowFactAssetKind("TTF")).toBe("none");
    expect(flowFactAssetKind("SPY")).toBe("none"); // ETF는 Form 4·COT 대상이 아니다
  });

  it("브렌트 자산에는 WTI COT를 대조로 싣는다는 주석을 붙인다", () => {
    expect(flowProxyNoteForSymbol("BZ=F")?.ko).toContain("WTI");
    expect(flowProxyNoteForSymbol("CL=F")).toBeNull();
    expect(flowProxyNoteForSymbol("GC=F")).toBeNull();
  });
});

describe("표기 도우미", () => {
  it("금액·주식 수를 터미널 표기로 바꾼다", () => {
    expect(formatUsdCompact(500_000)).toBe("$500.0K");
    expect(formatUsdCompact(1_250_000)).toBe("$1.25M");
    expect(formatUsdCompact(999)).toBe("$999");
    expect(formatUsdExact(500_000)).toBe("$500,000");
    expect(formatUsdExact(1234567)).toBe("$1,234,567");
    expect(formatShareCount(1500)).toBe("1,500");
    expect(formatShareCount(250.5)).toBe("250.5");
  });

  it("COT 구간 이름에 금지어가 없다", () => {
    const zones: CotZone[] = ["long-extreme", "short-extreme", "long-stretch", "short-stretch", "neutral"];
    for (const zone of zones) {
      expect(containsFlowAdviceWording(cotZoneLabel(zone, "ko")), zone).toBe(false);
      expect(containsFlowAdviceWording(cotZoneLabel(zone, "en")), zone).toBe(false);
    }
    expect(cotZoneLabel("long-extreme", "ko")).toContain("롱 극단");
    expect(cotZoneLabel("short-stretch", "en")).toContain("short stretched");
  });
});

describe("buildFlowFactView — 원자재·지수·환율", () => {
  it("원유(CL=F): COT 비상업 순포지션 백분위 + 관리형 머니 + 옵션 변동성·선물 괴리를 한 카드에 놓는다", () => {
    const view = buildFlowFactView({
      symbol: "CL=F",
      now: NOW,
      cot: cotPayload(),
      volModel: volModel(),
      secForm4: null,
    });
    expect(view.kind).toBe("market");
    expect(view.asOf).toBe("2026-12-18");
    expect(view.disclaimer.ko).toBe("참고용 관측·실측 팩트 — 투자 권유나 매매 의견이 아닙니다.");

    const cotRow = view.rows.find((row) => row.id === "cot-noncommercial")!;
    expect(cotRow.state).toBe("observed");
    expect(cotRow.value.ko).toContain("92.4%ile");
    expect(cotRow.value.ko).toContain("비상업 롱 극단");
    expect(cotRow.detail?.ko).toContain("롱 250,000");
    expect(cotRow.detail?.ko).toContain("숏 150,000");
    expect(cotRow.detail?.ko).toContain("순 100,000계약");
    expect(cotRow.detail?.ko).toContain("전주 대비 +12,500");
    expect(cotRow.detail?.ko).toContain("표본 260주");
    expect(cotRow.detail?.ko).toContain("보고일 2026-12-15");
    expect(cotRow.asOf).toBe("2026-12-15");

    const levRow = view.rows.find((row) => row.id === "cot-leveraged")!;
    expect(levRow.value.ko).toContain("61.5%ile");

    const volRow = view.rows.find((row) => row.id === "volfut-contrast")!;
    expect(volRow.state).toBe("observed");
    expect(volRow.value.ko).toContain("옵션 변동성 선행 · 선물 보합");
    expect(volRow.value.ko).toContain("괴리 +6.3%p");
    expect(volRow.detail?.ko).toContain("^OVX +6.4%");
    expect(volRow.detail?.ko).toContain("CL=F +0.3%");
    expect(volRow.asOf).toBe("2026-12-18");
  });

  it("영어 뷰도 같은 값으로 만들고 금지어가 0건이다", () => {
    const view = buildFlowFactView({
      symbol: "CL=F",
      now: NOW,
      cot: cotPayload(),
      volModel: volModel(),
      secForm4: null,
    });
    for (const text of allStrings(view)) {
      expect(containsFlowAdviceWording(text), text).toBe(false);
    }
    const cotRow = view.rows.find((row) => row.id === "cot-noncommercial")!;
    expect(cotRow.value.en).toContain("Non-commercial long extreme");
    const volRow = view.rows.find((row) => row.id === "volfut-contrast")!;
    expect(volRow.value.en).toContain("Options volatility leads");
  });

  it("구리(HG=F): 변동성 축이 없어 COT만 싣고, 관리형 머니가 없는 계약은 해당 자료 없음으로 둔다", () => {
    const view = buildFlowFactView({
      symbol: "HG=F",
      now: NOW,
      cot: cotPayload(),
      volModel: volModel(),
      secForm4: null,
    });
    expect(view.rows.some((row) => row.id.startsWith("volfut"))).toBe(false);
    const lev = view.rows.find((row) => row.id === "cot-leveraged")!;
    expect(lev.state).toBe("observed");

    const noLev = buildFlowFactView({
      symbol: "^TNX",
      now: NOW,
      cot: cotPayload({
        markets: [market("ust10y", "미 10년 국채", "UST 10Y Note", { leveraged: null })],
      }),
      volModel: volModel(),
      secForm4: null,
    });
    const missing = noLev.rows.find((row) => row.id === "cot-leveraged-none")!;
    expect(missing.state).toBe("none");
    expect(missing.value.ko).toBe("해당 자료 없음");
  });

  it("COT 응답이 없으면 미확인으로 두고 값을 지어내지 않는다", () => {
    const view = buildFlowFactView({
      symbol: "CL=F",
      now: NOW,
      cot: null,
      volModel: null,
      secForm4: null,
    });
    for (const row of view.rows) {
      expect(row.state).toBe("unavailable");
      expect(row.value.ko).toContain("미확인");
    }
    const strings = allStrings(view).join("\n");
    expect(strings).not.toContain("92.4");
    expect(strings).not.toContain("$");
  });

  it("COT 원천 실패(ok:false)는 「미확인 — 원천 실패」다", () => {
    const view = buildFlowFactView({
      symbol: "GC=F",
      now: NOW,
      cot: cotPayload({ ok: false, markets: [] }),
      volModel: volModel(),
      secForm4: null,
    });
    const cotRow = view.rows.find((row) => row.id === "cot-missing")!;
    expect(cotRow.state).toBe("unavailable");
    expect(cotRow.value.ko).toBe("미확인 — 원천 실패");
  });

  it("응답에 해당 COT 계약이 없으면 「해당 자료 없음」이다", () => {
    const view = buildFlowFactView({
      symbol: "GC=F",
      now: NOW,
      cot: cotPayload({ markets: [market("wti", "WTI 원유", "WTI Crude")] }),
      volModel: null,
      secForm4: null,
    });
    const cotRow = view.rows.find((row) => row.id === "cot-none")!;
    expect(cotRow.state).toBe("none");
    expect(cotRow.value.ko).toBe("해당 자료 없음");
  });

  it("시세가 없어 변동성 축을 판정하지 못하면 「자료 없음 · 미확인」이다", () => {
    const view = buildFlowFactView({
      symbol: "CL=F",
      now: NOW,
      cot: cotPayload(),
      volModel: volModel([]),
      secForm4: null,
    });
    const volRow = view.rows.find((row) => row.id === "volfut-unknown")!;
    expect(volRow.state).toBe("unavailable");
    expect(volRow.value.ko).toContain("자료 없음 · 미확인");
    expect(volRow.value.ko).toContain("변동성 지수 시세 없음");
  });

  it("브렌트(BZ=F)에는 WTI 대조 주석이 붙는다", () => {
    const view = buildFlowFactView({
      symbol: "BZ=F",
      now: NOW,
      cot: cotPayload(),
      volModel: volModel(),
      secForm4: null,
    });
    expect(view.note?.ko).toContain("WTI");
    expect(view.rows.find((row) => row.id === "cot-noncommercial")?.value.ko).toContain("WTI");
  });
});

describe("buildFlowFactView — 미국 개별주(SEC Form 4)", () => {
  it("장내 취득·장내 처분 건수·금액과 그 외 코드를 요약한다", () => {
    const view = buildFlowFactView({
      symbol: "LMT",
      now: NOW,
      cot: null,
      volModel: null,
      secForm4: secForm4Payload(),
    });
    expect(view.kind).toBe("us-equity");
    expect(view.asOf).toBe("2026-12-21");

    const filings = view.rows.find((row) => row.id === "sec-form4-filings")!;
    expect(filings.value.ko).toBe("2건 · 내부자 1명");
    expect(filings.detail?.ko).toContain("2026-09-22 ~ 2026-12-21");
    expect(filings.detail?.ko).toContain("10b5-1 사전 계획 표시 1건");
    expect(filings.sourceUrl).toContain("CIK=0000936468");

    const acquire = view.rows.find((row) => row.id === "sec-form4-acquire")!;
    expect(acquire.state).toBe("observed");
    expect(acquire.value.ko).toBe("1건 · $500.0K · 1,000주");
    expect(acquire.detail?.ko).toBe("금액 합계 $500,000");

    const dispose = view.rows.find((row) => row.id === "sec-form4-dispose")!;
    expect(dispose.value.ko).toBe("2건 · $154.0K · 300주");
    expect(dispose.detail?.ko).toBe("금액 합계 $154,000");

    const other = view.rows.find((row) => row.id === "sec-form4-other")!;
    expect(other.value.ko).toBe("1건");
    expect(other.detail?.ko).toBe("코드별: M 1");

    const recent = view.rows.find((row) => row.id === "sec-form4-recent")!;
    expect(recent.value.ko).toBe("2건 (전체 4건 중 최근)");
    expect(recent.detail?.ko).toContain("2026-12-04 · P · TAICLET JAMES D JR · 1,000주 · $500,000");

    for (const text of allStrings(view)) {
      expect(containsFlowAdviceWording(text), text).toBe(false);
    }
  });

  it("0건은 0건으로 적고, 단가 미기재 건은 금액에서 뺀다", () => {
    const payload = secForm4Payload();
    payload.summary = {
      ...payload.summary!,
      filingsInWindow: 1,
      filingsProcessed: 1,
      insiderCount: 1,
      transactionCount: 1,
      acquisitions: { count: 0, shares: 0, amountUsd: 0, unpricedCount: 0 },
      dispositions: { count: 1, shares: 100, amountUsd: 0, unpricedCount: 1 },
      otherCount: 0,
      otherCodes: [],
      recentTransactions: [],
    };
    const view = buildFlowFactView({
      symbol: "LMT",
      now: NOW,
      cot: null,
      volModel: null,
      secForm4: payload,
    });
    const acquire = view.rows.find((row) => row.id === "sec-form4-acquire")!;
    expect(acquire.state).toBe("zero");
    expect(acquire.value.ko).toBe("0건");
    expect(acquire.detail).toBeNull();

    const dispose = view.rows.find((row) => row.id === "sec-form4-dispose")!;
    expect(dispose.state).toBe("observed");
    expect(dispose.value.ko).toBe("1건 · 100주 · 금액 미기재");
    expect(dispose.detail?.ko).toContain("단가 미기재 1건은 금액 합계에서 제외");

    const other = view.rows.find((row) => row.id === "sec-form4-other")!;
    expect(other.state).toBe("zero");
    expect(other.value.ko).toBe("0건");
    expect(view.rows.some((row) => row.id === "sec-form4-recent")).toBe(false);
  });

  it("90일 Form 4 공시가 0건이면 「0건 — 공시 없음」이고 내부자 변동 없음으로 읽지 말라고 적는다", () => {
    const payload = secForm4Payload();
    payload.summary = {
      ...payload.summary!,
      filingsInWindow: 0,
      filingsProcessed: 0,
      insiderCount: 0,
      transactionCount: 0,
      acquisitions: { count: 0, shares: 0, amountUsd: 0, unpricedCount: 0 },
      dispositions: { count: 0, shares: 0, amountUsd: 0, unpricedCount: 0 },
      otherCount: 0,
      otherCodes: [],
      tenB5OneFilings: 0,
      recentTransactions: [],
    };
    const view = buildFlowFactView({ symbol: "LMT", now: NOW, cot: null, volModel: null, secForm4: payload });
    const filings = view.rows.find((row) => row.id === "sec-form4-filings")!;
    expect(filings.state).toBe("zero");
    expect(filings.value.ko).toBe("0건 — 공시 없음");
    expect(filings.detail?.ko).toContain("공시 0건은 내부자 변동이 없었다는 뜻이 아닙니다");
  });

  it("집계 상한을 넘은 공시는 「일부만 집계」로 밝힌다", () => {
    const payload = secForm4Payload();
    payload.summary = { ...payload.summary!, filingsInWindow: 16, filingsProcessed: 16, filingsTruncated: 4 };
    const view = buildFlowFactView({ symbol: "LMT", now: NOW, cot: null, volModel: null, secForm4: payload });
    const filings = view.rows.find((row) => row.id === "sec-form4-filings")!;
    expect(filings.detail?.ko).toContain("이전 공시 4건은 반영하지 못했습니다 — 일부만 집계");
  });

  it("응답 없음·원천 실패는 미확인, 지원하지 않는 종목은 해당 자료 없음이다", () => {
    const missing = buildFlowFactView({ symbol: "LMT", now: NOW, cot: null, volModel: null, secForm4: null });
    expect(missing.rows[0]).toMatchObject({ id: "sec-form4-missing", state: "unavailable" });
    expect(missing.rows[0]!.value.ko).toContain("미확인");

    const failed = buildFlowFactView({
      symbol: "LMT",
      now: NOW,
      cot: null,
      volModel: null,
      secForm4: secForm4Payload({ ok: false, supported: false, summary: null, error: "http_503" }),
    });
    expect(failed.rows[0]!.state).toBe("unavailable");
    expect(failed.rows[0]!.detail?.ko).toContain("http_503");

    const unsupported = buildFlowFactView({
      symbol: "XYZ",
      now: NOW,
      cot: null,
      volModel: null,
      secForm4: secForm4Payload({ supported: false, summary: null, reason: "not_listed_equity" }),
    });
    expect(unsupported.rows[0]!.state).toBe("none");
    expect(unsupported.rows[0]!.value.ko).toBe("해당 자료 없음");
  });
});

describe("buildFlowFactView — 해당 자료 없음·고지·금지어", () => {
  it("대응 자료가 없는 자산은 요청 없이 「해당 자료 없음」이다", () => {
    const view = buildFlowFactView({
      symbol: "TTF",
      now: NOW,
      cot: cotPayload(),
      volModel: volModel(),
      secForm4: secForm4Payload(),
    });
    expect(view.kind).toBe("none");
    expect(view.rows).toHaveLength(1);
    expect(view.rows[0]!.state).toBe("none");
    expect(view.rows[0]!.value.ko).toBe("해당 자료 없음");
  });

  it("모든 시나리오의 한국어·영어 문구에 금지어가 0건이고 고지는 위아래에 같은 문구다", () => {
    expect(FLOW_FACT_DISCLAIMER.ko).toBe("참고용 관측·실측 팩트 — 투자 권유나 매매 의견이 아닙니다.");
    const views: FlowFactView[] = [
      buildFlowFactView({ symbol: "CL=F", now: NOW, cot: cotPayload(), volModel: volModel(), secForm4: null }),
      buildFlowFactView({ symbol: "GC=F", now: NOW, cot: null, volModel: null, secForm4: null }),
      buildFlowFactView({ symbol: "LMT", now: NOW, cot: null, volModel: null, secForm4: secForm4Payload() }),
      buildFlowFactView({ symbol: "LMT", now: NOW, cot: null, volModel: null, secForm4: null }),
      buildFlowFactView({ symbol: "TTF", now: NOW, cot: null, volModel: null, secForm4: null }),
    ];
    for (const view of views) {
      for (const text of allStrings(view)) {
        expect(containsFlowAdviceWording(text), text).toBe(false);
      }
    }
    expect(FLOW_ASSET_MARKETS.length).toBeGreaterThanOrEqual(6);
  });

  it("금지어 검사기는 투자 의견 단어를 실제로 잡는다", () => {
    expect(containsFlowAdviceWording("지금 매수하세요")).toBe(true);
    expect(containsFlowAdviceWording("strong buy")).toBe(true);
    expect(containsFlowAdviceWording("목표주가 상향")).toBe(true);
    expect(containsFlowAdviceWording("참고용 관측·실측 팩트 — 투자 권유나 매매 의견이 아닙니다.")).toBe(false);
  });
});
