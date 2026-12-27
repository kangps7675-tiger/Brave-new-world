"use client";

import { memo, useEffect, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import { LineIcon } from "@/components/ui/LineIcon";
import {
  TRADER_LIVE_TV_CHANNELS,
  YOUTUBE_EMBED_ORIGINS,
  activeLiveTvChannelId,
  liveTvChannelById,
  liveTvChannelPageUrl,
  liveTvEmbedUrl,
  liveTvListeningMessage,
  liveTvPlayCommand,
  liveTvStatusLabel,
  liveTvUnmuteCommand,
  parseYoutubeIframeMessage,
  type LiveTvSwitchState,
  type OfficialLiveEventChannel,
  type TraderLiveStatus,
} from "@/lib/traderLiveTv";

/**
 * 「3 트레이더창」 실시간 방송 — 소리 위주 · 구석 미니 플레이어 · 기본 OFF · PC 전용.
 *
 *  - 머리의 `TraderLiveTvSwitch`: `방송` + 스피커 선 아이콘(`LineIcon` volume/mute — 화면 컴포넌트에는 이모지를 쓰지 않는다) 토글과, 켰을 때만
 *    보이는 채널 단추 8개. 시세 자동 갱신과 다른 기능이라는 점을 문구로 분리한다.
 *  - 하단 구석의 `TraderLiveTvDock`: 켰을 때만 200×113(확대 시 최대 480×270) 공식 YouTube 플레이어와 상태 두 줄을 둔다.
 *    **화면을 덮지 않는다** — 모드 1·2·3 공통으로 `TraderLiveTvHost`(GlobeDashboard)의 구석 자리에 끼워 넣는다.
 *    iframe을 숨기지도 않는다(YouTube 약관·재생 안정성): 작게 200×113, 확대해도 뷰포트 안으로 clamp한다.
 *    크기 전환은 CSS 클래스만 바꾸고 iframe은 언마운트하지 않는다(재생 끊김 0).
 *    소리는 `mute=0&autoplay=1`, 음량·음소거는 YouTube 공식 플레이어 컨트롤이 맡는다.
 *    브라우저가 자동 재생을 막으면(iframe postMessage의 playerState가 1이 아님) 조용히「소리 켜기 ▶」대기 표시.
 *  - OFF면 `TraderLiveTvDock`이 언마운트되어 iframe이 완전히 사라진다(소리·네트워크 0).
 *    마지막 채널은 `LiveTvSwitchState`에 남아 다시 켜면 그 채널을 바로 띄운다.
 *  - 두 조각 모두 `memo`이고 props는 방송 상태뿐이라, 30초 시세 폴링으로 부모가 다시 그려도
 *    다시 그리지 않는다 → iframe 재로드 0.
 *  - 라이브는 공식 채널의 `/live` 페이지에서 확인된 현재 라이브 videoId만 붙인다(지난 영상으로
 *    대체하지 않는다). 라이브가 아니면 200×113 자리에 「오프라인 · 현재 라이브 아님」과 공식
 *    `/live` 링크만 둔다. 모바일(compact · 모바일 UA · 좁은 화면)에서는 아예 그리지 않는다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

const STATUS_TTL_MS = 60_000;
/** 공식 라이브 채널 기본값 — 매 렌더 새 배열을 만들지 않는다 */
const EMPTY_OFFICIAL_LIVE_CHANNELS: readonly OfficialLiveEventChannel[] = [];

type StageStatus = {
  channelId: string;
  state: "loading" | TraderLiveStatus["state"];
  videoId: string | null;
  title: string | null;
  sourceUrl: string;
  watchUrl: string | null;
};

/** 채널별 라이브 확인 결과 — OFF→ON을 반복해도 60초 안이면 다시 부르지 않는다 */
const liveStatusCache = new Map<string, StageStatus & { at: number }>();

/* ── 머리: 방송 토글(스피커 아이콘) + 켰을 때만 채널 단추 ─────── */

export const TraderLiveTvSwitch = memo(function TraderLiveTvSwitch({
  lang,
  compact,
  hidden = false,
  live,
  liveOfficialChannels = EMPTY_OFFICIAL_LIVE_CHANNELS,
  onToggle,
  onSelect,
}: {
  lang: LabelLanguage;
  compact: boolean;
  hidden?: boolean;
  live: LiveTvSwitchState;
  /** 지금 실제 LIVE로 확인된 중앙은행 공식 채널만 — 받은 것만 `● BOK LIVE` 버튼이 나타난다 */
  liveOfficialChannels?: readonly OfficialLiveEventChannel[];
  onToggle: () => void;
  onSelect: (channelId: string) => void;
}) {
  const en = lang === "en";
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    setBlocked(isMobileAudioBlocked());
  }, []);

  // 모바일(compact · 좁은 화면 · 터치 · 모바일 UA)에서는 방송 바 자체를 그리지 않는다
  if (compact || blocked || hidden) return null;

  const activeId = activeLiveTvChannelId(live);

  return (
    <div
      data-trader-live-tv
      data-live-tv-on={live.on ? "1" : "0"}
      data-live-tv-active={activeId ?? ""}
      className="flex min-w-0 flex-wrap items-center gap-1"
    >
      <button
        type="button"
        data-live-tv-toggle
        aria-pressed={live.on}
        aria-label={live.on ? "실시간 방송 끄기" : "실시간 방송 켜기"}
        title={
          en
            ? "Live TV switch — off by default, desktop only, audio-first mini player. Separate from market auto-refresh."
            : "실시간 방송 켜기/끄기 · 기본 꺼짐 · PC 전용 · 소리 위주 · 시세 자동 갱신과 별개"
        }
        onClick={onToggle}
        className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-1 font-mono text-micro font-bold leading-none transition motion-reduce:transition-none ${FOCUS_RING} ${
          live.on
            ? "border-cv-down bg-cv-down text-white"
            : "border-cv-termLine bg-cv-termPanel text-cv-termText hover:border-cv-amber/60 hover:text-cv-amberText"
        }`}
      >
        <span>{en ? "TV" : "방송"}</span>
        <span data-live-tv-icon={live.on ? "volume" : "mute"} aria-hidden className="inline-flex items-center leading-none">
          <LineIcon name={live.on ? "volume" : "mute"} size={14} />
        </span>
      </button>

      {liveOfficialChannels.length > 0 ? (
        <div
          data-live-tv-official-live-channels
          role="group"
          aria-label={en ? "Central bank official live now" : "중앙은행 공식 라이브 — 지금 방송 중"}
          className="flex min-w-0 flex-wrap items-center gap-1"
        >
          {liveOfficialChannels.map((channel) => {
            const selected = live.on && channel.id === activeId;
            return (
              <button
                key={channel.id}
                type="button"
                data-live-tv-channel={channel.id}
                data-live-tv-official-live="1"
                aria-pressed={selected}
                title={en ? channel.noteEn : channel.noteKo}
                onClick={() => onSelect(channel.id)}
                className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-1 font-mono text-micro font-bold leading-none transition motion-reduce:transition-none ${FOCUS_RING} ${
                  selected
                    ? "border-cv-down bg-cv-down text-white"
                    : "border-cv-down/60 bg-cv-termBg text-cv-termText hover:border-cv-down hover:text-cv-amberText"
                }`}
              >
                <span aria-hidden className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-cv-down" />
                <span>{channel.liveLabel}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {live.on && activeId ? (
        <div
          data-live-tv-channels
          role="group"
          aria-label={en ? "Official live channel — one at a time" : "공식 라이브 채널 — 한 번에 하나"}
          className="flex min-w-0 flex-wrap items-center gap-1"
        >
          {TRADER_LIVE_TV_CHANNELS.map((channel) => {
            const selected = channel.id === activeId;
            return (
              <button
                key={channel.id}
                type="button"
                data-live-tv-channel={channel.id}
                aria-pressed={selected}
                title={en ? channel.noteEn : channel.noteKo}
                onClick={() => onSelect(channel.id)}
                className={`rounded-[2px] border px-1.5 py-1 font-mono text-micro font-semibold leading-none transition motion-reduce:transition-none ${FOCUS_RING} ${
                  selected
                    ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                    : "border-cv-termLine bg-cv-termBg text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText"
                }`}
              >
                {en ? channel.nameEn : channel.nameKo}
              </button>
            );
          })}
          <span className="font-mono text-micro leading-none text-cv-termMuted" data-live-tv-caveat>
            {en ? "LIVE only · 1 channel · mini player at bottom right" : "LIVE 전용 · 1채널 · 구석 미니 플레이어"}
          </span>
        </div>
      ) : null}
    </div>
  );
});

