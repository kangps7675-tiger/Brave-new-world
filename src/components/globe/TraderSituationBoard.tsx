"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { AisVessel } from "@/data/geoTypes";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { ChokepointAisObservation } from "@/lib/chokepointStressForUi";
import type { EnergyAnomaliesState } from "@/components/globe/hooks/useEnergyAnomalies";
import type { DscaFeedState, SecFeedState } from "@/components/globe/hooks/useSecDscaLive";
import type { HeroBreakingItem, NewsStreamItem } from "@/lib/news/types";
import type { MarketMacroEntry } from "@/lib/news/marketMacroNews";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { MoverNews } from "@/lib/marketMovers";
import type { GlobeModeId } from "@/lib/globeModes";
import { GLOBE_MODES, GLOBE_MODE_IDS, globeModeHotkeyFromEvent } from "@/lib/globeModes";
import { claimNonUrgentNotice } from "@/lib/nonUrgentNotices";
import { zc } from "@/lib/uiStack";
import type { MacroDeskSection } from "@/components/globe/macro/MacroDeskTerminal";
import { TraderSituationBoardDeep } from "@/components/globe/TraderSituationBoardDeep";
import { TraderWallCharts } from "@/components/globe/traderWall/TraderWallCharts";
import { Sp500Heatmap } from "@/components/globe/traderWall/Sp500Heatmap";
import { useSp500Heatmap } from "@/components/globe/traderWall/useSp500Heatmap";
import { TraderBottomStrip } from "@/components/globe/traderWall/TraderBottomStrip";
import { TraderMarketWall } from "@/components/globe/traderWall/TraderMarketWall";
import { useTraderMarketHistory } from "@/components/globe/traderWall/useTraderMarketHistory";
import {
  TraderCompanyNews,
  TraderCorporateFlash,
  useCorporateFlash,
} from "@/components/globe/traderWall/TraderCorporateColumns";
import { buildSp500Breadth, type Sp500Quote } from "@/lib/sp500Treemap";
import { sp500ShortName } from "@/lib/sp500";
import { heatmapConstituentByYahoo, type HeatmapUniverse } from "@/lib/nasdaq100";
import type { StockTickerItem } from "@/lib/stockTickers";
import { TraderLiveTvSwitch } from "@/components/globe/traderWall/TraderLiveTvSwitch";
import { MarketBellSwitch } from "@/components/globe/traderWall/MarketBellSwitch";
import {
  INITIAL_LIVE_TV_SWITCH_STATE,
  type LiveTvSwitchState,
  type OfficialLiveEventChannel,
} from "@/lib/traderLiveTv";
import { TraderFlashBanner } from "@/components/globe/traderWall/TraderFlashBanner";
import { TraderFlashReaction } from "@/components/globe/traderWall/TraderFlashReaction";
import { TraderEventExposure } from "@/components/globe/traderWall/TraderEventExposure";
import { TraderBottomDetail, type TraderBottomTab } from "@/components/globe/traderWall/TraderBottomDetail";
import { StockFinancialsDrawer } from "@/components/globe/traderWall/StockFinancialsDrawer";
import { resolveTraderFinancialsTarget } from "@/lib/marketsAssetFinancials";
import { TraderGlobalIndexTable } from "@/components/globe/traderWall/TraderGlobalIndexTable";
import {
  TraderMiniTickers,
  TraderNewsBullets,
  TraderPolymarketTop,
  TraderTopNews,
  TraderWallClock,
  TraderWatchlistSection,
} from "@/components/globe/traderWall/TraderNewsColumns";
import { useTraderWallQuotes } from "@/components/globe/traderWall/useTraderWallQuotes";
import {
  buildTraderWallNewsModel,
  formatWallUpdatedTime,
  pickTraderWallTopBets,
  readDismissedTraderFlashIds,
  rememberDismissedTraderFlashId,
  selectTraderWallFlashHero,
  toTraderWallNewsItem,
  traderMarketWallSymbols,
  traderWallHistorySymbols,
  traderWallPanels,
  type TraderWallGroupId,
  type TraderWallNewsItem,
} from "@/lib/traderWall";

