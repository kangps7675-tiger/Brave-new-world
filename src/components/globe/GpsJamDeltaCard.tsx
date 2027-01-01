"use client";

import { useEffect, useState } from "react";
import { DESK_HAIRLINE, DESK_LABEL, DESK_NUM, LiveDot } from "@/components/globe/desk/DeskPanel";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  SURGE_DELTA_PP,
  zoneCoordLabel,
  type GpsJamMode,
  type GpsJamRealtimeInfo,
  type SurgeZone,
} from "@/lib/gpsJamRealtime";
import { zc } from "@/lib/uiStack";
import { BaselineChip } from "@/components/globe/BaselineChip";
import {
  formatKpObservedUtc,
  type GpsJamContext,
} from "@/lib/spaceWeather";

/**
 * GPS 재밍 레이어가 켜졌을 때 지도에 뜨는 작은 급증 권역 카드.
 *
 * 어제 GPSJam 기준선보다 실시간 ADS-B NIC·NACp 저하 비율이 +20%p 넘게 오른 권역을
 * 위에서부터 보여 준다. 권역을 누르면 지도가 그 자리로 날아간다. 실시간 표본을 못 받으면
 * 빈 목록을 채우지 않고 「어제 기준만 보임」이라고 적는다. 출처는 ADS-B NIC/NACp · GPSJam.org.
 *
 * `stacked`로 부르면 왼쪽 도크 기둥에서 예측시장 창 아래에 붙는다 — 단독일 때는
 * 왼쪽 아래에 고정된다.
 */

const COLLAPSE_KEY = "straitdesk-gps-jam-delta-collapsed";

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCollapsed(value: boolean): void {
  try {
    window.localStorage.setItem(COLLAPSE_KEY, value ? "1" : "0");
  } catch {
    /* 저장소가 막혀 있어도 카드는 그대로 돈다 */
  }
}

function formatDeltaPp(value: number): string {
  const abs = Math.abs(value);
  return Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
}

function formatUtcTime(iso: string | null | undefined): string | null {
  if (!iso || iso.length < 16) return null;
  return `${iso.slice(11, 16)} UTC`;
}

export type GpsJamDeltaCardProps = {
  lang: LabelLanguage;
  status: "idle" | "loading" | "ok" | "error";
  mode: GpsJamMode | null;
  date: string | null;
  surgeZones: readonly SurgeZone[];
  realtime: GpsJamRealtimeInfo | null;
  /** NOAA SWPC Kp · G 등급 — 지자기 폭풍 오탐 판별 문구 */
  spaceWeather?: GpsJamContext | null;
  onFlyTo: (lat: number, lng: number) => void;
  /** true면 왼쪽 도크 기둥 안에 놓인다 — 스스로 fixed 되지 않는다 */
  stacked?: boolean;
};

