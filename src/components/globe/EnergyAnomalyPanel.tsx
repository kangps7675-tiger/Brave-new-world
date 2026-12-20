"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { EnergyAnomaly, MajorQuake } from "@/lib/energyAnomaly";
import type { EnergyAnomaliesState } from "@/components/globe/hooks/useEnergyAnomalies";
import { formatUtcFull, parseTime } from "@/lib/provenance";
import {
  energyAnomalyMarkerFacilityName,
  energyAnomalySourceLabel,
  energyAnomalySummary,
  facilityTypeLabel,
  severityLabel,
} from "@/lib/energyAnomalyMarker";
import {
  DESK_HAIRLINE,
  DESK_NUM,
  DeskPanelHeader,
} from "@/components/globe/desk/DeskPanel";
import { PowerGridStrip } from "@/components/globe/PowerGridStrip";
import { EuGasStorageStrip } from "@/components/globe/EuGasStorageStrip";
import { BaselineChip } from "@/components/globe/BaselineChip";
import { describeObservationTime } from "@/lib/feedFreshness";

/**
 * 지구본 옆 상황판 「지진」 — USGS 지진과 NASA FIRMS 열점이 에너지 시설 반경 안에서 잡힐 때만 올린다.
 *
 * 경보가 없거나 상류가 실패하면 빈 목록/미확인으로 둔다. 없는 경보를 지어내지 않는다.
 * 한 줄을 누르면 그 시설 좌표로 시점을 옮기고(지도 마커와 같은 자리), 출처 링크는
 * USGS 사건 페이지 또는 FIRMS 지도로 간다.
 */
export function EnergyAnomalyPanel({
  lang,
  compact = false,
  state,
  onGoToLocation,
  onOpenAnomaly,
  onOpenMajorQuake,
}: {
  lang: LabelLanguage;
  compact?: boolean;
  state: EnergyAnomaliesState;
  onGoToLocation: (lat: number, lng: number) => void;
  /** 카드에 상세 창이 연결돼 있으면 — 지도가 먼저 그 시설로 날아가 착지한 뒤 창이 열린다 */
  onOpenAnomaly?: (anomaly: EnergyAnomaly) => void;
  onOpenMajorQuake?: (quake: MajorQuake) => void;
}) {
  const en = lang === "en";
  const anomalies = state.kind === "ok" ? state.anomalies : [];
  const majorQuakes = state.kind === "ok" ? state.majorQuakes : [];
  const count = anomalies.length;

  return (
    <section
      aria-label={en ? "Energy facility earthquake and thermal anomalies" : "에너지 시설 지진·열점 이상"}
      data-energy-anomaly-panel
      className={`w-full ${compact ? "text-micro" : ""}`}
    >
      {/* 유럽·영국 전력 도매가 실시간 요약 — 이 칸 맨 위의 얇은 줄 */}
      <PowerGridStrip lang={lang} compact={compact} />
      {/* EU 가스 저장고 충전율 — 전력 도매가 바로 아래에서 가격과 저장고를 나란히 본다 */}
      <EuGasStorageStrip lang={lang} />
      <DeskPanelHeader
        label={en ? "Quakes · energy sites" : "지진·에너지 시설"}
        right={
          state.kind === "ok"
            ? en
              ? `${count} alert${count === 1 ? "" : "s"} · US Geological Survey (USGS) · NASA Satellite Thermal`
              : `${count}건 · 미 지질조사국(USGS) · 미 항공우주국(NASA) 위성 열점`
            : en
              ? "US Geological Survey (USGS) · NASA Satellite Thermal"
              : "미 지질조사국(USGS) · 미 항공우주국(NASA) 위성 열점"
        }
        live={state.kind === "ok" && count > 0}
      />

      {state.kind === "loading" ? (
        <p className="px-2.5 py-2 text-micro text-cv-termMuted">
          {en
            ? "Checking US Geological Survey (USGS) and NASA Satellite Thermal…"
            : "미 지질조사국(USGS)·미 항공우주국(NASA) 위성 열점 자료를 확인하는 중…"}
        </p>
      ) : state.kind === "error" ? (
        <p className="px-2.5 py-2 text-micro leading-snug text-cv-text2" data-energy-anomaly-unverified>
          {en
            ? "Could not confirm US Geological Survey (USGS) and NASA Satellite Thermal data right now. Nothing is shown rather than guessing."
            : "지금은 미 지질조사국(USGS)·미 항공우주국(NASA) 위성 열점 자료를 확인할 수 없습니다. 추측해서 채우지 않고 비워 둡니다."}
        </p>
      ) : (
        <>
          {state.anomalies.length === 0 ? (
            <p className="px-2.5 py-2 text-micro leading-snug text-cv-termMuted" data-energy-anomaly-empty>
              {en
                ? "No magnitude 5.0+ earthquake within 50 km or FRP 30 MW+ hotspot within 30 km of a tracked energy facility."
                : "등록된 에너지 시설 반경 안에 규모 5.0 이상 지진이나 FRP 30MW 이상 열점이 없습니다."}
            </p>
          ) : (
            <ul className="divide-y divide-cv-termLine/30" data-energy-anomaly-list>
              {state.anomalies.map((o) => (
                <AnomalyRow
                  key={o.id}
                  anomaly={o}
                  lang={lang}
                  onGoToLocation={onGoToLocation}
                  onOpenAnomaly={onOpenAnomaly}
                />
              ))}
            </ul>
          )}
          {!state.thermalAvailable ? (
            <p className="border-t border-cv-termLine/30 px-2.5 py-1 text-micro leading-snug text-cv-termMuted" data-energy-anomaly-thermal-unavailable>
              {en
                ? "NASA Satellite Thermal data did not load this cycle, so only earthquakes were checked."
                : "이번에는 미 항공우주국(NASA) 위성 열점 자료를 받지 못해 지진만 확인했습니다."}
            </p>
          ) : null}
          {!state.shallowAvailable ? (
            <p className="border-t border-cv-termLine/30 px-2.5 py-1 text-micro leading-snug text-cv-termMuted" data-energy-anomaly-shallow-unavailable>
              {en
                ? "USGS M2.5 shallow-quake feed did not load this cycle — shallow quake alerts are unconfirmed, not zero."
                : "이번에는 미 지질조사국(USGS) M2.5 천층 지진 피드를 받지 못해 천층 지진 경보는 확인되지 않았습니다(0건 아님)."}
            </p>
          ) : null}
          {majorQuakes.length > 0 ? (
            <MajorQuakeList
              quakes={majorQuakes}
              lang={lang}
              onGoToLocation={onGoToLocation}
              onOpenMajorQuake={onOpenMajorQuake}
            />
          ) : null}
        </>
      )}

      <p className={`border-t ${DESK_HAIRLINE} px-2.5 py-1 text-micro leading-snug text-cv-termMuted`}>
        {en
          ? `Tracked energy facilities: magnitude 5.0+ within 50 km, FRP 30 MW+ thermal hotspot within 30 km. Thermal multiples are against the facility's last 14 daily max FRP. Cause is not inferred. ${
              onOpenAnomaly || onOpenMajorQuake
                ? "Tap a row to fly there and open its detail."
                : "Tap a row to fly to the site."
            }`
          : `에너지 시설 반경 50km 안의 규모 5.0 이상 지진과 반경 30km 안의 FRP 30MW 이상 열점만 올립니다. 열점의 평시 대비 배수는 그 시설의 최근 14일 일별 최대 FRP 기준입니다. 원인은 단정하지 않습니다. ${
              onOpenAnomaly || onOpenMajorQuake
                ? "줄을 누르면 그 시설로 날아간 뒤 상세가 열립니다."
                : "줄을 누르면 그 시설로 이동합니다."
            }`}
      </p>
      {state.kind === "ok" && state.receivedAt ? (
        <p className={`border-t ${DESK_HAIRLINE} px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted`} data-energy-anomaly-asof>
          {describeObservationTime(state.receivedAt, lang, {
            label: en ? "snapshot" : "스냅샷",
            freshWindowMs: 15 * 60_000,
          })}
        </p>
      ) : null}
    </section>
  );
}

