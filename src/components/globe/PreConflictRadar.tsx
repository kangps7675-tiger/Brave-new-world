"use client";

import { useState } from "react";
import { TraderWatchlistPinButton } from "@/components/globe/TraderWatchlistPinButton";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  MARKET_MOVE_MIN_PP,
  PRECONFLICT_AXES,
  preConflictAxisDef,
  preConflictStateLabel,
  type PreConflictAxisResult,
  type PreConflictAxisState,
  type PreConflictRadar as PreConflictRadarData,
  type PreConflictRadarRow,
} from "@/lib/preConflictConvergence";
import {
  AIRLIFT_MIN_HEAVY_COUNT,
  AIS_MILITARY_MIN_COUNT,
  PREPOSITIONING_CONDITIONS,
  VOLATILITY_SPIKE_MIN_PCT,
  prepositioningStatusLabel,
  type MilitaryPrepositioningBoard,
  type MilitaryPrepositioningRow,
  type PrepositioningConditionResult,
  type PrepositioningStatus,
} from "@/lib/militaryPrepositioning";

const TERM = {
  panel: "#0f172a",
  line: "#334155",
  amber: "#f59e0b",
  cyan: "#22d3ee",
  red: "#f87171",
  green: "#34d399",
  slate: "#94a3b8",
} as const;

/** 화약고가 21곳으로 늘어 초기에는 활성 축 순 상위 8곳만 펼쳐 보인다. 나머지는 토글로 펼친다. */
export const PRECONFLICT_INITIAL_VISIBLE = 8;

const STATE_COLOR: Record<PreConflictAxisState, string> = {
  active: TERM.red,
  clear: TERM.green,
  unknown: TERM.slate,
};

const PREP_STATUS_COLOR: Record<PrepositioningStatus, string> = {
  observed: TERM.red,
  clear: TERM.green,
  unknown: TERM.slate,
};

const FOCUSABLE_BTN =
  "inline-flex items-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termText transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber";

