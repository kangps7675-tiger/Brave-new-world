"use client";

import { useMemo } from "react";
import { useDockExpanded } from "@/components/globe/dockExpandContext";
import { PolymarketChart } from "@/components/globe/polymarket/PolymarketChart";
import { zc } from "@/lib/uiStack";
import { useDialog } from "@/hooks/useDialog";
import { PolymarketEvidenceSection } from "@/components/globe/polymarket/PolymarketEvidenceSection";
import { PolymarketHolders } from "@/components/globe/polymarket/PolymarketHolders";
import { PolymarketOrderBook } from "@/components/globe/polymarket/PolymarketOrderBook";
import type { PolymarketLive } from "@/components/globe/polymarket/usePolymarketLive";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { closeState } from "@/lib/polymarket/markets";
import type {
  PolymarketEvidencePayload,
  PolymarketHistoryPayload,
  PolymarketHoldersPayload,
  PolymarketInterval,
  PolymarketMarket,
} from "@/lib/polymarket/types";

/**
 * 큰 전용 분석 창 — Polymarket 마켓 하나를 화면 가운데에서 크게 본다.
 *
 * 위에서부터: 질문·확률·24시간 변동·결론 한 줄 → 실시간 확률 그래프(변곡점 핀)
 * → 눈에 들어오는 근거 카드 3~4개 → 접어 둔 세부(호가창·보유자 전체·근거 표).
 * 긴 글을 읽지 않는 사람도 위쪽 세 줄만 보고 상황을 잡을 수 있게 순서를 잡았다.
 *
 * 여기서 할 수 있는 일은 읽기뿐이다. 주문·지갑·서명은 없다.
 */

const INTERVALS: Array<{ id: PolymarketInterval; ko: string; en: string }> = [
  { id: "1d", ko: "1일", en: "1D" },
  { id: "1w", ko: "1주", en: "1W" },
  { id: "1m", ko: "1개월", en: "1M" },
];

function pct(p: number): string {
  return `${(p * 100).toFixed(1).replace(/\.0$/, "")}%`;
}

function changeLabel(change: number | null): string {
  if (change == null) return "—";
  const p = change * 100;
  if (Math.abs(p) < 0.1) return "0.0%p";
  return `${p > 0 ? "+" : ""}${p.toFixed(1)}%p`;
}

