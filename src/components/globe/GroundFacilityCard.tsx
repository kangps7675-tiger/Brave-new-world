"use client";

/**
 * 3D 지상 시설 클릭 카드 — 시설 요약 + 실제 감지된 이상·타격 근거 + 연결 배선 목록.
 *
 * 근거가 없는 시설에는 경고 문구를 만들지 않는다("감지된 신호 없음"만 적는다).
 * 배선은 공개 정적 인프라 맵 기준이며 실시간 유량 센서가 아니라는 문장을 항상 단다.
 */

import { useMemo } from "react";
import type { GroundFacility } from "@/data/groundFacilities";
import { GROUND_FACILITY_KIND_LABEL } from "@/data/groundFacilities";
import type { GroundFacilitySignal } from "@/lib/groundFacilitySignals";
import {
  GROUND_SIGNAL_MATCH_RULE_EN,
  GROUND_SIGNAL_MATCH_RULE_KO,
} from "@/lib/groundFacilitySignals";
import {
  GROUND_WIRING_AXIS_COLOR,
  GROUND_WIRING_AXIS_LABEL,
  GROUND_WIRING_DISCLAIMER_EN,
  GROUND_WIRING_DISCLAIMER_KO,
  GROUND_WIRING_KIND_LABEL,
  GROUND_WIRING_NEARBY_KM,
  GROUND_WIRING_NO_DATA_EN,
  GROUND_WIRING_NO_DATA_KO,
  pointToSegmentKm,
  summarizeOsmWiringAxes,
  type GroundWiringAxis,
  type GroundWiringMatch,
  type GroundWiringSource,
} from "@/lib/groundWiring";
import type { InfraOsmTelecomSite } from "@/lib/groundOsmInfra";
import {
  energyAnomalySourceLabel,
  energyAnomalySummary,
  formatAnomalyUtcShort,
  severityLabel,
} from "@/lib/energyAnomalyMarker";

type Lang = "ko" | "en";

const VERDICT_LABEL: Record<string, { ko: string; en: string }> = {
  confirmed: { ko: "교차확인", en: "Confirmed" },
  likely: { ko: "유력", en: "Likely" },
  solo: { ko: "단독 보도", en: "Single source" },
  nodata: { ko: "자료 없음", en: "No data" },
};

function verdictLabel(v: string | undefined, lang: Lang): string {
  return (VERDICT_LABEL[v ?? "nodata"] ?? VERDICT_LABEL.nodata)[lang];
}

const SOURCE_SHORT: Record<GroundWiringSource, string> = {
  GEM: "GEM",
  "CRINK-OSM": "CRINK·OSM",
  "OSM-Overpass": "OSM Overpass",
  SubmarineCable: "해저케이블",
};

const WIRING_AXES: readonly GroundWiringAxis[] = ["power", "pipeline", "telecom", "rail"];

