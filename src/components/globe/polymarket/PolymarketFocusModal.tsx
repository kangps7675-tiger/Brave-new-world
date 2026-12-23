"use client";

import { useCallback, useMemo, useState } from "react";
import { useDockExpanded } from "@/components/globe/dockExpandContext";
import { PolymarketChart } from "@/components/globe/polymarket/PolymarketChart";
import { zc } from "@/lib/uiStack";
import { useDialog } from "@/hooks/useDialog";
import { PolymarketEvidenceSection } from "@/components/globe/polymarket/PolymarketEvidenceSection";
import { PolymarketPressNews } from "@/components/globe/polymarket/PolymarketPressNews";
import { PolymarketHolders } from "@/components/globe/polymarket/PolymarketHolders";
import { PredictionLiquidityBadge } from "@/components/globe/polymarket/PredictionLiquidityBadge";
import { PolymarketOrderBook } from "@/components/globe/polymarket/PolymarketOrderBook";
import {
  PaperLabel,
  PolymarketGapBadge,
  PolymarketHoldersTop,
  PolymarketLeadTimeline,
  PolymarketWhales,
} from "@/components/globe/polymarket/PolymarketReportBlocks";
import { useTypedValue } from "@/components/globe/polymarket/useTypedValue";
import { usePolymarketTickSound } from "@/components/globe/polymarket/usePolymarketTickSound";
import { PM_ALERT, PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_OK, PM_PAPER, PM_PAPER_SOFT, PM_RULE, PM_WARN } from "@/components/globe/polymarket/paper";
import type { PolymarketLive } from "@/lib/polymarket/liveBatch";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { closeState } from "@/lib/polymarket/markets";
import { buildLeadTimeline } from "@/lib/polymarket/leadTimeline";
import type {
  PolymarketEvidencePayload,
  PolymarketHistoryPayload,
  PolymarketHoldersPayload,
  PolymarketInterval,
  PolymarketMarket,
  PolymarketWhalesPayload,
} from "@/lib/polymarket/types";
import { LineIcon } from "@/components/ui/LineIcon";

/**
 * 보고서 창 — Polymarket 마켓 하나를 사건 파일과 같은 종이 위에서 읽는다.
 *
 * 위에서부터: 마스트헤드 → 질문 → 확률·변동·결론 → 괴리 배지 → 확률 그래프(변곡점 핀)
 * → 선행 타임라인 → 눈에 들어오는 근거 카드 3~4개 → 보유자 시각 1~2건 → 큰손 체결
 * → 접어 둔 세부(호가창·보유자 전체·근거 표).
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

/** 근거 카드 — 실제로 값이 있는 축만, 최대 4개. 센서·전선 → 보도 → 공식문서 순. */
export function buildSignalCards(
  lang: LabelLanguage,
  evidence: PolymarketEvidencePayload | null,
  _holders?: PolymarketHoldersPayload | null,
): SignalCard[] {
  void _holders;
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
            ? `NASA Satellite Thermal detections ${num(physical.firmsFires)} · Telegram alerts ${num(physical.telegramCount)}`
            : `화재 지점 ${num(physical.firmsFires)}건 · 텔레그램 경보 ${num(physical.telegramCount)}건`,
        ],
      });
    }
    if (press.status !== "none") {
      const loose = press.match === "fallback";
      const lead = loose
        ? en
          ? "same theater, subject only"
          : "같은 무대·주체만 맞춤"
        : press.lead === "diplomacy"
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
          loose
            ? en
              ? `${press.total} items in this theater mention the subject; the exact action wording did not appear`
              : `최근 48시간 같은 무대에서 주체를 다룬 기사 ${press.total}건(행위어는 겹치지 않음)`
            : en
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
          : official.match === "fallback"
            ? en
              ? `${official.docCount} subject-only documents`
              : `주체만 맞춘 문서 ${official.docCount}건`
            : en
              ? `${official.docCount} documents in ${official.docWindowDays}d`
              : `문서 ${official.docCount}건 (${official.docWindowDays}일)`,
        facts: [
          official.match === "fallback"
            ? en
              ? `${official.docCount} documents in the last ${official.docWindowDays} days mention the subject; the exact action wording did not appear`
              : `최근 ${official.docWindowDays}일 같은 주체를 다룬 공식 문서 ${official.docCount}건(행위어는 겹치지 않음)`
            : en
              ? `${official.docCount} official documents matched in the last ${official.docWindowDays} days`
              : `최근 ${official.docWindowDays}일 관련 공식 문서 ${official.docCount}건`,
          ...(official.docs[0] ? [`${official.docs[0].publishedAt.slice(5)} ${official.docs[0].titleKo ?? official.docs[0].title}`] : []),
        ],
      });
    }
  }
  return cards.slice(0, 4);
}

