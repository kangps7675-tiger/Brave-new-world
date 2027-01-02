"use client";

/**
 * 보고서 명시 좌표 전용 핀 레이어 + 클릭 카드.
 *
 * - `/api/report-explicit-coords`가 원문에서 결정론적으로 읽은 좌표만 받아 지구본에 꽂는다(LLM 0건).
 * - 일반 속보 핀과 헷갈리지 않게 작은 다크 글라스 점 + 은은한 앰버 테두리로 그린다.
 *   1.2km 안쪽 보고는 서버에서 한 핀으로 묶어 겹치지 않는다.
 * - 핀을 누르면 카메라를 옮기지 않고 그 자리에 카드가 뜬다: 배지 · 원문 표기 · 인용 문장 · 출처/화이트리스트
 *   등급 · 날짜 · 원문 링크. 「독립 현장 검증 아님」 한 줄을 항상 단다.
 * - ESC 또는 카드의 ✕로 닫는다. 소리 0건.
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { Layer, Popup, Source, useMap } from "react-map-gl/maplibre";
import { fetchClientJson } from "@/lib/clientJsonCache";
import { visibleInterval } from "@/lib/visibleInterval";
import {
  buildReportCoordPinFeatureCollection,
  type CoordPrecision,
  type CoordSourceTier,
  type ReportCoordPin,
  type ReportCoordRecord,
} from "@/lib/reportExplicitCoords";
import { OfficialVideoBadge, OfficialVideoCutIn } from "@/components/globe/OfficialVideoCutIn";
import { pickOfficialVideo } from "@/lib/officialVideo/matchOfficialVideo";
import type { OfficialVideo } from "@/lib/officialVideo/officialVideo";
import { altitudeToMapLibreZoom, mapLibreZoomToAltitude } from "@/lib/mapLibreBasemap";
import { BASEMAP_SOURCE_IDS } from "@/lib/basemapMode";
import { lockOnZoom, planShowreelFlight, runShowreelFlight } from "@/lib/showreel/showreelCameraFlight";
import { makeReticleTarget } from "@/lib/showreel/reconReticle";
import { ReconReticleOnMap } from "@/components/globe/ReconReticle";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { NewsStreamItem } from "@/lib/news/types";
import { RelatedBreakingNews } from "@/components/globe/RelatedBreakingNews";

const LooseLayer = Layer as unknown as ComponentType<Record<string, unknown>>;

export const REPORT_COORD_API_URL = "/api/report-explicit-coords";
export const REPORT_COORD_SOURCE_ID = "report-explicit-coords-source";
export const REPORT_COORD_HALO_LAYER_ID = "report-explicit-coords-halo";
export const REPORT_COORD_NEW_RING_LAYER_ID = "report-explicit-coords-new-facility-ring";
export const REPORT_COORD_DOT_LAYER_ID = "report-explicit-coords-dot";
export const REPORT_COORD_HIT_LAYER_ID = "report-explicit-coords-hit";

/** 지구본을 첫 화면 다 그린 뒤에 묻는다 — 첫 네트워크를 다투지 않게 */
const FIRST_FETCH_DELAY_MS = 2_500;
/** 같은 응답을 다시 쓰는 시간 */
const CLIENT_TTL_MS = 5 * 60_000;
/** 새 보고서·기사를 다시 묻는 주기 (탭이 보일 때만) */
const REFRESH_MS = 10 * 60_000;

const DARK_GLASS = "#0b1018";
const AMBER = "#f5b14c";

export const REPORT_COORD_TIER_LABEL: Record<CoordSourceTier, { ko: string; en: string }> = {
  official: { ko: "공식 기관 도메인(.gov/.mil)", en: "Official domain (.gov/.mil)" },
  research: { ko: "연구기관 화이트리스트", en: "Research-institute whitelist" },
  press: { ko: "방산 전문매체 화이트리스트", en: "Defense-press whitelist" },
  other: { ko: "화이트리스트 밖 도메인", en: "Outside the domain whitelist" },
};

