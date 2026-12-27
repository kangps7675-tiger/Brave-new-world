"use client";

import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import type { AisVessel } from "@/data/geoTypes";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { ChokepointAisObservation } from "@/lib/chokepointStressForUi";
import type { EnergyAnomaliesState } from "@/components/globe/hooks/useEnergyAnomalies";
import type { DscaFeedState, SecFeedState } from "@/components/globe/hooks/useSecDscaLive";
import type { NewsStreamItem } from "@/lib/news/types";
import type { MarketMacroEntry } from "@/lib/news/marketMacroNews";
import { marketMacroCategoryLabel } from "@/lib/news/marketMacroNews";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { MoverNews } from "@/lib/marketMovers";
import type { GlobeModeId } from "@/lib/globeModes";
import { globeModeHotkeyFromEvent } from "@/lib/globeModes";
import { claimNonUrgentNotice } from "@/lib/nonUrgentNotices";
import { zc } from "@/lib/uiStack";
import { stressLevelColor, stressLevelLabel } from "@/lib/logisticsStress";
import { changeTone, formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import { formatSpreadPoints } from "@/lib/kalshi/match";
import {
  buildTraderBoardChokepoints,
  countChokepointLevels,
  countTraderTriggerKinds,
  formatTransitChangePct,
  formatUsdCompact,
  pickTraderBoardMovers,
  pickTraderBoardSpreads,
  selectSupplyChainTriggers,
  triggerKindLabel,
} from "@/lib/traderSituationBoard";
import { TraderTriggersStrip } from "@/components/globe/TraderTriggersStrip";
import { EnergyAnomalyPanel } from "@/components/globe/EnergyAnomalyPanel";
import { SeaRegionPanel } from "@/components/globe/SeaRegionPanel";
import { WarRiskStrip } from "@/components/globe/WarRiskStrip";
import { CorridorTextPanel } from "@/components/globe/CorridorTextPanel";
import { InternetOutagePanel } from "@/components/globe/InternetOutagePanel";
import { SecDscaLivePanel } from "@/components/globe/SecDscaLivePanel";
import {
  MacroDeskTerminal,
  type MacroDeskSection,
} from "@/components/globe/macro/MacroDeskTerminal";
import { MarketGridDesk } from "@/components/globe/markets/MarketGridDesk";
import { useKalshiFeed } from "@/components/globe/kalshi/useKalshiFeed";
import { UnifiedPreEventTimelinePanel } from "@/components/globe/UnifiedPreEventTimelinePanel";

/**
 * 모드 3 「트레이더 상황판」의 심층 보드 — 옛 11카드 풀스크린 보드(블룸버그/트레이딩 터미널 톤).
 *
 * 2026-12-27부터 3키의 첫 화면은 3단 트레이딩 월(`TraderSituationBoard.tsx`)이고, 이 보드는
 * 월 머리의 「심층 보드」 단추로만 연다(열 때만 마운트 → 자료 요청·과금 없음).
 *
 * 지구본 위를 불투명한 먹색 터미널 바탕으로 덮고, 지구본이 이미 들고 있는 자료와
 * 기존 패널만 다시 배치한다(신규 AI·번역·유료 API 호출 0건).
 *
 *  01 5대 해협 · 물류 스트레스  — UKMTO(공식) + IMF PortWatch 통과량 (지구본 초크포인트와 같은 계산)
 *  02 에너지 · 지진            — EnergyAnomalyPanel(USGS 지진 · NASA FIRMS 열점 · 전력 · EU 가스)
 *  03 해양                     — WarRiskStrip(보도 기준 전쟁위험 보험료) + SeaRegionPanel(해역 판단)
 *  04 회랑                     — CorridorTextPanel (정적 텍스트 목록)
 *  05 차단                     — InternetOutagePanel (조지아텍 IODA 인터넷 차단)
 *  06 시장 · 거시              — 시장·거시 헤드라인(뉴스 풀) + MacroDeskTerminal(M2·유동성·COT·금리·운임)
 *  07 원자재 · 국채 · 환율     — MarketGridDesk(선물·옵션·환율·방산·채권 격자)
 *     * 2026-12-28부터 3키 월 안에서는 이 카드를 히어로 차트 월 바로 아래(스크롤 첫 칸)로 옮겨(`hideMarketGrid`)
 *       10카드로 그린다 — 같은 보드를 두 번 그리지 않는다. 단독 보드에서는 기본값(false)이라 11카드 그대로.
 *  08 예측시장 급변            — Polymarket 24시간 급변(pickMarketMovers) + Kalshi 괴리(pickSpreadBadges)
 *  09 공급망 불가항력 · 수출통제 트리거 — TraderTriggersStrip(공급 갈래만)
 *  10 긴급공시(8-K) · 무기수출  — SecDscaLivePanel(SEC EDGAR · DSCA)
 *  11 D-Day 통합 징후 타임라인 · 시장 공포 축 — UnifiedPreEventTimelinePanel
 *     (여행경보 급상향 · 수렴 경보 · 속보 · 국영통신사 논조 · VIX/OVX/원유/금 공포 축을
 *      D-72h → D-0h 시간 순으로 맞춘 카드. 자료가 없는 축은 비워 둔다)
 *
 * 값이 없으면 숫자를 지어내지 않고 「미확인」·「없음」으로 적는다. 투자 권유 표현은 쓰지 않는다.
 * 각 카드의 「지구본에서 위치 보기 →」는 관측/전술 모드로 돌아가 그 좌표로 날아간다.
 * 키 1 · 2 · 3 은 보드가 열려 있을 때도 바로 모드를 바꾼다(1·2로 나가면 보드가 닫힌다).
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

const GO_BTN = `inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-cv-focus/60 bg-cv-focus/10 px-1.5 py-0.5 font-mono text-micro font-semibold leading-none text-cv-focus transition hover:border-cv-focus hover:bg-cv-focus/20 motion-reduce:transition-none ${FOCUS_RING}`;

const MODE_CHIP =
  "inline-flex shrink-0 items-center gap-1 rounded-[2px] border px-2 py-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] transition motion-reduce:transition-none";

export type TraderBoardGlobeTarget = {
  lat: number;
  lng: number;
  /** 돌아갈 지구본 모드 — 관측(1) 또는 전술(2) */
  mode: "observe" | "tactical";
  /** 함께 켜 둘 레이어(예: 해협은 물류 거점·해상 항로) */
  layers?: ReadonlyArray<keyof LayerPrefs>;
  altitude?: number;
};

