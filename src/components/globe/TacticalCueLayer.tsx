"use client";

import { useEffect } from "react";
import { getFlashAlertState, subscribeFlashAlert } from "@/lib/flashAlert";
import { CV_SOUND_PREF_EVENT, readSoundEnabled } from "@/lib/soundPrefs";
import {
  cueForFlashAlert,
  playTacticalSoundCue,
  primeTacticalCueAudio,
  silenceTacticalCues,
} from "@/lib/audio/tacticalSoundCue";

/**
 * 등급별 전술 사운드 큐(Web Audio 합성 3종) 배선 — 머리 없는 레이어.
 *
 * 새 지정학 속보가 실제로 들어온 순간 `cueForFlashAlert`가 고른 큐 하나를 울린다.
 *  · 수렴 → 미세한 레이더 핑 · 고등급 경보 → 짧은 저음 드롭 · 그 밖의 속보 → 절제된 틱
 *  · 음소거(`cv-sound-enabled`) · 첫 진입 30초 유예 · 모바일 무음 · 랜딩 보류는
 *    재생 모듈(`tacticalSoundCue.ts`)이 그대로 지킨다.
 *  · 사용자가 음소거하면 `CV_SOUND_PREF_EVENT`를 받아 울리던 큐까지 즉시 끊는다.
 *  · 부르는 쪽은 첫 제스처에서 AudioContext를 깨워 둔다.
 *  · 상태·리렌더 0회.
 */
export function TacticalCueLayer({ enabled = true }: { enabled?: boolean }) {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return undefined;

    let lastAlertId: string | null = getFlashAlertState().banner?.id ?? null;

    const onGesture = () => primeTacticalCueAudio();
    const gestureEvents = ["pointerdown", "keydown", "touchstart"] as const;
    for (const name of gestureEvents) window.addEventListener(name, onGesture, { passive: true });

    const onSoundPref = () => {
      if (!readSoundEnabled()) silenceTacticalCues();
      else primeTacticalCueAudio();
    };
    window.addEventListener(CV_SOUND_PREF_EVENT, onSoundPref);

    const handleAlert = () => {
      const banner = getFlashAlertState().banner;
      if (!banner) return;
      if (banner.id === lastAlertId) return;
      lastAlertId = banner.id;
      const cue = cueForFlashAlert(banner);
      if (!cue) return;
      playTacticalSoundCue(cue);
    };

    const unsubscribe = subscribeFlashAlert(handleAlert);

    return () => {
      unsubscribe();
      for (const name of gestureEvents) window.removeEventListener(name, onGesture);
      window.removeEventListener(CV_SOUND_PREF_EVENT, onSoundPref);
    };
  }, [enabled]);

  return null;
}
