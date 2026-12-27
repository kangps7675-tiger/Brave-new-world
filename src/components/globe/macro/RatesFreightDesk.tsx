"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { LOGISTICS_RISK_POINTS } from "@/data/logisticsRiskPoints";
import { usePortWatchObservations, type PortWatchClientSnapshot } from "@/hooks/usePortWatchObservations";
import { TrendSparkline } from "@/components/globe/charts/TrendSparkline";
import type { TrendPoint } from "@/lib/trendChart";
import { stressForChokepoint } from "@/lib/chokepointStressForUi";
import type { FreightIndex } from "@/lib/freightIndicesFetch";
import {
  gscpiPressureLabel,
  gscpiPressureLevel,
  latestGscpiReading,
  type GscpiPoint,
} from "@/lib/gscpi";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StressLevel } from "@/lib/logisticsStress";
import type { ChokeTransitStress } from "@/lib/portWatch";
import type { SovereignRateRow } from "@/lib/sovereignRates";

/**
 * 시장 큰 창 「매크로 데스크」의 두 구분 — 주요국 금리, 운임 · 공급망.
 *
 * 2026-10-20부터 실험실 플래그 뒤에 있던 주요국 금리 판(`SovereignRatesPanel`)과
 * 우측 지표 서랍의 해운 운임 띠(`FinintTicker`) · IMF PortWatch 칩 · GSCPI 게이지를
 * 트레이더용 터미널 표로 다시 그린다. 자료 경로는 그대로 쓴다.
 *  · 주요국 금리   — `/api/sovereign-rates` (미 연준 FRED · OECD 계열)
 *  · 해운 운임     — `/api/freight-indices` (Yahoo Finance 상장 종목 시세, 운임 지수 자체가 아니다)
 *  · 해협 통과량   — `/api/portwatch` (IMF PortWatch 일별 통과 척수)
 *  · 공급망 압력   — `/data/gscpi.json` (뉴욕 연은 GSCPI 월간 값을 저장소에 받아 둔 것)
 * 못 받은 값은 0이나 추정으로 채우지 않고 「자료를 받지 못했습니다」로 비운다.
 */

/* ── 공용 조각 ──────────────────────────────────────────────── */

function BlockHeader({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-cv-termLine bg-cv-termPanel px-3 py-2">
      <div className="min-w-0">
        <h3 className={`truncate ${DESK_LABEL}`}>{title}</h3>
        {sub ? <p className="mt-0.5 text-micro leading-snug text-cv-termMuted">{sub}</p> : null}
      </div>
      {right ? <div className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>{right}</div> : null}
    </div>
  );
}

function signedTone(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "text-cv-termMuted";
  if (value > 0) return "text-cv-up";
  if (value < 0) return "text-cv-down";
  return "text-cv-termMuted";
}

function Missing({ en, attr, children }: { en: boolean; attr: string; children?: ReactNode }) {
  return (
    <p className="px-3 py-3 text-micro leading-snug text-cv-termMuted" data-desk-missing={attr}>
      {children ?? (en ? "No data received. Left blank." : "자료를 받지 못했습니다. 비워 둡니다.")}
    </p>
  );
}

function Loading({ en, attr, what }: { en: boolean; attr: string; what: { ko: string; en: string } }) {
  return (
    <p className="px-3 py-3 text-micro text-cv-termMuted" data-desk-loading={attr}>
      {en ? `Loading ${what.en}…` : `${what.ko} 불러오는 중…`}
    </p>
  );
}

const TH = "px-2 py-1.5 font-mono text-micro font-semibold uppercase tracking-[0.08em] text-cv-termMuted";
const TD = "px-2 py-1.5 align-middle";