export type TraderSituationBoardDeepProps = {
  lang: LabelLanguage;
  /** 시장 큰 창에 가려졌는가 — 보이지 않고 자료 요청도 멈춘다 */
  hidden?: boolean;
  /** 보드 자료 요청을 켤지 — hidden 이면 false */
  active?: boolean;
  /** 지구본으로 돌아가기(관측 모드) */
  onClose: () => void;
  /** 1 관측 · 2 전술 · 3 트레이더 — 부모가 프리셋 적용·저장·주소 동기화를 맡는다 */
  onSelectMode: (mode: GlobeModeId) => void;
  /** 「지구본에서 위치 보기 →」 — 부모가 모드를 맞추고 그 좌표로 날아간다 */
  onViewOnGlobe: (target: TraderBoardGlobeTarget) => void;
  ukmtoIncidents: readonly UkmtoIncidentPoint[];
  portWatchByChokeId: Record<string, ChokepointAisObservation>;
  energyState: EnergyAnomaliesState;
  aisVessels: readonly AisVessel[];
  secFeed: SecFeedState;
  dscaFeed: DscaFeedState;
  newsPool: readonly NewsStreamItem[];
  /** 뉴스스트림의 국영 피드(`stateMedia`) — 국영통신사 동시 논조 변화 축에 쓴다 */
  stateMediaFeed?: readonly NewsStreamItem[] | null;
  marketMacroItems: readonly MarketMacroEntry[];
  markets: readonly PolymarketMarket[];
  moverNews: readonly MoverNews[];
  /** 예측시장 한 줄을 누르면 그 마켓 보고서를 연다 */
  onOpenMarket: (marketId: string) => void;
  /** 시장·거시 헤드라인·트리거 제목을 누르면 사건 파일을 연다 */
  onOpenSignal: (item: NewsStreamItem) => void;
  /** 카드 머리의 「전체 창 ↗」 — 기존 시장 큰 창(호가창·예측시장·매크로 데스크)을 연다 */
  onOpenMarketWindow: (category: "orderbook" | "prediction" | "macro", macroSection?: MacroDeskSection) => void;
  /** 좁은 화면(간이 뷰)이면 내부 패널도 compact로 */
  compact?: boolean;
  /** 「트레이더 월」 단추·키 3 — 3단 트레이딩 월로 돌아간다 */
  onOpenWall?: () => void;
  /**
   * 3키 트레이딩 월 첫 화면 아래에 이어 붙는 인라인 모드(2026-12-27 필성 「창 아래로 내리면서 볼 수 있었으면 좋겠어」).
   * fixed 전체 화면·자체 머리·키보드 단축키·안내 자리 양보를 끄고 11카드 격자만 흐름 안에 그린다.
   * 부모가 React.memo로 격리해 상단 30초 시세 폴링·방송 iframe과 재렌더를 끊는다.
   */
  embedded?: boolean;
  /**
   * 「원자재 · 국채 · 환율」 카드(MarketGridDesk — 선물·옵션·중국주식·환율·방산)를 빼고 10카드로 그린다.
   * TraderSituationBoard가 이 보드를 히어로 차트 월 바로 아래에 따로 붙일 때 true — 같은 보드가 두 번 나오지 않게.
   */
  hideMarketGrid?: boolean;
};

