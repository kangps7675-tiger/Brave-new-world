"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { zc } from "@/lib/uiStack";
import {
  REPLAY_SPEEDS,
  TIMELINE_REPLAY_WINDOW_MS,
  advanceReplayCursor,
  clampReplayCursor,
  eventsFromArrivals,
  eventsFromConvergenceAlerts,
  eventsFromTravelAdvisories,
  eventsFromUkmto,
  filterEventsAtReplayCursor,
  isReplayAtLive,
  mergeReplayEvents,
  replayBucketEndMs,
  type ReplayArrivalLike,
  type ReplayEventKind,
  type ReplaySpeed,
  type ReplayTimelineEvent,
  type ReplayTravelAdvisoryLike,
  type ReplayUkmtoLike,
  type TimelineReplayResult,
} from "@/lib/timelineReplay";
import {
  getRememberedSpotlightTargets,
  subscribeSpotlightTargets,
  type ConvergenceSpotlightTarget,
} from "@/lib/convergenceSpotlight";
import {
  getTravelAdvisoryState,
  subscribeTravelAdvisories,
} from "@/lib/travelAdvisoryClient";
import { subscribeReplayPlayToggle } from "@/lib/replayPlaybackControl";

/**
 * 「사건의 전야」 72시간 타임스크러버 — 영화 재생 모드.
 *
 * 지구본이 이미 들고 있는 실제 데이터 배열(속보 `bannerArrivals` · UKMTO · 여행경보 저장소 ·
 * 이 세션에 울린 3축 이상 수렴 경보)에서 **실제 관측 타임스탬프가 있는 사건만** 모아
 * `[지금-72h, 지금]` 창을 시간순으로 되감는다.
 *
 *  - 접힌 알약을 누르면 왼쪽 아래에 바가 펼쳐진다(다른 창을 덮지 않는 자리).
 *  - 재생/일시정지 · 1x/4x/12x · LIVE로 복귀 · 구간별 발생 밀도 스파크바(24칸).
 *  - 비어 있는 구간은 채우지 않고 「관측 N건 · 빈 구간 K/24」로 그대로 적는다.
 *  - 재생 중 갱신은 초당 10번(setInterval 100ms)이고 지구본을 다시 그리지 않는다.
 *  - 새 유료 API·LLM 호출 0건. 이 바는 어떤 소리도 내지 않는다(모바일 무음 원칙과 따로, 늘 무음).
 */

const EMPTY_TARGETS: readonly ConvergenceSpotlightTarget[] = [];
const EMPTY_TRAVEL_ITEMS: readonly ReplayTravelAdvisoryLike[] = [];

/** 서버 렌더·첫 하이드레이션 스냅샷 — 여행경보 저장소는 서버에서 빈 상태다 */
export function getReplayTravelServerState() {
  return getTravelAdvisoryState();
}

function targetToAlertLike(target: ConvergenceSpotlightTarget) {
  return {
    id: target.id,
    at: target.at,
    lat: target.lat,
    lng: target.lng,
    title: target.titleKo,
    theaterConvergence: {
      flashpointNameKo: target.nameKo,
      flashpointNameEn: target.nameEn,
      axisCount: target.axisCount,
      titleKo: target.titleKo,
      titleEn: target.titleEn,
    },
  };
}

/** 실제 데이터 배열 → 타임라인 사건. 순수하고, 컴포넌트와 테스트가 같이 쓴다 */
export function collectReplayEvents(input: {
  arrivals?: readonly ReplayArrivalLike[] | null;
  ukmtoIncidents?: readonly ReplayUkmtoLike[] | null;
  travelItems?: readonly ReplayTravelAdvisoryLike[] | null;
  convergenceTargets?: readonly ConvergenceSpotlightTarget[] | null;
  en: boolean;
  nowMs: number;
}): ReplayTimelineEvent[] {
  const { arrivals, ukmtoIncidents, travelItems, convergenceTargets, en, nowMs } = input;
  return mergeReplayEvents(
    eventsFromArrivals(arrivals, nowMs),
    eventsFromTravelAdvisories(travelItems, en),
    eventsFromUkmto(ukmtoIncidents, nowMs),
    eventsFromConvergenceAlerts(
      (convergenceTargets ?? []).map((t) => targetToAlertLike(t)),
      en,
    ),
  );
}

