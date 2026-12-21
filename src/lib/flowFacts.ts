/**
 * 수급·포지션 팩트 — 투자 의견(매수·매도 추천)을 대신하지 않는 관측·실측 팩트 요약.
 *
 * 자산 성격에 맞게 이미 있는 1차 데이터만 모아 한 화면에 놓는다.
 *  - 미국 상장 개별주: SEC Form 4 내부자 지분 변동(최근 90일) — 코드 P 장내 취득·코드 S 장내 처분 건수·금액,
 *    그 밖의 코드(부여·행사·원천징수 등) 건수. `secForm4.ts`가 공시 원문 XML에서 읽은 합계다.
 *  - 원자재·지수·환율: CFTC COT 비상업(투기) 순포지션 백분위·구간(방향)과
 *    옵션 변동성 ↔ 선물 괴리 상태(`marketVolFuturesContrast.ts`). 상품 3종은 관리형 머니 순포지션도 붙는다.
 *
 * 지키는 것
 *  - 없는 값은 지어내지 않는다. 응답이 없으면 「미확인」, 그 자산에 대응하는 자료가 없으면 「해당 자료 없음」이다.
 *  - 0건은 「0건」으로 적는다. 투자 권유·매매 의견·목표가 문구를 만들지 않는다.
 *  - 모든 화면 문구는 `FLOW_FACT_DISCLAIMER`(참고용 관측·실측 팩트 — 투자 권유나 매매 의견이 아닙니다)를
 *    위아래에 붙인다. 금지어는 `containsFlowAdviceWording()`으로 테스트가 검사한다.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { CftcCotPayload, CotMarketId, CotPosition, CotZone } from "@/lib/cftcCot";
import type { SecForm4Bucket, SecForm4Payload, SecForm4Transaction } from "@/lib/secForm4";
import { isSecFinancialsEligibleTicker } from "@/lib/secFinancials";
import {
  volFuturesStateLabel,
  volFuturesUnknownReasonLabel,
  type VolFuturesAxisEvaluation,
  type VolFuturesAxisId,
  type VolFuturesContrast,
} from "@/lib/marketVolFuturesContrast";

export type Bilingual = { ko: string; en: string };

/** 모든 블록 위아래에 반복해서 붙이는 고지 */
export const FLOW_FACT_DISCLAIMER: Bilingual = {
  ko: "참고용 관측·실측 팩트 — 투자 권유나 매매 의견이 아닙니다.",
  en: "Observational, measured facts for reference only — not investment advice or trading advice.",
};

/** 투자 자문·권유 표현 금지어 — 화면 문구 테스트가 그대로 쓴다 */
export const FLOW_FACT_FORBIDDEN_RE =
  /(매수|매도|추천|수혜주|수혜|저평가|고평가|목표주가|목표가|투자의견|\bbuy\b|\bsell\b|\brecommend(?:ation|ed)?\b|\bundervalued\b|\bovervalued\b|\btarget price\b|\boverweight\b|\bunderweight\b|\bbullish\b|\bbearish\b)/i;

export function containsFlowAdviceWording(text: string): boolean {
  return FLOW_FACT_FORBIDDEN_RE.test(text);
}

/* ── 자산 → 시장 대응표 ─────────────────────────────────────── */

export type FlowAssetMarketId = "wti" | "gold" | "copper" | "ust10y" | "jpy" | "spx";

export type FlowAssetMarketDef = {
  id: FlowAssetMarketId;
  /** CFTC COT 계약 id (`cftcCot.ts`) */
  cotMarketId: CotMarketId;
  /** 옵션 변동성·선물 괴리 축 id (`marketVolFuturesContrast.ts`). 없으면 null */
  volAxisId: VolFuturesAxisId | null;
  label: Bilingual;
  symbols: readonly string[];
};

