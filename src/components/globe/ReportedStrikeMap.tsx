"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { Layer, Marker, Source } from "react-map-gl/maplibre";
import {
  buildReportedStrikeArcFeatureCollection,
  reportedStrikeRegionSubLabel,
  type ReportedStrikeMapModel,
  type ReportedStrikeRegion,
} from "@/lib/reportedStrikeMap";
import {
  buildStrikeMapPresentation,
  strikeRangeLabel,
  STRIKE_TIER_VISUAL,
  type DenseAreaInset,
  type KeySiteRow,
  type KeySiteStatus,
  type StrikeClusterStyle,
  type StrikeMapPresentation,
  type StrikeWindowMode,
} from "@/lib/strikeMapPresentation";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { zc } from "@/lib/uiStack";

/**
 * 「발사·표적 지도」 레이어(지도 안)와 오버레이 카드(지도 밖).
 *
 *  - 레이어: 표적 권역마다 신뢰도 코딩 마커(색·채움·고리·다이아몬드)와 라벨.
 *    글에 발사 원점과 표적이 둘 다 있을 때만 점선 대권 호(arc)를 그린다.
 *  - 오버레이 카드: 머리글(기간·최근/누적 토글), 범례, 밀집 권역 인셋, 주요 표적 3줄,
 *    그리고 권역 목록 요약 패널. 카드를 누르면 그 자리로 비행한다(호출자가 처리).
 *  - ultraLite·모션 줄이기: 맥동은 `motion-reduce:animate-none`, 낮은 사양에서는 부르는 쪽이 `active=false`로 끈다.
 *  - 데이터는 부모가 이미 들고 있는 실제 사건만 받는다 — 이 파일에서 새 조회 0건.
 */

export const REPORTED_STRIKE_ARC_SOURCE_ID = "reported-strike-arcs";
export const REPORTED_STRIKE_ARC_LAYER_ID = "reported-strike-arcs-line";

const ARC_COLOR = "#ff9f43";

const VERDICT_COLOR: Record<FlashVerdict, string> = {
  confirmed: "#34d399",
  likely: "#fbbf24",
  solo: "#fb923c",
  nodata: "#94a3b8",
};

const KEY_SITE_STATUS_COLOR: Record<KeySiteStatus, string> = {
  confirmed: "#ef4444",
  single: "#f59e0b",
  conflict: "#cbd5e1",
};

function verdictColor(v: FlashVerdict | null): string {
  return v ? VERDICT_COLOR[v] : "#94a3b8";
}

