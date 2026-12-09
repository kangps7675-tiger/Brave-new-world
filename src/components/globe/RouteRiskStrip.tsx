"use client";

import { useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  ALERT_WINDOW_DAYS,
  daysAtSpeed,
  type RouteBrief,
  type RouteOption,
  type RouteOptionId,
  type RouteSegment,
  type SegmentAlert,
} from "@/lib/routeCheck";
import type { RouteSignals } from "@/hooks/useRouteSignals";
import type { ChokeTransitStress } from "@/lib/portWatch";
import { routeMidpoint } from "@/lib/seaRoutes";
import { beaufortFromMs, seaStateBand, windRisk } from "@/lib/seaState";
import { zc } from "@/lib/uiStack";
import { formatWarRiskRate, quotesForRegions, warRiskRegionLabel, type WarRiskQuote } from "@/lib/warRiskQuotes";
import type { FreightIndex } from "@/lib/freightIndicesFetch";
import { RoutePortWatchBadges } from "@/components/globe/RoutePortWatchBadges";
import { clampSpeed } from "@/components/globe/RouteTradeoffCard";

type Props = {
  lang: LabelLanguage;
  brief: RouteBrief;
  selected: RouteOption;
  onSelectOption: (id: RouteOptionId) => void;
  onClose: () => void;
  onFlyTo: (lat: number, lng: number) => void;
  warRisk: WarRiskQuote[] | null;
  warRiskRegions: readonly string[];
  freight: FreightIndex[] | null;
  speedKn: number;
  onSpeedChange: (kn: number) => void;
  transits: Record<string, ChokeTransitStress>;
  portwatchLatestDate: string | null;
  portwatchLoaded: boolean;
  signals: RouteSignals;
};

const RISK_BG: Record<RouteSegment["risk"], string> = {
  high: "bg-rose-600",
  medium: "bg-amber-500",
  low: "bg-sky-600",
  none: "bg-slate-700",
};

const RISK_LABEL: Record<RouteSegment["risk"], { ko: string; en: string }> = {
  high: { ko: "높음", en: "High" },
  medium: { ko: "주의", en: "Caution" },
  low: { ko: "낮음", en: "Low" },
  none: { ko: "특이 없음", en: "None" },
};

const SEA_BAND: Record<string, { ko: string; en: string }> = {
  calm: { ko: "잔잔", en: "Calm" },
  moderate: { ko: "보통", en: "Moderate" },
  rough: { ko: "거칠다", en: "Rough" },
  "very-rough": { ko: "매우 거칠다", en: "Very rough" },
};

const ARROW: Record<string, string> = { up: "▲", down: "▼", flat: "■" };
const ARROW_CLASS: Record<string, string> = {
  up: "text-rose-300",
  down: "text-emerald-300",
  flat: "text-slate-300",
};

function alertDate(at: string | null): string {
  return at ? at.slice(5, 16).replace("T", " ") : "–";
}

/**
 * 화면 하단 항로 위험도 스트립 · 출발 항구부터 도착 항구까지 구간을 거리 비례로 늘어놓고
 * 구간별 위험 등급을 색으로 보여 준다. 구간을 누르면 지도가 그 해역으로 이동하고,
 * 그 구간의 최근 7일 경보 원문과 파고·GPS 교란·위장 선박을 아래에 펼친다.
 */
