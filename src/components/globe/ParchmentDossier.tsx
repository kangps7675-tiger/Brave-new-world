"use client";

import { useEffect, useMemo, useState } from "react";
import type { AisVessel, CountryFeature, FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { TelegramAlert } from "@/lib/telegramAlerts";
import type { NewsStreamItem } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";
import { stackSourceName } from "@/lib/incidentStack/build";
import type { CheckPlace } from "@/lib/crossCheck/incidentSlots";
import { isCaseId } from "@/lib/caseCommentRules";
import type { FrontMap } from "@/lib/crossCheck/witnessFeeds";
import type { OfficialDocMeta } from "@/data/officialDocs";
import { useCheckSlots } from "@/components/globe/hooks/useCheckSlots";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { useFlashPhysical } from "@/lib/news/flashPhysicalStore";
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
import {
  buildDossierEvidence,
  countEvidence,
  EVIDENCE_PAGE_SIZE,
  EVIDENCE_TIER_LABEL,
  type EvidenceGroup,
} from "@/lib/dossier/evidence";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import { useAnalysisItems } from "@/hooks/useAnalysisItems";
import { polledDocsForFlash } from "@/lib/officialDocs/matchPolled";
import { analysisForFlash } from "@/lib/analysis/match";
import type { DossierStatus } from "@/lib/crossCheck/slotCopy";
import { mediaFromPhotos, mediaFromVideo, type MediaSlot } from "@/lib/dossier/media";
import { FlashVideoChips } from "@/components/globe/FlashVideoChips";
import { OfficialVideoCutIn } from "@/components/globe/OfficialVideoCutIn";
import type { OfficialVideo } from "@/lib/officialVideo/officialVideo";
import { useFlashVideoPool } from "@/hooks/useFlashVideoPool";
import { pickVideosForFlash } from "@/lib/news/flashVideoMatch";
import { IncidentMiniMap } from "@/components/globe/IncidentMiniMap";
import { useTr } from "@/hooks/useTr";
import { EventScenarioBoard } from "@/components/globe/EventScenarioBoard";
import { UserIndexScrapButton, UserIndexSurface } from "@/components/index/UserIndexSurface";
import { EventShareBar } from "@/components/globe/EventShareBar";
import { CaseComments } from "@/components/CaseComments";
import { useVerdictFlips } from "@/components/globe/hooks/useVerdictFlips";
import { DossierSignalCard } from "@/components/globe/DossierSignalCard";
import { CrossVerifyBadges, DossierCrossVerify } from "@/components/globe/DossierCrossVerify";
import { IntelEscalationBadge } from "@/components/globe/IntelEscalationBadge";
import { assessEscalation, intelSignalsFromCrossAxes } from "@/lib/intel/escalationAssessment";
import { useCrossSensors } from "@/components/globe/hooks/useCrossSensors";
import { buildCrossVerify } from "@/lib/dossierCrossVerify";
import { buildRussiaOsintBlock } from "@/lib/russiaOsint";
import { capexContextFor } from "@/lib/capexContext";
import { CapexContextRow } from "@/components/CapexContextRow";
import { loadStockTickers } from "@/lib/stockTickersClient";
import type { StockTickerItem } from "@/lib/stockTickers";
import { focusBreakingMarket } from "@/lib/breakingMarketFocus";
import { dossierEventText } from "@/lib/dossierContext";
import { RussiaOsintSection } from "@/components/globe/RussiaOsintSection";
import { DossierContextSection } from "@/components/globe/DossierContextSection";
import { DossierFlashBrief } from "@/components/globe/DossierFlashBrief";
import { AchHypothesisMatrix } from "@/components/globe/AchHypothesisMatrix";
import { achSignalsFromAxes, buildAchHypothesisMatrix } from "@/lib/achHypothesisMatrix";
import { alliedNuclearEvidenceRows } from "@/lib/alliedNuclear";
import { dossierDepthFor } from "@/lib/dossier/depth";
import { DossierTimeline } from "@/components/globe/DossierTimeline";
import { SourceLineageBlock } from "@/components/globe/SourceLineageBlock";
import { PhysicalCorroboration } from "@/components/globe/PhysicalCorroboration";
import {
  ClaimConclusionBlock,
  ClaimMatrixTable,
  ClaimNextChecks,
  ClaimTargetBand,
  useClaimMatrix,
} from "@/components/globe/DossierClaimMatrix";
import { DossierFurtherReading, readingQuery } from "@/components/globe/DossierFurtherReading";
import { useIodaOutages } from "@/components/globe/hooks/useIodaOutages";
import { buildDossierSignals, countryIso2AtPoint } from "@/lib/dossierSignals";
import { airspaceClosureHits } from "@/lib/airspaceClosure";
import { needsNonCoordSignalSources, nonCoordCountryIso2s, nonCoordPrimarySignals } from "@/lib/dossier/nonCoordEvidence";
import { NO_DATA_OFFICIAL_LINE } from "@/lib/dossierClaims";
import { buildSatelliteSnapshots, probeGibsDataPresent, satelliteLimits } from "@/lib/satelliteSnapshot";
import { BRAND_NAME } from "@/lib/brand";
import { emitParchmentPageTurnSound } from "@/components/SoundEffectsBridge";
import { OfficialRecordA4Button } from "@/components/globe/OfficialRecordA4Button";
import { PrimaryRecordBadge } from "@/components/ui/PrimaryRecordBadge";
import { classifyPrimaryRecordUrl } from "@/lib/primaryRecordSource";
import { stripRawUrls } from "@/lib/parchmentText";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { openThinkTankReader } from "@/lib/thinkTankReaderStore";
import { EventReplayScrubber } from "@/components/globe/EventReplayScrubber";
import { DossierSingleSourceBrief } from "@/components/globe/DossierSingleSourceBrief";
import { assessSingleSourceMode } from "@/lib/dossier/singleSourceMode";
import { RelatedBreakingNews } from "@/components/globe/RelatedBreakingNews";
import { EvidenceBreakdown } from "@/components/globe/EvidenceBreakdown";
import { anchorFromStackItem } from "@/lib/relatedBreakingNews";
import { buildEvidenceBreakdown } from "@/lib/crossCheck/evidenceBreakdown";

/**
 * 양피지 사건 파일 — 한 사건의 근거를 한 장에 놓는다.
 *
 * 카니우 공개 검증 카드(`conflict-view/card-sample/card.html`)의 에디토리얼 레이아웃을 그대로 옮긴다.
 * 위에서부터: 마스트헤드 → 분류·지역·날짜 → 큰 세리프 제목 → 좌표·시각 한 줄 → 얇은 구분선
 * → 검증 대상 주장 → 01~06 쟁점 표 → 같은 날의 확인 순서 → 다음 확인 지점 → 근거 결론
 * → 당사자 의중·동향 → 연관 사건 → 연관 공식 문서 → 번호 출처 각주(①②③).
 *
 * 무거운 둥근 상자·이중 테두리를 쓰지 않는다. 칸은 얇은 가로선(`#DDD4C3`·`#E8E0D1`)과
 * 넉넉한 여백으로만 나누고, 사진·지도·주변 신호는 본문 리듬을 끊지 않도록 오른쪽 보조 칸에 둔다.
 * 없는 문서·사진·시각은 비워 두고 "아직 없음"이라고 적는다.
 * 값은 `lib/dossier/build`가 만들고, 이 파일은 종이 위에 놓기만 한다.
 */

const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";
const PAPER = "#F5EFE4";
const ALERT_INK = "#8E2A20";

const STATUS_INK: Record<DossierStatus, { fg: string }> = {
  confirmed: { fg: FLASH_VERDICT_INK.confirmed.dot },
  likely: { fg: FLASH_VERDICT_INK.likely.dot },
  nodata: { fg: FLASH_VERDICT_INK.nodata.dot },
  conflict: { fg: "#B8443A" },
};

/** 각주 번호 — ①…⑳, 넘으면 (21) 꼴로 떨어진다 */
const CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳".split("");
function circled(n: number): string {
  return CIRCLED[n - 1] ?? `(${n})`;
}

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
  /** 대시보드가 들고 있는 사건 전체 — 연관 사건을 전선·지명·당사자로 넓게 찾을 때 쓴다 */
  pool?: readonly StackItem[];
  onSelect?: (id: string) => void;
  onClose: () => void;
  /** 수신함(목록)으로 돌아가기 — 있으면 머리말 왼쪽에 「← 목록」 버튼이 붙는다 */
  onBack?: () => void;
  /** 화면을 가득 채우는 브리핑 모드 — 넓은 2단, 큰 사진·사건 지도 */
  wide?: boolean;
  /**
   * 옆으로 연 창(화면 오른쪽 일부, components/globe/DossierSideFrame) — 창이 좁으니 2단을 접고 한 줄로 쌓는다.
   * 화면 너비 기준 lg 2단은 창 너비를 모르기 때문에, 좁은 창에서 본문 칸이 너무 좁아진다.
   */
  stacked?: boolean;
  /** 폰: 창을 접고 지도를 보여 준다 */
  onMinimize?: () => void;
  onGoToLocation?: () => void;
  /** 국책투자 「대표 거점 이동」 — 있으면 그 좌표로 지구본을 옮긴다 */
  onGoToPoint?: (lat: number, lng: number) => void;
  /** 머리말 오른쪽의 이전/다음 사건 */
  nav?: { index: number; total: number; onPrev: () => void; onNext: () => void } | null;
  /**
   * 「매일 아침 브리핑 메일로 받기」 — 지금 화면 위에서 신청 창을 연다.
   * 없으면(독립 경로) 예전처럼 랜딩의 신청 자리(/landing#email-signup)로 보낸다.
   * 사건 파일은 지구본 위에 떠 있으므로, 링크로 나가면 보던 자리를 잃는다.
   */
  onOpenBriefingSignup?: () => void;
  /** 이 사건에 붙는 확인된 공식 공개(DVIDS) 영상 — 본문 맨 위에서 바로 재생한다 */
  officialVideos?: readonly OfficialVideo[];
};