const ORIGIN_LABEL: Record<ReportCoordRecord["origin"], { ko: string; en: string }> = {
  research: { ko: "연구기관 보고서", en: "Research report" },
  official: { ko: "공식 문서", en: "Official document" },
  news: { ko: "보도 기사", en: "News report" },
};

const PRECISION_LABEL: Record<CoordPrecision, { ko: string; en: string }> = {
  "explicit-dms": { ko: "도분초(DMS) 원문 표기", en: "Degrees-minutes notation" },
  "explicit-decimal": { ko: "십진 도 원문 표기", en: "Decimal-degree notation" },
};

export const REPORT_COORD_BADGE = { ko: "보고서 명시 좌표", en: "Report-stated coordinate" } as const;
/** 문맥에 신규·건설·확장 기지/시설 키워드가 실제로 있을 때만 붙는 별도 배지 */
export const REPORT_COORD_NEW_FACILITY_BADGE = { ko: "신규 기지·시설 단서", en: "New facility clue" } as const;
/** 키워드가 없을 때는 「신규 기지」라 하지 않고 이 중립 라벨만 단다 */
export const REPORT_COORD_GENERAL_LABEL = { ko: "일반 명시 좌표", en: "General explicit coordinate" } as const;
export const REPORT_COORD_HONESTY = {
  ko: "보고서 본문에 기재된 좌표 · 독립 현장 검증 아님",
  en: "Coordinate stated in the report text · not independently verified on the ground",
} as const;

/** ISO 시각 → `YYYY-MM-DD` (UTC). 못 읽으면 빈 문자열 */
export function reportCoordDateLabel(at: string): string {
  const ms = Date.parse(at);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toISOString().slice(0, 10);
}

function isRecord(value: unknown): value is ReportCoordRecord {
  if (!value || typeof value !== "object") return false;
  const r = value as Partial<ReportCoordRecord>;
  return (
    typeof r.id === "string" &&
    typeof r.lat === "number" &&
    Number.isFinite(r.lat) &&
    typeof r.lon === "number" &&
    Number.isFinite(r.lon) &&
    typeof r.coordText === "string" &&
    typeof r.quote === "string" &&
    typeof r.title === "string" &&
    typeof r.url === "string" &&
    typeof r.source === "string" &&
    (r.precision === "explicit-dms" || r.precision === "explicit-decimal") &&
    !!r.whitelist &&
    typeof r.whitelist.tier === "string"
  );
}

function isPin(value: unknown): value is ReportCoordPin {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<ReportCoordPin>;
  return (
    typeof p.id === "string" &&
    typeof p.lat === "number" &&
    Number.isFinite(p.lat) &&
    typeof p.lon === "number" &&
    Number.isFinite(p.lon) &&
    typeof p.coordText === "string" &&
    Array.isArray(p.reports) &&
    p.reports.length > 0 &&
    p.reports.every(isRecord)
  );
}

/** 응답 JSON에서 핀만 골라낸다. 모양이 깨진 항목은 버린다 */
export function parseReportCoordPinItems(raw: unknown): ReportCoordPin[] {
  if (!raw || typeof raw !== "object") return [];
  const payload = raw as { state?: unknown; items?: unknown };
  if (payload.state !== "ok" || !Array.isArray(payload.items)) return [];
  return payload.items.filter(isPin).map((pin) => ({
    ...pin,
    contextKind: pin.contextKind === "new-facility" ? "new-facility" : "general-coord",
    contextKeywords: Array.isArray(pin.contextKeywords) ? pin.contextKeywords.filter((k) => typeof k === "string") : [],
  }));
}

