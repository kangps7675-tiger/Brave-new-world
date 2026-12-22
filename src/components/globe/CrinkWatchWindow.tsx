"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { useDialog } from "@/hooks/useDialog";
import { SilenceDetectionCard } from "./SilenceDetectionCard";
import { useSilenceDetection } from "./hooks/useSilenceDetection";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  CRINK_ARMS_LANES,
  CRINK_ASSETS,
  CRINK_CARD_KIND_LABEL,
  CRINK_DIPLOMACY_AXES,
  CRINK_DIPLOMACY_SIDE_LABEL,
  CRINK_FLASHPOINTS,
  CRINK_IC_THREAT_AXES,
  CRINK_IC_THREAT_FRAME,
  CRINK_LEADER_WATCH_LABEL,
  CRINK_MISSILE_SITES,
  CRINK_OPS_WATCH,
  CRINK_WATCH_COUNTRIES,
  CRINK_WATCH_NAME,
  CRINK_TAB_GLYPH,
  crinkCardById,
  type CrinkArmsLane,
  type CrinkAssetId,
  type CrinkCountryId,
  type CrinkDeepRead,
  type CrinkFlashpoint,
  type CrinkOpsWatchItem,
  type CrinkPrimarySource,
} from "@/data/crinkWatch";
import { agencyAbbrLine, findEspionageCard } from "@/data/espionageBlocs";
import { openEspionage } from "@/lib/espionageOpen";
import { requestGlobeLayers } from "@/lib/globeLayerOpen";
import { crinkWatchPhotoById, type CrinkWatchPhoto } from "@/data/crinkWatchPhotos";
import {
  INTEL_VIDEO_LABEL,
  countVideosForSituationCard,
  intelVideosForSituationCard,
  situationRoomVideos,
  type IntelVideo,
} from "@/data/intelVideos";
import { VideoCountBadge, VideoPreviewModal, VideoThumb } from "./VideoPreviewModal";
import { CHINA_OSINT_PLACES } from "@/data/chinaOsintPlaces";
import { IRAN_OSINT_PLACES } from "@/data/iranOsintPlaces";
import { RUSSIA_OSINT_PLACES, isRussiaStrategicGroup } from "@/data/russiaOsintPlaces";
import { DPRK_STRATEGIC_SITES } from "@/data/dprkStrategicSites";
import {
  CRINK_RECENT_WINDOW_HOURS,
  CRINK_STATUS_LABEL,
  buildCrinkWatchBoard,
  cardViewsByCountry,
  coordLabel,
  crinkAgoLabel,
  crinkCountryMeta,
  diplomacyBySide,
  europeTurmoilViews,
  isCrinkTrendBaseline,
  kstShort,
  missileSpecsForSite,
  reachFromSite,
  safetyNote,
  sortCrinkCardViews,
  sortCrinkDiplomacyViews,
  type CrinkCardView,
  type CrinkDiplomacyView,
  type CrinkLeaderWatchView,
  type CrinkStatus,
} from "@/lib/crinkWatch";
import { CRINK_CYBER_ACTORS } from "@/lib/crinkUnified";
import {
  SWING_BLOC_DISCLAIMER,
  SWING_BLOC_INDIA_SPLIT_NOTE,
  SWING_BLOC_LEDGER_NOTE,
  SWING_BLOC_MODE_LABEL,
  SWING_BLOC_TAB_COUNTRIES,
  type SwingBlocCountry,
  type SwingBlocSourceKind,
} from "@/data/swingBlocs";
import {
  INDIA_OSINT_AS_OF,
  INDIA_OSINT_AXES,
  INDIA_OSINT_COUNTRY,
  INDIA_OSINT_DISCLAIMER,
  INDIA_OSINT_FACTS,
  INDIA_OSINT_HUBS,
  INDIA_OSINT_LABEL,
  INDIA_OSINT_LEDGER_NOTE,
  INDIA_OSINT_SOURCES,
  INDIA_OSINT_SYMBOLS,
} from "@/data/indiaDeepOsint";
import {
  DOUBLE_LEDGER_AS_OF,
  DOUBLE_LEDGER_COUNTRIES,
  DOUBLE_LEDGER_DISCLAIMER,
  DOUBLE_LEDGER_GROUPS,
  DOUBLE_LEDGER_LABEL,
  DOUBLE_LEDGER_ROW_COUNT,
  DOUBLE_LEDGER_SELF_HELP,
  DOUBLE_LEDGER_SELF_HELP_TITLE,
  DOUBLE_LEDGER_SOURCE_COUNT,
  doubleLedgerCountriesByGroup,
  doubleLedgerCountrySources,
  selfHelpCardSources,
  type AllianceSelfHelpCard,
  type DoubleLedgerCountry,
  type DoubleLedgerSource,
  type DoubleLedgerSourceKind,
} from "@/data/diplomacyDoubleLedger";
import { PreConflictRadar } from "./PreConflictRadar";
import { StatementVsPhysicsCard } from "./StatementVsPhysicsCard";
import { AllianceGreyzoneStrip } from "./AllianceGreyzoneStrip";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { KalshiMarket } from "@/lib/kalshi/types";
import { VolFuturesContrastPanel } from "./markets/VolFuturesContrastPanel";
import { usePreConflictConvergence } from "./hooks/usePreConflictConvergence";
import { useStatementVsPhysics } from "./hooks/useStatementVsPhysics";
import {
  warHistoryPresetForFlashpoint,
  type MilitaryPrepositioningRow,
  type PrepositioningWarHistoryPreset,
} from "@/lib/militaryPrepositioning";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";
import type { NewsStreamItem } from "@/lib/news/types";
import { classifyPrimaryRecordUrl } from "@/lib/primaryRecordSource";
import { PrimaryRecordBadge } from "@/components/ui/PrimaryRecordBadge";

/**
 * 전쟁사 패턴 분석 창은 화약고 체크리스트의 「전쟁사 반례 대조」를 누를 때만 내려받는다
 * (상황실 첫 화면 번들에 전쟁사 자료 18건을 싣지 않는다).
 */
const WarHistoryAnalogModal = dynamic(
  () => import("./WarHistoryAnalogModal").then((m) => m.WarHistoryAnalogModal),
  { ssr: false, loading: () => null },
);

const TERM = {
  bg: "#02040a",
  panel: "#0f172a",
  raised: "#1e293b",
  line: "#334155",
  amber: "#f59e0b",
  cyan: "#22d3ee",
  red: "#f87171",
  green: "#34d399",
  slate: "#94a3b8",
} as const;

const STATUS_COLOR: Record<CrinkStatus, string> = {
  alert: TERM.red,
  steady: TERM.green,
  unknown: TERM.slate,
};

type CrinkTab = "summary" | CrinkCountryId | "diplomacy" | "nuclear" | "swing" | "india" | "ledger";

type CrinkFocus =
  | { kind: "card"; id: string }
  | { kind: "diplomacy"; id: string }
  | { kind: "missile"; siteId: string; specId: string };

export type CrinkRangeRequest = { siteId: string; lat: number; lng: number; specId: string };

export type CrinkWatchWindowProps = {
  open: boolean;
  onClose: () => void;
  lang: LabelLanguage;
  news?: readonly NewsStreamItem[] | null;
  quakes?: readonly UsgsQuakeRow[] | null;
  /** 회색지대·동맹 조약 스트립의 관련 Polymarket 마켓 링크용 — 화면이 이미 들고 있는 목록만 */
  polymarketMarkets?: readonly PolymarketMarket[] | null;
  /** 같은 스트립의 관련 Kalshi 마켓 링크용 — 보유 시에만 */
  kalshiMarkets?: readonly KalshiMarket[] | null;
  now?: number;
  /** 처음 열 때 보여 줄 탭 — 기본은 4국 요약("summary"). 딥링크·시험에서 「swing」 등으로 바로 열 수 있다 */
  initialTab?: CrinkTab;
  onFlyTo?: (lat: number, lng: number, altitude?: number) => void;
  onShowRange?: (request: CrinkRangeRequest) => void;
  onOpenDeepReport?: (issueId: string) => void;
  onOpenLeadershipPerson?: (leaderId: string) => void;
  onOpenMarkets?: () => void;
};

const FOCUSABLE_BTN =
  "inline-flex items-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termText transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber";

function StatusBadge({ status, en }: { status: CrinkStatus; en: boolean }) {
  const color = STATUS_COLOR[status];
  return (
    <span
      data-crink-status={status}
      className="inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
      style={{ borderColor: color, color, background: "rgba(2,4,10,0.82)" }}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {CRINK_STATUS_LABEL[status][en ? "en" : "ko"]}
    </span>
  );
}

/** 카드 기준 시점 배지 — 최신 동향은 「최신 동향 · 2026-12 기준」, 배경 카드는 「참고 도감 · 2024 기준」 */
function TrendBadge({ baseline, en }: { baseline: string; en: boolean }) {
  const trend = isCrinkTrendBaseline(baseline);
  return (
    <span
      data-crink-baseline={baseline}
      data-crink-tier={trend ? "trend" : "background"}
      className="inline-flex items-center rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
      style={
        trend
          ? { borderColor: TERM.amber, color: TERM.amber, background: "rgba(2,4,10,0.82)" }
          : { borderColor: TERM.line, color: TERM.slate, background: "rgba(2,4,10,0.82)" }
      }
    >
      {trend
        ? en
          ? `Latest trend · as of ${baseline}`
          : `최신 동향 · ${baseline} 기준`
        : en
          ? `Reference · as of ${baseline}`
          : `참고 도감 · ${baseline} 기준`}
    </span>
  );
}

/** 실시간 피드 매칭 칩 — 카드 아래 보조로 붙여 「이 동향이 지금도 이어지고 있음」을 보여 준다 */
function LiveMatchChip({
  view,
  now,
  en,
}: {
  view: Pick<CrinkCardView, "status" | "recentMatchCount" | "latestRecentAt">;
  now: number;
  en: boolean;
}) {
  if (view.status === "unknown") {
    return (
      <span
        data-crink-live-chip="pending"
        className="inline-flex items-center rounded-[2px] border border-cv-termLine px-1.5 py-0.5 font-mono text-micro leading-none text-cv-termMuted"
      >
        {en ? "Feed pending · unconfirmed" : "피드 미수신 · 미확인"}
      </span>
    );
  }
  if (view.recentMatchCount > 0) {
    return (
      <span
        data-crink-live-chip="matched"
        data-crink-match-count={view.recentMatchCount}
        className="inline-flex items-center gap-1 rounded-[2px] border border-cv-termLine px-1.5 py-0.5 font-mono text-micro leading-none"
        style={{ color: TERM.green }}
      >
        ● {en ? `${view.recentMatchCount} live match${view.recentMatchCount === 1 ? "" : "es"} · ${crinkAgoLabel(view.latestRecentAt, now, en)}` : `실시간 매칭 ${view.recentMatchCount}건 · ${crinkAgoLabel(view.latestRecentAt, now, en)}`}
      </span>
    );
  }
  return (
    <span
      data-crink-live-chip="none"
      className="inline-flex items-center rounded-[2px] border border-cv-termLine px-1.5 py-0.5 font-mono text-micro leading-none text-cv-termMuted"
    >
      {en ? `No match in ${CRINK_RECENT_WINDOW_HOURS}h` : `최근 ${CRINK_RECENT_WINDOW_HOURS}시간 매칭 없음`}
    </span>
  );
}

/** 장문 심층 기사·리포트 목록 — HTTP 200 확인 URL만 데이터에 싣는다 */
function DeepReadList({ reads, en }: { reads: readonly CrinkDeepRead[]; en: boolean }) {
  if (reads.length === 0) return null;
  return (
    <ul className="mt-1 space-y-1.5" data-crink-deep-reads>
      {reads.map((r) => (
        <li key={r.url} className="flex flex-col gap-0.5 border-b border-cv-termLine pb-1.5 last:border-b-0 last:pb-0">
          <a
            href={r.url}
            target="_blank"
            rel="noopener noreferrer"
            data-crink-deep-read={r.url}
            className="text-micro leading-snug text-cv-termText2 underline decoration-1 underline-offset-2 hover:text-cv-amberText"
          >
            {en ? r.labelEn : r.labelKo} ↗
          </a>
          <span className="font-mono text-micro text-cv-termMuted">{r.source}</span>
        </li>
      ))}
    </ul>
  );
}

