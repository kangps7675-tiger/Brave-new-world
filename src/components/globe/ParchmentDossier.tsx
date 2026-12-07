"use client";

import { useEffect, useMemo, useState } from "react";
import type { AisVessel, CountryFeature, FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { TelegramAlert } from "@/lib/telegramAlerts";
import type { NewsStreamItem } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";
import { stackSourceName } from "@/lib/incidentStack/build";
import type { CheckPlace } from "@/lib/crossCheck/incidentSlots";
import type { FrontMap } from "@/lib/crossCheck/witnessFeeds";
import type { OfficialDocMeta } from "@/data/officialDocs";
import { useCheckSlots } from "@/components/globe/hooks/useCheckSlots";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import {
  FLASH_VERDICT_INK,
  flashVerdictBasis,
  flashVerdictHint,
  flashVerdictLabel,
  flashVerdictLegend,
  flashVerdictNote,
} from "@/lib/news/flashVerdict";
import {
  buildDossierRows,
  buildDossierVault,
  coordLabel,
  dossierCounts,
  type DossierDocRow,
  type DossierRow,
} from "@/lib/dossier/build";
import type { DossierStatus } from "@/lib/crossCheck/slotCopy";
import { DOSSIER_STATUS_LABEL } from "@/lib/crossCheck/slotCopy";
import { mediaFromPhotos, mediaFromVideo, type MediaSlot } from "@/lib/dossier/media";
import { IncidentMiniMap } from "@/components/globe/IncidentMiniMap";
import { useTr } from "@/hooks/useTr";
import { EventScenarioBoard } from "@/components/globe/EventScenarioBoard";
import { EventShareBar } from "@/components/globe/EventShareBar";
import { DossierSignalCard } from "@/components/globe/DossierSignalCard";
import { DossierTimeline } from "@/components/globe/DossierTimeline";
import { DossierClaimMatrix } from "@/components/globe/DossierClaimMatrix";
import { useIodaOutages } from "@/components/globe/hooks/useIodaOutages";
import { buildDossierSignals } from "@/lib/dossierSignals";
import { NO_DATA_OFFICIAL_LINE } from "@/lib/dossierClaims";
import { buildSatelliteSnapshots, satelliteLimits } from "@/lib/satelliteSnapshot";

/**
 * 양피지 사건 파일 — 한 사건의 근거를 한 장에 놓는다.
 *
 * 위에서부터: 머리말(제목·좌표·시각·상태) → 사진·영상 칸 → 대조표(확인한 것/출처 유형/상태/무엇을 보여주나)
 * → 원문 보관함 탭. 없는 문서·사진·시각은 비워 두고 "아직 없음"이라고 적는다.
 * 값은 `lib/dossier/build`가 만들고, 이 파일은 종이 위에 놓기만 한다.
 */

const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";

type TabId = "filings" | "statements" | "research" | "sequence";

const STATUS_STYLE: Record<DossierStatus, { bg: string; fg: string; dot: string }> = {
  confirmed: FLASH_VERDICT_INK.confirmed,
  likely: FLASH_VERDICT_INK.likely,
  nodata: FLASH_VERDICT_INK.nodata,
  conflict: { bg: "#8E2A20", fg: "#FBEDE9", dot: "#B8443A" },
};

export type ParchmentDossierProps = {
  en: boolean;
  item: StackItem;
  place: CheckPlace | "flash";
  newsPool?: readonly NewsStreamItem[];
  docs?: readonly OfficialDocMeta[];
  /**
   * 원 게시물 사진 / RSS 기사 사진(imageUrl·mediaUrl·thumbnailUrl) / 선박 참고 사진 — 이미 고른 것.
   * 기사 사진이면 photoWarning에 "기사 참고 사진 · 현장 직접 확인 아님"이 붙는다.
   */
  photos?: readonly string[];
  /** 사진 위에 붙는 경고 — 현장 확인 안 됨 등 */
  photoWarning?: string | null;
  /** 사진 출처 표기 (기사 사진이면 그 매체) */
  photoCredit?: string | null;
  /** 사진을 실은 기사의 발행 시각. 없으면 사건 시각 */
  photoAt?: number | null;
  /**
   * 사진의 성격.
   *  - original: 원 게시물이 붙인 사진
   *  - article: RSS 기사에서 고른 사진 — 원문으로 나가는 링크 미리보기(작은 16:9)로만 보여 준다
   *  - vessel: 선박명으로 찾은 참고 사진
   * 기사 사진은 다시 올리지 않고 원 주소를 그대로 참조하며, 막히면(핫링크 차단) 접는다.
   */
  photoKind?: "original" | "article" | "vessel";
  /** 기사 사진의 원문 주소 — 썸네일 옆 `원문 보기 ↗`가 이 주소로 간다 */
  photoArticleUrl?: string | null;
  vessels?: readonly AisVessel[] | null;
  fires?: readonly FirmsFire[] | null;
  /** 이미 지구본이 받아 둔 NAVAREA in-force 경보 — 사건 옆 신호 칸이 쓴다 */
  navarea?: readonly NavareaFeaturePoint[] | null;
  /** 화면에 떠 있는 국가 폴리곤 — 사건 좌표가 속한 나라(IODA 연결)를 여기서 찾는다 */
  countries?: readonly CountryFeature[] | null;
  aircraft?: readonly MilitaryAircraft[] | null;
  posts?: readonly TelegramAlert[] | null;
  front?: FrontMap;
  /** 같은 지역 최근 사건 */
  nearby?: readonly StackItem[];
  onSelect?: (id: string) => void;
  onClose: () => void;
  /** 수신함(목록)으로 돌아가기 — 있으면 머리말 왼쪽에 「← 목록」 버튼이 붙는다 */
  onBack?: () => void;
  /** 화면을 가득 채우는 브리핑 모드 — 넓은 2단, 큰 사진·사건 지도 */
  wide?: boolean;
  /** 폰: 창을 접고 지도를 보여 준다 */
  onMinimize?: () => void;
  onGoToLocation?: () => void;
  /** 머리말 오른쪽의 이전/다음 사건 */
  nav?: { index: number; total: number; onPrev: () => void; onNext: () => void } | null;
};

function utcStamp(at: number | null | undefined): string {
  if (at == null || !Number.isFinite(at)) return "—";
  return `${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function shortStamp(at: number | null | undefined): string {
  if (at == null || !Number.isFinite(at)) return "—";
  return new Date(at).toISOString().slice(5, 16).replace("T", " ");
}

function ago(at: number, now: number, en: boolean): string {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return en ? "just now" : "방금";
  if (m < 60) return en ? `${m}m ago` : `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 48) return en ? `${h}h ago` : `${h}시간 전`;
  return en ? `${Math.round(h / 24)}d ago` : `${Math.round(h / 24)}일 전`;
}

