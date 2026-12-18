"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { visibleInterval } from "@/lib/visibleInterval";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  activeChannels,
  formatLiveAge,
  formatLiveCount,
  getLiveTelemetryState,
  isLivePulseActive,
  LIVE_CHANNEL_META,
  subscribeLiveTelemetry,
} from "@/lib/liveTelemetry";
import {
  arrivalNoticeText,
  getArrivalWatchState,
  subscribeArrivalWatch,
} from "@/lib/arrivalWatch";

export type LiveTelemetryCounts = {
  /** 민항기 + 군용기 (ADS-B 두 갈래를 합친 수) */
  adsb: number;
  ais: number;
  firms: number;
  news: number;
};

/**
 * 실시간 수신 띠 — 지구본 아래 칩 줄 위에 얇게 앉는다.
 *
 * 하는 일은 둘뿐이다.
 *  - 지금 살아 있는 채널과, 그 채널이 들고 있는 **실제 개수**를 보여 준다.
 *  - 응답이 도착한 채널의 점을 1.2초 동안 한 번 번지게 한다.
 *
 * 하지 않는 일도 분명하다.
 *  - 개수를 만들지 않는다. 계열이 꺼져 있거나 목록이 비면 숫자 대신 `—`를 둔다.
 *  - 계속 깜빡이지 않는다. 응답이 왔을 때만, 한 번만. 오래된 채널은 점이 가라앉는다.
 *  - 누를 것이 없다. 지구본을 가리지 않게 `pointer-events-none`으로 둔다.
 *
 * 모션 줄이기(prefers-reduced-motion)면 번짐을 아예 그리지 않는다. 숫자와 채널 이름은 그대로다.
 */