const MODE_BUTTONS: readonly { id: GlobeModeId; key: string; ko: string; en: string }[] = [
  { id: "observe", key: "1", ko: "관측", en: "Observe" },
  { id: "tactical", key: "2", ko: "전술", en: "Tactical" },
  { id: "trader", key: "3", ko: "트레이더", en: "Trader" },
];

/** 국영 피드 기본값 — 매 렌더 새 배열을 만들지 않는다 */
const EMPTY_STATE_MEDIA_FEED: readonly NewsStreamItem[] = [];

function BoardCard({
  index,
  title,
  count,
  action,
  children,
}: {
  index: string;
  title: string;
  count?: string | null;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-cv-termLine bg-cv-termPanel px-3 py-1.5">
        <span aria-hidden className="font-mono text-micro font-bold tabular-nums text-cv-amberText">
          {index}
        </span>
        <h2 className="min-w-0 font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-termText">
          {title}
        </h2>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {count ? (
            <span className="font-mono text-micro tabular-nums leading-none text-cv-termMuted">{count}</span>
          ) : null}
          {action}
        </div>
      </header>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function FullWindowButton({
  attr,
  label,
  onClick,
}: {
  attr: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-trader-board-open={attr}
      onClick={onClick}
      className={`shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro leading-none text-cv-text2 transition hover:border-cv-amber/60 hover:text-cv-amberText motion-reduce:transition-none ${FOCUS_RING}`}
    >
      {label}
    </button>
  );
}

function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="px-3 py-2 text-micro leading-snug text-cv-termMuted">{children}</p>;
}

export const TraderSituationBoardDeep = memo(function TraderSituationBoardDeep({
  lang,
  hidden = false,
  active: activeProp,
  onClose,
  onSelectMode,
  onViewOnGlobe,
  ukmtoIncidents,
  portWatchByChokeId,
  energyState,
  aisVessels,
  secFeed,
  dscaFeed,
  newsPool,
  stateMediaFeed = EMPTY_STATE_MEDIA_FEED,
  marketMacroItems,
  markets,
  moverNews,
  onOpenMarket,
  onOpenSignal,
  onOpenMarketWindow,
  compact = false,
  onOpenWall,
  embedded = false,
  hideMarketGrid = false,
}: TraderSituationBoardDeepProps) {
  const en = lang === "en";
  const active = !hidden && activeProp !== false;
  /** 3키 월은 「원자재·국채·환율」 카드를 히어로 아래로 옮겼으므로 10카드, 단독 보드는 11카드 */
  const cardCount = hideMarketGrid ? 10 : 11;
  const [now, setNow] = useState(() => Date.now());
  const [macroSection, setMacroSection] = useState<MacroDeskSection>("institutional");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  /** 보드가 떠 있는 동안 낮은 우선순위 안내(알림 옵트인 배너 등)는 자리를 비운다. 인라인 모드는 부모가 이미 잡는다 */
  useEffect(() => {
    if (hidden || embedded) return undefined;
    return claimNonUrgentNotice("traderSituationBoard");
  }, [hidden, embedded]);

  /** 키 1 · 2 · 3 — 관측·전술은 모드를 바꿔 지구본으로, 3(트레이더)은 트레이딩 월로 돌아간다. 인라인 모드는 부모가 듣는다 */
  useEffect(() => {
    if (hidden || embedded) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      const mode = globeModeHotkeyFromEvent(event, event.target, document.activeElement);
      if (!mode) return;
      event.preventDefault();
      if (mode === "trader") {
        onOpenWall?.();
        return;
      }
      onSelectMode(mode);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hidden, embedded, onSelectMode, onOpenWall]);

  const kalshi = useKalshiFeed({ active });

  const chokepoints = useMemo(
    () => buildTraderBoardChokepoints(ukmtoIncidents, portWatchByChokeId),
    [ukmtoIncidents, portWatchByChokeId],
  );
  const levelCounts = useMemo(() => countChokepointLevels(chokepoints), [chokepoints]);
  const movers = useMemo(
    () => pickTraderBoardMovers(markets, moverNews, now, 5),
    [markets, moverNews, now],
  );
  const spreads = useMemo(() => pickTraderBoardSpreads(kalshi.matches, now, 3), [kalshi.matches, now]);
  const supplyTriggers = useMemo(() => selectSupplyChainTriggers(newsPool, now), [newsPool, now]);
  const triggerCounts = useMemo(() => countTraderTriggerKinds(newsPool, now), [newsPool, now]);
  const macroHeadlines = useMemo(() => marketMacroItems.slice(0, 6), [marketMacroItems]);

  const chokepointSummary = en
    ? `elevated ${levelCounts.elevated} · watch ${levelCounts.watch} · normal ${levelCounts.normal} · insufficient ${levelCounts.unknown}`
    : `높음 ${levelCounts.elevated} · 경계 ${levelCounts.watch} · 정상 ${levelCounts.normal} · 관측 부족 ${levelCounts.unknown}`;

  const energyCount =
    energyState.kind === "ok" ? `${energyState.anomalies.length}${en ? "" : "건"}` : null;
  const supplyCount = `${supplyTriggers.length}${en ? "" : "건"}`;
  const moverCount = `${movers.length}${en ? "" : "건"}`;
  const spreadCount = kalshi.loading || kalshi.error ? null : `${spreads.length}${en ? "" : "건"}`;

  const otherTriggerCounts = triggerCounts.filter(
    (row) => row.kind !== "supply_force_majeure" && row.count > 0,
  );

  const goObserve = (lat: number, lng: number, altitude = 0.9) =>
    onViewOnGlobe({ lat, lng, mode: "observe", altitude });

  return (
    <div
      data-trader-deep-board
      data-trader-deep-embedded={embedded ? "1" : undefined}
      data-trader-situation-board={embedded ? undefined : ""}
      data-trader-board-hidden={hidden && !embedded ? "true" : undefined}
      data-trader-board-active={active ? "true" : undefined}
      role="region"
      aria-label={
        embedded
          ? en
            ? `Deep board — ${cardCount} cards`
            : `심층 보드 — ${cardCount}개 카드`
          : en
            ? "Trader situation board"
            : "트레이더 상황판"
      }
      aria-hidden={hidden ? true : undefined}
      className={
        embedded
          ? "min-w-0 bg-cv-termBg text-cv-termText"
          : `fixed inset-0 ${zc("immersive")} ${
              hidden ? "hidden" : "flex"
            } flex-col overflow-y-auto bg-cv-termBg text-cv-termText`
      }
    >
      {embedded ? (
        <div
          data-trader-deep-head
          className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-cv-termLine bg-cv-termPanel px-3 py-1.5"
        >
          <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-[1px] bg-cv-amber" />
          <h2 className="font-mono text-meta font-bold uppercase tracking-[0.08em] text-cv-amberText">
            {en ? `Deep board — ${cardCount} cards` : `심층 보드 — ${cardCount}개 카드`}
          </h2>
          <span className="min-w-0 font-mono text-micro leading-snug text-cv-termMuted">
            {en
              ? `Straits & logistics · energy · maritime · corridors · outages · macro desk${hideMarketGrid ? "" : " · orderbook grid"} · prediction movers · triggers · filings · D-Day timeline`
              : `5대 해협·물류 · 에너지 · 해양 · 회랑 · 차단 · 시장·거시${hideMarketGrid ? "" : " · 원자재·국채·환율"} · 예측시장 급변 · 공급망 트리거 · 긴급공시 · D-Day 타임라인`}
          </span>
          <span className="ml-auto font-mono text-micro leading-snug text-cv-termMuted">
            {en ? "Not live quotes · not investment advice" : "실시간 시세 아님 · 투자 권유 아님"}
          </span>
        </div>
      ) : (
        /* ── 머리 ─────────────────────────────────────────────────── */
        <header className="sticky top-0 z-10 shrink-0 border-b border-cv-termLine bg-cv-termBg">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-[1px] bg-cv-amber" />
            <span className="font-mono text-micro font-bold uppercase tracking-[0.14em] text-cv-termMuted">
              CrossCheckGlobe / Mode 03
            </span>
            <h1 className="font-mono text-meta font-bold uppercase tracking-[0.08em] text-cv-amberText">
              {en ? "Trader situation board" : "트레이더 상황판"}
            </h1>
          </div>
          <div
            role="group"
            aria-label={en ? "Switch mode" : "모드 전환"}
            className="ml-auto flex flex-wrap items-center gap-1"
          >
            {MODE_BUTTONS.map((item) => {
              const on = item.id === "trader";
              return (
                <button
                  key={item.id}
                  type="button"
                  data-trader-board-mode={item.id}
                  aria-pressed={on}
                  onClick={() => {
                    if (item.id === "trader" && onOpenWall) {
                      onOpenWall();
                      return;
                    }
                    onSelectMode(item.id);
                  }}
                  title={
                    item.id === "trader"
                      ? onOpenWall
                        ? en
                          ? "Back to the 3-column trading wall (key 3)"
                          : "3단 트레이딩 월로 (키 3)"
                        : en
                          ? "Trader situation board (key 3)"
                          : "트레이더 상황판 (키 3)"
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
              );
            })}
            <button
              type="button"
              data-trader-board-close
              onClick={onClose}
              title={en ? "Close the board and return to the globe (Observe mode)" : "보드를 닫고 지구본(관측 모드)으로 돌아가기"}
              className={`${MODE_CHIP} border-cv-termLine bg-cv-termPanel text-cv-termText hover:border-cv-amber/60 hover:text-cv-amberText ${FOCUS_RING}`}
            >
              <span aria-hidden>✕</span>
              <span>{en ? "Back to globe" : "지구본으로 돌아가기"}</span>
            </button>
            {onOpenWall ? (
              <button
                type="button"
                data-trader-board-wall
                onClick={onOpenWall}
                title={en ? "Back to the 3-column trading wall (key 3)" : "3단 트레이딩 월로 (키 3)"}
                className={`${MODE_CHIP} border-cv-amber/60 bg-cv-amber/10 text-cv-amberText hover:border-cv-amber ${FOCUS_RING}`}
              >
                <span aria-hidden>◂</span>
                <span>{en ? "Trading wall" : "트레이딩 월"}</span>
              </button>
            ) : null}
          </div>
        </div>
        <p className="border-t border-cv-termLine px-3 py-1 font-mono text-micro leading-snug text-cv-termMuted">
          {en
            ? "Not live quotes · sources and timestamps sit on each card · not investment advice · keys 1 · 2 · 3 switch modes"
            : "실시간 시세 아님 · 출처와 시각은 각 카드에 표시 · 투자 권유 아님 · 키 1 · 2 · 3 으로 모드 전환"}
          </p>
        </header>
      )}

      {/* ── 보드 격자 ────────────────────────────────────────────── */}
      <div className="grid min-w-0 grid-cols-1 gap-2 p-2 md:grid-cols-2 2xl:grid-cols-3">
        {/* 1열 — 지정학 · 물류 */}
        <div className="flex min-w-0 flex-col gap-2" data-trader-board-col="physical">
          <BoardCard
            index="01"
            title={en ? "Five straits · logistics stress" : "5대 해협 · 물류 스트레스"}
            count={chokepointSummary}
          >
            <ul className="divide-y divide-cv-termLine/50" data-trader-chokepoint-list>
              {chokepoints.map((row) => {
                const color = stressLevelColor(row.stress.level);
                const pctText = formatTransitChangePct(row.changePct);
                const name = en ? row.nameEn : row.nameKo;
                const pctClass =
                  row.changePct == null
                    ? "text-cv-termMuted"
                    : row.changePct < 0
                      ? "text-cv-down"
                      : row.changePct > 0
                        ? "text-cv-up"
                        : "text-cv-termMuted";
                return (
                  <li key={row.id} data-trader-chokepoint={row.id} className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-meta font-semibold text-cv-termText">{name}</span>
                      <span
                        className="shrink-0 rounded-[2px] border px-1 font-mono text-micro font-semibold leading-[1.4]"
                        style={{ color, borderColor: color }}
                        title={en ? "Grade uses UKMTO official incidents only" : "등급은 UKMTO 공식 사건만으로 매깁니다"}
                      >
                        {stressLevelLabel(row.stress.level, lang)}
                      </span>
                      {row.isDemo ? (
                        <span className="shrink-0 rounded-[2px] border border-cv-warn/50 px-1 font-mono text-micro font-bold text-cv-warn">
                          DEMO
                        </span>
                      ) : null}
                      <span className="ml-auto font-mono text-micro text-cv-termMuted">
                        {en ? "PortWatch Δ" : "통과량 Δ"}
                      </span>
                      <span className={`font-mono text-meta font-semibold tabular-nums ${pctClass}`}>
                        {pctText ?? (en ? "unverified" : "미확인")}
                      </span>
                    </div>

                    {row.stress.signals.length > 0 ? (
                      <ul className="mt-1 space-y-0.5">
                        {row.stress.signals.map((signal, i) => (
                          <li
                            key={`${row.id}-signal-${i}`}
                            className="flex items-start gap-1.5 text-micro leading-snug text-cv-text2"
                          >
                            <span className="shrink-0 rounded-[2px] border border-cv-termLine px-1 font-mono text-micro leading-[1.4] text-cv-termMuted">
                              {signal.tier}
                            </span>
                            <span className="min-w-0 flex-1">
                              {en ? signal.labelEn : signal.labelKo}
                              <span className="text-cv-termMuted">
                                {" · "}
                                {en ? signal.sourceEn : signal.sourceKo}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-micro leading-snug text-cv-termMuted">
                        {en
                          ? "No grade-A incident nearby in the last 7 days — grade withheld. Transit change is shown when observed."
                          : "최근 7일 인근 A급 사건 없음 · 등급 판정 보류. 통과량 변화는 관측되면 표시합니다."}
                      </p>
                    )}

                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-trader-go-globe={`choke:${row.id}`}
                        onClick={() =>
                          onViewOnGlobe({
                            lat: row.lat,
                            lng: row.lng,
                            mode: "observe",
                            layers: ["showLogisticsRisk"],
                            altitude: 0.72,
                          })
                        }
                        className={GO_BTN}
                      >
                        {en ? "View on globe →" : "지구본에서 위치 보기 →"}
                      </button>
                      {row.observedAt ? (
                        <span className="font-mono text-micro tabular-nums text-cv-termMuted">
                          IMF PortWatch {row.observedAt.slice(0, 10)}
                        </span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="border-t border-cv-termLine px-3 py-1 font-mono text-micro leading-snug text-cv-termMuted">
              {en
                ? "Grade A: UKMTO (official) · Grade B: IMF PortWatch (satellite AIS, weekly, lagged) · observation-based, not an official logistics index"
                : "등급 A: UKMTO(공식) · 등급 B: IMF PortWatch(위성 AIS, 주간·지연) · 관측 기반 추정이며 공식 물류 지표가 아닙니다"}
            </p>
          </BoardCard>

          <BoardCard index="02" title={en ? "Energy · earthquakes" : "에너지 · 지진"} count={energyCount}>
            <EnergyAnomalyPanel
              lang={lang}
              compact={compact}
              state={energyState}
              onGoToLocation={(lat, lng) => goObserve(lat, lng, 0.9)}
            />
          </BoardCard>

          <BoardCard index="03" title={en ? "Maritime · war risk · sea state" : "해양 · 전쟁위험 · 해역"}>
            <WarRiskStrip lang={lang} compact={compact} flush />
            <SeaRegionPanel
              lang={lang}
              embedded
              vessels={aisVessels}
              onGoToLocation={(lat, lng) => goObserve(lat, lng, 0.9)}
            />
          </BoardCard>

          <BoardCard index="04" title={en ? "Corridors" : "회랑"}>
            <CorridorTextPanel lang={lang} compact={compact} flush />
          </BoardCard>

          <BoardCard index="05" title={en ? "Internet blackouts" : "차단"}>
            <InternetOutagePanel
              lang={lang}
              compact={compact}
              onGoToLocation={(lat, lng) => goObserve(lat, lng, 0.9)}
            />
          </BoardCard>
        </div>

        {/* 2열 — 시장 · 거시 */}
        <div className="flex min-w-0 flex-col gap-2" data-trader-board-col="market">
          <BoardCard
            index="06"
            title={en ? "Markets · macro" : "시장 · 거시"}
            action={
              <FullWindowButton
                attr="macro"
                label={en ? "Full window ↗" : "전체 창 ↗"}
                onClick={() => onOpenMarketWindow("macro", macroSection)}
              />
            }
          >
            <div className="border-b border-cv-termLine px-3 py-2" data-trader-macro-headlines>
              <p className="font-mono text-micro font-semibold uppercase tracking-[0.1em] text-cv-amberText">
                {en ? "Market · macro headlines" : "시장 · 거시 헤드라인"}
              </p>
              {macroHeadlines.length === 0 ? (
                <p className="mt-1 text-micro leading-snug text-cv-termMuted">
                  {en
                    ? "No market or macro headlines received yet."
                    : "아직 받은 시장·거시 헤드라인이 없습니다."}
                </p>
              ) : (
                <ul className="mt-1 divide-y divide-cv-termLine/40">
                  {macroHeadlines.map((entry) => {
                    const item = entry.item;
                    const headline = en ? item.title : item.titleKo?.trim() || item.title;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          data-trader-macro-headline
                          onClick={() => onOpenSignal(item)}
                          className={`block w-full py-1 text-left transition hover:bg-cv-termPanel motion-reduce:transition-none ${FOCUS_RING}`}
                        >
                          <span className="block text-micro font-semibold leading-snug text-cv-termText">
                            {headline}
                          </span>
                          <span className="font-mono text-micro text-cv-termMuted">
                            {marketMacroCategoryLabel(entry.category, lang)}
                            {item.source ? ` · ${item.source}` : ""}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <MacroDeskTerminal
              lang={lang}
              active={active}
              section={macroSection}
              onSectionChange={setMacroSection}
            />
          </BoardCard>

          {hideMarketGrid ? null : (
            <BoardCard
              index="07"
              title={en ? "Commodities · rates · FX" : "원자재 · 국채 · 환율"}
              action={
                <FullWindowButton
                  attr="orderbook"
                  label={en ? "Full window ↗" : "전체 창 ↗"}
                  onClick={() => onOpenMarketWindow("orderbook")}
                />
              }
            >
              <MarketGridDesk lang={lang} active={active} />
            </BoardCard>
          )}
        </div>

        {/* 3열 — 예측시장 · 트리거 · 공시 */}
        <div
          className="flex min-w-0 flex-col gap-2 md:col-span-2 2xl:col-span-1"
          data-trader-board-col="events"
        >
          <BoardCard
            index={hideMarketGrid ? "07" : "08"}
            title={en ? "Prediction markets · sharp moves" : "예측시장 급변"}
            count={moverCount}
            action={
              <FullWindowButton
                attr="prediction"
                label={en ? "Full window ↗" : "전체 창 ↗"}
                onClick={() => onOpenMarketWindow("prediction")}
              />
            }
          >
            <div className="border-b border-cv-termLine" data-trader-prediction-movers>
              <p className="border-b border-cv-termLine px-3 py-1 font-mono text-micro font-semibold uppercase tracking-[0.08em] text-cv-termMuted">
                {en ? "Polymarket · 24h moves (5%p+)" : "폴리마켓 · 24시간 급변 (5%p 이상)"}
              </p>
              {movers.length === 0 ? (
                <EmptyLine>
                  {en
                    ? "No Polymarket market moved 5%p or more in the last 24 hours."
                    : "최근 24시간 동안 5%p 이상 움직인 폴리마켓 마켓이 없습니다."}
                </EmptyLine>
              ) : (
                <ul className="divide-y divide-cv-termLine/40">
                  {movers.map((mover) => {
                    const tone = changeTone(mover.market.change24h);
                    const deltaClass =
                      tone === "up" ? "text-cv-up" : tone === "down" ? "text-cv-down" : "text-cv-termMuted";
                    const volume = formatUsdCompact(mover.market.volume24h);
                    return (
                      <li key={mover.market.id}>
                        <button
                          type="button"
                          data-trader-mover-row={mover.market.id}
                          onClick={() => onOpenMarket(mover.market.id)}
                          className={`block w-full px-3 py-1.5 text-left transition hover:bg-cv-termPanel motion-reduce:transition-none ${FOCUS_RING}`}
                        >
                          <span className="flex items-baseline gap-2">
                            <span className="min-w-0 flex-1 text-meta font-semibold leading-snug text-cv-termText">
                              {mover.market.question}
                            </span>
                            <span className="shrink-0 font-mono text-meta font-bold tabular-nums text-cv-termText">
                              {formatProbabilityPercent(mover.market.probability)}
                            </span>
                            <span className={`shrink-0 font-mono text-micro font-bold tabular-nums ${deltaClass}`}>
                              {formatChangePoints(mover.market.change24h)}
                            </span>
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 font-mono text-micro text-cv-termMuted">
                            <span>
                              {en ? "24h volume " : "24시간 거래대금 "}
                              {volume ?? (en ? "unverified" : "미확인")}
                            </span>
                            <span>
                              {mover.cause
                                ? en
                                  ? `linked headline: ${mover.cause.title}`
                                  : `같은 시간대 속보: ${mover.cause.title}`
                                : en
                                  ? "no linked headline"
                                  : "같은 시간대 속보 없음"}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div data-trader-prediction-spreads>
              <p className="flex items-center justify-between gap-2 border-b border-cv-termLine px-3 py-1 font-mono text-micro font-semibold uppercase tracking-[0.08em] text-cv-termMuted">
                <span>{en ? "Polymarket ↔ Kalshi spread (3%p+)" : "폴리마켓 ↔ 칼시 괴리 (3%p 이상)"}</span>
                {spreadCount ? <span className="tabular-nums">{spreadCount}</span> : null}
              </p>
              {kalshi.loading ? (
                <EmptyLine>{en ? "Checking Kalshi…" : "칼시를 확인하는 중…"}</EmptyLine>
              ) : kalshi.error ? (
                <EmptyLine>
                  {en ? "Kalshi data unavailable — unverified." : "칼시 자료를 받지 못했습니다 — 미확인."}
                </EmptyLine>
              ) : spreads.length === 0 ? (
                <EmptyLine>
                  {en
                    ? "No matched market spread 3%p or wider right now."
                    : "지금은 3%p 이상 벌어진 짝 맞는 마켓이 없습니다."}
                </EmptyLine>
              ) : (
                <ul className="divide-y divide-cv-termLine/40">
                  {spreads.map((match) => (
                    <li key={match.polymarketId}>
                      <button
                        type="button"
                        data-trader-spread-row={match.polymarketId}
                        onClick={() => onOpenMarket(match.polymarketId)}
                        className={`block w-full px-3 py-1.5 text-left transition hover:bg-cv-termPanel motion-reduce:transition-none ${FOCUS_RING}`}
                      >
                        <span className="block text-meta font-semibold leading-snug text-cv-termText">
                          {match.polymarketQuestion}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 font-mono text-micro tabular-nums text-cv-termMuted">
                          <span>
                            Polymarket {formatProbabilityPercent(match.polymarketProbability)}
                          </span>
                          <span>Kalshi {formatProbabilityPercent(match.kalshiProbability)}</span>
                          <span className="font-bold text-cv-warn">
                            {formatSpreadPoints(match.spreadPp)}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="border-t border-cv-termLine px-3 py-1 font-mono text-micro leading-snug text-cv-termMuted">
                {en
                  ? "Spread shows how far apart the two markets are, not which one is right. Sources: Polymarket, Kalshi. Not investment advice."
                  : "괴리는 두 시장이 얼마나 벌어졌는지만 적고 어느 쪽이 맞는지는 판단하지 않습니다. 출처: Polymarket, Kalshi. 투자 권유 아님."}
              </p>
            </div>
          </BoardCard>

          <BoardCard
            index={hideMarketGrid ? "08" : "09"}
            title={en ? "Supply force majeure · export controls" : "공급망 불가항력 · 수출통제 트리거"}
            count={supplyCount}
          >
            <TraderTriggersStrip
              items={supplyTriggers}
              lang={lang}
              tone="terminal"
              now={now}
              limit={6}
              onOpenSignal={onOpenSignal}
            />
            <p
              className="border-t border-cv-termLine px-3 py-1 font-mono text-micro leading-snug text-cv-termMuted"
              data-trader-other-triggers
            >
              {otherTriggerCounts.length > 0
                ? `${
                    en ? "Other leading triggers: " : "다른 선행 트리거: "
                  }${otherTriggerCounts
                    .map((row) => `${triggerKindLabel(row.kind, en)} ${row.count}`)
                    .join(" · ")}`
                : en
                  ? "No other leading trigger observed in the last 72 hours."
                  : "최근 72시간 다른 선행 트리거는 관측되지 않았습니다."}
            </p>
          </BoardCard>

          <BoardCard index={hideMarketGrid ? "09" : "10"} title={en ? "8-K filings · arms sales" : "긴급공시(8-K) · 무기수출"}>
            <SecDscaLivePanel lang={lang} sec={secFeed} dsca={dscaFeed} />
          </BoardCard>

          <BoardCard
            index={hideMarketGrid ? "10" : "11"}
            title={
              en
                ? "D-Day unified pre-event timeline · market fear"
                : "D-Day 통합 징후 타임라인 · 시장 공포"
            }
          >
            <UnifiedPreEventTimelinePanel
              lang={lang}
              newsPool={newsPool}
              stateMediaFeed={stateMediaFeed}
              enabled={active}
              compact={compact}
            />
          </BoardCard>
        </div>
      </div>
    </div>
  );
});