export function GpsJamDeltaCard({
  lang,
  status,
  mode,
  date,
  surgeZones,
  realtime,
  spaceWeather = null,
  onFlyTo,
  stacked = false,
}: GpsJamDeltaCardProps) {
  const en = lang === "en";
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(readCollapsed());
  }, []);

  // 레이어가 꺼져 첫 요청 전이면 그리지 않는다
  if (status === "idle") return null;

  const toggle = () => {
    setCollapsed((prev) => {
      writeCollapsed(!prev);
      return !prev;
    });
  };

  const observed = formatUtcTime(realtime?.observedAt);
  const kpObservedUtc = formatKpObservedUtc(spaceWeather?.observedAt);
  const csvOnly = mode !== "realtime+csv";
  const hasSurge = status === "ok" && surgeZones.length > 0;

  return (
    <aside
      data-gps-jam-delta
      aria-label={en ? "GPS jamming surge zones" : "GPS 재밍 급증 권역"}
      className={`cv-desktop-only pointer-events-auto flex max-h-[min(30vh,20rem)] min-h-0 w-[min(21rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[2px] border border-cv-termLine/60 bg-cv-termBg text-cv-termText shadow-lg ${
        stacked
          ? "relative"
          : `fixed bottom-[calc(var(--bottom-intel-stack-clearance,3.25rem)+3.5rem)] left-3 sm:left-4 ${zc("mapControl")}`
      }`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        className={`flex w-full shrink-0 items-center gap-1.5 border-b ${DESK_HAIRLINE} bg-cv-termPanel/60 px-2.5 py-1.5 text-left`}
      >
        {hasSurge ? <LiveDot on /> : null}
        <span className={`min-w-0 flex-1 truncate ${DESK_LABEL}`}>
          {en ? "GPS jam surges" : "GPS 재밍 급증"}
        </span>
        {hasSurge ? (
          <span
            data-gps-jam-surge-count
            className={`${DESK_NUM} shrink-0 rounded-[2px] border border-cv-danger/40 bg-cv-danger/15 px-1 text-micro font-semibold leading-none text-cv-danger`}
          >
            {surgeZones.length}
          </span>
        ) : null}
        <span aria-hidden className="shrink-0 font-mono text-micro text-cv-termMuted">
          {collapsed ? "\u25B8" : "\u25BE"}
        </span>
      </button>

      {collapsed ? null : (
        <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-2 pt-1.5">
          {/* 이 창이 뭘 보여 주는지 1줄 안내 */}
          <p data-panel-guide className="mb-1.5 font-sans text-micro leading-snug text-cv-termMuted">
            {en
              ? "Zones where GPS signal degradation is up sharply versus yesterday."
              : "어제보다 GPS 신호 저하가 눈에 띄게 늘어난 권역을 보여 줍니다."}
          </p>
          {spaceWeather ? (
            <div
              data-gps-jam-space-weather={spaceWeather.kind}
              className={`mb-1.5 flex flex-col gap-0.5 border-b ${DESK_HAIRLINE} pb-1.5`}
            >
              <div className="flex items-center gap-1.5">
                <span
                  data-gps-jam-kp-badge
                  className={`${DESK_NUM} shrink-0 rounded-[2px] border px-1 py-0.5 text-micro font-semibold leading-none ${
                    spaceWeather.kind === "storm"
                      ? "border-cv-danger/45 bg-cv-danger/15 text-cv-danger"
                      : spaceWeather.kind === "active" || spaceWeather.kind === "unsettled"
                        ? "border-cv-warn/45 bg-cv-warn/15 text-cv-warn"
                        : "border-cv-termLine/70 bg-cv-termPanel/60 text-cv-termMuted"
                  }`}
                >
                  {en ? spaceWeather.badgeEn : spaceWeather.badgeKo}
                </span>
                {kpObservedUtc ? (
                  <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>
                    {kpObservedUtc}
                    {spaceWeather.stale ? (en ? " · stale" : " · 지연") : ""}
                  </span>
                ) : null}
              </div>
              <p
                data-gps-jam-space-weather-warning
                className="text-micro leading-snug text-cv-termMuted"
              >
                {en ? spaceWeather.warningEn : spaceWeather.warningKo}
              </p>
            </div>
          ) : null}
          {status === "loading" ? (
            <p className="text-micro leading-snug text-cv-termMuted">
              {en
                ? "Sampling live ADS-B (NIC/NACp)…"
                : "실시간 ADS-B(NIC/NACp) 표본 확인 중…"}
            </p>
          ) : status === "error" ? (
            <p className="text-micro leading-snug text-cv-termMuted">
              {en ? "GPSJam data could not be loaded." : "GPSJam 자료를 불러오지 못했습니다."}
            </p>
          ) : csvOnly ? (
            <p className="text-micro leading-snug text-cv-termMuted">
              {en
                ? "No live ADS-B sample right now — yesterday's map only."
                : "실시간 ADS-B 표본이 없어 어제 기준 지도만 보입니다."}
            </p>
          ) : surgeZones.length > 0 ? (
            <>
              <p className={`mb-1 text-micro leading-snug text-cv-termMuted ${DESK_NUM}`}>
                {en
                  ? `Up ${SURGE_DELTA_PP}pp or more vs yesterday (${date ?? "—"}) · multiple vs 7 daily ratios`
                  : `어제(${date ?? "—"}) 대비 +${SURGE_DELTA_PP}%p 이상 · 배수는 최근 7일 일별 비율 기준`}
              </p>
              <ul className="flex flex-col divide-y divide-cv-termLine/40" data-gps-jam-surge-zones>
                {surgeZones.slice(0, 5).map((zone) => (
                  <li key={zone.id}>
                    <button
                      type="button"
                      onClick={() => onFlyTo(zone.lat, zone.lng)}
                      title={en ? "Fly to this zone" : "이 권역으로 이동"}
                      className="flex w-full flex-col gap-0.5 py-1.5 text-left transition hover:text-cv-warn"
                    >
                      <span className="flex w-full items-baseline gap-2">
                        <span className="min-w-0 flex-1 truncate text-caption font-semibold">
                          {(en ? zone.nameEn : zone.name) || zoneCoordLabel(zone.lat, zone.lng)}
                        </span>
                        <span className={`${DESK_NUM} shrink-0 text-caption font-semibold text-cv-danger`}>
                          +{formatDeltaPp(zone.deltaPp)}%p
                        </span>
                        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>
                          {en ? `${zone.total} ac` : `${zone.total}대`}
                        </span>
                      </span>
                      {zone.baseline ? (
                        <BaselineChip baseline={zone.baseline} lang={lang} className="self-start" />
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-micro leading-snug text-cv-termMuted">
              {en
                ? `No zone is up more than +${SURGE_DELTA_PP}pp vs yesterday.`
                : `어제 대비 +${SURGE_DELTA_PP}%p 넘게 오른 권역이 없습니다.`}
            </p>
          )}

          {status === "ok" && !csvOnly ? (
            <p className={`mt-1.5 border-t ${DESK_HAIRLINE} pt-1.5 font-mono text-micro leading-snug text-cv-termMuted`}>
              {observed
                ? en
                  ? `${realtime?.aircraft ?? 0} aircraft sampled · ${observed}`
                  : `표본 ${realtime?.aircraft ?? 0}대 · ${observed}`
                : en
                  ? `${realtime?.aircraft ?? 0} aircraft sampled`
                  : `표본 ${realtime?.aircraft ?? 0}대`}
              {realtime?.rateLimited || (realtime?.failedRequests ?? 0) > 0
                ? en
                  ? " · partial"
                  : " · 일부 실패"
                : ""}
            </p>
          ) : null}

          <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted">
            {en
              ? "Sources: Aircraft tracking (ADS-B) NIC/NACp · GPSJam.org"
              : "출처: 항공기 실시간 항적(ADS-B) NIC/NACp · GPSJam.org"}
          </p>
        </div>
      )}
    </aside>
  );
}