function MiniSpark({
  points,
  zeroLine = false,
  width = 96,
  height = 22,
  attr,
  formatValue,
  formatDelta,
}: {
  /** 값 + (있으면) 관측일. 시각은 원본에 없으므로 툴팁에 「시각 미확인」으로 남긴다 */
  points: readonly TrendPoint[];
  zeroLine?: boolean;
  width?: number;
  height?: number;
  attr?: string;
  formatValue: (value: number) => string;
  formatDelta?: (delta: number) => string;
}) {
  if (points.length < 2) return <span className="block h-[22px] w-24" aria-hidden />;
  /* 2026-12-27 지시: 선은 인접 구간(i−1 → i)마다 오르면 초록·내리면 빨강 — 호버 툴팁으로 시각·값·직전 대비 */
  return (
    <TrendSparkline
      points={points}
      width={width}
      height={height}
      pad={2}
      lineWidth={1.25}
      formatValue={formatValue}
      formatDelta={formatDelta}
      baseline={zeroLine ? "zero" : undefined}
      dataAttrs={{ "data-desk-spark": attr }}
    />
  );
}

/* ── 주요국 금리 ────────────────────────────────────────────── */

export type SovereignRatesState = {
  rows: SovereignRateRow[] | null;
  loading: boolean;
};