/**
 * 모드 3 「트레이더창」 — 3키를 누르자마자 화면을 꽉 채우는 3단 블랙 트레이딩 월(2026-12-27 필성 지시).
 *
 *  좌측   실시간 기준 시각(KST/ET) · 기업 속보 · 시장 영향(A·B·C + 보도 판정) · 카테고리별 1줄 속보 불릿 · 핵심 종목 미니 카드
 *  중앙   상단 15분 봉 차트 격자(핵심 12칸 ↔ 글로벌 지수) + S&P 500 503종목 / 나스닥 100 101종목 히트맵 + 금·은·원/달러 띠
 *         히어로 지수 카드 「나스닥100」 또는 히트맵 머리 토글을 고르면 아래 히트맵이 나스닥 100으로 바뀐다(2026-12-28 필성).
 *         나스닥 100 시세는 그 지수를 보고 있을 때만 60초 폴링한다(기본 S&P 500 진입 땐 추가 호출 0회).
 *  우측   관련 기업 소식(히트맵에서 고른 종목 RSS) · #주요 뉴스 TOP 3 · Polymarket 거래대금 TOP · 내 관심종목
 *  하단   접이식 상세 패널(원문 · 종목 상세 · 심층·지수) — 「상세한 모든 것들은 트레이딩 창 아래로」.
 *         뉴스 불릿·FLASH [원문] → 원문 탭, 히트맵·차트 행 → 종목 상세 탭.
 *         첫 화면(3단 월)은 100vh 그대로 두고, 마우스 휠로 그냥 아래로 내리면 히어로 차트 월 바로 아래
 *         선물·옵션·중국주식 호가창(히어로와 같은 15분 봉 카드 `TraderMarketWall`) → 글로벌 지수 전체 표 →
 *         옛 11카드 심층 보드(`TraderSituationBoardDeep`, embedded)가 버튼 없이 바로 이어진다(2026-12-27·28 필성).
 *         아래 호가창의 15분 봉은 히어로가 이미 받는 심볼을 빼고 틱마다 나눠 받는다(분당 한도 안).
 *         스크롤 영역은 부모(root) 하나뿐 — 심층 보드는 React.memo로 격리해 30초 시세 폴링·방송 iframe과 따로 산다.
 *         방송 미니 플레이어는 `GlobeDashboard`의 영구 호스트(`TraderLiveTvHost`)가 그린다 — 모드를 오가도 끊김 없음.
 *         이 화면은 머리의 방송 스위치만 그 상태로 그린다. 확대 중이면 그 높이만큼 아래를 비워 S&P 히트맵을 안 덮는다.
 *  상단   FLASH 1줄 배너(금융·거시·시장에 걸린 속보만 — 2026-12-28) · 방송 토글 `방송` + 스피커 선 아이콘(기본 OFF·PC 전용·1채널)
 *
 * 자료는 기존 무료 라우트·이미 받아 둔 자료만 쓴다. 추가 유료 API·AI·번역 0건.
 * 시세는 3키 창이 보이고 탭이 보일 때만 30초마다 다시 받는다(1/2키로 나가거나 탭을 숨기면 중단).
 * 값이 없으면 「미확인」·「데이터 없음」으로 두고 숫자를 지어내지 않는다. 매매 권유 문구 없음.
 * ESC 또는 1·2키로 즉시 지구본으로 돌아간다. 1·2키 화면은 이 파일 밖이라 바뀌지 않는다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

const MODE_CHIP =
  "inline-flex shrink-0 items-center gap-1 rounded-[2px] border px-2 py-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] transition motion-reduce:transition-none";

/** 머리의 모드 단추 — 순서·번호·이름은 globeModes.ts 한 곳에서 온다(1 시장 · 2 예측 | 3 전황 · 4 인프라) */
const MODE_BUTTONS: readonly { id: GlobeModeId; key: string; ko: string; en: string; group: string }[] = GLOBE_MODE_IDS.map(
  (id) => ({
    id,
    key: GLOBE_MODES[id].hotkey,
    ko: GLOBE_MODES[id].labelKo,
    en: GLOBE_MODES[id].labelEn,
    group: GLOBE_MODES[id].group,
  }),
);

export type TraderBoardGlobeTarget = {
  lat: number;
  lng: number;
  /** 돌아갈 지구본 모드 — 관측(2) 또는 전술(3) */
  mode: "observe" | "tactical";
  /** 함께 켜 둘 레이어(예: 해협은 물류 거점·해상 항로) */
  layers?: ReadonlyArray<keyof import("@/lib/layerPrefs").LayerPrefs>;
  altitude?: number;
};