function StatusChip({ status, label, hint }: { status: DossierStatus; label: string; hint?: string }) {
  const s = STATUS_STYLE[status];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-sm px-1.5 py-0.5 text-micro font-semibold"
      style={{ background: s.bg, color: s.fg }}
      data-dossier-status={status}
      title={hint}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: s.fg, opacity: 0.85 }} />
      {label}
    </span>
  );
}

function VaultDocLink({ doc, en }: { doc: DossierDocRow; en: boolean }) {
  const fallback = doc.kindLabel === "PDF" ? (en ? "Open PDF ↗" : "PDF 열기 ↗") : en ? "Open original ↗" : "원문 열기 ↗";
  return (
    <div className="mt-1" data-dossier-doc-link>
      <a
        href={doc.href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center rounded-sm border px-2 py-0.5 text-micro font-semibold"
        style={{ borderColor: INK, color: INK }}
      >
        {doc.linkLabel ?? fallback}
      </a>
      {doc.pdfHref ? (
        <a
          href={doc.pdfHref}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-2 text-micro font-semibold underline decoration-1 underline-offset-2"
          style={{ color: MUTED }}
        >
          {en ? "PDF ↗" : "PDF 열기 ↗"}
        </a>
      ) : null}
      {doc.linkNote ? (
        <p className="mt-0.5 text-micro leading-snug" style={{ color: MUTED }}>
          {doc.linkNote}
        </p>
      ) : null}
    </div>
  );
}

function VaultDocList({ rows, en }: { rows: readonly DossierDocRow[]; en: boolean }) {
  return (
    <ul className="divide-y" style={{ borderColor: RULE }}>
      {rows.map((doc) => (
        <li key={doc.id} className="py-2 first:pt-0" style={{ borderColor: RULE }} data-dossier-doc>
          <p className="text-micro font-mono tabular-nums" style={{ color: MUTED }}>
            {[doc.issuer, doc.date, doc.kindLabel].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-0.5 text-meta font-semibold leading-snug" style={{ color: INK }}>
            {doc.title}
          </p>
          {doc.note ? (
            <p className="mt-0.5 text-micro leading-snug" style={{ color: MUTED }}>
              {doc.note}
            </p>
          ) : null}
          {/* 발행처가 준 초록 — 외부로 나가기 전에 종이 위에서 먼저 읽힌다 */}
          {doc.summaryExcerpt ? (
            <p className="mt-1 border-l-2 pl-2 text-micro leading-relaxed" style={{ borderColor: "#8A7A5C", color: "#3A3327" }} data-dossier-doc-summary>
              {doc.summaryExcerpt}
            </p>
          ) : null}
          <VaultDocLink doc={doc} en={en} />
        </li>
      ))}
    </ul>
  );
}

function EmptyVault({ en, title, note }: { en: boolean; title: string; note: string }) {
  return (
    <div className="rounded-sm border border-dashed px-3 py-4" style={{ borderColor: RULE }} data-dossier-vault-empty>
      <p className="text-meta font-semibold" style={{ color: INK }}>
        {title}
      </p>
      {/* 자료 0건 칸은 숨기지 않는다 — 이 줄이 그 자리를 지킨다 */}
      <p className="mt-1 text-micro font-semibold" lang={en ? "en" : "ko"} style={{ color: MUTED }}>
        {en ? NO_DATA_OFFICIAL_LINE.en : NO_DATA_OFFICIAL_LINE.ko}
      </p>
      <p className="mt-1 text-micro leading-relaxed" style={{ color: MUTED }}>
        {note}
      </p>
      <p className="mt-1 text-micro" style={{ color: MUTED }}>
        {en ? "We do not show a document we have not received." : "받아 두지 않은 문서를 있는 것처럼 보여 주지 않습니다."}
      </p>
    </div>
  );
}

function RowPreview({ row, en }: { row: DossierRow; en: boolean }) {
  const p = row.preview;
  return (
    <div className="mt-1.5 rounded-sm border px-2 py-1.5" style={{ borderColor: RULE, background: "#EFE7D8" }} data-dossier-preview>
      <p className="text-micro font-mono tabular-nums" style={{ color: MUTED }}>
        {p.outlet}
        {p.at != null ? ` · ${shortStamp(p.at)}` : ""}
      </p>
      <p className="mt-0.5 text-meta font-semibold leading-snug" style={{ color: INK }}>
        {p.title ?? row.claim}
      </p>
      {p.excerpt ? (
        <p className="mt-0.5 line-clamp-3 text-micro leading-relaxed" style={{ color: MUTED }}>
          {p.excerpt}
        </p>
      ) : (
        <p className="mt-0.5 text-micro" style={{ color: MUTED }}>
          {en ? "No headline or excerpt received yet — open the original." : "제목·발췌는 아직 받아오지 않았습니다 — 원문에서 확인하세요."}
        </p>
      )}
      <p className="mt-1 text-micro" style={{ color: MUTED }}>
        {p.title
          ? en
            ? "Headline and excerpt from the linked original."
            : "제목·발췌는 연결된 원문의 것입니다."
          : en
            ? "Address only; the text is at the original."
            : "주소만 확인된 칸입니다. 본문은 원문에 있습니다."}
      </p>
    </div>
  );
}

/**
 * 위성 관측 — 사건 전/후 공개 위성사진.
 *
 * NASA GIBS Worldview Snapshots(퍼블릭 도메인, 키 없음)의 하루 한 장 트루컬러를
 * 같은 상자·같은 크기로 두 장 놓는다. 250–500m라 큰 변화만 보이므로 그 한계를 그림 옆에
 * 그대로 적고, 10m 확대는 Copernicus Browser로 넘긴다. 그 날 장면이 없거나 막히면
 * 깨진 아이콘 대신 "이 날짜 영상이 없습니다"를 남긴다 — 없는 것을 있는 듯 그리지 않는다.
 * 좌표가 없거나 시각을 읽을 수 없는 사건은 이 칸 자체를 열지 않는다.
 */
function SatelliteBeforeAfter({ item, en }: { item: StackItem; en: boolean }) {
  const snap = useMemo(
    () => buildSatelliteSnapshots({ lat: item.lat, lng: item.lng, occurredAt: item.at }),
    [item.lat, item.lng, item.at],
  );
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  if (!snap.ok) return null;

  const frames = [
    { key: "before", label: en ? "Before" : "전", date: snap.beforeDate, url: snap.beforeUrl },
    { key: "after", label: en ? "After" : "후", date: snap.afterDate, url: snap.afterUrl },
  ];

  return (
    <section aria-label={en ? "Satellite view, before and after" : "위성 관측 (전 / 후 비교)"} data-dossier-satellite>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
          {en ? "Satellite · before / after" : "위성 관측 · 전 / 후"}
        </h3>
        <span className="text-micro" style={{ color: MUTED }}>
          {en ? "250–500 m" : "250–500m"}
        </span>
      </div>

      {snap.dailyTrueColorAvailable ? (
        <div className="mt-1 grid grid-cols-2 gap-2">
          {frames.map((frame) => (
            <figure key={frame.key}>
              <div className="overflow-hidden rounded-sm border" style={{ borderColor: RULE, background: "#E4DACA" }}>
                {failed[frame.key] ? (
                  <div className="flex aspect-square items-center justify-center px-2" data-dossier-satellite-missing>
                    <span className="text-center text-micro leading-snug" style={{ color: MUTED }}>
                      {en ? "No image for this day." : "이 날짜 영상이 없습니다."}
                    </span>
                  </div>
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={frame.url}
                    alt={
                      en
                        ? `${frame.label} satellite image, ${frame.date}`
                        : `${frame.label} 위성 영상 ${frame.date}`
                    }
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setFailed((cur) => ({ ...cur, [frame.key]: true }))}
                    className="aspect-square w-full object-contain"
                  />
                )}
              </div>
              <figcaption className="mt-1 font-mono text-micro tabular-nums" style={{ color: MUTED }}>
                <span className="font-semibold" style={{ color: INK }}>
                  {frame.label}
                </span>
                {` · ${frame.date}`}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <p className="mt-1 rounded-sm border border-dashed px-2 py-1.5 text-micro leading-relaxed" style={{ borderColor: RULE, color: MUTED }}>
          {en
            ? "Daily true-colour imagery starts in 2000 — this event predates it."
            : "일별 트루컬러 영상은 2000년부터 있습니다 — 이 사건은 그보다 앞섭니다."}
        </p>
      )}

      <p className="mt-1 text-micro leading-relaxed" style={{ color: MUTED }}>
        {satelliteLimits(en ? "en" : "ko")}
      </p>

      <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-micro">
        <a
          href={snap.copernicusUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline decoration-1 underline-offset-2"
          style={{ color: INK }}
        >
          {en ? "Sentinel-2 at 10 m · Copernicus Browser ↗" : "센티널-2 · 10m 확대해 보기 ↗"}
        </a>
        <span style={{ color: MUTED }}>
          {en ? "high resolution, checked by hand — not a verdict" : "고해상도 직접 확인용 · 판정 아님"}
        </span>
      </p>
      <p className="mt-0.5 text-micro leading-relaxed" style={{ color: MUTED }}>
        {snap.attribution} · {snap.copernicusAttribution}
      </p>
    </section>
  );
}

export function ParchmentDossier({
  en,
  item,
  place,
  newsPool = [],
  docs,
  photos = [],
  photoWarning = null,
  photoCredit = null,
  photoAt = null,
  photoKind = "original",
  photoArticleUrl = null,
  vessels,
  fires,
  navarea,
  countries,
  aircraft,
  posts,
  front,
  nearby = [],
  onSelect,
  onClose,
  onBack,
  wide = false,
  onMinimize,
  onGoToLocation,
  nav = null,
}: ParchmentDossierProps) {
  /** 판정 이름·설명·색은 한 곳(flashVerdict)만 따른다 */
  const lang: "ko" | "en" = en ? "en" : "ko";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const checkable = place !== "flash";
  const { slots, reports } = useCheckSlots({
    item,
    // 좌표 대조가 없는 속보는 대조 칸을 열지 않는다 — 억지로 전선 면을 뒤지지 않는다
    place: checkable ? place : "front",
    enabled: checkable,
    vessels,
    fires,
    aircraft,
    posts,
    front,
  });
  const verdict = useMemo(() => flashVerdictFor(item, newsPool, docs), [item, newsPool, docs]);
  // 주변 신호는 여기서 한 번만 계산해 신호 칸과 쟁점 표가 같이 쓴다
  const outages = useIodaOutages();
  const signals = useMemo(
    () => buildDossierSignals({ item, fires, navarea, outages, countries, lang }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, item.lat, item.lng, item.at, fires, navarea, outages, countries, lang],
  );
  const rows = useMemo(
    () => buildDossierRows({ item, slots, articles: verdict.articles, en }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, slots, verdict.articles, en],
  );
  const vault = useMemo(
    () => buildDossierVault({ item, slots, rows, docs: verdict.docs, reports, articles: verdict.articles, en }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, slots, rows, reports, verdict.docs, verdict.articles, en],
  );
  const counts = dossierCounts(rows);

  const [tab, setTab] = useState<TabId>(vault.filings.length > 0 ? "filings" : "sequence");
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [hoverRow, setHoverRow] = useState<string | null>(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  // 외부 이미지가 막히면(핫링크 차단·404) 사진 칸을 접는다 — 깨진 아이콘을 남기지 않는다.
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);

  const ownPhotos = photos.filter((src) => /^https?:\/\//i.test(src));
  const video = item.liveua?.videoUrl ? mediaFromVideo(item.liveua.videoUrl, ownPhotos[0] ?? null) : null;
  const photo: MediaSlot | null = ownPhotos.length > 0 ? mediaFromPhotos(ownPhotos) : null;

  const tabs: { id: TabId; label: string; count: number }[] = [
    { id: "filings", label: en ? "Gazette · PDF" : "정부 관보·PDF", count: vault.filings.length },
    { id: "statements", label: en ? "Statements · factsheets" : "공식 발표·팩트시트", count: vault.statements.length },
    { id: "research", label: en ? "Think-tank reports" : "싱크탱크 보고서", count: vault.research.length },
    { id: "sequence", label: en ? "Check order · next" : "확인 순서·다음 지점", count: vault.sequence.length },
  ];

  const tr = useTr([item.title], en ? "en" : "ko");
  const catLabel =
    place === "ship"
      ? en
        ? "Ship incident"
        : "선박 사건"
      : place === "flash"
        ? en
          ? "Breaking news"
          : "속보"
        : en
          ? "Event file"
          : "사건 파일";
  const shownPhoto = ownPhotos[Math.min(photoIdx, Math.max(0, ownPhotos.length - 1))];

  return (
    <article
      className="flex h-full min-h-0 flex-col"
      style={{ background: "#F5EFE4", color: INK }}
      data-parchment-dossier
      data-parchment-wide={wide ? "1" : undefined}
      aria-label={en ? "Parchment case file" : "양피지 사건 파일"}
    >
      {/* 머리말 */}
      <header className={`shrink-0 border-b ${wide ? "px-4 pb-3 pt-3 sm:px-6" : "px-4 pb-2.5 pt-3"}`} style={{ borderColor: RULE }}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="flex shrink-0 items-center gap-1 rounded-sm border px-1.5 py-0.5 text-micro font-semibold"
                style={{ borderColor: RULE, color: INK }}
                aria-label={en ? "Back to the inbox" : "목록으로 돌아가기"}
              >
                <span aria-hidden>←</span>
                {en ? "Inbox" : "목록"}
              </button>
            ) : null}
            <p className="truncate font-mono text-micro uppercase tracking-[0.18em]" style={{ color: MUTED }}>
              {en ? "CASE FILE" : "사건 파일"} · {catLabel} · {stackSourceName(item)}
            </p>
          </div>
          <span className="flex shrink-0 items-center gap-1">
            {nav && nav.total > 1 ? (
              <>
                <button
                  type="button"
                  onClick={nav.onPrev}
                  disabled={nav.index <= 0}
                  className="h-6 w-6 rounded-sm border text-micro disabled:opacity-35"
                  style={{ borderColor: RULE, color: INK }}
                  aria-label={en ? "Newer event" : "더 최신 사건"}
                >
                  ‹
                </button>
                <span className="text-micro tabular-nums" style={{ color: MUTED }}>
                  {nav.index + 1}/{nav.total}
                </span>
                <button
                  type="button"
                  onClick={nav.onNext}
                  disabled={nav.index >= nav.total - 1}
                  className="h-6 w-6 rounded-sm border text-micro disabled:opacity-35"
                  style={{ borderColor: RULE, color: INK }}
                  aria-label={en ? "Older event" : "이전 사건"}
                >
                  ›
                </button>
              </>
            ) : null}
            {onMinimize ? (
              <button
                type="button"
                onClick={onMinimize}
                className="h-6 w-6 rounded-sm border text-micro sm:hidden"
                style={{ borderColor: RULE, color: INK }}
                aria-label={en ? "Minimize" : "접기"}
              >
                ▾
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="h-6 w-6 rounded-sm border text-micro"
              style={{ borderColor: RULE, color: INK }}
              aria-label={en ? "Close case file" : "사건 파일 닫기"}
            >
              ×
            </button>
          </span>
        </div>
        <h2 className={`mt-1 font-parchment font-semibold leading-snug ${wide ? "text-lg sm:text-2xl" : "text-lg"}`} style={{ color: INK }}>
          {tr(item.title)}
        </h2>
        <p className="mt-1 font-mono text-micro tabular-nums" style={{ color: MUTED }}>
          {Number.isFinite(item.lat) && Number.isFinite(item.lng) ? `${coordLabel(item.lat, item.lng)} · ` : ""}
          {utcStamp(item.at)} · {ago(item.at, now, en)}
        </p>
      </header>

      <div
        className={
          wide
            ? "min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3 sm:px-6 sm:py-4 lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start lg:gap-x-7 lg:space-y-0"
            : "min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3"
        }
      >
        {/* 왼쪽(넓은 창) — 판정·대조·주변 신호·타임라인. 좁은 창에서는 한 줄로 흐른다. */}
        <div className={wide ? "min-w-0 space-y-4" : "min-w-0 space-y-3"}>
        {/* 상태 요약 — 판정 배지가 아니라 칸별 결과의 합계다 */}
        <section aria-label={en ? "What this file holds" : "이 파일이 가진 근거"} data-dossier-summary>
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusChip
              status={
                verdict.info.verdict === "confirmed"
                  ? "confirmed"
                  : verdict.info.verdict === "likely"
                    ? "likely"
                    : "nodata"
              }
              label={flashVerdictLabel(verdict.info.verdict, en ? "en" : "ko")}
              hint={flashVerdictHint(verdict.info.verdict, en ? "en" : "ko")}
            />
            <span className="text-micro tabular-nums" style={{ color: MUTED }}>
              {en ? "Checks" : "대조"} {counts.total}
            </span>
            <span className="text-micro tabular-nums" style={{ color: MUTED }}>
              · {DOSSIER_STATUS_LABEL.confirmed[lang]} {counts.confirmed}
            </span>
            <span className="text-micro tabular-nums" style={{ color: MUTED }}>
              · {DOSSIER_STATUS_LABEL.likely[lang]} {counts.likely}
            </span>
            <span className="text-micro tabular-nums" style={{ color: MUTED }}>
              · {DOSSIER_STATUS_LABEL.nodata[lang]} {counts.nodata}
            </span>
            {counts.conflict > 0 ? (
              <span className="text-micro tabular-nums" style={{ color: "#8E2A20" }}>
                · {DOSSIER_STATUS_LABEL.conflict[lang]} {counts.conflict}
              </span>
            ) : null}
            {verdict.docCount > 0 ? (
              <span className="text-micro tabular-nums" style={{ color: MUTED }}>
                · {en ? `${verdict.docCount} official doc(s)` : `정부 문서 ${verdict.docCount}건`}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-micro leading-relaxed" style={{ color: MUTED }}>
            {flashVerdictBasis(verdict.info, en ? "en" : "ko")}
          </p>
          {/* 범례 — 세 칸이 각각 무엇을 세었는지. 단어와 규칙을 함께 둔다 */}
          <ul className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5" aria-label={en ? "Legend" : "판정 범례"}>
            {flashVerdictLegend(lang).map((tier) => (
              <li key={tier.verdict} className="text-micro leading-relaxed" style={{ color: MUTED }} title={tier.hint}>
                <span className="font-semibold" style={{ color: INK }}>
                  {tier.label}
                </span>{" "}
                — {tier.rule}
              </li>
            ))}
          </ul>
          <p className="text-micro leading-relaxed" style={{ color: MUTED, opacity: 0.8 }}>
            {flashVerdictNote(en ? "en" : "ko")}
          </p>
        </section>

        {/* 쟁점별 검증표 — 카니우 공개 검증 카드 형식. 처음엔 규칙 표, Claude 응답이 오면 교체된다. */}
        <DossierClaimMatrix en={en} item={item} verdict={verdict} signals={signals} />

        {/* 이 사건 주변 신호 — 열원·항행경보·IODA. 같은 자리·같은 때의 다른 관측만 둔다 */}
        <DossierSignalCard en={en} item={item} fires={fires} navarea={navarea} countries={countries} signals={signals} />

        {/* 전파 타임라인 — 최초 발신 → 외신 → 공식 발표. 시각이 모자라면 카드째 사라진다 */}
        <DossierTimeline en={en} item={item} articles={verdict.articles} docs={verdict.docs} />
        </div>

        {/* 오른쪽(넓은 창) — 사진·영상, 위성 전/후, 출처별 증거, 위치 지도, 원문 보관함 */}
        <div className={wide ? "min-w-0 space-y-4" : "min-w-0 space-y-3"}>

        {/* 사진·영상 칸 */}
        <section aria-label={en ? "Media" : "사진·영상"} data-dossier-media>
          {video ? (
            <div>
              {video.kind === "youtube" ? (
                <a href={video.external} target="_blank" rel="noopener noreferrer" className="relative block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={video.poster ?? ""} alt="" className="aspect-video w-full rounded-sm object-cover" style={{ background: "#E4DACA" }} />
                  <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
                    <span className="rounded-full px-3 py-1.5 text-micro font-semibold" style={{ background: "rgba(20,19,16,0.78)", color: "#F5EFE4" }}>
                      ▶ YouTube
                    </span>
                  </span>
                </a>
              ) : (
                <video className="aspect-video w-full rounded-sm object-contain" src={video.url} poster={video.poster ?? undefined} controls muted playsInline preload="metadata" />
              )}
              <p className="mt-1 text-micro leading-snug" style={{ color: MUTED }}>
                <span className="font-semibold">{en ? "Video linked by the original post" : "원 게시물이 링크한 영상"}</span>
                {` · ${stackSourceName(item)} · ${utcStamp(item.at)}`}
                {video.kind === "youtube" ? (en ? " · opens on YouTube" : " · YouTube에서 열림") : ""}
              </p>
              <p className="text-micro" style={{ color: "#8E2A20" }}>
                {en ? "Not verified as footage of this site." : "이 장소에서 찍힌 영상인지 확인되지 않았습니다."}
              </p>
            </div>
          ) : photo && shownPhoto && failedPhoto !== shownPhoto ? (
            photoKind === "article" ? (
              /* 기사 사진 — 다시 올리지 않는다. 원 주소 썸네일 + 매체·시각 + 원문 링크만 둔다. */
              <div className="flex gap-2 rounded-sm border p-2" style={{ borderColor: RULE }} data-dossier-article-photo>
                <a
                  href={photoArticleUrl ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-28 shrink-0"
                  aria-label={en ? "Open the article" : "기사 원문 열기"}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={shownPhoto}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedPhoto(shownPhoto)}
                    className="aspect-video w-28 rounded-sm border object-cover"
                    style={{ borderColor: RULE, background: "#E4DACA" }}
                  />
                </a>
                <div className="min-w-0">
                  <p className="text-micro font-semibold leading-snug" style={{ color: "#8E2A20" }}>
                    {en ? "Article image · not verified as on-site" : "기사 참고 사진 · 현장 직접 확인 아님"}
                  </p>
                  <p className="mt-0.5 text-micro leading-snug" style={{ color: MUTED }}>
                    {photoCredit ?? stackSourceName(item)} · {utcStamp(photoAt ?? item.at)}
                  </p>
                  {photoArticleUrl ? (
                    <a
                      href={photoArticleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-block text-micro font-semibold underline decoration-1 underline-offset-2"
                      style={{ color: INK }}
                    >
                      {en ? "Open article ↗" : "원문 보기 ↗"}
                    </a>
                  ) : null}
                  <p className="mt-0.5 text-micro" style={{ color: MUTED }}>
                    {en ? "Linked preview only — the image stays with its publisher." : "원문으로 가는 미리보기입니다. 사진은 발행처에 있습니다."}
                  </p>
                </div>
              </div>
            ) : (
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={shownPhoto}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={() => setFailedPhoto(shownPhoto)}
                  className={`${wide ? "max-h-[32rem]" : "max-h-64"} w-full rounded-sm object-contain`}
                  style={{ background: "#E4DACA" }}
                />
                <p className="mt-1 text-micro leading-snug" style={{ color: MUTED }}>
                  <span className="font-semibold">{en ? "Photo" : "사진"}</span>
                  {` · ${photoCredit ?? stackSourceName(item)} · ${utcStamp(photoAt ?? item.at)}`}
                </p>
                {photoWarning ? (
                  <p className="text-micro" style={{ color: "#8E2A20" }}>
                    {photoWarning}
                  </p>
                ) : (
                  <p className="text-micro" style={{ color: "#8E2A20" }}>
                    {en ? "Posted with the original; not verified as on-scene." : "원 게시물에 붙은 사진입니다. 현장 촬영으로 확인되지 않았습니다."}
                  </p>
                )}
                {ownPhotos.length > 1 ? (
                  <div className="mt-1 flex gap-1 overflow-x-auto">
                    {ownPhotos.map((src, i) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => {
                          setPhotoIdx(i);
                          setFailedPhoto(null);
                        }}
                        aria-label={en ? `Photo ${i + 1}` : `사진 ${i + 1}`}
                        aria-current={i === photoIdx}
                        className="shrink-0 rounded-sm"
                        style={{ outline: i === photoIdx ? `2px solid ${INK}` : "none", outlineOffset: 1 }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="" className="h-10 w-14 rounded-sm object-cover" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            )
          ) : (
            <div className="rounded-sm border border-dashed px-3 py-2" style={{ borderColor: RULE }}>
              <p className="text-micro" style={{ color: MUTED }}>
                {photoKind === "article" && ownPhotos.length > 0
                  ? en
                    ? "The article image could not be loaded here."
                    : "기사 사진을 이 화면에서 불러오지 못했습니다."
                  : en
                    ? "No photo or video attached to the original."
                    : "원 게시물에 붙은 사진·영상이 없습니다."}
              </p>
              {photoKind === "article" && photoArticleUrl ? (
                <a
                  href={photoArticleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 inline-block text-micro font-semibold underline decoration-1 underline-offset-2"
                  style={{ color: INK }}
                >
                  {en ? "Open article ↗" : "원문 보기 ↗"}
                </a>
              ) : null}
            </div>
          )}
        </section>

        {/* 위성 관측 — 사건 전/후. 사진·영상 칸 바로 뒤에 두어 그림이 한자리에 모이게 한다. */}
        <SatelliteBeforeAfter item={item} en={en} />

        {/* 출처별 증거 — 쟁점 표가 항목을 나누고, 이 표는 그 항목의 원문 링크를 연다 */}
        <section aria-label={en ? "Evidence by source" : "출처별 증거"} data-dossier-checks>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
              {en ? "Evidence by source · open the original" : "출처별 증거 · 원문 열기"}
            </h3>
            <span className="text-micro tabular-nums" style={{ color: MUTED }}>
              {en ? `${counts.total} row(s)` : `${counts.total}칸`}
            </span>
          </div>
          <div className="mt-1 hidden gap-x-3 border-y px-1 py-1 text-micro font-semibold sm:grid sm:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)_auto_minmax(0,1.5fr)]" style={{ borderColor: RULE, color: MUTED }}>
            <span>{en ? "Checked" : "확인한 것"}</span>
            <span>{en ? "Source type" : "출처 유형"}</span>
            <span>{en ? "Status" : "상태"}</span>
            <span>{en ? "What it shows" : "무엇을 보여주나"}</span>
          </div>
          {rows.length === 0 ? (
            <p className="border-b px-1 py-2 text-micro" style={{ borderColor: RULE, color: MUTED }}>
              {en
                ? "No address we can open is attached to this event yet."
                : "이 사건에 열 수 있는 원문 주소가 아직 없습니다."}
            </p>
          ) : null}
          <ul>
            {rows.map((row, i) => {
              const expanded = openRow === row.id;
              const previewing = expanded || hoverRow === row.id;
              return (
                <li
                  key={row.id}
                  className="border-b px-1 py-2"
                  style={{ borderColor: RULE }}
                  onPointerEnter={() => setHoverRow(row.id)}
                  onPointerLeave={() => setHoverRow((cur) => (cur === row.id ? null : cur))}
                  data-dossier-row={row.id}
                >
                  <div className="grid gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)_auto_minmax(0,1.5fr)]">
                    <div className="min-w-0">
                      <span className="mr-1 font-mono text-micro tabular-nums" style={{ color: MUTED }}>
                        {row.n}
                      </span>
                      <span className="text-meta font-semibold leading-snug" style={{ color: INK }}>
                        {tr(row.claim)}
                      </span>
                    </div>
                    <div className="text-micro leading-snug" style={{ color: MUTED }}>
                      {row.sourceType}
                    </div>
                    <div>
                      <StatusChip status={row.status} label={row.statusLabel} />
                    </div>
                    <div className="text-micro leading-relaxed" style={{ color: "#3A3327" }}>
                      {row.note}
                    </div>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    {row.href ? (
                      <a
                        href={row.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center rounded-sm border px-2 py-0.5 text-micro font-semibold"
                        style={{ borderColor: INK, color: INK }}
                      >
                        {row.hrefLabel}
                      </a>
                    ) : null}
                    {row.pdfHref ? (
                      <a
                        href={row.pdfHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-micro font-semibold underline decoration-1 underline-offset-2"
                        style={{ color: MUTED }}
                      >
                        {en ? "PDF ↗" : "PDF 열기 ↗"}
                      </a>
                    ) : null}
                    {row.href ? (
                      <button
                        type="button"
                        onClick={() => setOpenRow((cur) => (cur === row.id ? null : row.id))}
                        aria-expanded={expanded}
                        aria-controls={`dossier-preview-${row.id}`}
                        className="text-micro underline decoration-1 underline-offset-2"
                        style={{ color: MUTED }}
                      >
                        {previewing && expanded
                          ? en
                            ? "Hide preview"
                            : "미리보기 접기"
                          : en
                            ? "URL preview"
                            : "주소 미리보기"}
                      </button>
                    ) : (
                      <span className="text-micro" style={{ color: MUTED }}>
                        {en ? "No address to open" : "열 주소 없음"}
                      </span>
                    )}
                    {row.body && !previewing ? (
                      <span className="text-micro" style={{ color: MUTED }}>
                        {en ? "Original excerpt kept" : "원문 앞부분 보관됨"}
                      </span>
                    ) : null}
                  </div>
                  {previewing && (expanded || row.href) ? (
                    <div id={`dossier-preview-${row.id}`}>
                      <RowPreview row={row} en={en} />
                      {row.body && expanded ? (
                        <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-line text-micro leading-relaxed" style={{ color: "#3A3327" }}>
                          {row.body}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {i === rows.length - 1 ? null : null}
                </li>
              );
            })}
          </ul>
        </section>

        {/* 위치 미니맵 */}
        <IncidentMiniMap item={item} others={[...nearby]} lang={en ? "en" : "ko"} kindLabel={catLabel} heightClass={wide ? "h-64 sm:h-80" : "h-32"} />

        {/* 원문 보관함 */}
        <section aria-label={en ? "Document vault" : "원문 보관함"} data-dossier-vault>
          <div role="tablist" aria-label={en ? "Document vault" : "원문 보관함"} className="flex flex-wrap gap-1 border-b pb-1" style={{ borderColor: RULE }}>
            {tabs.map((t) => {
              const on = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`dossier-tab-${t.id}`}
                  aria-selected={on}
                  aria-controls={`dossier-panel-${t.id}`}
                  tabIndex={on ? 0 : -1}
                  onClick={() => setTab(t.id)}
                  className="rounded-sm border px-2 py-0.5 text-micro"
                  style={{
                    borderColor: on ? INK : RULE,
                    background: on ? "#EBE2D0" : "transparent",
                    color: on ? INK : MUTED,
                    fontWeight: on ? 700 : 500,
                  }}
                >
                  {t.label}
                  <span className="ml-1 tabular-nums" style={{ opacity: 0.65 }}>
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>
          <div role="tabpanel" id={`dossier-panel-${tab}`} aria-labelledby={`dossier-tab-${tab}`} className="pt-2">
            {tab === "filings" ? (
              vault.filings.length > 0 ? (
                <VaultDocList rows={vault.filings} en={en} />
              ) : (
                <EmptyVault
                  en={en}
                  title={en ? "No document uploaded yet" : "아직 올라온 원문 없음"}
                  note={
                    en
                      ? "No gazette or PDF we hold is attached to this event yet."
                      : "이 사건에 붙은 정부 관보·PDF를 아직 받아 두지 않았습니다."
                  }
                />
              )
            ) : null}
            {tab === "statements" ? (
              vault.statements.length > 0 ? (
                <VaultDocList rows={vault.statements} en={en} />
              ) : (
                <EmptyVault
                  en={en}
                  title={en ? "No statement matched" : "공식 발표문 없음"}
                  note={
                    en
                      ? "None of the government statements we hold matches this event."
                      : "받아 둔 정부 발표문 중 이 사건과 맞는 문서가 없습니다."
                  }
                />
              )
            ) : null}
            {tab === "research" ? (
              <EmptyVault
                en={en}
                title={en ? "Think-tank reports: not connected yet" : "싱크탱크 보고서 · 준비 중"}
                note={
                  en
                    ? "There is no report collection path for this yet. This tab stays empty until there is."
                    : "싱크탱크 보고서를 모으는 경로를 아직 붙이지 않았습니다. 붙기 전까지 이 탭은 비어 있습니다."
                }
              />
            ) : null}
            {tab === "sequence" ? (
              <div className="space-y-3">
                <div>
                  <p className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
                    {en ? "Order of checks" : "확인 순서"}
                  </p>
                  <ol className="mt-1 space-y-1">
                    {vault.sequence.map((row) => (
                      <li key={`${row.kind}:${row.label}:${row.at ?? "na"}`} className="flex gap-2 text-micro leading-snug">
                        <span className="shrink-0 font-mono tabular-nums" style={{ color: MUTED }}>
                          {shortStamp(row.at)}
                        </span>
                        <span className="min-w-0">
                          <span className="font-semibold" style={{ color: INK }}>
                            {row.source}
                          </span>
                          <span style={{ color: MUTED }}> · {row.label}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
                <div>
                  <p className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
                    {en ? "Next checks" : "다음 확인 지점"}
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {vault.nextChecks.map((line) => (
                      <li key={line} className="text-micro leading-snug" style={{ color: "#3A3327" }}>
                        · {line}
                      </li>
                    ))}
                  </ul>
                </div>
                {verdict.articles.length > 0 ? (
                  <div>
                    <p className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
                      {en ? "Reports on this event" : "같은 사건을 다룬 보도"}
                    </p>
                    <ul className="mt-1 space-y-1">
                      {verdict.articles.map((a) => (
                        <li key={a.url} className="text-micro leading-snug">
                          <a href={a.url} target="_blank" rel="noopener noreferrer" className="underline decoration-1 underline-offset-2" style={{ color: INK }}>
                            {a.source}
                          </a>
                          <span style={{ color: MUTED }}>
                            {" "}
                            · {shortStamp(a.at)} · {a.title}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        <EventScenarioBoard variant="accordion" lang={en ? "en" : "ko"} items={newsPool} />

        {nearby.length > 0 && onSelect ? (
          <section aria-label={en ? "Nearby, last 7 days" : "같은 지역 최근 사건"} data-dossier-nearby>
            <p className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
              {en ? "Nearby, last 7 days" : "같은 지역 최근 사건"}
            </p>
            <ul className="mt-1 space-y-1">
              {nearby.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(row.id)}
                    className="w-full rounded-sm border px-2 py-1 text-left"
                    style={{ borderColor: RULE }}
                  >
                    <span className="flex items-center gap-1 text-micro" style={{ color: MUTED }}>
                      <span className="font-mono tabular-nums">{shortStamp(row.at)}</span>
                      <span>· {row.place}</span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-micro leading-snug" style={{ color: INK }}>
                      {tr(row.title)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        </div>
      </div>

      <footer className={`shrink-0 border-t py-2 ${wide ? "px-4 sm:px-6" : "px-4"}`} style={{ borderColor: RULE }}>
        <div className="flex flex-wrap items-center gap-2">
          {onGoToLocation && Number.isFinite(item.lat) && Number.isFinite(item.lng) ? (
            <button
              type="button"
              onClick={onGoToLocation}
              className="rounded-sm border px-2 py-0.5 text-micro font-semibold"
              style={{ borderColor: INK, color: INK }}
            >
              {en ? "Focus map" : "지도에서 보기"}
            </button>
          ) : null}
          <a
            href={item.url || item.liveua?.sourceUrl || "#"}
            target="_blank"
            rel="noopener noreferrer"
            className={`rounded-sm border px-2 py-0.5 text-micro font-semibold ${item.url || item.liveua?.sourceUrl ? "" : "pointer-events-none opacity-40"}`}
            style={{ borderColor: INK, color: INK }}
          >
            {en ? "Source post ↗" : "출처 게시물 ↗"}
          </a>
          <span className="ml-auto text-micro" style={{ color: MUTED }}>
            {en ? "Open sources only · rights stay with the publisher." : "공개 출처만 사용 · 권리는 원 발행처에 있습니다."}
          </span>
        </div>
        {/* 공유 — 이 사건의 고유 링크와 인용 묶음. 근거 줄 아래에 두어 판정·시각과 붙어 있게 한다. */}
        <div className="mt-1.5 border-t pt-1.5" style={{ borderColor: RULE }}>
          <EventShareBar
            en={en}
            eventId={item.id}
            title={tr(item.title)}
            at={Number.isFinite(item.at) ? item.at : null}
            verdict={verdict.info.verdict}
            independentCount={verdict.info.independentCount}
            sourceNames={verdict.info.sources}
            place={item.place}
            originLabel={stackSourceName(item)}
            originUrl={item.url ?? item.liveua?.sourceUrl ?? null}
            articles={verdict.articles}
            docs={verdict.docs}
            tone="paper"
          />
        </div>
        {/* 보조 CTA — 사건 파일의 주인공은 근거다. 메일 신청은 각주처럼 한 줄만 둔다. */}
        <p className="mt-1.5 border-t pt-1.5" style={{ borderColor: RULE }}>
          <a
            href="/landing#email-signup"
            className="text-micro underline decoration-1 underline-offset-2"
            style={{ color: MUTED }}
          >
            {en ? "Get this daily briefing by email →" : "매일 아침 브리핑 메일로 받기 →"}
          </a>
        </p>
      </footer>
    </article>
  );
}