/** 첩보전 탭의 연결 사건 — 누르면 상황실을 닫고 첩보전 해당 카드를 펼친다 */
function EspionageLinks({
  ids,
  en,
  onOpen,
}: {
  ids: readonly string[] | undefined;
  en: boolean;
  onOpen: (cardId: string) => void;
}) {
  const cards = (ids ?? []).map((id) => findEspionageCard(id)).filter((c): c is NonNullable<typeof c> => Boolean(c));
  if (cards.length === 0) return null;
  return (
    <ul className="mt-1 space-y-1.5" data-crink-espionage-links>
      {cards.map((card) => (
        <li key={card.id} className="rounded-[2px] border border-cv-termLine bg-cv-termBg p-2">
          <p className="font-mono text-micro text-cv-termMuted">
            {card.date} · {agencyAbbrLine(card)}
          </p>
          <p className="mt-0.5 text-micro font-semibold leading-snug text-cv-termText">{en ? card.title.en : card.title.ko}</p>
          <p className="mt-0.5 text-micro leading-snug text-cv-termText2">{en ? card.summary.en : card.summary.ko}</p>
          <button
            type="button"
            data-crink-espionage-link={card.id}
            onClick={() => onOpen(card.id)}
            className={`${FOCUSABLE_BTN} mt-1.5`}
          >
            {en ? "Open in Espionage" : "첩보전에서 열기"}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** 고위급 동정 사진 — 조직도에 검증된 본인 사진만 쓰고, 없으면 이니셜 배지 */
function LeaderAvatar({ view, en }: { view: CrinkLeaderWatchView; en: boolean }) {
  const [failed, setFailed] = useState(false);
  const initial = (en ? view.nameEn : view.nameKo).trim().slice(0, 1) || "?";
  if (!view.photo || failed) {
    return (
      <span
        aria-label={`${en ? view.nameEn : view.nameKo} (${en ? "no photo" : "사진 없음"})`}
        data-crink-leader-photo="fallback"
        data-crink-leader-id={view.leaderId}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border border-cv-termLine bg-cv-termRaised font-mono text-micro font-semibold text-cv-termText2"
      >
        {initial}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={view.photo}
      alt={en ? view.nameEn : view.nameKo}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      data-crink-leader-photo="person"
      data-crink-leader-id={view.leaderId}
      className="h-7 w-7 shrink-0 rounded-[2px] border border-cv-termLine object-cover object-top"
    />
  );
}

/**
 * 「1차 원문 근거」 목록 — 정부·군·국제기구·싱크탱크 공식 원문 호스트에만
 * 「PRIMARY RECORD · VERIFIED OSINT」 스탬프를 단다. Wikipedia·Wikimedia·언론 주소는 그대로 둔다.
 */
function CrinkPrimarySourceList({ sources, en }: { sources: readonly CrinkPrimarySource[]; en: boolean }) {
  return (
    <ul className="space-y-1.5">
      {sources.map((s) => {
        const record = classifyPrimaryRecordUrl(s.url);
        return (
          <li key={s.url} className="flex flex-col items-start gap-1">
            {record ? (
              <PrimaryRecordBadge
                en={en}
                issuer={record.issuer}
                href={s.url}
                tone="dark"
                size="sm"
                authority={record.authority}
              />
            ) : null}
            <a
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-micro leading-snug text-cv-termText2 underline decoration-1 underline-offset-2 hover:text-cv-amberText"
            >
              {s.label} ↗
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function PhotoWithFallback({
  photo,
  alt,
  className,
  eager = false,
}: {
  photo: CrinkWatchPhoto | undefined;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!photo || failed) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-cv-termPanel ${className ?? ""}`}
        role="img"
        aria-label={`${alt} (사진 없음)`}
        data-crink-photo-fallback
      >
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden>
          <rect x="4" y="4" width="312" height="172" fill={TERM.bg} stroke={TERM.line} strokeWidth="1.5" />
          <path d="M16 140 L70 96 L120 128 L176 84 L232 122 L288 92 L304 110 L304 168 L16 168 Z" fill={TERM.panel} stroke={TERM.raised} />
          <text x="16" y="30" fill={TERM.amber} fontFamily="monospace" fontSize="12" letterSpacing="1.4">
            SITE IMAGE UNAVAILABLE
          </text>
        </svg>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photo.url}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover ${className ?? ""}`}
      data-crink-photo={photo.id}
    />
  );
}

function AssetChips({
  assets,
  en,
  onSelect,
}: {
  assets: readonly CrinkAssetId[];
  en: boolean;
  onSelect?: (asset: CrinkAssetId) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {assets.map((id) => {
        const def = CRINK_ASSETS.find((a) => a.id === id);
        if (!def) return null;
        const label = en ? def.labelEn : def.labelKo;
        if (onSelect) {
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              data-crink-asset-chip={id}
              className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText"
            >
              {label}
            </button>
          );
        }
        return (
          <span
            key={id}
            data-crink-asset-chip={id}
            className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro text-cv-termText2"
          >
            {label}
          </span>
        );
      })}
    </div>
  );
}

/** 사진 위에 좌표·문서 번호·상태를 얹은 카드 머리 */
function TelemetryPhoto({
  photoId,
  alt,
  stamp,
  status,
  lat,
  lng,
  en,
  tall = false,
  videoCount = 0,
}: {
  photoId: string;
  alt: string;
  stamp: string;
  status?: CrinkStatus;
  lat: number;
  lng: number;
  en: boolean;
  tall?: boolean;
  videoCount?: number;
}) {
  const photo = crinkWatchPhotoById(photoId);
  return (
    <div
      className={`relative w-full overflow-hidden border-b border-cv-termLine bg-cv-termBg ${
        tall ? "aspect-[16/9] sm:aspect-[21/9]" : "aspect-[16/10]"
      }`}
    >
      <PhotoWithFallback photo={photo} alt={alt} eager={tall} />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: "linear-gradient(to top, rgba(2,4,10,0.88) 0%, rgba(2,4,10,0.12) 55%, rgba(2,4,10,0.45) 100%)" }}
      />
      <span
        className="absolute left-2 top-2 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
        style={{ borderColor: TERM.cyan, color: TERM.cyan, background: "rgba(2,4,10,0.82)" }}
      >
        {stamp}
      </span>
      {status ? (
        <span className="absolute right-2 top-2">
          <StatusBadge status={status} en={en} />
        </span>
      ) : null}
      {videoCount > 0 ? (
        <span className="absolute left-2 top-9">
          <VideoCountBadge count={videoCount} en={en} />
        </span>
      ) : null}
      <div className="absolute inset-x-2 bottom-1.5 flex items-end justify-between gap-2 font-mono text-micro leading-none">
        <span className="text-cv-termText2" data-crink-telemetry-coord>
          {coordLabel(lat, lng)}
        </span>
        <span className="shrink-0 text-cv-termMuted">{en ? "ARCHIVE / LIVE" : "기록 / 실시간"}</span>
      </div>
    </div>
  );
}

function reasonLines(view: CrinkCardView, en: boolean): string[] {
  return view.reasons.slice(0, 2).map((r) => (en ? r.en : r.ko));
}

function CardTile({
  view,
  en,
  now,
  onOpen,
  onDeep,
  onPlayVideo,
}: {
  view: CrinkCardView;
  en: boolean;
  now: number;
  onOpen: () => void;
  onDeep?: () => void;
  onPlayVideo?: (video: IntelVideo) => void;
}) {
  const { card } = view;
  const lang = en ? "en" : "ko";
  const lines = reasonLines(view, en);
  const videos = intelVideosForSituationCard(card.id);
  return (
    <article
      data-crink-card={card.id}
      data-crink-card-status={view.status}
      className="flex flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termPanel"
    >
      <button type="button" onClick={onOpen} className="block w-full text-left" aria-label={`${card.titleEn} — 자세히 보기`}>
        <TelemetryPhoto
          photoId={card.photoId}
          alt={en ? card.titleEn : card.titleKo}
          stamp={card.stamp}
          status={view.status}
          lat={card.lat}
          lng={card.lng}
          en={en}
          videoCount={videos.length}
        />
      </button>
      <div className="flex grow flex-col gap-2 p-3">
        <div className="flex flex-wrap items-center gap-1" data-crink-card-badges>
          <TrendBadge baseline={view.baseline} en={en} />
          <LiveMatchChip view={view} now={now} en={en} />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: TERM.amber }}>
            {CRINK_CARD_KIND_LABEL[card.kind][lang]} · {en ? card.placeEn : card.placeKo}
          </p>
        </div>
        <button type="button" onClick={onOpen} className="text-left">
          <h4 className="text-caption font-semibold leading-snug text-cv-termText hover:text-cv-amberText">
            {en ? card.titleEn : card.titleKo}
          </h4>
          <p className="mt-1 line-clamp-2 text-micro leading-relaxed text-cv-termText2">
            {en ? card.oneLinerEn : card.oneLinerKo}
          </p>
        </button>
        {lines.length > 0 ? (
          <ul className="space-y-0.5">
            {lines.map((line, i) => (
              <li key={i} className="truncate font-mono text-micro" style={{ color: TERM.cyan }} title={line}>
                ▸ {line}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          <AssetChips assets={card.assets} en={en} />
          <div className="flex flex-wrap items-center gap-1">
            {videos.length > 0 && onPlayVideo ? (
              <button
                type="button"
                onClick={() => onPlayVideo(videos[0]!)}
                data-crink-video={card.id}
                className={FOCUSABLE_BTN}
                aria-label={en ? `Play video (${videos.length})` : `영상 재생 (${videos.length}편)`}
              >
                {en ? INTEL_VIDEO_LABEL.en : INTEL_VIDEO_LABEL.ko} {videos.length}
              </button>
            ) : null}
            {onDeep ? (
              <button type="button" onClick={onDeep} data-crink-deep={card.id} className={FOCUSABLE_BTN}>
                {en ? "Deep report" : "심층 보고서로 분석"}
              </button>
            ) : null}
            <button type="button" onClick={onOpen} data-crink-open={card.id} className={FOCUSABLE_BTN}>
              {en ? "Open" : "자세히"}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function DiplomacyTile({
  view,
  en,
  now,
  onOpen,
  onDeep,
  onPlayVideo,
}: {
  view: CrinkDiplomacyView;
  en: boolean;
  now: number;
  onOpen: () => void;
  onDeep?: () => void;
  onPlayVideo?: (video: IntelVideo) => void;
}) {
  const { card } = view;
  const lang = en ? "en" : "ko";
  const latest = view.news[0];
  const videos = intelVideosForSituationCard(card.id);
  return (
    <article
      data-crink-diplomacy={card.id}
      data-crink-card-status={view.status}
      className="flex flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termPanel"
    >
      <button type="button" onClick={onOpen} className="block w-full text-left">
        <TelemetryPhoto
          photoId={card.photoId}
          alt={en ? card.titleEn : card.titleKo}
          stamp={card.stamp}
          status={view.status}
          lat={card.lat}
          lng={card.lng}
          en={en}
          videoCount={videos.length}
        />
      </button>
      <div className="flex grow flex-col gap-2 p-3">
        <div className="flex flex-wrap items-center gap-1" data-crink-card-badges>
          <TrendBadge baseline={view.baseline} en={en} />
          <LiveMatchChip view={view} now={now} en={en} />
        </div>
        <p className="flex items-center gap-2 font-mono text-micro uppercase tracking-[0.08em]" style={{ color: TERM.cyan }}>
          <span>{en ? card.tieEn : card.tieKo}</span>
          <span className="rounded-[2px] border border-cv-termLine px-1 py-0.5" style={{ color: TERM.amber }}>
            {CRINK_DIPLOMACY_SIDE_LABEL[card.side][lang]}
          </span>
        </p>
        <button type="button" onClick={onOpen} className="text-left">
          <h4 className="text-caption font-semibold leading-snug text-cv-termText hover:text-cv-amberText">
            {en ? card.titleEn : card.titleKo}
          </h4>
          <p className="mt-1 line-clamp-2 text-micro leading-relaxed text-cv-termText2">
            {en ? card.oneLinerEn : card.oneLinerKo}
          </p>
        </button>
        {card.europeChain ? (
          <p className="font-mono text-micro" style={{ color: TERM.amber }} data-crink-europe-chain-hint={card.id}>
            {en ? "Turmoil → policy shift (scenario) → assets" : "격동 → 정책 전환(시나리오) → 자산"}
          </p>
        ) : null}
        {latest ? (
          <p className="truncate font-mono text-micro" style={{ color: TERM.green }} title={latest.titleKo || latest.title}>
            ● {(en ? latest.title : latest.titleKo || latest.title).slice(0, 64)}
          </p>
        ) : (
          <p className="font-mono text-micro text-cv-termMuted">{en ? "No recent report matched" : "최근 매칭 보도 없음"}</p>
        )}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          <AssetChips assets={card.assets} en={en} />
          <div className="flex flex-wrap items-center gap-1">
            {videos.length > 0 && onPlayVideo ? (
              <button
                type="button"
                onClick={() => onPlayVideo(videos[0]!)}
                data-crink-video={card.id}
                className={FOCUSABLE_BTN}
                aria-label={en ? `Play video (${videos.length})` : `영상 재생 (${videos.length}편)`}
              >
                {en ? INTEL_VIDEO_LABEL.en : INTEL_VIDEO_LABEL.ko} {videos.length}
              </button>
            ) : null}
            {onDeep ? (
              <button type="button" onClick={onDeep} data-crink-deep={card.id} className={FOCUSABLE_BTN}>
                {en ? "Deep report" : "심층 보고서로 분석"}
              </button>
            ) : null}
            <button type="button" onClick={onOpen} data-crink-open={card.id} className={FOCUSABLE_BTN}>
              {en ? "Open" : "자세히"}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

/** 유럽 정치 격동 · 각자도생 3단 연결 — 격동 → 정책 전환 가능성(단정 금지) → 연관 자산 */
function EuropeChainSteps({
  view,
  en,
  compact = false,
}: {
  view: CrinkDiplomacyView;
  en: boolean;
  compact?: boolean;
}) {
  const chain = view.card.europeChain;
  if (!chain) return null;
  const steps = [
    { id: "turmoil", label: en ? "Turmoil" : "정치 격동", text: en ? chain.turmoilEn : chain.turmoilKo, color: TERM.cyan },
    {
      id: "policy",
      label: en ? "Policy shift (scenario)" : "정책 전환 가능성",
      text: en ? chain.policyShiftEn : chain.policyShiftKo,
      color: TERM.amber,
    },
    { id: "asset", label: en ? "Linked assets" : "연관 자산", text: en ? chain.assetLinkEn : chain.assetLinkKo, color: TERM.green },
  ];
  return (
    <ol data-crink-europe-chain={view.card.id} className="mt-1.5 space-y-1">
      {steps.map((s) => (
        <li
          key={s.id}
          data-crink-europe-step={s.id}
          className="border-l-2 pl-2 text-micro leading-relaxed text-cv-termText2"
          style={{ borderColor: s.color }}
        >
          <span className="mr-1 font-mono text-micro font-semibold" style={{ color: s.color }}>
            {s.label}
          </span>
          <span className={compact ? "line-clamp-2" : undefined}>{s.text}</span>
        </li>
      ))}
    </ol>
  );
}

/** 나라별 전략 거점 도감 — 기존 OSINT 사전에서 핵심만 추린다 */
type AtlasPoint = { id: string; nameKo: string; nameEn: string; kindKo: string; kindEn: string; lat: number; lng: number };

function atlasPoints(country: CrinkCountryId): AtlasPoint[] {
  if (country === "kp") {
    return DPRK_STRATEGIC_SITES.slice(0, 14).map((s) => ({
      id: s.id,
      nameKo: s.labelKo,
      nameEn: s.labelEn,
      kindKo: DPRK_KIND_KO[s.kind] ?? s.kind,
      kindEn: s.kind,
      lat: s.lat,
      lng: s.lng,
    }));
  }
  if (country === "cn") {
    return CHINA_OSINT_PLACES.filter((p) =>
      ["rocket", "maritime", "amphibious", "economic", "energy", "cable", "nuclear-test"].includes(p.group),
    )
      .slice(0, 16)
      .map((p) => ({
        id: p.id,
        nameKo: p.nameKo,
        nameEn: p.nameEn,
        kindKo: p.category,
        kindEn: p.category,
        lat: p.lat,
        lng: p.lng,
      }));
  }
  if (country === "ru") {
    // 지구본 「전략 거점」 레이어처럼 군사·전략 거점을 먼저 보여 준다(산업·수출항 제외)
    const strategic = RUSSIA_OSINT_PLACES.filter((p) => isRussiaStrategicGroup(p.group));
    const list = strategic.length > 0 ? strategic : RUSSIA_OSINT_PLACES;
    return list.slice(0, 16).map((p) => ({
      id: p.id,
      nameKo: p.nameKo,
      nameEn: p.nameEn,
      kindKo: p.kindKo,
      kindEn: p.kindEn,
      lat: p.lat,
      lng: p.lng,
    }));
  }
  return IRAN_OSINT_PLACES.slice(0, 16).map((p) => ({
    id: p.id,
    nameKo: p.nameKo,
    nameEn: p.nameEn,
    kindKo: p.group,
    kindEn: p.group,
    lat: p.lat,
    lng: p.lng,
  }));
}

const DPRK_KIND_KO: Record<string, string> = {
  nuclear: "핵시설",
  enrichment: "우라늄 농축",
  launch: "발사장",
  missile: "미사일",
  submarine: "잠수함",
  airbase: "공군기지",
  port: "항만",
  border: "국경",
  munitions: "군수",
  nll: "서해 NLL",
};

function LeadershipStrip({
  leaders,
  en,
  onOpen,
}: {
  leaders: CrinkLeaderWatchView[];
  en: boolean;
  onOpen?: (leaderId: string) => void;
}) {
  if (leaders.length === 0) return null;
  return (
    <div data-crink-leadership-strip className="border-b border-cv-termLine bg-cv-termPanel px-3 py-2">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
          {en ? "Senior leadership watch" : "고위급 이상 동정"}
        </p>
        <span className="font-mono text-micro text-cv-termMuted">
          {en ? "Opens the person card in the org chart" : "누르면 조직도 해당 인물 카드로 이동"}
        </span>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {leaders.map((l) => {
          const label = CRINK_LEADER_WATCH_LABEL[l.watch.kind][en ? "en" : "ko"];
          const href = `/leadership?leader=${encodeURIComponent(l.leaderId)}`;
          const inner = (
            <>
              <LeaderAvatar view={l} en={en} />
              <span className="rounded-[2px] border border-cv-amber/50 px-1 py-0.5 font-mono text-micro font-semibold" style={{ color: TERM.amber }}>
                {label}
              </span>
              <span className="font-semibold text-cv-termText">{en ? l.nameEn : l.nameKo}</span>
              <span className="truncate text-cv-termMuted">
                {l.mentioned && l.news[0]
                  ? (en ? l.news[0].title : l.news[0].titleKo || l.news[0].title).slice(0, 42)
                  : en
                    ? l.watch.focusEn
                    : l.watch.focusKo}
              </span>
              {l.mentioned ? (
                <span className="shrink-0 font-mono text-micro" style={{ color: TERM.green }}>
                  ●
                </span>
              ) : null}
            </>
          );
          const cls =
            "flex shrink-0 items-center gap-1.5 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro transition hover:border-cv-amber/60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber";
          return onOpen ? (
            <button
              key={l.watch.id}
              type="button"
              data-crink-leader={l.leaderId}
              onClick={() => onOpen(l.leaderId)}
              className={cls}
              title={`${l.titleKo} · ${l.watch.focusKo}`}
            >
              {inner}
            </button>
          ) : (
            <a key={l.watch.id} href={href} data-crink-leader={l.leaderId} className={cls} title={`${l.titleKo} · ${l.watch.focusKo}`}>
              {inner}
            </a>
          );
        })}
      </div>
    </div>
  );
}

function DeepButton({ onClick, en }: { onClick?: () => void; en: boolean }) {
  if (!onClick) return null;
  return (
    <button type="button" onClick={onClick} data-crink-deep-action className={FOCUSABLE_BTN}>
      {en ? "Analyze in deep report" : "심층 보고서로 분석"}
    </button>
  );
}

function GlobeButton({
  onClick,
  en,
  label,
}: {
  onClick?: () => void;
  en: boolean;
  label?: string;
}) {
  if (!onClick) return null;
  return (
    <button type="button" onClick={onClick} data-crink-globe-action className={FOCUSABLE_BTN}>
      {label ?? (en ? "Show on globe" : "지구본에서 보기")}
    </button>
  );
}

/** 미 정보공동체가 주시하는 위협 축 한 줄 — 해당 나라 동향집 머리에 붙인다 */
function ThreatAxesNote({ country, en }: { country: CrinkCountryId | "all"; en: boolean }) {
  const rows = CRINK_IC_THREAT_AXES.filter((a) => (country === "all" ? true : a.id === country));
  if (rows.length === 0) return null;
  return (
    <div data-crink-threat-axes className="mt-1.5 rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2 py-1.5">
      <p className="font-mono text-micro leading-relaxed text-cv-termMuted">
        {en ? "US IC threat axes: " : "미 정보공동체 주시 축: "}
        {rows.map((r) => (
          <span key={r.id} className="text-cv-termText2" data-crink-threat-axis={r.id}>
            {(en ? r.labelEn : r.labelKo) + " — " + (en ? r.axesEn.join(", ") : r.axesKo.join(", ")) + " "}
          </span>
        ))}
        <a
          href={rows[0]!.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-1 underline-offset-2 hover:text-cv-amberText"
        >
          {rows[0]!.sourceLabel} ↗
        </a>
      </p>
    </div>
  );
}

/** CRINK 4국 간 병력·무기·기술 거래와 무기 확산 고리 (러-우전 역전파 포함) */
function ArmsLanesBlock({ en, onOpenCard }: { en: boolean; onOpenCard: (cardId: string) => void }) {
  return (
    <section className="mt-3" data-crink-arms>
      <h3 className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
        {en ? "CRINK troops · arms · technology trade and proliferation loop" : "CRINK 병력·무기·기술 거래 · 확산 고리"}
      </h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {CRINK_ARMS_LANES.map((lane: CrinkArmsLane) => (
          <article
            key={lane.id}
            data-crink-arms-lane={lane.id}
            className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5"
          >
            <p className="flex items-center gap-1.5 text-micro font-semibold text-cv-termText">
              <span aria-hidden>{lane.flags.join(" ")}</span>
              <span>{en ? lane.laneEn : lane.laneKo}</span>
            </p>
            <p className="mt-1 text-micro leading-relaxed text-cv-termText2">
              <span className="font-mono" style={{ color: TERM.amber }}>{en ? "SENDS " : "보내는 것 "}</span>
              {en ? lane.giveEn : lane.giveKo}
            </p>
            <p className="mt-0.5 text-micro leading-relaxed text-cv-termText2">
              <span className="font-mono" style={{ color: TERM.green }}>{en ? "GETS " : "받는 것 "}</span>
              {en ? lane.getEn : lane.getKo}
            </p>
            <p className="mt-1 border-l-2 pl-1.5 text-micro leading-relaxed text-cv-termText2" style={{ borderColor: TERM.red }}>
              <span className="font-mono" style={{ color: TERM.red }}>{en ? "UKRAINE LOOP " : "우크라 전선 → 역전파 "}</span>
              {en ? lane.loopEn : lane.loopKo}
            </p>
            <button type="button" onClick={() => onOpenCard(lane.cardId)} data-crink-arms-open={lane.id} className={`${FOCUSABLE_BTN} mt-1.5`}>
              {en ? "Open detail" : "상세 카드"}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

/** 잠재 화약고 — 아직 전면 충돌로 터지지 않았지만 불씨가 쌓이는 곳과 CRINK 연계 고리 */
function FlashpointsBlock({ scope, en }: { scope: "all" | CrinkCountryId; en: boolean }) {
  const byScope: Record<CrinkCountryId, string[]> = {
    kp: ["fp-south-china-sea"],
    cn: [
      "fp-lac",
      "fp-south-china-sea",
      "fp-arctic",
      "fp-venezuela",
      "fp-east-china-sea",
      "fp-panama-canal",
      "fp-central-asia-caspian",
    ],
    ru: [
      "fp-moldova",
      "fp-balkans",
      "fp-arctic",
      "fp-sahel",
      "fp-suwalki-kaliningrad",
      "fp-belarus-north",
      "fp-greenland-giuk",
      "fp-south-caucasus",
      "fp-central-asia-caspian",
    ],
    ir: [
      "fp-venezuela",
      "fp-sahel",
      "fp-red-sea-bab-el-mandeb",
      "fp-south-caucasus",
      "fp-central-asia-caspian",
    ],
  };
  const list: readonly CrinkFlashpoint[] =
    scope === "all" ? CRINK_FLASHPOINTS : CRINK_FLASHPOINTS.filter((f) => byScope[scope].includes(f.id));
  if (list.length === 0) return null;
  return (
    <section className="mt-3" data-crink-flashpoints={scope}>
      <h3 className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
        {en ? "Latent flashpoints · not yet burning, embers piling up" : "잠재 화약고 · 아직 안 터졌지만 불씨가 쌓이는 곳"}
      </h3>
      <div className="grid gap-2 lg:grid-cols-2">
        {list.map((fp) => (
          <article
            key={fp.id}
            data-crink-flashpoint={fp.id}
            className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5"
          >
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h4 className="text-caption font-semibold text-cv-termText">{en ? fp.nameEn : fp.nameKo}</h4>
              <span className="font-mono text-micro text-cv-termMuted">{en ? fp.placeEn : fp.placeKo}</span>
              <span className="ml-auto font-mono text-micro text-cv-termMuted">{coordLabel(fp.lat, fp.lng)}</span>
            </div>
            <p className="mt-1 text-micro leading-relaxed text-cv-termText2">{en ? fp.statusEn : fp.statusKo}</p>
            <div className="mt-1.5 rounded-[2px] border-l-2 bg-cv-termBg px-2 py-1.5" style={{ borderColor: TERM.amber }} data-crink-flashpoint-link>
              <p className="font-mono text-micro font-semibold" style={{ color: TERM.amber }}>
                {en ? "CRINK LINK" : "CRINK 연계 고리"}
              </p>
              <p className="mt-0.5 text-micro leading-relaxed text-cv-termText">{en ? fp.crinkLinkEn : fp.crinkLinkKo}</p>
            </div>
            <div className="mt-1.5">
              <AssetChips assets={fp.assets} en={en} />
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <div>
                <p className="font-mono text-micro font-semibold uppercase" style={{ color: TERM.cyan }}>
                  {en ? "Primary sources" : "1차 원문 근거"}
                </p>
                <CrinkPrimarySourceList sources={fp.primarySources} en={en} />
              </div>
              <div>
                <p className="font-mono text-micro font-semibold uppercase" style={{ color: TERM.cyan }}>
                  {en ? "In-depth reports" : "관련 심층 기사 · 리포트"}
                </p>
                <DeepReadList reads={fp.deepReads} en={en} />
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

const OPS_FLY_TO: Record<string, { lat: number; lng: number }> = {
  "ops-taiwan": { lat: 24.5, lng: 119.5 },
  "ops-korea": { lat: 37.79, lng: 124.82 },
  "ops-ukraine": { lat: 48.0, lng: 37.8 },
  "ops-hormuz": { lat: 26.57, lng: 56.25 },
  "ops-baltic": { lat: 57.6, lng: 20.0 },
};

/** 전쟁 징후·군사 움직임 감시 — 지구본 레이어(훈련구역·항모·정찰기·AIS·NAVAREA)로 바로 연결 */
function OpsWatchBlock({ scope, en, onShowOnGlobe }: { scope: "all" | CrinkCountryId; en: boolean; onShowOnGlobe: (item: CrinkOpsWatchItem) => void }) {
  const list = scope === "all" ? CRINK_OPS_WATCH : CRINK_OPS_WATCH.filter((i) => i.scope === scope);
  if (list.length === 0) return null;
  return (
    <section className="mt-3" data-crink-ops={scope}>
      <h3 className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.red }}>
        {en ? "War indicators · military movement watch" : "전쟁 징후·군사 움직임 감시"}
      </h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {list.map((item) => (
          <article key={item.id} data-crink-ops-item={item.id} className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5">
            <p className="text-micro font-semibold text-cv-termText">{en ? item.labelEn : item.labelKo}</p>
            <p className="mt-0.5 text-micro leading-relaxed text-cv-termText2">{en ? item.signalEn : item.signalKo}</p>
            <button
              type="button"
              data-crink-ops-globe={item.id}
              onClick={() => onShowOnGlobe(item)}
              className={`${FOCUSABLE_BTN} mt-1.5`}
            >
              {en ? `Show on globe · ${item.layerLabelEn}` : `지구본에서 보기 · ${item.layerLabelKo}`}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

const SWING_SOURCE_KIND_LABEL: Record<SwingBlocSourceKind, { ko: string; en: string }> = {
  official: { ko: "공식", en: "Official" },
  primary: { ko: "1차", en: "Primary" },
  reliable: { ko: "신뢰", en: "Reliable" },
};

/**
 * 상황실 ⑤ 스윙 · BRICS+ 핵심국 — 나라별 심층 OSINT 카드.
 * 기존 CRINK/서방 탭과 섞지 않고, 제재 우회·결제 통화, 양다리 방산, 해협·원자재 지렛대,
 * 핵심 수치, 연관 참고 심볼, 확인된 출처를 한 나라씩 따로 적는다.
 */
function SwingBlocDeepCard({
  country,
  en,
  onFlyTo,
}: {
  country: SwingBlocCountry;
  en: boolean;
  onFlyTo?: (lat: number, lng: number, altitude?: number) => void;
}) {
  const sections: Array<{ id: string; title: string; items: Array<{ ko: string; en: string }>; color: string }> = [
    { id: "stance", title: en ? "Identity · official stance" : "정체성 · 공식 입장", items: country.deep.stance, color: TERM.cyan },
    { id: "sanctions", title: en ? "Sanctions participation · payment-currency workarounds" : "제재 참여/우회 · 결제 통화·이중용도 통제", items: country.deep.sanctions, color: TERM.amber },
    { id: "defense", title: en ? "Two-way defence & security cross-deals" : "양다리 방산 · 안보 교차 거래", items: country.deep.defense, color: TERM.green },
    { id: "leverage", title: en ? "Chokepoint · resource · supply-chain leverage" : "해협 · 원자재 · 공급망 지렛대", items: country.deep.leverage, color: TERM.cyan },
  ];
  return (
    <article data-crink-swing-deep={country.id} className="rounded-[2px] border border-cv-termLine bg-cv-termBg p-3">
      <header className="flex flex-wrap items-start gap-2 border-b border-cv-termLine pb-2">
        <span aria-hidden className="text-body leading-none">
          {country.flag}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-caption font-semibold text-cv-termText">
            {en ? country.nameEn : country.nameKo}
            <span className="ml-2 font-mono text-micro font-normal text-cv-termMuted">
              {country.iso} · {en ? country.hubEn : country.hubKo}
            </span>
          </h3>
          <p className="mt-0.5 font-mono text-micro text-amber-200/90">
            {(en ? country.tagsEn : country.tagsKo).join(" · ")}
          </p>
        </div>
        <button
          type="button"
          data-crink-swing-globe={country.id}
          onClick={() => onFlyTo?.(country.lat, country.lng, 0.65)}
          className={FOCUSABLE_BTN}
        >
          ⌖ {en ? "View on globe" : "지구본에서 보기"}
        </button>
      </header>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {sections.map((section) => (
          <section
            key={section.id}
            data-crink-swing-section={section.id}
            className="min-w-0 border-l-2 pl-2.5"
            style={{ borderColor: section.color }}
          >
            <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: section.color }}>
              {section.title}
            </h4>
            <ul className="mt-1 space-y-1.5">
              {section.items.map((item, index) => (
                <li key={index} className="flex gap-1.5 text-micro leading-relaxed text-cv-termText2">
                  <span aria-hidden style={{ color: section.color }}>
                    ▪
                  </span>
                  <span className="min-w-0">{en ? item.en : item.ko}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <dl
        data-crink-swing-facts={country.id}
        className="mt-3 grid gap-x-3 gap-y-1.5 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5 sm:grid-cols-2"
      >
        {country.facts.map((fact) => (
          <div key={fact.labelKo} className="min-w-0">
            <dt className="font-mono text-micro text-cv-termMuted">{en ? fact.labelEn : fact.labelKo}</dt>
            <dd className="text-micro leading-snug text-cv-termText">{en ? fact.valueEn : fact.valueKo}</dd>
          </div>
        ))}
      </dl>

      <div
        data-crink-swing-symbols={country.id}
        className="mt-3 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5"
      >
        <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
          {en ? "Reference market symbols" : "연관 시장 참고 심볼"}
        </h4>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {country.symbols.map((symbol) => (
            <span
              key={symbol.symbol}
              className="inline-flex items-baseline gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro text-cv-termText2"
            >
              <span className="font-semibold text-cv-amberText">{symbol.symbol}</span>
              <span className="text-cv-termMuted">{en ? symbol.labelEn : symbol.labelKo}</span>
            </span>
          ))}
        </div>
        <p className="mt-1.5 font-mono text-micro leading-relaxed text-cv-termMuted">
          {en
            ? "Reference only — not buy/sell advice or a recommendation."
            : "참고용 — 매수·매도 의견이나 추천이 아닙니다."}
        </p>
      </div>

      <div data-crink-swing-sources={country.id} className="mt-3">
        <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.green }}>
          {en ? `Verified sources · ${country.sources.length}` : `확인된 출처 · ${country.sources.length}`}{" "}
          <span className="text-cv-termMuted">· {en ? "as of" : "기준"} {country.asOf}</span>
        </h4>
        <ul className="mt-1 space-y-1">
          {country.sources.map((source) => (
            <li key={source.url} className="flex items-start gap-2 text-micro leading-snug">
              <span className="mt-0.5 shrink-0 rounded-[1px] border border-cv-termLine px-1 font-mono text-micro text-cv-termMuted">
                {en ? SWING_SOURCE_KIND_LABEL[source.kind].en : SWING_SOURCE_KIND_LABEL[source.kind].ko}
              </span>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 break-words text-cv-termText2 underline decoration-1 underline-offset-2 hover:text-cv-amberText"
              >
                {en ? source.labelEn : source.labelKo} ↗
              </a>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

/**
 * 상황실 ⑥ 🇮🇳 인도 (글로벌 사우스) — 전용 탭의 심층 OSINT 패널.
 * 5개 심층 축(전략적 자율성 · 에너지/제재·결제 · 방산/핵/해군 · 전선/요충지 · 공급망/반도체/핵심 광물)과
 * 6번째 축인 지구본 핵심 거점 원클릭 이동 + 연관 시장 참고 심볼을 한 화면에 놓는다.
 * 매수·매도 의견은 넣지 않고 심볼은 참고용이라고 함께 적는다.
 */
function IndiaDeepOsintPanel({
  en,
  onFlyTo,
  onOpenLedger,
}: {
  en: boolean;
  onFlyTo?: (lat: number, lng: number, altitude?: number) => void;
  onOpenLedger?: () => void;
}) {
  const axisColor: Record<string, string> = {
    autonomy: TERM.cyan,
    energy: TERM.amber,
    defense: TERM.green,
    frontline: TERM.red,
    supplyChain: TERM.cyan,
  };
  return (
    <div data-crink-tab-panel="india" className="p-3">
      <section
        data-crink-india-notice
        className="mb-3 rounded-[2px] border border-amber-400/40 bg-amber-500/10 p-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-[2px] border border-amber-400/60 bg-amber-500/15 px-1.5 py-0.5 font-mono text-micro font-semibold text-amber-200">
            {INDIA_OSINT_COUNTRY.flag} {en ? INDIA_OSINT_LABEL.en : INDIA_OSINT_LABEL.ko} — {en ? "DEEP OSINT" : "심층 OSINT"}
          </span>
          <span className="font-mono text-micro text-cv-termMuted">
            {en
              ? "Dedicated tab split from Swing · BRICS+ core · 6 axes"
              : "스윙 · BRICS+ 핵심국 탭에서 분리된 인도 전용 탭 · 6대 축"}
          </span>
        </div>
        <p className="mt-1.5 text-meta leading-relaxed text-cv-termText2">
          {en ? INDIA_OSINT_DISCLAIMER.en : INDIA_OSINT_DISCLAIMER.ko}
        </p>
        <p className="mt-1 font-mono text-micro text-cv-termMuted">
          {en ? "As of" : "기준"} {INDIA_OSINT_AS_OF} · {en ? "verified sources" : "확인된 출처"} {INDIA_OSINT_SOURCES.length}
        </p>
      </section>

      <section
        data-crink-india-ledger-link-row
        className="mb-3 flex flex-wrap items-center gap-2 rounded-[2px] border border-cyan-400/40 bg-cyan-500/10 p-2.5"
      >
        <span className="min-w-0 flex-1 text-meta leading-relaxed text-cv-termText2">
          {en ? INDIA_OSINT_LEDGER_NOTE.en : INDIA_OSINT_LEDGER_NOTE.ko}
        </span>
        <button
          type="button"
          data-crink-india-ledger-link
          onClick={() => onOpenLedger?.()}
          className={`${FOCUSABLE_BTN} border-cv-amber/60 text-cv-amberText`}
        >
          {en ? "Open Words vs Money ledger →" : "말 vs 돈 이중 장부 열기 →"}
        </button>
      </section>

      <section
        data-crink-india-overview
        className="mb-3 flex flex-wrap items-start gap-2 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3"
      >
        <span aria-hidden className="text-body leading-none">
          {INDIA_OSINT_COUNTRY.flag}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-caption font-semibold text-cv-termText">
            {en ? INDIA_OSINT_COUNTRY.nameEn : INDIA_OSINT_COUNTRY.nameKo}
            <span className="ml-2 font-mono text-micro font-normal text-cv-termMuted">
              {INDIA_OSINT_COUNTRY.iso} · {en ? INDIA_OSINT_COUNTRY.hubEn : INDIA_OSINT_COUNTRY.hubKo}
            </span>
          </h3>
          <p className="mt-0.5 font-mono text-micro text-amber-200/90">
            {(en ? INDIA_OSINT_COUNTRY.tagsEn : INDIA_OSINT_COUNTRY.tagsKo).join(" · ")}
          </p>
        </div>
        <button
          type="button"
          data-crink-india-globe="new-delhi"
          onClick={() => onFlyTo?.(INDIA_OSINT_COUNTRY.lat, INDIA_OSINT_COUNTRY.lng, 0.65)}
          className={FOCUSABLE_BTN}
        >
          ⌖ {en ? "View New Delhi on globe" : "지구본에서 뉴델리 보기"}
        </button>
      </section>

      <dl
        data-crink-india-facts
        className="mb-4 grid gap-x-3 gap-y-1.5 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5 sm:grid-cols-2 xl:grid-cols-3"
      >
        {INDIA_OSINT_FACTS.map((fact) => (
          <div key={fact.labelKo} className="min-w-0">
            <dt className="font-mono text-micro text-cv-termMuted">{en ? fact.labelEn : fact.labelKo}</dt>
            <dd className="text-micro leading-snug text-cv-termText">{en ? fact.valueEn : fact.valueKo}</dd>
          </div>
        ))}
      </dl>

      {/* ①~⑤ 심층 축 */}
      <section data-crink-india-axes className="grid gap-3 lg:grid-cols-2">
        {INDIA_OSINT_AXES.map((axis) => {
          const color = axisColor[axis.id] ?? TERM.cyan;
          return (
            <article
              key={axis.id}
              data-crink-india-axis={axis.id}
              className="min-w-0 rounded-[2px] border border-cv-termLine bg-cv-termBg p-3"
            >
              <h3 className="border-b border-cv-termLine pb-1.5 text-caption font-semibold text-cv-termText">
                <span className="mr-1.5 font-mono" style={{ color }}>
                  {axis.glyph}
                </span>
                {en ? axis.titleEn : axis.titleKo}
              </h3>
              <p className="mt-1.5 text-meta leading-relaxed text-cv-termText2">
                {en ? axis.summaryEn : axis.summaryKo}
              </p>
              <ul className="mt-2 space-y-1.5">
                {axis.items.map((item, index) => (
                  <li
                    key={index}
                    data-crink-india-item={`${axis.id}-${index}`}
                    className="flex gap-1.5 text-micro leading-relaxed text-cv-termText2"
                  >
                    <span aria-hidden style={{ color }}>
                      ▪
                    </span>
                    <span className="min-w-0">{en ? item.en : item.ko}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </section>

      {/* ⑥ 지구본 핵심 거점 — 원클릭 이동 */}
      <section data-crink-india-hubs className="mt-4">
        <h3 className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
          {en ? "⑥ Key sites on the globe · one-click fly-to" : "⑥ 지구본 핵심 거점 · 누르면 원클릭 이동"}
        </h3>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {INDIA_OSINT_HUBS.map((hub) => (
            <button
              key={hub.id}
              type="button"
              data-crink-india-hub={hub.id}
              onClick={() => onFlyTo?.(hub.lat, hub.lng, hub.altitude ?? 0.6)}
              className="group min-w-0 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5 text-left transition hover:border-amber-400/70 hover:bg-cv-termRaised focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              <div className="flex items-baseline gap-1.5">
                <span className="truncate text-caption font-semibold text-cv-termText">
                  {en ? hub.nameEn : hub.nameKo}
                </span>
                <span className="ml-auto shrink-0 font-mono text-micro text-cv-termMuted">
                  {en ? hub.kindEn : hub.kindKo}
                </span>
              </div>
              <p className="mt-1 text-meta leading-snug text-cv-termText2">{en ? hub.noteEn : hub.noteKo}</p>
              <p className="mt-1 font-mono text-micro text-cv-termMuted">
                ⌖ {hub.lat.toFixed(2)}°, {hub.lng.toFixed(2)}° · {en ? "Click → fly to" : "누르면 지구본 이동"}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* ⑥ 연관 시장 참고 심볼 */}
      <section
        data-crink-india-symbols
        className="mt-4 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5"
      >
        <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
          {en ? "⑥ Reference market symbols" : "⑥ 연관 시장 참고 심볼"}
        </h4>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {INDIA_OSINT_SYMBOLS.map((symbol) => (
            <span
              key={symbol.symbol}
              className="inline-flex items-baseline gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro text-cv-termText2"
            >
              <span className="font-semibold text-cv-amberText">{symbol.symbol}</span>
              <span className="text-cv-termMuted">{en ? symbol.labelEn : symbol.labelKo}</span>
            </span>
          ))}
        </div>
        <p className="mt-1.5 font-mono text-micro leading-relaxed text-cv-termMuted">
          {en
            ? "Reference only — not buy/sell advice or a recommendation."
            : "참고용 — 매수·매도 의견이나 추천이 아닙니다."}
        </p>
      </section>

      <div data-crink-india-sources className="mt-4">
        <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.green }}>
          {en ? `Verified sources · ${INDIA_OSINT_SOURCES.length}` : `확인된 출처 · ${INDIA_OSINT_SOURCES.length}`}{" "}
          <span className="text-cv-termMuted">· {en ? "as of" : "기준"} {INDIA_OSINT_AS_OF}</span>
        </h4>
        <ul className="mt-1 space-y-1">
          {INDIA_OSINT_SOURCES.map((source) => (
            <li key={source.url} className="flex items-start gap-2 text-micro leading-snug">
              <span className="mt-0.5 shrink-0 rounded-[1px] border border-cv-termLine px-1 font-mono text-micro text-cv-termMuted">
                {en ? SWING_SOURCE_KIND_LABEL[source.kind].en : SWING_SOURCE_KIND_LABEL[source.kind].ko}
              </span>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 break-words text-cv-termText2 underline decoration-1 underline-offset-2 hover:text-cv-amberText"
              >
                {en ? source.labelEn : source.labelKo} ↗
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const LEDGER_KIND_LABEL: Record<DoubleLedgerSourceKind, { ko: string; en: string }> = SWING_SOURCE_KIND_LABEL;

/**
 * 말 vs 돈 이중 장부 — 행마다 붙는 확인된 출처 링크 줄.
 * 모든 수치·날짜에 1차·공식·신뢰 출처 URL을 직접 붙이고, 새 탭으로 연다.
 */
function LedgerSourceLinks({ sources, en }: { sources: readonly DoubleLedgerSource[]; en: boolean }) {
  return (
    <ul data-crink-ledger-source-list className="mt-1.5 space-y-1">
      {sources.map((source) => (
        <li key={source.url} className="flex items-start gap-1.5 text-micro leading-snug">
          <span className="mt-0.5 shrink-0 rounded-[1px] border border-cv-termLine px-1 font-mono text-micro text-cv-termMuted">
            {en ? LEDGER_KIND_LABEL[source.kind].en : LEDGER_KIND_LABEL[source.kind].ko}
          </span>
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="min-w-0 break-words text-cv-termText3 underline decoration-1 underline-offset-2 hover:text-cv-amberText"
          >
            {en ? source.labelEn : source.labelKo} ↗
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * 나라별 「말 vs 돈」 카드 — 같은 행에 공식 입장(말)과 실제 거래·우회(돈)를 나란히 놓는다.
 * 데스크톱에서는 두 열, 모바일에서는 한 열로 접혀 같은 내용을 그대로 보여 준다.
 */
function LedgerCountryCard({
  country,
  en,
  onFlyTo,
}: {
  country: DoubleLedgerCountry;
  en: boolean;
  onFlyTo?: (lat: number, lng: number, altitude?: number) => void;
}) {
  const sources = doubleLedgerCountrySources(country);
  return (
    <article
      data-crink-ledger-card={country.id}
      data-crink-ledger-group={country.group}
      className="min-w-0 rounded-[2px] border border-cv-termLine bg-cv-termBg p-3"
    >
      <header className="flex flex-wrap items-start gap-2 border-b border-cv-termLine pb-2">
        <span aria-hidden className="text-body leading-none">
          {country.flag}
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="flex flex-wrap items-baseline gap-x-2 text-caption font-semibold text-cv-termText">
            <span>{en ? country.nameEn : country.nameKo}</span>
            <span className="font-mono text-micro font-normal text-cv-termMuted">
              {country.iso} · {en ? country.hubEn : country.hubKo}
            </span>
            <span className="rounded-[1px] border border-amber-400/50 bg-amber-500/10 px-1.5 font-mono text-micro font-normal text-amber-200">
              {en ? country.roleEn : country.roleKo}
            </span>
          </h4>
          <p className="mt-0.5 font-mono text-micro text-amber-200/90">
            {(en ? country.tagsEn : country.tagsKo).join(" · ")}
          </p>
        </div>
        <button
          type="button"
          data-crink-ledger-globe={country.id}
          onClick={() => onFlyTo?.(country.lat, country.lng, 0.65)}
          className={FOCUSABLE_BTN}
        >
          ⌖ {en ? "View on globe" : "지구본에서 보기"}
        </button>
      </header>

      <p className="mt-2 text-meta leading-relaxed text-cv-termText2">
        {en ? country.summaryEn : country.summaryKo}
      </p>

      <div data-crink-ledger-rows className="mt-3 space-y-3">
        {country.rows.map((row) => (
          <section
            key={row.id}
            data-crink-ledger-row={`${country.id}:${row.id}`}
            className="min-w-0 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5"
          >
            <h5 className="text-caption font-semibold leading-snug text-cv-termText">
              {en ? row.topicEn : row.topicKo}
            </h5>
            <div className="mt-1.5 grid gap-2 md:grid-cols-2">
              <div
                data-crink-ledger-words
                className="min-w-0 border-l-2 pl-2.5"
                style={{ borderColor: TERM.cyan }}
              >
                <p className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
                  {en ? "Words — official stance · vote · statement" : "말 — 공식 입장 · 표결 · 성명"}
                </p>
                <p className="mt-1 text-micro leading-relaxed text-cv-termText2">
                  {en ? row.wordsEn : row.wordsKo}
                </p>
              </div>
              <div
                data-crink-ledger-money
                className="min-w-0 border-l-2 pl-2.5"
                style={{ borderColor: TERM.amber }}
              >
                <p className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
                  {en ? "Money — actual trade · imports · payments · workaround" : "돈 — 실제 거래 · 수입 · 결제 · 우회"}
                </p>
                <p className="mt-1 text-micro leading-relaxed text-cv-termText">
                  {en ? row.moneyEn : row.moneyKo}
                </p>
              </div>
            </div>
            <div data-crink-ledger-row-sources>
              <LedgerSourceLinks sources={row.sources} en={en} />
            </div>
          </section>
        ))}
      </div>

      <dl
        data-crink-ledger-facts={country.id}
        className="mt-3 grid gap-x-3 gap-y-1.5 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5 sm:grid-cols-2"
      >
        {country.facts.map((fact) => (
          <div key={fact.labelKo} className="min-w-0">
            <dt className="font-mono text-micro text-cv-termMuted">{en ? fact.labelEn : fact.labelKo}</dt>
            <dd className="text-micro leading-snug text-cv-termText">{en ? fact.valueEn : fact.valueKo}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-2 font-mono text-micro text-cv-termMuted" data-crink-ledger-counts={country.id}>
        {en
          ? `As of ${country.asOf} · verified sources ${sources.length} · comparison rows ${country.rows.length}`
          : `기준 ${country.asOf} · 확인된 출처 ${sources.length}건 · 대조 행 ${country.rows.length}개`}
      </p>
    </article>
  );
}

/** 서방 · 동맹권 내부 각자도생 묶음 카드 */
function SelfHelpCard({ card, en }: { card: AllianceSelfHelpCard; en: boolean }) {
  const sources = selfHelpCardSources(card);
  return (
    <article
      data-crink-selfhelp-card={card.id}
      className="min-w-0 rounded-[2px] border border-cv-termLine bg-cv-termBg p-3"
    >
      <header className="border-b border-cv-termLine pb-2">
        <h4 className="text-caption font-semibold text-cv-termText">
          <span className="mr-1.5 font-mono" style={{ color: TERM.amber }}>
            {card.glyph}
          </span>
          {en ? card.titleEn : card.titleKo}
        </h4>
        <p className="mt-1 text-meta leading-relaxed text-cv-termText2">{en ? card.summaryEn : card.summaryKo}</p>
      </header>
      <div className="mt-2 space-y-2.5">
        {card.points.map((point) => (
          <section
            key={point.labelKo}
            data-crink-selfhelp-point={`${card.id}:${point.labelKo}`}
            className="min-w-0 border-l-2 pl-2.5"
            style={{ borderColor: TERM.cyan }}
          >
            <h5 className="font-mono text-micro font-semibold uppercase tracking-[0.08em]" style={{ color: TERM.cyan }}>
              {en ? point.labelEn : point.labelKo}
            </h5>
            <p className="mt-1 text-micro leading-relaxed text-cv-termText2">{en ? point.textEn : point.textKo}</p>
            <LedgerSourceLinks sources={point.sources} en={en} />
          </section>
        ))}
      </div>
      <p className="mt-2 font-mono text-micro text-cv-termMuted" data-crink-selfhelp-counts={card.id}>
        {en
          ? `As of ${card.asOf} · verified sources ${sources.length}`
          : `기준 ${card.asOf} · 확인된 출처 ${sources.length}건`}
      </p>
    </article>
  );
}

export function CrinkWatchWindow({
  open,
  onClose,
  lang,
  news,
  quakes,
  polymarketMarkets,
  kalshiMarkets,
  now,
  initialTab,
  onFlyTo,
  onShowRange,
  onOpenDeepReport,
  onOpenLeadershipPerson,
  onOpenMarkets,
}: CrinkWatchWindowProps) {
  const en = lang === "en";
  const [tab, setTab] = useState<CrinkTab>(initialTab ?? "summary");
  const [focus, setFocus] = useState<CrinkFocus | null>(null);
  const [atlasFilter, setAtlasFilter] = useState<"all" | "sites" | "cyber" | "sanctions">("all");
  const [diplomacyAsset, setDiplomacyAsset] = useState<CrinkAssetId | null>(null);
  const [missileSiteId, setMissileSiteId] = useState<string>(CRINK_MISSILE_SITES[0]?.id ?? "");
  const [missileSpecId, setMissileSpecId] = useState<string>(CRINK_MISSILE_SITES[0]?.specIds[0] ?? "");
  const [video, setVideo] = useState<IntelVideo | null>(null);
  const [videoOnly, setVideoOnly] = useState(false);
  // 화약고 사전 준비 체크리스트의 「전쟁사 반례 대조」 — 그 화약고 프리셋으로 전쟁사 창을 연다
  const [warHistoryPreset, setWarHistoryPreset] = useState<
    (PrepositioningWarHistoryPreset & { key: string }) | null
  >(null);

  const dialogRef = useDialog<HTMLDivElement>({
    open,
    onClose,
    initialFocus: "[data-crink-close]",
    // 영상 미리보기 창이나 전쟁사 반례 창이 위에 떠 있는 동안에는 Esc·Tab 을 그 창에 넘긴다
    closeOnEscape: video === null && warHistoryPreset === null,
    trapFocus: video === null && warHistoryPreset === null,
  });

  // 닫을 때 상세 집중 뷰와 위에 뜬 전쟁사 창도 함께 접는다
  useEffect(() => {
    if (!open) {
      setFocus(null);
      setWarHistoryPreset(null);
    }
  }, [open]);

  /** 탭 줄 오른쪽 페이드 — 아직 오른쪽에 더 볼 탭이 있을 때만 띄운다(2026-12-20) */
  const tabsRef = useRef<HTMLElement | null>(null);
  const [tabsMoreRight, setTabsMoreRight] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const el = tabsRef.current;
    if (!el) return undefined;
    const sync = () => {
      setTabsMoreRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    };
    sync();
    el.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    return () => {
      el.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [open, tab, focus, lang]);

  const board = useMemo(
    () => buildCrinkWatchBoard({ news: news ?? null, quakes: quakes ?? null, now }),
    [news, quakes, now],
  );

  // 침묵 감지 — 상황실 창을 열 때만 기존 무료 자료를 다시 읽는다(추가 유료 호출 없음)
  const { board: silenceBoard, loading: silenceLoading } = useSilenceDetection({ enabled: open, now });

  // 화약고 동시 징후 레이더·사전 준비 조건 대조: 창을 열 때만 기존 무료 라우트를 다시 읽는다(새 유료 호출 없음)
  const {
    radar: preConflictRadar,
    prepositioning: preConflictPrepositioning,
    loading: preConflictLoading,
  } = usePreConflictConvergence({
    enabled: open,
    news: news ?? null,
    now,
  });

  // 「발표 vs 물리」 어긋남 대조 + 평시 30일 대비 배수 — 같은 창을 열 때만 무료 라우트에서 모은다
  const {
    board: statementVsPhysicsBoard,
    loading: statementVsPhysicsLoading,
  } = useStatementVsPhysics({
    enabled: open,
    radar: preConflictRadar,
    now,
  });

  const openPrepositioningWarHistory = (row: MilitaryPrepositioningRow) => {
    const preset = warHistoryPresetForFlashpoint(row, en ? "en" : "ko");
    setWarHistoryPreset({ ...preset, key: `${row.id}:${Date.now()}` });
  };

  if (!open) return null;

  const openCard = (id: string) => setFocus({ kind: "card", id });
  const openDiplomacy = (id: string) => setFocus({ kind: "diplomacy", id });
  const deep = (issueId: string) => onOpenDeepReport?.(issueId);
  const openEspionageCard = (cardId: string) => {
    openEspionage({ cardId });
    onClose();
  };
  const showOnGlobe = (item: CrinkOpsWatchItem) => {
    const at = OPS_FLY_TO[item.id];
    requestGlobeLayers({ keys: item.layers, flyTo: at ? { ...at, altitude: 0.6 } : null });
    onClose();
  };
  const videoCardCount =
    board.cards.filter((v) => countVideosForSituationCard(v.card.id) > 0).length +
    board.diplomacy.filter((v) => countVideosForSituationCard(v.card.id) > 0).length;

  /** 영상 카드 줄 — 요약 탭에서는 가로 스크롤, 「영상만」에서는 격자 */
  function renderVideoStrip(full = false) {
    const videos = situationRoomVideos();
    return (
      <section className={full ? "p-3" : "mt-3"} data-crink-videos>
        <h3 className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
          {en ? "Video · official agencies & public-domain clips" : "영상 · 공식 기관 · 퍼블릭 도메인 클립"}
          <span className="ml-2 text-cv-termMuted">{videos.length}</span>
        </h3>
        <div
          className={
            full
              ? "grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
              : "flex gap-2 overflow-x-auto pb-1"
          }
        >
          {videos.map((v) => (
            <div key={v.id} className={full ? "min-w-0" : "w-56 shrink-0 sm:w-64"}>
              <VideoThumb video={v} en={en} onPlay={setVideo} />
            </div>
          ))}
        </div>
        <p className="mt-1.5 font-mono text-micro text-cv-termMuted">
          {en
            ? "Clips play from Wikimedia Commons with preload=none; YouTube opens on click via youtube-nocookie.com."
            : "클립은 Wikimedia Commons에서 preload=none으로 재생하고, YouTube는 클릭할 때 youtube-nocookie.com으로 엽니다."}
        </p>
      </section>
    );
  }

  const tabs: Array<{ id: CrinkTab; label: string; emoji?: string }> = [
    { id: "summary", label: en ? "4-state summary" : "4국 요약" },
    ...CRINK_WATCH_COUNTRIES.map((c) => ({
      id: c.id as CrinkTab,
      label: en ? c.tabEn : c.tabKo,
      emoji: c.flag,
    })),
    { id: "diplomacy", label: en ? "Diplomacy · realignment · talks" : "외교 · 이합집산 · 협상 채널", emoji: CRINK_TAB_GLYPH.diplomacy },
    { id: "nuclear", label: en ? "Nuclear · quakes · sabotage · missile ranges" : "핵 · 인공지진 · 사보타주 · 미사일 사거리", emoji: CRINK_TAB_GLYPH.nuclear },
    { id: "swing", label: en ? "Swing · BRICS+ core (deep OSINT)" : "스윙 · BRICS+ 핵심국 (심층 OSINT)", emoji: "⚖️" },
    { id: "india", label: en ? "India (Global South) · deep OSINT" : "인도 (글로벌 사우스) · 심층 OSINT", emoji: "🇮🇳" },
    { id: "ledger", label: en ? DOUBLE_LEDGER_LABEL.en : DOUBLE_LEDGER_LABEL.ko, emoji: CRINK_TAB_GLYPH.ledger },
  ];

  /* ── 상세 집중 뷰 ──────────────────────────────────────── */
  function renderCardDetail(view: CrinkCardView) {
    const { card } = view;
    const photo = crinkWatchPhotoById(card.photoId);
    const videos = intelVideosForSituationCard(card.id);
    const langKey = en ? "en" : "ko";
    return (
      <div data-crink-detail={card.id} className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex items-center gap-2 border-b border-cv-termLine bg-cv-termPanel px-3 py-2">
          <button type="button" onClick={() => setFocus(null)} data-crink-detail-back className={FOCUSABLE_BTN}>
            ← {en ? "Back" : "목록으로"}
          </button>
          <span className="font-mono text-micro" style={{ color: TERM.cyan }}>
            {card.stamp}
          </span>
          <span className="truncate text-caption font-semibold">{en ? card.titleEn : card.titleKo}</span>
          <span className="ml-auto flex flex-wrap items-center gap-1.5">
            <TrendBadge baseline={view.baseline} en={en} />
            <LiveMatchChip view={view} now={board.generatedAt} en={en} />
            <StatusBadge status={view.status} en={en} />
          </span>
        </div>
        <div className="grid gap-4 p-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <div className="overflow-hidden rounded-[2px] border border-cv-termLine">
              <TelemetryPhoto
                photoId={card.photoId}
                alt={en ? card.titleEn : card.titleKo}
                stamp={card.stamp}
                status={view.status}
                lat={card.lat}
                lng={card.lng}
                en={en}
                tall
                videoCount={videos.length}
              />
            </div>
            {photo ? (
              <p className="mt-1 font-mono text-micro leading-relaxed text-cv-termMuted" data-crink-photo-credit>
                {en ? photo.captionEn : photo.captionKo} · {photo.credit} · {photo.license} ·{" "}
                <a
                  href={photo.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-1 underline-offset-2 hover:text-cv-amberText"
                >
                  Wikimedia Commons ↗
                </a>
              </p>
            ) : null}

            {videos.length > 0 ? (
              <section className="mt-2" data-crink-videos={card.id} aria-label={en ? "Related videos" : "관련 영상"}>
                <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
                  {en ? INTEL_VIDEO_LABEL.en : INTEL_VIDEO_LABEL.ko} {videos.length}
                </h4>
                <div className="mt-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {videos.map((v) => (
                    <VideoThumb key={v.id} video={v} en={en} onPlay={setVideo} />
                  ))}
                </div>
              </section>
            ) : null}

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <section className="border-l-2 pl-2.5" style={{ borderColor: TERM.green }}>
                <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.green }}>
                  {en ? "Confirmed" : "확인된 사실"}
                </h4>
                <p className="mt-1 text-micro leading-relaxed text-cv-termText2">{en ? card.confirmedEn : card.confirmedKo}</p>
              </section>
              <section className="border-l-2 pl-2.5" style={{ borderColor: TERM.amber }}>
                <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
                  {en ? "Unconfirmed boundary" : "미확인 경계"}
                </h4>
                <p className="mt-1 text-micro leading-relaxed text-cv-termText2">{en ? card.unconfirmedEn : card.unconfirmedKo}</p>
              </section>
            </div>

            <div className="mt-3">
              <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
                {en ? "Related reporting timeline" : "관련 보도 타임라인"}
              </h4>
              {view.news.length > 0 ? (
                <ol className="mt-1 space-y-1.5" data-crink-timeline>
                  {view.news.map((n) => (
                    <li key={n.id} className="flex gap-2 border-b border-cv-termLine pb-1.5">
                      <span className="shrink-0 font-mono text-micro tabular-nums text-cv-termMuted">
                        {kstShort(Date.parse(n.pubDate))}
                      </span>
                      <a
                        href={n.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 flex-1 text-micro leading-snug text-cv-termText2 hover:text-cv-amberText"
                      >
                        {(en ? n.title : n.titleKo || n.title).slice(0, 120)}{" "}
                        <span className="text-cv-termMuted">· {n.publisher || n.source}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-1 text-micro text-cv-termMuted">
                  {en ? "No matched report in the current feed." : "지금 받은 피드에서 걸린 보도가 없습니다. (없음이 아니라 미확인)"}
                </p>
              )}
            </div>
          </div>

          <div className="min-w-0 space-y-3">
            <div className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3">
              <p className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: TERM.amber }}>
                {CRINK_CARD_KIND_LABEL[card.kind][langKey]} · {en ? card.placeEn : card.placeKo}
              </p>
              <h3 className="mt-1 text-body font-semibold text-cv-termText">{en ? card.titleEn : card.titleKo}</h3>
              <p className="mt-1 text-meta leading-relaxed text-cv-termText2">{en ? card.oneLinerEn : card.oneLinerKo}</p>
              <p className="mt-2 font-mono text-micro text-cv-termMuted" data-crink-telemetry-coord>
                {coordLabel(card.lat, card.lng)} · {en ? "Lat/Lng" : "위경도"}
              </p>
              {view.reasons.length > 0 ? (
                <ul className="mt-2 space-y-0.5">
                  {view.reasons.map((r, i) => (
                    <li key={i} className="font-mono text-micro" style={{ color: TERM.cyan }}>
                      ▸ {en ? r.en : r.ko}
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="mt-2">
                <p className="mb-1 font-mono text-micro text-cv-termMuted">{en ? "Linked assets" : "연관 자산"}</p>
                <AssetChips assets={card.assets} en={en} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <GlobeButton onClick={onFlyTo ? () => onFlyTo(card.lat, card.lng, 0.6) : undefined} en={en} />
                {card.missileSiteId ? (
                  <button
                    type="button"
                    data-crink-range-jump={card.missileSiteId}
                    onClick={() => {
                      const site = CRINK_MISSILE_SITES.find((s) => s.id === card.missileSiteId);
                      setMissileSiteId(card.missileSiteId!);
                      setMissileSpecId(site?.specIds[0] ?? "");
                      setFocus(null);
                      setTab("nuclear");
                    }}
                    className={FOCUSABLE_BTN}
                  >
                    {en ? "Missile range view" : "미사일 사거리 보기"}
                  </button>
                ) : null}
                <DeepButton onClick={onOpenDeepReport ? () => deep(card.issueId) : undefined} en={en} />
              </div>
            </div>

            <div className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3">
              <p className="mb-1 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
                {en ? "Primary sources" : "1차 원문 근거"}
              </p>
              <CrinkPrimarySourceList sources={card.primarySources} en={en} />
              <p className="mt-2 font-mono text-micro leading-relaxed text-cv-termMuted">{safetyNote(en)}</p>
            </div>
            <div className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3" data-crink-deep-panel={card.id}>
              <p className="mb-1 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
                {en ? "Related in-depth articles · reports" : "관련 심층 기사 · 리포트"}
              </p>
              <DeepReadList reads={card.deepReads ?? []} en={en} />
              {(card.espionageCardIds ?? []).length > 0 ? (
                <div className="mt-3 border-t border-cv-termLine pt-2">
                  <p className="mb-1 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
                    {en ? "Linked Espionage cases" : "연결된 첩보전 사건"}
                  </p>
                  <EspionageLinks ids={card.espionageCardIds} en={en} onOpen={openEspionageCard} />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderDiplomacyDetail(view: CrinkDiplomacyView) {
    const { card } = view;
    const photo = crinkWatchPhotoById(card.photoId);
    const videos = intelVideosForSituationCard(card.id);
    const langKey = en ? "en" : "ko";
    return (
      <div data-crink-detail={card.id} className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex items-center gap-2 border-b border-cv-termLine bg-cv-termPanel px-3 py-2">
          <button type="button" onClick={() => setFocus(null)} data-crink-detail-back className={FOCUSABLE_BTN}>
            ← {en ? "Back" : "목록으로"}
          </button>
          <span className="font-mono text-micro" style={{ color: TERM.cyan }}>
            {card.stamp}
          </span>
          <span className="truncate text-caption font-semibold">{en ? card.titleEn : card.titleKo}</span>
          <span className="ml-auto flex flex-wrap items-center gap-1.5">
            <TrendBadge baseline={view.baseline} en={en} />
            <LiveMatchChip view={view} now={board.generatedAt} en={en} />
            <StatusBadge status={view.status} en={en} />
          </span>
        </div>
        <div className="grid gap-4 p-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <div className="overflow-hidden rounded-[2px] border border-cv-termLine">
              <TelemetryPhoto
                photoId={card.photoId}
                alt={en ? card.titleEn : card.titleKo}
                stamp={card.stamp}
                status={view.status}
                lat={card.lat}
                lng={card.lng}
                en={en}
                tall
                videoCount={videos.length}
              />
            </div>
            {photo ? (
              <p className="mt-1 font-mono text-micro leading-relaxed text-cv-termMuted">
                {en ? photo.captionEn : photo.captionKo} · {photo.credit} · {photo.license} ·{" "}
                <a href={photo.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                  Wikimedia Commons ↗
                </a>
              </p>
            ) : null}
            {videos.length > 0 ? (
              <section className="mt-2" data-crink-videos={card.id} aria-label={en ? "Related videos" : "관련 영상"}>
                <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
                  {en ? INTEL_VIDEO_LABEL.en : INTEL_VIDEO_LABEL.ko} {videos.length}
                </h4>
                <div className="mt-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {videos.map((v) => (
                    <VideoThumb key={v.id} video={v} en={en} onPlay={setVideo} />
                  ))}
                </div>
              </section>
            ) : null}
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <section className="border-l-2 pl-2.5" style={{ borderColor: TERM.green }}>
                <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.green }}>
                  {en ? "Confirmed" : "확인된 사실"}
                </h4>
                <p className="mt-1 text-micro leading-relaxed text-cv-termText2">{en ? card.confirmedEn : card.confirmedKo}</p>
              </section>
              <section className="border-l-2 pl-2.5" style={{ borderColor: TERM.amber }}>
                <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
                  {en ? "Unconfirmed boundary" : "미확인 경계"}
                </h4>
                <p className="mt-1 text-micro leading-relaxed text-cv-termText2">{en ? card.unconfirmedEn : card.unconfirmedKo}</p>
              </section>
            </div>
            <div className="mt-3">
              <h4 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
                {en ? "Related reporting timeline" : "관련 보도 타임라인"}
              </h4>
              {view.news.length > 0 ? (
                <ol className="mt-1 space-y-1.5">
                  {view.news.map((n) => (
                    <li key={n.id} className="flex gap-2 border-b border-cv-termLine pb-1.5">
                      <span className="shrink-0 font-mono text-micro tabular-nums text-cv-termMuted">
                        {kstShort(Date.parse(n.pubDate))}
                      </span>
                      <a
                        href={n.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 flex-1 text-micro leading-snug text-cv-termText2 hover:text-cv-amberText"
                      >
                        {(en ? n.title : n.titleKo || n.title).slice(0, 120)}
                      </a>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-1 text-micro text-cv-termMuted">
                  {en ? "No matched report in the current feed." : "지금 받은 피드에서 걸린 보도가 없습니다. (없음이 아니라 미확인)"}
                </p>
              )}
            </div>
          </div>
          <div className="min-w-0 space-y-3">
            {card.europeChain ? (
              <div
                className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3"
                data-crink-europe-chain-panel={card.id}
              >
                <p className="mb-1 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
                  {en ? "Turmoil → possible policy shift → assets" : "정치 격동 → 정책 전환 가능성 → 연관 자산"}
                </p>
                <EuropeChainSteps view={view} en={en} />
              </div>
            ) : null}
            <div className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3">
              <p className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: TERM.cyan }}>
                {en ? card.tieEn : card.tieKo} · {CRINK_DIPLOMACY_SIDE_LABEL[card.side][langKey]}
              </p>
              <h3 className="mt-1 text-body font-semibold text-cv-termText">{en ? card.titleEn : card.titleKo}</h3>
              <p className="mt-1 text-meta leading-relaxed text-cv-termText2">{en ? card.oneLinerEn : card.oneLinerKo}</p>
              <div className="mt-2">
                <p className="mb-1 font-mono text-micro text-cv-termMuted">{en ? "Linked assets" : "연관 자산"}</p>
                <AssetChips assets={card.assets} en={en} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <GlobeButton onClick={onFlyTo ? () => onFlyTo(card.lat, card.lng, 0.7) : undefined} en={en} />
                {onOpenMarkets ? (
                  <button type="button" onClick={onOpenMarkets} data-crink-open-markets className={FOCUSABLE_BTN}>
                    {en ? "Open markets · lead-lag radar" : "폴리마켓 · 시차 레이더 열기"}
                  </button>
                ) : null}
                <DeepButton onClick={onOpenDeepReport ? () => deep(card.issueId) : undefined} en={en} />
              </div>
            </div>
            <div className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3">
              <p className="mb-1 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
                {en ? "Primary sources" : "1차 원문 근거"}
              </p>
              <CrinkPrimarySourceList sources={card.primarySources} en={en} />
              <p className="mt-2 font-mono text-micro leading-relaxed text-cv-termMuted">{safetyNote(en)}</p>
            </div>
            <div className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3" data-crink-deep-panel={card.id}>
              <p className="mb-1 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
                {en ? "Related in-depth articles · reports" : "관련 심층 기사 · 리포트"}
              </p>
              <DeepReadList reads={card.deepReads ?? []} en={en} />
              {(card.espionageCardIds ?? []).length > 0 ? (
                <div className="mt-3 border-t border-cv-termLine pt-2">
                  <p className="mb-1 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
                    {en ? "Linked Espionage cases" : "연결된 첩보전 사건"}
                  </p>
                  <EspionageLinks ids={card.espionageCardIds} en={en} onOpen={openEspionageCard} />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ── 본문 탭들 ─────────────────────────────────────────── */

  function renderSummary() {
    if (videoOnly) {
      return (
        <div data-crink-tab-panel="summary">
          {renderVideoStrip(true)}
        </div>
      );
    }
    const hero = board.hero;
    const heroView = hero;
    const { card } = heroView;
    const digestCountries = CRINK_WATCH_COUNTRIES.map((c) => ({
      meta: c,
      trend: sortCrinkCardViews(board.cards.filter((v) => v.card.country === c.id))
        .filter((v) => v.isTrend)
        .slice(0, 4),
    }));
    const europeSummary = europeTurmoilViews(board);
    return (
      <div data-crink-tab-panel="summary">
        {/* 미발화 잠재 화약고별 동시 선행 징후 레이더. 예측 점수 없이 관측 신호 점등만 센다 */}
        <div className="mb-3">
          <PreConflictRadar
            radar={preConflictRadar}
            prepositioning={preConflictPrepositioning}
            lang={lang}
            loading={preConflictLoading}
            onFlyTo={onFlyTo}
            onOpenWarHistory={openPrepositioningWarHistory}
          />
        </div>
        {/* 발표 vs 물리 어긋남 대조 + 평시 30일 대비 배수 — 화약고 레이더 바로 아래 */}
        <div className="mb-3" data-crink-stmt-physics>
          <StatementVsPhysicsCard
            board={statementVsPhysicsBoard}
            lang={lang}
            loading={statementVsPhysicsLoading || preConflictLoading}
            onFlyTo={onFlyTo}
          />
        </div>
        {/* 옵션 변동성 ↔ 선물 괴리 · 물리 신호 동반 대조 — 화약고 레이더 바로 아래 */}
        <div className="mb-3" data-crink-volfut>
          <VolFuturesContrastPanel lang={lang} />
        </div>
        {/* 회색지대 드론·영공 침범 & NATO 4·5조·동맹 조약 공식 발동·완화 신호 — 독립 스트립 */}
        <div className="mb-3" data-crink-alliance-greyzone>
          <AllianceGreyzoneStrip
            en={en}
            news={news ?? null}
            polymarketMarkets={polymarketMarkets ?? null}
            kalshiMarkets={kalshiMarkets ?? null}
          />
        </div>
        {/* 침묵 감지 — 평시 대비 신호 급감/미수신 관측(장애·stale 제외) */}
        <div className="mb-3" data-crink-silence-wrap>
          <SilenceDetectionCard board={silenceBoard} loading={silenceLoading} lang={lang} />
        </div>
        {/* 이슈 동향집 — 2026-12 기준 최신 동향을 맨 앞에 */}
        <section data-crink-digest="summary" className="rounded-[2px] border border-cv-termLine bg-cv-termBg p-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="font-mono text-caption font-semibold uppercase tracking-[0.06em]" style={{ color: TERM.amber }}>
              {en ? "Issue digest · latest trends as of 2026-12" : "이슈 동향집 · 2026-12 기준"}
            </h3>
            <span className="font-mono text-micro leading-relaxed text-cv-termMuted">
              {en ? CRINK_IC_THREAT_FRAME.en : CRINK_IC_THREAT_FRAME.ko}{" "}
              <a
                href={CRINK_IC_THREAT_FRAME.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-1 underline-offset-2 hover:text-cv-amberText"
              >
                {CRINK_IC_THREAT_FRAME.sourceLabel} ↗
              </a>
            </span>
          </div>
          <div className="mb-2 mt-1.5 flex flex-wrap items-center gap-1.5">
            <TrendBadge baseline={heroView.baseline} en={en} />
            <LiveMatchChip view={heroView} now={board.generatedAt} en={en} />
            <span className="font-mono text-micro text-cv-termMuted">{coordLabel(card.lat, card.lng)}</span>
          </div>
        {/* Hero — 최신 동향 카드 1장 */}
        <section
          data-crink-hero={card.id}
          className="relative overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termPanel"
        >
          <button type="button" onClick={() => openCard(card.id)} className="block w-full text-left">
            <TelemetryPhoto
              photoId={card.photoId}
              alt={en ? card.titleEn : card.titleKo}
              stamp={card.stamp}
              status={heroView.status}
              lat={card.lat}
              lng={card.lng}
              en={en}
              tall
              videoCount={countVideosForSituationCard(card.id)}
            />
          </button>
          <div className="grid gap-3 p-3 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <p className="font-mono text-micro uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
                {en ? "Lead trend now" : "지금 가장 앞선 동향"} · {crinkCountryMeta(card.country).flag}{" "}
                {en ? crinkCountryMeta(card.country).nameEn : crinkCountryMeta(card.country).nameKo} ·{" "}
                {CRINK_CARD_KIND_LABEL[card.kind][en ? "en" : "ko"]}
              </p>
              <button type="button" onClick={() => openCard(card.id)} className="mt-1 block text-left">
                <h3 className="text-body font-semibold leading-snug text-cv-termText hover:text-cv-amberText md:text-lg">
                  {en ? card.titleEn : card.titleKo}
                </h3>
                <p className="mt-1 text-meta leading-relaxed text-cv-termText2">{en ? card.oneLinerEn : card.oneLinerKo}</p>
              </button>
              {heroView.reasons.length > 0 ? (
                <ul className="mt-2 flex flex-col gap-0.5">
                  {heroView.reasons.slice(0, 3).map((r, i) => (
                    <li key={i} className="font-mono text-micro" style={{ color: TERM.cyan }}>
                      ▸ {en ? r.en : r.ko}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 font-mono text-micro text-cv-termMuted">
                  {en ? "No sensor or report hit yet — shown as the default watch card." : "아직 걸린 센서·보도가 없어 기본 감시 카드로 띄웠습니다."}
                </p>
              )}
              {heroView.news.length > 0 ? (
                <ol className="mt-2 space-y-1" data-crink-hero-timeline>
                  {heroView.news.slice(0, 3).map((n) => (
                    <li key={n.id} className="flex gap-2 border-b border-cv-termLine pb-1 last:border-b-0">
                      <span className="shrink-0 font-mono text-micro tabular-nums text-cv-termMuted">{kstShort(Date.parse(n.pubDate))}</span>
                      <a
                        href={n.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 flex-1 truncate text-micro text-cv-termText2 hover:text-cv-amberText"
                      >
                        {(en ? n.title : n.titleKo || n.title).slice(0, 96)}{" "}
                        <span className="text-cv-termMuted">· {n.publisher || n.source} · {crinkAgoLabel(Date.parse(n.pubDate), board.generatedAt, en)}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <AssetChips assets={card.assets} en={en} />
                <span className="font-mono text-micro text-cv-termMuted">{coordLabel(card.lat, card.lng)}</span>
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex flex-wrap gap-1.5">
                {countVideosForSituationCard(card.id) > 0 ? (
                  <button
                    type="button"
                    data-crink-video={card.id}
                    onClick={() => setVideo(intelVideosForSituationCard(card.id)[0]!)}
                    className={FOCUSABLE_BTN}
                  >
                    {en ? INTEL_VIDEO_LABEL.en : INTEL_VIDEO_LABEL.ko} {countVideosForSituationCard(card.id)}
                  </button>
                ) : null}
                <button type="button" onClick={() => openCard(card.id)} data-crink-open={card.id} className={FOCUSABLE_BTN}>
                  {en ? "Open card" : "카드 열기"}
                </button>
                <GlobeButton onClick={onFlyTo ? () => onFlyTo(card.lat, card.lng, 0.6) : undefined} en={en} />
                <DeepButton onClick={onOpenDeepReport ? () => deep(card.issueId) : undefined} en={en} />
              </div>
              <p className="font-mono text-micro leading-relaxed text-cv-termMuted">{safetyNote(en)}</p>
            </div>
          </div>
        </section>

        {/* 유럽 정치 격동 · 각자도생 최신 동향 — 요약 첫 화면에서도 바로 보이게 */}
        {europeSummary.length > 0 ? (
          <section
            data-crink-europe-digest="summary"
            className="mt-3 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5"
          >
            <div className="flex flex-wrap items-baseline gap-2">
              <h4 className="text-caption font-semibold text-cv-termText">
                {en ? "European political turmoil · going it alone" : "유럽 정치 격동 · 각자도생 최신 동향"}
              </h4>
              <span className="font-mono text-micro" style={{ color: TERM.amber }}>
                {en ? "2026-12 basis" : "2026-12 기준"}
              </span>
              <button
                type="button"
                onClick={() => setTab("diplomacy")}
                data-crink-europe-open
                className="ml-auto font-mono text-micro text-cv-termMuted underline decoration-1 underline-offset-2 hover:text-cv-amberText"
              >
                {en ? "diplomacy tab →" : "외교·이합집산 탭 →"}
              </button>
            </div>
            <ul className="mt-1.5 space-y-1.5">
              {europeSummary.slice(0, 4).map((v) => (
                <li key={v.card.id} data-crink-europe-digest-item={v.card.id} className="border-t border-cv-termLine pt-1.5 first:border-t-0 first:pt-0">
                  <button type="button" onClick={() => openDiplomacy(v.card.id)} className="block w-full text-left">
                    <span className="font-mono text-micro" style={{ color: TERM.cyan }}>{en ? v.card.tieEn : v.card.tieKo}</span>{" "}
                    <span className="text-micro font-semibold text-cv-termText hover:text-cv-amberText">
                      {en ? v.card.titleEn : v.card.titleKo}
                    </span>
                    <span className="mt-0.5 line-clamp-1 block text-micro leading-snug text-cv-termText2">
                      {en ? v.card.oneLinerEn : v.card.oneLinerKo}
                    </span>
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <TrendBadge baseline={v.baseline} en={en} />
                    <LiveMatchChip view={v} now={board.generatedAt} en={en} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* 4국 최신 동향집 */}
        <div className="mt-3 grid gap-2 sm:grid-cols-2" data-crink-digest-countries>
          {digestCountries.map(({ meta, trend }) => {
            const axes = CRINK_IC_THREAT_AXES.find((a) => a.id === meta.id);
            return (
              <div key={meta.id} data-crink-digest-country={meta.id} className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5">
                <div className="flex flex-wrap items-baseline gap-1.5">
                  <span aria-hidden>{meta.flag}</span>
                  <h4 className="text-caption font-semibold text-cv-termText">
                    {en ? `${meta.nameEn} latest digest` : `${meta.nameKo} 최신 동향집`}
                  </h4>
                  <span className="font-mono text-micro" style={{ color: TERM.amber }}>2026-12 {en ? "basis" : "기준"}</span>
                  <button
                    type="button"
                    onClick={() => setTab(meta.id)}
                    data-crink-digest-open={meta.id}
                    className="ml-auto font-mono text-micro text-cv-termMuted underline decoration-1 underline-offset-2 hover:text-cv-amberText"
                  >
                    {en ? "country tab →" : "국가 탭 →"}
                  </button>
                </div>
                {axes ? (
                  <p className="mt-1 font-mono text-micro leading-relaxed text-cv-termMuted">
                    {en ? axes.axesEn.join(" · ") : axes.axesKo.join(" · ")}
                  </p>
                ) : null}
                <ul className="mt-1.5 space-y-1.5">
                  {trend.map((v) => (
                    <li key={v.card.id} data-crink-digest-item={v.card.id} className="border-t border-cv-termLine pt-1.5 first:border-t-0 first:pt-0">
                      <button type="button" onClick={() => openCard(v.card.id)} className="block w-full text-left">
                        <span className="block text-micro font-semibold leading-snug text-cv-termText hover:text-cv-amberText">
                          {en ? v.card.titleEn : v.card.titleKo}
                        </span>
                        <span className="mt-0.5 line-clamp-1 block text-micro leading-snug text-cv-termText2">
                          {en ? v.card.oneLinerEn : v.card.oneLinerKo}
                        </span>
                      </button>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <TrendBadge baseline={v.baseline} en={en} />
                        <LiveMatchChip view={v} now={board.generatedAt} en={en} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        </section>

        <ArmsLanesBlock en={en} onOpenCard={openDiplomacy} />
        <FlashpointsBlock scope="all" en={en} />
        <OpsWatchBlock scope="all" en={en} onShowOnGlobe={showOnGlobe} />

        {/* 2×2 4국 펄스 보드 — 누르면 그 나라 탭으로 */}
        <section className="mt-3" aria-label={en ? "Four-state pulse" : "4국 펄스 보드"}>
          <h3 className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
            {en ? "Four-state pulse" : "4국 펄스"} · {en ? "tap to open the country tab" : "누르면 해당 나라 탭으로"}
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {CRINK_WATCH_COUNTRIES.map((c) => {
              const pulse = board.pulses[c.id];
              const top = pulse.top;
              return (
                <button
                  key={c.id}
                  type="button"
                  data-crink-pulse={c.id}
                  data-crink-card-status={pulse.status}
                  onClick={() => setTab(c.id)}
                  className="group flex min-h-[7.25rem] items-stretch gap-0 overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termPanel text-left transition hover:border-cv-amber/60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
                >
                  <div className="relative w-28 shrink-0 overflow-hidden border-r border-cv-termLine sm:w-36">
                    {top ? (
                      <PhotoWithFallback
                        photo={crinkWatchPhotoById(top.card.photoId)}
                        alt={en ? top.card.titleEn : top.card.titleKo}
                      />
                    ) : null}
                    <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-transparent to-cv-termPanel/80" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1 p-2.5">
                    <div className="flex items-center gap-1.5">
                      <span aria-hidden className="text-caption leading-none">
                        {c.flag}
                      </span>
                      <span className="text-caption font-semibold text-cv-termText">{en ? c.nameEn : c.nameKo}</span>
                      <span className="ml-auto">
                        <StatusBadge status={pulse.status} en={en} />
                      </span>
                    </div>
                    <p className="font-mono text-micro" style={{ color: TERM.amber }}>
                      {en ? `${pulse.alerts} alert / ${pulse.total} cards` : `경보 ${pulse.alerts} · 카드 ${pulse.total}`}
                    </p>
                    <p className="truncate text-micro font-semibold text-cv-termText2">
                      {top ? (en ? top.card.titleEn : top.card.titleKo) : en ? "No card" : "카드 없음"}
                    </p>
                    <p className="line-clamp-2 text-micro leading-snug text-cv-termMuted">{en ? c.pulseNoteEn : c.pulseNoteKo}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 오늘 뜬 경보 카드 빠른 목록 */}
        <section className="mt-3">
          <h3 className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
            {en ? "Alert cards right now" : "지금 신호가 뜬 카드"}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {board.cards
              .filter((v) => v.status === "alert")
              .slice(0, 12)
              .map((v) => (
                <button
                  key={v.card.id}
                  type="button"
                  onClick={() => openCard(v.card.id)}
                  className="inline-flex items-center gap-1.5 rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2 py-1 text-micro text-cv-termText2 hover:border-cv-amber/60 hover:text-cv-amberText"
                >
                  <span aria-hidden>{crinkCountryMeta(v.card.country).flag}</span>
                  <span>{en ? v.card.titleEn : v.card.titleKo}</span>
                  <span className="font-mono" style={{ color: TERM.red }}>
                    ●
                  </span>
                </button>
              ))}
            {board.cards.every((v) => v.status !== "alert") ? (
              <p className="text-micro text-cv-termMuted">
                {en
                  ? "No live alert matched yet. Cards stay unconfirmed until a report or sensor hits."
                  : "지금은 걸린 경보가 없습니다. 보도·센서가 잡히기 전까지 카드는 미확인입니다."}
              </p>
            ) : null}
          </div>
        </section>
        {renderVideoStrip(false)}
      </div>
    );
  }

  function renderCountry(country: CrinkCountryId) {
    const meta = crinkCountryMeta(country);
    const allViews = cardViewsByCountry(board, country);
    const views = videoOnly ? allViews.filter((v) => countVideosForSituationCard(v.card.id) > 0) : allViews;
    const trendViews = views.filter((v) => v.isTrend);
    const backgroundViews = views.filter((v) => !v.isTrend);
    const leaders = board.leadership.filter((l) => l.watch.country === country);
    const sites = CRINK_MISSILE_SITES.filter((s) => s.country === country);
    const cyber = CRINK_CYBER_ACTORS.filter((a) => a.country === country);
    const points = atlasPoints(country);
    const pulse = board.pulses[country];
    const showSites = atlasFilter === "all" || atlasFilter === "sites";
    const showCyber = atlasFilter === "all" || atlasFilter === "cyber";
    const showSanctions = atlasFilter === "all" || atlasFilter === "sanctions";
    return (
      <div data-crink-tab-panel={country}>
        {/* ① 이슈 동향집 — 최신 동향 카드를 맨 위에 */}
        <section className="p-3" data-crink-digest={country}>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="text-caption font-semibold text-cv-termText">
              {meta.flag} {en ? `${meta.nameEn} latest digest` : `${meta.nameKo} 최신 동향집`} · 2026-12
            </h3>
            <span className="ml-auto">
              <StatusBadge status={pulse.status} en={en} />
            </span>
          </div>
          <ThreatAxesNote country={country} en={en} />
          {trendViews.length > 0 ? (
            <div className="mt-2 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {trendViews.map((v) => (
                <CardTile
                  key={v.card.id}
                  view={v}
                  en={en}
                  now={board.generatedAt}
                  onOpen={() => openCard(v.card.id)}
                  onDeep={onOpenDeepReport ? () => deep(v.card.issueId) : undefined}
                  onPlayVideo={setVideo}
                />
              ))}
            </div>
          ) : (
            <p className="mt-2 rounded-[2px] border border-dashed border-cv-termLine px-3 py-3 text-meta text-cv-termMuted">
              {en
                ? "No 2025–2026 trend card here yet. Reference cards below stand in."
                : "아직 2025~2026 최신 동향 카드가 없습니다. 아래 참고 도감이 대신 섭니다."}
            </p>
          )}
        </section>

        {/* ② 고위급 이상 동정 스트립 — 조직도에서 검증된 본인 사진 포함 */}
        <LeadershipStrip leaders={leaders} en={en} onOpen={onOpenLeadershipPerson} />

        {/* ③ 전쟁 징후·군사 움직임 감시 */}
        <div className="px-3">
          <OpsWatchBlock scope={country} en={en} onShowOnGlobe={showOnGlobe} />
        </div>

        {/* ④ 참고 도감 — 배경 카드 */}
        <section className="border-t border-cv-termLine p-3" data-crink-background={country}>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.slate }}>
              {en ? "Reference atlas · background cards" : "참고 도감 · 배경 카드"}
            </h3>
            <span className="font-mono text-micro text-cv-termMuted">{backgroundViews.length}</span>
          </div>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {backgroundViews.map((v) => (
              <CardTile
                key={v.card.id}
                view={v}
                en={en}
                now={board.generatedAt}
                onOpen={() => openCard(v.card.id)}
                onDeep={onOpenDeepReport ? () => deep(v.card.issueId) : undefined}
                onPlayVideo={setVideo}
              />
            ))}
          </div>
          {views.length === 0 ? (
            <p className="mt-2 rounded-[2px] border border-dashed border-cv-termLine px-3 py-4 text-meta text-cv-termMuted">
              {en ? "No video card in this country tab." : "이 나라 탭에는 영상이 붙은 카드가 없습니다."}
            </p>
          ) : null}
        </section>

        {/* ⑤ 전략 거점 · 사이버 · 제재/물동량 도감 */}
        <section className="border-t border-cv-termLine p-3" data-crink-atlas={country}>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
              {en ? "Strategic sites · cyber · sanctions & shipping" : "전략 거점 · 사이버 · 제재/물동량 도감"}
            </h3>
            <div className="ml-auto flex gap-1">
              {(
                [
                  ["all", en ? "All" : "전체"],
                  ["sites", en ? "Sites" : "거점"],
                  ["cyber", en ? "Cyber" : "사이버"],
                  ["sanctions", en ? "Sanctions & shipping" : "제재·물동량"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAtlasFilter(id)}
                  aria-pressed={atlasFilter === id}
                  className={`rounded-[2px] border px-2 py-0.5 font-mono text-micro transition ${
                    atlasFilter === id
                      ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                      : "border-cv-termLine bg-cv-termBg text-cv-termMuted hover:text-cv-termText"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            {showSites ? (
              <div className="min-w-0">
                <p className="mb-1 font-mono text-micro text-cv-termMuted">
                  {en ? "Sites (opens on globe)" : "거점 (누르면 지구본으로)"}
                </p>
                <ul className="max-h-72 overflow-y-auto rounded-[2px] border border-cv-termLine bg-cv-termPanel">
                  {points.map((p) => (
                    <li key={p.id} className="border-b border-cv-termLine last:border-b-0">
                      <button
                        type="button"
                        onClick={() => onFlyTo?.(p.lat, p.lng, 0.55)}
                        className="flex w-full items-baseline gap-2 px-2 py-1.5 text-left hover:bg-cv-termRaised"
                      >
                        <span className="min-w-0 flex-1 truncate text-micro text-cv-termText2">{en ? p.nameEn : p.nameKo}</span>
                        <span className="shrink-0 font-mono text-micro text-cv-termMuted">{en ? p.kindEn : p.kindKo}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {sites.length > 0 ? (
                  <p className="mt-1 font-mono text-micro text-cv-termMuted">
                    {en ? "Missile range sites: " : "사거리 거점: "}
                    {sites.map((s) => (en ? s.nameEn : s.nameKo)).join(", ")}
                  </p>
                ) : null}
              </div>
            ) : null}

            {showCyber ? (
              <div className="min-w-0">
                <p className="mb-1 font-mono text-micro text-cv-termMuted">
                  {en ? "Publicly attributed cyber groups" : "공개 귀속 사이버 조직"}
                </p>
                <ul className="max-h-72 space-y-1.5 overflow-y-auto rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2">
                  {cyber.map((a) => (
                    <li key={a.id} data-crink-cyber={a.id} className="border-b border-cv-termLine pb-1.5 last:border-b-0 last:pb-0">
                      <p className="text-micro font-semibold text-cv-termText">{en ? a.nameEn : a.nameKo}</p>
                      <p className="text-micro leading-snug text-cv-termText2">{en ? a.attributionEn : a.attributionKo}</p>
                      <p className="text-micro leading-snug text-cv-termMuted">
                        {en ? "Targets: " : "표적: "}
                        {en ? a.targetsEn : a.targetsKo}
                      </p>
                      <p className="mt-0.5 flex flex-wrap gap-x-2">
                        {a.sources.map((s) => (
                          <a
                            key={s.url}
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-micro underline decoration-1 underline-offset-2 hover:text-cv-amberText"
                          >
                            {s.label} ↗
                          </a>
                        ))}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {showSanctions ? (
              <div className="min-w-0">
                <p className="mb-1 font-mono text-micro text-cv-termMuted">
                  {en ? "Sanctions and shipping lookups" : "제재·물동량 대조"}
                </p>
                <ul className="space-y-1.5 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2 text-micro">
                  {country === "kp" ? (
                    <li className="text-cv-termText2">
                      {en
                        ? "Stack: Rajin–Khasan rail and port, Tumen bridge, UN 1718 sanctions committees."
                        : "감시 축: 나진-하산 철도·항만, 두만강 교량, 유엔 안보리 1718 위원회."}
                    </li>
                  ) : null}
                  {country === "cn" ? (
                    <li className="text-cv-termText2">
                      {en
                        ? "Stack: SMIC/YMTC/CXMT export controls, rare earths, Taiwan Strait arrivals, BIS Entity List."
                        : "감시 축: SMIC·YMTC·CXMT 수출통제, 희토류, 대만해협 입항량, BIS 엔티티 리스트."}
                    </li>
                  ) : null}
                  {country === "ru" ? (
                    <li className="text-cv-termText2">
                      {en
                        ? "Stack: shadow-fleet tankers, Urals crude, Baltic arrivals, OFAC/EU sanctions."
                        : "감시 축: 그림자 유조선단, 우랄유, 발트해 입항량, OFAC·EU 제재."}
                    </li>
                  ) : null}
                  {country === "ir" ? (
                    <li className="text-cv-termText2">
                      {en
                        ? "Stack: Kharg oil terminal, Hormuz transits, shadow-fleet STS, OFAC SDN."
                        : "감시 축: 하르그 원유 터미널, 호르무즈 통과량, 그림자 유조선단 STS, OFAC SDN."}
                    </li>
                  ) : null}
                  <li>
                    <a
                      href="https://sanctionssearch.ofac.treas.gov/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-1 underline-offset-2 hover:text-cv-amberText"
                    >
                      OFAC SDN 목록 대조 ↗
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://www.un.org/securitycouncil/content/un-sc-consolidated-list"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-1 underline-offset-2 hover:text-cv-amberText"
                    >
                      UN 통합 제재 목록 ↗
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://portwatch.imf.org/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-1 underline-offset-2 hover:text-cv-amberText"
                    >
                      IMF PortWatch 물동량 ↗
                    </a>
                  </li>
                </ul>
              </div>
            ) : null}
          </div>
        </section>
        <div className="px-3 pb-3">
          <FlashpointsBlock scope={country} en={en} />
        </div>
      </div>
    );
  }

  function renderDiplomacy() {
    const filtered = (
      diplomacyAsset
        ? board.diplomacy.filter((v) => v.card.assets.includes(diplomacyAsset))
        : board.diplomacy
    ).filter((v) => !videoOnly || countVideosForSituationCard(v.card.id) > 0);
    const digestDiplomacy = sortCrinkDiplomacyViews(filtered).filter(
      (v) => v.isTrend && v.card.side !== "europe-turmoil",
    );
    const europeViews = europeTurmoilViews(board).filter((v) => filtered.includes(v));
    return (
      <div data-crink-tab-panel="diplomacy" className="p-3">
        {europeViews.length > 0 ? (
          <section
            className="mb-3 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5"
            data-crink-europe-digest
          >
            <h3 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
              {en
                ? "European political turmoil · going it alone · latest trends 2026-12"
                : "유럽 정치 격동 · 각자도생 최신 동향 · 2026-12 기준"}
            </h3>
            <p className="mt-0.5 font-mono text-micro text-cv-termMuted">
              {en
                ? "Turmoil → possible policy shift (scenario, not a forecast) → linked assets"
                : "정치 격동 → 정책 전환 가능성(단정 아님) → 연관 자산"}
            </p>
            <ul className="mt-1.5 space-y-2">
              {europeViews.map((v) => (
                <li
                  key={v.card.id}
                  data-crink-europe-digest-item={v.card.id}
                  className="border-t border-cv-termLine pt-1.5 first:border-t-0 first:pt-0"
                >
                  <button type="button" onClick={() => openDiplomacy(v.card.id)} className="block w-full text-left">
                    <span className="font-mono text-micro" style={{ color: TERM.cyan }}>{en ? v.card.tieEn : v.card.tieKo}</span>{" "}
                    <span className="text-micro font-semibold text-cv-termText hover:text-cv-amberText">
                      {en ? v.card.titleEn : v.card.titleKo}
                    </span>
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <TrendBadge baseline={v.baseline} en={en} />
                    <LiveMatchChip view={v} now={board.generatedAt} en={en} />
                  </div>
                  <EuropeChainSteps view={v} en={en} compact />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <section className="mb-3 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5" data-crink-digest="diplomacy">
          <h3 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
            {en ? "Latest diplomacy digest · 2026-12" : "최신 외교 동향집 · 2026-12 기준"}
          </h3>
          <ul className="mt-1.5 space-y-1.5">
            {digestDiplomacy.map((v) => (
              <li key={v.card.id} data-crink-diplomacy-digest-item={v.card.id} className="border-t border-cv-termLine pt-1.5 first:border-t-0 first:pt-0">
                <button type="button" onClick={() => openDiplomacy(v.card.id)} className="block w-full text-left">
                  <span className="font-mono text-micro" style={{ color: TERM.cyan }}>{en ? v.card.tieEn : v.card.tieKo}</span>{" "}
                  <span className="text-micro font-semibold text-cv-termText hover:text-cv-amberText">{en ? v.card.titleEn : v.card.titleKo}</span>
                  <span className="mt-0.5 line-clamp-1 block text-micro text-cv-termText2">{en ? v.card.oneLinerEn : v.card.oneLinerKo}</span>
                </button>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <TrendBadge baseline={v.baseline} en={en} />
                  <LiveMatchChip view={v} now={board.generatedAt} en={en} />
                </div>
              </li>
            ))}
          </ul>
        </section>
        <ArmsLanesBlock en={en} onOpenCard={openDiplomacy} />
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.amber }}>
            {en ? "Channel-linked assets" : "채널별 연관 자산"}
          </p>
          <div className="flex flex-wrap gap-1">
            {CRINK_ASSETS.map((a) => (
              <button
                key={a.id}
                type="button"
                data-crink-asset-chip={a.id}
                onClick={() => setDiplomacyAsset((cur) => (cur === a.id ? null : a.id))}
                aria-pressed={diplomacyAsset === a.id}
                className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-micro transition ${
                  diplomacyAsset === a.id
                    ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                    : "border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60"
                }`}
              >
                {en ? a.labelEn : a.labelKo}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap gap-1.5">
            {onOpenMarkets ? (
              <button type="button" onClick={onOpenMarkets} data-crink-open-markets className={FOCUSABLE_BTN}>
                {en ? "Polymarket · lead-lag radar" : "폴리마켓 · 시차 레이더"}
              </button>
            ) : null}
            <DeepButton onClick={onOpenDeepReport ? () => deep("crink-bloc") : undefined} en={en} />
          </div>
        </div>

        {CRINK_DIPLOMACY_AXES.map((axis) => {
          const sections = axis.sides
            .map((side) => ({
              side,
              rows: diplomacyBySide(board, side).filter((v) => filtered.includes(v)),
            }))
            .filter((section) => section.rows.length > 0);
          if (sections.length === 0) return null;
          const total = sections.reduce((n, section) => n + section.rows.length, 0);
          return (
            <section key={axis.id} className="mb-5" data-crink-diplomacy-axis={axis.id}>
              <div className="mb-2 flex items-baseline gap-2 border-b border-cv-termLine pb-1">
                <h3 className="font-mono text-caption font-semibold tracking-[0.04em]" style={{ color: TERM.amber }}>
                  {en ? axis.en : axis.ko}
                </h3>
                <span className="font-mono text-micro tabular-nums text-cv-termMuted">{total}</span>
              </div>
              {sections.map(({ side, rows }) => (
                <div key={side} className="mb-3" data-crink-diplomacy-side={side}>
                  {axis.sides.length > 1 ? (
                    <p className="mb-1 font-mono text-micro uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
                      {en ? CRINK_DIPLOMACY_SIDE_LABEL[side].en : CRINK_DIPLOMACY_SIDE_LABEL[side].ko}
                    </p>
                  ) : null}
                  <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {rows.map((v) => (
                      <DiplomacyTile
                        key={v.card.id}
                        view={v}
                        en={en}
                        now={board.generatedAt}
                        onOpen={() => openDiplomacy(v.card.id)}
                        onDeep={onOpenDeepReport ? () => deep(v.card.issueId) : undefined}
                        onPlayVideo={setVideo}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </section>
          );
        })}
        <FlashpointsBlock scope="all" en={en} />
      </div>
    );
  }

  function renderNuclear() {
    const activeSite =
      CRINK_MISSILE_SITES.find((s) => s.id === missileSiteId) ?? CRINK_MISSILE_SITES[0] ?? null;
    const specs = activeSite ? missileSpecsForSite(activeSite) : [];
    const activeSpec = specs.find((s) => s.id === missileSpecId) ?? specs[0] ?? null;
    const reach = activeSite && activeSpec ? reachFromSite(activeSite, activeSpec) : [];
    const sabotageViews = sortCrinkCardViews(board.cards).filter(
      (v) =>
        (v.card.kind === "sabotage" || v.card.kind === "nuclear" || v.card.kind === "cyber") &&
        (!videoOnly || countVideosForSituationCard(v.card.id) > 0),
    );
    const nuclearTrend = sabotageViews.filter((v) => v.isTrend);
    const nuclearBackground = sabotageViews.filter((v) => !v.isTrend);
    const quakeList = board.allShallowQuakes;
    return (
      <div data-crink-tab-panel="nuclear" className="p-3">
        <section className="mb-4" data-crink-digest="nuclear">
          <h3 className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
            {en ? "Nuclear · sabotage · cyber digest · 2026-12" : "핵·사보타주·사이버 최신 동향집 · 2026-12 기준"}
          </h3>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {nuclearTrend.map((v) => (
              <CardTile
                key={v.card.id}
                view={v}
                en={en}
                now={board.generatedAt}
                onOpen={() => openCard(v.card.id)}
                onDeep={onOpenDeepReport ? () => deep(v.card.issueId) : undefined}
                onPlayVideo={setVideo}
              />
            ))}
          </div>
        </section>
        {/* ① 0~5km 천층 지진 */}
        <section className="mb-4" data-crink-quakes>
          <div className="mb-1.5 flex flex-wrap items-baseline gap-2">
            <h3 className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
              {en ? "USGS shallow quakes (0–5 km)" : "USGS 0~5km 천층 지진"}
            </h3>
            <span className="font-mono text-micro text-cv-termMuted">
              {en ? "near watched nuclear sites and worldwide sightings" : "감시 핵시설 반경 + 전 세계 얕은 지진"}
            </span>
          </div>
          {board.shallowQuakes.length > 0 ? (
            <ul className="mb-2 space-y-1">
              {board.shallowQuakes.slice(0, 6).map(({ quake: q, cardId }) => {
                const card = crinkCardById(cardId);
                return (
                  <li
                    key={`near-${q.id}`}
                    data-crink-quake-near={cardId}
                    className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-l-2 pl-2 text-micro"
                    style={{ borderColor: TERM.red }}
                  >
                    <span className="font-mono font-semibold" style={{ color: TERM.red }}>
                      {q.mag != null ? `M${q.mag.toFixed(1)}` : "M—"} · {q.depthKm != null ? `${q.depthKm.toFixed(1)}km` : "—"}
                    </span>
                    <span className="text-cv-termText2">
                      {en ? card?.titleEn ?? cardId : card?.titleKo ?? cardId}
                    </span>
                    <span className="text-cv-termMuted">{q.place}</span>
                    <span className="font-mono tabular-nums text-cv-termMuted">{kstShort(q.at)}</span>
                    {q.url ? (
                      <a href={q.url} target="_blank" rel="noopener noreferrer" className={FOCUSABLE_BTN}>
                        USGS ↗
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {quakeList == null ? (
            <p className="text-micro text-cv-termMuted">
              {en ? "USGS feed not loaded yet — shown as unconfirmed." : "USGS 지진 자료를 아직 받지 못했습니다. (없음이 아니라 미확인)"}
            </p>
          ) : quakeList.length === 0 ? (
            <p className="text-micro text-cv-termMuted">
              {en ? "No 0–5 km quake in the current USGS feed." : "지금 받은 USGS 피드에 0~5km 천층 지진이 없습니다."}
            </p>
          ) : (
            <ul className="max-h-44 overflow-y-auto rounded-[2px] border border-cv-termLine bg-cv-termPanel">
              {quakeList.slice(0, 20).map((q) => (
                <li key={q.id} className="flex flex-wrap items-baseline gap-x-2 border-b border-cv-termLine px-2 py-1 text-micro last:border-b-0">
                  <span className="font-mono tabular-nums text-cv-termMuted">{kstShort(q.at)}</span>
                  <span className="font-mono" style={{ color: TERM.amber }}>
                    {q.mag != null ? `M${q.mag.toFixed(1)}` : "M—"}
                  </span>
                  <span className="font-mono text-cv-termMuted">
                    {q.depthKm != null ? `${q.depthKm.toFixed(1)}km` : "—"}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-cv-termText2">{q.place || coordLabel(q.lat, q.lng)}</span>
                  {q.url ? (
                    <a href={q.url} target="_blank" rel="noopener noreferrer" className="shrink-0 font-mono underline underline-offset-2">
                      USGS ↗
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1 font-mono text-micro text-cv-termMuted">
            {en
              ? "Shallow depth alone does not make a quake artificial. Check against the site watch radius and other sensors."
              : "깊이가 얕다는 것만으로 인공 지진은 아닙니다. 감시 반경과 다른 센서를 함께 봅니다."}
          </p>
        </section>

        {/* ② 참고 도감 — 배경 사보타주·핵 카드 */}
        <section className="mb-4" data-crink-background="nuclear">
          <h3 className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
            {en ? "Reference · nuclear and sabotage cards" : "참고 도감 · 핵·사보타주 카드"}
          </h3>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {nuclearBackground.map((v) => (
              <CardTile
                key={v.card.id}
                view={v}
                en={en}
                now={board.generatedAt}
                onOpen={() => openCard(v.card.id)}
                onDeep={onOpenDeepReport ? () => deep(v.card.issueId) : undefined}
                onPlayVideo={setVideo}
              />
            ))}
          </div>
        </section>

        {/* ③ 발사 거점 기준 미사일 사거리 */}
        <section data-crink-missile>
          <h3 className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
            {en ? "Missile ranges from launch sites" : "발사 거점 기준 미사일 사거리"}
          </h3>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
            <ul className="max-h-80 overflow-y-auto rounded-[2px] border border-cv-termLine bg-cv-termPanel">
              {CRINK_MISSILE_SITES.map((site) => {
                const on = activeSite?.id === site.id;
                const meta = crinkCountryMeta(site.country);
                return (
                  <li key={site.id} className="border-b border-cv-termLine last:border-b-0">
                    <button
                      type="button"
                      data-crink-missile-site={site.id}
                      onClick={() => {
                        setMissileSiteId(site.id);
                        setMissileSpecId(site.specIds[0] ?? "");
                      }}
                      className={`flex w-full items-baseline gap-2 px-2 py-1.5 text-left text-micro transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
                        on ? "bg-cv-termRaised text-cv-termText" : "text-cv-termText2 hover:bg-cv-termRaised"
                      }`}
                    >
                      <span aria-hidden>{meta.flag}</span>
                      <span className="min-w-0 flex-1 truncate">{en ? site.nameEn : site.nameKo}</span>
                      <span className="shrink-0 font-mono text-cv-termMuted">{coordLabel(site.lat, site.lng)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {activeSite ? (
              <div className="min-w-0 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3">
                <p className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: TERM.amber }}>
                  {crinkCountryMeta(activeSite.country).flag} {en ? activeSite.nameEn : activeSite.nameKo} ·{" "}
                  {coordLabel(activeSite.lat, activeSite.lng)}
                </p>
                <p className="mt-1 text-micro leading-relaxed text-cv-termText2">
                  {en ? activeSite.noteEn : activeSite.noteKo}
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {specs.map((spec) => (
                    <button
                      key={spec.id}
                      type="button"
                      data-crink-missile-spec={spec.id}
                      onClick={() => setMissileSpecId(spec.id)}
                      aria-pressed={activeSpec?.id === spec.id}
                      className={`rounded-[2px] border px-2 py-0.5 font-mono text-micro transition ${
                        activeSpec?.id === spec.id
                          ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                          : "border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60"
                      }`}
                    >
                      {spec.name} · {spec.rangeKm[0] === spec.rangeKm[1] ? `${spec.rangeKm[1].toLocaleString()}km` : `${spec.rangeKm[0].toLocaleString()}~${spec.rangeKm[1].toLocaleString()}km`}
                    </button>
                  ))}
                </div>
                {activeSpec ? (
                  <>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-micro text-cv-termMuted">
                        {en ? "Source: " : "출처: "}
                        <a
                          href={activeSpec.source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline decoration-1 underline-offset-2 hover:text-cv-amberText"
                        >
                          {activeSpec.source.name} ↗
                        </a>
                      </span>
                      {activeSpec.note ? <span className="font-mono text-micro text-cv-termMuted">{activeSpec.note}</span> : null}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {onShowRange ? (
                        <button
                          type="button"
                          data-crink-show-range={`${activeSite.id}:${activeSpec.id}`}
                          onClick={() =>
                            onShowRange({
                              siteId: activeSite.id,
                              lat: activeSite.lat,
                              lng: activeSite.lng,
                              specId: activeSpec.id,
                            })
                          }
                          className={FOCUSABLE_BTN}
                        >
                          {en ? "Draw range ring on globe" : "지구본에 사거리 띄우기"}
                        </button>
                      ) : null}
                      <GlobeButton onClick={onFlyTo ? () => onFlyTo(activeSite.lat, activeSite.lng, 0.5) : undefined} en={en} />
                    </div>
                    <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-3">
                      {reach.map((row) => (
                        <li key={row.id} className="flex items-baseline gap-1.5 text-micro">
                          <span className="text-cv-termText2">{en ? row.labelEn : row.labelKo}</span>
                          <span className="font-mono tabular-nums text-cv-termMuted">{row.km.toLocaleString()}km</span>
                          <span
                            className="ml-auto font-mono font-semibold"
                            style={{ color: row.reachable ? TERM.red : TERM.slate }}
                          >
                            {row.reachable ? (en ? "in range" : "도달") : en ? "out" : "밖"}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 font-mono text-micro leading-relaxed text-cv-termMuted">
                      {en
                        ? "Straight-line distance against the public maximum range. It is not a flight path or a launch order."
                        : "공개 최대 사거리와 직선거리만 견줍니다. 비행 경로나 발사 징후가 아닙니다."}
                    </p>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      </div>
    );
  }

  /* ── ⑤ 스윙 · BRICS+ 핵심국 (심층 OSINT) ─────────────────── */
  function renderSwing() {
    return (
      <div data-crink-tab-panel="swing" className="p-3">
        <section
          data-crink-swing-notice
          className="mb-3 rounded-[2px] border border-amber-400/40 bg-amber-500/10 p-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[2px] border border-amber-400/60 bg-amber-500/15 px-1.5 py-0.5 font-mono text-micro font-semibold text-amber-200">
              {en ? `⑤ ${SWING_BLOC_MODE_LABEL.en} — HEDGING BASKET` : `⑤ ${SWING_BLOC_MODE_LABEL.ko} — 실리 한 묶음`}
            </span>
            <span className="font-mono text-micro text-cv-termMuted">
              {en ? "A separate axis from the West / Anti-West adversarial bloc" : "서방 / 반서방 대항 구도와 분리된 별도 축"}
            </span>
          </div>
          <p className="mt-1.5 text-meta leading-relaxed text-cv-termText2">
            {en ? SWING_BLOC_DISCLAIMER.en : SWING_BLOC_DISCLAIMER.ko}
          </p>
        </section>

        <section
          data-crink-swing-ledger-link-row
          className="mb-3 flex flex-wrap items-center gap-2 rounded-[2px] border border-cyan-400/40 bg-cyan-500/10 p-2.5"
        >
          <span className="min-w-0 flex-1 text-meta leading-relaxed text-cv-termText2">
            {en ? SWING_BLOC_LEDGER_NOTE.en : SWING_BLOC_LEDGER_NOTE.ko}
          </span>
          <button
            type="button"
            data-crink-swing-ledger-link
            onClick={() => {
              setFocus(null);
              setTab("ledger");
            }}
            className={`${FOCUSABLE_BTN} border-cv-amber/60 text-cv-amberText`}
          >
            {en ? "Open Words vs Money ledger →" : "말 vs 돈 이중 장부 열기 →"}
          </button>
        </section>

        <section
          data-crink-swing-india-split
          className="mb-3 flex flex-wrap items-center gap-2 rounded-[2px] border border-cyan-400/40 bg-cyan-500/10 p-2.5"
        >
          <span className="text-meta leading-relaxed text-cv-termText2">
            {en ? SWING_BLOC_INDIA_SPLIT_NOTE.en : SWING_BLOC_INDIA_SPLIT_NOTE.ko}
          </span>
          <button
            type="button"
            data-crink-swing-india-link
            onClick={() => {
              setFocus(null);
              setTab("india");
            }}
            className={`${FOCUSABLE_BTN} ml-auto border-cv-amber/60 text-cv-amberText`}
          >
            {en ? "🇮🇳 Open India tab →" : "🇮🇳 인도 전용 탭으로 이동 →"}
          </button>
        </section>

        <section className="mb-4" data-crink-swing-cards>
          <h3 className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
            {en ? "Country cards (7) · click to fly to the globe" : "국가 카드 7개국 · 누르면 지구본 거점으로 이동"}
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {SWING_BLOC_TAB_COUNTRIES.map((country) => (
              <button
                key={country.id}
                type="button"
                data-crink-swing-card={country.id}
                onClick={() => onFlyTo?.(country.lat, country.lng, 0.65)}
                className="group min-w-0 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-2.5 text-left transition hover:border-amber-400/70 hover:bg-cv-termRaised focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
              >
                <div className="flex items-center gap-2">
                  <span aria-hidden className="text-body leading-none">
                    {country.flag}
                  </span>
                  <span className="truncate text-caption font-semibold text-cv-termText">
                    {en ? country.nameEn : country.nameKo}
                  </span>
                  <span className="ml-auto font-mono text-micro text-cv-termMuted">{country.iso}</span>
                </div>
                <p className="mt-1 font-mono text-micro text-amber-200/90">
                  {(en ? country.tagsEn : country.tagsKo).slice(0, 3).join(" · ")}
                </p>
                <p className="mt-1 line-clamp-2 text-meta leading-snug text-cv-termText2">
                  {en ? country.deep.stance[0]?.en : country.deep.stance[0]?.ko}
                </p>
                <p className="mt-1.5 font-mono text-micro text-cv-termMuted">
                  {en ? "Click → fly to hub" : "누르면 거점으로 이동"} · {en ? country.hubEn : country.hubKo}
                </p>
              </button>
            ))}
          </div>
        </section>

        <section data-crink-swing-deep-list className="space-y-4">
          {SWING_BLOC_TAB_COUNTRIES.map((country) => (
            <SwingBlocDeepCard key={country.id} country={country} en={en} onFlyTo={onFlyTo} />
          ))}
        </section>
      </div>
    );
  }

  /* ── ⑦ 말 vs 돈 이중 장부 — 공식 입장 vs 실제 거래·우회 & 동맹 내부 각자도생 ── */
  function renderLedger() {
    return (
      <div data-crink-tab-panel="ledger" className="p-3">
        <section
          data-crink-ledger-notice
          className="mb-3 rounded-[2px] border border-amber-400/40 bg-amber-500/10 p-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[2px] border border-amber-400/60 bg-amber-500/15 px-1.5 py-0.5 font-mono text-micro font-semibold text-amber-200">
              {en ? `${DOUBLE_LEDGER_LABEL.en} — DOUBLE LEDGER` : `${DOUBLE_LEDGER_LABEL.ko} — 이중 장부 대조`}
            </span>
            <span className="font-mono text-micro text-cv-termMuted">
              {en
                ? "Official stance · votes · statements vs actual trade · imports · payments · workaround"
                : "공식 입장 · 표결 · 성명 vs 실제 거래 · 수입 · 결제 · 우회"}
            </span>
          </div>
          <p className="mt-1.5 text-meta leading-relaxed text-cv-termText2">
            {en ? DOUBLE_LEDGER_DISCLAIMER.en : DOUBLE_LEDGER_DISCLAIMER.ko}
          </p>
          <p className="mt-1 font-mono text-micro text-cv-termMuted">
            {en
              ? `As of ${DOUBLE_LEDGER_AS_OF} · countries ${DOUBLE_LEDGER_COUNTRIES.length} · comparison rows ${DOUBLE_LEDGER_ROW_COUNT} · verified sources ${DOUBLE_LEDGER_SOURCE_COUNT}`
              : `기준 ${DOUBLE_LEDGER_AS_OF} · 국가 ${DOUBLE_LEDGER_COUNTRIES.length}개 · 대조 행 ${DOUBLE_LEDGER_ROW_COUNT}개 · 확인된 출처 ${DOUBLE_LEDGER_SOURCE_COUNT}건`}
          </p>
        </section>

        {DOUBLE_LEDGER_GROUPS.map((group) => {
          const list = doubleLedgerCountriesByGroup(group.id);
          return (
            <section key={group.id} data-crink-ledger-group-section={group.id} className="mb-5">
              <div className="mb-2 border-b border-cv-termLine pb-1.5">
                <h3
                  className="font-mono text-caption font-semibold uppercase tracking-[0.08em]"
                  style={{ color: TERM.cyan }}
                >
                  {en ? group.labelEn : group.labelKo}
                  <span className="ml-2 text-cv-termMuted">{list.length}</span>
                </h3>
                <p className="mt-1 text-meta leading-snug text-cv-termMuted">{en ? group.hintEn : group.hintKo}</p>
              </div>
              <div data-crink-ledger-list={group.id} className="space-y-3">
                {list.map((country) => (
                  <LedgerCountryCard key={country.id} country={country} en={en} onFlyTo={onFlyTo} />
                ))}
              </div>
            </section>
          );
        })}

        <section data-crink-selfhelp className="mb-4">
          <div className="mb-2 border-b border-cv-termLine pb-1.5">
            <h3
              className="font-mono text-caption font-semibold uppercase tracking-[0.08em]"
              style={{ color: TERM.amber }}
            >
              {en ? DOUBLE_LEDGER_SELF_HELP_TITLE.en : DOUBLE_LEDGER_SELF_HELP_TITLE.ko}
            </h3>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {DOUBLE_LEDGER_SELF_HELP.map((card) => (
              <SelfHelpCard key={card.id} card={card} en={en} />
            ))}
          </div>
        </section>
      </div>
    );
  }

  /* ── ⑥ 🇮🇳 인도 (글로벌 사우스) — 전용 탭 ─────────────────── */
  function renderIndia() {
    return (
      <IndiaDeepOsintPanel
        en={en}
        onFlyTo={onFlyTo}
        onOpenLedger={() => {
          setFocus(null);
          setTab("ledger");
        }}
      />
    );
  }

  let body: ReactNode;
  if (focus?.kind === "card") {
    const found = board.cards.find((v) => v.card.id === focus.id);
    body = found ? renderCardDetail(found) : null;
  } else if (focus?.kind === "diplomacy") {
    const found = board.diplomacy.find((v) => v.card.id === focus.id);
    body = found ? renderDiplomacyDetail(found) : null;
  } else if (tab === "summary") body = renderSummary();
  else if (tab === "diplomacy") body = renderDiplomacy();
  else if (tab === "nuclear") body = renderNuclear();
  else if (tab === "swing") body = renderSwing();
  else if (tab === "india") body = renderIndia();
  else if (tab === "ledger") body = renderLedger();
  else body = renderCountry(tab);

  const content = (
    <>
    <div
      className={`fixed inset-0 flex items-stretch justify-center bg-black/80 p-0 md:p-3 ${zc("gate")}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-crink-watch-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="crink-watch-title"
        tabIndex={-1}
        data-crink-watch
        style={{
          paddingTop: "env(safe-area-inset-top, 0px)",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
        className="flex h-full max-h-none w-full max-w-[94rem] flex-col overflow-hidden rounded-none border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_24px_64px_rgba(0,0,0,0.8)] outline-none md:max-h-[96dvh] md:rounded-[2px]"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-cv-termLine bg-cv-termPanel px-3 py-2.5">
          <div className="flex min-w-0 items-start gap-2.5">
            <span
              aria-hidden
              className="mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border"
              style={{ borderColor: TERM.amber, color: TERM.amber }}
            >
              ☢
            </span>
            <div className="min-w-0">
              <p className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: TERM.cyan }}>
                {en ? "SITUATION ROOM · CN · RU · IR · KP" : "상황실 · CN · RU · IR · KP"}
              </p>
              <h2 id="crink-watch-title" className="mt-0.5 truncate text-body font-semibold leading-tight md:text-lg">
                {en ? CRINK_WATCH_NAME.en : CRINK_WATCH_NAME.ko}
              </h2>
              <p className="mt-0.5 truncate text-micro text-cv-termMuted">{en ? CRINK_WATCH_NAME.subEn : CRINK_WATCH_NAME.subKo}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-crink-video-filter
              aria-pressed={videoOnly}
              onClick={() => {
                setVideoOnly((v) => !v);
                setFocus(null);
              }}
              className={`rounded-[2px] border px-2 py-1 font-mono text-micro leading-none transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
                videoOnly
                  ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                  : "border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60"
              }`}
            >
              {en ? INTEL_VIDEO_LABEL.en : INTEL_VIDEO_LABEL.ko} {videoCardCount}
            </button>
            <span className="hidden font-mono text-micro tabular-nums text-cv-termMuted sm:inline" data-crink-generated-at>
              {kstShort(board.generatedAt)} · {en ? "USGS depth ≤ 5 km" : "USGS 깊이 ≤ 5km"}
            </span>
            <button
              type="button"
              data-crink-close
              onClick={onClose}
              aria-label={en ? "Close Situation Room" : "상황실 창 닫기"}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termText transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              <span aria-hidden>✕</span>
              {/* 키보드가 없는 폰에는 ESC 안내를 띄우지 않는다 */}
              <span aria-hidden data-crink-esc-hint className="hidden md:inline">
                ESC
              </span>
            </button>
          </div>
        </header>

        <div className="relative shrink-0">
        <nav
          ref={tabsRef}
          role="tablist"
          aria-label={en ? "Situation Room sections" : "상황실 구획"}
          data-crink-tabs
          className="flex items-stretch overflow-x-auto border-b border-cv-termLine bg-cv-termPanel px-2 pr-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((t) => {
            const on = !focus && tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                data-crink-tab={t.id}
                onClick={() => {
                  setFocus(null);
                  setTab(t.id);
                }}
                className={`flex shrink-0 items-baseline gap-1 border-b-2 px-3 py-2 font-mono text-micro leading-none tracking-[0.04em] transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
                  on
                    ? "border-cv-amber font-semibold text-cv-amberText"
                    : "border-transparent text-cv-termMuted hover:text-cv-termText"
                }`}
              >
                {t.emoji ? <span aria-hidden>{t.emoji}</span> : null}
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>
        {/* 오른쪽에 아직 탭이 더 있다는 표시 — 6~7번째 탭이 잘려 보이지 않던 문제(2026-12-20) */}
        {tabsMoreRight ? (
          <span
            aria-hidden
            data-crink-tabs-fade
            className="pointer-events-none absolute inset-y-0 right-0 w-9 border-b border-cv-termLine bg-gradient-to-l from-cv-termPanel via-cv-termPanel/90 to-transparent"
          />
        ) : null}
        </div>

        <div
          className="min-h-0 flex-1 overflow-y-auto pb-[calc(4rem+env(safe-area-inset-bottom,0px))] md:pb-0"
          data-crink-body
        >
          {body}
        </div>
      </div>
      <VideoPreviewModal video={video} en={en} onClose={() => setVideo(null)} />
    </div>
    {/* 화약고 체크리스트의 「전쟁사 반례 대조」 — 상황실 포털 안에서 같은 z층의 나중 형제로 그려 위에 뜬다 */}
    {warHistoryPreset ? (
      <WarHistoryAnalogModal
        key={warHistoryPreset.key}
        open
        onClose={() => setWarHistoryPreset(null)}
        lang={lang}
        presetQuery={warHistoryPreset.query}
        presetTags={warHistoryPreset.tags}
        presetNote={en ? warHistoryPreset.noteEn : warHistoryPreset.noteKo}
      />
    ) : null}
    </>
  );

  if (typeof document === "undefined") return content;
  return createPortal(content, document.body);
}

export default CrinkWatchWindow;
