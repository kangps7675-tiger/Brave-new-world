"use client";

import { useState } from "react";
import { useLiquidityCotFeed } from "@/components/globe/macro/useLiquidityCotFeed";
import { ChartTimeframeSelector } from "@/components/globe/charts/ChartTimeframeSelector";
import {
  DEFAULT_MACRO_TIMEFRAME,
  sliceWeeklyValuesByTimeframe,
  weeklyHistorySpanMs,
  type ChartTimeframeKey,
} from "@/lib/chartRanges";
import { TrendSparkline } from "@/components/globe/charts/TrendSparkline";
import {
  COT_SOURCE_URL,
  type CftcCotPayload,
  type CotMarket,
  type CotPosition,
  type CotZone,
} from "@/lib/cftcCot";
import {
  type DollarLiquidityPayload,
  type LiquidityDirection,
  type LiquiditySeries,
} from "@/lib/dollarLiquidity";
import type { TreasuryAuctionsPayload } from "@/lib/treasuryAuctions";
import { TreasuryAuctionsBlock } from "@/components/globe/macro/TreasuryAuctionsBlock";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { ProFeatureGate } from "@/components/beta/ProFeatureGate";

/**
 * 달러 유동성 · COT 극단치 — 왼쪽 「오늘 시장이 움직인 사안」 카드 아래 접히는 Intel 줄.
 *
 * 접힌 한 줄: 주간 순유동성 방향(TGA·ON RRP)과 COT 극단 시장 수.
 * 펼치면:
 *  - TGA 잔액, ON RRP 잔액, SOFR — 최신값·직전 대비·1주 전 대비·기준일·원문 링크
 *  - 주간 순유동성 방향 (TGA·ON RRP 변화 합만. 연준 자산은 제외)
 *  - 미 국채 입찰(2Y·5Y·10Y·30Y) — 응찰배율·고수익률·낙찰 비중·약세 딱지
 *  - 주요 선물 6종의 비상업 순포지션·주간 변화·5년 표본 백분위(극단 표시), 상품 3종은 관리형 머니
 *
 * 받은 값만 그린다. 못 받은 계열은 값을 만들지 않고 「자료 없음」으로 둔다.
 */

const SPARK_W = 46;
const SPARK_H = 14;

export function formatUsdBn(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  const text = Math.abs(rounded).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${rounded < 0 ? "-" : ""}$${text}B`;
}

export function formatSignedUsdBn(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  const text = Math.abs(rounded).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  const sign = rounded > 0 ? "+" : rounded < 0 ? "-" : "";
  return `${sign}$${text}B`;
}

export function formatContracts(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${Math.abs(Math.round(value)).toLocaleString("en-US")}`;
}

export function formatPercentile(percentile: number | null): string {
  if (percentile == null) return "—";
  return `${percentile.toFixed(1)}%ile`;
}

export function formatSofrChangeBp(changePct: number | null): string | null {
  if (changePct == null) return null;
  const bp = Math.round(changePct * 100);
  const sign = bp > 0 ? "+" : "";
  return `${sign}${bp}bp`;
}

export const ZONE_LABEL: Record<CotZone, { ko: string; en: string }> = {
  "long-extreme": { ko: "롱 극단", en: "Long extreme" },
  "short-extreme": { ko: "숏 극단", en: "Short extreme" },
  "long-stretch": { ko: "롱 편중", en: "Long stretched" },
  "short-stretch": { ko: "숏 편중", en: "Short stretched" },
  neutral: { ko: "중립", en: "Neutral" },
};

export const ZONE_TONE: Record<CotZone, string> = {
  "long-extreme": "text-cv-danger",
  "short-extreme": "text-cv-info",
  "long-stretch": "text-cv-warn",
  "short-stretch": "text-cv-info/80",
  neutral: "text-cv-termMuted",
};

export const ZONE_SPARK: Record<CotZone, string> = {
  "long-extreme": "#ef4444",
  "short-extreme": "#38bdf8",
  "long-stretch": "#f59e0b",
  "short-stretch": "#38bdf8",
  neutral: "#64748b",
};