/** epoch ms → "YYYY-MM-DD HH:mm UTC" */
function formatUtcMs(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

function shortTime(iso: string | undefined | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

function AlertBadge({ level, children }: { level: "critical" | "warning"; children: React.ReactNode }) {
  const cls =
    level === "critical"
      ? "border-[#ff3b30]/70 bg-[#ff3b30]/15 text-[#ffb4ad]"
      : "border-[#ff9a3c]/70 bg-[#ff9a3c]/15 text-[#ffd0a1]";
  return (
    <span className={`inline-flex items-center rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold uppercase tracking-wider ${cls}`}>
      {children}
    </span>
  );
}

export function GroundFacilityCard({
  facility,
  signal,
  wiring,
  lang,
  onClose,
  osmFetchedAt = null,
  osmTelecomSites = [],
}: {
  facility: GroundFacility;
  signal: GroundFacilitySignal | null;
  wiring: GroundWiringMatch[];
  lang: Lang;
  onClose: () => void;
  /** OSM Overpass 결과를 받은 시각(ms epoch). 기준 시각 표기용. */
  osmFetchedAt?: number | null;
  /** 반경 내 통신 거점(OSM 교환국·데이터센터 + 해저케이블 육양지) */
  osmTelecomSites?: InfraOsmTelecomSite[];
}) {
  const kindLabel = GROUND_FACILITY_KIND_LABEL[facility.kind];
  const name = lang === "en" ? facility.nameEn || facility.nameKo : facility.nameKo || facility.nameEn;
  const altName = lang === "en" ? facility.nameKo : facility.nameEn;
  const typeLabel =
    lang === "en"
      ? facility.typeLabelEn ?? kindLabel.en
      : facility.typeLabelKo ?? kindLabel.ko;

  const topWiring = useMemo(() => wiring.slice(0, 8), [wiring]);
  const hiddenWiringCount = Math.max(0, wiring.length - topWiring.length);

  /** OSM Overpass 실측 배선을 전력·배관·통신·철도 4축으로 센다 */
  const osmAxisCounts = useMemo(() => summarizeOsmWiringAxes(wiring), [wiring]);
  const osmAxisTotal = WIRING_AXES.reduce((sum, axis) => sum + osmAxisCounts[axis], 0);
  const nearbyTelecom = useMemo(() => {
    let landings = 0;
    let exchanges = 0;
    for (const s of osmTelecomSites) {
      const km = pointToSegmentKm(facility.lat, facility.lng, s.lat, s.lng, s.lat, s.lng);
      if (km > GROUND_WIRING_NEARBY_KM) continue;
      if (s.kind === "cable-landing") landings += 1;
      else exchanges += 1;
    }
    return { landings, exchanges };
  }, [osmTelecomSites, facility.lat, facility.lng]);

  const anomalies = signal?.anomalies ?? [];
  const confirmedStrikes = signal?.confirmedStrikes ?? [];
  const unconfirmedStrikes = signal?.unconfirmedStrikes ?? [];
  const thermal = signal?.thermal ?? [];
  const hasEvidence =
    anomalies.length > 0 || confirmedStrikes.length > 0 || thermal.length > 0;
  const hasAnySignal = hasEvidence || unconfirmedStrikes.length > 0;

  return (
    <div
      data-testid="ground-facility-card"
      className="pointer-events-auto w-[min(23rem,92vw)] max-h-[min(60vh,26rem)] overflow-y-auto rounded-[3px] border border-white/15 bg-[#070b12]/95 px-3 py-2.5 text-white shadow-2xl backdrop-blur-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-[2px] border border-white/20 px-1.5 py-0.5 font-mono text-micro uppercase tracking-wider text-white/70">
              {lang === "en" ? kindLabel.en : kindLabel.ko}
            </span>
            {signal?.level ? (
              <AlertBadge level={signal.level}>
                {signal.level === "critical"
                  ? lang === "en" ? "Alert" : "경고"
                  : lang === "en" ? "Watch" : "주의"}
              </AlertBadge>
            ) : null}
          </div>
          <p className="mt-1.5 text-body font-semibold leading-snug text-white">{name}</p>
          <p className="mt-0.5 truncate text-micro text-white/55">
            {typeLabel}
            {altName && altName !== name ? ` · ${altName}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={lang === "en" ? "Close" : "닫기"}
          className="tap-target shrink-0 rounded-[2px] border border-white/15 px-2 py-0.5 text-meta text-white/70 hover:border-white/40 hover:text-white"
        >
          ×
        </button>
      </div>

      <p className="mt-1 font-mono text-micro text-white/45">
        {facility.lat.toFixed(3)}, {facility.lng.toFixed(3)}
      </p>
      <p className="mt-0.5 text-micro text-white/40">
        {lang === "en"
          ? "Stylised 3D strategic block — not surveyed building dimensions. Outlines follow public coordinates."
          : "상징 3D 블록 · 실측 건물 도면 아님 · 공개 좌표 기준 외곽선"}
      </p>
      <p className="mt-0.5 text-micro text-white/40">
        {lang === "en" ? "Facility source" : "시설 출처"}: {facility.source} · {lang === "en" ? "coordinates snapshot 2026-12-20" : "좌표·분류 스냅샷 2026-12-20"}
      </p>

      {/* ── 군사 목적 전략 핵시설 메타 — 공개 출처·역할·좌표 정밀도·지진파 감시 연결 ── */}
      {facility.strategicNuclear ? (
        <section
          data-testid="ground-facility-strategic-nuclear"
          className="mt-2 rounded-[2px] border border-white/15 bg-white/[0.04] px-2 py-1.5"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-[2px] border border-white/30 bg-black px-1.5 py-0.5 font-mono text-micro font-semibold uppercase tracking-wider text-white">
              <span aria-hidden className="inline-block h-2 w-2 rounded-full border border-white/80 bg-black" />
              {lang === "en" ? "Strategic nuclear" : "전략 핵시설"}
            </span>
            <span className="font-mono text-micro text-white/65">
              {lang === "en" ? facility.strategicNuclear.countryEn : facility.strategicNuclear.countryKo}
            </span>
          </div>
          <p className="mt-1 text-meta leading-snug text-white/90">
            <span className="text-white/50">{lang === "en" ? "Role" : "역할"} · </span>
            {lang === "en" ? facility.strategicNuclear.roleEn : facility.strategicNuclear.roleKo}
          </p>
          <p className="mt-0.5 text-micro text-white/50">
            {lang === "en" ? "Coord. source" : "좌표 확인"}: {facility.strategicNuclear.coordSource}
            {facility.strategicNuclear.precisionKm
              ? ` · ±${facility.strategicNuclear.precisionKm}km`
              : ""}
          </p>
          <p className="mt-0.5 text-micro text-white/55">
            <a
              href={facility.strategicNuclear.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-white/40 underline-offset-2 hover:text-white"
            >
              {lang === "en" ? "Open public source" : "공개 출처 열기"} ↗
            </a>
          </p>
          {facility.strategicNuclear.seismicWatchId ? (
            <p className="mt-1 text-micro leading-snug text-white/60">
              {lang === "en"
                ? "USGS shallow-seismic watch target (nuclear-site-seismic) — shares the same coordinates."
                : "USGS 천발 지진파 감시 대상(nuclear-site-seismic)과 같은 좌표 · 지진이 잡히면 관측 신호만 표시(핵실험 단정 안 함)"}
            </p>
          ) : null}
          <p className="mt-1 text-micro leading-relaxed text-white/40">
            {lang === "en"
              ? "Verified public-source sites only · weapon presence and operating status follow open sources, not live confirmation"
              : "공개 출처로 확인된 시설만 수록 · 무기 배치·가동 상태는 공개 자료 기준이며 실시간 확인 아님"}
          </p>
        </section>
      ) : null}

      {/* ── 실제 감지된 이상·타격 근거 ── */}
      <section className="mt-2.5 border-t border-white/10 pt-2">
        <h3 className="font-mono text-micro font-semibold uppercase tracking-wider text-white/60">
          {lang === "en" ? "Detected signals" : "감지된 이상·타격 근거"}
        </h3>

        {confirmedStrikes.length > 0 ? (
          <ul className="mt-1.5 space-y-1.5">
            {confirmedStrikes.map(({ strike, basis, distanceKm }) => (
              <li key={`strike-${strike.id}`} className="rounded-[2px] border border-[#ff3b30]/45 bg-[#ff3b30]/10 px-2 py-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <AlertBadge level="critical">
                    {lang === "en" ? "Strike report" : "타격 보도"}
                  </AlertBadge>
                  <span className="font-mono text-micro text-white/60">
                    {verdictLabel(strike.verdict, lang)} · {shortTime(strike.publishedAt)}
                  </span>
                </div>
                <p className="mt-1 text-meta leading-snug text-white/90">{strike.title}</p>
                <p className="mt-0.5 text-micro text-white/50">
                  {strike.source}
                  {basis === "name-proximity"
                    ? lang === "en"
                      ? ` · named in report, ${Math.round(distanceKm * 10) / 10} km away`
                      : ` · 기사에 시설명 언급 · ${Math.round(distanceKm * 10) / 10}km 내`
                    : lang === "en"
                      ? " · tagged to this facility"
                      : " · 시설 태그 일치"}
                  {strike.url ? (
                    <>
                      {" · "}
                      <a
                        href={strike.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline decoration-white/40 underline-offset-2 hover:text-white"
                      >
                        {lang === "en" ? "source" : "원문"}
                      </a>
                    </>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        ) : null}

        {anomalies.length > 0 ? (
          <ul className="mt-1.5 space-y-1.5">
            {anomalies.map((a) => (
              <li key={`anom-${a.id}`} className="rounded-[2px] border border-[#ff9a3c]/45 bg-[#ff9a3c]/10 px-2 py-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <AlertBadge level={a.severity === "critical" ? "critical" : "warning"}>
                    {lang === "en" ? "Anomaly" : "이상 신호"} · {severityLabel(a.severity, lang)}
                  </AlertBadge>
                  <span className="font-mono text-micro text-white/60">
                    {formatAnomalyUtcShort(a.occurredAt)}
                  </span>
                </div>
                <p className="mt-1 text-meta leading-snug text-white/90">
                  {energyAnomalySummary(a, lang)}
                </p>
                <p className="mt-0.5 text-micro text-white/50">
                  {energyAnomalySourceLabel(a.kind, lang)}
                  {a.sourceUrl ? (
                    <>
                      {" · "}
                      <a
                        href={a.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline decoration-white/40 underline-offset-2 hover:text-white"
                      >
                        {lang === "en" ? "source" : "원문"}
                      </a>
                    </>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        ) : null}

        {thermal.length > 0 ? (
          <ul className="mt-1.5 space-y-1.5">
            {thermal.map(({ fire, distanceKm }) => (
              <li key={`thermal-${fire.id}`} className="rounded-[2px] border border-[#ff9a3c]/45 bg-[#ff9a3c]/10 px-2 py-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <AlertBadge level={(fire.frp ?? 0) >= 100 ? "critical" : "warning"}>
                    VIIRS {lang === "en" ? "thermal" : "열점"}
                  </AlertBadge>
                  <span className="font-mono text-micro text-white/60">
                    FRP {Math.round((fire.frp ?? 0) * 10) / 10}MW · {Math.round(distanceKm * 10) / 10}km
                  </span>
                </div>
                <p className="mt-1 text-micro text-white/60">
                  {fire.acqDate ?? "—"} {fire.acqTime ?? ""} · {fire.satellite ?? "VIIRS"}
                  {fire.daynight ? ` · ${fire.daynight}` : ""} · NASA FIRMS
                </p>
                <p className="mt-0.5 text-micro text-white/45">
                  {lang === "en"
                    ? "Thermal hotspot near the site — cause not asserted (fire, flare, or strike)."
                    : "시설 반경 열점 감지 — 원인은 단정하지 않음(화재·플레어·타격 모두 가능)"}
                </p>
              </li>
            ))}
          </ul>
        ) : null}

        {unconfirmedStrikes.length > 0 ? (
          <ul className="mt-1.5 space-y-1">
            {unconfirmedStrikes.slice(0, 4).map(({ strike, basis, distanceKm }) => (
              <li key={`strike-u-${strike.id}`} className="rounded-[2px] border border-white/10 px-2 py-1">
                <p className="text-micro text-white/60">
                  {lang === "en" ? "Unconfirmed strike report" : "교차확인 전 타격 보도"} ·{" "}
                  {verdictLabel(strike.verdict, lang)} · {shortTime(strike.publishedAt)}
                  {basis === "name-proximity"
                    ? ` · ${Math.round(distanceKm * 10) / 10}km`
                    : ""}
                </p>
                <p className="mt-0.5 text-meta leading-snug text-white/80">{strike.title}</p>
              </li>
            ))}
          </ul>
        ) : null}

        {!hasAnySignal ? (
          <p className="mt-1.5 text-meta text-white/55">
            {lang === "en"
              ? "No detected anomaly or verified strike signal (USGS · NASA FIRMS · cross-checked reports)."
              : "감지된 이상·타격 신호 없음 (USGS·NASA FIRMS·교차확인 속보 기준)"}
          </p>
        ) : null}
        {hasAnySignal && !hasEvidence ? (
          <p className="mt-1.5 text-micro text-white/45">
            {lang === "en"
              ? "Only unconfirmed reports so far — map stays in normal colour."
              : "교차확인 전 보도만 있음 — 지도 색은 평시 그대로"}
          </p>
        ) : null}
      </section>

      {/* ── 연결 배선 ── */}
      <section className="mt-2.5 border-t border-white/10 pt-2">
        <h3 className="font-mono text-micro font-semibold uppercase tracking-wider text-white/60">
          {lang === "en" ? "Nearby pipelines & grid lines (public map)" : "인근 파이프라인·전력망 배선 (공개 지도 기준)"}
        </h3>

        {/* ── 반경 25km 실측 연결 배선 4축 요약 — OpenStreetMap Overpass ── */}
        <div
          data-testid="ground-facility-osm-axes"
          className="mt-1.5 rounded-[2px] border border-white/10 bg-white/[0.03] px-2 py-1.5"
        >
          <p className="font-mono text-micro uppercase tracking-wider text-white/45">
            {lang === "en"
              ? `Connected lines within ${GROUND_WIRING_NEARBY_KM} km · OpenStreetMap Overpass`
              : `반경 ${GROUND_WIRING_NEARBY_KM}km 실측 배선 · OpenStreetMap Overpass`}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {WIRING_AXES.map((axis) => (
              <span
                key={axis}
                className="inline-flex items-center gap-1 rounded-[2px] border border-white/15 px-1.5 py-0.5 font-mono text-micro text-white/85"
              >
                <span
                  aria-hidden
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: GROUND_WIRING_AXIS_COLOR[axis] }}
                />
                {GROUND_WIRING_AXIS_LABEL[axis][lang]} {osmAxisCounts[axis]}
              </span>
            ))}
          </div>
          {nearbyTelecom.landings > 0 || nearbyTelecom.exchanges > 0 ? (
            <p className="mt-1 text-micro leading-snug text-white/55">
              {lang === "en"
                ? `Telecom sites within ${GROUND_WIRING_NEARBY_KM} km — cable landings ${nearbyTelecom.landings}, exchange/data centre ${nearbyTelecom.exchanges}`
                : `통신 거점(반경 ${GROUND_WIRING_NEARBY_KM}km) — 해저케이블 육양지 ${nearbyTelecom.landings}곳 · 교환국·데이터센터 ${nearbyTelecom.exchanges}곳`}
            </p>
          ) : null}
          {osmAxisTotal === 0 ? (
            <p className="mt-1 text-micro text-white/45">
              {osmFetchedAt
                ? lang === "en"
                  ? "No OSM Overpass line found within the radius (unverified)."
                  : "반경 내 OSM Overpass 배선 없음(미확인)"
                : lang === "en"
                  ? "OpenStreetMap Overpass not queried for this facility yet."
                  : "이 시설의 OSM Overpass 조회 전"}
            </p>
          ) : null}
          <p className="mt-1 font-mono text-micro text-white/35">© OpenStreetMap contributors (ODbL)</p>
        </div>

        {topWiring.length > 0 ? (
          <ul className="mt-1.5 space-y-1">
            {topWiring.map((m) => (
              <li key={m.pathId} className="flex items-start justify-between gap-2 text-meta">
                <span className="min-w-0">
                  <span className="text-white/60">
                    {(GROUND_WIRING_KIND_LABEL[m.kind] ?? GROUND_WIRING_KIND_LABEL.pipeline)[lang]}
                  </span>{" "}
                  <span className="break-words text-white/90">{m.name}</span>
                  <span className="ml-1 font-mono text-micro text-white/40">
                    [{SOURCE_SHORT[m.source]}]
                  </span>
                </span>
                <span className="shrink-0 font-mono text-micro text-white/50">
                  {m.attachment === "on-site"
                    ? lang === "en"
                      ? `${Math.round(m.distanceKm * 10) / 10}km to line`
                      : `선로 ${Math.round(m.distanceKm * 10) / 10}km`
                    : lang === "en"
                      ? `near ${Math.round(m.distanceKm * 10) / 10}km`
                      : `인접 ${Math.round(m.distanceKm * 10) / 10}km`}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-meta text-white/55">
            {lang === "en" ? GROUND_WIRING_NO_DATA_EN : GROUND_WIRING_NO_DATA_KO}
          </p>
        )}
        {hiddenWiringCount > 0 ? (
          <p className="mt-1 text-micro text-white/45">
            {lang === "en" ? `+${hiddenWiringCount} more` : `+${hiddenWiringCount}개 더`}
          </p>
        ) : null}
        <p className="mt-1.5 text-micro leading-relaxed text-white/40">
          {lang === "en" ? GROUND_WIRING_DISCLAIMER_EN : GROUND_WIRING_DISCLAIMER_KO}
        </p>
        <p className="mt-0.5 text-micro text-white/40">
          {lang === "en" ? "Sources: GEM · OSM Overpass · CRINK OSM" : "출처: GEM · OpenStreetMap Overpass · CRINK OSM"}
          {" · "}
          {lang === "en" ? "As of" : "기준 시각"}: {lang === "en" ? "static snapshot 2026-12-20" : "정적 스냅샷 2026-12-20"}
          {osmFetchedAt ? ` · OSM ${formatUtcMs(osmFetchedAt)}` : ""}
        </p>
        <p className="mt-1 text-micro leading-relaxed text-white/35">
          {lang === "en" ? GROUND_SIGNAL_MATCH_RULE_EN : GROUND_SIGNAL_MATCH_RULE_KO}
        </p>
      </section>
    </div>
  );
}
