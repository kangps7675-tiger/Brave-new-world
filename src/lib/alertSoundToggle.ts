/**
 * 「알림음 ON/OFF」 알약 하나로 전체 자동 알림음을 켜고 끈다 — 2026-12-29 강필성 님 지시.
 *
 * 「30초 유예로. 기본 on인데 끄고 키는 버튼 UX 확실하게. 유저가 바로 알 수 있게」
 *
 * 두 선호를 한 번에 쓴다.
 *  - `cv-sound-enabled`       : Flash 경보음 · 도착음 · 폴리마켓 급변/틱 · 전술 비프 · 앰비언트 등 전체 소리
 *  - `cv-market-bell-pref-v1` : 장 시작·마감 정각 벨
 *
 * 규칙
 *  - 끄기: 두 선호 모두 끄고, 울리고 있던 장 벨은 그 자리에서 끊는다(`stopMarketBell`).
 *    전체 소리 끄기는 `useSoundStream`이 `CV_SOUND_PREF_EVENT`를 받아 이미 나던 앰비언트·모스까지 끊는다.
 *  - 켜기: 두 선호 모두 켜고, 첫 진입 30초 유예를 그 자리에서 끝낸 뒤(유저가 직접 켰다)
 *    짧은 확인음을 한 번 울린다 — "켰는데 조용한" 혼동을 없앤다.
 *  - 모바일: 켜기 요청을 접는다(`isMobileAudioBlocked`) — 소리 100% 차단은 그대로다.
 *  - 장 벨 전용 토글(`MarketBellSwitch`, 3키 머리)은 그대로 둔다 — 전체 알림음과 별개인 세부 스위치다.
 */

import { readSoundEnabled, writeSoundEnabled } from "@/lib/soundPrefs";
import {
  readMarketBellEnabled,
  stopMarketBell,
  writeMarketBellEnabled,
} from "@/lib/marketBell";
import { endEntrySoundGrace } from "@/lib/entrySoundGrace";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import { playArrivalTick } from "@/lib/arrivalSound";

/** 전체 알림음(Flash + 장 벨 + 기타 자동 알림음)을 켜거나 끈다. 실제로 켜져 있게 됐으면 true */
export function setAllAlertSounds(next: boolean, nowMs: number = Date.now()): boolean {
  if (next && isMobileAudioBlocked()) {
    // 모바일은 켤 수 없다 — 저장값도 꺼짐으로 맞춘다
    writeSoundEnabled(false);
    writeMarketBellEnabled(false);
    stopMarketBell();
    return false;
  }
  if (next) endEntrySoundGrace();
  writeSoundEnabled(next);
  writeMarketBellEnabled(next);
  if (!next) {
    stopMarketBell();
    return false;
  }
  // 켤 때만 — 짧은 도착음 한 번으로 "소리가 켜졌다"를 귀로 바로 알린다(실패해도 조용히)
  playArrivalTick(nowMs);
  return true;
}

/** 지금 상태의 반대로 뒤집는다 */
export function toggleAllAlertSounds(nowMs: number = Date.now()): boolean {
  return setAllAlertSounds(!readSoundEnabled(), nowMs);
}

/** 알림음과 장 벨이 모두 켜져 있는가 — 알림음 버튼 표시용 */
export function isAllAlertSoundOn(): boolean {
  return readSoundEnabled() && readMarketBellEnabled();
}