export const FLOW_ASSET_MARKETS: readonly FlowAssetMarketDef[] = [
  {
    id: "wti",
    cotMarketId: "wti",
    volAxisId: "oil",
    label: { ko: "원유 (CFTC COT: WTI 원유 계약)", en: "Crude oil (CFTC COT: WTI contract)" },
    symbols: ["CL=F", "BZ=F", "WTI", "BRENT", "USOIL", "UKOIL", "XTIUSD", "XBRUSD"],
  },
  {
    id: "gold",
    cotMarketId: "gold",
    volAxisId: "gold",
    label: { ko: "금", en: "Gold" },
    symbols: ["GC=F", "GOLD", "XAUUSD"],
  },
  {
    id: "copper",
    cotMarketId: "copper",
    volAxisId: null,
    label: { ko: "구리", en: "Copper" },
    symbols: ["HG=F", "COPPER"],
  },
  {
    id: "ust10y",
    cotMarketId: "ust10y",
    volAxisId: null,
    label: { ko: "미 10년 국채", en: "US 10Y Treasury note" },
    symbols: ["^TNX", "US10Y", "ZN=F"],
  },
  {
    id: "jpy",
    cotMarketId: "jpy",
    volAxisId: null,
    label: { ko: "일본 엔", en: "Japanese yen" },
    symbols: ["JPY=X", "USDJPY=X", "FXY"],
  },
  {
    id: "spx",
    cotMarketId: "spx",
    volAxisId: "index",
    label: { ko: "S&P 500", en: "S&P 500" },
    symbols: ["ES=F", "^GSPC", "^SPX", "SPX", "US500"],
  },
];

const BRENT_SYMBOLS = new Set(["BZ=F", "BRENT", "UKOIL", "XBRUSD"]);

export function flowAssetMarketForSymbol(symbol: string): FlowAssetMarketDef | null {
  const key = symbol.trim().toUpperCase();
  if (!key) return null;
  return FLOW_ASSET_MARKETS.find((market) => market.symbols.includes(key)) ?? null;
}

/** 브렌트 가격 자산은 CFTC COT가 WTI 계약 기준이라는 사실을 밝히는 주석 */
export function flowProxyNoteForSymbol(symbol: string): Bilingual | null {
  const key = symbol.trim().toUpperCase();
  if (!BRENT_SYMBOLS.has(key)) return null;
  return {
    ko: "브렌트 가격 자산입니다. CFTC COT 보고서의 원유 계약은 WTI(계약 코드 067651)이므로 WTI 비상업 포지션을 대조로 싣습니다.",
    en: "Brent price asset. The crude contract in the CFTC COT report is WTI (contract code 067651), so WTI non-commercial positioning is shown as the reference.",
  };
}

export type FlowFactAssetKind = "us-equity" | "market" | "none";

export function flowFactAssetKind(symbol: string): FlowFactAssetKind {
  if (flowAssetMarketForSymbol(symbol)) return "market";
  if (isSecFinancialsEligibleTicker(symbol)) return "us-equity";
  return "none";
}

/* ── 표기 도우미 ───────────────────────────────────────────── */

