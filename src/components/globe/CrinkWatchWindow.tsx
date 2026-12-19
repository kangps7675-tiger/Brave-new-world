"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  CRINK_ASSETS,
  CRINK_CARD_KIND_LABEL,
  CRINK_DIPLOMACY_AXES,
  CRINK_DIPLOMACY_SIDE_LABEL,
  CRINK_LEADER_WATCH_LABEL,
  CRINK_MISSILE_SITES,
  CRINK_WATCH_COUNTRIES,
  CRINK_WATCH_NAME,
  CRINK_TAB_GLYPH,
  crinkCardById,
  type CrinkAssetId,
  type CrinkCountryId,
  type CrinkPrimarySource,
} from "@/data/crinkWatch";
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
  CRINK_STATUS_LABEL,
  buildCrinkWatchBoard,
  cardViewsByCountry,
  coordLabel,
  crinkCountryMeta,
  diplomacyBySide,
  kstShort,
  missileSpecsForSite,
  reachFromSite,
  safetyNote,
  type CrinkCardView,
  type CrinkDiplomacyView,
  type CrinkLeaderWatchView,
  type CrinkStatus,
} from "@/lib/crinkWatch";
import { CRINK_CYBER_ACTORS } from "@/lib/crinkUnified";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";
import type { NewsStreamItem } from "@/lib/news/types";
import { classifyPrimaryRecordUrl } from "@/lib/primaryRecordSource";
import { PrimaryRecordBadge } from "@/components/ui/PrimaryRecordBadge";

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

