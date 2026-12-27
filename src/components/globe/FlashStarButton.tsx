"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { ensurePushSubscription } from "@/lib/pushClient";
import {
  emptyFlashStarState,
  getFlashStarState,
  saveFlashStarState,
  subscribeFlashStars,
  syncStarOff,
  syncStarOn,
  toggleFlashStar,
  type StarSyncOutcome,
} from "@/lib/flashStars";

const SERVER_STATE = emptyFlashStarState("serverside0000000");

/**
 * 속보 카드의 별 단추. 별표를 달고 알림을 허용하면, 그 속보가 유력이나 확인으로 올라갈 때
 * 창을 닫아 둬도 푸시가 간다. 알림을 허용하지 않으면 별표만 이 브라우저에 남는다.
 */
export function FlashStarButton({
  id,
  title,
  url,
  en,
}: {
  id: string;
  title: string;
  url?: string | null;
  en: boolean;
}) {
  const state = useSyncExternalStore(subscribeFlashStars, getFlashStarState, () => SERVER_STATE);
  const on = state.items.some((star) => star.id === id);
  const [note, setNote] = useState<StarSyncOutcome | null>(null);

  const onClick = useCallback(async () => {
    const current = getFlashStarState();
    const result = toggleFlashStar(current, { id, title, url }, Date.now());
    if (result.changed === "limit") {
      setNote("limit");
      return;
    }
    saveFlashStarState(result.state);
    if (result.changed === "removed") {
      setNote(null);
      void syncStarOff(result.state, id);
      return;
    }
    const star = result.state.items[0]!;
    setNote(await syncStarOn(result.state, star, en ? "en" : "ko", () => ensurePushSubscription({ lang: en ? "en" : "ko", requestIfNeeded: true })));
  }, [id, title, url, en]);

  const label = on
    ? en ? "Remove star" : "별표 해제"
    : en ? "Star · notify me if the badge moves up" : "별표 · 판정이 올라가면 알림";
  const hint =
    note === "limit"
      ? en ? "10 stars max" : "별표는 열 개까지"
      : on && note === "local"
        ? en ? "Notifications off" : "알림 꺼짐"
        : null;

  return (
    <span className="flex items-start gap-1 pr-1 pt-2.5">
      {hint ? <span className="font-mono text-micro leading-5 text-cv-termMuted">{hint}</span> : null}
      <button
        type="button"
        onClick={() => void onClick()}
        aria-pressed={on}
        aria-label={label}
        title={label}
        data-flash-star={on ? "on" : "off"}
        data-flash-star-sync={on ? (note ?? "pending") : undefined}
        className={`flex h-5 w-5 items-center justify-center border font-mono text-micro leading-none transition-colors ${
          on ? "border-cv-amber/70 text-cv-amberText" : "border-cv-line text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-amberText"
        }`}
      >
        <span aria-hidden>{on ? "★" : "☆"}</span>
      </button>
    </span>
  );
}