export function LiveTelemetryStrip({
  lang,
  compact = false,
  counts,
  onFlyTo,
}: {
  lang: LabelLanguage;
  /** 좁은 화면 — 여백과 글자만 줄이고 채널은 하나도 숨기지 않는다 */
  compact?: boolean;
  counts: LiveTelemetryCounts;
  /** 도착 한 줄을 누를 때 — 그 좌표로 지구본을 옮긴다 */
  onFlyTo?: (lat: number, lng: number) => void;
}) {
  const en = lang === "en";
  const reducedMotion = useReducedMotion();
  const snapshot = useSyncExternalStore(
    subscribeLiveTelemetry,
    getLiveTelemetryState,
    getLiveTelemetryState,
  );
  const arrival = useSyncExternalStore(
    subscribeArrivalWatch,
    getArrivalWatchState,
    getArrivalWatchState,
  );

  /** 초 단위로만 다시 그린다 — 점의 색과 `4초 전`이 여기서 갱신된다 */
  const [now, setNow] = useState(() => Date.now());
  useEffect(
    () => visibleInterval(() => setNow(Date.now()), 1_000, { immediateOnResume: false }),
    [],
  );

  const channels = activeChannels(snapshot);

  const newest = channels.length
    ? Math.max(...channels.map((channel) => snapshot.lastPacketAt[channel] ?? 0))
    : null;
  const age = newest === null ? null : formatLiveAge(newest, now, en ? "en" : "ko");

  const countOf = (channel: (typeof channels)[number]): number | null => {
    if (channel === "poly") return null;
    return counts[channel];
  };

  const label = [
    en ? "Live data" : "실시간 수신",
    ...channels.map((channel) => {
      const meta = LIVE_CHANNEL_META[channel];
      const count = countOf(channel);
      const amount = count === null ? "" : ` ${formatLiveCount(count)}`;
      return `${meta.code}${amount} ${en ? meta.en : meta.ko}`.trim();
    }),
    age,
  ]
    .filter(Boolean)
    .join(" · ");

  const notice = arrival.notice;
  const noticeText = notice ? arrivalNoticeText(notice, en ? "en" : "ko") : null;
  const noticeTarget =
    notice?.kind === "news" && notice.items[0] && onFlyTo
      ? (() => {
          const first = notice.items[0];
          if (first.lat === null || first.lng === null) return null;
          if (!Number.isFinite(first.lat) || !Number.isFinite(first.lng)) return null;
          return () => onFlyTo(first.lat as number, first.lng as number);
        })()
      : null;

  /** 띠도 한 줄도 없으면 아무것도 그리지 않는다 — 지구본 위 빈 유리만 남기지 않게 */
  if (channels.length === 0 && !noticeText) return null;

  return (
    <div className="flex flex-col items-center gap-1">
      {channels.length > 0 ? (
        <div
          data-live-telemetry-strip
          role="group"
          aria-label={label}
          title={label}
          className={`pointer-events-none flex max-w-full flex-wrap items-center justify-center rounded-[2px] border border-cv-termLine bg-cv-termBg font-mono text-micro tabular-nums text-cv-termText shadow-[0_8px_20px_rgba(0,0,0,0.55)] ${
            compact
              ? "gap-x-1 gap-y-0.5 px-2 py-0.5"
              : "gap-2 px-2.5 py-1"
          }`}
        >
          {channels.map((channel, index) => {
            const meta = LIVE_CHANNEL_META[channel];
            const lastAt = snapshot.lastPacketAt[channel];
            const pulsing = isLivePulseActive(lastAt, now);
            const count = countOf(channel);
            const amount = count === null ? null : formatLiveCount(count);
            return (
              <span key={channel} className="flex shrink-0 items-center gap-1 whitespace-nowrap">
                {index > 0 && !compact ? (
                  <span aria-hidden className="mr-1 h-2.5 w-px shrink-0 bg-cv-termLine" />
                ) : null}
                <span className="relative flex h-1.5 w-1.5 shrink-0 items-center justify-center">
                  {/* 응답이 올 때마다 key가 바뀌어 번짐이 처음부터 다시 돈다 */}
                  {pulsing && !reducedMotion ? (
                    <span
                      key={lastAt ?? 0}
                      aria-hidden
                      data-live-pulse={channel}
                      className="cv-live-dot-ping absolute inset-0 rounded-full bg-cv-up"
                    />
                  ) : null}
                  <span
                    aria-hidden
                    className={`relative h-1.5 w-1.5 rounded-full ${
                      pulsing ? "bg-cv-up" : "bg-cv-termMuted/50"
                    }`}
                  />
                </span>
                <span className="tracking-[0.08em] text-cv-amberText">
                  {en ? meta.code : meta.ko}
                </span>
                {amount ? <span className="tabular-nums text-cv-termText">{amount}</span> : null}
              </span>
            );
          })}
          {age ? (
            <span
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap text-cv-termMuted ${
                compact ? "" : "ml-auto border-l border-cv-termLine pl-2"
              }`}
            >
              {compact ? null : (
                <span aria-hidden className="text-cv-up">
                  ⟳
                </span>
              )}
              {age}
            </span>
          ) : null}
        </div>
      ) : null}

      {/*
        도착 한 줄 — 방금 무엇이 왔는지만 3초 동안 말한다.
        속보에 좌표가 있으면 눌러서 그 자리로 간다. 데이터 수 알림은 갈 곳이 하나가 아니라 누를 것이 없다.
      */}
      {noticeText ? (
        noticeTarget ? (
          <button
            type="button"
            data-live-arrival-notice
            onClick={noticeTarget}
            aria-live="polite"
            title={en ? "Fly to the new event" : "새 사건 자리로 이동"}
            className="pointer-events-auto flex max-w-[min(92vw,26rem)] items-center gap-1.5 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 py-1 text-left font-mono text-micro text-cv-termText shadow-[0_8px_20px_rgba(0,0,0,0.55)] transition hover:border-cv-amber/50 hover:bg-cv-termPanel focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-cv-amber" />
            <span className="truncate">{noticeText}</span>
            <span aria-hidden className="shrink-0 text-cv-amberText">
              →
            </span>
          </button>
        ) : (
          <p
            data-live-arrival-notice
            aria-live="polite"
            className="pointer-events-none flex max-w-[min(92vw,26rem)] items-center gap-1.5 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 py-1 font-mono text-micro text-cv-termText shadow-[0_8px_20px_rgba(0,0,0,0.55)]"
          >
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-cv-up" />
            <span className="truncate">{noticeText}</span>
          </p>
        )
      ) : null}
    </div>
  );
}