function utcStamp(at: number | null | undefined, en = false): string {
  if (at == null || !Number.isFinite(at)) return en ? "time unknown" : "시각 없음";
  return `${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function shortStamp(at: number | null | undefined): string {
  if (at == null || !Number.isFinite(at)) return "";
  return new Date(at).toISOString().slice(5, 16).replace("T", " ");
}

function dayStamp(at: number | null | undefined): string {
  if (at == null || !Number.isFinite(at)) return "";
  return new Date(at).toISOString().slice(0, 10);
}

function ago(at: number, now: number, en: boolean): string {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return en ? "just now" : "방금";
  if (m < 60) return en ? `${m}m ago` : `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 48) return en ? `${h}h ago` : `${h}시간 전`;
  return en ? `${Math.round(h / 24)}d ago` : `${Math.round(h / 24)}일 전`;
}

/** 카드의 오른쪽 위 작은 버튼 — 상자 없이 글자만 */
function IconButton({
  label,
  onClick,
  children,
  disabled,
  className = "",
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`flex h-11 min-w-11 items-center justify-center px-1 font-mono text-micro leading-none disabled:opacity-30 sm:h-6 sm:min-w-6 ${className}`}
      style={{ color: MUTED }}
    >
      {children}
    </button>
  );
}

function StatusChip({ status, label, hint }: { status: DossierStatus; label: string; hint?: string }) {
  const s = STATUS_INK[status];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 font-mono text-micro font-semibold leading-snug"
      style={{ color: s.fg }}
      data-dossier-status={status}
      title={hint}
    >
      <span aria-hidden className="h-[7px] w-[7px]" style={{ background: s.fg }} />
      {label}
    </span>
  );
}