function utcShort(at: number | null): string {
  if (at == null || !Number.isFinite(at)) return "";
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

/** 마커 한 점의 모양 — 색(등급)·채움(확신도)·모양(주체 미상)을 한 벌로 그린다 */
function clusterDotStyle(cluster: StrikeClusterStyle, selected: boolean): CSSProperties {
  const size = Math.max(12, Math.round(cluster.radiusPx * 2));
  const diamond = cluster.shape === "diamond";
  const hollow = cluster.fill === "hollow";
  const glow = cluster.glow
    ? `0 0 ${Math.max(8, Math.round(cluster.radiusPx))}px ${cluster.glow}`
    : undefined;
  const selectedRing = selected ? "0 0 0 2px #fff7d6" : undefined;
  return {
    width: size,
    height: size,
    borderRadius: diamond ? 3 : 9999,
    transform: diamond ? "rotate(45deg)" : undefined,
    background: hollow ? "transparent" : cluster.fillColor,
    border: `${hollow ? 2 : 1.5}px solid ${cluster.color}`,
    boxShadow: [glow, selectedRing].filter(Boolean).join(", ") || undefined,
  };
}

/** 지도 안에 얹는 레이어 — 호(arc) 선 + 신뢰도 코딩 표적 권역 마커 */
export function ReportedStrikeMapLayers({
  active,
  model,
  lang,
  selectedId = null,
  onSelectRegion,
  windowMode = "recent",
  presentation = null,
}: {
  active: boolean;
  model: ReportedStrikeMapModel | null;
  lang: "ko" | "en";
  selectedId?: string | null;
  onSelectRegion?: (region: ReportedStrikeRegion) => void;
  windowMode?: StrikeWindowMode;
  presentation?: StrikeMapPresentation | null;
}) {
  const en = lang === "en";
  const arcFc = useMemo(
    () => buildReportedStrikeArcFeatureCollection(model ?? { regions: [], arcs: [], stats: { events: 0, regions: 0, arcs: 0, originUnknownRegions: 0 } }),
    [model],
  );
  const fallbackPresentation = useMemo(
    () => (presentation ? null : buildStrikeMapPresentation(model, { window: windowMode })),
    [presentation, model, windowMode],
  );
  if (!active || !model || (model.regions.length === 0 && model.arcs.length === 0)) return null;

  const clusters = presentation?.clusters ?? fallbackPresentation?.clusters ?? [];
  const byId = new Map(clusters.map((c) => [c.id, c]));
  const cumulative = windowMode === "cumulative";

  return (
    <>
      {model.arcs.length > 0 ? (
        <Source id={REPORTED_STRIKE_ARC_SOURCE_ID} type="geojson" data={arcFc}>
          <Layer
            id={REPORTED_STRIKE_ARC_LAYER_ID}
            type="line"
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": ARC_COLOR,
              "line-width": 1.6,
              "line-opacity": 0.85,
              "line-dasharray": [2, 2],
            }}
          />
        </Source>
      ) : null}
      {model.regions.map((region) => {
        const selected = selectedId === region.id;
        const sub = reportedStrikeRegionSubLabel(region, en);
        const cluster = byId.get(region.id) ?? fallbackClusterStyle(region);
        const diamond = cluster.shape === "diamond";
        const size = Math.max(12, Math.round(cluster.radiusPx * 2));
        return (
          <Marker
            key={region.id}
            longitude={region.lng}
            latitude={region.lat}
            anchor="center"
            opacityWhenCovered={0}
          >
            <button
              type="button"
              data-reported-strike-marker={region.id}
              data-reported-strike-origin={region.originKnown ? "stated" : "unknown"}
              data-strike-tier={cluster.tier}
              data-strike-fill={cluster.fill}
              data-strike-shape={cluster.shape}
              data-strike-actor={cluster.actorKnown ? "known" : "unknown"}
              data-strike-radius={cluster.radiusPx}
              data-strike-active-days={cluster.activeDays}
              aria-pressed={selected}
              aria-label={
                en
                  ? `${region.label}, ${region.count} report(s), ${cluster.verdictLabel.en}, ${sub}`
                  : `${region.label}, ${region.count}건, ${cluster.verdictLabel.ko}, ${sub}`
              }
              onClick={(e) => {
                e.stopPropagation();
                onSelectRegion?.(region);
              }}
              className="group relative flex min-h-6 min-w-6 cursor-pointer items-center justify-center border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-[#fff7d6]"
            >
              {cluster.glow ? (
                <span
                  aria-hidden="true"
                  className="absolute inline-flex animate-ping rounded-full motion-reduce:animate-none"
                  style={{
                    width: size + 10,
                    height: size + 10,
                    background: `${cluster.color}44`,
                  }}
                />
              ) : null}
              <span
                aria-hidden="true"
                data-strike-dot
                className="relative inline-flex shrink-0"
                style={clusterDotStyle(cluster, selected)}
              />
              <span
                className="pointer-events-none absolute left-1/2 top-full mt-0.5 flex -translate-x-1/2 flex-col items-center whitespace-nowrap rounded-[2px] px-1 py-0.5 font-mono text-micro leading-tight"
                style={{
                  background: "rgba(5,9,15,0.82)",
                  border: `1px solid ${selected ? "#fff7d6" : "rgba(255,255,255,0.16)"}`,
                  color: "#fff5e6",
                }}
              >
                <span className="font-semibold">
                  {region.label} · {region.count}
                  {diamond ? " ◇" : ""}
                </span>
                <span style={{ color: region.originKnown ? "#ffd591" : "rgba(255,255,255,0.62)" }}>
                  {cumulative ? `${en ? `${cluster.activeDays}d` : `${cluster.activeDays}일`} · ` : ""}
                  {sub}
                </span>
              </span>
            </button>
          </Marker>
        );
      })}
    </>
  );
}

