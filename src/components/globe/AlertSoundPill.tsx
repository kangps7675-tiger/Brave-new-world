"use client";

import { memo, useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { LineIcon } from "@/components/ui/LineIcon";
import { useSoundEnabled } from "@/hooks/useSoundEnabled";
import { useEntrySoundGraceState } from "@/hooks/useEntrySoundGrace";
import { setAllAlertSounds } from "@/lib/alertSoundToggle";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";

/**
 * 상단 우측 「알림음 ON/OFF」 알약 — 2026-12-29 강필성 님 지시.
 *
 * 「기본 on인데 끄고 키는 버튼 UX 확실하게. 유저가 바로 알 수 있게」
 *
 *  - 전에는 36px 아이콘 하나(`SoundMuteControl` fab)라 무슨 단추인지, 지금 켜져 있는지 알기 어려웠다.
 *    텍스트 라벨 + 상태 색 + 아이콘을 한 알약에 담아 상단 우측(시계 옆)에 늘 띄운다.
 *      · 켜짐  : 에메랄드 테두리 + 채운 벨 아이콘 + 「알림음 ON」
 *      · 유예  : 앰버 테두리 + 「알림음 ON」 + 작은 카운트다운 칩 「유예 28s」
 *      · 꺼짐  : 회색 테두리 + 사선 벨 아이콘 + 「알림음 OFF」
 *  - 클릭 1회로 전체 자동 알림음(Flash 경보음 · 장 시작/마감 벨 · 도착음 등)을 끄고 켠다
 *    (`lib/alertSoundToggle`). 모바일은 켤 수 없다(소리 100% 차단).
 *  - 첫 진입 30초 유예 동안에는 남은 초를 작게 보여 "왜 지금은 조용한지, 어디서 끄는지"를
 *    한눈에 알게 한다. 배너·모달은 띄우지 않는다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-cv-amber";

export type AlertSoundPillViewProps = {
  lang: LabelLanguage;
  /** 알림음이 켜져 있는가(마스터) */
  enabled: boolean;
  /** 첫 진입 유예 남은 초 — 0이거나 없으면 유예 아님 */
  graceSec?: number;
  /** 이 기기에서 소리를 켤 수 없는가(모바일 무음 차단) */
  locked?: boolean;
  onToggle: () => void;
};

export const AlertSoundPillView = memo(function AlertSoundPillView({
  lang,
  enabled,
  graceSec = 0,
  locked = false,
  onToggle,
}: AlertSoundPillViewProps) {
  const en = lang === "en";
  const grace = enabled && !locked && graceSec > 0;
  const label = enabled
    ? en
      ? "SOUND ON"
      : "알림음 ON"
    : en
      ? "SOUND OFF"
      : "알림음 OFF";

  const ariaLabel = locked
    ? en
      ? "Sound is off on mobile — all sound is muted on phones"
      : "모바일은 무음 — 알림음이 꺼져 있습니다"
    : grace
      ? en
        ? `Sound on — first-entry quiet grace, ${graceSec}s left. Press to mute now`
        : `알림음 켜짐 — 첫 진입 음소거 유예 ${graceSec}초 남음 · 누르면 지금 끄기`
      : enabled
        ? en
          ? "Sound on — press to mute flash alerts, market bells and chimes"
          : "알림음 켜짐 — 누르면 Flash 경보음·장 시작/마감 벨·도착음 모두 끄기"
        : en
          ? "Sound off — press to turn alerts on"
          : "알림음 꺼짐 — 누르면 알림음 켜기";

  const title = locked
    ? en
      ? "All sound is muted on phones and tablets."
      : "모바일·태블릿에서는 소리가 나지 않습니다."
    : grace
      ? en
        ? `First-entry quiet grace — alerts start sounding in ${graceSec}s. Click to mute now.`
        : `첫 진입 30초 음소거 유예 중 — ${graceSec}초 뒤부터 알림음이 울립니다. 지금 끄려면 누르세요.`
      : enabled
        ? en
          ? "Alert sound is ON — flash alert voices, market open/close bells and chimes. Click to mute all."
          : "알림음 켜짐 — Flash 경보음 · 장 시작/마감 벨 · 도착음. 누르면 전부 끕니다."
        : en
          ? "Alert sound is OFF. Click to turn flash alerts, market bells and chimes on."
          : "알림음 꺼짐 — 누르면 Flash 경보음 · 장 시작/마감 벨 · 도착음을 켭니다.";

  const stateClass = locked
    ? "border-cv-termLine bg-cv-termPanel text-cv-termMuted"
    : grace
      ? "border-amber-400/80 bg-amber-500/15 text-amber-200 hover:border-amber-300 hover:bg-amber-500/25"
      : enabled
        ? "border-emerald-400/80 bg-emerald-500/15 text-emerald-200 shadow-[0_0_14px_rgba(52,211,153,0.22)] hover:border-emerald-300 hover:bg-emerald-500/25"
        : "border-cv-termLine bg-cv-termPanel text-cv-termMuted hover:border-rose-400/60 hover:text-rose-200";

  return (
    <button
      type="button"
      data-alert-sound-pill
      data-alert-sound-on={enabled ? "1" : "0"}
      data-alert-sound-grace={grace ? "1" : "0"}
      data-alert-sound-grace-sec={grace ? String(graceSec) : undefined}
      data-alert-sound-locked={locked ? "1" : undefined}
      aria-pressed={enabled}
      aria-label={ariaLabel}
      title={title}
      disabled={locked}
      onClick={onToggle}
      className={`pointer-events-auto inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[2px] border px-2.5 font-mono text-micro font-bold leading-none tracking-[0.05em] transition motion-reduce:transition-none ${FOCUS_RING} ${stateClass} ${
        locked ? "cursor-not-allowed opacity-90" : "cursor-pointer"
      }`}
    >
      <span aria-hidden className="inline-flex items-center leading-none">
        <LineIcon name={enabled ? "bell" : "bellOff"} size={15} />
      </span>
      <span data-alert-sound-label className="whitespace-nowrap">
        {label}
      </span>
      {grace ? (
        <span
          aria-hidden
          data-alert-sound-grace-chip
          className="ml-0.5 inline-flex items-center rounded-[2px] bg-amber-400/25 px-1 py-0.5 text-micro font-semibold tabular-nums leading-none text-amber-50"
        >
          {en ? `QUIET ${graceSec}s` : `유예 ${graceSec}s`}
        </span>
      ) : null}
    </button>
  );
});

/** 화면에 붙는 알림음 알약 — 소리 선호 · 첫 진입 유예 상태를 읽어 한 번에 끄고 켠다 */
export const AlertSoundPill = memo(function AlertSoundPill({ lang }: { lang: LabelLanguage }) {
  const { soundEnabled } = useSoundEnabled();
  const { active: graceActive, remainingSec } = useEntrySoundGraceState();
  const [mobileBlocked, setMobileBlocked] = useState(false);

  useEffect(() => {
    setMobileBlocked(isMobileAudioBlocked());
  }, []);

  const enabled = soundEnabled && !mobileBlocked;
  const graceSec = enabled && graceActive ? remainingSec : 0;

  return (
    <AlertSoundPillView
      lang={lang}
      enabled={enabled}
      graceSec={graceSec}
      locked={mobileBlocked}
      onToggle={() => {
        setAllAlertSounds(!enabled);
      }}
    />
  );
});