export const DIRECTION_LABEL: Record<LiquidityDirection, { ko: string; en: string }> = {
  drain: { ko: "흡수", en: "Drain" },
  supply: { ko: "공급", en: "Supply" },
  flat: { ko: "변화 없음", en: "Flat" },
};

export const DIRECTION_TONE: Record<LiquidityDirection, string> = {
  drain: "text-cv-warn",
  supply: "text-cv-ok",
  flat: "text-cv-termMuted",
};

function isExtreme(zone: CotZone): boolean {
  return zone === "long-extreme" || zone === "short-extreme";
}

function BlockHeader({ label, right }: { label: string; right?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-cv-termLine/20 pb-1">
      <span className={DESK_LABEL}>{label}</span>
      {right ? <span className={`${DESK_NUM} shrink-0 whitespace-nowrap text-micro text-cv-termMuted`}>{right}</span> : null}
    </div>
  );
}

function SourceLink({ href, title, en }: { href: string; title: string; en: boolean }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      className="shrink-0 whitespace-nowrap font-mono text-micro text-cv-termMuted underline-offset-2 hover:text-cv-termText hover:underline"
      data-liquidity-source={href}
    >
      {en ? "source" : "원문"} ↗
    </a>
  );
}

function DeltaBits({ series, en }: { series: LiquiditySeries; en: boolean }) {
  const parts: string[] = [];
  if (series.unit === "pct") {
    const daily = formatSofrChangeBp(series.change);
    const weekly = formatSofrChangeBp(series.weeklyChange);
    if (daily) parts.push(`${en ? "prior" : "직전"} ${daily}`);
    if (weekly) parts.push(`${en ? "1w" : "전주"} ${weekly}`);
  } else {
    if (series.change != null) parts.push(`${en ? "prior" : "직전"} ${formatSignedUsdBn(series.change)}`);
    if (series.weeklyChange != null) parts.push(`${en ? "1w" : "전주"} ${formatSignedUsdBn(series.weeklyChange)}`);
  }
  if (parts.length === 0) return null;
  return (
    <span className={`${DESK_NUM} text-micro text-cv-termMuted`} data-liquidity-deltas>
      {parts.join(" · ")}
    </span>
  );
}

function SeriesRow({
  label,
  series,
  valueText,
  sourceTitle,
  en,
  rowId,
}: {
  label: string;
  series: LiquiditySeries;
  valueText: string;
  sourceTitle: string;
  en: boolean;
  rowId: string;
}) {
  return (
    <div className="py-1" data-liquidity-row={rowId} data-ok={series.ok ? "1" : "0"}>
      <div className="flex items-baseline gap-1.5">
        <span className="text-micro font-semibold text-cv-text2">{label}</span>
        <span className="ml-auto font-mono text-micro tabular-nums text-cv-termMuted">
          {series.date ?? "—"}
        </span>
        <SourceLink href={series.sourceUrl} title={sourceTitle} en={en} />
      </div>
      {series.ok && series.value != null ? (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className={`${DESK_NUM} text-meta font-semibold text-cv-termText`}>{valueText}</span>
          <DeltaBits series={series} en={en} />
        </div>
      ) : (
        <p className="text-micro text-cv-termMuted" data-liquidity-missing>
          {en ? "No data received — left blank." : "자료를 받지 못했습니다 — 비워 둡니다."}
        </p>
      )}
    </div>
  );
}