/** presentation 없이 모델만 넘어온 호출부용 — 최근 창 기본 등급으로 채운다 */
function fallbackClusterStyle(region: ReportedStrikeRegion): StrikeClusterStyle {
  const tier = region.verdict === "confirmed" ? "confirmed" : region.count >= 2 ? "multiple" : "single";
  const visual = STRIKE_TIER_VISUAL[tier];
  return {
    id: region.id,
    label: region.label,
    lat: region.lat,
    lng: region.lng,
    tier,
    tone: visual.tone,
    actorKnown: region.originKnown,
    shape: region.originKnown ? "circle" : "diamond",
    fill: visual.fill,
    color: visual.color,
    fillColor: visual.fillColor,
    glow: visual.glow,
    radiusPx: 4.5 + 1.9 * Math.log2(1 + Math.max(1, region.count)),
    reports: region.count,
    sources: region.sources?.length ?? 0,
    activeDays: Math.max(1, region.activeDays ?? 1),
    firstAt: region.firstAt ?? null,
    latestAt: region.latestAt ?? null,
    originKnown: region.originKnown,
    verdictLabel: {
      ko: tier === "confirmed" ? "확인" : tier === "multiple" ? "복수 보도 · 미확인" : "보도 1건",
      en: tier === "confirmed" ? "Confirmed" : tier === "multiple" ? "Multiple reports · unconfirmed" : "Single report",
    },
  };
}

/** 머리글 카드 — 기간(실제 보도 시각 범위)과 최근 48시간 / 누적 토글 */
export function ReportedStrikeHeaderCard({
  active,
  presentation,
  lang,
  windowMode,
  onWindowChange,
}: {
  active: boolean;
  presentation: StrikeMapPresentation | null;
  lang: "ko" | "en";
  windowMode: StrikeWindowMode;
  onWindowChange?: (mode: StrikeWindowMode) => void;
}) {
  const en = lang === "en";
  if (!active || !presentation) return null;
  const modes: { id: StrikeWindowMode; ko: string; en: string; hintKo: string; hintEn: string }[] = [
    { id: "recent", ko: "최근 48h", en: "Last 48h", hintKo: "최근 48시간 사건", hintEn: "Events in the last 48 hours" },
    { id: "cumulative", ko: "누적", en: "Cumulative", hintKo: "불러온 기간 전체 누적", hintEn: "All loaded events accumulated" },
  ];
  return (
    <section
      data-reported-strike-header
      aria-label={en ? "Strike map period" : "공격 기록 기간"}
      className="pointer-events-auto w-[min(19rem,calc(100vw-1.5rem))] rounded-[4px] border border-white/15 bg-[rgba(8,12,19,0.9)] px-2.5 py-2 text-white shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
    >
      <p className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-[#fca5a5]">
        ◎ {windowMode === "cumulative" ? (en ? "STRIKES ON RECORD" : "공격이 기록된 곳") : en ? "STRIKE & INTERCEPT LOG" : "공격·요격 기록"}
      </p>
      <p className="mt-0.5 font-mono text-micro tabular-nums text-white/70" data-strike-range>
        {strikeRangeLabel(presentation, en)}
        <span className="text-white/45"> · {en ? `${presentation.totalReports} report(s)` : `${presentation.totalReports}건`}</span>
      </p>
      <div
        role="group"
        aria-label={en ? "Time window" : "기간 창"}
        data-strike-window-toggle
        className="mt-1.5 inline-flex overflow-hidden rounded-[3px] border border-white/15"
      >
        {modes.map((m) => {
          const on = windowMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              data-strike-window={m.id}
              aria-pressed={on}
              title={en ? m.hintEn : m.hintKo}
              onClick={() => onWindowChange?.(m.id)}
              className={`px-2 py-0.5 font-mono text-micro font-semibold transition ${
                on ? "bg-[#ef4444] text-white" : "bg-transparent text-white/65 hover:bg-white/10 hover:text-white"
              }`}
            >
              {en ? m.en : m.ko}
            </button>
          );
        })}
      </div>
      {windowMode === "recent" && presentation.recentDropped > 0 ? (
        <p className="mt-1 font-mono text-micro leading-snug text-white/45" data-strike-dropped>
          {en
            ? `${presentation.recentDropped} older report(s) outside 48h — see Cumulative`
            : `48시간 밖 ${presentation.recentDropped}건 제외 — 누적에서 보기`}
        </p>
      ) : null}
    </section>
  );
}