function commaNumber(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatUsdExact(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const sign = value < 0 ? "−" : "";
  return `${sign}$${commaNumber(Math.round(Math.abs(value)))}`;
}

export function formatUsdCompact(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  const scaled = (unit: number, digits: number) =>
    (Math.round((abs / unit) * 10 ** digits) / 10 ** digits).toFixed(digits);
  if (abs >= 1e9) return `${sign}$${scaled(1e9, 2)}B`;
  if (abs >= 1e6) return `${sign}$${scaled(1e6, 2)}M`;
  if (abs >= 1e3) return `${sign}$${scaled(1e3, 1)}K`;
  return `${sign}$${Math.round(abs)}`;
}

export function formatShareCount(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const rounded =
    Math.abs(value - Math.round(value)) < 1e-6 ? Math.round(value) : Math.round(value * 100) / 100;
  return commaNumber(rounded);
}

export function cotZoneLabel(zone: CotZone, lang: LabelLanguage): string {
  const en = lang === "en";
  switch (zone) {
    case "long-extreme":
      return en ? "Non-commercial long extreme (≥90th pct)" : "비상업 롱 극단(90%ile 이상)";
    case "short-extreme":
      return en ? "Non-commercial short extreme (≤10th pct)" : "비상업 숏 극단(10%ile 이하)";
    case "long-stretch":
      return en ? "Non-commercial long stretched (≥75th pct)" : "비상업 롱 쏠림(75%ile 이상)";
    case "short-stretch":
      return en ? "Non-commercial short stretched (≤25th pct)" : "비상업 숏 쏠림(25%ile 이하)";
    default:
      return en ? "Neutral range (25–75th pct)" : "중립 구간(25~75%ile)";
  }
}

export function flowFactTitle(lang: LabelLanguage): string {
  return lang === "en" ? "FLOW · POSITION FACTS" : "수급·포지션 팩트";
}

export function flowFactSourceLabel(
  source: "sec-form4" | "cftc-cot" | "vol-futures",
  lang: LabelLanguage,
): string {
  const en = lang === "en";
  switch (source) {
    case "sec-form4":
      return "SEC EDGAR Form 4";
    case "cftc-cot":
      return "CFTC COT";
    default:
      return en ? "Options volatility ↔ futures" : "옵션 변동성 ↔ 선물";
  }
}

/* ── 뷰 모델 ───────────────────────────────────────────────── */

export type FlowFactRowState = "observed" | "zero" | "none" | "unavailable";

export type FlowFactRow = {
  id: string;
  label: Bilingual;
  value: Bilingual;
  detail: Bilingual | null;
  source: "sec-form4" | "cftc-cot" | "vol-futures";
  sourceUrl: string | null;
  state: FlowFactRowState;
  asOf: string | null;
};

export type FlowFactView = {
  symbol: string;
  kind: FlowFactAssetKind;
  title: Bilingual;
  assetLabel: Bilingual | null;
  rows: FlowFactRow[];
  note: Bilingual | null;
  asOf: string | null;
  loading: boolean;
  disclaimer: Bilingual;
};

export type FlowFactInputs = {
  symbol: string;
  now: number;
  cot: CftcCotPayload | null;
  volModel: VolFuturesContrast | null;
  secForm4: SecForm4Payload | null;
  loading?: boolean;
};

/* ── SEC Form 4 (미국 개별주) ──────────────────────────────── */

function bucketValue(bucket: SecForm4Bucket): Bilingual {
  if (bucket.count === 0) return { ko: "0건", en: "0 transactions" };
  const shares = formatShareCount(bucket.shares);
  if (bucket.count === bucket.unpricedCount) {
    return {
      ko: `${bucket.count}건 · ${shares}주 · 금액 미기재`,
      en: `${bucket.count} ${bucket.count === 1 ? "transaction" : "transactions"} · ${shares} shares · amount unpriced`,
    };
  }
  return {
    ko: `${bucket.count}건 · ${formatUsdCompact(bucket.amountUsd)} · ${shares}주`,
    en: `${bucket.count} ${bucket.count === 1 ? "transaction" : "transactions"} · ${formatUsdCompact(bucket.amountUsd)} · ${shares} shares`,
  };
}

function bucketDetail(bucket: SecForm4Bucket): Bilingual | null {
  if (bucket.count === 0) return null;
  const total = formatUsdExact(bucket.amountUsd);
  if (bucket.unpricedCount === 0) {
    return { ko: `금액 합계 ${total}`, en: `Total amount ${total}` };
  }
  return {
    ko: `금액 합계 ${total} · 단가 미기재 ${bucket.unpricedCount}건은 금액 합계에서 제외`,
    en: `Total amount ${total} · ${bucket.unpricedCount} unpriced ${bucket.unpricedCount === 1 ? "transaction" : "transactions"} excluded from the total`,
  };
}

function transactionLine(txn: SecForm4Transaction): Bilingual {
  const shares = txn.shares != null ? formatShareCount(txn.shares) : "—";
  const amount = txn.amountUsd != null ? formatUsdExact(txn.amountUsd) : null;
  const ownerKo = txn.ownerName || "내부자";
  const ownerEn = txn.ownerName || "Insider";
  return {
    ko: `${txn.transactionDate} · ${txn.code || "?"} · ${ownerKo} · ${shares}주 · ${amount ?? "금액 미기재"}`,
    en: `${txn.transactionDate} · ${txn.code || "?"} · ${ownerEn} · ${shares} sh · ${amount ?? "unpriced"}`,
  };
}

const SEC_FORM4_EDGAR_LIST_URL = (cik: string) =>
  `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=4&dateb=&owner=include&count=40`;

function buildSecForm4Rows(payload: SecForm4Payload | null): FlowFactRow[] {
  const filingsLabel: Bilingual = { ko: "Form 4 공시 (최근 90일)", en: "Form 4 filings (last 90 days)" };
  const acquireLabel: Bilingual = { ko: "장내 취득 (코드 P)", en: "Open-market acquisitions (code P)" };
  const disposeLabel: Bilingual = { ko: "장내 처분 (코드 S)", en: "Open-market dispositions (code S)" };
  const otherLabel: Bilingual = {
    ko: "그 외 코드 (부여·행사·원천징수 등)",
    en: "Other codes (grants, exercises, tax withholding, etc.)",
  };

  if (!payload) {
    return [
      {
        id: "sec-form4-missing",
        label: filingsLabel,
        value: { ko: "미확인 — 자료 없음", en: "Unconfirmed — no data" },
        detail: {
          ko: "SEC EDGAR Form 4 응답을 받지 못했습니다. 값을 지어내지 않습니다.",
          en: "No SEC EDGAR Form 4 response was received. No values are filled in.",
        },
        source: "sec-form4",
        sourceUrl: null,
        state: "unavailable",
        asOf: null,
      },
    ];
  }

  if (!payload.ok) {
    return [
      {
        id: "sec-form4-missing",
        label: filingsLabel,
        value: { ko: "미확인 — 자료 없음", en: "Unconfirmed — no data" },
        detail: {
          ko: `SEC EDGAR Form 4를 불러오지 못했습니다${payload.error ? ` (${payload.error})` : ""}. 값을 지어내지 않습니다.`,
          en: `SEC EDGAR Form 4 could not be loaded${payload.error ? ` (${payload.error})` : ""}. No values are filled in.`,
        },
        source: "sec-form4",
        sourceUrl: null,
        state: "unavailable",
        asOf: null,
      },
    ];
  }

  if (!payload.supported || !payload.summary) {
    return [
      {
        id: "sec-form4-unsupported",
        label: filingsLabel,
        value: { ko: "해당 자료 없음", en: "No data applies" },
        detail: {
          ko: "SEC Form 4 대상 미국 상장 개별주가 아닙니다.",
          en: "Not a US-listed individual stock covered by SEC Form 4.",
        },
        source: "sec-form4",
        sourceUrl: null,
        state: "none",
        asOf: null,
      },
    ];
  }

  const s = payload.summary;
  const detailParts: string[] = [];
  detailParts.push(
    `${s.fromDate} – ${s.toDate} · ${s.filingsInWindow} ${s.filingsInWindow === 1 ? "filing" : "filings"} · source XML parsed ${s.filingsProcessed}`,
  );
  if (s.filingsTruncated > 0) {
    detailParts.push(
      `parse cap reached — ${s.filingsTruncated} older filing(s) not counted (partial)`,
    );
  }
  if (s.filingsFailed > 0) {
    detailParts.push(`${s.filingsFailed} filing(s) could not be read`);
  }
  if (s.tenB5OneFilings > 0) {
    detailParts.push(`${s.tenB5OneFilings} marked Rule 10b5-1 plan`);
  }
  if (s.filingsInWindow === 0) {
    detailParts.push("no Form 4 filing does not mean there was no insider activity");
  }

  const filingsRow: FlowFactRow = {
    id: "sec-form4-filings",
    label: filingsLabel,
    value:
      s.filingsInWindow === 0
        ? { ko: "0건 — 공시 없음", en: "0 filings — none" }
        : {
            ko: `${s.filingsInWindow}건 · 내부자 ${s.insiderCount}명`,
            en: `${s.filingsInWindow} ${s.filingsInWindow === 1 ? "filing" : "filings"} · ${s.insiderCount} ${s.insiderCount === 1 ? "insider" : "insiders"}`,
          },
    detail: {
      ko: [
        `${s.fromDate} ~ ${s.toDate} · Form 4 ${s.filingsInWindow}건 중 원문 확인 ${s.filingsProcessed}건`,
        s.filingsTruncated > 0
          ? `집계 상한을 넘은 이전 공시 ${s.filingsTruncated}건은 반영하지 못했습니다 — 일부만 집계`
          : "",
        s.filingsFailed > 0 ? `${s.filingsFailed}건은 원문을 읽지 못했습니다` : "",
        s.tenB5OneFilings > 0 ? `10b5-1 사전 계획 표시 ${s.tenB5OneFilings}건` : "",
        s.filingsInWindow === 0 ? "공시 0건은 내부자 변동이 없었다는 뜻이 아닙니다" : "",
      ]
        .filter(Boolean)
        .join(" · "),
      en: detailParts.join(" · "),
    },
    source: "sec-form4",
    sourceUrl: payload.cik ? SEC_FORM4_EDGAR_LIST_URL(payload.cik) : null,
    state: s.filingsInWindow === 0 ? "zero" : "observed",
    asOf: s.toDate,
  };

  const acquireRow: FlowFactRow = {
    id: "sec-form4-acquire",
    label: acquireLabel,
    value: bucketValue(s.acquisitions),
    detail: bucketDetail(s.acquisitions),
    source: "sec-form4",
    sourceUrl: null,
    state: s.acquisitions.count > 0 ? "observed" : "zero",
    asOf: s.toDate,
  };

  const disposeRow: FlowFactRow = {
    id: "sec-form4-dispose",
    label: disposeLabel,
    value: bucketValue(s.dispositions),
    detail: bucketDetail(s.dispositions),
    source: "sec-form4",
    sourceUrl: null,
    state: s.dispositions.count > 0 ? "observed" : "zero",
    asOf: s.toDate,
  };

  const otherBreakdown = s.otherCodes.map((item) => `${item.code} ${item.count}`).join(" · ");
  const otherRow: FlowFactRow = {
    id: "sec-form4-other",
    label: otherLabel,
    value:
      s.otherCount === 0
        ? { ko: "0건", en: "0 transactions" }
        : {
            ko: `${s.otherCount}건`,
            en: `${s.otherCount} ${s.otherCount === 1 ? "transaction" : "transactions"}`,
          },
    detail: otherBreakdown
      ? { ko: `코드별: ${otherBreakdown}`, en: `By code: ${otherBreakdown}` }
      : null,
    source: "sec-form4",
    sourceUrl: null,
    state: s.otherCount > 0 ? "observed" : "zero",
    asOf: s.toDate,
  };

  const rows = [filingsRow, acquireRow, disposeRow, otherRow];

  if (s.recentTransactions.length > 0) {
    const lines = s.recentTransactions.map(transactionLine);
    const moreKo = s.transactionCount > lines.length ? ` (전체 ${s.transactionCount}건 중 최근)` : "";
    const moreEn = s.transactionCount > lines.length ? ` of ${s.transactionCount}` : "";
    rows.push({
      id: "sec-form4-recent",
      label: { ko: "최근 내부자 거래 (Form 4 원문)", en: "Recent insider transactions (Form 4 source)" },
      value: {
        ko: `${lines.length}건${moreKo}`,
        en: `${lines.length} shown${moreEn}`,
      },
      detail: {
        ko: lines.map((line) => line.ko).join("\n"),
        en: lines.map((line) => line.en).join("\n"),
      },
      source: "sec-form4",
      sourceUrl: payload.cik ? SEC_FORM4_EDGAR_LIST_URL(payload.cik) : null,
      state: "observed",
      asOf: s.toDate,
    });
  }

  return rows;
}

/* ── CFTC COT (원자재·지수·환율) ──────────────────────────── */

function cotPositionText(label: Bilingual, position: CotPosition): Bilingual {
  const pctKo = position.percentile != null ? `${position.percentile}%ile` : "백분위 미확인";
  const pctEn = position.percentile != null ? `${position.percentile}%ile` : "percentile unconfirmed";
  const weeklyKo =
    position.weeklyChange != null
      ? `${position.weeklyChange > 0 ? "+" : ""}${commaNumber(position.weeklyChange)}`
      : "—";
  const long = commaNumber(position.long);
  const short = commaNumber(position.short);
  const net = commaNumber(position.net);
  return {
    ko: `${label.ko} ${pctKo} · ${cotZoneLabel(position.zone, "ko")}\n롱 ${long} · 숏 ${short} · 순 ${net}계약 · 전주 대비 ${weeklyKo} · 표본 ${position.sampleSize}주 · 보고일 ${position.reportDate}`,
    en: `${label.en} ${pctEn} · ${cotZoneLabel(position.zone, "en")}\nlong ${long} · short ${short} · net ${net} contracts · week change ${weeklyKo} · sample ${position.sampleSize} weeks · report ${position.reportDate}`,
  };
}

function splitLine(text: Bilingual): { value: Bilingual; detail: Bilingual } {
  const [koValue = "", ...koRest] = text.ko.split("\n");
  const [enValue = "", ...enRest] = text.en.split("\n");
  return {
    value: { ko: koValue, en: enValue },
    detail: { ko: koRest.join("\n"), en: enRest.join("\n") },
  };
}

const COT_SOURCE_URL = "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm";

function buildCotRows(market: FlowAssetMarketDef, cot: CftcCotPayload | null): FlowFactRow[] {
  const ncLabel: Bilingual = {
    ko: "CFTC COT 비상업(투기) 순포지션",
    en: "CFTC COT non-commercial (speculative) net position",
  };
  const levLabel: Bilingual = {
    ko: "관리형 머니(레버리지) 순포지션",
    en: "Leveraged (managed money) net position",
  };

  if (!cot) {
    return [
      {
        id: "cot-missing",
        label: ncLabel,
        value: { ko: "미확인 — 자료 없음", en: "Unconfirmed — no data" },
        detail: {
          ko: "CFTC COT 응답을 받지 못했습니다. 값을 지어내지 않습니다.",
          en: "No CFTC COT response was received. No values are filled in.",
        },
        source: "cftc-cot",
        sourceUrl: COT_SOURCE_URL,
        state: "unavailable",
        asOf: null,
      },
    ];
  }

  if (!cot.ok) {
    return [
      {
        id: "cot-missing",
        label: ncLabel,
        value: { ko: "미확인 — 원천 실패", en: "Unconfirmed — source failed" },
        detail: {
          ko: "CFTC COT 원천을 읽지 못했습니다. 값을 지어내지 않습니다.",
          en: "The CFTC COT source could not be read. No values are filled in.",
        },
        source: "cftc-cot",
        sourceUrl: COT_SOURCE_URL,
        state: "unavailable",
        asOf: null,
      },
    ];
  }

  const cotMarket = cot.markets.find((item) => item.id === market.cotMarketId) ?? null;
  if (!cotMarket) {
    return [
      {
        id: "cot-none",
        label: ncLabel,
        value: { ko: "해당 자료 없음", en: "No data applies" },
        detail: {
          ko: `이 CFTC COT 응답에 ${market.cotMarketId} 계약이 없습니다.`,
          en: `The CFTC COT response has no ${market.cotMarketId} contract.`,
        },
        source: "cftc-cot",
        sourceUrl: COT_SOURCE_URL,
        state: "none",
        asOf: cot.reportDate,
      },
    ];
  }

  const rows: FlowFactRow[] = [];
  const nc = splitLine(
    cotPositionText({ ko: cotMarket.nameKo, en: cotMarket.nameEn }, cotMarket.nonCommercial),
  );
  rows.push({
    id: "cot-noncommercial",
    label: ncLabel,
    value: nc.value,
    detail: nc.detail,
    source: "cftc-cot",
    sourceUrl: COT_SOURCE_URL,
    state: "observed",
    asOf: cotMarket.reportDate,
  });

  if (cotMarket.leveraged) {
    const lev = splitLine(cotPositionText(levLabel, cotMarket.leveraged));
    rows.push({
      id: "cot-leveraged",
      label: levLabel,
      value: lev.value,
      detail: lev.detail,
      source: "cftc-cot",
      sourceUrl: COT_SOURCE_URL,
      state: "observed",
      asOf: cotMarket.reportDate,
    });
  } else {
    rows.push({
      id: "cot-leveraged-none",
      label: levLabel,
      value: { ko: "해당 자료 없음", en: "No data applies" },
      detail: {
        ko: "CFTC Disaggregated 보고서의 관리형 머니 계열은 원유(WTI)·금·구리 세 계약에만 있습니다.",
        en: "The managed-money series in the CFTC Disaggregated report exists only for WTI, gold and copper.",
      },
      source: "cftc-cot",
      sourceUrl: COT_SOURCE_URL,
      state: "none",
      asOf: null,
    });
  }

  return rows;
}

/* ── 옵션 변동성 ↔ 선물 괴리 ──────────────────────────────── */

function formatPct(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(1)}%`;
}

function axisFuturesText(evaluation: VolFuturesAxisEvaluation): string {
  return evaluation.futures.map((quote) => `${quote.symbol} ${formatPct(quote.changePercent)}`).join(" · ");
}

function buildVolFuturesRows(market: FlowAssetMarketDef, model: VolFuturesContrast | null): FlowFactRow[] {
  if (!market.volAxisId) return [];
  const label: Bilingual = { ko: "옵션 변동성 ↔ 선물 괴리", en: "Options volatility ↔ futures contrast" };

  if (!model) {
    return [
      {
        id: "volfut-missing",
        label,
        value: { ko: "미확인 — 자료 없음", en: "Unconfirmed — no data" },
        detail: {
          ko: "옵션 변동성·선물 시세를 받지 못했습니다. 값을 지어내지 않습니다.",
          en: "No options volatility or futures quotes were received. No values are filled in.",
        },
        source: "vol-futures",
        sourceUrl: null,
        state: "unavailable",
        asOf: null,
      },
    ];
  }

  const evaluation = model.axes.find((axis) => axis.axis.id === market.volAxisId) ?? null;
  if (!evaluation) {
    return [
      {
        id: "volfut-none",
        label,
        value: { ko: "해당 자료 없음", en: "No data applies" },
        detail: null,
        source: "vol-futures",
        sourceUrl: null,
        state: "none",
        asOf: model.asOf,
      },
    ];
  }

  if (evaluation.state === "unknown") {
    const reasonKo = evaluation.unknownReason ? volFuturesUnknownReasonLabel(evaluation.unknownReason, "ko") : "";
    const reasonEn = evaluation.unknownReason ? volFuturesUnknownReasonLabel(evaluation.unknownReason, "en") : "";
    return [
      {
        id: "volfut-unknown",
        label,
        value: {
          ko: `자료 없음 · 미확인${reasonKo ? ` (${reasonKo})` : ""}`,
          en: `No data · unconfirmed${reasonEn ? ` (${reasonEn})` : ""}`,
        },
        detail: {
          ko: `변동성 ${evaluation.vol.symbol} ${formatPct(evaluation.vol.changePercent)} · 선물 ${axisFuturesText(evaluation)}`,
          en: `Volatility ${evaluation.vol.symbol} ${formatPct(evaluation.vol.changePercent)} · futures ${axisFuturesText(evaluation)}`,
        },
        source: "vol-futures",
        sourceUrl: null,
        state: "unavailable",
        asOf: evaluation.asOf,
      },
    ];
  }

  const divergenceKo =
    evaluation.divergencePp == null
      ? "괴리 —"
      : `괴리 ${evaluation.divergencePp > 0 ? "+" : evaluation.divergencePp < 0 ? "−" : ""}${Math.abs(evaluation.divergencePp).toFixed(1)}%p`;
  const divergenceEn =
    evaluation.divergencePp == null
      ? "divergence —"
      : `divergence ${evaluation.divergencePp > 0 ? "+" : evaluation.divergencePp < 0 ? "−" : ""}${Math.abs(evaluation.divergencePp).toFixed(1)}%p`;
  const stateKo = volFuturesStateLabel(evaluation.state, "ko");
  const stateEn = volFuturesStateLabel(evaluation.state, "en");

  return [
    {
      id: "volfut-contrast",
      label,
      value: { ko: `${stateKo} · ${divergenceKo}`, en: `${stateEn} · ${divergenceEn}` },
      detail: {
        ko: `변동성 ${evaluation.vol.symbol} ${formatPct(evaluation.vol.changePercent)} · 선물 ${axisFuturesText(evaluation)} · 기준일 ${evaluation.asOf ?? "미확인"}`,
        en: `Volatility ${evaluation.vol.symbol} ${formatPct(evaluation.vol.changePercent)} · futures ${axisFuturesText(evaluation)} · as of ${evaluation.asOf ?? "unconfirmed"}`,
      },
      source: "vol-futures",
      sourceUrl: null,
      state: "observed",
      asOf: evaluation.asOf,
    },
  ];
}

/* ── 전체 뷰 ───────────────────────────────────────────────── */

function latestDate(values: (string | null | undefined)[]): string | null {
  let best: string | null = null;
  for (const value of values) {
    if (!value) continue;
    const day = value.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    if (!best || day > best) best = day;
  }
  return best;
}

/** 자산 하나의 「수급·포지션 팩트」 뷰를 만든다 — 순수 함수, 네트워크 없음 */
export function buildFlowFactView(inputs: FlowFactInputs): FlowFactView {
  const symbol = inputs.symbol.trim().toUpperCase();
  const market = flowAssetMarketForSymbol(symbol);
  const kind: FlowFactAssetKind = market
    ? "market"
    : isSecFinancialsEligibleTicker(symbol)
      ? "us-equity"
      : "none";
  const loading = Boolean(inputs.loading);

  let rows: FlowFactRow[];
  let assetLabel: Bilingual | null = null;
  let note: Bilingual | null = null;

  if (kind === "market" && market) {
    assetLabel = market.label;
    note = flowProxyNoteForSymbol(symbol);
    rows = [...buildCotRows(market, inputs.cot), ...buildVolFuturesRows(market, inputs.volModel)];
  } else if (kind === "us-equity") {
    rows = buildSecForm4Rows(inputs.secForm4);
  } else {
    rows = [
      {
        id: "flow-none",
        label: { ko: "수급·포지션 팩트", en: "Flow · position facts" },
        value: { ko: "해당 자료 없음", en: "No data applies" },
        detail: {
          ko: "이 자산에 대응하는 SEC Form 4(미국 개별주)·CFTC COT 계약·옵션 변동성 대조 축이 없습니다. 값을 지어내지 않습니다.",
          en: "No SEC Form 4 (US individual stock), CFTC COT contract or options-volatility axis maps to this asset. No values are filled in.",
        },
        source: "cftc-cot",
        sourceUrl: null,
        state: "none",
        asOf: null,
      },
    ];
  }

  const asOf = latestDate(rows.map((row) => row.asOf));

  return {
    symbol,
    kind,
    title: { ko: flowFactTitle("ko"), en: flowFactTitle("en") },
    assetLabel,
    rows,
    note,
    asOf,
    loading,
    disclaimer: FLOW_FACT_DISCLAIMER,
  };
}
