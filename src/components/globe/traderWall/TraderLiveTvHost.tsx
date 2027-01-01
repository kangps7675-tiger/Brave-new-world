"use client";

import { memo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { GlobeModeId } from "@/lib/globeModes";
import { LineIcon } from "@/components/ui/LineIcon";
import { zc } from "@/lib/uiStack";
import { TraderLiveTvDock } from "@/components/globe/traderWall/TraderLiveTvSwitch";
import {
  activeLiveTvChannelId,
  liveTvChannelById,
  type LiveTvSwitchState,
} from "@/lib/traderLiveTv";

/**
 * 3키 LIVE 방송의 영구 호스트 — 1·2·3 모드가 바뀌어도 언마운트되지 않는다(2026-12-27 필성 지시).
 *
 *  - `GlobeDashboard`의 `<main>` 안에 한 번만 마운트된다. 모드 3(트레이더 월)을 나가 1·2 지구본으로
 *    돌아가도, 3키에서 아래로 스크롤해도 iframe은 같은 DOM 그대로라 재생이 끊기거나 리로드되지 않는다.
 *  - 위치는 우측 하단 `position: fixed`. 확대(최대 480×270) ↔ 축소(200×113) 토글은 CSS 크기만 바꾼다.
 *    확대 상태에서는 하단 높이를 뷰포트의 42%(≤21rem)로 제한해, 모드 3의 상단 히어로(거시 자산 4분할
 *    차트 월)와 그 아래 S&P 히트맵을 덮지 않는다 — 월은 그 높이만큼 아래 여백을 비워 둔다.
 *  - 자동 확대는 일반 속보/FLASH가 아니라 **공식 정부·외교·국방·중앙은행·국제기구의 고위험(high-impact)
 *    생중계·발표 시간 창**에서 방송이 켜져 있을 때만(`shouldAutoExpandBroadcast`). 사용자가 「축소」를
 *    누르면 그 일정 동안은 다시 키우지 않는다. 방송이 꺼져 있거나 모바일이면 켜거나 소리 내지 않는다.
 *  - 미니 컨트롤: 모드 1·2에서는 항상(꺼짐 포함), 모드 3에서는 켜져 있을 때 현재 채널명 + 스피커/음소거 아이콘 토글 +
 *    닫기(×)를 작은 알약으로 보여 준다(우측 범례·하단 바를 가리지 않는 우측 하단 구석).
 *  - 모바일(compact · 모바일 UA · 터치): 아무것도 그리지 않는다(소리 자동 차단 유지).
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

export type TraderLiveTvHostProps = {
  lang: LabelLanguage;
  mode: GlobeModeId;
  compact: boolean;
  blocked: boolean;
  /** 「2 예측」처럼 다른 화면이 지구본·지도를 덮을 때는 보이지만 않게 — iframe은 그대로 두어 재생이 끊기지 않는다 */
  hidden?: boolean;
  state: LiveTvSwitchState;
  /** 확대(최대 480×270) — 수동 토글 또는 공식 생중계 일정 자동 확대 */
  expanded: boolean;
  onToggleExpanded: () => void;
  onToggle: () => void;
  onOff: () => void;
};

export const TraderLiveTvHost = memo(function TraderLiveTvHost({
  lang,
  mode,
  compact,
  blocked,
  hidden = false,
  state,
  expanded,
  onToggleExpanded,
  onToggle,
  onOff,
}: TraderLiveTvHostProps) {
  const en = lang === "en";

  if (compact || blocked) return null;

  const activeId = activeLiveTvChannelId(state);
  const channel = liveTvChannelById(activeId);
  /* 모드 1·2는 꺼져 있어도 작은 방송 토글이 떠 있다. 모드 3 머리에는 같은 스위치가 이미 있어 켜졌을 때만 띄운다 */
  const showControl = mode !== "trader" || state.on;
  const isExpanded = expanded && state.on;
  const positionStyle: React.CSSProperties =
    mode === "trader" ? { right: 0, bottom: 0 } : { right: "0.75rem", bottom: "0.75rem" };

  return (
    <div
      data-trader-live-tv-host
      data-live-tv-mode={mode}
      data-live-tv-expanded={isExpanded ? "1" : "0"}
      data-floating-obstacle="live-tv"
      style={positionStyle}
      className={`pointer-events-none fixed flex flex-col items-end gap-1 ${zc("immersive")} ${hidden ? "hidden" : ""}`}
    >
      {showControl ? (
        <div
          data-live-tv-mini-control
          data-live-tv-on={state.on ? "1" : "0"}
          className="pointer-events-auto flex max-w-[min(92vw,22rem)] items-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-1 font-mono text-micro leading-none text-cv-termText shadow-[0_6px_16px_rgba(0,0,0,0.55)]"
        >
          <button
            type="button"
            data-live-tv-mini-toggle
            aria-pressed={state.on}
            onClick={onToggle}
            aria-label={state.on ? (en ? "Turn the live TV off" : "실시간 방송 끄기") : en ? "Turn the live TV on" : "실시간 방송 켜기"}
            title={
              en
                ? "Live TV switch — desktop only, audio-first mini player. Keeps playing across modes 1·2·3."
                : "실시간 방송 켜기/끄기 · PC 전용 · 모드를 오가도 계속 재생"
            }
            className={`inline-flex shrink-0 items-center gap-1 rounded-[2px] border px-1.5 py-1 font-mono text-micro font-bold leading-none transition motion-reduce:transition-none ${FOCUS_RING} ${
              state.on
                ? "border-cv-down bg-cv-down text-white"
                : "border-cv-termLine bg-cv-termPanel text-cv-termText hover:border-cv-amber/60 hover:text-cv-amberText"
            }`}
          >
            <span data-live-tv-mini-icon={state.on ? "volume" : "mute"} aria-hidden className="inline-flex items-center leading-none">
              <LineIcon name={state.on ? "volume" : "mute"} size={14} />
            </span>
            <span>{en ? "TV" : "방송"}</span>
          </button>
          <span data-live-tv-mini-channel className="min-w-0 truncate font-bold text-cv-termText">
            {state.on && channel
              ? en
                ? channel.nameEn
                : channel.nameKo
              : en
                ? "Off"
                : "꺼짐"}
          </span>
          {state.on ? (
            <button
              type="button"
              data-live-tv-mini-off
              onClick={onOff}
              aria-label={en ? "Turn broadcast off" : "방송 끄기"}
              title={en ? "Turn broadcast off (×)" : "방송 끄기 (×)"}
              className={`shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1 py-0.5 font-mono text-micro leading-none text-cv-termMuted hover:border-cv-down hover:text-cv-termText ${FOCUS_RING}`}
            >
              ✕
            </button>
          ) : null}
        </div>
      ) : null}

      {state.on && activeId ? (
        <TraderLiveTvDock
          lang={lang}
          channelId={activeId}
          onOff={onOff}
          expanded={isExpanded}
          onToggleExpanded={onToggleExpanded}
        />
      ) : null}
    </div>
  );
});