/** 범례 카드 — 색·채움·모양이 뜻하는 확인 상태와 누적 모드의 원 크기 눈금 */
export function ReportedStrikeLegendCard({
  active,
  presentation,
  lang,
}: {
  active: boolean;
  presentation: StrikeMapPresentation | null;
  lang: "ko" | "en";
}) {
  const en = lang === "en";
  if (!active || !presentation) return null;
  if (presentation.clusters.length === 0) return null;
  const items: { tier: keyof typeof STRIKE_TIER_VISUAL; label: string; diamond?: boolean }[] = [
    {
      tier: "confirmed",
      label: en ? "Confirmed — official or 2+ independent sources" : "확인 — 공식 발표·독립 출처 2곳 이상",
    },
    {
      tier: "multiple",
      label: en ? "Multiple reports — 2+, not independently confirmed" : "복수 보도 — 2건 이상, 독립 확인 전",
    },
    { tier: "single", label: en ? "Single report" : "보도 1건" },
    { tier: "defensive-confirmed", label: en ? "Interception / defence confirmed" : "요격·방어 확인" },
    { tier: "defensive-alert", label: en ? "Alert or explosion only" : "경보·폭발만 확인" },
    { tier: "defensive-claimed", label: en ? "Claimed attack only — unconfirmed" : "공격 주장만 — 확인 안 됨" },
    { tier: "single", label: en ? "◇ Attacker not identified" : "◇ 공격 주체 미확인", diamond: true },
  ];
  return (
    <section
      data-reported-strike-legend-card
      aria-label={en ? "Strike map legend" : "공격 기록 지도 범례"}
      className="pointer-events-auto w-[min(19rem,calc(100vw-1.5rem))] rounded-[4px] border border-white/15 bg-[rgba(8,12,19,0.9)] px-2.5 py-2 text-white shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
    >
      <ul className="grid grid-cols-1 gap-x-2 gap-y-1">
        {items.map((item, i) => {
          const v = STRIKE_TIER_VISUAL[item.tier];
          const hollow = v.fill === "hollow";
          const sz = 11;
          return (
            <li key={`${item.tier}-${i}`} className="flex items-center gap-1.5 font-mono text-micro leading-snug text-white/80">
              <span
                aria-hidden="true"
                className="inline-flex shrink-0"
                style={{
                  width: sz,
                  height: sz,
                  borderRadius: item.diamond ? 2 : 9999,
                  transform: item.diamond ? "rotate(45deg)" : undefined,
                  background: hollow ? "transparent" : v.fillColor,
                  border: `${hollow ? 2 : 1.5}px solid ${item.diamond ? "#e2e8f0" : v.color}`,
                  boxShadow: v.glow ? `0 0 6px ${v.glow}` : undefined,
                }}
              />
              <span>{item.label}</span>
            </li>
          );
        })}
      </ul>
      {presentation.window === "cumulative" ? (
        <div className="mt-1.5 border-t border-white/10 pt-1.5" data-strike-day-scale>
          <p className="font-mono text-micro text-white/50">{en ? "Strike days (loaded period)" : "공격이 기록된 날수 (불러온 기간)"}</p>
          <ul className="mt-1 flex flex-wrap items-end gap-x-2.5 gap-y-1">
            {presentation.dayLegend.map((stop) => {
              const dia = Math.max(7, Math.round(stop.radiusPx * 1.15));
              return (
                <li key={stop.days} className="flex items-center gap-1 font-mono text-micro text-white/80">
                  <span
                    aria-hidden="true"
                    className="inline-block shrink-0 rounded-full border border-[#fb7185]"
                    style={{ width: dia, height: dia }}
                  />
                  <span className="tabular-nums">{en ? `${stop.days}d` : `${stop.days}일`}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/** 밀집 권역 인셋 — 가장 많이 겹치는 묶음을 자동으로 골라 확대 지점을 보여 준다 */
export function ReportedStrikeDenseInsetCard({
  active,
  inset,
  lang,
  onFocus,
}: {
  active: boolean;
  inset: DenseAreaInset | null;
  lang: "ko" | "en";
  onFocus?: (inset: DenseAreaInset) => void;
}) {
  const en = lang === "en";
  if (!active || !inset) return null;
  return (
    <section
      data-strike-inset-card
      aria-label={en ? "Dense cluster preview" : "밀집 권역 미리보기"}
      className="pointer-events-auto w-[min(15.5rem,calc(100vw-2rem))] rounded-[4px] border border-white/15 bg-[rgba(8,12,19,0.9)] p-2 text-white shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
    >
      <button
        type="button"
        data-strike-inset-focus
        onClick={() => onFocus?.(inset)}
        className="block w-full text-left outline-none focus-visible:ring-1 focus-visible:ring-[#fff7d6]"
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-[#fca5a5]">
            ◎ {en ? "DENSE AREA" : "밀집 권역"}
          </span>
          <span className="font-mono text-micro tabular-nums text-white/55">
            {en ? `${inset.memberCount} sites · ${inset.reportCount} reports` : `${inset.memberCount}곳 · ${inset.reportCount}건`}
          </span>
        </span>
        <span className="mt-0.5 block truncate font-sans text-meta font-semibold leading-snug text-white" data-strike-inset-label>
          {inset.label} {en ? "area" : "일대"}
        </span>
        <span
          aria-hidden="true"
          data-strike-inset-plot
          className="relative mt-1.5 block h-24 w-full overflow-hidden rounded-[3px] border border-white/10 bg-[#05090f]"
        >
          {inset.points.map((p) => {
            const size = Math.max(5, Math.round(p.radiusPx * 2));
            return (
              <span
                key={p.id}
                data-strike-inset-point={p.id}
                className="absolute inline-block"
                style={{
                  left: `${p.x}%`,
                  top: `${p.y}%`,
                  width: size,
                  height: size,
                  borderRadius: p.shape === "diamond" ? 2 : 9999,
                  transform: `translate(-50%, -50%)${p.shape === "diamond" ? " rotate(45deg)" : ""}`,
                  background: p.fill === "hollow" ? "transparent" : p.fillColor,
                  border: `${p.fill === "hollow" ? 2 : 1.5}px solid ${p.color}`,
                  boxShadow: p.glow ? `0 0 8px ${p.glow}` : undefined,
                }}
              />
            );
          })}
        </span>
      </button>
      <p className="mt-1 font-mono text-micro leading-snug text-white/45">
        {en ? "Click to zoom to this cluster" : "누르면 이 권역으로 확대"}
      </p>
    </section>
  );
}

/** 주요 표적 3줄 — 확인 / 보도 1건 / 충돌·미확인 */
export function ReportedStrikeKeySitesCard({
  active,
  rows,
  lang,
  onSelectSite,
}: {
  active: boolean;
  rows: readonly KeySiteRow[];
  lang: "ko" | "en";
  onSelectSite?: (row: KeySiteRow) => void;
}) {
  const en = lang === "en";
  if (!active || !rows || rows.length < 1) return null;
  return (
    <section
      data-strike-keysites-card
      aria-label={en ? "Key sites status" : "주요 표적 현황"}
      className="pointer-events-auto w-[min(15.5rem,calc(100vw-2rem))] rounded-[4px] border border-white/15 bg-[rgba(8,12,19,0.9)] px-2 py-1.5 text-white shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
    >
      <p className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-[#fca5a5]">
        ★ {en ? "KEY SITES" : "주요 표적"}
      </p>
      <ul className="mt-1">
        {rows.map((row) => (
          <li key={row.id} className="border-b border-white/10 last:border-b-0">
            <button
              type="button"
              data-strike-keysite-row={row.id}
              data-strike-keysite-status={row.status}
              onClick={() => onSelectSite?.(row)}
              className="flex w-full items-baseline gap-1.5 py-1 text-left outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-[#fff7d6]"
            >
              <span aria-hidden="true" style={{ color: KEY_SITE_STATUS_COLOR[row.status] }} className="shrink-0 font-mono text-micro">
                ★
              </span>
              <span className="min-w-0 flex-1 truncate font-sans text-meta font-semibold leading-snug text-white">
                {row.label}
              </span>
              <span className="shrink-0 font-mono text-micro tabular-nums text-white/50">
                {en ? `${row.reports}` : `${row.reports}건`}
              </span>
              <span
                className="shrink-0 font-mono text-micro font-semibold"
                style={{ color: KEY_SITE_STATUS_COLOR[row.status] }}
              >
                {en ? row.statusLabel.en : row.statusLabel.ko}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 지도 밖에 뜨는 요약 패널 — 권역 목록·건수·출처 머리글 링크 */
export function ReportedStrikeSummaryPanel({
  active,
  model,
  lang,
  selectedId = null,
  onSelectRegion,
  inline = false,
}: {
  active: boolean;
  model: ReportedStrikeMapModel | null;
  lang: "ko" | "en";
  selectedId?: string | null;
  onSelectRegion?: (region: ReportedStrikeRegion) => void;
  /** 왼쪽 카드 칸 안에 쌓을 때 — 자체 absolute 위치를 쓰지 않는다 */
  inline?: boolean;
}) {
  const en = lang === "en";
  const [collapsed, setCollapsed] = useState(false);
  if (!active || !model) return null;
  const { regions, stats } = model;
  const positionClass = inline ? "" : `absolute bottom-4 left-3 sm:left-4 ${zc("mapControl")}`;

  if (collapsed) {
    return (
      <div className={`pointer-events-auto ${positionClass}`} data-reported-strike-panel="collapsed">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          data-reported-strike-expand
          className="rounded-[3px] border border-[#ff9f43]/60 bg-[#0b1220]/95 px-2.5 py-1 font-mono text-micro font-semibold text-[#ffd591] shadow-lg"
        >
          ◎ {en ? "Launch–target map" : "발사·표적 지도"} · {regions.length}
        </button>
      </div>
    );
  }

  return (
    <section
      data-reported-strike-panel="open"
      aria-label={en ? "Launch and target overview" : "발사·표적 지도 요약"}
      className={`pointer-events-auto w-[min(23rem,calc(100vw-1.5rem))] rounded-[3px] border border-white/15 bg-[#070c14]/95 text-white shadow-[0_12px_32px_rgba(0,0,0,0.6)] backdrop-blur-sm ${positionClass}`}
    >
      <header className="flex items-center justify-between gap-2 border-b border-white/10 px-2.5 py-1.5">
        <div className="min-w-0">
          <p className="font-mono text-micro font-bold uppercase tracking-[0.1em] text-[#ffd591]">
            ◎ {en ? "REPORTED LAUNCH · TARGET MAP" : "발사·표적 지도"}
          </p>
          <p className="font-mono text-micro leading-snug text-white/55" data-reported-strike-stats>
            {en
              ? `${stats.regions} region(s) · ${stats.events} event(s) · origin stated for ${stats.arcs}`
              : `권역 ${stats.regions}곳 · 사건 ${stats.events}건 · 원점 명시 ${stats.arcs}건`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          data-reported-strike-collapse
          aria-label={en ? "Collapse panel" : "요약 접기"}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border border-white/20 font-mono text-micro text-white/75 hover:border-[#ff9f43]/70 hover:text-white"
        >
          −
        </button>
      </header>

      {regions.length === 0 ? (
        <p className="px-2.5 py-2 text-micro leading-snug text-white/65" data-reported-strike-empty>
          {en
            ? "No reported missile, drone, airstrike or interception location in the current feed."
            : "지금 받아 둔 보도 중 미사일·드론·공습·요격 위치가 확인된 사건이 없습니다."}
        </p>
      ) : (
        <ul className="max-h-[15rem] overflow-y-auto" data-reported-strike-regions>
          {regions.map((region) => {
            const selected = selectedId === region.id;
            const sub = reportedStrikeRegionSubLabel(region, en);
            return (
              <li
                key={region.id}
                data-reported-strike-region={region.id}
                data-reported-strike-origin={region.originKnown ? "stated" : "unknown"}
                className="border-b border-white/10 last:border-b-0"
              >
                <button
                  type="button"
                  onClick={() => onSelectRegion?.(region)}
                  aria-pressed={selected}
                  data-reported-strike-fly
                  className={`flex w-full items-baseline gap-2 px-2.5 py-1.5 text-left transition ${
                    selected ? "bg-[#ff9f43]/15" : "hover:bg-white/5"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{ background: verdictColor(region.verdict), boxShadow: `0 0 6px ${verdictColor(region.verdict)}` }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-1.5">
                      <span className="font-sans text-meta font-semibold leading-snug text-white">
                        {region.label}
                      </span>
                      <span className="font-mono text-micro tabular-nums text-white/60">
                        {en ? `${region.count} report(s)` : `${region.count}건`}
                      </span>
                    </span>
                    <span className="mt-0.5 block font-mono text-micro leading-snug text-white/60">
                      {sub}
                      {region.latestAt != null ? ` · ${utcShort(region.latestAt)}` : ""}
                    </span>
                  </span>
                </button>
                {region.headlines.slice(0, 2).map((h) => {
                  const href = safeHttpUrl(h.url);
                  return (
                    <p key={h.id} className="px-2.5 pb-1 pl-6 font-mono text-micro leading-snug">
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-reported-strike-headline-link
                          onClick={(e) => e.stopPropagation()}
                          className="text-[#cfe3ff] underline decoration-white/25 underline-offset-2 hover:text-white"
                        >
                          {h.title} ↗
                        </a>
                      ) : (
                        <span className="text-white/70">{h.title}</span>
                      )}
                      {h.source ? <span className="text-white/40"> · {h.source}</span> : null}
                    </p>
                  );
                })}
              </li>
            );
          })}
        </ul>
      )}

      <p className="border-t border-white/10 px-2.5 py-1.5 text-micro leading-snug text-white/55" data-reported-strike-legend>
        {en
          ? "Dashed arc = the report names both launch origin and target. Solid dot = target only; origin not stated. Rule-built from live reports, no coordinates invented."
          : "점선 호 = 글이 발사 원점과 표적을 둘 다 밝힌 경우. 속 찬 점 = 표적만 보도, 발사 원점 미확인. 실시간 보도만 규칙으로 정리했고 좌표를 지어내지 않습니다."}
      </p>
    </section>
  );
}
