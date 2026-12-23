"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SharedSceneCard } from "@/components/SharedSceneCard";
import { usePhoneSceneLanding } from "@/hooks/usePhoneSceneLanding";
import { useLocale } from "@/contexts/LocaleContext";
import { useWorldTensionSnapshot } from "@/hooks/useWorldTensionSnapshot";
import { brandName } from "@/lib/brand";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";
import type { DeepAnchor } from "@/lib/mobileApp/deepReport";
import type { SceneLinkState } from "@/lib/sceneLink";
import { useNewOfficialDocs } from "@/components/globe/NewDocsDesk";
import { DocBundle } from "@/components/globe/DocBundle";
import { MobileAppTabBar } from "@/components/mobile/MobileAppTabBar";
import { MobileDeepReportView } from "@/components/mobile/MobileDeepReportView";
import { MobileMapTab } from "@/components/mobile/MobileMapTab";
import { MobileCountryTab } from "@/components/mobile/MobileCountryTab";
import { MobileMarketDesk } from "@/components/mobile/MobileMarketDesk";
import { MobileMarketAlertsTab } from "@/components/mobile/MobileMarketAlertsTab";
import { MobileFirstVisitIntro } from "@/components/mobile/MobileFirstVisitIntro";
import { MobileMoreTab, type MobileMoreSub } from "@/components/mobile/MobileMoreTab";
import { MobileSubScreen } from "@/components/mobile/MobileSubScreen";
import { MobileEventsTab } from "@/components/mobile/MobileEventsTab";
import {
  MobileEventsJumpBar,
  MOBILE_EVENTS_SECTION_ID,
  type MobileEventsSection,
} from "@/components/mobile/MobileEventsJumpBar";
import { MT } from "@/components/mobile/mobileTerminal";
import { MobileMarketSessionInbox } from "@/components/mobile/MobileMarketSessionInbox";
import { mobileFeedRowFrom, type MobileFeedRow } from "@/lib/mobileFeed/feedModel";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { useFlashPhysical } from "@/lib/news/flashPhysicalStore";
import { pickTodayCards } from "@/lib/mobileApp/todayCards";
import { mobileCardPhotos } from "@/lib/mobileFeed/cardPhoto";
import { assessEscalation, type EscalationAssessment } from "@/lib/intel/escalationAssessment";
import type { FrontChipId } from "@/lib/mobileApp/frontChips";
import { watchChanges } from "@/lib/mobileApp/watchlist";
import { useWatchlist } from "@/lib/mobileApp/useWatchlist";
import { mobileAppTabTitle, type MobileAppTab } from "@/lib/mobileApp/tabs";
import { usePredictionMarketFlashPulse } from "@/hooks/usePredictionMarketFlashPulse";

/**
 * 「예측시장 · 자산」 스트립 — 알림·사건 탭 첫 화면에 선다.
 * 무거운 시세·예측시장 자료는 첫 화면이 뜬 뒤에만 받는다.
 */
const MobileMarketStrip = dynamic(
  () => import("@/components/mobile/MobileMarketStrip").then((m) => m.MobileMarketStrip),
  { ssr: false },
);

/**
 * 「내 포지션 워치리스트」 — 핀 고정한 화약고·티커·예측시장 숫자를 첫 화면 맨 위에 한 줄로.
 * 무거운 자료(레이더·시세)는 핀이 있을 때만 받으므로 첫 번들에서 나눠 싣는다.
 */
const TraderWatchlistStrip = dynamic(
  () => import("@/components/globe/TraderWatchlistStrip").then((m) => m.TraderWatchlistStrip),
  { ssr: false },
);

const SECTION_IDS = MOBILE_EVENTS_SECTION_ID;