function LiquidityBlock({
  en,
  liquidity,
}: {
  en: boolean;
  liquidity: DollarLiquidityPayload | null;
}) {
  if (!liquidity) {
    return (
      <div data-liquidity-block>
        <BlockHeader label={en ? "Dollar liquidity" : "달러 유동성"} right="TGA · ON RRP · SOFR" />
        <p className="px-2 py-1.5 text-micro leading-snug text-cv-termMuted" data-liquidity-missing>
          {en ? "No data received — left blank." : "자료를 받지 못했습니다 — 비워 둡니다."}
        </p>
      </div>
    );
  }

  const tga = liquidity.tga;
  const rrp = liquidity.rrp;
  const sofr = liquidity.sofr;
  const net = liquidity.net;
  const direction = net.ok ? net.direction : null;

  return (
    <div data-liquidity-block>
      <BlockHeader label={en ? "Dollar liquidity" : "달러 유동성"} right="TGA · ON RRP · SOFR" />
      <div className="divide-y divide-cv-termLine/20">
        <SeriesRow
          rowId="tga"
          label="TGA"
          series={tga}
          valueText={tga.value != null ? formatUsdBn(tga.value) : ""}
          sourceTitle="US Department of the Treasury — Operating Cash Balance (TGA)"
          en={en}
        />
        <SeriesRow
          rowId="rrp"
          label="ON RRP"
          series={rrp}
          valueText={rrp.value != null ? formatUsdBn(rrp.value, 2) : ""}
          sourceTitle="Federal Reserve Bank of New York — ON RRP operations"
          en={en}
        />
        <SeriesRow
          rowId="sofr"
          label="SOFR"
          series={sofr}
          valueText={sofr.value != null ? `${sofr.value.toFixed(2)}%` : ""}
          sourceTitle="Federal Reserve Bank of New York — SOFR"
          en={en}
        />
      </div>
      <div className="mt-1 border-t border-cv-termLine/20 pt-1" data-liquidity-net data-direction={direction ?? "none"} data-net-date={net.date ?? ""}>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className={DESK_LABEL}>
            {en ? "Net liquidity · weekly" : "주간 순유동성 방향"}
            {net.ok && net.date ? (
              <span className="ml-1 font-mono text-micro font-normal text-cv-termMuted" data-liquidity-net-date>
                {en ? `· as of ${net.date}` : `· ${net.date} 기준`}
              </span>
            ) : null}
          </span>
          {net.ok && direction && net.weeklyDrainBn != null ? (
            <span className={`${DESK_NUM} ml-auto text-meta font-semibold ${DIRECTION_TONE[direction]}`}>
              {en ? DIRECTION_LABEL[direction].en : DIRECTION_LABEL[direction].ko} {formatSignedUsdBn(net.weeklyDrainBn)}
            </span>
          ) : net.reason === "date_mismatch" ? (
            <span className="ml-auto font-mono text-micro text-cv-termMuted" data-liquidity-net-mismatch>
              {en ? "TGA·ON RRP common date missing — not summed" : "TGA·ON RRP 공통 기준일 없음 — 합산 안 함"}
            </span>
          ) : (
            <span className="ml-auto font-mono text-micro text-cv-termMuted">
              {en ? "needs TGA and ON RRP" : "TGA·ON RRP 둘 다 있어야 계산"}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-micro leading-snug text-cv-termMuted">
          {en
            ? "TGA + ON RRP weekly change only. Positive drains bank reserves, negative adds. Fed balance sheet (WALCL) is not included."
            : "TGA·ON RRP 주간 변화의 합만 봅니다. 플러스면 은행 준비금 흡수, 마이너스면 공급입니다. 연준 자산(WALCL)은 넣지 않았습니다."}
        </p>
      </div>
    </div>
  );
}

function CotSparkline({ history }: { history: readonly number[]; zone: CotZone }) {
  /* 2026-12-27 지시: 주간 추이선도 오른 주는 초록·내린 주는 빨강(인접 구간별) — 호버 툴팁은 시각 미확인 */
  const points = history.map((value) => ({ value }));
  if (points.length < 2) return null;
  return (
    <TrendSparkline
      points={points}
      width={SPARK_W}
      height={SPARK_H}
      pad={2}
      lineWidth={1.3}
      formatValue={(value) => formatContracts(value)}
      formatDelta={(delta) =>
        `${delta > 0 ? "+" : delta < 0 ? "-" : ""}${formatContracts(Math.abs(delta))}`
      }
      className="shrink-0"
      dataAttrs={{ "data-cot-spark": "" }}
    />
  );
}

export function PercentileMeter({ percentile, tone }: { percentile: number; tone: string }) {
  const left = Math.min(100, Math.max(0, percentile));
  return (
    <span
      aria-hidden
      className="relative block h-1 w-full rounded-[1px] bg-cv-line/40"
      data-cot-meter
    >
      <span
        className={`absolute top-[-2px] block h-[8px] w-[2px] rounded-[1px] bg-current ${tone}`}
        style={{ left: `calc(${left}% - 1px)` }}
      />
    </span>
  );
}

function CotPositionLine({
  en,
  label,
  position,
  sampleLabel,
}: {
  en: boolean;
  label: string | null;
  position: CotPosition;
  sampleLabel: string;
}) {
  const tone = ZONE_TONE[position.zone];
  const weekly =
    position.weeklyChange != null
      ? `${en ? "wk" : "주간"} ${formatContracts(position.weeklyChange)}`
      : `${en ? "wk —" : "주간 —"}`;
  return (
    <div data-cot-position>
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        {label ? <span className="text-micro text-cv-termMuted">{label}</span> : null}
        <span className={`${DESK_NUM} text-micro font-semibold text-cv-termText`}>
          {formatContracts(position.net)}
        </span>
        <span className={`${DESK_NUM} text-micro text-cv-termMuted`}>{weekly}</span>
        <span
          className={`ml-auto whitespace-nowrap font-mono text-micro font-semibold ${tone}`}
          title={`${en ? "Percentile within the sample window" : "표본 기간 안 백분위"} · ${sampleLabel}`}
          data-cot-zone={position.zone}
        >
          {en ? ZONE_LABEL[position.zone].en : ZONE_LABEL[position.zone].ko}{" "}
          {formatPercentile(position.percentile)}
        </span>
      </div>
      {position.percentile != null ? (
        <div className="mt-0.5 flex items-center gap-2">
          <PercentileMeter percentile={position.percentile} tone={tone} />
        </div>
      ) : null}
    </div>
  );
}

function CotRow({
  en,
  market,
  sampleLabel,
  timeframe,
}: {
  en: boolean;
  market: CotMarket;
  sampleLabel: string;
  /** 공용 10단 기간(주봉 계열) — 고른 구간만큼만 스파크라인을 자른다 */
  timeframe: ChartTimeframeKey;
}) {
  const position = market.nonCommercial;
  return (
    <li className="py-1.5" data-cot-market={market.id} data-cot-zone={position.zone} data-cot-timeframe={timeframe}>
      <div className="flex items-center gap-1.5">
        <span className="min-w-0 flex-1 truncate text-caption font-semibold text-cv-termText">
          {en ? market.nameEn : market.nameKo}
        </span>
        <CotSparkline history={sliceWeeklyValuesByTimeframe(position.history, timeframe)} zone={position.zone} />
      </div>
      <CotPositionLine en={en} label={null} position={position} sampleLabel={sampleLabel} />
      {market.leveraged ? (
        <div className="mt-0.5">
          <CotPositionLine
            en={en}
            label={en ? "Leveraged" : "관리형 머니"}
            position={market.leveraged}
            sampleLabel={sampleLabel}
          />
        </div>
      ) : null}
    </li>
  );
}

function CotBlock({ en, cot }: { en: boolean; cot: CftcCotPayload | null }) {
  const lang = en ? "en" : "ko";
  const [timeframe, setTimeframe] = useState<ChartTimeframeKey>(DEFAULT_MACRO_TIMEFRAME);
  const ok = !!cot && cot.ok && cot.markets.length > 0;
  if (!ok) {
    return (
      <div data-cot-block>
        <BlockHeader label={en ? "COT speculative extremes" : "COT 투기 포지션 극단치"} right="CFTC" />
        <p className="px-2 py-1.5 text-micro leading-snug text-cv-termMuted" data-cot-missing>
          {en ? "No CFTC data received — left blank." : "CFTC 자료를 받지 못했습니다 — 비워 둡니다."}
        </p>
      </div>
    );
  }

  const sampleLabel = en ? `${cot.windowWeeks}w sample` : `${cot.windowWeeks}주 표본`;
  const sourceOk = cot.sources.find((s) => s.id === "cftc-disaggregated")?.ok ?? false;
  /** 보유한 주간 보고 수 — 5년 표본(260주)을 넘는 구간(10년)은 「자료 범위 밖」으로 잠근다 */
  const longestHistory = cot.markets.reduce(
    (max, market) => Math.max(max, market.nonCommercial.history.length, market.leveraged?.history.length ?? 0),
    0,
  );

  return (
    <div data-cot-block>
      <BlockHeader
        label={en ? "COT speculative extremes" : "COT 투기 포지션 극단치"}
        right={cot.reportDate ? `${cot.reportDate}${en ? "" : " 기준"}` : "CFTC"}
      />
      <div className="mb-1" data-cot-timeframe-row>
        <ChartTimeframeSelector
          cadence="weekly"
          value={timeframe}
          onChange={setTimeframe}
          lang={lang}
          dataSpanMs={weeklyHistorySpanMs(longestHistory)}
        />
      </div>
      <ul className="divide-y divide-cv-termLine/20">
        {cot.markets.map((market) => (
          <CotRow key={market.id} en={en} market={market} sampleLabel={sampleLabel} timeframe={timeframe} />
        ))}
      </ul>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-t border-cv-termLine/20 pt-1">
        <p className="min-w-0 flex-1 text-micro leading-snug text-cv-termMuted">
          {en
            ? `Non-commercial net (long − short) ranked against the last ${cot.windowWeeks} weekly reports. 90%ile or above long extreme, 10%ile or below short extreme.`
            : `비상업 순포지션(롱−숏)을 최근 ${cot.windowWeeks}주 주간 보고와 견준 백분위입니다. 90%ile 이상 롱 극단, 10%ile 이하 숏 극단.`}
          {sourceOk
            ? ""
            : en
              ? " Leveraged money is unavailable right now."
              : " 지금은 관리형 머니 자료가 없습니다."}
        </p>
        <SourceLink href={COT_SOURCE_URL} title="CFTC Commitments of Traders" en={en} />
      </div>
    </div>
  );
}

export type LiquidityCotBodyProps = {
  lang: LabelLanguage;
  liquidity: DollarLiquidityPayload | null;
  cot: CftcCotPayload | null;
  auctions?: TreasuryAuctionsPayload | null;
  loading?: boolean;
  open: boolean;
  onToggle: () => void;
  /** 베타 퍼널 3단 맛보기 잠금 — 달러 유동성 값은 그대로, 국채 입찰·COT 전체 목록만 잠근다 */
  tasteLock?: boolean;
  /** 「전체 창」 — 큰 창의 달러 유동성·COT 데스크를 연다 */
  onOpenFull?: () => void;
};

/** 받은 값만 그리는 몸통 — 테스트가 고정 자료로 접힌·펼친 모습을 직접 그려 본다 */
export function LiquidityCotBody({
  lang,
  liquidity,
  cot,
  auctions = null,
  loading = false,
  open,
  onToggle,
  tasteLock = false,
  onOpenFull,
}: LiquidityCotBodyProps) {
  const en = lang === "en";
  const liqOk = !!liquidity && liquidity.ok;
  const cotOk = !!cot && cot.ok && cot.markets.length > 0;
  const auctionsOk = !!auctions && auctions.ok && auctions.auctions.length > 0;
  const extremes = cotOk
    ? cot!.markets.filter((m) => isExtreme(m.nonCommercial.zone))
    : [];
  const net = liquidity?.net;
  const showNet = liqOk && net?.ok && net.direction && net.weeklyDrainBn != null;

  const summary: string[] = [];
  if (showNet && net?.direction && net.weeklyDrainBn != null) {
    const dir = en ? DIRECTION_LABEL[net.direction].en : DIRECTION_LABEL[net.direction].ko;
    summary.push(`${dir} ${formatSignedUsdBn(net.weeklyDrainBn)}${net.date ? (en ? ` (as of ${net.date})` : ` (${net.date} 기준)`) : ""}`);
  } else if (!loading && !liqOk) {
    summary.push(en ? "liquidity n/a" : "유동성 자료 없음");
  } else if (!loading && !showNet) {
    summary.push(en ? "liquidity partial" : "유동성 일부 없음");
  }
  if (auctionsOk) {
    summary.push(
      auctions!.weakCount > 0
        ? en
          ? `UST auction weak ${auctions!.weakCount}`
          : `국채 입찰 약세 ${auctions!.weakCount}`
        : en
          ? "UST auctions no weak"
          : "국채 입찰 약세 없음",
    );
  } else if (!loading && !auctionsOk) {
    summary.push(en ? "UST auctions n/a" : "국채 입찰 자료 없음");
  }
  if (cotOk) {
    summary.push(
      extremes.length > 0
        ? (en ? `COT extremes ${extremes.length}` : `COT 극단 ${extremes.length}`)
        : (en ? "COT none extreme" : "COT 극단 없음"),
    );
  } else if (!loading && !cotOk) {
    summary.push(en ? "COT n/a" : "COT 자료 없음");
  }

  return (
    <section
      aria-label={en ? "Dollar liquidity and COT extremes" : "달러 유동성 · COT 극단치"}
      data-liquidity-cot
      className="border-t border-cv-termLine/30"
    >
      <div className="flex items-center gap-1.5 bg-cv-termPanel/40 px-2.5 py-1.5 transition hover:bg-cv-termPanel/50">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
          data-liquidity-cot-toggle
        >
          <span className={`min-w-0 shrink-0 ${DESK_LABEL}`}>{en ? "Liquidity · COT extremes" : "달러 유동성 · COT 극단치"}</span>
          <span className={`${DESK_NUM} ml-auto min-w-0 truncate text-micro text-cv-text2`} data-liquidity-cot-summary>
            {loading && summary.length === 0
              ? en
                ? "loading…"
                : "불러오는 중…"
              : summary.join(" · ")}
          </span>
          <span aria-hidden className="shrink-0 font-mono text-micro text-cv-termMuted">
            {open ? "▾" : "▸"}
          </span>
        </button>
        {onOpenFull ? (
          <button
            type="button"
            onClick={onOpenFull}
            data-liquidity-cot-full-open
            aria-haspopup="dialog"
            title={en ? "Open the full dollar liquidity · COT desk" : "달러 유동성 · COT 데스크 전체 창 열기"}
            className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro leading-none text-cv-text2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            {en ? "Full view ↗" : "전체 창"}
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="space-y-2 px-2.5 pb-2 pt-1.5" data-liquidity-cot-body>
          {loading && !liquidity && !cot ? (
            <p className="text-micro text-cv-termMuted" data-liquidity-cot-loading>
              {en ? "Loading liquidity and COT…" : "달러 유동성과 COT를 불러오는 중…"}
            </p>
          ) : tasteLock ? (
            <ProFeatureGate
              lang={lang}
              feature="liquidity-cot"
              preview={<LiquidityBlock en={en} liquidity={liquidity} />}
            >
              <TreasuryAuctionsBlock lang={lang} auctions={auctions} />
              <CotBlock en={en} cot={cot} />
            </ProFeatureGate>
          ) : (
            <>
              <LiquidityBlock en={en} liquidity={liquidity} />
              <TreasuryAuctionsBlock lang={lang} auctions={auctions} />
              <CotBlock en={en} cot={cot} />
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}

export function LiquidityCotStrip({ lang, onOpenFull }: { lang: LabelLanguage; onOpenFull?: () => void }) {
  const [open, setOpen] = useState(false);
  // 접혀 있는 동안에는 부르지 않는다 — 펼칠 때 받는다
  const { liquidity, cot, auctions, loading } = useLiquidityCotFeed(open);
  return (
    <LiquidityCotBody
      lang={lang}
      liquidity={liquidity}
      cot={cot}
      auctions={auctions}
      loading={loading}
      open={open}
      onToggle={() => setOpen((value) => !value)}
      tasteLock
      onOpenFull={onOpenFull}
    />
  );
}