/* ── 하단 구석: 200×113 미니 플레이어 + 상태 두 줄 ───────────── */

const STANDBY_DELAY_MS = 3_400;

export const TraderLiveTvDock = memo(function TraderLiveTvDock({
  lang,
  channelId,
  onOff,
  expanded = false,
  onToggleExpanded,
}: {
  lang: LabelLanguage;
  channelId: string;
  onOff: () => void;
  /** 확대(최대 480×270) ↔ 축소(200×113) — iframe은 그대로 두고 CSS 크기만 바꾼다 */
  expanded?: boolean;
  onToggleExpanded?: () => void;
}) {
  const en = lang === "en";
  const [status, setStatus] = useState<StageStatus | null>(() => {
    const cached = liveStatusCache.get(channelId);
    return cached && Date.now() - cached.at < STATUS_TTL_MS ? { ...cached } : null;
  });
  /* 브라우저가 자동 재생을 막았을 때의 조용한 대기 — playerState가 1(재생 중)이 아니면 「소리 켜기」 */
  const [standby, setStandby] = useState(false);
  const [playNonce, setPlayNonce] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const playerStateRef = useRef<number | null>(null);

  /* 채널이 켜져 있을 때만 그 채널의 라이브 여부를 확인한다 — 폴링 아님(켤 때·채널 바꿀 때 한 번) */
  useEffect(() => {
    const channel = liveTvChannelById(channelId);
    if (!channel) return undefined;
    const cached = liveStatusCache.get(channelId);
    if (cached && Date.now() - cached.at < STATUS_TTL_MS) {
      setStatus({ ...cached });
      return undefined;
    }

    const ac = new AbortController();
    let cancelled = false;
    const sourceUrl = liveTvChannelPageUrl(channel);
    setStatus({ channelId, state: "loading", videoId: null, title: null, sourceUrl, watchUrl: null });

    fetch(`/api/trader-live?channel=${encodeURIComponent(channelId)}`, {
      signal: ac.signal,
      cache: "no-store",
      headers: { accept: "application/json" },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as Partial<TraderLiveStatus>;
      })
      .then((data) => {
        if (cancelled) return;
        const live = data.state === "live" && typeof data.videoId === "string" && data.videoId.length > 0;
        const next: StageStatus = {
          channelId,
          state: live ? "live" : data.state === "offline" ? "offline" : "unknown",
          videoId: live ? data.videoId! : null,
          title: live && typeof data.title === "string" ? data.title : null,
          sourceUrl,
          watchUrl: live && typeof data.watchUrl === "string" ? data.watchUrl : null,
        };
        liveStatusCache.set(channelId, { ...next, at: Date.now() });
        setStatus(next);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof Error && error.name === "AbortError") return;
        setStatus({ channelId, state: "unknown", videoId: null, title: null, sourceUrl, watchUrl: null });
      });

    return () => {
      cancelled = true;
      ac.abort();
    };
  }, [channelId]);

  const channel = liveTvChannelById(channelId);
  const liveVideoId =
    status && status.channelId === channelId && status.state === "live" && status.videoId
      ? status.videoId
      : null;

  /* 자동 재생 확인 — YouTube iframe(postMessage)이 알려 주는 playerState를 조용히 듣는다. 오류 없음 */
  useEffect(() => {
    if (!liveVideoId) return undefined;
    playerStateRef.current = null;
    setStandby(false);
    const onMessage = (event: MessageEvent) => {
      if (!YOUTUBE_EMBED_ORIGINS.includes(event.origin)) return;
      const frame = iframeRef.current;
      if (!frame || (event.source != null && event.source !== frame.contentWindow)) return;
      const msg = parseYoutubeIframeMessage(event.data);
      if (msg.playerState == null) return;
      playerStateRef.current = msg.playerState;
      if (msg.playerState === 1) setStandby(false);
    };
    window.addEventListener("message", onMessage);
    const ping = () => {
      try {
        iframeRef.current?.contentWindow?.postMessage(liveTvListeningMessage(), "*");
      } catch {
        /* iframe이 아직 없거나 막힌 경우 — 다음 핑에서 다시 본다 */
      }
    };
    const pings = [250, 1000, 2200].map((ms) => window.setTimeout(ping, ms));
    /* 잠시 기다려도 재생 중(1)이 아니면 — 자동 재생이 막힌 것 — 조용히 「소리 켜기」 대기로 둔다 */
    const wait = window.setTimeout(() => {
      if (playerStateRef.current !== 1) setStandby(true);
    }, STANDBY_DELAY_MS);
    return () => {
      window.removeEventListener("message", onMessage);
      pings.forEach((timer) => window.clearTimeout(timer));
      window.clearTimeout(wait);
    };
  }, [liveVideoId, playNonce]);

  const resumeSound = () => {
    const win = iframeRef.current?.contentWindow;
    try {
      win?.postMessage(liveTvUnmuteCommand(), "*");
      win?.postMessage(liveTvPlayCommand(), "*");
    } catch {
      /* ignore */
    }
    /* 사용자가 누른 순간에는 자동 재생 제한이 풀린다 — 같은 주소로 iframe을 다시 만들어 소리를 켠다 */
    setStandby(false);
    setPlayNonce((n) => n + 1);
  };

  if (!channel) return null;

  const stage = status && status.channelId === channelId ? status : null;
  const showIframe = Boolean(stage && stage.state === "live" && stage.videoId);
  const embedOrigin = typeof window !== "undefined" ? window.location.origin : undefined;
  const statusText =
    stage && stage.state !== "loading"
      ? liveTvStatusLabel(stage.state, en ? "en" : "ko")
      : en
        ? "checking live status…"
        : "라이브 상태 확인 중…";

  return (
    <aside
      data-live-tv-dock
      data-live-tv-active={channelId}
      data-live-tv-stage={stage?.state ?? "loading"}
      data-live-tv-expanded={expanded ? "1" : "0"}
      aria-label={en ? `Live broadcast — ${channel.nameEn}` : `실시간 방송 — ${channel.nameKo}`}
      className={`shrink-0 border-l border-cv-termLine bg-cv-termBg text-cv-termText ${
        expanded ? "w-[min(480px,calc(100vw-1rem))]" : "w-[200px]"
      }`}
    >
      {showIframe && stage?.videoId ? (
        <div className={`relative ${expanded ? "w-full" : "w-[200px]"}`}>
          <iframe
            key={playNonce}
            ref={iframeRef}
            data-live-tv-iframe
            data-live-tv-video-id={stage.videoId}
            src={liveTvEmbedUrl(stage.videoId, embedOrigin)}
            title={`${en ? channel.nameEn : channel.nameKo} LIVE`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            width={expanded ? 480 : 200}
            height={expanded ? 270 : 113}
            className={`block border-0 bg-black transition-[width,height] duration-200 ease-out motion-reduce:transition-none ${
              expanded ? "h-[min(270px,calc(42dvh-4rem))] w-full" : "h-[113px] w-[200px]"
            }`}
          />
          {standby ? (
            <button
              type="button"
              data-live-tv-standby
              onClick={resumeSound}
              title={
                en
                  ? "Autoplay was blocked by the browser — press to turn the sound on"
                  : "브라우저가 자동 재생을 막았습니다 — 누르면 소리가 켜집니다"
              }
              className={`absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 border-t border-cv-termLine bg-cv-termBg py-1 font-mono text-micro font-bold leading-none text-cv-amberText hover:bg-cv-termPanel ${FOCUS_RING}`}
            >
              <LineIcon name="volume" size={12} />
              <span>{en ? "Sound on ▶" : "소리 켜기 ▶"}</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div
          data-live-tv-message
          title={stage?.title ?? undefined}
          className={`flex items-center justify-center bg-cv-termPanel px-2 text-center font-mono text-micro leading-snug text-cv-termText ${
            expanded ? "h-[min(270px,calc(42dvh-4rem))] w-full" : "h-[113px] w-[200px]"
          }`}
        >
          {stage == null || stage.state === "loading"
            ? en
              ? "Checking whether this channel is live now…"
              : "이 채널이 지금 라이브인지 확인하는 중…"
            : liveTvStatusLabel(stage.state, en ? "en" : "ko")}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 px-1.5 py-1 font-mono text-micro leading-none">
        <span data-live-tv-channel-name className="max-w-full truncate font-bold text-cv-termText">
          {en ? channel.nameEn : channel.nameKo}
        </span>
        <span data-live-tv-status className="max-w-full truncate text-cv-termMuted">
          {statusText}
        </span>
        <a
          href={liveTvChannelPageUrl(channel)}
          target="_blank"
          rel="noopener noreferrer"
          data-live-tv-official
          className="text-cv-amberText underline decoration-1 underline-offset-2 hover:text-cv-termText"
        >
          {en ? "Official LIVE ↗" : "공식 LIVE ↗"}
        </a>
        {stage?.watchUrl ? (
          <a
            href={stage.watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cv-termMuted underline decoration-1 underline-offset-2 hover:text-cv-termText"
          >
            YouTube ↗
          </a>
        ) : null}
        <span className="ml-auto flex items-center gap-1">
          {onToggleExpanded ? (
            <button
              type="button"
              data-live-tv-expand
              aria-pressed={expanded}
              onClick={onToggleExpanded}
              aria-label={expanded ? (en ? "Shrink the player" : "플레이어 축소") : en ? "Enlarge the player" : "플레이어 확대"}
              title={expanded ? (en ? "Shrink" : "작게") : en ? "Enlarge" : "크게"}
              className={`shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1 py-0.5 leading-none text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-amberText ${FOCUS_RING}`}
            >
              {expanded ? (en ? "Shrink ▾" : "축소 ▾") : en ? "Expand ▴" : "확대 ▴"}
            </button>
          ) : null}
          <button
            type="button"
            data-live-tv-off
            onClick={onOff}
            aria-label={en ? "Turn broadcast off" : "방송 끄기"}
            title={en ? "Turn broadcast off" : "방송 끄기"}
            className={`shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1 py-0.5 leading-none text-cv-termMuted hover:border-cv-down hover:text-cv-termText ${FOCUS_RING}`}
          >
            ✕
          </button>
        </span>
      </div>
    </aside>
  );
});