/* ── 표시 도우미 ─────────────────────────────────────────────── */

const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n));

function formatClock(ms: number, withDate: boolean): string {
  if (!Number.isFinite(ms)) return "--:--";
  const d = new Date(ms);
  const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return withDate ? `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${time}` : time;
}

const KIND_LABEL: Record<ReplayEventKind, { ko: string; en: string }> = {
  breaking: { ko: "속보", en: "Breaking" },
  convergence: { ko: "수렴", en: "Convergence" },
  travel: { ko: "여행경보", en: "Advisory" },
  ukmto: { ko: "UKMTO", en: "UKMTO" },
};

/* ── 화면(순수 뷰) ────────────────────────────────────────────── */

export type PreEventTimeScrubberViewProps = {
  en: boolean;
  replay: TimelineReplayResult;
  open: boolean;
  playing: boolean;
  speed: ReplaySpeed;
  /** 커서가 창 끝(LIVE)에 닿았는가 */
  live: boolean;
  onToggleOpen: () => void;
  onCursorChange: (cursorMs: number) => void;
  onTogglePlay: () => void;
  onSpeedChange: (speed: ReplaySpeed) => void;
  onGoLive: () => void;
  onSelectEvent?: (event: ReplayTimelineEvent) => void;
};

export function PreEventTimeScrubberView({
  en,
  replay,
  open,
  playing,
  speed,
  live,
  onToggleOpen,
  onCursorChange,
  onTogglePlay,
  onSpeedChange,
  onGoLive,
  onSelectEvent,
}: PreEventTimeScrubberViewProps) {
  const title = en ? "Prelude" : "사건의 전야";
  const { windowStartMs, windowEndMs, cursorMs, density, maxDensity, emptyBuckets } = replay;

  if (!open) {
    return (
      <div
        data-pre-event-scrubber
        data-floating-obstacle="pre-event-scrubber"
        data-scrubber-open="0"
        className={`cv-replay-float pointer-events-auto ${zc("mapControl")}`}
      >
        {/* 접힌 알약 — 어두운 터미널 알약에 `LIVE | 24h | 72h` 구간을 한눈에. 누르면 펼친다 */}
        <button
          type="button"
          onClick={onToggleOpen}
          data-scrubber-toggle
          aria-expanded={false}
          aria-label={en ? "Open the 72-hour time scrubber" : "사건의 전야 72시간 타임스크러버 열기"}
          className="inline-flex h-8 items-center gap-0 rounded-full border border-white/15 bg-[#050a14] pl-3 pr-1 font-mono text-micro font-semibold uppercase tracking-wider text-white/90 shadow-[0_8px_24px_rgba(0,0,0,0.55)] transition duration-150 ease-out hover:border-[#ff6a2b]/60 hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ff6a2b] motion-reduce:transition-none"
        >
          <span className="flex items-center gap-1.5 pr-2">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[#ff5a2b]" />
            <span className="whitespace-nowrap">{title}</span>
          </span>
          <span className="flex items-center">
            <span className="px-2 text-[#ffb08a]">LIVE</span>
            <span aria-hidden className="text-white/20">|</span>
            <span className="px-2 text-white/65">24h</span>
            <span aria-hidden className="text-white/20">|</span>
            <span className="px-2 text-white/65">72h</span>
          </span>
          <span
            className="ml-0.5 whitespace-nowrap rounded-full bg-white/10 px-2 py-0.5 text-white/65"
            data-scrubber-observed-count
          >
            {en ? `${replay.totalInWindow} observed` : `관측 ${replay.totalInWindow}건`}
          </span>
        </button>
      </div>
    );
  }

  const bucketMs = (windowEndMs - windowStartMs) / Math.max(1, density.length);
  const cursorBucket = Math.max(
    0,
    Math.min(density.length - 1, Math.floor((cursorMs - windowStartMs) / bucketMs)),
  );
  const recent = [...replay.active].reverse().slice(0, 4);
  const spanLabel = `${formatClock(windowStartMs, true)} → ${formatClock(windowEndMs, true)}`;

  return (
    <section
      data-pre-event-scrubber
      data-floating-obstacle="pre-event-scrubber"
      data-scrubber-open="1"
      aria-label={en ? "Prelude 72-hour replay scrubber" : "사건의 전야 72시간 타임스크러버"}
      className={`cv-replay-float pointer-events-auto w-[min(24rem,calc(100vw-1.25rem))] rounded-[2px] border border-cv-termLine bg-cv-termBg p-2 shadow-[0_12px_32px_rgba(0,0,0,0.6)] ${zc("mapControl")}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-1.5">
          <span className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-amberText">
            {title}
          </span>
          <span className="truncate font-mono text-micro text-cv-termMuted">
            {en ? "72h time scrubber" : "72시간 타임스크러버"}
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleOpen}
          data-scrubber-toggle
          aria-expanded={true}
          aria-label={en ? "Collapse the time scrubber" : "타임스크러버 접기"}
          className="h-5 shrink-0 rounded-[2px] border border-cv-termLine px-1.5 font-mono text-micro text-cv-termMuted transition hover:border-cv-amber/70 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
        >
          {en ? "Fold" : "접기"}
        </button>
      </div>

      {/* 이 창이 뭘 보여 주는지 1줄 안내 */}
      <p data-panel-guide className="mt-1 font-sans text-micro leading-snug text-cv-termMuted">
        {en
          ? "Scrubs the last 72 hours of observed events on the globe, newest last."
          : "지구본에 관측된 최근 72시간 사건을 시간순으로 되감아 보는 창입니다."}
      </p>

      <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-micro text-cv-termMuted">
        <span data-scrubber-window>{spanLabel}</span>
        <span data-scrubber-cursor className={live ? "text-cv-amberText" : "text-cv-text"}>
          {live ? "LIVE" : formatClock(cursorMs, true)}
        </span>
      </div>

      {/* 빠른 구간 이동 — LIVE / 24h / 72h (카메라는 그대로, 시간 커서만 옮긴다) */}
      <div
        role="group"
        aria-label={en ? "Jump replay cursor" : "재생 시점 바로 가기"}
        data-scrubber-quick
        className="mt-1.5 inline-flex items-center rounded-full border border-white/15 bg-black/30 p-0.5 font-mono text-micro font-semibold"
      >
        <button
          type="button"
          data-scrubber-quick-live
          aria-pressed={live}
          onClick={onGoLive}
          className={`rounded-full px-2 py-0.5 transition duration-150 ease-out motion-reduce:transition-none ${live ? "bg-[#ff6a2b]/20 text-[#ffb08a]" : "text-cv-text2 hover:text-white"}`}
        >
          LIVE
        </button>
        <button
          type="button"
          data-scrubber-quick-24h
          aria-pressed={!live && Math.abs(cursorMs - (windowEndMs - 24 * 3_600_000)) <= 3_600_000}
          onClick={() => onCursorChange(Math.max(windowStartMs, windowEndMs - 24 * 3_600_000))}
          className={`rounded-full px-2 py-0.5 transition duration-150 ease-out motion-reduce:transition-none ${
            !live && Math.abs(cursorMs - (windowEndMs - 24 * 3_600_000)) <= 3_600_000
              ? "bg-white/15 text-white"
              : "text-cv-text2 hover:text-white"
          }`}
        >
          24h
        </button>
        <button
          type="button"
          data-scrubber-quick-72h
          aria-pressed={!live && cursorMs <= windowStartMs + 3_600_000}
          onClick={() => onCursorChange(windowStartMs)}
          className={`rounded-full px-2 py-0.5 transition duration-150 ease-out motion-reduce:transition-none ${
            !live && cursorMs <= windowStartMs + 3_600_000
              ? "bg-white/15 text-white"
              : "text-cv-text2 hover:text-white"
          }`}
        >
          72h
        </button>
      </div>

      {/* 구간별 발생 밀도 스파크바 — 관측된 것만. 빈 구간은 2px 바닥선으로 남긴다 */}
      <div
        role="group"
        aria-label={en ? "Observed events per 3-hour bucket" : "3시간 구간별 관측 건수"}
        data-scrubber-sparkbar
        className="mt-1.5 flex h-8 items-end gap-[2px]"
      >
        {density.map((count, i) => {
          const past = i <= cursorBucket;
          const height =
            count === 0 || maxDensity === 0
              ? 2
              : Math.max(3, Math.round((count / maxDensity) * 30));
          return (
            <button
              key={i}
              type="button"
              data-scrubber-bucket={i}
              data-scrubber-bucket-count={count}
              data-scrubber-bucket-active={past ? "1" : "0"}
              aria-label={
                en
                  ? `Bucket ${i + 1}: ${count} observed. Jump the cursor here`
                  : `${i + 1}구간 관측 ${count}건. 커서를 여기로`
              }
              title={en ? `${count} observed` : `관측 ${count}건`}
              onClick={() =>
                onCursorChange(replayBucketEndMs(i, windowStartMs, windowEndMs, density.length))
              }
              className="flex h-full flex-1 cursor-pointer items-end rounded-none bg-transparent p-0 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              <span
                aria-hidden
                className={`block w-full rounded-[1px] ${
                  count === 0
                    ? past
                      ? "bg-cv-termLine"
                      : "bg-cv-termLine/50"
                    : past
                      ? "bg-cv-amber"
                      : "bg-cv-termMuted/60"
                }`}
                style={{ height: `${height}px` }}
              />
            </button>
          );
        })}
      </div>

      {/* 타임라인 커서 */}
      <input
        type="range"
        min={windowStartMs}
        max={windowEndMs}
        step={60_000}
        value={Math.round(cursorMs)}
        onChange={(e) => onCursorChange(Number(e.target.value))}
        aria-label={en ? "72-hour timeline cursor" : "72시간 타임라인 커서"}
        data-scrubber-range
        className="mt-1.5 h-4 w-full cursor-pointer accent-[#f59e0b]"
      />

      <div className="mt-1 flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-pressed={playing}
          data-scrubber-play
          className="h-6 rounded-[2px] border border-cv-termLine px-2 font-mono text-micro font-semibold text-cv-text transition hover:border-cv-amber/70 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
        >
          {playing ? (en ? "❚❚ Pause" : "❚❚ 일시정지") : en ? "▶ Play" : "▶ 재생"}
        </button>
        {REPLAY_SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onSpeedChange(s)}
            aria-pressed={speed === s}
            data-scrubber-speed={s}
            title={
              en
                ? `${s}x: 72h in ${Math.round(72 / s)}s`
                : `${s}x: 72시간을 ${Math.round(72 / s)}초에`
            }
            className={`h-6 rounded-[2px] border px-1.5 font-mono text-micro font-semibold transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
              speed === s
                ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                : "border-cv-termLine text-cv-text2 hover:text-cv-text"
            }`}
          >
            {s}x
          </button>
        ))}
        <span className="flex-1" />
        <button
          type="button"
          onClick={onGoLive}
          disabled={live}
          data-scrubber-live
          className="h-6 rounded-[2px] border border-cv-termLine px-2 font-mono text-micro font-semibold text-cv-text2 transition hover:border-cv-amber/70 hover:text-cv-amberText disabled:cursor-default disabled:border-cv-termLine disabled:text-cv-termMuted focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
        >
          {en ? "Back to live" : "LIVE로 복귀"}
        </button>
      </div>

      <p className="mt-1.5 font-mono text-micro leading-snug text-cv-termMuted" data-scrubber-counts>
        {en
          ? `Observed ${replay.activeCount} · just now ${replay.freshCount} · empty buckets ${emptyBuckets}/${density.length}`
          : `관측 ${replay.activeCount}건 · 방금 ${replay.freshCount}건 · 빈 구간 ${emptyBuckets}/${density.length}`}
        {replay.droppedNoTimestamp > 0
          ? en
            ? ` · ${replay.droppedNoTimestamp} without a timestamp left out`
            : ` · 시각 없는 입력 ${replay.droppedNoTimestamp}건 제외`
          : ""}
      </p>

      <ul className="mt-1.5 flex flex-col gap-1" data-scrubber-events>
        {recent.length === 0 ? (
          <li className="font-mono text-micro leading-snug text-cv-termMuted" data-scrubber-empty>
            {en ? "No observed events up to this point." : "이 시점까지 관측된 사건이 없습니다."}
          </li>
        ) : (
          recent.map(({ event, isFresh }) => {
            const hasCoords =
              typeof event.lat === "number" &&
              Number.isFinite(event.lat) &&
              typeof event.lng === "number" &&
              Number.isFinite(event.lng);
            const clickable = hasCoords && typeof onSelectEvent === "function";
            const body = (
              <>
                <span className="shrink-0 font-mono text-micro tabular-nums text-cv-termMuted">
                  {formatClock(event.timestampMs, true)}
                  {event.precision === "day" ? (en ? " (day)" : " (날짜만)") : ""}
                </span>
                <span className="shrink-0 rounded-[2px] border border-cv-termLine px-1 font-mono text-micro text-cv-text2">
                  {en ? KIND_LABEL[event.kind].en : KIND_LABEL[event.kind].ko}
                </span>
                {isFresh ? (
                  <span
                    data-scrubber-fresh
                    className="shrink-0 rounded-[2px] border border-cv-amber/70 px-1 font-mono text-micro font-bold text-cv-amberText"
                  >
                    {en ? "just now" : "방금"}
                  </span>
                ) : null}
                <span className="min-w-0 flex-1 truncate font-sans text-micro text-cv-text">
                  {event.title}
                </span>
              </>
            );
            return (
              <li key={event.id} data-scrubber-event={event.kind}>
                {clickable ? (
                  <button
                    type="button"
                    onClick={() => onSelectEvent?.(event)}
                    className="flex w-full items-center gap-1 rounded-[2px] px-0.5 py-0.5 text-left transition hover:bg-cv-layer2 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
                  >
                    {body}
                  </button>
                ) : (
                  <span className="flex w-full items-center gap-1 px-0.5 py-0.5">{body}</span>
                )}
              </li>
            );
          })
        )}
      </ul>

      <p className="mt-1.5 font-sans text-micro leading-snug text-cv-termMuted" data-scrubber-note>
        {en
          ? "Only events with an observed timestamp, in time order. Empty hours are left empty."
          : "실제 관측 타임스탬프가 있는 사건만 시간순으로 보여 줍니다. 비어 있는 시간대는 채우지 않습니다."}
      </p>
    </section>
  );
}

/* ── 상태를 든 컨테이너 ───────────────────────────────────────── */

export type PreEventTimeScrubberProps = {
  en: boolean;
  /** 지구본의 최근 속보(`bannerArrivals`) — 실제 발행·수신 시각이 있는 항목만 쓴다 */
  arrivals?: readonly ReplayArrivalLike[] | null;
  /** 지구본의 UKMTO 해상 경보 */
  ukmtoIncidents?: readonly ReplayUkmtoLike[] | null;
  /** 사건을 누르면 지구본을 그 좌표로 옮긴다 */
  onFlyTo?: (lat: number, lng: number) => void;
};

export function PreEventTimeScrubber({
  en,
  arrivals,
  ukmtoIncidents,
  onFlyTo,
}: PreEventTimeScrubberProps) {
  const travelState = useSyncExternalStore(
    subscribeTravelAdvisories,
    getTravelAdvisoryState,
    getReplayTravelServerState,
  );
  const convergenceTargets = useSyncExternalStore(
    subscribeSpotlightTargets,
    getRememberedSpotlightTargets,
    () => EMPTY_TARGETS,
  );

  /** 0이면 아직 클라이언트 시계를 읽지 않음(SSR·첫 하이드레이션) */
  const [nowMs, setNowMs] = useState(0);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);
  /** null이면 LIVE — 커서가 지금을 따라간다 */
  const [cursorMs, setCursorMs] = useState<number | null>(null);
  const cursorRef = useRef<number | null>(null);
  cursorRef.current = cursorMs;

  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const travelItems = travelState.payload?.items ?? EMPTY_TRAVEL_ITEMS;

  const events = useMemo(() => {
    const refNow = nowMs > 0 ? nowMs : Date.now();
    return collectReplayEvents({
      arrivals,
      ukmtoIncidents,
      travelItems,
      convergenceTargets,
      en,
      nowMs: refNow,
    });
  }, [arrivals, ukmtoIncidents, travelItems, convergenceTargets, en, nowMs]);

  const replay = useMemo(() => {
    if (nowMs <= 0) return null;
    return filterEventsAtReplayCursor(events, cursorMs ?? nowMs, { nowMs });
  }, [events, cursorMs, nowMs]);

  // 재생 — 초당 10번 커서만 민다. 지구본·지도는 건드리지 않는다
  useEffect(() => {
    if (!playing || nowMs <= 0) return undefined;
    let last = typeof performance !== "undefined" ? performance.now() : Date.now();
    const timer = window.setInterval(() => {
      const t = typeof performance !== "undefined" ? performance.now() : Date.now();
      const dt = Math.max(0, t - last);
      last = t;
      const from = cursorRef.current ?? nowMs - TIMELINE_REPLAY_WINDOW_MS;
      const next = advanceReplayCursor(from, dt, speed, nowMs);
      if (isReplayAtLive(next, nowMs)) {
        setCursorMs(null);
        setPlaying(false);
      } else {
        setCursorMs(next);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [playing, speed, nowMs]);

  const handleToggleOpen = () => {
    if (open) setPlaying(false);
    setOpen(!open);
  };
  const handleTogglePlay = () => {
    if (nowMs <= 0) return;
    if (playing) {
      setPlaying(false);
      return;
    }
    if (cursorMs === null || isReplayAtLive(cursorMs, nowMs)) {
      cursorRef.current = nowMs - TIMELINE_REPLAY_WINDOW_MS;
      setCursorMs(nowMs - TIMELINE_REPLAY_WINDOW_MS);
    } else {
      cursorRef.current = cursorMs;
    }
    setPlaying(true);
  };
  const handleCursorChange = (next: number) => {
    if (nowMs <= 0) return;
    setPlaying(false);
    const start = nowMs - TIMELINE_REPLAY_WINDOW_MS;
    const clamped = clampReplayCursor(next, start, nowMs);
    setCursorMs(isReplayAtLive(clamped, nowMs) ? null : clamped);
  };
  const handleGoLive = () => {
    setPlaying(false);
    setCursorMs(null);
  };
  const handleSelectEvent = (event: ReplayTimelineEvent) => {
    if (!onFlyTo) return;
    if (typeof event.lat !== "number" || !Number.isFinite(event.lat)) return;
    if (typeof event.lng !== "number" || !Number.isFinite(event.lng)) return;
    onFlyTo(event.lat, event.lng);
  };

  /**
   * 전역 `Space` 단축키(GlobeDashboard)가 보내는 재생/일시정지 요청.
   * 접혀 있으면 펼치고 재생을 켠다 — 스러버가 재생 상태의 유일한 주인이다.
   */
  const externalToggleRef = useRef<() => void>(() => {});
  externalToggleRef.current = () => {
    if (nowMs <= 0) return;
    if (!open) setOpen(true);
    handleTogglePlay();
  };
  useEffect(() => subscribeReplayPlayToggle(() => externalToggleRef.current()), []);

  // 서버 렌더·첫 하이드레이션 — 시계를 읽기 전이라 접힌 알약만 그린다
  const viewReplay: TimelineReplayResult =
    replay ?? filterEventsAtReplayCursor([], 0, { nowMs: 0, windowMs: TIMELINE_REPLAY_WINDOW_MS });

  const live = cursorMs === null;

  return (
    <PreEventTimeScrubberView
      en={en}
      replay={viewReplay}
      open={open && nowMs > 0}
      playing={playing}
      speed={speed}
      live={live}
      onToggleOpen={handleToggleOpen}
      onCursorChange={handleCursorChange}
      onTogglePlay={handleTogglePlay}
      onSpeedChange={setSpeed}
      onGoLive={handleGoLive}
      onSelectEvent={handleSelectEvent}
    />
  );
}

export default PreEventTimeScrubber;
