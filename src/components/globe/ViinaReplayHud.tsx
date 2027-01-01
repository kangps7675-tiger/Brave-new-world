"use client";

import { useSyncExternalStore } from "react";
import { zc } from "@/lib/uiStack";
import { replayDayLabel } from "@/lib/viinaReplay";
import {
  getViinaReplayServerState,
  getViinaReplayState,
  stopViinaReplay,
  subscribeViinaReplay,
  type ViinaReplayState,
} from "@/lib/viinaReplayStore";

export function ViinaReplayHudView({ state, en }: { state: ViinaReplayState; en: boolean }) {
  if (!state.running || state.dayIndex == null || !state.latestDay) return null;
  const day = replayDayLabel(state.latestDay, state.windowDays, state.dayIndex);
  return (
    <div
      data-viina-replay-hud
      role="status"
      aria-live="polite"
      className={`pointer-events-auto fixed left-1/2 top-16 -translate-x-1/2 rounded-[2px] border border-cv-line bg-cv-bg px-3 py-2 ${zc("alert")}`}
    >
      <div className="flex items-center gap-3">
        <span className="font-mono text-micro uppercase tracking-wider text-cv-text-3">{en ? "VIINA replay" : "VIINA 재생"}</span>
        <span key={day} className="cv-legend-roll font-mono text-xl font-semibold tabular-nums text-cv-text" data-viina-replay-day>
          {day}
        </span>
        <span className="font-mono text-micro text-cv-text-3">
          {state.dayIndex + 1} / {state.windowDays}
        </span>
        <button
          type="button"
          onClick={stopViinaReplay}
          className="h-7 rounded-[2px] border border-cv-line px-2 font-mono text-micro text-cv-text-2 hover:text-cv-text"
        >
          {en ? "Stop" : "중지"}
        </button>
      </div>
      <p className="mt-1 font-mono text-micro text-cv-text-3">
        {en
          ? "Source data is dated by reporting day, so the order within a day is unknown."
          : "날짜 단위 자료라 하루 안의 순서는 알 수 없습니다."}
      </p>
    </div>
  );
}

export function ViinaReplayHud({ en }: { en: boolean }) {
  const state = useSyncExternalStore(subscribeViinaReplay, getViinaReplayState, getViinaReplayServerState);
  return <ViinaReplayHudView state={state} en={en} />;
}