export function formatRatePct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(2)}%`;
}

export function formatSpreadBp(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const bp = Math.round(value * 100);
  return `${bp > 0 ? "+" : ""}${bp}bp`;
}

/** 표 맨 오른쪽 기준일 — 나라마다 계열 주기가 달라(미국 일간, 나머지 월간) 가장 늦은 날짜를 적는다 */
export function rateRowAsOf(row: SovereignRateRow): string | null {
  const dates = [row.longAsOf, row.shortAsOf, row.policyAsOf, row.spreadAsOf].filter(
    (d): d is string => typeof d === "string" && d.length >= 7,
  );
  if (dates.length === 0) return null;
  return dates.sort().at(-1) ?? null;
}

export function useSovereignRates(active: boolean): SovereignRatesState {
  const [state, setState] = useState<SovereignRatesState>({ rows: null, loading: false });
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true }));
    fetch("/api/sovereign-rates", { cache: "no-store" })
      .then(async (res) => {
        const payload = (await res.json()) as { countries?: SovereignRateRow[]; error?: string };
        if (cancelled) return;
        const rows = res.ok && !payload.error && Array.isArray(payload.countries) ? payload.countries : [];
        setState({ rows, loading: false });
      })
      .catch(() => {
        if (!cancelled) setState({ rows: [], loading: false });
      });
    return () => {
      cancelled = true;
    };
  }, [active]);
  return state;
}

export function SovereignRatesFullView({
  lang,
  rows,
  loading,
}: {
  lang: LabelLanguage;
  rows: SovereignRateRow[] | null;
  loading: boolean;
}) {
  const en = lang === "en";
  const shown = (rows ?? []).filter(
    (row) => row.policyRate != null || row.shortYield != null || row.longYield != null || row.spread != null,
  );
  const inverted = shown.filter((row) => row.spread != null && row.spread < 0).length;

  return (
    <section data-sovereign-rates-full aria-label={en ? "Sovereign rates desk" : "주요국 금리 데스크"}>
      <BlockHeader
        title={en ? "Sovereign rates" : "주요국 금리"}
        sub={
          en
            ? "US Federal Reserve (St. Louis Fed) · OECD interest-rate series. US is daily, others are monthly."
            : "미 연준(세인트루이스 연은) · OECD 금리 계열. 미국은 일간, 나머지는 월간 값입니다."
        }
        right={
          shown.length > 0
            ? en
              ? `${shown.length} economies · ${inverted} inverted`
              : `${shown.length}개국 · 역전 ${inverted}곳`
            : null
        }
      />
      {loading && !rows ? (
        <Loading en={en} attr="rates" what={{ ko: "주요국 금리를", en: "sovereign rates" }} />
      ) : shown.length === 0 ? (
        <Missing en={en} attr="rates" />
      ) : (
        <div className="overflow-x-auto px-1 py-1">
          <table className="w-full min-w-[640px] border-collapse text-left" data-sovereign-rates-table>
            <thead>
              <tr className="border-b border-cv-termLine">
                <th className={TH}>{en ? "Economy" : "국가"}</th>
                <th className={`${TH} text-right`}>{en ? "Policy" : "기준금리"}</th>
                <th className={`${TH} text-right`}>{en ? "Short" : "단기"}</th>
                <th className={`${TH} text-right`}>{en ? "10Y" : "10년"}</th>
                <th className={`${TH} text-right`}>{en ? "Curve" : "장단기차"}</th>
                <th className={TH}>{en ? "Curve trend" : "장단기차 추이"}</th>
                <th className={`${TH} text-right`}>{en ? "As of" : "기준일"}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const isInverted = row.spread != null && row.spread < 0;
                const asOf = rateRowAsOf(row);
                return (
                  <tr
                    key={row.id}
                    className="border-b border-cv-termLine/60 last:border-b-0"
                    data-sovereign-rate-row={row.id}
                    data-inverted={isInverted ? "1" : "0"}
                  >
                    <td className={`${TD} text-caption font-semibold text-cv-termText`}>
                      {en ? row.nameEn : row.nameKo}
                    </td>
                    <td className={`${TD} ${DESK_NUM} text-right text-caption text-cv-termText`}>
                      {formatRatePct(row.policyRate)}
                    </td>
                    <td className={`${TD} ${DESK_NUM} text-right text-caption text-cv-termText2`}>
                      {formatRatePct(row.shortYield)}
                    </td>
                    <td className={`${TD} ${DESK_NUM} text-right text-caption font-semibold text-cv-termText`}>
                      {formatRatePct(row.longYield)}
                    </td>
                    <td className={`${TD} text-right`}>
                      <span className={`${DESK_NUM} text-caption font-semibold ${isInverted ? "text-cv-down" : "text-cv-termText"}`}>
                        {formatSpreadBp(row.spread)}
                      </span>
                      <span className="ml-1 font-mono text-micro text-cv-termMuted">
                        {en ? row.spreadLabelEn : row.spreadLabelKo}
                      </span>
                      {isInverted ? (
                        <span className="ml-1 rounded-[2px] border border-cv-down/50 px-1 font-mono text-micro text-cv-down">
                          {en ? "INV" : "역전"}
                        </span>
                      ) : null}
                    </td>
                    <td className={TD}>
                      <MiniSpark
                        points={row.spreadSparkline.map((value, index) => ({
                          value,
                          date: row.spreadSparklineDates?.[index] ?? null,
                        }))}
                        zeroLine
                        attr={`rate-${row.id}`}
                        formatValue={formatSpreadBp}
                        formatDelta={formatSpreadBp}
                      />
                    </td>
                    <td className={`${TD} ${DESK_NUM} text-right text-micro text-cv-termMuted`}>
                      {asOf ?? "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="px-2 pb-1 pt-2 text-micro leading-snug text-cv-termMuted">
            {en
              ? "Curve = long minus short yield in basis points. Below zero means the curve is inverted. Not investment advice."
              : "장단기차는 장기 금리에서 단기 금리를 뺀 값(bp)입니다. 0 아래면 역전입니다. 투자 조언이 아닙니다."}
          </p>
        </div>
      )}
    </section>
  );
}

/* ── 운임 · 공급망 ──────────────────────────────────────────── */

const FREIGHT_NAME_EN: Record<string, string> = {
  BDRY: "Breakwave Dry Bulk Shipping ETF",
  ZIM: "ZIM Integrated Shipping",
  SBLK: "Star Bulk Carriers",
};

export type FreightDeskState = {
  indices: FreightIndex[] | null;
  gscpi: GscpiPoint[] | null;
  loading: boolean;
};

export function useFreightDesk(active: boolean): FreightDeskState {
  const [state, setState] = useState<FreightDeskState>({ indices: null, gscpi: null, loading: false });
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true }));
    const freight = fetch("/api/freight-indices", { cache: "no-store" })
      .then(async (res) => {
        const payload = (await res.json()) as { indices?: FreightIndex[]; error?: string };
        return res.ok && !payload.error && Array.isArray(payload.indices) ? payload.indices : [];
      })
      .catch(() => [] as FreightIndex[]);
    const gscpi = fetch("/data/gscpi.json", { cache: "force-cache", headers: { Accept: "application/json" } })
      .then(async (res) => {
        if (!res.ok) return [] as GscpiPoint[];
        const data = (await res.json()) as unknown;
        return Array.isArray(data) ? (data as GscpiPoint[]) : [];
      })
      .catch(() => [] as GscpiPoint[]);
    void Promise.all([freight, gscpi]).then(([indices, points]) => {
      if (!cancelled) setState({ indices, gscpi: points, loading: false });
    });
    return () => {
      cancelled = true;
    };
  }, [active]);
  return state;
}

export type ChokeTransitRow = {
  id: string;
  nameKo: string;
  nameEn: string;
  level: StressLevel;
  transit: ChokeTransitStress | null;
};

/** 해협 9곳 — 정해 둔 순서(호르무즈 → 희망봉) 그대로, 통과량과 판정을 붙인다 */
export function buildChokeTransitRows(snapshot: Pick<PortWatchClientSnapshot, "byChokeId" | "transits">): ChokeTransitRow[] {
  return LOGISTICS_RISK_POINTS.filter((p) => p.kind === "chokepoint").map((p) => {
    const stress = stressForChokepoint(p, [], snapshot.byChokeId[p.id] ?? null);
    const nameEn = typeof p.meta?.nameEn === "string" ? p.meta.nameEn : p.name;
    return {
      id: p.id,
      nameKo: p.name,
      nameEn,
      level: stress.level,
      transit: snapshot.transits[p.id] ?? null,
    };
  });
}

const LEVEL_LABEL: Record<StressLevel, { ko: string; en: string; tone: string }> = {
  elevated: { ko: "이상", en: "Elevated", tone: "border-cv-down/55 text-cv-down" },
  watch: { ko: "주의", en: "Watch", tone: "border-cv-amber/55 text-cv-amberText" },
  normal: { ko: "정상", en: "Normal", tone: "border-cv-termLine text-cv-termText2" },
  unknown: { ko: "미확인", en: "No data", tone: "border-cv-termLine text-cv-termMuted" },
};

/** 기준월이 지금보다 몇 달 앞인지 — 월간 지표가 묵었는지 화면에 밝히려고 */
export function monthsBehind(isoDate: string, now: Date): number | null {
  const m = /^(\d{4})-(\d{2})/.exec(isoDate);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  return (now.getUTCFullYear() - year) * 12 + (now.getUTCMonth() + 1 - month);
}

function formatPrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return value.toFixed(2);
}

function formatSigned(value: number | null | undefined, digits = 2, suffix = ""): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(digits)}${suffix}`;
}

