"use client";

import { useEffect, useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StackItem } from "@/lib/incidentStack/build";
import { isDeskInboxEligible } from "@/lib/news/marketMacroNews";
import { coordLabel } from "@/lib/dossier/build";
import type { NewsStreamItem } from "@/lib/news/types";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { ConvergenceObservation } from "@/lib/exerciseConvergenceWatch";
import type { CrinkInboxTag } from "@/data/crinkWatch";
import { buildCrinkInboxRows, countInboxRowsByTag } from "@/lib/crinkWatch";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { useFlashPhysical } from "@/lib/news/flashPhysicalStore";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import { pinMarketLinked } from "@/lib/liveDesk/pinMarketLinked";
import {
  DESK_CATEGORY_ORDER,
  DESK_SIGNAL_CATEGORY_LABEL,
  DESK_SIGNAL_CATEGORY_TABS,
  PINNED_MARKET_LIMIT,
  deskCategory,
  type DeskGroupId,
  type DeskSignalCategory,
} from "@/lib/liveDesk/deskMeta";
import { classifyFlashItem, type FlashCategoryTab } from "@/lib/liveDesk/flashCategory";
import {
  classifyPrimaryAxis,
  type PrimaryAxis,
  type PrimaryAxisFilter,
} from "@/lib/liveDesk/peacetimeOsintBrief";
import {
  UKMTO_ALL_TOP_LIMIT,
  UKMTO_DESK_EMPTY,
  UKMTO_DESK_ERROR,
  UKMTO_DESK_GUIDE,
  UKMTO_DESK_TONE,
  buildUkmtoDeskRows,
  selectLatestUkmtoForDesk,
  loadUkmtoDeskIncidents,
  openUkmtoDeskRow,
  type UkmtoDeskRow,
} from "@/lib/liveDesk/ukmtoDesk";
import {
  DEFENSE_DESK_EMPTY,
  DEFENSE_DESK_GUIDE,
  buildDefenseDeskRows,
  openDefenseDeskRow,
  type DefenseA4Open,
  type DefenseDeskRow,
} from "@/lib/liveDesk/defenseDesk";
import { urgentSignalSummary, isUrgentSignalSummary } from "@/lib/liveDesk/signalBoard";
import {
  ALLIANCE_GREYZONE_BADGE,
  ALLIANCE_GREYZONE_CHIP,
  ALLIANCE_GREYZONE_PHASE_LABEL,
  ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT,
  ALLIANCE_GREYZONE_THEATER_LABEL,
  detectAllianceGreyzoneSignal,
  type AllianceGreyzoneSignal,
} from "@/lib/allianceGreyzoneSignals";
import { classifyMilitaryMovementItem, MILITARY_MOVEMENT_KIND_LABEL } from "@/lib/militaryMovementSignal";
import { CONVERGENCE_AXIS_LABEL } from "@/lib/exerciseConvergenceWatch";
import { classifyTraderTrigger, type TraderTriggerClassification } from "@/lib/traderGeopoliticalTriggers";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";
import { FlashDeskSignalBoard, PrimaryRecordFeed } from "@/components/globe/FlashDeskSignalBoard";
import { TraderTriggersStrip } from "@/components/globe/TraderTriggersStrip";
import { CrinkInboxSection } from "@/components/globe/CrinkInboxSection";
import { NewsFeedSkeleton } from "@/components/globe/NewsFeedSkeleton";
import { DodContractsPanel } from "@/components/globe/DodContractsPanel";
import { KeyVoiceStrip } from "@/components/globe/KeyVoiceStrip";
import { AnnualReportShelf } from "@/components/globe/AnnualReportShelf";
import { OfficialRecordsStrip } from "@/components/globe/OfficialRecordsStrip";
import { AlliedNuclearWatchPanel } from "@/components/globe/AlliedNuclearWatchPanel";
import { ThinkTankBriefStrip } from "@/components/globe/ThinkTankBriefStrip";
import { NewDocsNavGroup, useNewOfficialDocs } from "@/components/globe/NewDocsDesk";
import { DiplomacyNavGroup, DiplomacyThreadView, threadTitle, useDiplomacyThreads } from "@/components/globe/DiplomacyThreads";
import { DeskFullscreenSheet } from "@/components/globe/DeskFullscreenSheet";
import { DocOriginalBlock, DocOriginalReader, OurReadingSection } from "@/components/globe/DocOriginalReader";
import { OfficialDocBriefPanel } from "@/components/globe/OfficialDocBriefPanel";
import { briefInputOfThread, briefKindLabel } from "@/lib/officialDocs/docBrief";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { keyVoicesFrom, spreadVoices, type KeyVoice } from "@/lib/leadership/keyVoices";
import { peopleNewsFrom } from "@/lib/leadership/leaderIndex";
import { LeadershipTrendsPanel } from "@/components/leadership/LeadershipTrendsPanel";
import { UnifiedPreEventTimelinePanel } from "@/components/globe/UnifiedPreEventTimelinePanel";
import { EarlyWarningLayersPanel } from "@/components/globe/EarlyWarningLayersPanel";

/** 하단 서랍 「시그널」·「자료·보고서」 안의 압축 알약 */
export type SignalDrawerPill = "board" | "early" | "ukmto" | "defense" | "mil" | "primary" | "voices" | "shelf" | "thinktank";

const TERM_PANEL = "#0f172a";
const TERM_RAISED = "#1e293b";
const TERM_LINE = "#334155";
const TERM_ROW = "rgba(51,65,85,0.7)";
const TERM_BODY = "#cbd5e1";
const TERM_MUTED = "#64748b";
const TERM_AMBER = "#f59e0b";
const TERM_AMBER_SOLID = "#f59e0b";

const EMPTY_UKMTO: readonly UkmtoIncidentPoint[] = [];
const EMPTY_CONVERGENCE_OBSERVATIONS: readonly ConvergenceObservation[] = [];
const EMPTY_STATE_MEDIA_FEED: readonly NewsStreamItem[] = [];

const VERDICT_ORDER: FlashVerdict[] = ["confirmed", "likely", "solo", "nodata"];

