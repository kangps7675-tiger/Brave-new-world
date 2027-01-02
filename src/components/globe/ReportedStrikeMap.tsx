"use client";

import { useMemo, useState } from "react";
import { Layer, Marker, Source } from "react-map-gl/maplibre";
import {
  buildReportedStrikeArcFeatureCollection,
  reportedStrikeRegionSubLabel,
  type ReportedStrikeMapModel,
  type ReportedStrikeRegion,
} from "@/lib/reportedStrikeMap";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { zc } from "@/lib/uiStack";

/**
 * 「발사·표적 지도」 레이어(지도 안)와 요약 패널(지도 밖).
 *
 *  - 레이어: 표적 권역마다 맥동 점 + 라벨(원점이 확인되면 발사원, 아니면 «발사 원점 미확인»).
 *    글에 발사 원점과 표적이 둘 다 있을 때만 점선 대권 호(arc)를 그린다.
 *  - 요약 패널: 권역·건수·출처 머리글 링크. 권역을 누르면 그 자리로 비행한다(호출자가 처리).
 *  - ultraLite·모션 줄이기: 맥동은 `motion-reduce:animate-none`, 낮은 사양에서는 부르는 쪽이 `active=false`로 끈다.
 *  - 데이터는 부모가 이미 들고 있는 실제 사건만 받는다 — 이 파일에서 새 조회 0건.
 */

export const REPORTED_STRIKE_ARC_SOURCE_ID = "reported-strike-arcs";
export const REPORTED_STRIKE_ARC_LAYER_ID = "reported-strike-arcs-line";

const ARC_COLOR = "#ff9f43";
const DOT_COLOR = "#ff7a1a";
const DOT_RING = "#ffd591";

const VERDICT_LABEL: Record<FlashVerdict, { ko: string; en: string }> = {
  confirmed: { ko: "확인", en: "Confirmed" },
  likely: { ko: "유력", en: "Likely" },
  solo: { ko: "단독", en: "Solo" },
  nodata: { ko: "자료 없음", en: "No data" },
};

const VERDICT_COLOR: Record<FlashVerdict, string> = {
  confirmed: "#34d399",
  likely: "#fbbf24",
  solo: "#fb923c",
  nodata: "#94a3b8",
};

function verdictLabel(v: FlashVerdict | null, en: boolean): string {
  if (!v) return en ? "unrated" : "판정 없음";
  return VERDICT_LABEL[v][en ? "en" : "ko"];
}

function verdictColor(v: FlashVerdict | null): string {
  return v ? VERDICT_COLOR[v] : "#94a3b8";
}

function utcShort(at: number | null): string {
  if (at == null || !Number.isFinite(at)) return "";
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

/** 지도 안에 얹는 레이어 — 호(arc) 선 + 표적 권역 마커 */
export function ReportedStrikeMapLayers({
  active,
  model,
  lang,
  selectedId = null,
  onSelectRegion,
}: {
  active: boolean;
  model: ReportedStrikeMapModel | null;
  lang: "ko" | "en";
  selectedId?: string | null;
  onSelectRegion?: (region: ReportedStrikeRegion) => void;
}) {
  const en = lang === "en";
  const arcFc = useMemo(
    () => buildReportedStrikeArcFeatureCollection(model ?? { regions: [], arcs: [], stats: { events: 0, regions: 0, arcs: 0, originUnknownRegions: 0 } }),
    [model],
  );
  if (!active || !model || (model.regions.length === 0 && model.arcs.length === 0)) return null;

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
        const vColor = verdictColor(region.verdict);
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
              aria-pressed={selected}
              aria-label={
                en
                  ? `${region.label}, ${region.count} report(s), ${sub}`
                  : `${region.label}, ${region.count}건, ${sub}`
              }
              onClick={(e) => {
                e.stopPropagation();
                onSelectRegion?.(region);
              }}
              className="group relative flex min-h-6 min-w-6 cursor-pointer items-center justify-center border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-[#ffd591]"
            >
              <span
                aria-hidden="true"
                className="absolute inline-flex h-5 w-5 animate-ping rounded-full motion-reduce:animate-none"
                style={{ background: `${vColor}55` }}
              />
              <span
                aria-hidden="true"
                className="relative inline-flex h-3 w-3 rounded-full border"
                style={{
                  background: region.originKnown ? DOT_COLOR : "#1a0f05",
                  borderColor: selected ? "#fff3c4" : DOT_RING,
                  boxShadow: selected ? `0 0 0 2px ${DOT_RING}, 0 0 10px ${DOT_COLOR}` : `0 0 6px ${DOT_COLOR}`,
                }}
              />
              <span
                className="pointer-events-none absolute left-1/2 top-full mt-0.5 flex -translate-x-1/2 flex-col items-center whitespace-nowrap rounded-[2px] px-1 py-0.5 font-mono text-micro leading-tight"
                style={{
                  background: "rgba(5,9,15,0.82)",
                  border: `1px solid ${selected ? DOT_RING : "rgba(255,255,255,0.16)"}`,
                  color: "#fff5e6",
                }}
              >
                <span className="font-semibold">
                  {region.label} · {region.count}
                </span>
                <span style={{ color: region.originKnown ? "#ffd591" : "rgba(255,255,255,0.62)" }}>{sub}</span>
              </span>
            </button>
          </Marker>
        );
      })}
    </>
  );
}

/** 지도 밖에 뜨는 요약 패널 — 권역 목록·건수·출처 머리글 링크 */
export function ReportedStrikeSummaryPanel({
  active,
  model,
  lang,
  selectedId = null,
  onSelectRegion,
}: {
  active: boolean;
  model: ReportedStrikeMapModel | null;
  lang: "ko" | "en";
  selectedId?: string | null;
  onSelectRegion?: (region: ReportedStrikeRegion) => void;
}) {
  const en = lang === "en";
  const [collapsed, setCollapsed] = useState(false);
  if (!active || !model) return null;
  const { regions, stats } = model;

  if (collapsed) {
    return (
      <div className={`pointer-events-auto absolute bottom-4 left-3 sm:left-4 ${zc("mapControl")}`} data-reported-strike-panel="collapsed">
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
      className={`pointer-events-auto absolute bottom-4 left-3 w-[min(23rem,calc(100vw-1.5rem))] rounded-[3px] border border-white/15 bg-[#070c14]/95 text-white shadow-[0_12px_32px_rgba(0,0,0,0.6)] backdrop-blur-sm sm:left-4 ${zc("mapControl")}`}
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
                      <span
                        className="font-mono text-micro font-semibold"
                        style={{ color: verdictColor(region.verdict) }}
                      >
                        {verdictLabel(region.verdict, en)}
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