function num(n: number | null): string {
  if (n == null) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${Math.round(n)}`;
}

function timeLabel(iso: string | number): string {
  const ts = typeof iso === "number" ? iso * 1000 : Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toISOString().slice(5, 16).replace("-", "/").replace("T", " ");
}

type SignalCard = { id: string; label: string; keyword: string; facts: string[] };

/** 근거 카드 — 실제로 값이 있는 축만, 최대 4개. 센서·전선 → 보도 → 공식문서 → 보유자 순. */
export function buildSignalCards(
  lang: LabelLanguage,
  evidence: PolymarketEvidencePayload | null,
  holders: PolymarketHoldersPayload | null,
): SignalCard[] {
  const en = lang === "en";
  const cards: SignalCard[] = [];
  if (evidence) {
    const { physical, press, official } = evidence;
    if (physical.status !== "none") {
      const trend =
        physical.changePct == null
          ? en
            ? "no baseline"
            : "비교 기준 없음"
          : `${physical.changePct > 0 ? "+" : ""}${physical.changePct}%`;
      cards.push({
        id: "physical",
        label: en ? "Front line & sensors" : "전선·물리 센서",
        keyword: en ? `mentions ${trend} vs prior days` : `언급 ${trend} (직전 대비)`,
        facts: [
          en
            ? `${num(physical.mentions)} mentions over 7 days across ${physical.days} days of signal`
            : `최근 7일 언급 ${num(physical.mentions)}건, 신호가 있던 날 ${physical.days}일`,
          en
            ? `FIRMS fires ${num(physical.firmsFires)} · Telegram alerts ${num(physical.telegramCount)}`
            : `화재 지점 ${num(physical.firmsFires)}건 · 텔레그램 경보 ${num(physical.telegramCount)}건`,
        ],
      });
    }
    if (press.status !== "none") {
      const lead =
        press.lead === "diplomacy"
          ? en
            ? "diplomacy leads"
            : "협상·외교 쪽이 많음"
          : press.lead === "escalation"
            ? en
              ? "escalation leads"
              : "격화 쪽이 많음"
            : press.lead === "both"
              ? en
                ? "evenly split"
                : "양쪽 비슷"
              : en
                ? "no clear lead"
                : "한쪽 우세 없음";
      cards.push({
        id: "press",
        label: en ? "Press flow · 48h" : "보도 흐름 · 48시간",
        keyword: lead,
        facts: [
          en
            ? `${press.diplomacy} diplomacy items · ${press.escalation} escalation items`
            : `협상·외교 ${press.diplomacy}건 · 격화 ${press.escalation}건`,
          ...(press.samples[0] ? [`${timeLabel(press.samples[0].at)} ${press.samples[0].source}`] : []),
        ],
      });
    }
    if (official.docCount > 0 || official.upcoming.length > 0) {
      const next = official.upcoming[0];
      cards.push({
        id: "official",
        label: en ? "Official documents & calendar" : "공식 문서·일정",
        keyword: next
          ? en
            ? `${next.labelEn} in ${next.daysAway}d`
            : `${next.labelKo} ${next.daysAway}일 뒤`
          : en
            ? `${official.docCount} documents in ${official.docWindowDays}d`
            : `문서 ${official.docCount}건 (${official.docWindowDays}일)`,
        facts: [
          en
            ? `${official.docCount} official documents matched in the last ${official.docWindowDays} days`
            : `최근 ${official.docWindowDays}일 관련 공식 문서 ${official.docCount}건`,
          ...(official.docs[0] ? [`${official.docs[0].publishedAt.slice(5)} ${official.docs[0].titleKo ?? official.docs[0].title}`] : []),
        ],
      });
    }
  }
  if (holders && holders.notes.length > 0) {
    const top = holders.notes[0]!;
    cards.push({
      id: "holders",
      label: en ? "Position holders" : "실제 포지션 보유자",
      keyword: en
        ? `${holders.holderCount} holders · ${num(holders.totalShares)} shares`
        : `보유자 ${holders.holderCount}명 · ${num(holders.totalShares)}주`,
      facts: [
        `${top.position?.side === "no" ? "No" : "Yes"} ${num(top.position?.shares ?? null)}${en ? " sh" : "주"} · ${timeLabel(top.at)}`,
        `“${top.body.length > 90 ? `${top.body.slice(0, 89)}…` : top.body}”`,
      ],
    });
  }
  return cards.slice(0, 4);
}

export function PolymarketFocusModal({
  lang,
  market,
  probability,
  change24h,
  live,
  history,
  historyLoading,
  interval,
  onIntervalChange,
  evidence,
  evidenceLoading,
  holders,
  holdersLoading,
  selectedPin,
  onSelectPin,
  soundMuted,
  onToggleSound,
  onClose,
  onGoToLocation,
}: {
  lang: LabelLanguage;
  market: PolymarketMarket;
  probability: number | null;
  change24h: number | null;
  live: PolymarketLive;
  history: PolymarketHistoryPayload | null;
  historyLoading: boolean;
  interval: PolymarketInterval;
  onIntervalChange: (next: PolymarketInterval) => void;
  evidence: PolymarketEvidencePayload | null;
  evidenceLoading: boolean;
  holders: PolymarketHoldersPayload | null;
  holdersLoading: boolean;
  selectedPin: number | null;
  onSelectPin: (t: number | null) => void;
  /** 급변 소리 음소거 — 창을 열어 둔 동안만 소리가 난다 */
  soundMuted: boolean;
  onToggleSound: () => void;
  onClose: () => void;
  onGoToLocation?: (lat: number, lng: number) => void;
}) {
  const en = lang === "en";
  const expanded = useDockExpanded();
  const cards = useMemo(() => buildSignalCards(lang, evidence, holders), [lang, evidence, holders]);
  const activePin = history?.pins.find((pin) => pin.t === selectedPin) ?? null;

  // Escape·포커스 가둠·닫을 때 포커스 복원은 공용 훅이 맡는다
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });

  const conclusion = evidence?.conclusion ?? null;

  return (
    <div
      className={`fixed inset-0 ${zc("immersive")} flex items-start justify-center overflow-y-auto bg-black/70 p-2 backdrop-blur-[2px] sm:p-6`}
      data-ui-dismiss
      data-map-overlay
      data-polymarket-focus
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={en ? "Polymarket analysis" : "Polymarket 분석"}
        className="relative my-auto w-full max-w-[68rem] overflow-hidden rounded-[3px] border border-amber-600/40 bg-[#0d0a06] shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-start gap-2 border-b border-amber-600/25 bg-[#0d0a06]/97 px-3 py-2 backdrop-blur-md sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-micro text-amber-200/55">
              <span className="rounded-[2px] border border-amber-600/35 px-1 text-amber-200/70">
                {en ? "Polymarket" : "Polymarket 예측"}
              </span>
              {(() => {
                const state = closeState(market.endDate, Date.now());
                if (state === "none") return null;
                if (state === "passed") return <span>{en ? "past close date" : "마감일 지남"}</span>;
                if (state === "today") return <span>{en ? "closes today" : "오늘 마감"}</span>;
                return <span>D-{market.daysToClose}</span>;
              })()}
              {market.focus && onGoToLocation ? (
                <button
                  type="button"
                  onClick={() => onGoToLocation(market.focus!.lat, market.focus!.lng)}
                  className="text-amber-300/80 underline-offset-2 hover:text-amber-50 hover:underline"
                >
                  {en ? "Show on globe" : "지구본에서 보기"}
                </button>
              ) : null}
            </div>
            <h2 className="mt-0.5 text-base font-semibold leading-snug text-amber-50 sm:text-lg">{market.question}</h2>
          </div>
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={!soundMuted}
            aria-label={
              soundMuted
                ? en
                  ? "Turn spike sound on"
                  : "급변 소리 켜기"
                : en
                  ? "Mute spike sound"
                  : "급변 소리 끄기"
            }
            title={soundMuted ? (en ? "Spike sound off" : "급변 소리 꺼짐") : en ? "Spike sound on" : "급변 소리 켜짐"}
            className={`shrink-0 rounded-[2px] border px-2 py-1 text-micro leading-none ${
              soundMuted
                ? "border-amber-600/30 text-amber-200/50 hover:text-amber-50"
                : "border-amber-500/50 text-amber-100 hover:bg-amber-500/20"
            }`}
          >
            <span aria-hidden className="text-meta">{soundMuted ? "🔇" : "🔊"}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? "Close" : "닫기"}
            data-ui-dismiss
            className="shrink-0 rounded-[2px] border border-amber-500/40 px-2 py-1 font-mono text-micro text-amber-100 hover:bg-amber-500/20"
          >
            ✕
          </button>
        </header>

        <div className="space-y-3 px-3 py-3 sm:px-5 sm:py-4">
          {/* 확률·변동·결론 한 줄 */}
          <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
            <span className="font-mono text-4xl font-semibold tabular-nums text-amber-50 sm:text-5xl">
              {probability == null ? "—" : pct(probability)}
            </span>
            <span
              className={`font-mono text-sm ${
                change24h == null ? "text-amber-200/40" : change24h > 0 ? "text-amber-100" : change24h < 0 ? "text-amber-200/60" : "text-amber-200/60"
              }`}
            >
              {en ? "24h " : "24시간 "}
              {changeLabel(change24h)}
            </span>
            <span className="flex items-center gap-1 font-mono text-micro text-amber-200/50">
              <span
                aria-hidden
                className={`inline-block h-1.5 w-1.5 rounded-full ${live.status === "live" ? "bg-emerald-400" : "bg-amber-200/30"}`}
              />
              {live.status === "live" ? (en ? "live" : "실시간") : live.status === "polling" ? (en ? "15s poll" : "15초 폴링") : live.status === "connecting" ? (en ? "connecting" : "연결 중") : en ? "static" : "정지"}
            </span>
            <span className="ml-auto font-mono text-micro text-amber-200/45">
              {en ? "vol 24h " : "24시간 거래 "}
              {num(market.volume24h)}
            </span>
          </div>

          <div className="rounded-[3px] border border-amber-500/35 bg-amber-500/[0.07] px-3 py-2">
            <p className="text-sm leading-relaxed text-amber-50 sm:text-base">
              {conclusion ?? (en ? "Not enough evidence for a conclusion yet. Watching." : "결론을 그을 만큼의 근거가 아직 없습니다. 추세를 지켜보는 중입니다.")}
            </p>
          </div>

          {/* 그래프 */}
          <div className="rounded-[3px] border border-amber-600/25">
            <div className="flex items-center gap-1 border-b border-amber-600/15 px-2 py-1">
              {INTERVALS.map((item) => {
                const on = interval === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onIntervalChange(item.id)}
                    aria-pressed={on}
                    className={`rounded-[2px] px-2 py-0.5 font-mono text-micro ${
                      on ? "bg-amber-500/20 text-amber-50" : "text-amber-200/55 hover:text-amber-50"
                    }`}
                  >
                    {en ? item.en : item.ko}
                  </button>
                );
              })}
              <span className="ml-auto font-mono text-micro text-amber-200/40">
                {historyLoading ? (en ? "loading…" : "불러오는 중…") : history ? `${history.points.length}${en ? " pts" : "점"}` : ""}
              </span>
            </div>
            {history ? (
              <PolymarketChart
                points={history.points}
                inflections={history.inflections}
                pins={history.pins}
                interval={history.interval}
                lang={lang}
                livePrice={live.price}
                liveAt={live.asOf}
                selectedPin={selectedPin}
                onSelectPin={onSelectPin}
                emptyText={en ? "No price history for this period." : "이 기간의 시계열이 없습니다."}
                ariaLabel={en ? "Probability history" : "확률 추이"}
                height={expanded ? 260 : 220}
              />
            ) : (
              <p className="px-2 py-3 text-micro text-amber-200/50">
                {historyLoading ? (en ? "Loading price history…" : "시계열을 불러오는 중…") : en ? "No price history." : "시계열이 없습니다."}
              </p>
            )}
            {activePin ? (
              <div className="border-t border-amber-600/15 px-2 py-1">
                <p className="font-mono text-micro text-amber-200/70">
                  {timeLabel(activePin.t)} · {pct(activePin.from)} → {pct(activePin.to)} ({activePin.delta > 0 ? "+" : ""}
                  {(activePin.delta * 100).toFixed(1)}%p)
                </p>
                {activePin.items.length === 0 ? (
                  <p className="text-micro text-amber-200/50">
                    {en
                      ? `No news or official document matched within ±${history?.windowHours ?? 6}h.`
                      : `앞뒤 ${history?.windowHours ?? 6}시간 안에 맞는 속보·공식문서가 없습니다.`}
                  </p>
                ) : (
                  <ul className="space-y-0.5">
                    {activePin.items.map((item) => (
                      <li key={`${item.kind}-${item.url}`}>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-micro text-amber-100/90 underline-offset-2 hover:text-amber-50 hover:underline"
                        >
                          {item.kind === "official" ? (en ? "[doc] " : "[문서] ") : ""}
                          {item.titleKo ?? item.title}
                        </a>
                        <span className="ml-1 font-mono text-micro text-amber-200/45">
                          {item.source} · {item.timePrecision === "date" ? (en ? "date only" : "발행일 기준") : timeLabel(item.at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </div>

          {/* 근거 카드 — 값이 있는 축만 3~4개 */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {cards.length === 0 ? (
              <p className="rounded-[3px] border border-amber-600/25 px-3 py-3 text-sm leading-relaxed text-amber-200/55">
                {en
                  ? "No sensor, press or document signal matched this question yet. The graph and the price are all we have."
                  : "이 질문에 맞는 센서·보도·공식문서 근거가 아직 없습니다. 지금은 가격과 그래프뿐입니다."}
              </p>
            ) : (
              cards.map((card) => (
                <div key={card.id} className="rounded-[3px] border border-amber-600/25 bg-amber-500/[0.04] px-3 py-3 sm:px-4 sm:py-4">
                  <div className="font-mono text-micro uppercase tracking-[0.1em] text-amber-200/55">{card.label}</div>
                  <div className="mt-1 text-base font-semibold leading-snug text-amber-50 sm:text-lg">{card.keyword}</div>
                  <ul className="mt-1.5 space-y-1 text-sm leading-relaxed text-amber-100/80">
                    {card.facts.filter(Boolean).map((fact) => (
                      <li key={fact}>{fact}</li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>

          {/* 접어 둔 세부 */}
          <details className="rounded-[3px] border border-amber-600/25 bg-amber-500/[0.02]">
            <summary className="cursor-pointer px-3 py-2 text-sm text-amber-200/75 hover:text-amber-50">
              {en ? "More · order book, all holders, full evidence" : "더 보기 · 호가창 · 보유자 전체 · 근거 세부"}
            </summary>
            <div className="space-y-3 border-t border-amber-600/15 px-2 py-2">
              <div>
                <div className="px-1.5 py-0.5 font-mono text-micro uppercase tracking-[0.1em] text-amber-200/55">{en ? "Order book" : "호가창"}</div>
                <PolymarketOrderBook lang={lang} book={live.book} status={live.status} />
              </div>
              <PolymarketHolders lang={lang} data={holders} loading={holdersLoading} />
              <PolymarketEvidenceSection lang={lang} evidence={evidence} loading={evidenceLoading} showConclusion={false} />
            </div>
          </details>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-600/15 pt-2">
            <p className="text-micro leading-snug text-amber-200/40">
              {en
                ? "Prices come from Polymarket participants. This is not a call to trade, and no order can be placed here."
                : "확률은 Polymarket 참여자들이 매긴 가격입니다. 매매를 권하지 않고, 주문도 넣을 수 없습니다."}
            </p>
            <a
              href={market.url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-[2px] border border-amber-500/40 px-2 py-0.5 font-mono text-micro text-amber-100 hover:bg-amber-500/20"
            >
              Polymarket ↗
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