export type TraderSituationBoardProps = {
  lang: LabelLanguage;
  /** 시장 큰 창에 가려졌는가 — 보이지 않고 자료 요청도 멈춘다 */
  hidden?: boolean;
  /** 보드 자료 요청을 켤지 — hidden 이면 false */
  active?: boolean;
  /** 지구본으로 돌아가기(관측 모드) */
  onClose: () => void;
  /** 1 트레이더 · 2 관측 · 3 전술 — 부모가 프리셋 적용·저장·주소 동기화를 맡는다 */
  onSelectMode: (mode: GlobeModeId) => void;
  /** FLASH [지도 ▸] — 전술 모드로 바꾸고 그 좌표로 날아간다(좌표가 없으면 onSelectMode만) */
  onViewOnGlobe?: (target: TraderBoardGlobeTarget) => void;
  newsPool: readonly NewsStreamItem[];
  marketMacroItems: readonly MarketMacroEntry[];
  markets: readonly PolymarketMarket[];
  /** FLASH 배너 후보 — 지구본이 받은 hero·flashHeroes를 그대로 넘긴다 */
  breakingHeroes?: readonly HeroBreakingItem[];
  /** 3 시장 FLASH 전용 — /api/market-macro-news가 같은 경제 피드 풀에서 추린 순수 거시 속보 후보 */
  macroFlashItems?: readonly NewsStreamItem[];
  /** 예측시장 한 줄을 누르면 그 마켓 보고서를 연다 */
  onOpenMarket: (marketId: string) => void;
  /** 뉴스의 「사건 파일 열기」 — 기존 양피지 사건 파일 */
  onOpenSignal: (item: NewsStreamItem) => void;
  /** 「전체 호가창 창」·「전체 창」 — 기존 시장 큰 창 */
  onOpenMarketWindow: (category: "orderbook" | "prediction" | "macro", macroSection?: MacroDeskSection) => void;
  /** 좁은 화면(간이 뷰)이면 세로 스택 */
  compact?: boolean;
  /** 방송 스위치 상태 — GlobeDashboard의 영구 호스트(`TraderLiveTvHost`)와 같은 상태 */
  liveTv?: LiveTvSwitchState;
  onLiveTvToggle?: () => void;
  onLiveTvSelect?: (channelId: string) => void;
  /** 지금 실제 LIVE로 확인된 공식 채널만 — 스위처에 자동 등장, 아니면 숨김. 중앙은행 5 + 정부기관 16 */
  liveOfficialChannels?: readonly OfficialLiveEventChannel[];
  /** 방송 미니 플레이어가 확대돼 있으면 첫 화면 아래를 그만큼 비워 S&P 히트맵을 덮지 않는다 */
  liveTvExpanded?: boolean;
  /** 장 시작·마감 벨 토글 선호(기본 ON) — GlobeDashboard의 `useMarketBell`이 들고 있다 */
  marketBellEnabled?: boolean;
  onMarketBellToggle?: () => void;
  /* 아래는 「심층 보드」(옛 11카드 상황판)를 열 때만 쓰는 자료 — 기본값은 빈 값 */
  ukmtoIncidents?: readonly UkmtoIncidentPoint[];
  portWatchByChokeId?: Record<string, ChokepointAisObservation>;
  energyState?: EnergyAnomaliesState;
  aisVessels?: readonly AisVessel[];
  secFeed?: SecFeedState;
  dscaFeed?: DscaFeedState;
  stateMediaFeed?: readonly NewsStreamItem[] | null;
  moverNews?: readonly MoverNews[];
};

const EMPTY_STATE_MEDIA: readonly NewsStreamItem[] = [];
const EMPTY_NEWS: readonly NewsStreamItem[] = [];
const EMPTY_INCIDENTS: readonly UkmtoIncidentPoint[] = [];
const EMPTY_PORTWATCH: Record<string, ChokepointAisObservation> = {};
const EMPTY_VESSELS: readonly AisVessel[] = [];
const EMPTY_MOVERS: readonly MoverNews[] = [];
const DEFAULT_ENERGY_STATE: EnergyAnomaliesState = { kind: "loading" };
const DEFAULT_SEC_FEED: SecFeedState = { kind: "loading" };
const DEFAULT_DSCA_FEED: DscaFeedState = { kind: "loading" };
const NOOP_TARGET = () => {};
const NOOP_LIVE_TOGGLE = () => {};
const NOOP_LIVE_SELECT = (channelId: string) => {
  void channelId;
};
const NOOP_MARKET_BELL_TOGGLE = () => {};
const EMPTY_OFFICIAL_LIVE_CHANNELS: readonly OfficialLiveEventChannel[] = [];

/** 히트맵 종목 → 하단 「종목 상세」가 받는 시세 한 줄(받은 값 그대로, 스파크라인은 비움 — 상세 차트가 이력을 따로 받는다) */
function heatmapTickerItem(symbol: string, quote: Sp500Quote | undefined): StockTickerItem | null {
  const row = heatmapConstituentByYahoo(symbol);
  if (!row || !quote) return null;
  return {
    symbol,
    label: sp500ShortName(row.name),
    price: quote.price,
    changePercent: quote.changePercent,
    changeBasis: "prev-day",
    marketCap: quote.marketCap,
    quoteSource: "yahoo",
    quoteTime: quote.time ? new Date(quote.time).toISOString() : null,
    asOf: quote.time ? new Date(quote.time).toISOString().slice(0, 10) : null,
    sparkline: [],
  };
}