function VaultDocLink({ doc, en }: { doc: DossierDocRow; en: boolean }) {
  const fallback = doc.kindLabel === "PDF" ? (en ? "Open PDF ↗" : "PDF 열기 ↗") : en ? "Open original ↗" : "원문 열기 ↗";
  return (
    <div className="mt-1 flex flex-wrap items-baseline gap-x-3" data-dossier-doc-link>
      <a
        href={doc.href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-micro font-semibold underline decoration-1 underline-offset-2"
        style={{ color: INK }}
      >
        {doc.linkLabel ?? fallback}
      </a>
      {doc.pdfHref ? (
        <a
          href={doc.pdfHref}
          target="_blank"
          rel="noopener noreferrer"
          className="text-micro font-semibold underline decoration-1 underline-offset-2"
          style={{ color: MUTED }}
        >
          {en ? "PDF ↗" : "PDF 열기 ↗"}
        </a>
      ) : null}
      {doc.linkNote ? (
        <p className="w-full text-micro leading-snug" style={{ color: FAINT }}>
          {doc.linkNote}
        </p>
      ) : null}
    </div>
  );
}

function VaultDocList({
  rows,
  en,
  openInReader = false,
  primaryRecord = false,
}: {
  rows: readonly (DossierDocRow & { supports?: string | null })[];
  en: boolean;
  /** 싱크탱크·연구 묶음이면 제목을 누를 때 앱 안 양피지 리더로 본문을 연다 */
  openInReader?: boolean;
  /** 「1차 발표 — 정부·군·국제기구」 묶음이면 공식 원문 호스트에만 스탬프를 단다 */
  primaryRecord?: boolean;
}) {
  return (
    <ul>
      {rows.map((doc) => {
        const primaryMatch = primaryRecord ? classifyPrimaryRecordUrl(doc.href) : null;
        return (
        <li key={doc.id} className="border-b py-2 first:pt-0" style={{ borderColor: RULE_ROW }} data-dossier-doc>
          <p className="font-mono text-micro tabular-nums leading-snug" style={{ color: FAINT }}>
            {[doc.issuer, doc.date, doc.kindLabel].filter(Boolean).join(" · ")}
          </p>
          {primaryMatch ? (
            <PrimaryRecordBadge
              en={en}
              issuer={doc.issuer}
              href={doc.href}
              tone="parchment"
              size="sm"
              authority={primaryMatch.authority}
              className="mt-1"
            />
          ) : null}
          {openInReader ? (
            <button
              type="button"
              onClick={() =>
                openThinkTankReader({
                  title: doc.title,
                  url: doc.href,
                  org: doc.issuer,
                  publishedAt: doc.date,
                  summary: doc.summaryExcerpt ?? null,
                })
              }
              className="mt-0.5 block w-full text-left text-meta font-semibold leading-snug hover:underline"
              style={{ color: INK }}
              aria-label={en ? `Read in the parchment reader: ${doc.title}` : `양피지 리더로 읽기: ${doc.title}`}
              data-dossier-doc-reader
            >
              {doc.title}
            </button>
          ) : (
            <p className="mt-0.5 text-meta font-semibold leading-snug" style={{ color: INK }}>
              {doc.title}
            </p>
          )}
          {doc.note ? (
            <p className="mt-0.5 text-micro leading-snug" style={{ color: MUTED }}>
              {doc.note}
            </p>
          ) : null}
          {/* 이 근거가 보고서의 어느 판단에 붙었는지 — 대조표 행에서 찾은 것만 적는다 */}
          {doc.supports ? (
            <p className="mt-0.5 text-micro leading-snug" style={{ color: MUTED }} data-dossier-evidence-supports>
              <span className="font-semibold">{en ? "Supports" : "뒷받침"}</span>
              {" → "}
              {doc.supports}
            </p>
          ) : null}
          {/* 발행처가 준 초록 — 외부로 나가기 전에 종이 위에서 먼저 읽힌다 */}
          {doc.summaryExcerpt ? (
            <p
              className="mt-1 border-l-2 pl-2 text-micro leading-relaxed"
              style={{ borderColor: RULE, color: BODY }}
              data-dossier-doc-summary
            >
              {doc.summaryExcerpt}
            </p>
          ) : null}
          <VaultDocLink doc={doc} en={en} />
        </li>
        );
      })}
    </ul>
  );
}

function EmptyVault({
  en,
  title,
  note,
  showNoDataLine = true,
}: {
  en: boolean;
  title: string;
  note: string;
  /** 공식 문서 칸이 아닐 때(생크탱크 등)는 "현재 수집된 공식 자료 없음" 줄을 빼고 그 묶음 사정만 적는다 */
  showNoDataLine?: boolean;
}) {
  return (
    <div className="border-y py-3" style={{ borderColor: RULE }} data-dossier-vault-empty>
      <p className="text-meta font-semibold" style={{ color: INK }}>
        {title}
      </p>
      {/* 자료 0건 칸은 숨기지 않는다 — 이 줄이 그 자리를 지킨다 */}
      {showNoDataLine ? (
        <p className="mt-1 text-micro font-semibold" lang={en ? "en" : "ko"} style={{ color: MUTED }}>
          {en ? NO_DATA_OFFICIAL_LINE.en : NO_DATA_OFFICIAL_LINE.ko}
        </p>
      ) : null}
      <p className="mt-1 text-micro leading-relaxed" style={{ color: FAINT }}>
        {note}
      </p>
      <p className="mt-1 text-micro" style={{ color: FAINT }}>
        {en ? "We do not show a document we have not received." : "받아 두지 않은 문서를 있는 것처럼 보여 주지 않습니다."}
      </p>
    </div>
  );
}

/**
 * 하단 「연관 근거」 한 묶음.
 * 기본은 펼쳐 둔다 — 근거는 접어 두면 없다. 10건이 넘으면 「더 보기」로 나누고,
 * 빈 묶음은 지우지 않고 그 자리에서 “없다”고 적는다.
 */
function EvidenceGroupBlock({ group, en }: { group: EvidenceGroup; en: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const label = en ? EVIDENCE_TIER_LABEL[group.tier].en : EVIDENCE_TIER_LABEL[group.tier].ko;
  const hiddenCount = Math.max(0, group.total - EVIDENCE_PAGE_SIZE);
  const shown = expanded ? group.rows : group.rows.slice(0, EVIDENCE_PAGE_SIZE);
  const emptyTitle =
    group.tier === "primary"
      ? en
        ? "No first-party announcement matched"
        : "1차 발표 없음"
      : group.tier === "press"
        ? en
          ? "No matching press coverage"
          : "같은 사건 보도 없음"
        : en
          ? "No think-tank analysis matched"
          : "싱크탱크 분석 없음";
  const emptyNote =
    group.tier === "primary"
      ? en
        ? "None of the government, military or international-body documents we hold matches this event."
        : "받아 둔 정부·군·국제기구 문서 중 이 사건과 맞는 것이 없습니다."
      : group.tier === "press"
        ? en
          ? "No article within 72 hours was tied to this event. We do not attach an unrelated one."
          : "72시간 안에서 이 사건으로 묶인 기사가 없습니다. 다른 사건 기사를 붙이지 않습니다."
        : en
          ? "None of the think-tank pieces we collect matches this event yet."
          : "받아 둔 싱크탱크 분석 글 중 이 사건과 맞는 것이 아직 없습니다.";

  return (
    <div className="mt-3" data-dossier-evidence-group={group.tier}>
      <div className="flex items-baseline justify-between gap-2 border-b pb-1" style={{ borderColor: RULE_ROW }}>
        <h4 className="min-w-0 font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: INK }}>
          {label}
        </h4>
        <span className="shrink-0 font-mono text-micro tabular-nums" style={{ color: FAINT }}>
          {group.total}
        </span>
      </div>
      {group.rows.length === 0 ? (
        <EmptyVault
          en={en}
          title={emptyTitle}
          note={emptyNote}
          showNoDataLine={group.tier !== "research"}
        />
      ) : (
        <VaultDocList rows={shown} en={en} openInReader={group.tier === "research"} primaryRecord={group.tier === "primary"} />
      )}
      {hiddenCount > 0 ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-1 border px-2 py-0.5 text-micro font-semibold"
          style={{ borderColor: RULE, color: INK }}
        >
          {expanded
            ? en
              ? "Show less"
              : "접기"
            : en
              ? `Show ${hiddenCount} more`
              : `더 보기 ${hiddenCount}건`}
        </button>
      ) : null}
    </div>
  );
}

function RowPreview({ row, en }: { row: DossierRow; en: boolean }) {
  const p = row.preview;
  return (
    <div className="mt-1 border-l-2 pl-2.5" style={{ borderColor: RULE }} data-dossier-preview>
      <p className="font-mono text-micro tabular-nums leading-snug" style={{ color: FAINT }}>
        {p.outlet}
        {p.at != null ? ` · ${shortStamp(p.at)}` : ""}
      </p>
      <p className="mt-0.5 text-micro font-semibold leading-snug" style={{ color: INK }}>
        {p.title ?? row.claim}
      </p>
      {p.excerpt ? (
        <p className="mt-0.5 line-clamp-3 text-micro leading-relaxed" style={{ color: BODY }}>
          {p.excerpt}
        </p>
      ) : (
        <p className="mt-0.5 text-micro" style={{ color: FAINT }}>
          {en ? "No headline or excerpt received yet. Open the original." : "제목·발췌는 아직 받아오지 않았습니다. 원문에서 확인하세요."}
        </p>
      )}
      <p className="mt-1 text-micro" style={{ color: FAINT }}>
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
 * 그대로 적고, 10m 확대는 Copernicus Browser로 넘긴다.
 * GIBS는 아직 장면이 없는 날(보통 당일 UTC)에게도 200 OK로 전부 검은 JPEG를 준다 —
 * HEAD로 `Data-Present` 헤더를 먼저 보고, 없으면 검은 타일 대신 「위성 사진 아직 미수신」을 남긴다.
 * 그 밖에 그 날 장면이 없거나 막히면 깨진 아이콘 대신 "이 날짜 영상이 없습니다"를 남긴다 —
 * 없는 것을 있는 듯 그리지 않는다. 좌표가 없거나 시각을 읽을 수 없는 사건은 이 칸 자체를 열지 않는다.
 */
function SatelliteBeforeAfter({ item, en }: { item: StackItem; en: boolean }) {
  const snap = useMemo(
    () => buildSatelliteSnapshots({ lat: item.lat, lng: item.lng, occurredAt: item.at }),
    [item.lat, item.lng, item.at],
  );
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  // "checking" = Data-Present 확인 중 · "present" = 장면 있음 · "missing" = 아직 미수신
  const [availability, setAvailability] = useState<Record<string, "checking" | "present" | "missing">>({});
  const probeOk = snap.ok && snap.dailyTrueColorAvailable;
  const beforeUrl = snap.ok ? snap.beforeUrl : "";
  const afterUrl = snap.ok ? snap.afterUrl : "";

  useEffect(() => {
    if (!probeOk) return undefined;
    const ac = new AbortController();
    setAvailability({});
    setFailed({});
    const entries: Array<[string, string]> = [
      ["before", beforeUrl],
      ["after", afterUrl],
    ];
    for (const [key, url] of entries) {
      probeGibsDataPresent(url, { signal: ac.signal }).then((present) => {
        if (ac.signal.aborted) return;
        setAvailability((cur) => ({ ...cur, [key]: present === false ? "missing" : "present" }));
      });
    }
    return () => ac.abort();
  }, [probeOk, beforeUrl, afterUrl]);

  if (!snap.ok) return null;

  const frames = [
    { key: "before", label: en ? "Before" : "전", date: snap.beforeDate, url: snap.beforeUrl },
    { key: "after", label: en ? "After" : "후", date: snap.afterDate, url: snap.afterUrl },
  ];

  return (
    <section aria-label={en ? "Satellite view, before and after" : "위성 관측 (전 / 후 비교)"} data-dossier-satellite>
      <div className="flex items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: RULE }}>
        <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
          {en ? "Satellite · before / after" : "위성 관측 · 전 / 후"}
        </h3>
        <span className="font-mono text-micro" style={{ color: FAINT }}>
          {en ? "250–500 m" : "250–500m"}
        </span>
      </div>

      {snap.dailyTrueColorAvailable ? (
        <div className="mt-2 grid grid-cols-2 gap-3">
          {frames.map((frame) => {
            const state = availability[frame.key] ?? "checking";
            return (
              <figure key={frame.key}>
                <div className="overflow-hidden" style={{ background: "#E4DACA" }}>
                  {failed[frame.key] ? (
                    <div className="flex aspect-square items-center justify-center px-2" data-dossier-satellite-missing>
                      <span className="text-center text-micro leading-snug" style={{ color: MUTED }}>
                        {en ? "No image for this day." : "이 날짜 영상이 없습니다."}
                      </span>
                    </div>
                  ) : state === "missing" ? (
                    <div
                      className="flex aspect-square flex-col items-center justify-center gap-1 px-3"
                      data-dossier-satellite-pending
                    >
                      <span className="text-center text-micro font-semibold leading-snug" style={{ color: BODY }}>
                        {en ? "Satellite image not received yet" : "위성 사진 아직 미수신"}
                      </span>
                      <span className="text-center text-micro leading-snug" style={{ color: MUTED }}>
                        {en
                          ? "NASA GIBS has not posted this day's scene yet."
                          : "NASA GIBS에 이 날짜 장면이 아직 올라오지 않았습니다."}
                      </span>
                    </div>
                  ) : state === "present" ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={frame.url}
                      alt={en ? `${frame.label} satellite image, ${frame.date}` : `${frame.label} 위성 영상 ${frame.date}`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => setFailed((cur) => ({ ...cur, [frame.key]: true }))}
                      className="aspect-square w-full object-contain"
                    />
                  ) : (
                    <div className="aspect-square w-full" data-dossier-satellite-checking aria-hidden />
                  )}
                </div>
                <figcaption className="mt-1 font-mono text-micro tabular-nums" style={{ color: FAINT }}>
                  <span className="font-semibold" style={{ color: INK }}>
                    {frame.label}
                  </span>
                  {` · ${frame.date}`}
                  {state === "missing" ? (en ? " · not yet received" : " · 아직 미수신") : ""}
                </figcaption>
              </figure>
            );
          })}
        </div>
      ) : (
        <p className="mt-1.5 border-y py-1.5 text-micro leading-relaxed" style={{ borderColor: RULE, color: MUTED }}>
          {en
            ? "Daily true-colour imagery starts in 2000. This event predates it."
            : "일별 트루컬러 영상은 2000년부터 있습니다. 이 사건은 그보다 앞섭니다."}
        </p>
      )}

      <p className="mt-1.5 text-micro leading-relaxed" style={{ color: FAINT }}>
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
        <span style={{ color: FAINT }}>
          {en ? "high resolution, checked by hand, not a verdict" : "고해상도 직접 확인용 · 판정 아님"}
        </span>
      </p>
      <p className="mt-0.5 text-micro leading-relaxed" style={{ color: FAINT }}>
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
  pool = [],
  onSelect,
  onClose,
  onBack,
  wide = false,
  stacked = false,
  onMinimize,
  onGoToLocation,
  onGoToPoint,
  nav = null,
  onOpenBriefingSignup,
  officialVideos = [],
}: ParchmentDossierProps) {
  /** 판정 이름·설명·색은 한 곳(flashVerdict)만 따른다 */
  const lang: "ko" | "en" = en ? "en" : "ko";
  const [now, setNow] = useState(() => Date.now());
  /**
   * 창이 뜨는 순간 — 종이 한 장 넘기는 소리.
   * 지도가 먼저 날아가 착지한 뒤(hooks/useFlyThenOpen) 이 창이 마운트되므로, 바람이 끝나고
   * 종이가 펼쳐지는 순서가 저절로 맞는다. 사건을 넘겨 보면(key 변경) 새 장마다 한 번.
   */
  useEffect(() => {
    emitParchmentPageTurnSound();
  }, []);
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
  const physicalItems = useMemo(() => [item], [item]);
  const physical = useFlashPhysical(physicalItems);
  const verdict = useMemo(() => flashVerdictFor(item, newsPool, docs, physical), [item, newsPool, docs, physical]);
  /**
   * 국책·전략 투자 속보의 동일 산업군 참고 상장사·대표 거점.
   * 양피지 사건 파일에서 관련 기업 칩과 실존 거점 이동을 한 줄로 보여 준다(투자 권유 아님).
   */
  const capexCtx = useMemo(() => {
    const body = [item.detail, item.detailEn, item.liveua?.bodyKo, item.liveua?.body, item.title, item.titleEn]
      .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
      .join(" ")
      .trim();
    const primary = (item.title || "").trim();
    const secondary = (item.titleEn || "").trim();
    return (
      (primary ? capexContextFor(primary, body || null) : null) ??
      (secondary && secondary !== primary ? capexContextFor(secondary, body || null) : null)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, item.title, item.titleEn, item.detail, item.detailEn, item.liveua?.bodyKo, item.liveua?.body]);
  const [capexTickers, setCapexTickers] = useState<StockTickerItem[] | null>(null);
  useEffect(() => {
    if (!capexCtx) return undefined;
    let cancelled = false;
    loadStockTickers()
      .then((snapshot) => {
        if (!cancelled) setCapexTickers(snapshot.tickers);
      })
      .catch(() => {
        // 시세를 못 받아도 심볼·이름 칩은 그대로 보인다
      });
    return () => {
      cancelled = true;
    };
  }, [capexCtx]);
  // 판정 변경 — 이 사건의 마지막으로 본 판정과 달라졌을 때만 머리말에 배지가 붙는다
  const flips = useVerdictFlips([{ id: item.id, verdict: verdict.info.verdict }]);
  const flip = flips.get(item.id) ?? null;
  // 주변 신호는 여기서 한 번만 계산해 신호 칸과 쟁점 표가 같이 쓴다
  const outages = useIodaOutages();
  const signals = useMemo(
    () => buildDossierSignals({ item, fires, navarea, outages, countries, lang }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, item.lat, item.lng, item.at, fires, navarea, outages, countries, lang],
  );
  // 모달 안 «관련 속보» — 이미 받아 둔 뉴스 풀에서 이 사건과 겹치는 기사만 규칙으로 고른다
  const relatedAnchor = useMemo(() => anchorFromStackItem(item), [item]);
  // «교차근거 뜯어보기» — 판정 번들의 출처 기사 목록을 규칙으로 풀어 놓는다
  const evidenceBreakdown = useMemo(
    () =>
      buildEvidenceBreakdown({
        anchorTitle: item.titleEn?.trim() || item.title,
        anchorTitleKo: item.title,
        anchorDetail: item.detailEn || item.detail,
        info: verdict.info,
        articles: verdict.articles,
        en,
      }),
    [item, verdict, en],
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
  // 하단 연관 근거 — 받아 둔 공식 문서·자동 수집 문서·같은 사건 보도·싱크탱크 분석을 한 목록으로 편다.
  // 계산과 매칭은 이미 있는 문(flashVerdictFor·polledDocsForFlash·analysisForFlash)을 그대로 쓴다.
  const polled = usePolledOfficialDocs();
  const analysisItems = useAnalysisItems();
  const polledMatches = useMemo(
    () =>
      polledDocsForFlash(verdict.text, item.at, polled, {
        excludeUrls: new Set(verdict.docs.map((d) => d.sourceUrl)),
      }),
    [verdict.text, item.at, polled, verdict.docs],
  );
  // 단신이면 6칸 검증표를 열지 않는다 — 표를 채우려고 없는 근거를 끌어오지 않는다.
  // 갈래는 `lib/dossier/depth`가 정하고, 화면은 그 결과만 따른다.
  const depth = useMemo(
    () =>
      dossierDepthFor({
        item,
        verdict: verdict.info,
        officialDocs: verdict.docs,
        collectedDocs: polledMatches.filter((m) => m.doc.weight !== "remarks").length,
        signals,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, item.title, item.detail, item.liveua?.bodyKo, item.liveua?.body, verdict.info, verdict.docs, polledMatches, signals],
  );
  const isFlash = depth.depth === "flash";
  const hasPoint = Number.isFinite(item.lat) && Number.isFinite(item.lng);
  const claim = useClaimMatrix({ en, item, verdict, signals, enabled: !isFlash });
  // 교차검증 센서 — 발언·현장 엇박자, 공습 대 위성 열점, 해상 네 축.
  // 단신에는 열지 않는다. 다만 좌표 없는 제재·거시·사이버·에너지 단신은
  // 이미 받아 둔 1차 신호(BGP·전력·공시·중앙은행)와 맞춰 근거 목록에 올린다(판정은 바꾸지 않는다).
  const nonCoordSignalCheck = !hasPoint && needsNonCoordSignalSources(verdict.text);
  const { sensors: crossSensors, loading: crossLoading } = useCrossSensors({
    item,
    enabled: !isFlash || nonCoordSignalCheck,
  });
  // 좌표 없는 사건은 사건 글이 가리킨 나라 코드를 읽는다. 전력·BGP·공시·정책 매칭에 쓴다.
  const nonCoordIso2s = useMemo(
    () => (hasPoint ? [] : nonCoordCountryIso2s(verdict.text)),
    [hasPoint, verdict.text],
  );
  // 사건 나라 — 좌표가 있으면 사건 좌표가 속한 나라, 없으면 글에 이름으로 나온 나라. 모르면 미확인으로 남긴다.
  const eventCountry = useMemo(() => {
    if (countries && countries.length > 0 && Number.isFinite(item.lat) && Number.isFinite(item.lng)) {
      return countryIso2AtPoint(item.lat, item.lng, countries);
    }
    if (hasPoint || nonCoordIso2s.length === 0) return null;
    const iso2 = nonCoordIso2s[0]!;
    let name = iso2;
    try {
      name = new Intl.DisplayNames(["en"], { type: "region" }).of(iso2) ?? iso2;
    } catch {
      name = iso2;
    }
    return { iso2, name, nameLong: name };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countries, item.lat, item.lng, hasPoint, nonCoordIso2s]);
  const countriesKnown = hasPoint && eventCountry != null;
  const crossVerify = useMemo(
    () =>
      isFlash
        ? null
        : buildCrossVerify({
            item,
            signals,
            countriesKnown,
            gpsJam: crossSensors.gps,
            notam: crossSensors.notam,
            ukmto: crossSensors.ukmto,
            ais: crossSensors.ais,
            market: { freight: crossSensors.freight, stocks: crossSensors.stocks, warRisk: crossSensors.warRisk },
            quakes: crossSensors.quakes,
            aircraft,
            emergencyAircraft: crossSensors.emergency,
            energyAnomalies: crossSensors.energyAnomalies,
            exercises: crossSensors.exercises,
            powerGrid: crossSensors.powerGrid,
            bgpRouting: crossSensors.bgpRouting,
            filings: {
              sec: crossSensors.secFilings,
              dsca: crossSensors.dscaFms,
              centralBank: crossSensors.centralBank,
              euGas: crossSensors.euGas,
            },
            countryIso2: eventCountry?.iso2 ?? null,
            countryIso2s: hasPoint ? undefined : nonCoordIso2s,
            countryName: eventCountry?.nameLong ?? eventCountry?.name ?? null,
            lang,
          }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isFlash, item.id, item.title, item.detail, item.liveua?.bodyKo, item.liveua?.body, signals, eventCountry, nonCoordIso2s, hasPoint, countriesKnown, crossSensors, aircraft, lang],
  );
  // 좌표 없는 사건의 비좌표 1차 신호 — 이미 받아 둔 자료 중 시간창·나라·사안이 맞는 것만 근거 줄로 만든다.
  const airspaceClosures = useMemo(
    () =>
      airspaceClosureHits(
        newsPool.map((n) => ({ id: n.id, title: n.title, source: n.source, link: n.link, pubDate: n.pubDate, summary: n.summary })),
        Number.isFinite(item.at) ? item.at + 24 * 3_600_000 : Date.now(),
        48,
      ),
    [newsPool, item.at],
  );
  const nonCoordSignals = useMemo(
    () =>
      nonCoordPrimarySignals({
        item,
        text: verdict.text,
        en,
        powerGrid: crossSensors.powerGrid,
        bgpRouting: crossSensors.bgpRouting,
        secFilings: crossSensors.secFilings,
        dscaFms: crossSensors.dscaFms,
        centralBank: crossSensors.centralBank,
        euGas: crossSensors.euGas,
        easaCzib: crossSensors.easaCzib,
        airspaceClosures,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      item.id,
      item.at,
      item.title,
      item.detail,
      item.liveua?.bodyKo,
      item.liveua?.body,
      item.place,
      item.lat,
      item.lng,
      verdict.text,
      en,
      crossSensors.powerGrid,
      crossSensors.bgpRouting,
      crossSensors.secFilings,
      crossSensors.dscaFms,
      crossSensors.centralBank,
      crossSensors.euGas,
      crossSensors.easaCzib,
      airspaceClosures,
    ],
  );
  // 러시아 특화 교차감시 — 거점·그림자 유조선단·발트 사보타주·GPS 스푸핑·천층 진동·사이버·아프리카·전시경제·북극·ASAT.
  // 러시아 권역·주제가 아니면 null이고 칸을 열지 않는다.
  const russiaOsint = useMemo(
    () =>
      isFlash
        ? null
        : buildRussiaOsintBlock({
            text: dossierEventText(item),
            lat: Number.isFinite(item.lat) ? item.lat : null,
            lng: Number.isFinite(item.lng) ? item.lng : null,
            lang,
            heat: signals.heat,
            firesLoaded: signals.loaded.fires,
            gpsJam: crossSensors.gps,
            aircraft,
            quakes: crossSensors.quakes,
            ais: crossSensors.ais,
          }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isFlash, item.id, item.title, item.detail, item.liveua?.bodyKo, item.liveua?.body, item.lat, item.lng, lang, signals, crossSensors, aircraft],
  );
  /**
   * 2축 등급 — 확전 계단과 동시 점등. 사건 파일에서 실제로 확인된 축만 분모에 넣는다.
   * 단신은 센서를 열지 않으므로 보도 1축만 확인된 것으로 남는다.
   */
  const escalation = useMemo(
    () =>
      assessEscalation({
        title: [item.title, item.titleEn].filter(Boolean).join(" "),
        body: [item.detail, item.detailEn, item.liveua?.bodyKo, item.liveua?.body].filter(Boolean).join(" "),
        signals: crossVerify ? intelSignalsFromCrossAxes(crossVerify.blocks.flatMap((block) => block.axes)) : null,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, item.title, item.titleEn, item.detail, item.detailEn, item.liveua?.bodyKo, item.liveua?.body, crossVerify],
  );
  /**
   * CIA ACH 3가설 대조 — 추가 LLM·유료 API 없이 사건 글과 이미 받아 둔 교차검증 축, 확인 상태로 만든다.
   * 단신이면 교차검증 축이 없어 글과 확인 상태만으로 만든다. 빠진 축은 미확인으로 남는다.
   */
  const achMatrix = useMemo(
    () =>
      buildAchHypothesisMatrix({
        text: [
          item.title,
          item.titleEn,
          item.detail,
          item.detailEn,
          item.liveua?.bodyKo,
          item.liveua?.body,
          item.place,
        ]
          .filter(Boolean)
          .join(" "),
        verdict: verdict.info.verdict,
        independentCount: verdict.info.independentCount,
        signals: achSignalsFromAxes(crossVerify?.blocks),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      item.id,
      item.title,
      item.titleEn,
      item.detail,
      item.detailEn,
      item.liveua?.bodyKo,
      item.liveua?.body,
      item.place,
      crossVerify,
      verdict.info.verdict,
      verdict.info.independentCount,
    ],
  );
  const analysisMatches = useMemo(
    () => analysisForFlash(verdict.text, item.at, analysisItems),
    [verdict.text, item.at, analysisItems],
  );
  const alliedNuclearText = useMemo(
    () =>
      [
        item.title,
        item.titleEn,
        item.detail,
        item.detailEn,
        item.liveua?.bodyKo,
        item.liveua?.body,
        eventCountry?.name,
        eventCountry?.nameLong,
      ]
        .filter(Boolean)
        .join(" "),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, item.title, item.titleEn, item.detail, item.detailEn, item.liveua?.bodyKo, item.liveua?.body, eventCountry],
  );
  const alliedNuclearRows = useMemo(
    () => alliedNuclearEvidenceRows(alliedNuclearText, en, 6),
    [alliedNuclearText, en],
  );
  const evidence = useMemo(
    () =>
      buildDossierEvidence({
        vault,
        articles: verdict.articles,
        rows,
        polledDocs: polledMatches,
        analyses: analysisMatches,
        extraResearch: alliedNuclearRows,
        primarySignals: nonCoordSignals,
        en,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, vault, verdict.articles, rows, polledMatches, analysisMatches, alliedNuclearRows, nonCoordSignals, en],
  );
  /**
   * 단독 보도 1건짜리 속보인가 — 교차 보도 매체와 공식 원문을 합쳐 1건 이하이면
   * 빈 카니우 보고서 틀을 씌우지 않고 슬림 「단신 뷰」로 축소한다(2026-12-23).
   * 후속 보도나 공식 원문이 붙는 순간 자동으로 풀 보고서로 승격된다.
   */
  const singleSource = useMemo(
    () =>
      assessSingleSourceMode({
        ownOutlet: stackSourceName(item),
        articles: verdict.articles,
        officialDocs: verdict.docs,
        polledDocs: polledMatches,
        extraOfficialDocs: nonCoordSignals.map((row) => row.href),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, item.source, item.sourceLabel, verdict.articles, verdict.docs, polledMatches, nonCoordSignals],
  );
  const isSingleSourceFlash = singleSource.isSingleSourceFlash;

  const [openRow, setOpenRow] = useState<string | null>(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  // 외부 이미지가 막히면(핫링크 차단·404) 사진 칸을 접는다 — 깨진 아이콘을 남기지 않는다.
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);

  const ownPhotos = photos.filter((src) => /^https?:\/\//i.test(src));
  const video = item.liveua?.videoUrl ? mediaFromVideo(item.liveua.videoUrl, ownPhotos[0] ?? null) : null;
  const photo: MediaSlot | null = ownPhotos.length > 0 ? mediaFromPhotos(ownPhotos) : null;

  const tr = useTr([item.title], en ? "en" : "ko");
  const displayTitle = stripRawUrls(tr(item.title));
  // 방송사 유튜브 영상 후보 — 속보 카드와 같은 규칙. 사건 파일이 열려 있는 동안만 목록을 받는다.
  const videoPool = useFlashVideoPool(true);
  const relatedVideos = useMemo(
    () => pickVideosForFlash({ title: item.titleEn?.trim() || item.title, at: item.at }, videoPool),
    [item.titleEn, item.title, item.at, videoPool],
  );
  const footerSourceHref = safeHttpUrl(item.url ?? item.liveua?.sourceUrl ?? null);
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
  /**
   * 이 문서를 색인함에 어떤 이름으로 남길지 — 형광펜·스크랩·패널 항목이 모두 이 값을 쓴다.
   * 본문 두 곳(머리말 담기 단추·본문 판)이 같은 값을 보도록 여기서 한 번만 만든다.
   */
  const indexDoc = {
    docId: item.id,
    docKind: (place === "flash" ? "flash" : place === "ship" ? "other" : "event") as "flash" | "event" | "other",
    docTitle: displayTitle,
    sourceLabel: stackSourceName(item),
    sourceUrl: item.url ?? item.liveua?.sourceUrl ?? null,
    coord:
      Number.isFinite(item.lat) && Number.isFinite(item.lng)
        ? { lat: item.lat, lng: item.lng }
        : null,
  };
  const verdictStatus: DossierStatus =
    verdict.info.verdict === "confirmed" ? "confirmed" : verdict.info.verdict === "likely" || verdict.info.verdict === "solo" ? "likely" : "nodata";
  const placeLine = item.place && !/^[a-z-]+$/.test(item.place) ? item.place : "";
  // 지도 캡션의 위치 표기 — 장소 이름이 없으면(RSS 속보의 place는 전장 슬러그라 placeLine이 비운다)
  // 헤더에는 좌표가 있는데 캡션은 「위치 없음」으로 뜨던 불일치를 없앤다(2026-12-22).
  const mapLocationLine =
    placeLine || (Number.isFinite(item.lat) && Number.isFinite(item.lng) ? coordLabel(item.lat, item.lng) : "");

  return (
    <article
      // 폰(sm 미만)에서는 머리말·본문·바닥이 한 장으로 같이 스크롤된다. 머리말(약 330px)과 바닥(약 130px)을
      // 고정하면 664px 화면에서 본문 칸이 200px밖에 안 남는다(2026-12-10 폰 점검).
      className="flex h-full min-h-0 flex-col max-sm:overflow-y-auto"
      style={{ background: PAPER, color: INK }}
      data-parchment-dossier
      data-parchment-wide={wide ? "1" : undefined}
      aria-label={en ? "Parchment case file" : "양피지 사건 파일"}
    >
      {/* 머리말 — 마스트헤드 · 분류/지역/날짜 · 큰 세리프 제목 · 좌표·시각 한 줄 */}
      <header className={`shrink-0 border-b pb-2.5 ${wide ? "px-4 pt-3 sm:px-8 sm:pt-4" : "px-4 pt-3"}`} style={{ borderColor: RULE }}>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0 border-b pb-1.5" style={{ borderColor: "rgba(20,19,16,0.55)" }}>
          <div className="flex min-w-0 items-center gap-2">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="mb-0.5 flex shrink-0 items-center gap-1 font-mono text-micro font-semibold"
                style={{ color: MUTED }}
                aria-label={en ? "Back to the inbox" : "목록으로 돌아가기"}
              >
                <span aria-hidden>←</span>
                {en ? "Inbox" : "목록"}
              </button>
            ) : null}
            <p className="truncate font-mono text-micro uppercase leading-none tracking-[0.22em]" style={{ color: INK }}>
              {BRAND_NAME[lang].toUpperCase()}
            </p>
          </div>
          <span className="ml-auto flex shrink-0 items-center gap-0.5">
            <span className="hidden font-mono text-micro uppercase tracking-[0.08em] sm:inline" style={{ color: FAINT }}>
              {`${catLabel} · ${stackSourceName(item)}`}
            </span>
            {nav && nav.total > 1 ? (
              <>
                <IconButton label={en ? "Newer event" : "더 최신 사건"} onClick={nav.onPrev} disabled={nav.index <= 0}>
                  ‹
                </IconButton>
                <span className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
                  {nav.index + 1}/{nav.total}
                </span>
                <IconButton
                  label={en ? "Older event" : "이전 사건"}
                  onClick={nav.onNext}
                  disabled={nav.index >= nav.total - 1}
                >
                  ›
                </IconButton>
              </>
            ) : null}
            {onMinimize ? (
              <IconButton label={en ? "Minimize" : "접기"} onClick={onMinimize} className="sm:hidden">
                ▾
              </IconButton>
            ) : null}
            <IconButton label={en ? "Close case file" : "사건 파일 닫기"} onClick={onClose}>
              ×
            </IconButton>
          </span>
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-2">
          <p className="font-mono text-micro uppercase leading-snug tracking-[0.17em]" style={{ color: FAINT }}>
            {[catLabel, placeLine, dayStamp(item.at)].filter(Boolean).join(" · ")}
          </p>
          {/* 이 문서를 통째로 색인함에 담는다 — 본문에서 그은 형광펜과 같은 곳에 모인다 */}
          <UserIndexScrapButton lang={en ? "en" : "ko"} doc={indexDoc} summary={stripRawUrls(item.detail || item.title)} />
        </div>
        <h2
          className={`mt-1.5 font-parchment font-normal leading-[1.16] tracking-[-0.012em] ${
            wide ? "text-[25px] sm:text-[32px]" : "text-[22px]"
          }`}
          style={{ color: INK }}
        >
          {displayTitle}
        </h2>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-meta" style={{ color: BODY }}>
          {Number.isFinite(item.lat) && Number.isFinite(item.lng) ? (
            <>
              <span className="font-mono text-micro tabular-nums" style={{ color: MUTED }}>
                {coordLabel(item.lat, item.lng)}
              </span>
              <span aria-hidden style={{ color: RULE }}>
                |
              </span>
            </>
          ) : null}
          <span className="font-mono text-micro tabular-nums" style={{ color: MUTED }}>
            {`${catLabel} ${utcStamp(item.at, en)}`}
          </span>
          <span aria-hidden style={{ color: RULE }}>
            |
          </span>
          <span className="font-mono text-micro tabular-nums" style={{ color: MUTED }}>
            {`${en ? "checked" : "최근 확인"} ${utcStamp(now)}`}
          </span>
          <span className="text-micro" style={{ color: FAINT }}>
            · {ago(item.at, now, en)}
          </span>
        </div>

        {/* 판정 한 줄 — 화면의 판정 이름과 근거 문장. 범례는 아래 각주로 내린다 */}
        <div className="mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1.5 border-t pt-2.5" style={{ borderColor: RULE }}>
          <StatusChip
            status={verdictStatus}
            label={flashVerdictLabel(verdict.info.verdict, lang)}
            hint={
              verdict.info.physical?.raisedFrom
                ? flashVerdictBasis(verdict.info, lang)
                : flashVerdictHint(verdict.info.verdict, lang)
            }
          />
          <IntelEscalationBadge assessment={escalation} en={en} iconSize="md" />
          <CrossVerifyBadges en={en} result={crossVerify} />
          {flip ? (
            <span
              className="inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 font-mono text-micro font-bold leading-none"
              style={{ borderColor: "#C08A80", color: ALERT_INK, background: "#F3E3DF" }}
              title={
                en
                  ? "New official documents, cross-coverage or physical evidence changed the verdict"
                  : "새 공식 문서·교차 보도·물리 근거가 붙어 판정이 달라졌습니다"
              }
              data-verdict-flip
            >
              <span aria-hidden>↕</span>
              {en
                ? `Flipped: ${flashVerdictLabel(flip.from, lang)} → ${flashVerdictLabel(flip.to, lang)}`
                : `판정 변경: ${flashVerdictLabel(flip.from, lang)} → ${flashVerdictLabel(flip.to, lang)}`}
            </span>
          ) : null}
          <p className="min-w-0 flex-1 text-caption leading-[1.6]" style={{ color: MUTED }}>
            {flashVerdictBasis(verdict.info, lang)}
          </p>
        </div>

        {/* 1등급 공식 원문이 이 사건과 실제로 맞을 때만 나오는 「공식 원문 A4」 단추 */}
        <div className="mt-2 empty:hidden">
          <OfficialRecordA4Button en={en} item={item} />
        </div>
      </header>

      {/* 본문 전체가 형광펜 판이다 — 스크롤 상자에 ref를 걸어 그 안 문단만 칠한다 */}
      <UserIndexSurface
        doc={indexDoc}
        className="min-h-0 flex-1 overflow-y-auto max-sm:flex-none max-sm:overflow-visible"
        ariaLabel={en ? "Case file body" : "사건 파일 본문"}
      >
        <div className={`pb-4 ${wide ? "px-4 pt-1 sm:px-8" : "px-4 pt-1"}`}>
          <div
            className={
              wide && !stacked && !isSingleSourceFlash
                ? "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)] lg:items-start lg:gap-x-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]"
                : ""
            }
          >
            {/* 주 칸 — 공식 공개 영상(있으면) → 굵직한 사안은 보고서 본문(주장 → 01~06 표 → 확인 순서 → 다음 확인 → 결론 → 당사자·연관 사건·연관 문서),
                단신은 핵심 한 줄과 원문 출처만. 아래 출처 각주는 둘 다 쓴다 */}
            <div className="min-w-0">
              {officialVideos.length > 0 ? (
                <div className="mb-4 space-y-2" data-dossier-official-video>
                  {officialVideos.map((v) => (
                    <OfficialVideoCutIn key={v.dvidsId} en={en} video={v} tone="parchment" size="prominent" />
                  ))}
                </div>
              ) : null}
              {/* 관련 속보 — 이 사건의 고유 낱말·좌표와 겹치는 기사만. 없으면 «관련 속보 없음» */}
              <RelatedBreakingNews
                anchor={relatedAnchor}
                pool={newsPool}
                en={en}
                className="mb-4"
              />
              {isSingleSourceFlash ? (
                <DossierSingleSourceBrief en={en} item={item} badge={singleSource.badge} />
              ) : (
                <>
              <AchHypothesisMatrix matrix={achMatrix} en={en} className="mb-4" />
              {capexCtx ? (
                <div className="mb-3" data-dossier-capex>
                  <CapexContextRow
                    lang={lang}
                    context={capexCtx}
                    tickers={capexTickers}
                    tone="paper"
                    maxTickers={10}
                    onTicker={(symbol) =>
                      focusBreakingMarket({ symbol, at: item.at, title: displayTitle })
                    }
                    onFocus={onGoToPoint ? (focus) => onGoToPoint(focus.lat, focus.lng) : undefined}
                  />
                </div>
              ) : null}
              {isFlash ? (
                <>
                  <DossierFlashBrief en={en} item={item} verdict={verdict.info} why={depth.why} />
                  <SourceLineageBlock en={en} articles={verdict.articles} />
                </>
              ) : (
                <>
                  <ClaimTargetBand en={en} claim={claim.shown.targetClaim.claim} context={claim.shown.targetClaim.context} />

                  <ClaimMatrixTable en={en} matrix={claim.shown} lang={claim.lang} source={claim.state} />

                  {/* 교차검증 깊이 — 발언·현장, 공습 대 위성, 해상 네 축을 표 아래에 붙인다 */}
                  <DossierCrossVerify en={en} result={crossVerify} loading={crossLoading} />

                  {/* 러시아 심층 OSINT — 러시아 권역·주제일 때만 열린다. 미확인 축은 미확인으로 남긴다 */}
                  <RussiaOsintSection en={en} block={russiaOsint} />

                  {/* 물리적 교차 근거 — 위성 열점·공역 통제·군용기·긴급 스쿼크·위장 선박·지진을
                      한 줄씩 놓는다. 못 받은 센서는 `수신 안 됨`으로 남기고 0건으로 채우지 않는다 */}
                  {/* 좌표가 없는 속보(mapa.ua 집계 등)는 센서를 읽을 지점이 없어 칸을 열지 않는다.
                      JSON을 한 번 거치면 NaN이 null이 되어 `.toFixed`에서 화면이 죽었다 */}
                  {Number.isFinite(item.lat) && Number.isFinite(item.lng) ? (
                    <PhysicalCorroboration en={en} item={item} />
                  ) : null}

                  <DossierTimeline en={en} item={item} articles={verdict.articles} docs={verdict.docs} />

                  {/* 같은 사건 보도 묶음의 선후 관측 — 공개 발행 시각만 비교하고, 시각 없는 기사는 따로 둔다 */}
                  <SourceLineageBlock en={en} articles={verdict.articles} />

                  <div className="mt-4">
                    <ClaimNextChecks en={en} nextChecks={claim.shown.nextChecks} />
                    <ClaimConclusionBlock en={en} conclusion={claim.shown.conclusion} lang={claim.lang} />
                  </div>

                  {/* 심층 맥락 — 결론을 읽은 다음에 오는 세 흐름: 당사자 의중·동향 → 연관 사건 → 연관 공식 문서 */}
                  <DossierContextSection
                    en={en}
                    item={item}
                    actors={claim.shown.actors}
                    pool={pool}
                    nearby={nearby}
                    onSelect={onSelect}
                  />
                </>
              )}
                </>
              )}

              {/* 교차근거 뜯어보기 — 출처별 일치·차이·미확인을 원문 링크와 함께 나란히 */}
              <EvidenceBreakdown en={en} breakdown={evidenceBreakdown} className="mb-2" />

              {/* 7일 전 리플레이 — 이 사건이 터진 날(D-day)에서 앞선 7일을 하루씩 되감아 본다.
                  공개 타임스탬프가 확인된 신호만 놓고, 빈 날은 「기록 없음 (미수신 포함)」으로 둔다.
                  단신(flash)에도 같은 자리로 붙는다 — LLM·유료 호출 없이 무료 라우트만 다시 읽는다 */}
              <EventReplayScrubber
                en={en}
                anchorAt={item.at}
                anchorLat={Number.isFinite(item.lat) ? item.lat : null}
                anchorLng={Number.isFinite(item.lng) ? item.lng : null}
                anchorIso2={eventCountry?.iso2 ?? null}
                eventTitle={displayTitle}
                eventSource={stackSourceName(item)}
                eventUrl={item.url ?? item.liveua?.sourceUrl ?? null}
                articles={verdict.articles}
                newsPool={newsPool}
                newsText={verdict.text}
                docs={verdict.docs}
                polledMatches={polledMatches}
              />

              {isSingleSourceFlash ? null : (
                <>
              {/*
               * 공유·카드 저장·심층 보고 — 머리말에서 내려 본문을 다 읽은 자리에 둔다(2026-12-13).
               * 제목·요약보다 위에 있던 단추와 안내 상자가 첫 화면에서 본문을 밀어내고 있었다.
               */}
              <div className="mt-5 border-t pt-2.5" style={{ borderColor: RULE }} data-dossier-share>
                <EventShareBar
                  primary
                  en={en}
                  eventId={item.id}
                  title={displayTitle}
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

              {/* 출처 각주 — ①… 번호로 표의 근거를 종이 아래에 모아 둔다 */}
              <section
                aria-label={en ? "Sources read directly" : "직접 열어 확인한 출처"}
                data-dossier-checks
                className="mt-5"
              >
                <div className="flex items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: RULE }}>
                  <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
                    {en ? "Sources · read directly" : "출처 · 직접 열어 확인한 공개 자료"}
                  </h3>
                  <span className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
                    {en ? `${counts.total} row(s)` : `${counts.total}칸`}
                  </span>
                </div>
                {rows.length === 0 ? (
                  <p className="border-b py-2.5 text-meta" style={{ borderColor: RULE, color: MUTED }}>
                    {en
                      ? "No address we can open is attached to this event yet."
                      : "이 사건에 열 수 있는 원문 주소가 아직 없습니다."}
                  </p>
                ) : null}
                <ul className="sm:columns-2 sm:gap-x-8">
                  {rows.map((row, i) => {
                    const expanded = openRow === row.id;
                    const sourceMatch = classifyPrimaryRecordUrl(row.href);
                    return (
                      <li
                        key={row.id}
                        className="break-inside-avoid border-b py-2.5"
                        style={{ borderColor: RULE_ROW }}
                        data-dossier-row={row.id}
                      >
                        <div className="flex gap-2">
                          <span aria-hidden className="shrink-0 font-mono text-micro leading-[1.6]" style={{ color: FAINT }}>
                            {circled(i + 1)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-micro leading-[1.6]" style={{ color: MUTED }}>
                              <span className="font-semibold" style={{ color: INK }}>
                                {row.preview.outlet || row.sourceType}
                              </span>
                              <span style={{ color: FAINT }}>
                                {" · "}
                                {shortStamp(row.preview.at ?? item.at)}
                                {" · "}
                                {row.sourceType}
                              </span>
                            </p>
                            {sourceMatch ? (
                              <PrimaryRecordBadge
                                en={en}
                                issuer={row.preview.outlet || row.sourceType}
                                href={row.href}
                                tone="parchment"
                                size="sm"
                                authority={sourceMatch.authority}
                                className="mt-1"
                              />
                            ) : null}
                            <p className="mt-1 text-body font-semibold leading-[1.5]" style={{ color: INK }}>
                              {tr(row.claim)}
                            </p>
                            <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <StatusChip status={row.status} label={row.statusLabel} />
                              <span className="min-w-0 text-caption leading-[1.65]" style={{ color: BODY }}>
                                {row.note}
                              </span>
                            </p>
                            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                              {row.href ? (
                                <a
                                  href={row.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-micro font-semibold underline decoration-1 underline-offset-2"
                                  style={{ color: INK }}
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
                                  {expanded ? (en ? "Hide preview" : "미리보기 접기") : en ? "URL preview" : "주소 미리보기"}
                                </button>
                              ) : (
                                <span className="text-micro" style={{ color: FAINT }}>
                                  {en ? "No address to open" : "열 주소 없음"}
                                </span>
                              )}
                              {row.body && !expanded ? (
                                <span className="text-micro" style={{ color: FAINT }}>
                                  {en ? "Original excerpt kept" : "원문 앞부분 보관됨"}
                                </span>
                              ) : null}
                            </div>
                            {expanded && row.href ? (
                              <div id={`dossier-preview-${row.id}`}>
                                <RowPreview row={row} en={en} />
                                {row.body ? (
                                  <p
                                    className="mt-1 max-h-40 overflow-y-auto whitespace-pre-line text-micro leading-relaxed"
                                    style={{ color: BODY }}
                                  >
                                    {row.body}
                                  </p>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {/* 연관 근거 — 사건 파일 하단. 1차 발표 → 주요 매체 → 싱크탱크 순, 기본 펼침.
                  단신에는 달지 않지만, 좌표 없는 단신에 비좌표 1차 신호(전력·BGP·중앙은행 등)가 맞으면 그 근거만 연다 */}
              {isFlash && countEvidence(evidence) === 0 ? null : (
                <section
                  aria-label={en ? "Related sources" : "연관 근거"}
                  data-dossier-evidence
                  className="mt-5"
                >
                <div className="flex items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: RULE }}>
                  <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
                    {en ? "Related sources · what backs this file" : "연관 근거 — 이 사건에 붙은 공개 자료"}
                  </h3>
                  <span className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
                    {en ? `${countEvidence(evidence)} item(s)` : `${countEvidence(evidence)}건`}
                  </span>
                </div>
                <p className="mt-1.5 text-meta leading-[1.6]" style={{ color: FAINT }}>
                  {en
                    ? "Primary announcements first, then press, then think tanks. Only what we hold is listed; an empty group says so."
                    : "1차 발표 → 주요 매체 → 싱크탱크 순으로 놓았습니다. 받아 둔 것만 싣고, 빈 묶음은 그렇다고 적습니다."}
                </p>
                {evidence.map((group) => (
                  <EvidenceGroupBlock key={group.tier} group={group} en={en} />
                ))}
                </section>
              )}

              {isFlash ? null : (
                <div className="mt-5">
                  <EventScenarioBoard variant="accordion" lang={lang} items={newsPool} />
                </div>
              )}


              {/* 판정 범례 — 표 밑에 작은 각주로. 단어와 규칙을 함께 둔다 */}
              <section aria-label={en ? "Legend" : "판정 범례"} className="mt-5 border-t pt-2.5" style={{ borderColor: RULE }}>
                <ul className="flex flex-wrap gap-x-5 gap-y-1">
                  {flashVerdictLegend(lang).map((tier) => (
                    <li key={tier.verdict} className="text-meta leading-[1.6]" style={{ color: FAINT }} title={tier.hint}>
                      <span className="font-semibold" style={{ color: INK }}>
                        {tier.label}
                      </span>{" "}
                      · {tier.rule}
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-meta leading-[1.6]" style={{ color: FAINT }}>
                  {flashVerdictNote(lang)}
                </p>
                <p className="mt-1 text-meta leading-[1.6]" style={{ color: FAINT }} data-claim-matrix-footnote>
                  {claim.footnote}
                </p>
              </section>

              {/* 더 읽을거리 — 같은 사안을 다룬 연구기관 글. 판정 근거와 섞이지 않게 각주 아래에 따로 둔다 */}
              <DossierFurtherReading
                en={en}
                query={readingQuery([item.title, item.detail, item.liveua?.body, item.place])}
              />

              {/* 종이 아래 독자 토론 — 근거 다음, 각주 끝에 붙인다. 빠른 속보(flash)에는 달지 않는다. */}
              {checkable && isCaseId(item.id) ? <CaseComments caseId={item.id} en={en} /> : null}
                </>
              )}
            </div>

            {/* 보조 칸 — 자료 사진·위성·지도·주변 신호. 본문 리듬을 끊지 않게 오른쪽(좁으면 아래)에 모은다 */}
            <aside className="mt-6 min-w-0 space-y-5 lg:mt-6">
              {/* 사진·영상 */}
              {isSingleSourceFlash && !video && !(photo && shownPhoto && failedPhoto !== shownPhoto) ? null : (
              <section aria-label={en ? "Media" : "사진·영상"} data-dossier-media>
                {video ? (
                  <figure>
                    {video.kind === "youtube" ? (
                      <a href={video.external} target="_blank" rel="noopener noreferrer" className="relative block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={video.poster ?? ""}
                          alt=""
                          className="aspect-video w-full object-cover"
                          style={{ background: "#E4DACA" }}
                        />
                        <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
                          <span
                            className="px-3 py-1.5 font-mono text-micro font-semibold"
                            style={{ background: "rgba(20,19,16,0.78)", color: PAPER }}
                          >
                            ▶ YouTube
                          </span>
                        </span>
                      </a>
                    ) : (
                      <video
                        className="aspect-video w-full object-contain"
                        src={video.url}
                        poster={video.poster ?? undefined}
                        controls
                        muted
                        playsInline
                        preload="metadata"
                      />
                    )}
                    <figcaption className="mt-1 text-micro leading-snug" style={{ color: MUTED }}>
                      <span className="font-semibold">{en ? "Video linked by the original post" : "원 게시물이 링크한 영상"}</span>
                      {` · ${stackSourceName(item)} · ${utcStamp(item.at, en)}`}
                      {video.kind === "youtube" ? (en ? " · opens on YouTube" : " · YouTube에서 열림") : ""}
                      <span className="mt-0.5 block" style={{ color: ALERT_INK }}>
                        {en ? "Not verified as footage of this site." : "이 장소에서 찍힌 영상인지 확인되지 않았습니다."}
                      </span>
                    </figcaption>
                  </figure>
                ) : photo && shownPhoto && failedPhoto !== shownPhoto ? (
                  photoKind === "article" ? (
                    /* 기사 사진 — 다시 올리지 않는다. 원 주소 썸네일 + 매체·시각 + 원문 링크만 둔다. */
                    <div className="flex gap-3" data-dossier-article-photo>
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
                          className="aspect-video w-28 object-cover"
                          style={{ background: "#E4DACA" }}
                        />
                      </a>
                      <div className="min-w-0">
                        <p className="text-micro font-semibold leading-snug" style={{ color: ALERT_INK }}>
                          {en ? "Article image · not verified as on-site" : "기사 참고 사진 · 현장 직접 확인 아님"}
                        </p>
                        <p className="mt-0.5 font-mono text-micro leading-snug" style={{ color: FAINT }}>
                          {photoCredit ?? stackSourceName(item)} · {utcStamp(photoAt ?? item.at)}
                        </p>
                        {photoArticleUrl ? (
                          <a
                            href={photoArticleUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-block text-micro font-semibold underline decoration-1 underline-offset-2"
                            style={{ color: INK }}
                          >
                            {en ? "Open article ↗" : "원문 보기 ↗"}
                          </a>
                        ) : null}
                        <p className="mt-0.5 text-micro leading-snug" style={{ color: FAINT }}>
                          {en
                            ? "Linked preview only. The image stays with its publisher."
                            : "원문으로 가는 미리보기입니다. 사진은 발행처에 있습니다."}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <figure>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={shownPhoto}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => setFailedPhoto(shownPhoto)}
                        className={`${wide ? "max-h-[30rem]" : "max-h-64"} w-full object-contain`}
                        style={{ background: "#E4DACA" }}
                      />
                      <figcaption className="mt-1 text-micro leading-snug" style={{ color: MUTED }}>
                        <span className="font-semibold">{en ? "Photo" : "사진"}</span>
                        {` · ${photoCredit ?? stackSourceName(item)} · ${utcStamp(photoAt ?? item.at)}`}
                        <span className="mt-0.5 block" style={{ color: ALERT_INK }}>
                          {photoWarning ??
                            (en
                              ? "Posted with the original; not verified as on-scene."
                              : "원 게시물에 붙은 사진입니다. 현장 촬영으로 확인되지 않았습니다.")}
                        </span>
                      </figcaption>
                      {ownPhotos.length > 1 ? (
                        <div className="mt-1.5 flex gap-1 overflow-x-auto">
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
                              className="shrink-0"
                              style={{ outline: i === photoIdx ? `2px solid ${INK}` : "none", outlineOffset: 1 }}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={src} alt="" className="h-10 w-14 object-cover" />
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </figure>
                  )
                ) : (
                  <div className="border-y py-2" style={{ borderColor: RULE }}>
                    <p className="text-micro" style={{ color: FAINT }}>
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
                        className="mt-1 inline-block text-micro font-semibold underline decoration-1 underline-offset-2"
                        style={{ color: INK }}
                      >
                        {en ? "Open article ↗" : "원문 보기 ↗"}
                      </a>
                    ) : null}
                  </div>
                )}
              </section>
              )}

              {relatedVideos.length > 0 ? (
                <section aria-label={en ? "Related video" : "관련 영상"} data-dossier-related-video>
                  <FlashVideoChips videos={relatedVideos} en={en} tone="parchment" />
                </section>
              ) : null}

              {isSingleSourceFlash ? null : <SatelliteBeforeAfter item={item} en={en} />}

              {/* 사건 발생 지도 — 본문 아래 보조 칸의 한 그림. 좌표가 없으면 그리지 않는다 */}
              <figure data-dossier-map>
                <figcaption
                  className="flex items-baseline justify-between gap-2 border-t pt-2.5 font-mono text-micro uppercase tracking-[0.13em]"
                  style={{ borderColor: RULE, color: FAINT }}
                >
                  <span>{en ? "Where it happened" : "사건 발생 위치"}</span>
                  <span style={{ opacity: 0.75 }} data-dossier-location>
                    {mapLocationLine || (en ? "location not given" : "위치 없음")}
                  </span>
                </figcaption>
                <div className="mt-2">
                  <IncidentMiniMap
                    item={item}
                    others={[...nearby]}
                    lang={lang}
                    kindLabel={catLabel}
                    heightClass={wide ? "h-56" : "h-32"}
                  />
                </div>
              </figure>

              {/* 주변 신호 — 단신에는 달지 않는다. 좌표·경보·열원이 없으면 빈칸만 늘어난다 */}
              {isFlash || isSingleSourceFlash ? null : (
                <DossierSignalCard en={en} item={item} fires={fires} navarea={navarea} countries={countries} signals={signals} />
              )}
            </aside>
          </div>
        </div>
      </UserIndexSurface>

      <footer className={`shrink-0 border-t py-2 ${wide ? "px-4 sm:px-8" : "px-4"}`} style={{ borderColor: RULE }}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {onGoToLocation && Number.isFinite(item.lat) && Number.isFinite(item.lng) ? (
            <button
              type="button"
              onClick={onGoToLocation}
              className="text-micro font-semibold underline decoration-1 underline-offset-2"
              style={{ color: INK }}
            >
              {en ? "Focus map" : "지도에서 보기"}
            </button>
          ) : null}
          <a
            href={footerSourceHref ?? "#"}
            target="_blank"
            rel="noopener noreferrer"
            className={`text-micro font-semibold underline decoration-1 underline-offset-2 ${
              footerSourceHref ? "" : "pointer-events-none opacity-40"
            }`}
            style={{ color: INK }}
          >
            {en ? "Source post ↗" : "출처 게시물 ↗"}
          </a>
          <span className="ml-auto font-mono text-micro" style={{ color: FAINT }}>
            {en ? "Open sources only · rights stay with the publisher." : "공개 출처만 사용 · 권리는 원 발행처에 있습니다."}
          </span>
        </div>
        {/* 공유 — 이 사건의 고유 링크와 인용 묶음. 근거 줄 아래에 두어 판정·시각과 붙어 있게 한다. */}
        <div className="mt-1.5 border-t pt-1.5" style={{ borderColor: RULE }}>
          <EventShareBar
            en={en}
            eventId={item.id}
            title={displayTitle}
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
          {onOpenBriefingSignup ? (
            <button
              type="button"
              onClick={onOpenBriefingSignup}
              className="text-micro underline decoration-1 underline-offset-2"
              style={{ color: MUTED }}
              data-dossier-briefing-signup
            >
              {en ? "Get this daily briefing by email →" : "매일 아침 브리핑 메일로 받기 →"}
            </button>
          ) : (
            <a href="/landing#email-signup" className="text-micro underline decoration-1 underline-offset-2" style={{ color: MUTED }}>
              {en ? "Get this daily briefing by email →" : "매일 아침 브리핑 메일로 받기 →"}
            </a>
          )}
        </p>
      </footer>
    </article>
  );
}