function utcStamp(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

function ago(at: number, now: number, en: boolean): string {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return en ? "just now" : "방금";
  if (m < 60) return en ? `${m}m ago` : `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 48) return en ? `${h}h ago` : `${h}시간 전`;
  return en ? `${Math.round(h / 24)}d ago` : `${Math.round(h / 24)}일 전`;
}

/** 회색지대·동맹 조약 신호 색 — 선행/발동/완화를 한눈에 가른다 */
function greyzoneTone(sig: AllianceGreyzoneSignal): { border: string; color: string; bg: string } {
  if (sig.kind === "alliance_treaty_trigger") {
    if (sig.phase === "deescalation") {
      return { border: "rgba(52,211,153,0.65)", color: "#34d399", bg: "rgba(52,211,153,0.12)" };
    }
    return { border: "rgba(239,68,68,0.7)", color: "#ef4444", bg: "rgba(239,68,68,0.12)" };
  }
  return { border: "rgba(34,211,238,0.65)", color: "#22d3ee", bg: "rgba(34,211,238,0.12)" };
}

export type SignalDrawerSectionsProps = {
  lang: LabelLanguage;
  /** 최신순으로 합친 전 사건 */
  items: StackItem[];
  shipIds: ReadonlySet<string>;
  newsPool?: readonly NewsStreamItem[];
  marketLinks?: ReadonlyMap<string, NewsMarketLink>;
  onSelect: (id: string) => void;
  onFlyToCoords?: (lat: number, lng: number) => void;
  defenseDocs?: readonly PolledDoc[] | null;
  ukmtoIncidents?: readonly UkmtoIncidentPoint[] | null;
  ukmtoStatus?: "idle" | "loading" | "ok" | "error";
  onOpenUkmtoAlertA4?: (incident: UkmtoIncidentPoint) => void;
  onOpenUkmtoBrief?: (incident: UkmtoIncidentPoint) => void;
  convergenceObservations?: readonly ConvergenceObservation[];
  /** 뉴스스트림의 국영 피드(`payload.stateMedia`) — 조기경보 알약의 국영통신사 논조 축 */
  stateMediaFeed?: readonly NewsStreamItem[] | null;
  /** 하단 서랍 알약이 고른 부분. 없으면 예전 시그널 탭처럼 카테고리 칩 줄과 전체 섹션을 함께 그린다 */
  pill?: SignalDrawerPill;
  /** 속보 카테고리 칩 줄을 그릴지 — 하단 서랍은 알약이 카테고리를 대신한다 */
  showCategoryTabs?: boolean;
  initialSignalCategory?: DeskSignalCategory;
  initialFlashCategory?: FlashCategoryTab;
  loading?: boolean;
};

/**
 * 옛 우측 「시그널 데스크」 본문 — 시그널 보드·회색지대 줄·트레이더 트리거·CRINK 필터·
 * UKMTO·국방부·군사동향 목록·1차 원문 피드, 그리고 인물·보고서함·싱크탱크 선반.
 *
 * 2026-12-26 배치로 우측은 속보 카드만 남기고 이 내용 전부를 하단 서랍으로 내렸다.
 * 화면은 하단 서랍의 압축 알약(`pill`)으로 한 부분씩 고르고, `pill`이 없으면 예전처럼
 * 카테고리 칩 줄과 전체 섹션을 함께 그린다. 새 번역·AI 호출 없음 — 이미 받아 둔 자료만 쓴다.
 */
export function SignalDrawerSections({
  lang,
  items,
  shipIds,
  newsPool = [],
  marketLinks,
  onSelect,
  onFlyToCoords,
  defenseDocs = null,
  ukmtoIncidents,
  ukmtoStatus,
  onOpenUkmtoAlertA4,
  onOpenUkmtoBrief,
  convergenceObservations = EMPTY_CONVERGENCE_OBSERVATIONS,
  stateMediaFeed = EMPTY_STATE_MEDIA_FEED,
  pill,
  showCategoryTabs,
  initialSignalCategory,
  initialFlashCategory,
  loading = false,
}: SignalDrawerSectionsProps) {
  const en = lang === "en";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const [signalCategory, setSignalCategory] = useState<DeskSignalCategory>(
    initialSignalCategory ?? (initialFlashCategory === "field" ? "security" : "all"),
  );
  const [fallbackUkmto, setFallbackUkmto] = useState<UkmtoIncidentPoint[] | null>(null);
  const [fallbackUkmtoStatus, setFallbackUkmtoStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [defenseA4, setDefenseA4] = useState<DefenseA4Open | null>(null);
  const [crinkTag, setCrinkTag] = useState<CrinkInboxTag | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);

  /**
   * 이미 받아 둔 공식 문서(`/api/official-docs`) — 15분 캐시를 국방부·보고서함·싱크탱크가 함께 쓴다.
   * 알약으로 그 부분을 열 때만 쓰고, 따로 폴링하지 않는다(추가 유료 API 0원).
   */
  const officialDocs = usePolledOfficialDocs();
  const defenseSourceDocs = defenseDocs ?? officialDocs;

  const physical = useFlashPhysical(items);
  const verdictById = useMemo(() => {
    const out = new Map<string, FlashVerdict>();
    for (const it of items) out.set(it.id, flashVerdictFor(it, newsPool, undefined, physical).info.verdict);
    return out;
  }, [items, newsPool, physical]);

  const sorted = useMemo(() => {
    const byTime = items.filter((it) => isDeskInboxEligible(it)).sort((a, b) => b.at - a.at);
    const { pinned, rest } = pinMarketLinked(
      byTime,
      (id) => marketLinks?.has(id) ?? false,
      PINNED_MARKET_LIMIT,
    );
    const rank = new Map<string, number>();
    for (const i of rest) rank.set(i.id, VERDICT_ORDER.indexOf(verdictById.get(i.id) ?? "nodata"));
    const gs: Array<{ cat: DeskGroupId; items: StackItem[] }> = DESK_CATEGORY_ORDER.map((cat) => ({
      cat,
      items: rest
        .filter((i) => deskCategory(i, shipIds.has(i.id)) === cat)
        .sort((a, b) => (rank.get(a.id) ?? 3) - (rank.get(b.id) ?? 3)),
    })).filter((g) => g.items.length > 0);
    return [...pinned, ...gs.flatMap((g) => g.items)];
  }, [items, shipIds, marketLinks, verdictById]);

  const greyzoneById = useMemo(() => {
    const out = new Map<string, AllianceGreyzoneSignal>();
    for (const it of sorted) {
      const sig = detectAllianceGreyzoneSignal({
        title: it.titleEn ?? it.title,
        titleKo: it.title,
        summary: it.detailEn ?? it.detail ?? null,
        bodyKo: it.detail ?? null,
        link: it.url ?? null,
        source: it.sourceLabel ?? null,
        publisher: it.sourceLabel ?? null,
        category: it.feedTopic ?? null,
      });
      if (sig) out.set(it.id, sig);
    }
    return out;
  }, [sorted]);

  const traderTriggerById = useMemo(() => {
    const out = new Map<string, TraderTriggerClassification>();
    for (const it of sorted) {
      const hit = classifyTraderTrigger({
        title: it.titleEn ?? it.title,
        titleKo: it.title,
        summary: it.detailEn ?? it.detail ?? undefined,
        link: it.url ?? null,
        source: it.sourceLabel ?? null,
        publisher: it.sourceLabel ?? null,
      });
      if (hit) out.set(it.id, hit);
    }
    return out;
  }, [sorted]);

  const signalCategoryById = useMemo(() => {
    const out = new Map<string, PrimaryAxis>();
    for (const it of sorted) {
      if (classifyFlashItem(it) === "field") {
        out.set(it.id, "security");
        continue;
      }
      out.set(
        it.id,
        classifyPrimaryAxis({
          url: it.url,
          title: [it.title, it.titleEn].filter(Boolean).join(" "),
          summary: [it.detail, it.detailEn].filter(Boolean).join(" "),
        }),
      );
    }
    return out;
  }, [sorted]);

  const milSignalById = useMemo(() => {
    const out = new Map<string, boolean>();
    for (const it of sorted) {
      out.set(it.id, classifyMilitaryMovementItem(it).isMilitaryMovement);
    }
    return out;
  }, [sorted]);

  /* ── UKMTO ── */
  const parentUkmto = ukmtoIncidents ?? null;
  const parentUkmtoState: "idle" | "loading" | "ok" | "error" =
    ukmtoStatus ?? (parentUkmto && parentUkmto.length > 0 ? "ok" : "idle");
  const parentUkmtoReady =
    parentUkmto != null && (parentUkmto.length > 0 || parentUkmtoState === "ok" || parentUkmtoState === "loading");
  const wantsUkmtoTop = signalCategory === "ukmto" || signalCategory === "all";
  /** 장이 열려 있고(알약이 ukmto이거나 카테고리 탭이 ukmto) 지구본 목록이 없을 때만 단발 조회 */
  const needFallbackUkmto =
    (pill == null ? wantsUkmtoTop : pill === "ukmto") && !parentUkmtoReady && fallbackUkmto == null;
  useEffect(() => {
    if (!needFallbackUkmto) return undefined;
    let cancelled = false;
    setFallbackUkmtoStatus((cur) => (cur === "loading" ? cur : "loading"));
    void loadUkmtoDeskIncidents().then((list) => {
      if (cancelled) return;
      if (list) {
        setFallbackUkmto(list);
        setFallbackUkmtoStatus("ok");
      } else {
        setFallbackUkmtoStatus("error");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [needFallbackUkmto]);
  const ukmtoList = parentUkmtoReady ? (parentUkmto ?? EMPTY_UKMTO) : (fallbackUkmto ?? EMPTY_UKMTO);
  const ukmtoDeskLoading =
    signalCategory === "ukmto" &&
    ukmtoList.length === 0 &&
    (parentUkmtoReady ? parentUkmtoState === "loading" : fallbackUkmtoStatus !== "ok" && fallbackUkmtoStatus !== "error");
  const ukmtoDeskError =
    signalCategory === "ukmto" &&
    ukmtoList.length === 0 &&
    !ukmtoDeskLoading &&
    (parentUkmtoReady ? parentUkmtoState === "error" : fallbackUkmtoStatus === "error");
  const ukmtoRows = useMemo(
    () => buildUkmtoDeskRows(selectLatestUkmtoForDesk(ukmtoList), en ? "en" : "ko"),
    [ukmtoList, en],
  );
  const defenseRows = useMemo(
    () => buildDefenseDeskRows(defenseSourceDocs, en ? "en" : "ko"),
    [defenseSourceDocs, en],
  );

  const categoryCounts = useMemo(() => {
    const out: Record<DeskSignalCategory, number> = {
      all: sorted.length,
      macro: 0,
      energy: 0,
      trade: 0,
      security: 0,
      ukmto: ukmtoRows.length,
      defense: defenseRows.length,
      mil: 0,
    };
    for (const it of sorted) {
      const cat = signalCategoryById.get(it.id) ?? "macro";
      out[cat] += 1;
      if (milSignalById.get(it.id)) out.mil += 1;
    }
    return out;
  }, [sorted, signalCategoryById, milSignalById, ukmtoRows, defenseRows]);

  const categoryItems = useMemo(
    () =>
      signalCategory === "all"
        ? sorted
        : signalCategory === "ukmto" || signalCategory === "defense"
          ? []
          : signalCategory === "mil"
            ? sorted.filter((it) => milSignalById.get(it.id) === true)
            : sorted.filter((it) => (signalCategoryById.get(it.id) ?? "macro") === signalCategory),
    [sorted, signalCategoryById, milSignalById, signalCategory],
  );
  const isDocCategory = signalCategory === "ukmto" || signalCategory === "defense";
  const isMilCategory = signalCategory === "mil";
  const axisCategory: PrimaryAxisFilter = isDocCategory || isMilCategory ? "all" : signalCategory;
  const categorySorted = isMilCategory ? categoryItems : axisCategory === "all" ? sorted : categoryItems;
  const hasUrgentBoard = useMemo(() => {
    const triggers = categorySorted.filter((it) => traderTriggerById.has(it.id) || greyzoneById.has(it.id)).length;
    if (triggers > 0) return true;
    return isUrgentSignalSummary(urgentSignalSummary({ items: categorySorted, links: marketLinks, limit: 1 }));
  }, [categorySorted, traderTriggerById, greyzoneById, marketLinks]);

  const crinkRows = useMemo(
    () => buildCrinkInboxRows({ items, news: newsPool ?? [], limit: 80 }),
    [items, newsPool],
  );
  const crinkCounts = useMemo(() => countInboxRowsByTag(crinkRows), [crinkRows]);

  const openUkmtoRow = (row: UkmtoDeskRow) => {
    openUkmtoDeskRow(row, { onOpenUkmtoAlertA4, onOpenUkmtoBrief, onFlyToCoords });
  };
  const ukmtoRowOpenable = Boolean(onOpenUkmtoAlertA4);

  /* ── 인물·보고서함·싱크탱크 (옛 voices / reports 탭) ── */
  const keyVoices = useMemo(() => {
    const rows = keyVoicesFrom(
      sorted.map((it) => ({
        id: it.id,
        title: it.title,
        titleEn: it.titleEn,
        source: it.sourceLabel ?? null,
        url: it.url ?? null,
        at: it.at,
        lat: it.lat,
        lng: it.lng,
        // 새 번역 호출 없이 이미 받아 둔 제목을 그대로 쓴다
        headlineKo: en ? null : it.title,
        headlineEn: it.titleEn ?? it.title,
      })),
      { lang: en ? "en" : "ko", now },
    );
    return { all: rows, strip: spreadVoices(rows, 2) };
  }, [sorted, en, now]);
  /** 기존 하단 「인물동향」 탭 — 이미 받아 둔 뉴스 풀에서 이름이 잡힌 기사만 */
  const peopleNews = useMemo(
    () => peopleNewsFrom([...(newsPool ?? [])], lang, 40),
    [newsPool, lang],
  );
  const diplomacyThreads = useDiplomacyThreads();
  const newDocs = useNewOfficialDocs();
  const openThread = diplomacyThreads.find((t) => t.id === threadId) ?? null;
  const openDoc = newDocs.find((d) => d.id === docId) ?? null;
  const threadLeadDoc = openThread?.docs[openThread.docs.length - 1] ?? null;
  const threadLeadHasText = Boolean(threadLeadDoc?.summary?.trim());
  const selectThread = (id: string) => {
    setDocId(null);
    setThreadId(id);
  };
  const selectDoc = (id: string) => {
    setThreadId(null);
    setDocId(id);
  };
  const threadBriefInput = useMemo(
    () => (openThread ? briefInputOfThread(openThread, en) : null),
    [openThread, en],
  );

  const showBoard = pill == null ? !crinkTag && !isDocCategory && !isMilCategory : pill === "board";
  const showGreyzone = pill == null ? !crinkTag && !isDocCategory && greyzoneById.size > 0 : false;
  const showUkmto = pill == null ? signalCategory === "ukmto" || (signalCategory === "all" && ukmtoRows.length > 0) : pill === "ukmto";
  const showDefense = pill == null ? signalCategory === "defense" : pill === "defense";
  const showMilObserver = pill == null ? signalCategory === "mil" : pill === "mil";
  const showMilList = pill == null ? signalCategory === "mil" && categoryItems.length > 0 : pill === "mil" && categoryItems.length > 0;
  const showTrader = pill == null ? !isDocCategory : pill === "board";
  const showCrink = pill == null ? !isDocCategory : pill === "board";
  const showPrimary = pill == null ? !crinkTag && !isDocCategory && hasUrgentBoard : pill === "primary";
  const showVoiceStrip = pill === "voices";
  const showShelf = pill === "shelf";
  const showThinkTank = pill === "thinktank";
  const showEarlyWarning = pill === "early";
  const drawChips = showCategoryTabs ?? pill == null;

  return (
    <div data-signal-drawer-sections data-signal-pill={pill}>
      {drawChips ? (
        <div
          className="flex shrink-0 items-stretch gap-1 overflow-x-auto border-b border-cv-termLine bg-cv-termPanel px-2 py-1.5"
          role="tablist"
          aria-label={en ? "Flash categories" : "속보 카테고리"}
          data-desk-signal-tabs
        >
          {DESK_SIGNAL_CATEGORY_TABS.map((id) => {
            const on = signalCategory === id;
            const count = categoryCounts[id];
            const label = en ? DESK_SIGNAL_CATEGORY_LABEL[id].en : DESK_SIGNAL_CATEGORY_LABEL[id].ko;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={on}
                title={
                  id === "ukmto"
                    ? en
                      ? UKMTO_DESK_GUIDE.en
                      : UKMTO_DESK_GUIDE.ko
                    : id === "defense"
                      ? en
                        ? DEFENSE_DESK_GUIDE.en
                        : DEFENSE_DESK_GUIDE.ko
                      : undefined
                }
                onClick={() => {
                  setSignalCategory(id);
                  if (crinkTag) setCrinkTag(null);
                }}
                data-desk-cat-tab={id}
                data-desk-cat-count={count}
                className={`flex shrink-0 items-baseline gap-1 whitespace-nowrap rounded-[2px] border px-1.5 py-1 font-mono text-micro leading-none transition-colors ${
                  on
                    ? "border-cv-amber bg-cv-amber/15 font-bold text-cv-amberText"
                    : "border-cv-termLine bg-cv-termBg font-medium text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText"
                }`}
              >
                <span>{label}</span>
                <span className="font-mono tabular-nums" style={{ color: on ? TERM_AMBER : TERM_MUTED, fontWeight: on ? 700 : 400 }}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* 군사동향 — 훈련 연장·다중 축 수렴 관측 */}
      {showMilObserver ? (
        <section
          aria-label={en ? "Exercise extension & convergence watch" : "훈련 연장·다중 축 수렴 관측"}
          data-desk-mil-observer
          className="border-b border-cv-termLine px-3 py-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-amberText">
              {en ? "Exercise extension · convergence watch" : "훈련 연장 · 다중 축 수렴 관측"}
            </span>
            <span className="font-mono text-micro tabular-nums text-cv-termMuted" data-desk-mil-observer-count>
              {convergenceObservations.length}
            </span>
          </div>
          {convergenceObservations.length > 0 ? (
            <ul className="mt-1.5 space-y-1.5">
              {convergenceObservations.slice(0, 4).map((obs) => (
                <li
                  key={obs.id}
                  data-desk-mil-observer-row={obs.id}
                  className="rounded-[2px] border border-amber-500/40 bg-amber-500/10 p-2"
                >
                  <div className="text-[12px] font-semibold text-amber-200">
                    {en ? obs.titleEn : obs.titleKo} · {en ? obs.labelEn : obs.labelKo}
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {obs.axes.map((ax) => (
                      <span
                        key={ax}
                        className="rounded-[2px] border border-amber-500/40 px-1 font-mono text-micro text-amber-100/90"
                      >
                        {en ? CONVERGENCE_AXIS_LABEL[ax].en : CONVERGENCE_AXIS_LABEL[ax].ko}
                      </span>
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-amber-50/90">{en ? obs.textEn : obs.textKo}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-[11px] text-cv-termMuted" data-desk-mil-observer-empty>
              {en ? "No exercise extension or multi-axis convergence observed right now" : "지금은 관측된 훈련 연장·다중 축 수렴 없음"}
            </p>
          )}
        </section>
      ) : null}

      {/* 인물 — 이미 받아 둔 속보 제목에 이름이 잡힌 현직자 */}
      {showVoiceStrip ? (
        keyVoices.all.length > 0 ? (
          <KeyVoiceStrip
            voices={keyVoices.strip}
            total={keyVoices.all.length}
            en={en}
            now={now}
            onOpenEvent={(voice: KeyVoice) => onSelect(voice.itemId)}
          />
        ) : (
          <DeskEmpty text={en ? "No current leaders are named in today's flashes." : "오늘 속보에 이름이 잡힌 현직 인물이 없습니다."} />
        )
      ) : null}
      {showVoiceStrip ? (
        <LeadershipTrendsPanel lang={lang} peopleNews={peopleNews} now={now} />
      ) : null}

      {/* 보고서함 — 연례 보고서 노트 선반(아카이브 아님) + 공식 기록 선반 */}
      {showShelf ? (
        <>
          <AnnualReportShelf en={en} />
          <OfficialRecordsStrip en={en} />
        </>
      ) : null}

      {/* 싱크탱크·의회 청문·정보기관 발표, 동맹국 핵 감시, 신규 공식 문서·외교 가닥 */}
      {showThinkTank ? (
        <>
          <AlliedNuclearWatchPanel en={en} items={newsPool ?? []} />
          <ThinkTankBriefStrip items={newsPool ?? []} docs={officialDocs} signals={items} en={en} onOpenSignal={onSelect} />
          <div className="px-3 pb-3">
            <NewDocsNavGroup docs={newDocs} en={en} selectedId={openDoc?.id ?? null} onSelect={selectDoc} />
            <DiplomacyNavGroup threads={diplomacyThreads} en={en} selectedId={openThread?.id ?? null} onSelect={selectThread} />
          </div>
        </>
      ) : null}

      {/* UKMTO */}
      {showUkmto ? (
        <section
          aria-label={en ? UKMTO_DESK_GUIDE.en : UKMTO_DESK_GUIDE.ko}
          data-ukmto-desk
          data-ukmto-top={signalCategory === "all" ? "1" : undefined}
        >
          <p
            className="flex items-baseline gap-1.5 border-b px-3 py-1.5 font-mono text-micro font-semibold leading-snug"
            style={{ borderColor: TERM_LINE, color: TERM_AMBER }}
          >
            <span className="min-w-0 flex-1" data-ukmto-guide>
              {en ? UKMTO_DESK_GUIDE.en : UKMTO_DESK_GUIDE.ko}
            </span>
            {signalCategory === "all" ? (
              <button
                type="button"
                onClick={() => {
                  setSignalCategory("ukmto");
                  if (crinkTag) setCrinkTag(null);
                }}
                className="shrink-0 border px-1 font-mono text-micro leading-[1.35] transition-colors hover:border-cv-amber/60 hover:text-cv-amberText"
                style={{ borderColor: TERM_LINE, color: TERM_MUTED }}
                data-ukmto-show-all
              >
                {en ? `All ${ukmtoRows.length} ↗` : `전체 ${ukmtoRows.length}건 ↗`}
              </button>
            ) : (
              <span className="shrink-0 tabular-nums" style={{ color: TERM_MUTED }} data-ukmto-count>
                {ukmtoRows.length}
              </span>
            )}
          </p>
          {signalCategory === "ukmto" && ukmtoDeskLoading && ukmtoRows.length === 0 ? (
            <NewsFeedSkeleton en={en} rows={4} tone="terminal" />
          ) : null}
          {signalCategory === "ukmto" && ukmtoDeskError && ukmtoRows.length === 0 ? (
            <DeskEmpty text={en ? UKMTO_DESK_ERROR.en : UKMTO_DESK_ERROR.ko} />
          ) : null}
          {signalCategory === "ukmto" && !ukmtoDeskLoading && !ukmtoDeskError && ukmtoRows.length === 0 ? (
            <DeskEmpty text={en ? UKMTO_DESK_EMPTY.en : UKMTO_DESK_EMPTY.ko} />
          ) : null}
          {ukmtoRows.length > 0 ? (
            <ul data-ukmto-list>
              {(signalCategory === "all" && pill == null ? ukmtoRows.slice(0, UKMTO_ALL_TOP_LIMIT) : ukmtoRows).map((row) => (
                <UkmtoDeskRowItem key={row.id} row={row} en={en} now={now} openable={ukmtoRowOpenable} onOpen={openUkmtoRow} />
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {/* 국방부 */}
      {showDefense ? (
        <section aria-label={en ? DEFENSE_DESK_GUIDE.en : DEFENSE_DESK_GUIDE.ko} data-defense-desk>
          <p
            className="flex items-baseline gap-1.5 border-b px-3 py-1.5 font-mono text-micro font-semibold leading-snug"
            style={{ borderColor: TERM_LINE, color: TERM_AMBER }}
          >
            <span className="min-w-0 flex-1" data-defense-guide>
              {en ? DEFENSE_DESK_GUIDE.en : DEFENSE_DESK_GUIDE.ko}
            </span>
            <span className="shrink-0 tabular-nums" style={{ color: TERM_MUTED }} data-defense-count>
              {defenseRows.length}
            </span>
          </p>
          {/* 최근 DoD 조달 계약 — USAspending.gov 공식 API(키 불필요), 원문 링크·SAM.gov 비활성 상태 포함 */}
          <DodContractsPanel en={en} />
          {defenseRows.length === 0 ? (
            <DeskEmpty text={en ? DEFENSE_DESK_EMPTY.en : DEFENSE_DESK_EMPTY.ko} />
          ) : (
            <ul data-defense-list>
              {defenseRows.map((row, i) => (
                <DefenseDeskRowItem
                  key={row.id}
                  row={row}
                  en={en}
                  now={now}
                  onOpen={() => openDefenseDeskRow(defenseRows, i, { onOpenA4: setDefenseA4 })}
                />
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* 군사동향 목록 */}
      {showMilList ? (
        <section
          aria-label={en ? "Military movement signals" : "군사동향 시그널"}
          data-desk-mil-list
          className="border-b border-cv-termLine px-3 py-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-termText2">
              {en ? "Military movement signals" : "군사 이동·전개·훈련 시그널"}
            </span>
            <span className="font-mono text-micro tabular-nums text-cv-termMuted" data-desk-mil-list-count>
              {categoryItems.length}
            </span>
          </div>
          <ul className="mt-1.5 space-y-1.5">
            {categoryItems.slice(0, 20).map((it) => {
              const sig = classifyMilitaryMovementItem(it);
              const kindLabel = sig.kind ? (en ? MILITARY_MOVEMENT_KIND_LABEL[sig.kind].en : MILITARY_MOVEMENT_KIND_LABEL[sig.kind].ko) : "";
              return (
                <li key={it.id} data-desk-mil-row={it.id} className="border-l-2 border-cv-amber/60 pl-1.5">
                  <button type="button" onClick={() => onSelect(it.id)} className="block w-full text-left hover:underline">
                    <span className="font-mono text-micro uppercase tracking-wide text-cv-amberText">
                      {kindLabel}
                      {it.place ? ` · ${it.place}` : ""}
                    </span>
                    <span className="block text-[12px] leading-snug text-cv-termText">{en ? (it.titleEn ?? it.title) : it.title}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* 시그널 보드 */}
      {showBoard ? (
        <FlashDeskSignalBoard
          en={en}
          lang={lang}
          now={now}
          items={categorySorted}
          links={marketLinks}
          triggerCount={
            axisCategory === "all" && !isMilCategory
              ? traderTriggerById.size
              : categoryItems.filter((it) => traderTriggerById.has(it.id)).length
          }
          greyzoneCount={
            axisCategory === "all" && !isMilCategory
              ? greyzoneById.size
              : categoryItems.filter((it) => greyzoneById.has(it.id)).length
          }
          newsPool={newsPool}
          category={axisCategory}
          onSelect={onSelect}
        />
      ) : null}

      {/* 회색지대 드론·영공 침범 / 동맹 조약·NATO 4·5조 신호 */}
      {showGreyzone ? (
        <section
          className="border-b border-cv-termLine px-3 py-1.5"
          style={{ background: TERM_RAISED }}
          data-flash-greyzone-signals
        >
          <p className="font-mono text-micro font-bold uppercase tracking-[0.12em]" style={{ color: TERM_AMBER }}>
            {en ? "Grey-zone · alliance treaty signals" : "회색지대 · 동맹 조항 신호"}
            <span className="ml-1.5 tabular-nums" style={{ color: TERM_MUTED }}>
              {greyzoneById.size}
            </span>
          </p>
          <ul className="mt-1 space-y-1.5">
            {[...greyzoneById.entries()].slice(0, 4).map(([id, sig]) => {
              const it = sorted.find((row) => row.id === id);
              const tone = greyzoneTone(sig);
              return (
                <li
                  key={id}
                  className="border-l-2 pl-1.5"
                  style={{ borderColor: tone.color }}
                  data-flash-greyzone-row={sig.kind}
                  data-flash-greyzone-phase={sig.phase}
                >
                  <div className="flex flex-wrap items-center gap-1 font-mono text-micro leading-none">
                    <span
                      className="border px-1 font-bold leading-[1.35]"
                      style={{ borderColor: tone.border, color: tone.color, background: tone.bg }}
                      title={en ? sig.summaryEn : sig.summaryKo}
                      data-flash-greyzone-badge={sig.kind}
                    >
                      {en ? ALLIANCE_GREYZONE_BADGE[sig.kind].en : ALLIANCE_GREYZONE_BADGE[sig.kind].ko}
                    </span>
                    <span
                      className="border px-1 font-bold leading-[1.35]"
                      style={{
                        borderColor: tone.border,
                        color: sig.phase === "triggered" ? "#02040a" : tone.color,
                        background: sig.phase === "triggered" ? "#ef4444" : tone.bg,
                      }}
                      data-flash-greyzone-kind-chip={sig.kind}
                    >
                      {en ? ALLIANCE_GREYZONE_CHIP[sig.kind].en : ALLIANCE_GREYZONE_CHIP[sig.kind].ko}
                    </span>
                    <span
                      className="border px-1 font-semibold leading-[1.35]"
                      style={{ borderColor: TERM_LINE, color: TERM_BODY, background: TERM_PANEL }}
                      data-flash-greyzone-chip
                    >
                      {en ? ALLIANCE_GREYZONE_PHASE_LABEL[sig.phase].en : ALLIANCE_GREYZONE_PHASE_LABEL[sig.phase].ko}
                    </span>
                    <span className="leading-none" style={{ color: TERM_MUTED }}>
                      {en ? ALLIANCE_GREYZONE_THEATER_LABEL[sig.theater].en : ALLIANCE_GREYZONE_THEATER_LABEL[sig.theater].ko}
                    </span>
                  </div>
                  {it ? (
                    <button
                      type="button"
                      onClick={() => onSelect(it.id)}
                      className="mt-0.5 block w-full truncate text-left font-sans text-micro font-semibold leading-snug text-cv-termText hover:underline"
                    >
                      {it.title}
                    </button>
                  ) : null}
                  <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-micro leading-none">
                    {sig.relatedSymbols.map((symbol) => (
                      <span
                        key={symbol}
                        className="border px-1 font-semibold leading-[1.35]"
                        style={{
                          borderColor: "rgba(245,158,11,0.5)",
                          color: "#f59e0b",
                          background: "rgba(245,158,11,0.10)",
                        }}
                        data-flash-greyzone-symbol={symbol}
                      >
                        {symbol}
                      </span>
                    ))}
                    <span className="text-micro leading-snug" style={{ color: TERM_MUTED }}>
                      {en ? ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT.en : ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT.ko}
                    </span>
                    {sig.sourceUrl ? (
                      <a
                        href={sig.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="border px-1 leading-[1.35] transition-colors hover:border-cv-amber/60 hover:text-cv-amberText"
                        style={{ borderColor: TERM_LINE, color: TERM_MUTED }}
                        data-flash-greyzone-source
                      >
                        {en ? "Original ↗" : "원문 ↗"}
                      </a>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* 트레이더 선행 트리거 */}
      {showTrader ? (
        <TraderTriggersStrip
          items={newsPool ?? []}
          lang={lang}
          tone="terminal"
          now={now}
          onOpenSignal={(signal) => onSelect(signal.id)}
        />
      ) : null}

      {/* CRINK 필터 칩 */}
      {showCrink ? (
        <CrinkInboxSection
          rows={crinkRows}
          counts={crinkCounts}
          tag={crinkTag}
          onTagChange={setCrinkTag}
          en={en}
          onSelectItem={onSelect}
        />
      ) : null}

      {pill == null && !crinkTag && !isDocCategory && loading && sorted.length === 0 ? (
        <NewsFeedSkeleton en={en} rows={4} tone="terminal" />
      ) : null}
      {pill == null && !crinkTag && !loading && categoryItems.length === 0 && signalCategory !== "all" && !isDocCategory ? (
        <DeskEmpty
          text={
            en
              ? `No ${DESK_SIGNAL_CATEGORY_LABEL[signalCategory].en} flash right now.`
              : `지금은 ${DESK_SIGNAL_CATEGORY_LABEL[signalCategory].ko} 급보가 없습니다.`
          }
        />
      ) : null}

      {/* 1차 원문 · 검증 보도 · 연관 심볼 */}
      {showPrimary ? (
        <div className="border-t border-cv-termLine" data-flash-inbox-primary-feed>
          <p className="px-3 pt-2 font-mono text-micro font-bold uppercase tracking-[0.14em] text-cv-amberText">
            {en ? "Primary records · verified reports · reference symbols" : "1차 원문 · 검증 보도 · 연관 심볼"}
          </p>
          <PrimaryRecordFeed
            en={en}
            lang={lang}
            items={sorted}
            newsPool={newsPool}
            category={axisCategory}
            limit={pill === "primary" ? 20 : 5}
            embedded
          />
        </div>
      ) : null}

      {/* 조기경보 — D-Day 통합 징후 타임라인 · 시장 공포 축 · 국영통신사 동시 논조 변화 · 2차 배선 레이어 4종 */}
      {showEarlyWarning ? (
        <div data-desk-early-warning className="space-y-2">
          <UnifiedPreEventTimelinePanel
            lang={lang}
            newsPool={newsPool}
            stateMediaFeed={stateMediaFeed}
            enabled={pill === "early"}
          />
          {/* ② BGP 경로 이상 · ② AIS 끄기 · ③ 공역 텅 빔 · ③ 레이스트랙 원형 체공 */}
          <EarlyWarningLayersPanel
            lang={lang}
            enabled={pill === "early"}
            onFlyToCoords={onFlyToCoords}
          />
        </div>
      ) : null}

      {/* 공식 원문 A4 — 국방부 목록에서 연다 */}
      {defenseA4 ? (
        <OfficialRecordA4Modal
          en={en}
          records={defenseA4.records}
          initialIndex={defenseA4.initialIndex}
          onClose={() => setDefenseA4(null)}
        />
      ) : null}

      {/* 신규 공식 문서 — 화면을 덮는 양피지 창 */}
      {openDoc ? (
        <DeskFullscreenSheet
          open
          onClose={() => setDocId(null)}
          eyebrow={en ? "New official document" : "신규 공식 문서"}
          title={openDoc.title}
          meta={[
            en ? issuerNameEn(openDoc.issuerId) : issuerNameKo(openDoc.issuerId),
            briefKindLabel(openDoc.kind, en),
            openDoc.publishedAt ? openDoc.publishedAt.slice(0, 10) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          en={en}
          testId="doc"
        >
          <div className="space-y-4">
            <div className="mx-auto w-full max-w-[60rem]">
              <DocOriginalReader key={openDoc.id} doc={openDoc} en={en} newsPool={newsPool} />
            </div>
          </div>
        </DeskFullscreenSheet>
      ) : null}

      {/* 외교·협상 가닥 */}
      {openThread ? (
        <DeskFullscreenSheet
          open
          onClose={() => setThreadId(null)}
          eyebrow={en ? "Diplomacy thread" : "외교·협상"}
          title={threadTitle(openThread, en)}
          meta={`${openThread.firstAt} ~ ${openThread.lastAt} · ${
            en ? `${openThread.docs.length} statements` : `성명·발표 ${openThread.docs.length}건`
          }`}
          en={en}
          testId="thread"
        >
          <div className="mx-auto w-full max-w-[60rem] space-y-4">
            {threadLeadDoc ? <DocOriginalBlock doc={threadLeadDoc} en={en} /> : null}
            <OurReadingSection en={en}>
              {threadBriefInput && threadLeadHasText ? (
                <OfficialDocBriefPanel input={threadBriefInput} en={en} />
              ) : (
                <p className="text-micro leading-snug" style={{ color: "#5B4F3D" }}>
                  {en
                    ? "No statement text was collected for this thread, so no reading was written."
                    : "이 가닥에서 수집된 성명 본문이 없어 우리 정리를 만들지 않았습니다."}
                </p>
              )}
            </OurReadingSection>
            <DiplomacyThreadView thread={openThread} en={en} onBack={() => setThreadId(null)} embedded />
          </div>
        </DeskFullscreenSheet>
      ) : null}
    </div>
  );
}

/** 탭에 보여 줄 것이 없을 때 한 줄 */
function DeskEmpty({ text }: { text: string }) {
  return (
    <p className="px-3 py-6 text-center text-micro leading-snug" style={{ color: TERM_MUTED }} data-desk-empty>
      {text}
    </p>
  );
}

/** 국방부 한 행 — UTC/상대 시각·발행기관 배지·공식 사진/영상 표시·제목(한/영). 누르면 A4 원문 창 */
function DefenseDeskRowItem({
  row,
  en,
  now,
  onOpen,
}: {
  row: DefenseDeskRow;
  en: boolean;
  now: number;
  onOpen: (row: DefenseDeskRow) => void;
}) {
  const at = row.at;
  return (
    <li className="border-b" style={{ borderColor: TERM_ROW }} data-defense-row={row.id}>
      <button
        type="button"
        onClick={() => onOpen(row)}
        title={en ? "Open the official document (A4)" : "공식 원문 창(A4) 열기"}
        className="flex w-full flex-col px-3.5 py-2 text-left transition-colors hover:bg-[#1e293b]"
      >
        <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono text-micro leading-none">
          <span className="shrink-0 tabular-nums text-cv-termMuted" data-defense-time>
            {at != null ? `${utcStamp(at)} UTC` : en ? "Time n/a" : "시각 미상"}
          </span>
          <span
            className="shrink-0 border px-1.5 py-[2px] font-sans text-meta font-bold leading-none"
            style={{ borderColor: "rgba(245,158,11,0.55)", color: "#f59e0b", background: "rgba(245,158,11,0.10)" }}
            data-defense-agency
          >
            {row.agencyLabel}
          </span>
          {row.hardFlash ? (
            <span
              className="shrink-0 border px-1 py-[2px] font-mono text-micro font-bold uppercase leading-none"
              style={{ borderColor: "rgba(239,68,68,0.65)", color: "#fca5a5", background: "rgba(239,68,68,0.14)" }}
              data-defense-hardflash
            >
              {en ? "HARD FLASH" : "하드급보"}
            </span>
          ) : null}
          {row.media ? (
            <span
              className="shrink-0 border px-1 py-[2px] font-mono text-micro font-bold leading-none"
              style={{ borderColor: TERM_LINE, color: TERM_BODY, background: TERM_PANEL }}
              data-defense-media={row.media}
            >
              {row.media === "video" ? (en ? "▶ VIDEO" : "▶ 영상") : en ? "▣ PHOTO" : "▣ 사진"}
            </span>
          ) : null}
          {at != null ? (
            <span className="ml-auto shrink-0 tabular-nums" style={{ color: TERM_AMBER_SOLID }} data-defense-ago>
              {ago(at, now, en)}
            </span>
          ) : null}
        </span>
        <span className="mt-1 block font-sans text-body font-bold leading-[1.35] tracking-[-0.01em] text-cv-termText" data-defense-title>
          <span className="line-clamp-2">{row.title}</span>
        </span>
      </button>
    </li>
  );
}

/** UKMTO 한 행 — 유형 배지·UKMTO 번호·UTC/상대 시각·제목(한/영)·선박·한국어 핵심 요약·접힌 영문 원문·좌표 */
function UkmtoDeskRowItem({
  row,
  en,
  now,
  openable,
  onOpen,
}: {
  row: UkmtoDeskRow;
  en: boolean;
  now: number;
  openable: boolean;
  onOpen: (row: UkmtoDeskRow) => void;
}) {
  const tone = UKMTO_DESK_TONE[row.tone];
  const at = row.at;
  const clickable = row.coords != null || openable;
  return (
    <li className="border-b" style={{ borderColor: TERM_ROW }} data-ukmto-row={row.id} data-ukmto-tone={row.tone}>
      <div className="flex w-full flex-col px-3.5 py-2">
        <button
          type="button"
          onClick={() => onOpen(row)}
          disabled={!clickable}
          title={
            !clickable
              ? undefined
              : row.coords
                ? en
                  ? "Fly to this alert on the globe and open the UKMTO official alert"
                  : "지구본을 이 위치로 옮기고 UKMTO 공식 공문 열기"
                : en
                  ? "Open the UKMTO official alert"
                  : "UKMTO 공식 공문 열기"
          }
          className="flex w-full flex-col text-left transition-colors hover:text-cv-amberText disabled:cursor-default disabled:hover:text-inherit"
        >
          <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono text-micro leading-none">
            <span className="shrink-0 tabular-nums text-cv-termMuted" data-ukmto-time>
              {at != null ? `${utcStamp(at)} UTC` : en ? "Time n/a" : "시각 미상"}
            </span>
            <span
              className="shrink-0 border px-1.5 py-[2px] font-sans text-meta font-bold leading-none"
              style={{ borderColor: tone.border, color: tone.color, background: tone.bg }}
              data-ukmto-type-badge
            >
              {row.typeLabel}
            </span>
            {row.incidentNo ? (
              <span className="shrink-0 tabular-nums" style={{ color: TERM_MUTED }} data-ukmto-incident-no>
                UKMTO № {row.incidentNo}
              </span>
            ) : null}
            {at != null ? (
              <span className="ml-auto shrink-0 tabular-nums" style={{ color: TERM_AMBER_SOLID }} data-ukmto-ago>
                {ago(at, now, en)}
              </span>
            ) : null}
          </span>
          <span className="mt-1 block font-sans text-body font-bold leading-[1.35] tracking-[-0.01em] text-cv-termText" data-ukmto-title>
            <span className="line-clamp-2">{row.title}</span>
          </span>
          {row.vesselLabel ? (
            <span className="mt-0.5 block font-mono text-micro leading-snug text-cv-termMuted" data-ukmto-vessel>
              {row.vesselLabel}
            </span>
          ) : null}
        </button>
        {row.detail ? (
          en ? (
            <span className="mt-1 block font-sans text-caption font-medium leading-[1.5]" style={{ color: TERM_BODY }} data-ukmto-detail>
              <span className="line-clamp-3">{row.detail}</span>
            </span>
          ) : (
            <div className="mt-1" data-ukmto-ko>
              {row.summaryKo ? (
                <p className="block font-sans text-caption font-semibold leading-[1.45] text-cv-termText" data-ukmto-summary>
                  {row.summaryKo}
                </p>
              ) : null}
              <details className="mt-1" data-ukmto-original>
                <summary className="cursor-pointer font-mono text-micro leading-none" style={{ color: TERM_MUTED }}>
                  {row.summaryKo ? "영문 원문 보기" : "영문 원문"}
                </summary>
                <p lang="en" className="mt-1 block font-sans text-caption font-medium leading-[1.5]" style={{ color: TERM_BODY }} data-ukmto-detail>
                  {row.detail}
                </p>
              </details>
            </div>
          )
        ) : null}
        <span className="mt-1 block font-mono text-micro leading-none" style={{ color: TERM_MUTED }}>
          {row.coords ? (
            <span className="tabular-nums" data-ukmto-coords>
              <span aria-hidden>⌖ </span>
              {coordLabel(row.coords.lat, row.coords.lng)}
              {row.coordRepaired ? (en ? " · coords repaired" : " · 좌표 보정") : ""}
            </span>
          ) : (
            <span data-ukmto-no-pin>{en ? "Location not plotted" : "지도 위치 없음"}</span>
          )}
        </span>
      </div>
    </li>
  );
}

export default SignalDrawerSections;