export function TraderSituationBoard({
  lang,
  hidden = false,
  active: activeProp,
  onClose,
  onSelectMode,
  onViewOnGlobe,
  newsPool,
  marketMacroItems,
  markets,
  breakingHeroes,
  macroFlashItems = EMPTY_NEWS,
  onOpenMarket,
  onOpenSignal,
  onOpenMarketWindow,
  compact = false,
  liveTv = INITIAL_LIVE_TV_SWITCH_STATE,
  onLiveTvToggle = NOOP_LIVE_TOGGLE,
  onLiveTvSelect = NOOP_LIVE_SELECT,
  liveOfficialChannels = EMPTY_OFFICIAL_LIVE_CHANNELS,
  liveTvExpanded = false,
  marketBellEnabled = true,
  onMarketBellToggle = NOOP_MARKET_BELL_TOGGLE,
  ukmtoIncidents = EMPTY_INCIDENTS,
  portWatchByChokeId = EMPTY_PORTWATCH,
  energyState = DEFAULT_ENERGY_STATE,
  aisVessels = EMPTY_VESSELS,
  secFeed = DEFAULT_SEC_FEED,
  dscaFeed = DEFAULT_DSCA_FEED,
  stateMediaFeed = EMPTY_STATE_MEDIA,
  moverNews = EMPTY_MOVERS,
}: TraderSituationBoardProps) {
  const en = lang === "en";
  const active = !hidden && activeProp !== false;

  const [group, setGroup] = useState<TraderWallGroupId>("core");
  const [detailItem, setDetailItem] = useState<TraderWallNewsItem | null>(null);
  const [bottomOpen, setBottomOpen] = useState(false);
  const [bottomTab, setBottomTab] = useState<TraderBottomTab>("original");
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  /** 히트맵이 그리는 지수 — 기본 S&P 500, 「나스닥 100」을 고르면 나스닥 100 101종목 */
  const [heatmapUniverse, setHeatmapUniverse] = useState<HeatmapUniverse>("sp500");
  /** 개별 주식 클릭 → SEC EDGAR 재무제표 드로어(거시·ETF·선물 등은 열지 않는다) */
  const [financialsSymbol, setFinancialsSymbol] = useState<string | null>(null);
  /** 히트맵·기업 속보에서 고른 S&P 500 종목(Yahoo 심볼) — 우측 「관련 기업 소식」이 연다 */
  const [companySymbol, setCompanySymbol] = useState<string | null>(null);
  const [dismissedFlashIds, setDismissedFlashIds] = useState<Set<string>>(() =>
    readDismissedTraderFlashIds(),
  );
  /** 첫 화면 아래 심층 보드 자리 — 하단 「심층 보드로 내려가기」가 여기로 스크롤한다 */
  const deepAnchorRef = useRef<HTMLDivElement | null>(null);

  const panels = useMemo(() => traderWallPanels(group), [group]);
  const historySymbols = useMemo(() => traderWallHistorySymbols(group), [group]);
  /* 히어로 차트 월이 이미 받는 심볼은 빼고, 아래 선물·옵션·중국주식 호가창의 15분 봉만 틱마다 나눠 받는다 */
  const marketHistorySymbols = useMemo(
    () => traderMarketWallSymbols().filter((symbol) => !historySymbols.includes(symbol)),
    [historySymbols],
  );

  /* 3키 월이 실제로 보이고 탭이 보일 때만 30초 폴링한다 — 스크롤 위치와 무관하게 끊기지 않는다 */
  const quotes = useTraderWallQuotes(active, Boolean(hidden), historySymbols);
  const marketHistory = useTraderMarketHistory(active, Boolean(hidden), marketHistorySymbols);
  /** 히어로 차트 월 이력 + 아래 호가창 이력 — 같은 심볼은 히어로 것이 먼저 */
  const wallHistory = useMemo(() => {
    if (marketHistory.size === 0) return quotes.history;
    const merged = new Map(quotes.history);
    for (const [symbol, entry] of marketHistory) if (!merged.has(symbol)) merged.set(symbol, entry);
    return merged;
  }, [quotes.history, marketHistory]);
  /* S&P 500 503종목(60초) · 기업 속보(90초) — 같은 조건(3키 월이 보이고 탭이 보일 때)만 받는다 */
  const sp500 = useSp500Heatmap(active, Boolean(hidden));
  /* 나스닥 100 101종목 시세 — 그 지수를 보고 있을 때만 60초 폴링한다(기본 진입 때는 꺼져 있어 호출 0회) */
  const nasdaq100 = useSp500Heatmap(active && heatmapUniverse === "nasdaq100", Boolean(hidden), "nasdaq100");
  const heatmapState = heatmapUniverse === "nasdaq100" ? nasdaq100 : sp500;
  const corporate = useCorporateFlash(active, Boolean(hidden), lang);
  const sp500TotalCap = useMemo(() => {
    let total = 0;
    for (const quote of sp500.quotes.values()) if (quote.marketCap != null) total += quote.marketCap;
    return total;
  }, [sp500.quotes]);
  /** 고른 종목이 없으면 지수에 가장 크게 기여한(시총 × 등락률 절댓값) 종목을 연다 */
  const autoCompanySymbol = useMemo(() => {
    const breadth = buildSp500Breadth(sp500.quotes);
    const top = [...breadth.leaders, ...breadth.laggards].sort(
      (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution),
    )[0];
    return top?.symbol ?? null;
  }, [sp500.quotes]);
  const shownCompanySymbol = companySymbol ?? autoCompanySymbol;

  const flashHero = useMemo(
    // 3 시장 화면은 금융·거시·시장에 걸린 Flash만 띄운다(2026-12-28 필성 지시) —
    // 시장·거시 피드(marketMacroItems·macroFlashItems)의 순수 거시·경제 속보도 3키 전용 문턱으로 합류한다
    () =>
      selectTraderWallFlashHero(breakingHeroes, dismissedFlashIds, {
        financeOnly: true,
        markets,
        macroItems: marketMacroItems,
        macroFlashItems,
      }),
    [breakingHeroes, dismissedFlashIds, markets, marketMacroItems, macroFlashItems],
  );
  // 금융 배너에 안 뜨는 지정학 큰 속보도 «닿을 수 있는 종목» 줄로 첫 화면에 올린다(같은 속보는 배너가 맡는다)
  const eventHero = useMemo(() => {
    const hero = selectTraderWallFlashHero(breakingHeroes, dismissedFlashIds);
    return hero && hero.id !== flashHero?.id ? hero : null;
  }, [breakingHeroes, dismissedFlashIds, flashHero]);
  const newsModel = useMemo(
    // markets — 예측시장에 매칭된 속보를 좌측·주요 뉴스에서 위로 올린다(새 호출 없음)
    () => buildTraderWallNewsModel(newsPool, marketMacroItems, lang, { markets }),
    [newsPool, marketMacroItems, lang, markets],
  );
  const topBets = useMemo(() => pickTraderWallTopBets(markets, 3), [markets]);
  const selectedTicker = selectedSymbol
    ? quotes.tickers.get(selectedSymbol) ??
      heatmapTickerItem(
        selectedSymbol,
        sp500.quotes.get(selectedSymbol) ?? nasdaq100.quotes.get(selectedSymbol),
      )
    : null;

  const openDetail = useCallback((item: TraderWallNewsItem) => {
    setDetailItem(item);
    setBottomTab("original");
    setBottomOpen(true);
  }, []);
  const openHeroDetail = useCallback(
    (hero: HeroBreakingItem) => openDetail(toTraderWallNewsItem(hero, lang)),
    [openDetail, lang],
  );
  const goTactical = useCallback(
    (hero: HeroBreakingItem) => {
      if (onViewOnGlobe && hero.lat != null && hero.lng != null) {
        onViewOnGlobe({ lat: hero.lat, lng: hero.lng, mode: "tactical", altitude: 0.6 });
      } else {
        onSelectMode("tactical");
      }
    },
    [onSelectMode, onViewOnGlobe],
  );
  const dismissFlash = useCallback((id: string) => {
    rememberDismissedTraderFlashId(id);
    setDismissedFlashIds(readDismissedTraderFlashIds());
  }, []);
  const toggleBottom = useCallback(() => setBottomOpen((open) => !open), []);
  const closeBottom = useCallback(() => setBottomOpen(false), []);
  const selectBottomTab = useCallback((tab: TraderBottomTab) => {
    setBottomTab(tab);
    setBottomOpen(true);
  }, []);
  const changeGroup = useCallback((next: TraderWallGroupId) => setGroup(next), []);
  const selectSymbol = useCallback((symbol: string) => {
    setSelectedSymbol(symbol);
    setBottomTab("symbol");
    setBottomOpen(true);
  }, []);
  /** 히트맵 타일·기업 속보 티커 — 우측 관련 기업 소식을 바꾸고 하단 「종목 상세」에 그 종목 차트를 연다 */
  const selectCompany = useCallback((symbol: string) => {
    setCompanySymbol(symbol);
    setSelectedSymbol(symbol);
    setBottomTab("symbol");
    setBottomOpen(true);
  }, []);
  /** 개별 주식만 재무제표 드로어를 연다 — 거시·ETF·선물·코인·지수는 기존 동작 그대로 */
  const openFinancialsForStock = useCallback((symbol: string) => {
    const target = resolveTraderFinancialsTarget(symbol);
    if (target.kind === "excluded") return;
    setFinancialsSymbol(target.ticker);
  }, []);
  const closeFinancials = useCallback(() => setFinancialsSymbol(null), []);
  /** S&P 500 히트맵 타일·검색 결과 — 기존 종목 상세를 열면서 재무제표 드로어도 띄운다 */
  const selectStockAsset = useCallback(
    (symbol: string) => {
      selectCompany(symbol);
      openFinancialsForStock(symbol);
    },
    [selectCompany, openFinancialsForStock],
  );
  /** 중국주식 호가창 타일 — 차트 상세는 그대로 열고, 주식일 때만 재무제표 드로어를 띄운다 */
  const selectMarketAsset = useCallback(
    (symbol: string) => {
      selectSymbol(symbol);
      openFinancialsForStock(symbol);
    },
    [selectSymbol, openFinancialsForStock],
  );
  const openOrderbookWindow = useCallback(() => {
    onOpenMarketWindow("orderbook");
  }, [onOpenMarketWindow]);
  const openPredictionWindow = useCallback(
    () => onOpenMarketWindow("prediction"),
    [onOpenMarketWindow],
  );
  const openDeepBoard = useCallback(() => {
    const node = deepAnchorRef.current;
    if (!node) return;
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, []);
  const toggleLiveTv = onLiveTvToggle;
  const selectLiveChannel = onLiveTvSelect;

  /** 보드가 떠 있는 동안 낮은 우선순위 안내(알림 옵트인 배너 등)는 자리를 비운다 */
  useEffect(() => {
    if (hidden) return undefined;
    return claimNonUrgentNotice("traderSituationBoard");
  }, [hidden]);

  /** 키 2 · 3 · ESC — 2·3은 모드를 바꿔 지구본으로, ESC는 지구본으로 즉시 복귀(1은 지금 화면이라 그대로) */
  useEffect(() => {
    if (hidden) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (event.defaultPrevented) return;
        event.preventDefault();
        onClose();
        return;
      }
      const mode = globeModeHotkeyFromEvent(event, event.target, document.activeElement);
      if (!mode) return;
      event.preventDefault();
      if (mode === "trader") return;
      onSelectMode(mode);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hidden, onClose, onSelectMode]);

  const updatedStamp = formatWallUpdatedTime(quotes.tickerUpdatedAt);
  const updatedText = quotes.tickersFailed
    ? updatedStamp
      ? en
        ? `refresh failed · last value ${updatedStamp} KST`
        : `갱신 실패 · 마지막 값 ${updatedStamp} KST`
      : en
        ? "refresh failed — unverified"
        : "갱신 실패 — 미확인"
    : updatedStamp
      ? en
        ? `last update ${updatedStamp} KST`
        : `마지막 갱신 ${updatedStamp} KST`
      : en
        ? "checking prices… unverified"
        : "시세 확인 중… 미확인";

  return (
    <div
      data-trader-situation-board
      data-trader-wall
      data-trader-board-hidden={hidden ? "true" : undefined}
      data-trader-board-active={active ? "true" : undefined}
      role="region"
      aria-label={en ? "Markets — full-screen markets desk" : "시장 — 풀스크린 시장 보드"}
      aria-hidden={hidden ? true : undefined}
      className={`fixed inset-0 ${zc("immersive")} ${
        hidden ? "hidden" : "flex"
      } flex-col overflow-x-hidden overflow-y-auto bg-cv-termBg text-cv-termText`}
    >
      {/* ── 첫 화면(위) — 3단 트레이딩 월은 종전처럼 딱 100vh(부모 기준 h-full) ──
          방송이 확대돼 있으면 아래를 그만큼 비워 히어로·S&P 히트맵을 덮지 않는다 */}
      <div
        data-trader-wall-screen
        data-trader-wall-live-expanded={liveTvExpanded ? "1" : undefined}
        style={liveTvExpanded ? { paddingBottom: "min(21rem, 42dvh)" } : undefined}
        className="flex h-full min-h-0 shrink-0 flex-col overflow-hidden"
      >
      {/* ── 최상단: 큰 속보가 있을 때만 1줄 FLASH 배너 ───────────── */}
      {flashHero ? (
        <TraderFlashBanner
          hero={flashHero}
          tickers={quotes.tickers}
          lang={lang}
          onOpenOriginal={openHeroDetail}
          onGoTactical={goTactical}
          onDismiss={dismissFlash}
        />
      ) : null}
      {flashHero ? <TraderFlashReaction hero={flashHero} history={wallHistory} lang={lang} /> : null}
      {eventHero ? (
        <TraderEventExposure
          hero={eventHero}
          tickers={quotes.tickers}
          lang={lang}
          onSelectSymbol={selectSymbol}
          onOpenOriginal={openHeroDetail}
        />
      ) : null}

      {/* ── 머리: 모드 전환 · 방송 스위치 · 시세 자동 갱신 상태 ───── */}
      <header
        data-trader-wall-header
        className="relative z-20 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-cv-termLine bg-cv-termBg px-2 py-1.5"
      >
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-[1px] bg-cv-amber" />
          <span className="font-mono text-micro font-bold uppercase tracking-[0.14em] text-cv-termMuted">
            CrossCheckGlobe / Mode 01
          </span>
          <h1 className="font-mono text-meta font-bold uppercase tracking-[0.08em] text-cv-amberText">
            {en ? "Markets" : "시장"}
          </h1>
        </div>

        <div
          data-trader-wall-update
          className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-mono text-micro leading-none text-cv-termMuted"
        >
          <span
            data-trader-wall-auto-refresh
            title={
              en
                ? "Market data polling: every 30s while this view is visible. Separate from the TV switch."
                : "시세 자동 갱신: 이 화면이 보이고 탭이 보일 때만 30초마다. 방송 스위치와 별개입니다."
            }
            className="rounded-[2px] border border-cv-up/50 px-1 py-0.5 font-bold text-cv-up"
          >
            {en ? "Market auto-refresh · 30s" : "시세 자동 갱신 · 30초"}
          </span>
          <span data-trader-wall-updated-at suppressHydrationWarning>
            {updatedText}
          </span>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-1">
          <TraderLiveTvSwitch
            lang={lang}
            compact={compact}
            hidden={hidden}
            live={liveTv}
            liveOfficialChannels={liveOfficialChannels}
            onToggle={toggleLiveTv}
            onSelect={selectLiveChannel}
          />

          <MarketBellSwitch
            lang={lang}
            compact={compact}
            hidden={hidden}
            enabled={marketBellEnabled}
            onToggle={onMarketBellToggle}
          />

          <div role="group" aria-label={en ? "Switch mode" : "모드 전환"} className="flex items-center gap-1">
            {MODE_BUTTONS.map((item, index) => {
              const on = item.id === "trader";
              const prev = index > 0 ? MODE_BUTTONS[index - 1] : null;
              // 왼쪽 금융(1 시장·2 예측) | 오른쪽 지정학·물리(3 전황·4 인프라) 사이에 가느다란 구분선
              const divider =
                prev && prev.group !== item.group ? (
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    data-trader-board-mode-divider
                    className="mx-0.5 inline-block h-4 w-px shrink-0 bg-cv-termLine"
                  />
                ) : null;
              return (
                <Fragment key={item.id}>
                  {divider}
                  <button
                    type="button"
                    data-trader-board-mode={item.id}
                    aria-pressed={on}
                    onClick={() => onSelectMode(item.id)}
                    title={
                      item.id === "trader"
                        ? en
                          ? "Markets view (key 1)"
                          : "시장 화면 (키 1)"
                        : en
                          ? `Switch to ${item.en} mode (key ${item.key})`
                          : `${item.ko} 모드로 전환 (키 ${item.key})`
                    }
                    className={`${MODE_CHIP} ${
                      on
                        ? "border-cv-amber/70 bg-cv-amber/15 text-cv-amberText"
                        : "border-cv-termLine bg-cv-termBg text-cv-text2 hover:border-cv-amber/50 hover:text-cv-termText"
                    } ${FOCUS_RING}`}
                  >
                    <kbd aria-hidden className="font-mono text-micro">
                      {item.key}
                    </kbd>
                    <span>{en ? item.en : item.ko}</span>
                  </button>
                </Fragment>
              );
            })}
          </div>

          <button
            type="button"
            data-trader-board-close
            onClick={onClose}
            title={en ? "Close the markets view and return to the globe (Esc)" : "시장 화면을 닫고 지구본으로 돌아가기 (Esc)"}
            className={`${MODE_CHIP} border-cv-termLine bg-cv-termPanel text-cv-termText hover:border-cv-amber/60 hover:text-cv-amberText ${FOCUS_RING}`}
          >
            <span aria-hidden>✕</span>
            <span>{en ? "Back to globe" : "지구본으로"}</span>
          </button>
        </div>
      </header>

      {/* ── 3단 본문 ─────────────────────────────────────────────── */}
      <div
        data-trader-wall-main
        className={
          compact
            ? "flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-1.5"
            : "grid min-h-0 flex-1 grid-cols-[minmax(13rem,16rem)_minmax(0,1fr)_minmax(15rem,19rem)] gap-1.5 overflow-hidden p-1.5"
        }
      >
        {/* 좌측 — 기준 시각 · 속보 불릿 · 핵심 종목 */}
        <aside
          data-trader-wall-col="left"
          aria-label={en ? "Flash bullets and key tickers" : "속보 불릿 · 핵심 종목"}
          className="flex min-h-0 min-w-0 flex-col gap-1.5 overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg p-1.5"
        >
          <TraderWallClock lang={lang} running={active} />
          {/* 2026-12-27 필성 「좌측에 시장 전체에 영향을 줄만한 기업속보도 같이 매길 수 있도록」 */}
          <div className="flex min-h-0 flex-[1.4] flex-col overflow-hidden">
            <TraderCorporateFlash
              lang={lang}
              state={corporate}
              quotes={sp500.quotes}
              totalCap={sp500TotalCap}
              onOpenDetail={openDetail}
              onSelectSymbol={selectCompany}
              compact={compact}
              active={active}
              hidden={Boolean(hidden)}
            />
          </div>
          <div className="min-h-0 flex-1 flex-col overflow-y-auto border-t border-cv-termLine pt-1">
            <TraderNewsBullets lang={lang} model={newsModel} onOpenDetail={openDetail} />
          </div>
          <TraderMiniTickers
            lang={lang}
            tickers={quotes.tickers}
            onSelectSymbol={openFinancialsForStock}
          />
        </aside>

        {/* 중앙 — 차트 월(히어로) + S&P 500 히트맵 */}
        <section
          data-trader-wall-col="center"
          aria-label={en ? "Chart wall and sector heatmap" : "차트 월 · 섹터 히트맵"}
          className={`flex min-w-0 flex-col gap-1.5 ${compact ? "" : "min-h-0 overflow-hidden"}`}
        >
          <TraderWallCharts
            lang={lang}
            group={group}
            panels={panels}
            onGroupChange={changeGroup}
            tickers={quotes.tickers}
            history={quotes.history}
            compact={compact}
            onSelectSymbol={selectSymbol}
            heatmapUniverse={heatmapUniverse}
            onHeatmapUniverseChange={setHeatmapUniverse}
          />
          <Sp500Heatmap
            lang={lang}
            state={heatmapState}
            compact={compact}
            selectedSymbol={companySymbol}
            onSelectSymbol={selectStockAsset}
            universe={heatmapUniverse}
            onUniverseChange={setHeatmapUniverse}
          />
          <TraderBottomStrip lang={lang} tickers={quotes.tickers} onSelectSymbol={selectSymbol} />
        </section>

        {/* 우측 — 주요 뉴스 · 폴리마켓 · 관심종목 */}
        <aside
          data-trader-wall-col="right"
          aria-label={en ? "Top news, Polymarket, watchlist" : "주요 뉴스 · 폴리마켓 · 관심종목"}
          className={`flex min-h-0 min-w-0 flex-col gap-2 rounded-[2px] border border-cv-termLine bg-cv-termBg p-1.5 ${
            compact ? "" : "overflow-y-auto overflow-x-visible"
          }`}
        >
          <TraderCompanyNews
            lang={lang}
            symbol={shownCompanySymbol}
            quote={
              shownCompanySymbol
                ? sp500.quotes.get(shownCompanySymbol) ?? nasdaq100.quotes.get(shownCompanySymbol)
                : undefined
            }
            active={active}
            autoPicked={companySymbol == null && shownCompanySymbol != null}
            compact={compact}
          />
          <div className="border-t border-cv-termLine pt-1.5">
            <TraderTopNews lang={lang} items={newsModel.top} onOpenDetail={openDetail} />
          </div>
          <div className="border-t border-cv-termLine pt-1.5">
            <TraderPolymarketTop
              lang={lang}
              bets={topBets}
              onOpenMarket={onOpenMarket}
              onOpenFullWindow={openPredictionWindow}
            />
          </div>
          <div className="border-t border-cv-termLine pt-1.5">
            <TraderWatchlistSection lang={lang} />
          </div>
          <p className="mt-auto font-mono text-micro leading-snug text-cv-termMuted">
            {en
              ? "Prices: Yahoo Finance (S&P 500 · Nasdaq 100: 60s, others: 30s) · delay or closure is shown on each badge · company news: Google/Bing News RSS · not investment advice · keys 1·2·3 switch modes, Esc returns to the globe"
              : "시세 출처 Yahoo Finance(S&P 500·나스닥 100 60초·그 밖 30초) · 지연·휴장은 배지에 표시 · 기업 소식 Google·Bing 뉴스 RSS · 투자 권유 아님 · 키 1·2·3 모드 전환, Esc 지구본 복귀"}
          </p>
        </aside>
      </div>

      {/* ── 하단 상세 패널(접힘 기본) + 방송 미니 플레이어(방송 ON일 때만) ── */}
      <div data-trader-bottom-dock className="flex shrink-0 items-start border-t border-cv-termLine bg-cv-termBg">
        <div className="min-w-0 flex-1">
          <TraderBottomDetail
            lang={lang}
            open={bottomOpen}
            tab={bottomTab}
            item={detailItem}
            ticker={selectedTicker}
            tickers={quotes.tickers}
            onSelectTab={selectBottomTab}
            onToggle={toggleBottom}
            onClose={closeBottom}
            onOpenSignal={onOpenSignal}
            onOpenDeepBoard={openDeepBoard}
            onOpenFullWindow={openOrderbookWindow}
          />
        </div>
      </div>
      </div>

      {/* ── 첫 화면 아래(스크롤) — 마우스 휠로 그냥 내리면 선물·옵션·중국주식 등 시장 보드 → 지수 전체 표 → 심층 보드 ── */}
      <div
        data-trader-wall-scroll
        className="shrink-0 border-t border-cv-termLine bg-cv-termBg"
      >
        {/* 히어로 차트 월 바로 아래 — 선물·옵션·중국주식 호가창(히어로와 같은 15분 봉 타일, 2026-12-28 필성) */}
        <TraderMarketWall
          lang={lang}
          tickers={quotes.tickers}
          history={wallHistory}
          compact={compact}
          onSelectSymbol={selectMarketAsset}
          onOpenFullWindow={openOrderbookWindow}
        />

        <section
          data-trader-scroll-indices
          aria-label={en ? "Global indices — full table" : "글로벌 지수 전체 표"}
          className="border-b border-cv-termLine px-2 py-2"
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="font-mono text-meta font-bold uppercase tracking-[0.08em] text-cv-amberText">
              {en ? "Global indices — full table" : "글로벌 지수 전체 표"}
            </h2>
            <span className="font-mono text-micro leading-none text-cv-termMuted">
              {en
                ? "prev-day · delay/closed on badge · scroll back up for the Markets view"
                : "전일 대비 · 지연·휴장은 배지에 표시 · 위로 올리면 시장 화면"}
            </span>
            <span
              data-trader-scroll-updated
              className="ml-auto font-mono text-micro leading-none text-cv-termMuted"
            >
              {updatedText}
            </span>
          </div>
          <div className="mt-1.5">
            <TraderGlobalIndexTable lang={lang} tickers={quotes.tickers} variant="scroll" />
          </div>
          <p className="mt-1.5 font-mono text-micro leading-snug text-cv-termMuted">
            {en
              ? "Prices: Yahoo Finance via the existing free route · missing values stay unverified · not investment advice"
              : "시세 출처 Yahoo Finance(기존 무료 라우트) · 없는 값은 미확인 · 투자 권유 아님"}
          </p>
        </section>

        <div ref={deepAnchorRef} data-trader-deep-anchor>
          <TraderSituationBoardDeep
            embedded
            lang={lang}
            hidden={hidden}
            active={active}
            onClose={onClose}
            onSelectMode={onSelectMode}
            onViewOnGlobe={onViewOnGlobe ?? NOOP_TARGET}
            ukmtoIncidents={ukmtoIncidents}
            portWatchByChokeId={portWatchByChokeId}
            energyState={energyState}
            aisVessels={aisVessels}
            secFeed={secFeed}
            dscaFeed={dscaFeed}
            newsPool={newsPool}
            stateMediaFeed={stateMediaFeed}
            marketMacroItems={marketMacroItems}
            markets={markets}
            moverNews={moverNews}
            onOpenMarket={onOpenMarket}
            onOpenSignal={onOpenSignal}
            onOpenMarketWindow={onOpenMarketWindow}
            compact={compact}
          />
        </div>
      </div>

      {financialsSymbol ? (
        <StockFinancialsDrawer
          key={financialsSymbol}
          symbol={financialsSymbol}
          lang={lang}
          onClose={closeFinancials}
        />
      ) : null}
    </div>
  );
}