function hhmm(at: number): string {
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/** 공유 장면 카드 — 장면 링크로 들어왔을 때만 마운트한다(세계 긴장도 스냅샷 요청을 평소엔 보내지 않는다) */
function MobileSharedScene({
  scene,
  labelLanguage,
  shareUrl,
  onDismiss,
}: {
  scene: SceneLinkState;
  labelLanguage: LabelLanguage;
  shareUrl: string | undefined;
  onDismiss: () => void;
}) {
  const sharedTension = useWorldTensionSnapshot();
  return (
    <div
      className="fixed inset-0 z-[700] overflow-y-auto text-slate-100"
      style={{
        background: MT.bg,
        paddingTop: "env(safe-area-inset-top, 0px)",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
      }}
    >
      <SharedSceneCard
        scene={scene}
        lang={labelLanguage}
        gtiSnapshot={sharedTension.snapshot}
        shareUrl={shareUrl}
        onDismiss={onDismiss}
      />
    </div>
  );
}

export type MobileHomeViewProps = {
  labelLanguage: LabelLanguage;
  onLabelLanguageChange: (lang: LabelLanguage) => void;
  /** 사건 칸 — 사건 카드 피드 */
  eventFeed?: ReactNode;
  /** 사건 칸 맨 위 — 첫 3초 핵심 선행 신호 히어로(지구본의 히어로와 같은 것) */
  firstSignalHero?: ReactNode;
  /** 지도 칸 가운데에 놓을 선행 신호 — 히어로의 「지도에서 보기」가 정한다 */
  signalFocus?: { lat: number; lng: number; title: string; subtitle?: string | null } | null;
  /** 지도 칸에 올릴 사건 */
  mapItems: readonly StackItem[];
  /** 지도 가운데에 놓을 사건 */
  focusCaseId?: string | null;
  /** 카드·점을 눌렀을 때 — 그 사건의 양피지 사건 파일을 연다 */
  onOpenCase: (id: string) => void;
  /** 공식 문서 화면이 함께 쓰는 기사 풀 */
  newsPool: readonly NewsStreamItem[];
  /** 전선 상황판 — 더보기에서 연다 */
  warFlows?: ReactNode;
  /** 중·러·이·북 감시 — 더보기에서 큰 창으로 연다 */
  onOpenCrinkWatch?: () => void;
  /** 지금 탭. 사건 파일의 「지도에서 보기」처럼 밖에서 탭을 바꾼다 */
  tab: MobileAppTab;
  onTabChange: (tab: MobileAppTab) => void;
  /**
   * 첫 속보를 아직 못 받았다(`newsStreamPayload === null`).
   * 이때는 비어 있는 문구 대신 속보를 불러오는 중이라는 안내를 세운다.
   */
  loading?: boolean;
  /**
   * 밖(상황실 등)에서 모바일 심층 보고서를 한 사안으로 바로 열 때 —
   * nonce가 바뀌면 열고, 사건/사안을 지정하지 않으면 목록으로 연다(2026-12-21 P0 수정).
   */
  deepReportRequest?: { nonce: number; issueId?: string | null; anchor?: DeepAnchor | null } | null;
  /** 저사양(ultra-lite) 모드 — 「증시」 탭 깜빡임을 정지 점으로 바꾼다 */
  ultraLite?: boolean;
};

/**
 * 폰 첫 화면 — 하단 다섯 칸 탭(알림 · 증시 · 사건 · 지도 · 더보기)이 붙은 앱 화면.
 *
 * 2026-12-21 사용자 지시로 모바일의 알맹이를 «증시/거시 알림창»으로 옮겼다.
 *   알림(첫 탭): 워치리스트 → 예측시장·자산 스트립 → 급보 → 거시 뉴스 → 시장에 꽂히는 지정학 급보 →
 *               기업 뉴스 → 중요 1차 원문(SEC 8-K·Form 4·연방관보·공식 원문 A4)
 *   증시: 전체 자산 116개 심볼(검색·그룹·스파크라인) · 예측시장(Polymarket·Kalshi) · 워치리스트 ·
 *        개별 종목 상세(차트·SEC EDGAR 재무제표·더보기·8-K/Form 4·기업 뉴스)
 *   사건: 기존 시그널·전선·오늘 3장·피드(보조 탭 — 열 때만 무거운 훅을 마운트한다)
 *   지도: MapLibre 2D 지도
 *   더보기: 내 나라(한국 시사점)·상황실·전선 상황판·심층 보고서·공식 문서·용어·설정
 *
 * 껍데기는 데스크톱과 같은 IBM Carbon g100 + 블룸버그 터미널 톤이다(바탕 #02040a, 표면 #0f172a,
 * 1px 헤어라인 #334155, 2px 모서리, 등폭 숫자, 호박색 섹션 머리). 종이색은 사건 파일·공식 원문·
 * 심층 보고서 안에만 남는다. 폰에서는 웹 소리를 100% 막는다(`lib/mobileAudioBlock`).
 */
export function MobileHomeView({
  labelLanguage,
  onLabelLanguageChange,
  eventFeed,
  firstSignalHero,
  signalFocus = null,
  mapItems,
  focusCaseId = null,
  onOpenCase,
  newsPool,
  warFlows,
  onOpenCrinkWatch,
  tab,
  onTabChange,
  loading = false,
  deepReportRequest = null,
  ultraLite = false,
}: MobileHomeViewProps) {
  const { lang: locale } = useLocale();
  const en = labelLanguage === "en";
  /**
   * 예측시장 입구 깜빡임 — 시장 관련 Flash가 뜨면 하단 「증시」 탭(모바일의 예측시장 자리)이 잠깐 깜빡인다.
   * 증시 탭을 보고 있으면 지운다. 모션 줄이기·저사양이면 정지 점만 남긴다.
   */
  const pmFlashPulse = usePredictionMarketFlashPulse({ acknowledged: tab === "markets", ultraLite });
  /**
   * 「증시」 탭을 누를 때 처음 보여 줄 갈래 — 시장 Flash로 깜빡이다 눌렀으면 「예측시장」을 바로 연다.
   * 폰에는 따로 띄우는 보조 창이 없으니, 증시 화면의 갈래 단추(전체·예측시장·선물·옵션·환율)가 그 몫을 맡는다.
   */
  const [marketsInitialTab, setMarketsInitialTab] = useState<"all" | "prediction">("all");

  /** 공유 장면 링크(?scene=)를 폰에서 잡는다 — 훅은 조기 반환보다 위 (P2-3-A) */
  const sceneLanding = usePhoneSceneLanding(true);

  /** 더보기·상황실에서 한 단계 들어간 화면 */
  const [sub, setSub] = useState<MobileMoreSub | null>(null);
  /** 심층 보고서를 열 때 바로 펼칠 사안·사건 */
  const [deepInitial, setDeepInitial] = useState<{ issueId?: string | null; anchor?: DeepAnchor | null } | null>(null);
  /** 탭을 옮기면 들어간 화면은 닫는다 */
  useEffect(() => {
    setSub(null);
  }, [tab]);

  /** 밖에서 심층 보고서 열기 요청(상황실 「심층 보고서로 분석」 등) */
  useEffect(() => {
    if (!deepReportRequest) return;
    setDeepInitial({ issueId: deepReportRequest.issueId ?? null, anchor: deepReportRequest.anchor ?? null });
    setSub("deep-report");
  }, [deepReportRequest]);

  const newDocs = useNewOfficialDocs();
  /** 사건 자료를 마지막으로 받은 시각 — 목록이 새로 들어올 때마다 적는다 */
  const [dataAt, setDataAt] = useState<number | null>(null);
  /** 전선 칩을 눌러 지도 칸에 들어올 때 먼저 볼 해역(2026-12-20) */
  const [mapFront, setMapFront] = useState<FrontChipId | null>(null);
  useEffect(() => {
    if (mapItems.length > 0) setDataAt(Date.now());
  }, [mapItems]);
  const watchApi = useWatchlist();

  /** 사건 탭 스크롤 상자 — 구획 바로가기가 이 안에서 화면을 옮긴다 */
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeSection, setActiveSection] = useState<MobileEventsSection | null>("signals");

  const jumpToSection = useCallback((section: MobileEventsSection) => {
    setActiveSection(section);
    const host = scrollRef.current;
    const target = typeof document !== "undefined" ? document.getElementById(SECTION_IDS[section]) : null;
    if (!host || !target) return;
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const top =
      target.getBoundingClientRect().top - host.getBoundingClientRect().top + host.scrollTop;
    host.scrollTo({ top: Math.max(0, top), behavior: reduce ? "auto" : "smooth" });
  }, []);

  const onEventsScroll = useCallback(() => {
    const host = scrollRef.current;
    if (!host) return;
    const anchor = host.getBoundingClientRect().top + 96;
    let current: MobileEventsSection | null = null;
    for (const key of Object.keys(SECTION_IDS) as MobileEventsSection[]) {
      const el = document.getElementById(SECTION_IDS[key]);
      if (!el) continue;
      if (el.getBoundingClientRect().top <= anchor) current = key;
    }
    setActiveSection((prev) => (prev === current ? prev : current));
  }, []);

  /** 물리 근거(위성 열점·공습 위협·UKMTO) — 배지가 수신함·사건 파일과 같아지도록 같은 표를 쓴다 */
  const physical = useFlashPhysical(mapItems);
  /** 오늘 핵심 3장 — 사건 피드와 같은 규칙으로 확인 상태를 센다 */
  const feedRows = useMemo<MobileFeedRow[]>(() => {
    const newest = mapItems
      .filter((item) => Number.isFinite(item.at))
      .slice()
      .sort((a, b) => b.at - a.at)
      .slice(0, 20);
    return newest.map((item) => {
      const verdict = flashVerdictFor(item, newsPool, undefined, physical);
      return mobileFeedRowFrom(
        item,
        verdict.info.verdict,
        verdict.info.independentCount,
        verdict.docCount,
        en,
      );
    });
  }, [mapItems, newsPool, en, physical]);

  const todayRows = useMemo(() => pickTodayCards(feedRows, 3), [feedRows]);

  const itemById = useMemo(() => {
    const map = new Map<string, StackItem>();
    for (const item of mapItems) map.set(item.id, item);
    return map;
  }, [mapItems]);

  const todayPhotos = useMemo(() => {
    const picked = todayRows.map((row) => itemById.get(row.id)).filter((item): item is StackItem => Boolean(item));
    return mobileCardPhotos(picked, newsPool, picked.length);
  }, [todayRows, itemById, newsPool]);

  const todayIntel = useMemo(() => {
    const map = new Map<string, EscalationAssessment>();
    for (const row of todayRows) {
      const item = itemById.get(row.id);
      if (!item) continue;
      map.set(
        row.id,
        assessEscalation({
          title: [item.title, item.titleEn].filter(Boolean).join(" "),
          body: item.detail ?? item.detailEn ?? item.liveua?.bodyKo ?? item.liveua?.body ?? null,
        }),
      );
    }
    return map;
  }, [todayRows, itemById]);

  /** 별표 단 사건 중 판정이 바뀌거나 공식 문서가 붙은 것 — 하단 사건 탭 배지에 쓴다 */
  const watchAlerts = useMemo(
    () =>
      watchChanges(
        watchApi.watch,
        feedRows.map((row) => ({
          id: row.id,
          title: row.title,
          verdict: row.verdict,
          docCount: row.docCount,
        })),
      ),
    [watchApi.watch, feedRows],
  );

  const openDoc = useMemo(() => {
    if (!sub || !sub.startsWith("doc:")) return null;
    const id = sub.slice(4);
    return newDocs.find((d) => d.id === id) ?? null;
  }, [sub, newDocs]);

  /**
   * 공유 장면 링크가 폰에서 열렸으면 **카드가 먼저다** (P2-3-A).
   * 닫으면 평소 첫 탭으로 돌아간다.
   */
  if (sceneLanding.scene) {
    return (
      <MobileSharedScene
        scene={sceneLanding.scene}
        labelLanguage={labelLanguage}
        shareUrl={sceneLanding.shareUrl ?? undefined}
        onDismiss={sceneLanding.dismiss}
      />
    );
  }

  /**
   * 헤더 시각 — 랜딩과 같은 [ KO | EN ] 스위치를 넣어도 390·360px에서 제목이 잘리지 않게
   * 「갱신」 낱말을 빼고 시각만 둔다(전체 문장은 aria-label·title에 남긴다).
   */
  const updatedLabel = dataAt ? hhmm(dataAt) : en ? "LIVE" : "실시간";
  const updatedFull = dataAt ? (en ? `Updated ${hhmm(dataAt)}` : `갱신 ${hhmm(dataAt)}`) : updatedLabel;

  return (
    <div
      className="fixed inset-0 z-[700] flex flex-col"
      style={{
        background: MT.bg,
        color: MT.text,
        paddingTop: "env(safe-area-inset-top, 0px)",
      }}
      data-mobile-app-shell
      data-mobile-app-tone="terminal"
      data-tab={tab}
    >
      <header
        className="flex shrink-0 items-center gap-1.5 border-b px-3 py-1.5"
        style={{ borderColor: MT.line, background: MT.panel }}
        data-mobile-app-header
      >
        <span className="shrink-0 font-mono text-micro font-bold uppercase tracking-[0.08em]" style={{ color: MT.amber }}>
          {brandName(locale === "en" ? "en" : "ko").toUpperCase()}
        </span>
        <h1 className="min-w-0 truncate text-caption font-bold" style={{ color: MT.text }}>
          {mobileAppTabTitle(tab, en)}
        </h1>
        {/* 랜딩으로 나가는 문은 두지 않는다(2026-12-10) */}
        <span
          aria-label={updatedFull}
          title={updatedFull}
          className="ml-auto flex shrink-0 items-center gap-1 font-mono text-micro tabular-nums"
          style={{ color: MT.muted }}
          data-mobile-header-updated
        >
          <span
            aria-hidden
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{ background: dataAt ? MT.up : MT.muted }}
          />
          {updatedLabel}
        </span>
        {/* 랜딩 상단과 같은 슬림 [ KO | EN ] 세그먼트 — 한 번 누르면 번역 제목 ↔ 영문 원문 제목 */}
        <div
          role="group"
          aria-label={en ? "Language — translated titles or original English" : "언어 — 번역 제목 또는 영문 원문"}
          data-mobile-lang-switch
          className="inline-flex shrink-0 items-stretch self-center border border-cv-termLine/70 bg-black/40 font-mono text-micro font-semibold uppercase leading-none tracking-[0.12em]"
        >
          <button
            type="button"
            onClick={() => onLabelLanguageChange("ko")}
            aria-pressed={!en}
            aria-label={en ? "Korean — translated titles" : "한국어 — 번역 제목"}
            data-mobile-lang-switch-btn="ko"
            data-mobile-lang-switch-active={!en ? "true" : "false"}
            className={`inline-flex min-h-[40px] items-center px-1.5 transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
              !en ? "bg-cv-termLine/45 text-cv-termText" : "text-cv-termMuted hover:text-cv-termText"
            }`}
          >
            KO
          </button>
          <span aria-hidden className="flex items-center text-cv-termLine/70">
            |
          </span>
          <button
            type="button"
            onClick={() => onLabelLanguageChange("en")}
            aria-pressed={en}
            aria-label={en ? "English — original English titles" : "영어 — 영문 원문 제목"}
            data-mobile-lang-switch-btn="en"
            data-mobile-lang-switch-active={en ? "true" : "false"}
            className={`inline-flex min-h-[40px] items-center px-1.5 transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
              en ? "bg-cv-termLine/45 text-cv-termText" : "text-cv-termMuted hover:text-cv-termText"
            }`}
          >
            EN
          </button>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        {/*
         * 「알림」 — 증시·거시 알림창(2026-12-21 사용자 지시, 첫 탭).
         * 워치리스트 → 예측시장·자산 스트립 → 거시 뉴스 · 지정학 급보 · 기업 뉴스 · 중요 1차 원문.
         */}
        {tab === "alerts" ? (
          <div
            className="h-full min-h-0 overflow-y-auto overscroll-contain"
            data-mobile-alerts-tab
          >
            {/* 첫 방문 1~2줄 소개 — 닫으면 이 기기에 저장해 다시 띄우지 않는다 */}
            <MobileFirstVisitIntro en={en} />
            {/* 핀 고정이 없으면 워치리스트 스트립이 스스로 빠진다 — 빈 힌트 줄을 남기지 않는다 */}
            <div data-mobile-watchlist-host>
              <TraderWatchlistStrip lang={labelLanguage} variant="mobile" news={mapItems} />
            </div>
            <MobileMarketStrip lang={labelLanguage} onOpenMarkets={() => onTabChange("markets")} />
            {/* 증시 장 시작·마감 알림 기록 — 모바일은 Flash 팝업 대신 푸시·이 목록으로 전달한다 */}
            <MobileMarketSessionInbox en={en} lang={en ? "en" : "ko"} />
            <MobileMarketAlertsTab lang={labelLanguage} items={mapItems} onOpenCase={onOpenCase} />
          </div>
        ) : null}

        {tab === "markets" ? (
          <MobileMarketDesk lang={labelLanguage} items={mapItems} initialTab={marketsInitialTab} />
        ) : null}

        {/*
         * 사건 탭은 따로 마운트한다 — 알림·증시 탭에서는 사건 전용 훅(useIntelWatch 등)이
         * 돌지 않아 첫 로드에 naval-activity · military-exercises 요청이 나가지 않는다.
         */}
        {tab === "events" ? (
          <MobileEventsTab
            en={en}
            labelLanguage={labelLanguage}
            mapItems={mapItems}
            newsPool={newsPool}
            eventFeed={eventFeed}
            firstSignalHero={firstSignalHero}
            loading={loading}
            onOpenCase={onOpenCase}
            onOpenMapTab={(front) => {
              setMapFront(front ?? null);
              onTabChange("map");
            }}
            onOpenMarkets={() => onTabChange("markets")}
            onOpenMail={() => onTabChange("more")}
            updatedAt={dataAt}
            todayRows={todayRows}
            todayPhotos={todayPhotos}
            todayIntel={todayIntel}
            watchAlerts={watchAlerts}
            watch={watchApi.watch}
            onToggleWatch={watchApi.toggle}
            onAcknowledgeWatch={watchApi.acknowledge}
            scrollRef={scrollRef}
            onScroll={onEventsScroll}
          />
        ) : null}

        {tab === "map" ? (
          <MobileMapTab
            items={mapItems}
            focusId={focusCaseId}
            signalFocus={signalFocus}
            initialChip={mapFront}
            onOpen={onOpenCase}
            en={en}
          />
        ) : null}

        {tab === "more" ? (
          <MobileMoreTab
            en={en}
            docs={newDocs}
            onOpenSub={setSub}
            onOpenMarkets={() => onTabChange("markets")}
            onLanguageToggle={() => onLabelLanguageChange(en ? "ko" : "en")}
            hasWarFlows={Boolean(warFlows)}
            onOpenCrinkWatch={onOpenCrinkWatch}
          />
        ) : null}
      </div>

      {/* 사건 탭 구획 바로가기 — 하단 탭 바 바로 위, 엄지가 닿는 자리 */}
      {tab === "events" && !sub ? (
        <MobileEventsJumpBar en={en} onJump={jumpToSection} active={activeSection} />
      ) : null}

      <MobileAppTabBar
        tab={tab}
        onTabChange={(next) => {
          // 하단 탭으로 지도 칸에 들어오면 전선 선택은 초기화한다
          if (next === "map") setMapFront(null);
          // 시장 Flash로 깜빡이는 중에 「증시」를 누르면 예측시장 갈래를 바로 연다(2026-12-22)
          if (next === "markets") setMarketsInitialTab(pmFlashPulse.alertId != null ? "prediction" : "all");
          onTabChange(next);
        }}
        en={en}
        moreBadge={newDocs.length}
        eventsBadge={watchAlerts.length}
        marketsPulse={pmFlashPulse.mode}
      />

      {sub === "deep-report" ? (
        <MobileDeepReportView
          en={en}
          items={mapItems}
          newsPool={newsPool}
          initialIssueId={deepInitial?.issueId ?? null}
          initialAnchor={deepInitial?.anchor ?? null}
          onBack={() => {
            setSub(null);
            setDeepInitial(null);
          }}
        />
      ) : null}

      {sub === "markets" ? (
        <MobileSubScreen
          title={en ? "Markets and logistics" : "증시·물류"}
          backLabel={en ? "More" : "더보기"}
          onBack={() => setSub(null)}
          tone="terminal"
        >
          <MobileMarketDesk lang={labelLanguage} items={mapItems} />
        </MobileSubScreen>
      ) : null}

      {/* 내 나라 — 2026-12-21부터 더보기 안의 보조 화면 */}
      {sub === "country" ? (
        <MobileSubScreen
          title={en ? "Korea outlook" : "한국 시사점"}
          backLabel={en ? "More" : "더보기"}
          onBack={() => setSub(null)}
          tone="terminal"
        >
          <MobileCountryTab en={en} />
        </MobileSubScreen>
      ) : null}

      {sub === "war" && warFlows ? (
        <MobileSubScreen
          title={en ? "Front board" : "전선 상황판"}
          backLabel={en ? "More" : "더보기"}
          onBack={() => setSub(null)}
        >
          <div className="mobile-war-paper h-full overflow-y-auto px-3 pb-[calc(4rem+env(safe-area-inset-bottom,0px))] pt-2">
            <div className="space-y-3">{warFlows}</div>
          </div>
        </MobileSubScreen>
      ) : null}

      {openDoc ? (
        <MobileSubScreen
          title={en ? "Official document" : "공식 문서"}
          backLabel={en ? "More" : "더보기"}
          onBack={() => setSub(null)}
        >
          <div className="h-full overflow-y-auto px-3 py-3">
            <DocBundle
              key={openDoc.id}
              doc={openDoc}
              en={en}
              newsPool={newsPool}
              onBack={() => setSub(null)}
              backLabel={en ? "← Back to More" : "← 더보기로 돌아가기"}
              hideRootBack
            />
          </div>
        </MobileSubScreen>
      ) : null}
    </div>
  );
}