type CrinkTab = "summary" | CrinkCountryId | "diplomacy" | "nuclear";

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
  now?: number;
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
  onOpen,
  onDeep,
  onPlayVideo,
}: {
  view: CrinkCardView;
  en: boolean;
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
  onOpen,
  onDeep,
  onPlayVideo,
}: {
  view: CrinkDiplomacyView;
  en: boolean;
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
            "flex shrink-0 items-baseline gap-1.5 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro transition hover:border-cv-amber/60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber";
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

export function CrinkWatchWindow({
  open,
  onClose,
  lang,
  news,
  quakes,
  now,
  onFlyTo,
  onShowRange,
  onOpenDeepReport,
  onOpenLeadershipPerson,
  onOpenMarkets,
}: CrinkWatchWindowProps) {
  const en = lang === "en";
  const [tab, setTab] = useState<CrinkTab>("summary");
  const [focus, setFocus] = useState<CrinkFocus | null>(null);
  const [atlasFilter, setAtlasFilter] = useState<"all" | "sites" | "cyber" | "sanctions">("all");
  const [diplomacyAsset, setDiplomacyAsset] = useState<CrinkAssetId | null>(null);
  const [missileSiteId, setMissileSiteId] = useState<string>(CRINK_MISSILE_SITES[0]?.id ?? "");
  const [missileSpecId, setMissileSpecId] = useState<string>(CRINK_MISSILE_SITES[0]?.specIds[0] ?? "");
  const [video, setVideo] = useState<IntelVideo | null>(null);
  const [videoOnly, setVideoOnly] = useState(false);

  const dialogRef = useDialog<HTMLDivElement>({
    open,
    onClose,
    initialFocus: "[data-crink-close]",
    // 영상 미리보기 창이 위에 떠 있는 동안에는 Esc·Tab 을 영상 창에 넘긴다
    closeOnEscape: video === null,
    trapFocus: video === null,
  });

  // 닫을 때 상세 집중 뷰도 함께 접는다
  useEffect(() => {
    if (!open) setFocus(null);
  }, [open]);

  const board = useMemo(
    () => buildCrinkWatchBoard({ news: news ?? null, quakes: quakes ?? null, now }),
    [news, quakes, now],
  );

  if (!open) return null;

  const openCard = (id: string) => setFocus({ kind: "card", id });
  const openDiplomacy = (id: string) => setFocus({ kind: "diplomacy", id });
  const deep = (issueId: string) => onOpenDeepReport?.(issueId);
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
          <span className="ml-auto">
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
          <span className="ml-auto">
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
    return (
      <div data-crink-tab-panel="summary">
        {/* Hero — 물리·공식 신호가 가장 많이 겹친 카드 1장 */}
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
                {en ? "Top overlap today" : "오늘 가장 많이 겹친 카드"} · {crinkCountryMeta(card.country).flag}{" "}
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
    const allViews = cardViewsByCountry(board, country).sort((a, b) => b.score - a.score || (b.latestAt ?? 0) - (a.latestAt ?? 0));
    const views = videoOnly ? allViews.filter((v) => countVideosForSituationCard(v.card.id) > 0) : allViews;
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
        {/* ① 고위급 이상 동정 1줄 스트립 */}
        <LeadershipStrip leaders={leaders} en={en} onOpen={onOpenLeadershipPerson} />

        {/* ② 지금 신호 뜬 경보 사진 카드 */}
        <section className="p-3">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="text-caption font-semibold text-cv-termText">
              {meta.flag} {en ? meta.nameEn : meta.nameKo} · {en ? "alert photo cards" : "경보 사진 카드"}
            </h3>
            <span className="ml-auto">
              <StatusBadge status={pulse.status} en={en} />
            </span>
          </div>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {views.map((v) => (
              <CardTile
                key={v.card.id}
                view={v}
                en={en}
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

        {/* ③ 전략 거점 · 사이버 · 제재/물동량 도감 */}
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
      </div>
    );
  }

  function renderDiplomacy() {
    const filtered = (
      diplomacyAsset
        ? board.diplomacy.filter((v) => v.card.assets.includes(diplomacyAsset))
        : board.diplomacy
    ).filter((v) => !videoOnly || countVideosForSituationCard(v.card.id) > 0);
    return (
      <div data-crink-tab-panel="diplomacy" className="p-3">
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
      </div>
    );
  }

  function renderNuclear() {
    const activeSite =
      CRINK_MISSILE_SITES.find((s) => s.id === missileSiteId) ?? CRINK_MISSILE_SITES[0] ?? null;
    const specs = activeSite ? missileSpecsForSite(activeSite) : [];
    const activeSpec = specs.find((s) => s.id === missileSpecId) ?? specs[0] ?? null;
    const reach = activeSite && activeSpec ? reachFromSite(activeSite, activeSpec) : [];
    const sabotageViews = board.cards.filter(
      (v) =>
        (v.card.kind === "sabotage" || v.card.kind === "nuclear" || v.card.kind === "cyber") &&
        (!videoOnly || countVideosForSituationCard(v.card.id) > 0),
    );
    const quakeList = board.allShallowQuakes;
    return (
      <div data-crink-tab-panel="nuclear" className="p-3">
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

        {/* ② 사보타주·핵 사진 카드 */}
        <section className="mb-4">
          <h3 className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: TERM.cyan }}>
            {en ? "Nuclear and sabotage cards" : "핵 · 사보타주 카드"}
          </h3>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {sabotageViews.map((v) => (
              <CardTile
                key={v.card.id}
                view={v}
                en={en}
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
  else body = renderCountry(tab);

  const content = (
    <div
      className={`fixed inset-0 flex items-stretch justify-center bg-black/80 p-1.5 sm:p-3 ${zc("gate")}`}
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
        className="flex h-full max-h-[96dvh] w-full max-w-[94rem] flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_24px_64px_rgba(0,0,0,0.8)] outline-none"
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
              aria-label={en ? "Close Situation Room (Esc)" : "상황실 창 닫기 (Esc)"}
              className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termText transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              ✕ ESC
            </button>
          </div>
        </header>

        <nav
          role="tablist"
          aria-label={en ? "Situation Room sections" : "상황실 구획"}
          data-crink-tabs
          className="flex shrink-0 items-stretch overflow-x-auto border-b border-cv-termLine bg-cv-termPanel px-2"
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

        <div className="min-h-0 flex-1 overflow-y-auto" data-crink-body>
          {body}
        </div>
      </div>
      <VideoPreviewModal video={video} en={en} onClose={() => setVideo(null)} />
    </div>
  );

  if (typeof document === "undefined") return content;
  return createPortal(content, document.body);
}

export default CrinkWatchWindow;