function evidenceTime(at: string | null): string | null {
  if (!at) return null;
  const trimmed = at.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  if (Number.isFinite(ms)) {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}Z`;
  }
  return /^\d{4}-\d{2}-\d{2}/.test(trimmed) ? trimmed.slice(5, 10) : trimmed.slice(0, 16);
}

export type PreConflictRadarProps = {
  radar: PreConflictRadarData;
  /** 화약고별 군사행동·침공 사전 준비 5대 조건 대조 결과. 없으면 체크리스트를 그리지 않는다 */
  prepositioning?: MilitaryPrepositioningBoard | null;
  lang: LabelLanguage;
  loading?: boolean;
  onFlyTo?: (lat: number, lng: number, altitude?: number) => void;
  /** 「전쟁사 반례 대조」 버튼 — 그 화약고의 사전 준비 프리셋으로 WarHistoryAnalogModal을 연다 */
  onOpenWarHistory?: (row: MilitaryPrepositioningRow) => void;
  /** 초기부터 전체 화약고 목록을 펼쳐 둘지(기본은 상위 N곳만) */
  defaultExpanded?: boolean;
};

function AxisRow({ en, axis }: { en: boolean; axis: PreConflictAxisResult }) {
  const def = preConflictAxisDef(axis.id);
  const color = STATE_COLOR[axis.state];
  return (
    <li
      data-preconf-axis={axis.id}
      data-preconf-axis-state={axis.state}
      className="border-b border-cv-termLine py-1.5 last:border-b-0"
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span
          className="inline-flex shrink-0 items-center gap-1 font-mono text-micro font-semibold leading-none"
          style={{ color }}
        >
          <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: color }} />
          {preConflictStateLabel(axis.state, en ? "en" : "ko")}
        </span>
        <span className="text-micro font-semibold text-cv-termText">{en ? def.labelEn : def.labelKo}</span>
        <span className="font-mono text-micro text-cv-termText2">{en ? axis.detailEn : axis.detailKo}</span>
      </div>
      {axis.evidence.length > 0 ? (
        <ul className="mt-1 space-y-1 pl-2">
          {axis.evidence.map((ev, i) => {
            const when = evidenceTime(ev.at);
            const label = en ? ev.labelEn : ev.labelKo;
            return (
              <li key={i} data-preconf-evidence={ev.source} className="text-micro leading-snug text-cv-termText2">
                <span className="font-mono text-micro text-cv-termMuted">
                  [{ev.source}
                  {when ? ` · ${when}` : ""}]{" "}
                </span>
                {ev.url ? (
                  <a
                    href={ev.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-1 underline-offset-2 hover:text-cv-amberText"
                  >
                    {label} ↗
                  </a>
                ) : (
                  <span>{label}</span>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </li>
  );
}

function PrepConditionRow({ condition, en }: { condition: PrepositioningConditionResult; en: boolean }) {
  const def = PREPOSITIONING_CONDITIONS.find((c) => c.id === condition.id);
  const color = PREP_STATUS_COLOR[condition.status];
  return (
    <li
      data-prepost-condition={condition.id}
      data-prepost-status={condition.status}
      data-prepost-observed={condition.observed ? "true" : "false"}
      className="border-b border-cv-termLine/60 py-1 last:border-b-0"
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span
          className="inline-flex shrink-0 items-center gap-1 font-mono text-micro font-semibold leading-none"
          style={{ color }}
        >
          <span
            aria-hidden
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={condition.observed ? { background: color } : { border: `1px solid ${color}` }}
          />
          {prepositioningStatusLabel(condition.status, en ? "en" : "ko")}
        </span>
        <span className="text-micro font-semibold text-cv-termText">{en ? def?.labelEn : def?.labelKo}</span>
      </div>
      <p
        data-prepost-detail={condition.id}
        className="mt-0.5 text-micro leading-snug text-cv-termText2"
      >
        {en ? condition.detailEn : condition.detailKo}
      </p>
      {condition.aisShadow ? (
        <p
          data-prepost-ais-shadow={condition.id}
          className="mt-0.5 font-mono text-micro leading-snug text-cv-amberText"
        >
          {en
            ? "Terrestrial AIS shadow (0–1 vessels or stale) — cross-observed via UKMTO · NAVAREA · carrier reroute"
            : "지상 AIS 음영(0~1척 또는 갱신 지연) — UKMTO·NAVAREA·선사 우회로 교차 관측 중"}
        </p>
      ) : null}
      <p className="font-mono text-micro text-cv-termMuted">
        [{condition.source}]
        {condition.url ? (
          <>
            {" "}
            <a
              href={condition.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-1 underline-offset-2 hover:text-cv-amberText"
            >
              {en ? "source" : "근거"} ↗
            </a>
          </>
        ) : null}
      </p>
    </li>
  );
}

/** 군사행동·침공 사전 준비 5대 조건 체크리스트 — 관측 N/5 와 미관측 항목을 그대로 적는다 */
function PrepositioningChecklist({
  row,
  en,
  onOpenWarHistory,
}: {
  row: MilitaryPrepositioningRow;
  en: boolean;
  onOpenWarHistory?: (row: MilitaryPrepositioningRow) => void;
}) {
  const strong = row.observedCount >= 3;
  return (
    <section
      data-prepost-checklist={row.id}
      className="mb-2 rounded-[2px] border border-cv-termLine bg-cv-termPanel/60"
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-b border-cv-termLine px-2 py-1.5">
        <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.06em]" style={{ color: TERM.amber }}>
          {en ? "Military pre-positioning checklist" : "군사행동·침공 사전 준비 조건"}
        </h4>
        <span
          data-prepost-count={row.id}
          className="font-mono text-micro font-semibold"
          style={{ color: row.observedCount > 0 ? TERM.red : TERM.slate }}
        >
          {en
            ? `observed ${row.observedCount}/5${row.unknownCount > 0 ? ` · no data ${row.unknownCount}` : ""}`
            : `관측 ${row.observedCount}/5${row.unknownCount > 0 ? ` · 미관측 ${row.unknownCount}` : ""}`}
        </span>
        <span className="ml-auto font-mono text-micro text-cv-termMuted">
          {en ? "Not a probability" : "확률 아님"}
        </span>
      </div>
      <ul className="px-2 py-1">
        {row.conditions.map((condition) => (
          <PrepConditionRow key={condition.id} condition={condition} en={en} />
        ))}
      </ul>
      {onOpenWarHistory ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cv-termLine px-2 py-1.5">
          <span className="font-mono text-micro leading-snug text-cv-termMuted">
            {en
              ? "Compare with past wars that broke out and counter-cases that pulled back."
              : "발발한 전쟁 사례와 불발·되돌림 반례를 나란히 맞대 봅니다."}
          </span>
          <button
            type="button"
            data-prepost-warhistory={row.id}
            data-prepost-warhistory-strong={strong ? "true" : "false"}
            onClick={() => onOpenWarHistory(row)}
            className={
              strong
                ? `${FOCUSABLE_BTN} border-cv-amber/80 text-cv-amberText`
                : FOCUSABLE_BTN
            }
          >
            {en ? "Compare war-history counter-cases" : "전쟁사 반례 대조"}
          </button>
        </div>
      ) : null}
    </section>
  );
}

function RadarRow({
  row,
  rank,
  en,
  open,
  prep,
  onFlyTo,
  onOpenWarHistory,
}: {
  row: PreConflictRadarRow;
  rank: number;
  en: boolean;
  open: boolean;
  prep: MilitaryPrepositioningRow | null;
  onFlyTo?: (lat: number, lng: number, altitude?: number) => void;
  onOpenWarHistory?: (row: MilitaryPrepositioningRow) => void;
}) {
  const countLabel = en
    ? `${row.activeCount}/6 on${row.unknownCount > 0 ? ` · ${row.unknownCount} unavailable` : ""}`
    : `${row.activeCount}/6 활성${row.unknownCount > 0 ? ` · 확인 불가 ${row.unknownCount}` : ""}`;
  return (
    <li>
      <details
        data-preconf-row={row.id}
        data-preconf-active={row.activeCount}
        data-preconf-unknown={row.unknownCount}
        open={open}
        className="group rounded-[2px] border border-cv-termLine bg-cv-termPanel"
      >
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-2 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber [&::-webkit-details-marker]:hidden">
          <span className="font-mono text-micro tabular-nums text-cv-termMuted">{String(rank).padStart(2, "0")}</span>
          <span className="text-micro font-semibold text-cv-termText">{en ? row.nameEn : row.nameKo}</span>
          <span className="min-w-0 truncate font-mono text-micro text-cv-termMuted">{en ? row.placeEn : row.placeKo}</span>
          <span className="ml-auto flex items-center gap-1.5">
            <span className="flex items-center gap-0.5" aria-hidden>
              {PRECONFLICT_AXES.map((a) => {
                const state = row.axes.find((x) => x.id === a.id)?.state ?? "unknown";
                return (
                  <span
                    key={a.id}
                    data-preconf-dot={a.id}
                    data-preconf-dot-state={state}
                    title={`${en ? a.labelEn : a.labelKo} · ${preConflictStateLabel(state, en ? "en" : "ko")}`}
                    className="inline-block h-2 w-2 rounded-[1px] border"
                    style={
                      state === "active"
                        ? { borderColor: TERM.red, background: TERM.red }
                        : state === "clear"
                          ? { borderColor: TERM.line, background: "rgba(52,211,153,0.25)" }
                          : { borderColor: TERM.slate, background: "transparent" }
                    }
                  />
                );
              })}
            </span>
            <span
              data-preconf-count={row.id}
              className="rounded-[2px] border border-cv-termLine px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
              style={{ color: row.activeCount > 0 ? TERM.red : TERM.slate }}
            >
              {countLabel}
            </span>
            {prep ? (
              <span
                data-prepost-row-count={row.id}
                className="rounded-[2px] border border-cv-termLine px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
                style={{ color: prep.observedCount > 0 ? TERM.amber : TERM.slate }}
              >
                {en ? `prep ${prep.observedCount}/5` : `사전준비 ${prep.observedCount}/5`}
              </span>
            ) : null}
            <TraderWatchlistPinButton
              kind="flashpoint"
              id={row.id}
              label={en ? row.nameEn : row.nameKo}
              lang={en ? "en" : "ko"}
            />
          </span>
        </summary>
        <div className="border-t border-cv-termLine bg-cv-termBg px-2.5 py-2">
          {prep ? (
            <PrepositioningChecklist row={prep} en={en} onOpenWarHistory={onOpenWarHistory} />
          ) : null}
          <p className="mb-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-termMuted">
            {en ? "Simultaneous signal axes" : "동시 징후 6축"}
          </p>
          <ul className="space-y-0">
            {row.axes.map((axis) => (
              <AxisRow key={axis.id} en={en} axis={axis} />
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-micro text-cv-termMuted">
              {row.lat.toFixed(2)}°, {row.lng.toFixed(2)}°
            </span>
            {onFlyTo ? (
              <button
                type="button"
                data-preconf-flyto={row.id}
                onClick={() => onFlyTo(row.lat, row.lng, 0.55)}
                className={FOCUSABLE_BTN}
              >
                {en ? "Show on globe" : "지구본에서 보기"}
              </button>
            ) : null}
          </div>
        </div>
      </details>
    </li>
  );
}

export function PreConflictRadar({
  radar,
  prepositioning = null,
  lang,
  loading = false,
  onFlyTo,
  onOpenWarHistory,
  defaultExpanded = false,
}: PreConflictRadarProps) {
  const en = lang === "en";
  const rows = radar.rows;
  const topActive = rows.some((r) => r.activeCount > 0);
  const prepById = new Map((prepositioning?.rows ?? []).map((r) => [r.id, r]));
  const [showAll, setShowAll] = useState(defaultExpanded);
  const hiddenRows = showAll ? [] : rows.slice(PRECONFLICT_INITIAL_VISIBLE);
  const visibleRows = showAll ? rows : rows.slice(0, PRECONFLICT_INITIAL_VISIBLE);
  const hiddenCount = hiddenRows.length;
  const hiddenActiveCount = hiddenRows.filter((r) => r.activeCount > 0).length;
  const hiddenPrepCount = hiddenRows.filter((r) => (prepById.get(r.id)?.observedCount ?? 0) > 0).length;

  return (
    <section data-preconf-radar className="rounded-[2px] border border-cv-termLine bg-cv-termBg p-3">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 className="font-mono text-caption font-semibold uppercase tracking-[0.06em]" style={{ color: TERM.amber }}>
          {en ? "Pre-Conflict Convergence Radar" : "화약고 동시 징후 레이더"}
        </h3>
        <span className="font-mono text-micro text-cv-termMuted">
          {en ? `${rows.length} latent flashpoints · simultaneous observed signals` : `미발화 잠재 화약고 ${rows.length}곳 · 실측 신호 동시 점등`}
        </span>
        <span className="ml-auto font-mono text-micro text-cv-termMuted" data-preconf-sort-note>
          {loading
            ? en
              ? "Loading signals…"
              : "자료 받는 중…"
            : en
              ? "Sorted by count of active axes"
              : "활성 축이 많은 순서"}
        </span>
      </div>
      <p className="mt-1 font-mono text-micro leading-relaxed text-cv-termText2" data-preconf-disclaimer>
        {en
          ? `Not a probability score. Counts how many of six observed signal axes are on at the same time within the last ${radar.windowHours} hours. Axes with no data are shown as unavailable, not as zero.`
          : `예측 점수가 아닙니다. 최근 ${radar.windowHours}시간 안에 실제로 관측된 신호 6개 축 가운데 몇 개가 동시에 켜졌는지만 셉니다. 받지 못한 축은 0이 아니라 확인 불가로 따로 적습니다.`}
      </p>
      {!topActive && !loading ? (
        <p className="mt-1.5 font-mono text-micro leading-relaxed text-cv-termMuted" data-preconf-empty>
          {en
            ? "No flashpoint has an active observed signal right now. Rows still show which axes are unavailable."
            : "지금은 활성으로 잡힌 축이 있는 화약고가 없습니다. 줄마다 어느 축이 확인 불가인지 그대로 적습니다."}
        </p>
      ) : null}
      <ul className="mt-2 space-y-1.5" data-preconf-rows>
        {visibleRows.map((row, i) => (
          <RadarRow
            key={row.id}
            row={row}
            rank={i + 1}
            en={en}
            open={i === 0 && row.activeCount > 0}
            prep={prepById.get(row.id) ?? null}
            onFlyTo={onFlyTo}
            onOpenWarHistory={onOpenWarHistory}
          />
        ))}
      </ul>
      {hiddenCount > 0 || showAll ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1" data-preconf-collapse>
          <span className="font-mono text-micro text-cv-termMuted" data-preconf-collapse-summary>
            {showAll
              ? en
                ? `Showing all ${rows.length} flashpoints`
                : `전체 ${rows.length}곳 표시 중`
              : en
                ? `Top ${visibleRows.length} shown · ${hiddenCount} collapsed${hiddenActiveCount > 0 ? ` (${hiddenActiveCount} with active axes)` : ""}${hiddenPrepCount > 0 ? ` · ${hiddenPrepCount} with observed prep` : ""}`
                : `상위 ${visibleRows.length}곳 표시 · 나머지 ${hiddenCount}곳 접힘${hiddenActiveCount > 0 ? ` (활성 ${hiddenActiveCount}곳)` : ""}${hiddenPrepCount > 0 ? ` · 사전준비 관측 ${hiddenPrepCount}곳` : ""}`}
          </span>
          <button
            type="button"
            data-preconf-toggle
            data-preconf-expanded={showAll ? "true" : "false"}
            aria-expanded={showAll}
            onClick={() => setShowAll((v) => !v)}
            className={`${FOCUSABLE_BTN} border-cv-amber/60 text-cv-amberText`}
          >
            {showAll
              ? en
                ? "Collapse list"
                : "목록 접기"
              : en
                ? `Show all ${rows.length} flashpoints`
                : `전체 ${rows.length}곳 보기`}
          </button>
        </div>
      ) : null}
      <p className="mt-2 font-mono text-micro leading-relaxed text-cv-termMuted" data-preconf-sources>
        {en
          ? "Sources: ADS-B (adsb.lol · ADSBexchange) · GPSJam.org · JHOD/NGA NAVAREA · exercise notices · RIPE NCC RIPEstat (non-commercial) · USGS · NASA FIRMS · Polymarket/Kalshi · FAA TFR · Tier 1 reports. Live snapshots are counted as they are now; reports use the last 48 hours and market moves the last 24 hours. The NOTAM feed covers US FAA airspace only."
          : "출처: ADS-B(adsb.lol · ADSBexchange) · GPSJam.org · JHOD·NGA NAVAREA · 훈련 공시 · RIPE NCC RIPEstat(비상업) · USGS · NASA FIRMS · Polymarket·Kalshi · FAA TFR · Tier 1 보도. 항적·GPS·BGP·훈련·NAVAREA는 지금 스냅숏 그대로, 보도는 최근 48시간, 시장 변동은 24시간을 셉니다. NOTAM 피드는 미국 FAA 공역만 다룹니다."}
      </p>
      {prepositioning ? (
        <p className="mt-1 font-mono text-micro leading-relaxed text-cv-termMuted" data-prepost-method>
          {en
            ? `Pre-positioning checklist counts only facts observed in the same feeds plus DSCA FMS (Federal Register), US official docs, UKMTO, AIS and ^VIX/^OVX. When terrestrial AIS is in shadow (0–1 vessels or stale), the maritime row is cross-observed via UKMTO, NAVAREA and carrier reroute/suspension reports. No baseline is kept for a "surge", so fixed thresholds stand in: heavy airlift ${AIRLIFT_MIN_HEAVY_COUNT}+, naval vessels ${AIS_MILITARY_MIN_COUNT}+, 24h market move ±${MARKET_MOVE_MIN_PP}pp, ^VIX +${VOLATILITY_SPIKE_MIN_PCT["^VIX"]}%, ^OVX +${VOLATILITY_SPIKE_MIN_PCT["^OVX"]}%. AIS does not judge a drop or rerouting. Not a probability.`
            : `사전 준비 체크리스트는 같은 자료에 DSCA FMS(연방관보)·미 공식문서·UKMTO·AIS·^VIX/^OVX를 더해 실제로 걸린 사실만 셉니다. 지상 AIS가 음영(0~1척 또는 갱신 지연)일 때는 UKMTO·NAVAREA·선사 우회·중단 보도로 교차 관측합니다. 「평소 대비 급증」은 기준선을 보관하지 않아 절대 임계값으로 대신합니다: 수송·급유기 ${AIRLIFT_MIN_HEAVY_COUNT}대 이상, 군함 ${AIS_MILITARY_MIN_COUNT}척 이상, 24h 시장 변동 ±${MARKET_MOVE_MIN_PP}%p, ^VIX +${VOLATILITY_SPIKE_MIN_PCT["^VIX"]}%, ^OVX +${VOLATILITY_SPIKE_MIN_PCT["^OVX"]}%. AIS는 통항량 급감·우회를 판정하지 않습니다. 확률이 아닙니다.`}
        </p>
      ) : null}
    </section>
  );
}

export default PreConflictRadar;