export function FreightSupplyFullView({
  lang,
  indices,
  gscpi,
  portwatch,
  loading,
  now = new Date(),
}: {
  lang: LabelLanguage;
  indices: FreightIndex[] | null;
  gscpi: GscpiPoint[] | null;
  portwatch: Pick<PortWatchClientSnapshot, "byChokeId" | "transits" | "latestDate" | "loaded">;
  loading: boolean;
  now?: Date;
}) {
  const en = lang === "en";
  const chokeRows = useMemo(
    () => buildChokeTransitRows(portwatch),
    [portwatch],
  );
  const observedChokes = chokeRows.filter((row) => row.level !== "unknown" || row.transit != null);
  const elevated = chokeRows.filter((row) => row.level === "elevated").length;
  const reading = gscpi && gscpi.length > 0 ? latestGscpiReading(gscpi) : null;
  const gscpiPoints: TrendPoint[] = useMemo(
    () =>
      (gscpi ?? [])
        .filter((p) => Number.isFinite(p.value) && typeof p.date === "string")
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .slice(-24)
        .map((p) => ({ value: p.value, date: p.date })),
    [gscpi],
  );
  const pressure = reading ? gscpiPressureLevel(reading.value) : null;
  const behind = reading ? monthsBehind(reading.date, now) : null;

  return (
    <section data-freight-supply-full aria-label={en ? "Freight and supply chain desk" : "운임 · 공급망 데스크"}>
      {/* 해운 운임 대리 종목 */}
      <BlockHeader
        title={en ? "Freight proxies" : "해운 운임 대리 종목"}
        sub={
          en
            ? "Listed shipping stocks and ETF via Yahoo Finance. Change vs previous close. These are not freight indices."
            : "Yahoo Finance 상장 해운 종목·ETF 시세입니다. 등락은 전일 종가 대비이고, 운임 지수 자체가 아닙니다."
        }
      />
      {loading && !indices ? (
        <Loading en={en} attr="freight" what={{ ko: "운임 대리 종목을", en: "freight proxies" }} />
      ) : !indices || indices.length === 0 ? (
        <Missing en={en} attr="freight" />
      ) : (
        <div className="overflow-x-auto px-1 py-1">
          <table className="w-full min-w-[520px] border-collapse text-left" data-freight-table>
            <thead>
              <tr className="border-b border-cv-termLine">
                <th className={TH}>{en ? "Symbol" : "심볼"}</th>
                <th className={TH}>{en ? "Name" : "이름"}</th>
                <th className={`${TH} text-right`}>{en ? "Last" : "현재가"}</th>
                <th className={`${TH} text-right`}>{en ? "Chg" : "전일 대비"}</th>
                <th className={`${TH} text-right`}>%</th>
              </tr>
            </thead>
            <tbody>
              {indices.map((item) => (
                <tr key={item.symbol} className="border-b border-cv-termLine/60 last:border-b-0" data-freight-row={item.symbol}>
                  <td className={`${TD} font-mono text-caption font-semibold text-cv-termText`}>{item.symbol}</td>
                  <td className={`${TD} text-caption text-cv-termText2`}>
                    {en ? FREIGHT_NAME_EN[item.symbol] ?? item.symbol : item.name}
                  </td>
                  <td className={`${TD} ${DESK_NUM} text-right text-caption text-cv-termText`}>
                    {formatPrice(item.value)}
                    <span className="ml-1 text-micro text-cv-termMuted">{item.unit}</span>
                  </td>
                  <td className={`${TD} ${DESK_NUM} text-right text-caption ${signedTone(item.change)}`}>
                    {formatSigned(item.change)}
                  </td>
                  <td className={`${TD} ${DESK_NUM} text-right text-caption font-semibold ${signedTone(item.changePercent)}`}>
                    {formatSigned(item.changePercent, 2, "%")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* IMF PortWatch 해협 통과량 */}
      <BlockHeader
        title={en ? "Chokepoint transits" : "해협 통과량"}
        sub={
          en
            ? "IMF PortWatch daily vessel transits. 7-day average against the 30-day baseline."
            : "IMF PortWatch 일별 통과 척수입니다. 최근 7일 평균을 30일 기준선과 비교합니다."
        }
        right={
          observedChokes.length > 0
            ? `${en ? "Elevated" : "이상"} ${elevated}/${chokeRows.length}${
                portwatch.latestDate ? ` · ${portwatch.latestDate}` : ""
              }`
            : null
        }
      />
      {!portwatch.loaded ? (
        <Loading en={en} attr="portwatch" what={{ ko: "해협 통과량을", en: "chokepoint transits" }} />
      ) : observedChokes.length === 0 ? (
        <Missing en={en} attr="portwatch" />
      ) : (
        <div className="overflow-x-auto px-1 py-1">
          <table className="w-full min-w-[560px] border-collapse text-left" data-portwatch-table>
            <thead>
              <tr className="border-b border-cv-termLine">
                <th className={TH}>{en ? "Chokepoint" : "해협"}</th>
                <th className={`${TH} text-right`}>{en ? "7D avg" : "7일 평균"}</th>
                <th className={`${TH} text-right`}>{en ? "30D base" : "30일 기준"}</th>
                <th className={`${TH} text-right`}>{en ? "Chg" : "변화"}</th>
                <th className={`${TH} text-right`}>{en ? "Status" : "판정"}</th>
              </tr>
            </thead>
            <tbody>
              {chokeRows.map((row) => {
                const label = LEVEL_LABEL[row.level];
                const t = row.transit;
                return (
                  <tr key={row.id} className="border-b border-cv-termLine/60 last:border-b-0" data-portwatch-row={row.id} data-level={row.level}>
                    <td className={`${TD} text-caption text-cv-termText`}>{en ? row.nameEn : row.nameKo}</td>
                    <td className={`${TD} ${DESK_NUM} text-right text-caption text-cv-termText`}>
                      {t && Number.isFinite(t.recentAvg) ? t.recentAvg.toFixed(1) : "—"}
                    </td>
                    <td className={`${TD} ${DESK_NUM} text-right text-caption text-cv-termText2`}>
                      {t && Number.isFinite(t.baselineAvg) ? t.baselineAvg.toFixed(1) : "—"}
                    </td>
                    <td className={`${TD} ${DESK_NUM} text-right text-caption ${signedTone(t?.changePct)}`}>
                      {formatSigned(t?.changePct ?? null, 1, "%")}
                    </td>
                    <td className={`${TD} text-right`}>
                      <span className={`rounded-[2px] border px-1 font-mono text-micro ${label.tone}`}>
                        {en ? label.en : label.ko}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 뉴욕 연은 GSCPI */}
      <BlockHeader
        title={en ? "Global supply chain pressure" : "글로벌 공급망 압력"}
        sub={
          en
            ? "NY Fed GSCPI, monthly. Standard deviations from the historical average."
            : "뉴욕 연은 GSCPI 월간 값입니다. 역사적 평균에서 몇 표준편차(σ) 떨어졌는지 봅니다."
        }
      />
      {loading && !gscpi ? (
        <Loading en={en} attr="gscpi" what={{ ko: "공급망 압력을", en: "supply chain pressure" }} />
      ) : !reading || pressure == null ? (
        <Missing en={en} attr="gscpi" />
      ) : (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-3 py-3" data-gscpi-full data-gscpi-date={reading.date}>
          <div>
            <p className={`${DESK_NUM} text-meta font-semibold text-cv-termText`}>
              {formatSigned(reading.value, 2, "σ")}
            </p>
            <p className="mt-0.5 font-mono text-micro text-cv-termMuted">
              {en ? "Month" : "기준월"} {reading.date.slice(0, 7)}
            </p>
          </div>
          <div>
            <p className="text-caption font-semibold text-cv-termText">
              {en ? `Pressure ${pressure}/5` : `압력 ${pressure}/5`} · {gscpiPressureLabel(pressure, en ? "en" : "ko")}
            </p>
            <p className={`mt-0.5 font-mono text-micro ${signedTone(reading.deltaFromPrev)}`}>
              {en ? "vs prior month " : "전월 대비 "}
              {formatSigned(reading.deltaFromPrev, 2, "σ")}
            </p>
          </div>
          <MiniSpark
            points={gscpiPoints}
            zeroLine
            width={160}
            height={28}
            attr="gscpi"
            formatValue={(value) => formatSigned(value, 2, "σ")}
            formatDelta={(delta) => formatSigned(delta, 2, "σ")}
          />
          {behind != null && behind >= 3 ? (
            <p className="basis-full font-mono text-micro text-cv-amberText" data-gscpi-stale>
              {en
                ? `Latest stored month is ${behind} months old.`
                : `저장된 마지막 값이 ${behind}개월 전 것입니다.`}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}

/** 큰 창에서 이 구분을 볼 때만 자료를 받는 감싸개 */
export function FreightSupplyDesk({ lang, active }: { lang: LabelLanguage; active: boolean }) {
  const freight = useFreightDesk(active);
  const portwatch = usePortWatchObservations();
  return (
    <FreightSupplyFullView
      lang={lang}
      indices={freight.indices}
      gscpi={freight.gscpi}
      portwatch={portwatch}
      loading={freight.loading}
    />
  );
}

export function SovereignRatesDesk({ lang, active }: { lang: LabelLanguage; active: boolean }) {
  const rates = useSovereignRates(active);
  return <SovereignRatesFullView lang={lang} rows={rates.rows} loading={rates.loading} />;
}
