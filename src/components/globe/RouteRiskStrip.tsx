"use client";

import { useMemo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { RouteBrief, RouteOption, RouteOptionId, RouteSegment } from "@/lib/routeCheck";
import { routeMidpoint } from "@/lib/seaRoutes";
import { zc } from "@/lib/uiStack";
import { formatWarRiskRate, quotesForRegions, warRiskRegionLabel, type WarRiskQuote } from "@/lib/warRiskQuotes";
import type { FreightIndex } from "@/lib/freightIndicesFetch";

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

const ARROW: Record<string, string> = { up: "▲", down: "▼", flat: "■" };
const ARROW_CLASS: Record<string, string> = {
  up: "text-rose-300",
  down: "text-emerald-300",
  flat: "text-slate-300",
};

/**
 * 화면 하단 항로 위험도 스트립 — 출발 항구부터 도착 항구까지 구간을 거리 비례로 늘어놓고
 * 구간별 위험 등급을 색으로 보여 준다. 구간을 누르면 지도가 그 해역으로 이동한다.
 * 열려 있는 동안 하단 뉴스 시트는 아래로 물러난다(GlobeDashboard가 상태를 구독).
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
}: Props) {
  const en = lang === "en";
  const segments = selected.segments;
  const total = Math.max(1, segments.reduce((s, x) => s + Math.max(1, x.lengthNm), 0));

  const premiums = useMemo(() => quotesForRegions(warRisk ?? [], warRiskRegions), [warRisk, warRiskRegions]);

  const shipping = (freight ?? []).filter((f) => ["BDRY", "ZIM", "SBLK"].includes(f.symbol));

  return (
    <section
      aria-label={en ? "Route risk by segment" : "구간별 항로 위험도"}
      className={`route-risk-strip pointer-events-auto fixed inset-x-0 bottom-0 ${zc("panel")} border-t border-sky-300/25 bg-[#050d1a]/97 text-sky-50 shadow-[0_-8px_28px_rgba(0,0,0,0.45)] backdrop-blur-md`}
      data-route-risk-strip
    >
      <div className="mx-auto w-full max-w-[92rem] px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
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
              <span>{en ? `~${selected.days} days` : `약 ${selected.days}일`}</span>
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
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? "Close route risk graph" : "구간 위험도 그래프 닫기"}
            className="shrink-0 rounded px-2 py-0.5 text-caption text-sky-100/80 hover:bg-sky-500/20"
          >
            ×
          </button>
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
                </button>
              ))}
            </div>
          ) : null}

          {premiums.length > 0 ? (
            <span className="flex flex-wrap items-center gap-1 text-sky-100/80">
              <span className="text-sky-200/70">{en ? "War-risk (reported)" : "전쟁위험 보험료(보도)"}</span>
              {premiums.map((q) => (
                <a
                  key={q.id}
                  href={q.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${q.outlet ?? "news"} — ${q.headline}`}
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
                  {f.symbol} {f.value ? f.value.toFixed(2) : "—"}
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
            const label = en
              ? `${s.en} · ${RISK_LABEL[s.risk].en} · ${s.strikes30d} attacks in 30d · ${s.warnings} warnings`
              : `${s.ko} · ${RISK_LABEL[s.risk].ko} · 최근 30일 피격 ${s.strikes30d}건 · 항행경보 ${s.warnings}건`;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onFlyTo(mid.lat, mid.lng)}
                title={label}
                aria-label={label}
                className={`route-risk-seg group relative min-w-[2px] rounded-sm ${RISK_BG[s.risk]} opacity-90 transition-opacity hover:opacity-100 motion-reduce:transition-none`}
                style={{ width: `${w}%` }}
              >
                {w > 7 ? (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden px-1 text-micro font-semibold text-white/90">
                    <span className="truncate">{en ? s.en.split(" → ")[0] : s.ko.split(" → ")[0]}</span>
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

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