export function RouteRiskStrip({
  lang,
  brief,
  selected,
  onSelectOption,
  onClose,
  onFlyTo,
  warRisk,
  warRiskRegions,
  freight,
  speedKn,
  onSpeedChange,
  transits,
  portwatchLatestDate,
  portwatchLoaded,
  signals,
}: Props) {
  const en = lang === "en";
  const segments = selected.segments;
  const total = Math.max(1, segments.reduce((s, x) => s + Math.max(1, x.lengthNm), 0));
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = useMemo(() => segments.find((s) => s.id === activeId) ?? null, [segments, activeId]);
  const spd = clampSpeed(speedKn);
  const baseDays = daysAtSpeed(brief.options[0]?.lengthNm ?? selected.lengthNm, spd);

  const premiums = useMemo(() => quotesForRegions(warRisk ?? [], warRiskRegions), [warRisk, warRiskRegions]);

  const shipping = (freight ?? []).filter((f) => ["BDRY", "ZIM", "SBLK"].includes(f.symbol));

  return (
    <section
      aria-label={en ? "Route risk by segment" : "구간별 항로 위험도"}
      className={`route-risk-strip pointer-events-auto fixed inset-x-0 bottom-0 ${zc("panel")} border-t border-sky-300/25 bg-[#050d1a]/97 text-sky-50 shadow-[0_-8px_28px_rgba(0,0,0,0.45)] backdrop-blur-md`}
      data-route-risk-strip
    >
      <div className="mx-auto w-full max-w-[92rem] overflow-y-auto px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 max-h-[72vh]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-caption font-semibold">
              {en ? `${brief.from.en} → ${brief.to.en}` : `${brief.from.ko} → ${brief.to.ko}`}
              <span className="ml-2 font-normal text-sky-100/60">
                {en ? "route risk by segment" : "구간별 위험도"}
              </span>
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-micro text-sky-100/75">
              <span>
                {en ? `~${selected.lengthNm.toLocaleString()} nm` : `약 ${selected.lengthNm.toLocaleString()}해리`}
              </span>
              <span>·</span>
              <span>
                {en
                  ? `~${daysAtSpeed(selected.lengthNm, spd).toFixed(1)} days at ${spd} kn`
                  : `${spd}노트로 약 ${daysAtSpeed(selected.lengthNm, spd).toFixed(1)}일`}
              </span>
              <span>·</span>
              <span>
                {en
                  ? `last 30d: ${selected.strikes30d} attack/boarding/hijack`
                  : `최근 30일 피격·나포·승선 ${selected.strikes30d}건`}
              </span>
              <span>·</span>
              <span>
                {en ? `${selected.riskySegments} risky segments` : `위험 구간 ${selected.riskySegments}개`}
              </span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <label className="flex items-center gap-1 text-micro text-sky-100/75">
              <span className="sr-only">{en ? "Ship speed in knots" : "선박 속력(노트)"}</span>
              <input
                type="number"
                inputMode="numeric"
                min={6}
                max={30}
                step={1}
                value={speedKn}
                onChange={(e) => onSpeedChange(Number(e.target.value))}
                onBlur={(e) => onSpeedChange(clampSpeed(Number(e.target.value)))}
                className="w-11 rounded-sm border border-sky-300/25 bg-sky-950/70 px-1 py-0.5 text-right text-micro text-sky-50"
                aria-label={en ? "Ship speed in knots" : "선박 속력(노트)"}
              />
              <span className="text-sky-100/55">{en ? "kn" : "노트"}</span>
            </label>
            <button
              type="button"
              onClick={onClose}
              aria-label={en ? "Close route risk graph" : "구간 위험도 그래프 닫기"}
              className="rounded px-2 py-0.5 text-caption text-sky-100/80 hover:bg-sky-500/20"
            >
              ×
            </button>
          </div>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-2 text-micro">
          {brief.options.length > 1 ? (
            <div className="flex items-center gap-1" role="group" aria-label={en ? "Route options" : "항로 선택"}>
              {brief.options.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onSelectOption(o.id)}
                  aria-pressed={o.id === selected.id}
                  className={`rounded-sm px-2 py-1 ${
                    o.id === selected.id ? "bg-sky-500/35 font-semibold" : "bg-sky-950/50 hover:bg-sky-500/15"
                  }`}
                >
                  {en ? o.en : o.ko}
                  {o.extraNm > 0 ? (
                    <span className="ml-1 font-normal text-sky-100/60">
                      +{o.extraNm.toLocaleString()}nm
                    </span>
                  ) : null}
                  {o.id !== brief.options[0]?.id ? (
                    <span className="ml-1 font-normal text-amber-200/80">
                      +
                      {Math.max(
                        0,
                        Math.round((daysAtSpeed(o.lengthNm, spd) - baseDays) * 10) / 10,
                      ).toFixed(1)}
                      {en ? "d" : "일"}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}

          <RoutePortWatchBadges
            lang={lang}
            nodeIds={selected.nodeIds}
            transits={transits}
            latestDate={portwatchLatestDate}
            loaded={portwatchLoaded}
          />

          {premiums.length > 0 ? (
            <span className="flex flex-wrap items-center gap-1 text-sky-100/80">
              <span className="text-sky-200/70">{en ? "War-risk (reported)" : "전쟁위험 보험료(보도)"}</span>
              {premiums.map((q) => (
                <a
                  key={q.id}
                  href={q.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${q.outlet ?? "news"} · ${q.headline}`}
                  className="rounded-sm bg-amber-500/15 px-1.5 py-0.5 text-amber-100 underline-offset-2 hover:underline"
                >
                  {warRiskRegionLabel(q.region, en)} {formatWarRiskRate(q)}
                </a>
              ))}
            </span>
          ) : warRisk !== null ? (
            <span className="text-sky-100/55">
              {en ? "No premium figure reported for this route." : "이 항로 해역의 보험료 보도가 없습니다."}
            </span>
          ) : null}

          {shipping.length > 0 ? (
            <span className="flex flex-wrap items-center gap-1 text-sky-100/80">
              <span className="text-sky-200/70">{en ? "Freight proxies" : "해상운임 지표"}</span>
              {shipping.map((f) => (
                <span key={f.symbol} className="rounded-sm bg-sky-500/15 px-1.5 py-0.5">
                  {f.symbol} {f.value ? f.value.toFixed(2) : "–"}
                  <span className={`ml-1 ${ARROW_CLASS[f.changePercent > 0 ? "up" : f.changePercent < 0 ? "down" : "flat"]}`}>
                    {ARROW[f.changePercent > 0 ? "up" : f.changePercent < 0 ? "down" : "flat"]}
                    {Math.abs(f.changePercent).toFixed(1)}%
                  </span>
                </span>
              ))}
            </span>
          ) : null}
        </div>

        <div className="mt-2 flex h-9 w-full items-stretch gap-[2px]" role="group" aria-label={en ? "Segments" : "구간"}>
          {segments.map((s) => {
            const w = (Math.max(1, s.lengthNm) / total) * 100;
            const mid = routeMidpoint(s.points);
            const gps = signals.gps[s.id];
            const gpsBadge = gps && gps.high + gps.medium > 0 ? gps.high + gps.medium : 0;
            const label = en
              ? `${s.en} · ${RISK_LABEL[s.risk].en} · ${s.strikes30d} attacks in 30d · ${s.warnings} warnings · ${s.recentAlerts.length} alerts in ${ALERT_WINDOW_DAYS}d`
              : `${s.ko} · ${RISK_LABEL[s.risk].ko} · 최근 30일 피격 ${s.strikes30d}건 · 항행경보 ${s.warnings}건 · 최근 ${ALERT_WINDOW_DAYS}일 경보 ${s.recentAlerts.length}건`;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setActiveId((cur) => (cur === s.id ? null : s.id));
                  onFlyTo(mid.lat, mid.lng);
                }}
                title={label}
                aria-label={label}
                aria-pressed={activeId === s.id}
                className={`route-risk-seg group relative min-w-[2px] rounded-sm ${RISK_BG[s.risk]} opacity-90 outline-offset-2 transition-opacity hover:opacity-100 motion-reduce:transition-none ${
                  activeId === s.id ? "opacity-100 ring-2 ring-sky-200" : ""
                }`}
                style={{ width: `${w}%` }}
              >
                {w > 7 ? (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden px-1 text-micro font-semibold text-white/90">
                    <span className="truncate">{en ? s.en.split(" → ")[0] : s.ko.split(" → ")[0]}</span>
                  </span>
                ) : null}
                {gpsBadge > 0 ? (
                  <span
                    className="pointer-events-none absolute -top-1 right-0 rounded-sm bg-violet-600/90 px-0.5 text-micro font-semibold leading-none text-white"
                    aria-hidden
                  >
                    GPS
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {active ? (
          <SegmentDetail
            lang={lang}
            segment={active}
            brief={brief}
            speedKn={spd}
            sea={signals.sea[active.id] ?? null}
            gps={signals.gps[active.id] ?? null}
            disguised={signals.disguised[active.id] ?? null}
            gpsDate={signals.gpsDate}
            seaUnavailable={signals.seaUnavailable}
            onClose={() => setActiveId(null)}
          />
        ) : (
          <p className="mt-1 text-micro text-sky-100/45">
            {en
              ? "Tap a segment to see the last 7 days of alerts, sea state and GPS jamming."
              : "구간을 누르면 최근 7일 경보 원문과 파고·GPS 교란을 볼 수 있습니다."}
          </p>
        )}

        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-micro text-sky-100/60">
          <span className="flex items-center gap-2">
            <span className="flex items-center gap-1">
              <i className={`inline-block h-2 w-2 rounded-sm ${RISK_BG.high}`} aria-hidden />
              {en ? "High" : "높음"}
            </span>
            <span className="flex items-center gap-1">
              <i className={`inline-block h-2 w-2 rounded-sm ${RISK_BG.medium}`} aria-hidden />
              {en ? "Caution" : "주의"}
            </span>
            <span className="flex items-center gap-1">
              <i className={`inline-block h-2 w-2 rounded-sm ${RISK_BG.low}`} aria-hidden />
              {en ? "Low" : "낮음"}
            </span>
            <span className="flex items-center gap-1">
              <i className={`inline-block h-2 w-2 rounded-sm ${RISK_BG.none}`} aria-hidden />
              {en ? "None" : "특이 없음"}
            </span>
          </span>
          <span className="truncate">
            {selected.via.length > 0
              ? `${en ? "via" : "경유"} ${selected.via.map((v) => (en ? v.en : v.ko)).join(" · ")}`
              : en
                ? "no chokepoint on this route"
                : "이 항로는 큰 길목을 지나지 않습니다"}
          </span>
        </div>
        {!brief.warningsFresh ? (
          <p className="mt-1 text-micro text-amber-200/70">
            {en
              ? "Navigation warnings are stale; they are shown for reference only and not counted in the risk grade."
              : "항행경보는 갱신이 지연되어 참고로만 표시하고 위험 등급에는 넣지 않았습니다."}
          </p>
        ) : null}
      </div>
    </section>
  );
}

type DetailProps = {
  lang: LabelLanguage;
  segment: RouteSegment;
  brief: RouteBrief;
  speedKn: number;
  sea: import("@/lib/seaState").SeaStatePoint | null;
  gps: import("@/lib/routeSignals").GpsJamSignal | null;
  disguised: import("@/lib/routeSignals").DisguisedSignal | null;
  gpsDate: string | null;
  seaUnavailable: boolean;
  onClose: () => void;
};

function SegmentDetail({ lang, segment, brief, speedKn, sea, gps, disguised, gpsDate, seaUnavailable, onClose }: DetailProps) {
  const en = lang === "en";
  const band = sea ? seaStateBand(sea.hsM) : null;
  const wind = sea ? windRisk(sea) : null;
  const bft = sea ? beaufortFromMs(sea.windMs) : null;

  return (
    <div className="mt-2 rounded-sm border border-sky-300/20 bg-sky-950/55 p-2" data-route-segment-detail>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-micro font-semibold text-sky-50">
          {en ? segment.en : segment.ko}
          <span className="ml-1.5 font-normal text-sky-100/60">
            {en
              ? `${segment.lengthNm.toLocaleString()} nm · ${daysAtSpeed(segment.lengthNm, speedKn).toFixed(1)} d · ${RISK_LABEL[segment.risk].en}`
              : `${segment.lengthNm.toLocaleString()}해리 · ${daysAtSpeed(segment.lengthNm, speedKn).toFixed(1)}일 · ${RISK_LABEL[segment.risk].ko}`}
          </span>
        </p>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded px-1 text-micro text-sky-100/70 hover:bg-sky-500/20"
          aria-label={en ? "Close segment detail" : "구간 상세 닫기"}
        >
          ×
        </button>
      </div>

      <div className="mt-1 grid gap-2 md:grid-cols-3">
        <div className="md:col-span-2">
          <p className="text-micro font-semibold text-sky-200/85">
            {en ? `Alerts near this segment · last ${ALERT_WINDOW_DAYS} days` : `이 구간 근처 경보 · 최근 ${ALERT_WINDOW_DAYS}일`}
            <span className="ml-1 font-normal text-sky-100/45">
              {en ? `(${brief.bufferNm} nm of the line)` : `(항로 ${brief.bufferNm}해리 안)`}
            </span>
          </p>
          {segment.recentAlerts.length > 0 ? (
            <ul className="mt-0.5 max-h-36 space-y-0.5 overflow-y-auto pr-1">
              {segment.recentAlerts.map((a) => (
                <AlertRow key={`${a.kind}-${a.id}`} alert={a} en={en} />
              ))}
            </ul>
          ) : (
            <p className="mt-0.5 text-micro text-sky-100/55">
              {en
                ? "No UKMTO or navigation alert in the data for this window."
                : "자료에 이 기간 UKMTO·항행경보가 없습니다."}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <div>
            <p className="text-micro font-semibold text-sky-200/85">{en ? "Sea state now" : "지금 해상 상태"}</p>
            {sea ? (
              <p className="text-micro text-sky-100/85">
                {sea.hsM !== null ? (
                  <>
                    {en ? "Wave " : "파고 "}
                    <span className="font-semibold text-sky-50">{sea.hsM.toFixed(1)}m</span>
                    {band ? ` (${en ? SEA_BAND[band].en : SEA_BAND[band].ko})` : ""}
                  </>
                ) : (
                  <span className="text-sky-100/55">{en ? "No wave value" : "파고 값 없음"}</span>
                )}
                {sea.windMs !== null ? (
                  <>
                    {" · "}
                    {en ? "wind " : "바람 "}
                    {sea.windMs.toFixed(1)}m/s
                    {bft !== null ? ` (${bft}B)` : ""}
                  </>
                ) : null}
              </p>
            ) : (
              <p className="text-micro text-sky-100/55">
                {seaUnavailable ? (en ? "Sea state unavailable" : "파고 자료를 받지 못했습니다") : (en ? "loading" : "불러오는 중")}
              </p>
            )}
            {wind ? (
              <span
                className={`mt-0.5 inline-block rounded-sm px-1.5 py-0.5 text-micro ${
                  wind === "gale" ? "bg-rose-600/30 text-rose-100" : "bg-amber-500/25 text-amber-100"
                }`}
              >
                {wind === "gale" ? (en ? "Gale" : "강풍 경보") : en ? "Strong wind" : "강풍 주의"}
              </span>
            ) : null}
            {sea?.at ? (
              <p className="text-micro text-sky-100/40">
                {en ? `model ${sea.at.slice(5, 16).replace("T", " ")} UTC` : `모델값 ${sea.at.slice(5, 16).replace("T", " ")} UTC`}
              </p>
            ) : null}
          </div>

          <div>
            <p className="text-micro font-semibold text-sky-200/85">{en ? "GPS jamming" : "GPS 교란"}</p>
            {gps ? (
              gps.high + gps.medium > 0 ? (
                <p className="text-micro text-sky-100/85">
                  {en ? "cells " : "셀 "}
                  <span className="font-semibold text-violet-200">{gps.high + gps.medium}</span>
                  {gps.high > 0 ? ` (${en ? "high " : "높음 "}${gps.high})` : ""}
                  {gps.worstRatio !== null ? ` · ${en ? "worst " : "최고 "}${Math.round(gps.worstRatio * 100)}%` : ""}
                </p>
              ) : (
                <p className="text-micro text-sky-100/55">{en ? "No jamming cells nearby" : "근처 교란 셀 없음"}</p>
              )
            ) : (
              <p className="text-micro text-sky-100/55">{en ? "loading" : "불러오는 중"}</p>
            )}
            {gpsDate ? (
              <p className="text-micro text-sky-100/40">
                {en ? `GPSJam ${gpsDate} · aircraft reports` : `GPSJam ${gpsDate} · 항공기 보고`}
              </p>
            ) : null}
          </div>

          <div>
            <p className="text-micro font-semibold text-sky-200/85">{en ? "Disguised vessels" : "위장·암흑 선단"}</p>
            {disguised ? (
              disguised.count > 0 ? (
                <p className="text-micro text-sky-100/85">
                  <span className="font-semibold text-amber-100">{disguised.count}</span>
                  {en ? " nearby" : "척 근처"}
                  {disguised.sanctionsMatched > 0
                    ? en
                      ? ` · ${disguised.sanctionsMatched} sanctioned`
                      : ` · 제재 매칭 ${disguised.sanctionsMatched}`
                    : ""}
                  <span className="block truncate text-sky-100/60">{disguised.names.join(" · ")}</span>
                </p>
              ) : (
                <p className="text-micro text-sky-100/55">{en ? "None nearby" : "근처 없음"}</p>
              )
            ) : (
              <p className="text-micro text-sky-100/55">{en ? "loading" : "불러오는 중"}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AlertRow({ alert, en }: { alert: SegmentAlert; en: boolean }) {
  const attack = alert.kind === "attack";
  return (
    <li className="flex items-start gap-1.5 text-micro leading-snug text-sky-100/85">
      <span
        className={`mt-0.5 shrink-0 rounded-sm px-1 text-micro font-semibold ${
          attack ? "bg-rose-600/35 text-rose-100" : "bg-amber-500/25 text-amber-100"
        }`}
      >
        {attack ? (en ? alert.type : ukmtoKo(alert.type)) : "NAVAREA"}
      </span>
      <span className="shrink-0 tabular-nums text-sky-100/50">{alertDate(alert.at)}</span>
      <span className="min-w-0 flex-1">{alert.text}</span>
      <span className="shrink-0 text-sky-100/40">
        {alert.source}
        {alert.distanceNm > 0 ? ` · ${alert.distanceNm}nm` : ""}
      </span>
    </li>
  );
}

function ukmtoKo(type: string): string {
  switch (type) {
    case "Attack":
      return "피격";
    case "Hijack":
      return "나포";
    case "Boarding":
      return "승선";
    case "Suspicious Activity":
      return "의심활동";
    case "Advisory":
      return "권고";
    default:
      return type;
  }
}