function AnomalyRow({
  anomaly,
  lang,
  onGoToLocation,
  onOpenAnomaly,
}: {
  anomaly: EnergyAnomaly;
  lang: LabelLanguage;
  onGoToLocation: (lat: number, lng: number) => void;
  onOpenAnomaly?: (anomaly: EnergyAnomaly) => void;
}) {
  const en = lang === "en";
  const name = energyAnomalyMarkerFacilityName(anomaly, lang);
  const typeText = facilityTypeLabel(anomaly.facilityType, lang);
  const summary = energyAnomalySummary(anomaly, lang);
  const sev = severityLabel(anomaly.severity, lang);
  const src = energyAnomalySourceLabel(anomaly.kind, lang);
  const at = parseTime(anomaly.occurredAt);
  const critical = anomaly.severity === "critical";
  const kindText =
    anomaly.kind === "seismic" ? (en ? "Quake" : "지진") : en ? "Thermal" : "열점";

  return (
    <li
      data-energy-anomaly-id={anomaly.id}
      className="flex items-start gap-1.5 px-2.5 py-1.5 hover:bg-cv-termLine/30"
    >
      <button
        type="button"
        onClick={() =>
          onOpenAnomaly
            ? onOpenAnomaly(anomaly)
            : onGoToLocation(anomaly.lat, anomaly.lng)
        }
        className="block min-w-0 flex-1 text-left"
        aria-label={
          en
            ? `${name}, ${typeText}, ${sev}, ${summary}. ${
                onOpenAnomaly
                  ? "Fly to this facility and open its detail."
                  : "Move the globe to this facility."
              }`
            : `${name} ${typeText}, ${sev}, ${summary}. ${
                onOpenAnomaly
                  ? "이 시설로 날아간 뒤 상세를 엽니다."
                  : "이 시설로 시점을 옮깁니다."
              }`
        }
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span
              className={`shrink-0 rounded-[2px] border px-1 font-mono text-micro font-semibold ${
                critical
                  ? "border-cv-danger/40 bg-cv-danger/15 text-cv-danger"
                  : "border-cv-warn/40 bg-cv-warn/15 text-cv-warn"
              }`}
            >
              {sev}
            </span>
            <span className="truncate text-meta font-semibold text-cv-termText">{name}</span>
            <span className="shrink-0 truncate text-micro text-cv-text2">{typeText}</span>
          </span>
          <span className="shrink-0 rounded-[2px] border border-cv-termLine/50 bg-cv-termLine/30 px-1 font-mono text-micro text-cv-text2">
            {kindText}
          </span>
        </span>
        <span className="mt-0.5 block text-micro font-semibold text-cv-termText">{summary}</span>
        {anomaly.baseline ? (
          <BaselineChip baseline={anomaly.baseline} lang={lang} className="mt-0.5" />
        ) : null}
        <span className="mt-0.5 block text-micro text-cv-termMuted">
          {at != null ? formatUtcFull(at, lang) : anomaly.occurredAt} · {src}
        </span>
      </button>
      <a
        href={anomaly.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="shrink-0 pt-0.5 font-mono text-micro text-cv-text2 underline-offset-2 hover:text-cv-termText hover:underline"
        aria-label={
          en ? `Open ${src} source for ${name}` : `${name} ${src} 출처 열기`
        }
      >
        {src} ↗
      </a>
    </li>
  );
}

function MajorQuakeList({
  quakes,
  lang,
  onGoToLocation,
  onOpenMajorQuake,
}: {
  quakes: MajorQuake[];
  lang: LabelLanguage;
  onGoToLocation: (lat: number, lng: number) => void;
  onOpenMajorQuake?: (quake: MajorQuake) => void;
}) {
  const en = lang === "en";
  return (
    <div className="border-t border-cv-termLine/30" data-energy-major-quakes>
      <p className="px-2.5 pt-1.5 pb-0.5 font-mono text-micro font-semibold uppercase tracking-[0.08em] text-cv-termMuted">
        {en ? `Global M5.5+ quakes · ${quakes.length}` : `세계 M5.5+ 대형 지진 · ${quakes.length}건`}
      </p>
      <ul className="divide-y divide-cv-termLine/30">
        {quakes.map((q) => {
          const at = parseTime(q.occurredAt);
          const big = q.magnitude >= 6.0;
          return (
            <li
              key={q.id}
              data-major-quake-id={q.id}
              className="flex items-start gap-1.5 px-2.5 py-1.5 hover:bg-cv-termLine/30"
            >
              <button
                type="button"
                onClick={() =>
                  onOpenMajorQuake
                    ? onOpenMajorQuake(q)
                    : onGoToLocation(q.lat, q.lng)
                }
                className="block min-w-0 flex-1 text-left"
                aria-label={
                  en
                    ? `Magnitude ${q.magnitude.toFixed(1)} earthquake, ${q.place}. ${
                        onOpenMajorQuake
                          ? "Fly to its epicenter and open its detail."
                          : "Move the globe to its epicenter."
                      }`
                    : `규모 ${q.magnitude.toFixed(1)} 지진, ${q.place || "위치 미상"}. ${
                        onOpenMajorQuake
                          ? "진앙으로 날아간 뒤 상세를 엽니다."
                          : "진앙으로 시점을 옮깁니다."
                      }`
                }
              >
                <span className="flex items-baseline gap-1.5">
                  <span
                    className={`shrink-0 rounded-[2px] border px-1 font-mono text-micro font-semibold ${
                      big
                        ? "border-cv-danger/40 bg-cv-danger/15 text-cv-danger"
                        : "border-cv-termLine/50 bg-cv-termLine/30 text-cv-text2"
                    }`}
                  >
                    M{q.magnitude.toFixed(1)}
                  </span>
                  <span className="truncate text-meta text-cv-termText">{q.place || "—"}</span>
                </span>
                <span className={`mt-0.5 block text-micro text-cv-termMuted ${DESK_NUM}`}>
                  {at != null ? formatUtcFull(at, lang) : q.occurredAt}
                  {q.tsunami ? (en ? " · tsunami flag" : " · 쓰나미 표시") : ""}
                </span>
              </button>
              <a
                href={q.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 pt-0.5 font-mono text-micro text-cv-text2 underline-offset-2 hover:text-cv-termText hover:underline"
                aria-label={
                  en ? "Open US Geological Survey (USGS) event page" : "미 지질조사국(USGS) 사건 페이지 열기"
                }
              >
                {en ? "US Geological Survey (USGS)" : "미 지질조사국(USGS)"} ↗
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