/** 시계열 → 카드용 막대 24칸 (0~100 정수). 카드 그림에만 쓴다 */
function sparkOf(points: Array<{ p: number }>): string {
  if (points.length === 0) return "";
  const buckets: number[] = [];
  const size = Math.max(1, Math.floor(points.length / 24));
  for (let i = 0; i < points.length; i += size) {
    const slice = points.slice(i, i + size);
    buckets.push(Math.round((slice.reduce((acc, pt) => acc + pt.p, 0) / slice.length) * 100));
  }
  return buckets.slice(-24).join(",");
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
  whales,
  whalesLoading,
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
  whales: PolymarketWhalesPayload | null;
  whalesLoading: boolean;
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
  const [cardState, setCardState] = useState<"idle" | "saving" | "saved" | "failed">("idle");

  // Escape·포커스 가둠·닫을 때 포커스 복원은 공용 훅이 맡는다
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });

  const conclusion = evidence?.conclusion ?? null;
  const shownProbability = probability;

  // 이 컴포넌트는 창이 떠 있는 동안에만 마운트된다 — 닫히면 기준선도 함께 사라진다
  usePolymarketTickSound({
    open: true,
    marketId: market.id,
    probability: shownProbability,
    enabled: !soundMuted,
  });
  const probText = shownProbability == null ? "—" : pct(shownProbability);
  const typedProb = useTypedValue(probText, { msPerChar: 26, maxMs: 260 });
  const typedChange = useTypedValue(changeLabel(change24h), { msPerChar: 22, maxMs: 220 });
  const typedConclusion = useTypedValue(
    conclusion ?? (en ? "Not enough evidence for a conclusion yet. Watching." : "결론을 그을 만큼의 근거가 아직 없습니다. 추세를 지켜보는 중입니다."),
    { msPerChar: 10, maxMs: 900 },
  );

  // 선행 타임라인 — 지금 고른 변곡점(없으면 가장 최근 변곡점) 기준
  const timeline = useMemo(() => {
    const pin = activePin ?? history?.pins[history.pins.length - 1] ?? null;
    return buildLeadTimeline({
      lang,
      inflection: pin ?? null,
      // 텔레그램 고래 알람 글도 실제 게시 시각이 있는 선행 신호 후보다
      items: [
        ...(pin?.items ?? []),
        ...(evidence?.whalePosts ?? []).map((post) => ({
          kind: "news" as const,
          title: post.text.replace(/\s+/g, " ").slice(0, 160),
          titleKo: null,
          source: post.channel,
          url: post.url ?? "",
          at: post.at,
          matched: [],
          timePrecision: "minute" as const,
        })),
      ],
      whales: whales?.trades ?? [],
      windowHours: history?.windowHours ?? 6,
    });
  }, [activePin, history, whales, evidence, lang]);

  const whaleLine = whales?.ok && whales.trades[0]
    ? en
      ? `Latest whale: ${whales.trades[0].outcome} ${whales.trades[0].side.toUpperCase()} $${Math.round(whales.trades[0].usd).toLocaleString("en-US")}`
      : `최근 큰손: ${whales.trades[0].outcome} ${whales.trades[0].side === "buy" ? "매수" : "매도"} $${Math.round(whales.trades[0].usd).toLocaleString("ko-KR")}`
    : "";

  /** 카드 저장 — 화면이 이미 받은 값만 넘긴다(서버에서 다시 계산하지 않는다) */
  const saveCard = useCallback(async () => {
    if (cardState === "saving") return;
    setCardState("saving");
    const q = new URLSearchParams();
    q.set("t", market.question);
    if (shownProbability != null) q.set("p", (shownProbability * 100).toFixed(1));
    if (change24h != null) q.set("c", (change24h * 100).toFixed(1));
    const spark = sparkOf(history?.points ?? []);
    if (spark) q.set("sp", spark);
    const line1 = evidence?.gap.detected ? evidence.gap.summary : cards[0] ? `${cards[0].label}: ${cards[0].keyword}` : "";
    if (line1) q.set("l1", line1);
    const line2 = timeline.rows[1] ? `${timeline.rows[0]?.kind === "signal" ? (en ? "signal " : "선행 ") : ""}${timeLabel(timeline.rows[1].at)} · ${timeline.rows[1].label}` : whaleLine;
    if (line2) q.set("l2", line2);
    // 큰손 체결은 근거 줄과 따로 한 줄 더 — 타임라인이 있어도 빠지지 않게
    if (whaleLine) q.set("w", whaleLine);
    q.set("lang", en ? "en" : "ko");
    const name = `crosscheckglobe-polymarket-${market.id || "market"}.png`;
    try {
      const res = await fetch(`/api/og/polymarket?${q.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
      setCardState("saved");
    } catch {
      setCardState("failed");
    }
    window.setTimeout(() => setCardState("idle"), 2200);
  }, [cardState, market.id, market.question, shownProbability, change24h, history, evidence, cards, timeline, whaleLine, en]);

  return (
    <div
      className={`fixed inset-0 ${zc("immersive")} flex items-start justify-center overflow-y-auto bg-black/60 p-2 sm:p-6`}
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
        className="relative my-auto w-full max-w-[68rem] overflow-hidden border shadow-2xl"
        style={{ borderColor: PM_RULE, background: PM_PAPER, color: PM_INK }}
      >
        <header className="sticky top-0 z-10 border-b px-3 py-2 sm:px-6" style={{ borderColor: PM_RULE, background: PM_PAPER }}>
          <div className="flex items-center gap-2">
            <span className="shrink-0 font-mono text-micro uppercase tracking-[0.18em]" style={{ color: PM_MUTED }}>
              {en ? "PREDICTION MARKET" : "예측 시장"}
            </span>
            <span className="h-[1px] flex-1" style={{ background: PM_RULE }} aria-hidden />
            <span className="shrink-0 font-mono text-micro uppercase tracking-[0.12em]" style={{ color: PM_FAINT }}>
              CrossCheckGlobe
            </span>
          </div>
          <div className="mt-1 flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-micro" style={{ color: PM_MUTED }}>
                <span className="border px-1" style={{ borderColor: PM_RULE, color: PM_MUTED }}>
                  Polymarket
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
                    className="underline-offset-2 hover:underline"
                    style={{ color: PM_WARN }}
                  >
                    {en ? "Show on globe" : "지구본에서 보기"}
                  </button>
                ) : null}
              </div>
              <h2 className="mt-1 text-lg font-semibold leading-snug tracking-tight sm:text-2xl">{market.question}</h2>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => void saveCard()}
                aria-label={en ? "Save this market as a card image" : "이 마켓 카드 이미지 저장"}
                className="border px-2 py-1 font-mono text-micro"
                style={{ borderColor: PM_INK, color: PM_INK }}
                data-polymarket-save-card
              >
                {cardState === "saving" ? "…" : cardState === "saved" ? (en ? "Saved" : "저장됨") : cardState === "failed" ? (en ? "Failed" : "실패") : en ? "Save card" : "카드 저장"}
              </button>
              <button
                type="button"
                onClick={onToggleSound}
                aria-pressed={!soundMuted}
                aria-label={soundMuted ? (en ? "Turn Polymarket sound on" : "폴리마켓 소리 켜기") : en ? "Mute Polymarket sound" : "폴리마켓 소리 끄기"}
                className="border px-2 py-1 text-micro leading-none"
                style={{ borderColor: PM_RULE, color: soundMuted ? PM_FAINT : PM_INK }}
              >
                <LineIcon name={soundMuted ? "mute" : "volume"} size={16} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={en ? "Close" : "닫기"}
                data-ui-dismiss
                className="border px-2 py-1 font-mono text-micro"
                style={{ borderColor: PM_RULE, color: PM_INK }}
              >
                ✕
              </button>
            </div>
          </div>
        </header>

        <div className="space-y-3 px-3 py-3 sm:px-6 sm:py-4">
          {/* 확률·변동·상태·거래대금 */}
          <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
            <span className="font-mono text-5xl font-semibold tabular-nums leading-none sm:text-6xl">{typedProb.text}</span>
            <span className="font-mono text-sm" style={{ color: change24h == null ? PM_FAINT : change24h > 0 ? PM_OK : PM_ALERT }}>
              {en ? "24h " : "24시간 "}
              {typedChange.text}
            </span>
            <span className="flex items-center gap-1 font-mono text-micro" style={{ color: PM_MUTED }}>
              <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: live.status === "live" ? PM_OK : PM_RULE }} />
              {live.status === "live" ? (en ? "live" : "실시간") : live.status === "polling" ? (en ? "15s poll" : "15초 폴링") : live.status === "connecting" ? (en ? "connecting" : "연결 중") : en ? "static" : "정지"}
            </span>
            <span className="ml-auto font-mono text-micro" style={{ color: PM_FAINT }}>
              {en ? "vol 24h " : "24시간 거래 "}
              {num(market.volume24h)}
            </span>
          </div>

          {/* 유동성 얇음 경고 + 거래대금·유동성 — 얇은 마켓의 급등락은 허수라 알림에서 뺀다 */}
          <PredictionLiquidityBadge market={market} en={en} showOkDetail />

          {/* 결론 — 규칙 엔진이 쓴 한 줄. 실시간 갱신 때만 타자기 */}
          <div className="border px-3 py-2" style={{ borderColor: PM_INK, background: PM_PAPER_SOFT }}>
            <PaperLabel>{en ? "What the data says" : "합리적 결론"}</PaperLabel>
            <p className="mt-1 text-sm leading-relaxed sm:text-base" style={{ color: PM_INK }}>
              {typedConclusion.text}
              {typedConclusion.typing ? (
                <span aria-hidden className="ml-[1px] inline-block animate-pulse">
                  ▌
                </span>
              ) : null}
            </p>
          </div>

          {/* 괴리 — 어긋났을 때만 배지, 근거가 모자라면 판정 보류 */}
          {evidence ? <PolymarketGapBadge gap={evidence.gap} lang={lang} /> : null}

          {/* 그래프 */}
          <div className="border" style={{ borderColor: PM_RULE }}>
            <div className="flex items-center gap-1 border-b px-2 py-1" style={{ borderColor: PM_RULE }}>
              <PaperLabel>{en ? "Probability" : "확률 추이"}</PaperLabel>
              <span className="mx-1 h-3 w-[1px]" style={{ background: PM_RULE }} aria-hidden />
              {INTERVALS.map((item) => {
                const on = interval === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onIntervalChange(item.id)}
                    aria-pressed={on}
                    className="px-2 py-0.5 font-mono text-micro"
                    style={
                      on
                        ? { background: PM_INK, color: PM_PAPER }
                        : { color: PM_MUTED }
                    }
                  >
                    {en ? item.en : item.ko}
                  </button>
                );
              })}
              <span className="ml-auto font-mono text-micro" style={{ color: PM_FAINT }}>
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
              <p className="px-2 py-3 text-micro" style={{ color: PM_MUTED }}>
                {historyLoading ? (en ? "Loading price history…" : "시계열을 불러오는 중…") : en ? "No price history." : "시계열이 없습니다."}
              </p>
            )}
            {activePin ? (
              <div className="border-t px-2 py-1.5" style={{ borderColor: PM_RULE }}>
                <p className="font-mono text-micro" style={{ color: PM_MUTED }}>
                  {timeLabel(activePin.t)} · {pct(activePin.from)} → {pct(activePin.to)} ({activePin.delta > 0 ? "+" : ""}
                  {(activePin.delta * 100).toFixed(1)}%p)
                </p>
                {activePin.items.length === 0 ? (
                  <p className="text-micro" style={{ color: PM_FAINT }}>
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
                          className="text-micro underline-offset-2 hover:underline"
                          style={{ color: PM_BODY }}
                        >
                          {item.kind === "official" ? (en ? "[doc] " : "[문서] ") : ""}
                          {item.titleKo ?? item.title}
                        </a>
                        <span className="ml-1 font-mono text-micro" style={{ color: PM_FAINT }}>
                          {item.source} · {item.timePrecision === "date" ? (en ? "date only" : "발행일 기준") : timeLabel(item.at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </div>

          {timeline.rows.length > 0 ? <PolymarketLeadTimeline timeline={timeline} lang={lang} /> : null}

          {/* 근거 카드 — 값이 있는 축만 */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {cards.length === 0 ? (
              <p className="border px-3 py-3 text-sm leading-relaxed" style={{ borderColor: PM_RULE, color: PM_MUTED }}>
                {en
                  ? "No sensor, press or document signal matched this question yet. The graph and the price are all we have."
                  : "이 질문에 맞는 센서·보도·공식문서 근거가 아직 없습니다. 지금은 가격과 그래프뿐입니다."}
              </p>
            ) : (
              cards.map((card) => (
                <div key={card.id} className="border px-3 py-3 sm:px-4" style={{ borderColor: PM_RULE, background: PM_PAPER_SOFT }}>
                  <div className="font-mono text-micro uppercase tracking-[0.1em]" style={{ color: PM_FAINT }}>
                    {card.label}
                  </div>
                  <div className="mt-1 text-base font-semibold leading-snug sm:text-lg">{card.keyword}</div>
                  <ul className="mt-1.5 space-y-1 text-sm leading-relaxed" style={{ color: PM_BODY }}>
                    {card.facts.filter(Boolean).map((fact) => (
                      <li key={fact}>{fact}</li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>

          {/* 연관 속보 — 걸린 기사를 제목·출처·시각과 함께 그대로 붙인다 */}
          <PolymarketPressNews lang={lang} press={evidence?.press ?? null} loading={evidenceLoading} />

          {/* 보유자 코멘트 1~2건은 본문에 — 전체는 접힌 곳에 */}
          {holders && holders.notes.length > 0 ? (
            <PolymarketHoldersTop lang={lang} notes={holders.notes.slice(0, 2)} holderCount={holders.holderCount} />
          ) : null}

          <PolymarketWhales lang={lang} data={whales} loading={whalesLoading} posts={evidence?.whalePosts ?? []} />

          {/* 접어 둔 세부 */}
          <details className="border" style={{ borderColor: PM_RULE }}>
            <summary className="cursor-pointer px-3 py-2 text-sm" style={{ color: PM_MUTED }}>
              {en ? "More · order book, all holders, full evidence" : "더 보기 · 호가창 · 보유자 전체 · 근거 세부"}
            </summary>
            <div className="space-y-3 border-t px-2 py-2" style={{ borderColor: PM_RULE }}>
              <div>
                <div className="px-1.5 py-0.5 font-mono text-micro uppercase tracking-[0.1em]" style={{ color: PM_FAINT }}>
                  {en ? "Order book" : "호가창"}
                </div>
                <PolymarketOrderBook lang={lang} book={live.book} status={live.status} />
              </div>
              <PolymarketHolders lang={lang} data={holders} loading={holdersLoading} />
              <PolymarketEvidenceSection lang={lang} evidence={evidence} loading={evidenceLoading} showConclusion={false} />
            </div>
          </details>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2" style={{ borderColor: PM_RULE }}>
            <p className="text-micro leading-snug" style={{ color: PM_FAINT }}>
              {en
                ? "Prices come from Polymarket participants. This is not a call to trade, and no order can be placed here."
                : "확률은 Polymarket 참여자들이 매긴 가격입니다. 매매를 권하지 않고, 주문도 넣을 수 없습니다."}
            </p>
            <a
              href={market.url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 border px-2 py-0.5 font-mono text-micro"
              style={{ borderColor: PM_INK, color: PM_INK }}
            >
              Polymarket ↗
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