/** 지구본 클릭 카드 (지도 없이도 그려 볼 수 있는 순수 뷰) */
export function ReportExplicitCoordCard({
  pin,
  en,
  onClose,
  officialVideo = null,
  onLockOn,
  lockOnActive = false,
  newsPool = [],
}: {
  pin: ReportCoordPin;
  en: boolean;
  onClose?: () => void;
  /** 이 좌표 보고에 붙는 확인된 공식 공개(DVIDS) 영상 — 없으면 그리지 않는다 */
  officialVideo?: OfficialVideo | null;
  /** 「조준 보기」 — 지구본을 이 좌표로 비행시키고 조준경을 띄운다 */
  onLockOn?: () => void;
  lockOnActive?: boolean;
  /** 관련 속보 매칭에 쓰는 이미 받아 둔 뉴스 풀 — 없으면 «관련 속보 없음» */
  newsPool?: readonly NewsStreamItem[];
}) {
  const primary = pin.reports[0]!;
  const primaryAt = Date.parse(primary.at);
  // 위치 카드 안 «관련 속보» — 이 좌표와 제목·인용문이 겹치는 기사만 규칙으로 고른다
  const relatedAnchor = useMemo(
    () => ({
      id: pin.id,
      url: primary.url ?? null,
      title: primary.title,
      detail: primary.quote ?? null,
      lat: pin.lat,
      lng: pin.lon,
      at: Number.isFinite(primaryAt) ? primaryAt : null,
    }),
    [pin.id, pin.lat, pin.lon, primary.title, primary.quote, primary.url, primaryAt],
  );
  const sourceName = en ? primary.source : primary.sourceKo || primary.source;
  const tier = primary.whitelist.tier;
  const dateLabel = reportCoordDateLabel(primary.at);
  const contextKind = primary.contextKind === "new-facility" ? "new-facility" : "general-coord";
  const contextKeywords = Array.isArray(primary.contextKeywords) ? primary.contextKeywords.filter((k) => typeof k === "string") : [];
  const others = pin.reports.slice(1, 4);

  return (
    <section
      data-report-coord-card
      data-report-coord-card-context={contextKind}
      aria-label={en ? "Coordinate stated in the report" : "보고서 명시 좌표"}
      className="w-[min(20rem,calc(100vw-2.5rem))] rounded-[2px] border border-[#f5b14c]/55 bg-[#070b12]/95 p-2.5 text-white shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <span
          data-report-coord-badge
          className="inline-flex items-center gap-1 rounded-[2px] border border-[#f5b14c]/70 bg-[#f5b14c]/10 px-1.5 py-0.5 font-mono text-micro font-bold uppercase tracking-[0.1em] text-[#f7c873]"
        >
          <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-[#f5b14c]" />
          {en ? REPORT_COORD_BADGE.en : REPORT_COORD_BADGE.ko}
        </span>
        <button
          type="button"
          onClick={onClose}
          data-report-coord-close
          aria-label={en ? "Close coordinate card" : "좌표 카드 닫기"}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] border border-white/20 font-mono text-micro text-white/80 transition hover:border-[#f5b14c]/70 hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#f5b14c] motion-reduce:transition-none"
        >
          ✕
        </button>
      </div>

      <div
        data-report-coord-value
        className="mt-1.5 break-words font-mono text-body font-bold leading-snug tabular-nums text-[#f7c873]"
      >
        {pin.coordText}
      </div>
      <div data-report-coord-precision className="mt-0.5 font-mono text-micro text-white/55">
        {en ? PRECISION_LABEL[primary.precision].en : PRECISION_LABEL[primary.precision].ko}
      </div>

      {contextKind === "new-facility" ? (
        <div data-report-coord-context="new-facility" className="mt-1.5">
          <span
            data-report-coord-context-badge
            className="inline-flex items-center rounded-[2px] border border-[#f5b14c] bg-[#f5b14c]/20 px-1.5 py-0.5 font-mono text-micro font-bold tracking-[0.04em] text-[#ffd591]"
          >
            {en ? REPORT_COORD_NEW_FACILITY_BADGE.en : REPORT_COORD_NEW_FACILITY_BADGE.ko}
          </span>
          {contextKeywords.length > 0 ? (
            <p data-report-coord-keywords className="mt-1 break-words font-mono text-micro leading-snug text-[#f5b14c]">
              {en ? "Context words" : "문맥 키워드"}: {contextKeywords.join(", ")}
            </p>
          ) : null}
        </div>
      ) : (
        <div data-report-coord-context="general-coord" className="mt-1.5">
          <span
            data-report-coord-context-badge
            className="inline-flex items-center rounded-[2px] border border-white/20 bg-white/5 px-1.5 py-0.5 font-mono text-micro text-white/60"
          >
            {en ? REPORT_COORD_GENERAL_LABEL.en : REPORT_COORD_GENERAL_LABEL.ko}
          </span>
        </div>
      )}

      <p data-report-coord-title className="mt-1.5 break-words font-sans text-meta font-bold leading-snug text-white">
        {primary.title}
      </p>

      {officialVideo ? (
        <div className="mt-1.5" data-report-coord-official-video>
          <div className="mb-1">
            <OfficialVideoBadge en={en} video={officialVideo} />
          </div>
          <OfficialVideoCutIn en={en} video={officialVideo} tone="terminal" size="compact" />
        </div>
      ) : null}

      <blockquote
        data-report-coord-quote
        className="mt-1.5 border-l-2 border-[#f5b14c]/70 pl-2 font-sans text-meta leading-snug text-white/85"
      >
        “{primary.quote}”
      </blockquote>

      <div className="mt-2 font-mono text-micro leading-snug text-white/70">
        <span data-report-coord-source>
          {en ? ORIGIN_LABEL[primary.origin].en : ORIGIN_LABEL[primary.origin].ko} · {sourceName}
        </span>
        {" · "}
        <span data-report-coord-tier={tier} className={primary.whitelist.whitelisted ? "text-[#f5b14c]" : "text-white/55"}>
          {en ? REPORT_COORD_TIER_LABEL[tier].en : REPORT_COORD_TIER_LABEL[tier].ko}
        </span>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-micro text-white/60">
        {dateLabel ? (
          <time dateTime={primary.at} data-report-coord-date className="tabular-nums">
            {dateLabel}
          </time>
        ) : null}
        <a
          data-report-coord-link
          href={primary.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#f7c873] underline decoration-[#f5b14c]/50 underline-offset-2 hover:text-white"
        >
          {en ? "Source ↗" : "원문 보기 ↗"}
        </a>
        {primary.domain ? <span className="text-white/45">{primary.domain}</span> : null}
      </div>

      {others.length > 0 ? (
        <div data-report-coord-more className="mt-2 border-t border-white/10 pt-1.5">
          <p className="font-mono text-micro text-white/60">
            {en ? `Same spot · ${pin.count} reports` : `같은 위치 보고 ${pin.count}건`}
          </p>
          <ul className="mt-1 flex flex-col gap-0.5">
            {others.map((r) => (
              <li key={r.id} className="truncate font-mono text-micro text-white/70">
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="underline decoration-white/25 underline-offset-2 hover:text-white">
                  {r.title}
                </a>{" "}
                <span className="text-white/45">· {r.source}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p data-report-coord-honesty className="mt-2 border-t border-white/10 pt-1.5 font-sans text-micro leading-snug text-white/55">
        {en ? REPORT_COORD_HONESTY.en : REPORT_COORD_HONESTY.ko}
      </p>

      <RelatedBreakingNews
        anchor={relatedAnchor}
        pool={newsPool}
        en={en}
        tone="dark"
        compact
        limit={3}
        heading={en ? "Related breaking news" : "관련 속보"}
      />

      {onLockOn ? (
        <div className="mt-1.5 flex items-center gap-1.5">
          <button
            type="button"
            data-recon-lockon-trigger
            aria-pressed={lockOnActive}
            onClick={onLockOn}
            title={en ? "Fly out, spin and dive onto this coordinate with the recon reticle" : "이 좌표로 비행해 조준경을 띄웁니다"}
            className="h-6 rounded-[2px] border border-[#f5b14c] bg-[#f5b14c]/15 px-2 font-mono text-micro font-semibold text-[#ffd591] transition hover:border-[#f5b14c] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#f5b14c] motion-reduce:transition-none"
          >
            ◎ {lockOnActive ? (en ? "Locked on" : "조준 중") : en ? "Lock-on" : "조준 보기"}
          </button>
          <span className="font-mono text-micro text-white/45">{pin.lat.toFixed(4)}, {pin.lon.toFixed(4)}</span>
        </div>
      ) : null}
    </section>
  );
}

function useReportExplicitCoordPins(): ReportCoordPin[] {
  const [pins, setPins] = useState<ReportCoordPin[]>([]);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const raw = await fetchClientJson<unknown>(REPORT_COORD_API_URL, { ttlMs: CLIENT_TTL_MS });
      if (!alive) return;
      setPins(parseReportCoordPinItems(raw));
    };
    const timer = window.setTimeout(() => void load(), FIRST_FETCH_DELAY_MS);
    const stop = visibleInterval(() => void load(), REFRESH_MS, { immediateOnResume: false });
    return () => {
      alive = false;
      window.clearTimeout(timer);
      stop();
    };
  }, []);
  return pins;
}

const POPUP_CSS = `
.report-explicit-coord-popup .maplibregl-popup-content{padding:0;background:transparent;box-shadow:none;border-radius:0;}
.report-explicit-coord-popup .maplibregl-popup-tip{display:none;}
`;

export type ReportExplicitCoordPinsProps = { lang?: "ko" | "en"; newsPool?: readonly NewsStreamItem[] };

/** 지형(위성) 바탕이 켜져 있는가 — 켜져 있으면 조준 비행이 z 14.5~15.5 까지 내려간다 */
function mapHasTerrain(map: MapLibreMap | null): boolean {
  if (!map) return false;
  try {
    const terrain = (map as unknown as { getTerrain?: () => { source?: string } | null }).getTerrain?.();
    return Boolean(terrain && terrain.source === BASEMAP_SOURCE_IDS.terrain);
  } catch {
    return false;
  }
}

/**
 * 지구본 안(Map)에 한 줄로 얹는 전용 레이어.
 * 데이터는 컴포넌트가 스스로 받아오므로 MapGlobeView 쪽 배선은 이 컴포넌트 하나면 된다.
 */
export const ReportExplicitCoordPins = memo(function ReportExplicitCoordPins({
  lang = "ko",
  newsPool = [],
}: ReportExplicitCoordPinsProps) {
  const { current: ref } = useMap();
  const en = lang === "en";
  const pins = useReportExplicitCoordPins();
  const [pickedId, setPickedId] = useState<string | null>(null);
  /** 「조준 보기」를 누른 핀 — 비행·조준경을 이 핀으로 돌린다 */
  const [lockOnReq, setLockOnReq] = useState<{ id: string; seq: number } | null>(null);
  const lockOnPinId = lockOnReq?.id ?? null;
  const pinsRef = useRef(pins);
  pinsRef.current = pins;
  const [lockOnState, setLockOnState] = useState<"locking" | "locked">("locked");
  const fc = useMemo(() => buildReportCoordPinFeatureCollection(pins), [pins]);
  const picked = useMemo(() => (pickedId ? pins.find((p) => p.id === pickedId) ?? null : null), [pins, pickedId]);
  const map = ref?.getMap() ?? null;
  /** 이 핀의 보고서 글에 붙는 확인된 공식 공개(DVIDS) 영상 — 없으면 null */
  const pickedOfficialVideo = useMemo(() => {
    if (!picked) return null;
    const primary = picked.reports[0];
    if (!primary) return null;
    return pickOfficialVideo([primary.title, primary.quote, ...picked.reports.slice(1, 3).map((r) => r.title)]);
  }, [picked]);
  const lockOnPin = useMemo(
    () => (lockOnPinId ? pins.find((p) => p.id === lockOnPinId) ?? null : null),
    [pins, lockOnPinId],
  );
  const lockOnTarget = useMemo(() => {
    if (!lockOnPin) return null;
    const primary = lockOnPin.reports[0];
    if (!primary) return null;
    return makeReticleTarget({
      id: lockOnPin.id,
      lat: lockOnPin.lat,
      lng: lockOnPin.lon,
      label: primary.title,
      source: en ? primary.source : primary.sourceKo || primary.source,
      certainty: "exact",
      zoom: lockOnZoom(mapHasTerrain(map)),
    });
  }, [lockOnPin, en, map]);

  const closePicked = useCallback(() => {
    setPickedId(null);
    setLockOnReq(null);
  }, []);

  // 핀이 새로 받은 목록에서 사라지면 선택도 푼다
  useEffect(() => {
    if (pickedId && !pins.some((p) => p.id === pickedId)) setPickedId(null);
  }, [pins, pickedId]);

  useEffect(() => {
    const map = ref?.getMap();
    if (!map) return;
    const onClick = (e: { features?: Array<{ properties?: Record<string, unknown> }> }) => {
      const id = String(e.features?.[0]?.properties?.id ?? "");
      if (id) setPickedId(id);
    };
    const onEnter = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const onLeave = () => {
      map.getCanvas().style.cursor = "";
    };
    map.on("click", REPORT_COORD_HIT_LAYER_ID, onClick as never);
    map.on("mouseenter", REPORT_COORD_HIT_LAYER_ID, onEnter);
    map.on("mouseleave", REPORT_COORD_HIT_LAYER_ID, onLeave);
    return () => {
      map.off("click", REPORT_COORD_HIT_LAYER_ID, onClick as never);
      map.off("mouseenter", REPORT_COORD_HIT_LAYER_ID, onEnter);
      map.off("mouseleave", REPORT_COORD_HIT_LAYER_ID, onLeave);
    };
  }, [ref]);

  useEffect(() => {
    if (!pickedId) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      setPickedId(null);
      setLockOnReq(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickedId]);

  /* ── 「조준 보기」 — fly-out → 선회 → 내려꽂기 3단 비행, 입력이 오면 즉시 물러난다 ── */
  useEffect(() => {
    if (!lockOnReq) return undefined;
    const target = pinsRef.current.find((p) => p.id === lockOnReq.id) ?? null;
    const m = ref?.getMap() ?? null;
    if (!target || !m) {
      setLockOnReq(null);
      return undefined;
    }
    let from: { lat: number; lng: number; altitude: number; bearing: number } = {
      lat: 0,
      lng: 0,
      altitude: 1.4,
      bearing: 0,
    };
    try {
      const c = m.getCenter();
      from = {
        lat: c.lat,
        lng: c.lng,
        altitude: mapLibreZoomToAltitude(m.getZoom()),
        bearing: m.getBearing(),
      };
    } catch {
      /* 지도가 아직 없으면 기본 카메라에서 출발한다 */
    }
    const plan = planShowreelFlight({
      from,
      target: { lat: target.lat, lng: target.lon },
      satelliteTiles: mapHasTerrain(m),
      reducedMotion: false,
    });
    if (plan.phases.length === 0) {
      setLockOnReq(null);
      return undefined;
    }
    setLockOnState("locking");
    const handle = runShowreelFlight(plan, {
      pointOfView: (pov, ms) => {
        m.easeTo({
          center: [pov.lng, pov.lat],
          zoom: altitudeToMapLibreZoom(pov.altitude),
          bearing: pov.bearing,
          pitch: pov.pitch,
          duration: ms,
        });
      },
      onPhase: (status) => setLockOnState(status === "dive" || status === "done" ? "locked" : "locking"),
    });
    return () => handle.cancel();
  }, [lockOnReq, ref]);

  // 조준 중 유저 입력(팬·줌·클릭·키) → 남은 비행과 조준경을 즉시 거둔다. 조준 단추 자체는 예외
  useEffect(() => {
    if (!lockOnReq) return undefined;
    const yieldToUser = (ev: Event) => {
      const t = ev.target as Element | null;
      if (t && typeof t.closest === "function" && t.closest("[data-recon-lockon-trigger]")) return;
      setLockOnReq(null);
    };
    window.addEventListener("pointerdown", yieldToUser, true);
    window.addEventListener("wheel", yieldToUser, { capture: true, passive: true });
    window.addEventListener("keydown", yieldToUser, true);
    window.addEventListener("touchstart", yieldToUser, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", yieldToUser, true);
      window.removeEventListener("wheel", yieldToUser, true);
      window.removeEventListener("keydown", yieldToUser, true);
      window.removeEventListener("touchstart", yieldToUser, true);
    };
  }, [lockOnReq]);

  if (pins.length === 0) return null;

  return (
    <>
      <style>{POPUP_CSS}</style>
      <Source id={REPORT_COORD_SOURCE_ID} type="geojson" data={fc}>
        {/* 은은한 앰버 후광 — 일반 속보 핀과 구분되는 작고 또렷한 점 */}
        <LooseLayer
          id={REPORT_COORD_HALO_LAYER_ID}
          type="circle"
          paint={{
            "circle-color": AMBER,
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 0, 7, 4, 9, 8, 13],
            "circle-opacity": 0.12,
            "circle-pitch-alignment": "map",
          }}
        />
        {/* 신규·건설·확장 기지/시설 문맥이 확인된 핀만 한 겹 더 도는 밝은 앰버 링으로 강조 */}
        <LooseLayer
          id={REPORT_COORD_NEW_RING_LAYER_ID}
          type="circle"
          filter={["==", ["get", "contextKind"], "new-facility"]}
          paint={{
            "circle-color": AMBER,
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 0, 6.5, 4, 8.5, 8, 12],
            "circle-opacity": 0,
            "circle-stroke-color": "#ffd591",
            "circle-stroke-width": 1.2,
            "circle-stroke-opacity": 0.9,
          }}
        />
        {/* 다크 글라스 본체 + 앰버 테두리 */}
        <LooseLayer
          id={REPORT_COORD_DOT_LAYER_ID}
          type="circle"
          paint={{
            "circle-color": DARK_GLASS,
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 0, 3.2, 4, 4.2, 8, 5.6],
            "circle-stroke-color": AMBER,
            "circle-stroke-width": 1.4,
            "circle-stroke-opacity": 0.9,
            "circle-opacity": 0.95,
          }}
        />
        {/* 누르기 쉬운 투명 hit 원 */}
        <LooseLayer
          id={REPORT_COORD_HIT_LAYER_ID}
          type="circle"
          paint={{
            "circle-color": AMBER,
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 0, 11, 8, 15],
            "circle-opacity": 0.01,
          }}
        />
      </Source>
      {picked ? (
        <Popup
          longitude={picked.lon}
          latitude={picked.lat}
          anchor="bottom"
          offset={14}
          closeButton={false}
          closeOnClick={false}
          maxWidth="340px"
          className="report-explicit-coord-popup"
        >
          <ReportExplicitCoordCard pin={picked} en={en} onClose={closePicked}
            officialVideo={pickedOfficialVideo}
            onLockOn={() => setLockOnReq((prev) => ({ id: picked.id, seq: (prev?.seq ?? 0) + 1 }))}
            lockOnActive={lockOnPinId === picked.id}
            newsPool={newsPool}
          />
        </Popup>
      ) : null}
      {lockOnTarget ? (
        <ReconReticleOnMap map={map} en={en} target={lockOnTarget} state={lockOnState} calm={false} />
      ) : null}
    </>
  );
});
