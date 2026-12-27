"use client";

import { memo, useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import { LineIcon } from "@/components/ui/LineIcon";
import {
  TRADER_LIVE_TV_CHANNELS,
  activeLiveTvChannelId,
  liveTvChannelById,
  liveTvChannelPageUrl,
  liveTvEmbedUrl,
  liveTvStatusLabel,
  type LiveTvSwitchState,
  type TraderLiveStatus,
} from "@/lib/traderLiveTv";

/**
 * 「3 트레이더창」 실시간 방송 — 소리 위주 · 구석 미니 플레이어 · 기본 OFF · PC 전용.
 *
 *  - 머리의 `TraderLiveTvSwitch`: `방송` + 스피커 선 아이콘(`LineIcon` volume/mute — 화면 컴포넌트에는 이모지를 쓰지 않는다) 토글과, 켰을 때만
 *    보이는 채널 단추 8개. 시세 자동 갱신과 다른 기능이라는 점을 문구로 분리한다.
 *  - 하단 구석의 `TraderLiveTvDock`: 켰을 때만 200×113 공식 YouTube 플레이어와 상태 두 줄을 둔다.
 *    **화면을 덮지 않는다** — 하단 바 오른쪽에 자리로 끼워 넣어 차트·히트맵을 가리지 않는다.
 *    iframe을 숨기지도 않는다(YouTube 약관·재생 안정성): 200×113으로 보이게 둔다.
 *    소리는 `mute=0&autoplay=1`, 음량·음소거는 YouTube 공식 플레이어 컨트롤이 맡는다.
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
  onToggle,
  onSelect,
}: {
  lang: LabelLanguage;
  compact: boolean;
  hidden?: boolean;
  live: LiveTvSwitchState;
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

export const TraderLiveTvDock = memo(function TraderLiveTvDock({
  lang,
  channelId,
  onOff,
}: {
  lang: LabelLanguage;
  channelId: string;
  onOff: () => void;
}) {
  const en = lang === "en";
  const [status, setStatus] = useState<StageStatus | null>(() => {
    const cached = liveStatusCache.get(channelId);
    return cached && Date.now() - cached.at < STATUS_TTL_MS ? { ...cached } : null;
  });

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
  if (!channel) return null;

  const stage = status && status.channelId === channelId ? status : null;
  const showIframe = Boolean(stage && stage.state === "live" && stage.videoId);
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
      aria-label={en ? `Live broadcast — ${channel.nameEn}` : `실시간 방송 — ${channel.nameKo}`}
      className="w-[200px] shrink-0 border-l border-cv-termLine bg-cv-termBg text-cv-termText"
    >
      {showIframe && stage?.videoId ? (
        <iframe
          data-live-tv-iframe
          data-live-tv-video-id={stage.videoId}
          src={liveTvEmbedUrl(stage.videoId)}
          title={`${en ? channel.nameEn : channel.nameKo} LIVE`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          width={200}
          height={113}
          className="block h-[113px] w-[200px] border-0 bg-black"
        />
      ) : (
        <div
          data-live-tv-message
          title={stage?.title ?? undefined}
          className="flex h-[113px] w-[200px] items-center justify-center bg-cv-termPanel px-2 text-center font-mono text-micro leading-snug text-cv-termText"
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
        <button
          type="button"
          data-live-tv-off
          onClick={onOff}
          aria-label={en ? "Turn broadcast off" : "방송 끄기"}
          className={`ml-auto shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1 py-0.5 leading-none text-cv-termMuted hover:border-cv-down hover:text-cv-termText ${FOCUS_RING}`}
        >
          {en ? "Off" : "끄기"}
        </button>
      </div>
    </aside>
  );
});
