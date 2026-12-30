/**
 * Flash 알림 소리 — 화면 가장자리 번쩍·배너가 뜰 때 한 번 울린다.
 *
 * 종류마다 다른 소리를 쓴다(`lib/alertSoundFamily`가 고르고 `lib/alertVoice`가 만든다).
 *  - 지정학 속보(지정학 Flash): 4초 모스 전보음 «FLASH»만 재생
 *  - 초긴급 지정학 속보(`lib/criticalMilitaryAlarm` — 직접 타격·도시 함락·핵·수렴 경보·시장 급변 동반):
 *    위 모스에 군용 비상경보 `/sounds/military-alarm.mp3`를 동시에 재생 (전역 30분 쿨다운)
 *  - 거시경제·투자(매크로 결과·연결 시장 급변, 거시 큰 속보, 국책·인프라 투자, 1차 공시·FMS): 입금음 «차-칭»
 *  - 거시 일정(발표 당일·전날): 초인종 «딩동»
 *  - 폭락(폴리마켓 급락, 실물 시장 급락, 증시 거래 정지 같은 거시 속보): 뚝 떨어지는 하강음
 *  - 급등(폴리마켓 급등, 실물 시장 급등): 위로 꺾여 올라가는 두 음
 *
 * 중복 방지
 *  - 속보는 `arrivalWatch`가 Flash를 세운 직후에 같은 id로 이미 울린다. 같은 id면 여기서는 다시 울리지 않는다.
 *  - 폴리마켓 급등·급락은 `usePolymarketSpikeAlerts`가 카드마다 이미 소리를 낸다. 방금 울렸으면 건너뛴다.
 *
 * 음소거(`cv-sound-enabled`)면 조용하다. 소리는 모션 줄이기 설정과 무관하게 낼 수 있다.
 * 번쩍임·펄스만 모션을 따르고, "알림이 왔다"는 소리는 귀에 맡긴다.
 *
 * 군용 비상경보 음원 — 초긴급 지정학 Flash에서 4초 모스와 함께 `lib/militaryAlarmSound`가 울린다
 * (전역 30분 쿨다운은 `lib/militaryAlarmCooldown`이 지킨다).
 *  - "Military Alarm & Noise" by qubodup — https://freesound.org/people/qubodup/sounds/184357/
 *  - CC0 1.0 / US Government Public Domain — https://creativecommons.org/publicdomain/zero/1.0/
 *  - 업로더 권고("include a link to this page when using it")에 따라 출처·링크를 표기한다.
 *    함께 보는 곳: 「출처 ▸」 모달(`MethodologySourcesPanel.tsx`) · `public/sounds/ATTRIBUTION.md`
 */

import type { AlertSoundFamily } from "@/lib/alertVoice";
import { alertSoundFamily } from "@/lib/alertSoundFamily";
import { playArrivalVoice } from "@/lib/arrivalSound";
import type { FlashAlert } from "@/lib/flashAlert";
import { playSpikeChime, spikeChimeJustPlayed } from "@/lib/polymarket/spikeSound";
import { readSoundEnabled } from "@/lib/soundPrefs";
import { isLandingSoundSuspended } from "@/lib/landingSoundGate";
import { playConditionalAlertSound } from "@/lib/tacticalSounds";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import { isEntrySoundGraceActive } from "@/lib/entrySoundGrace";
import { isCriticalMilitaryAlarmAlert } from "@/lib/criticalMilitaryAlarm";

/**
 * 교차 조건 경보(If-This-Then-Ping) 분류 — 조건이 맞아 세운 Flash는 전용 이중 확인음으로 울린다.
 * 조건 경보를 세우는 쪽(PR #967)은 `rule`을 쓰고, 같은 자리의 다른 이름(`conditional`·`alert`)도 받는다.
 * 소리 갈래를 고르는 `alertSoundFamily`는 건드리지 않는다 — 두 PR이 같은 줄에서 부딪히지 않게.
 */
const CONDITIONAL_ALERT_CATEGORIES = new Set(["rule", "conditional", "alert"]);

export function isConditionalAlertCategory(category: unknown): boolean {
  return typeof category === "string" && CONDITIONAL_ALERT_CATEGORIES.has(category);
}

/** 이 Flash가 어떤 소리를 내야 하는가 — 테스트와 화면이 같이 보는 이름 */
export function flashAlertSoundKind(alert: FlashAlert): AlertSoundFamily {
  return alertSoundFamily(alert);
}

/** Flash 알림 소리 하나를 울린다. 실제로 소리를 걸었으면(또는 이미 울렸으면) true */
export function playFlashAlertSound(alert: FlashAlert, nowMs: number = Date.now()): boolean {
  if (isMobileAudioBlocked()) return false;
  if (isLandingSoundSuspended() || !readSoundEnabled()) return false;
  // 첫 진입 30초 사운드 유예(2026-12-29) — 테두리·배너는 그대로 뜨고 소리만 빠진다.
  // 부른 쪽(FlashAlertOverlay soundedRef)이 이미 이 id를 소비했으므로 유예가 끝나도 몰아 울리지 않는다.
  if (isEntrySoundGraceActive(nowMs)) return false;
  // 교차 조건 경보 — 4시간 규칙 쿨다운은 규칙 판정 쪽이 지키고, 여기서는 전용 확인음을 한 번 울린다
  if (isConditionalAlertCategory((alert as { category?: unknown }).category)) {
    return playConditionalAlertSound();
  }
  if (alert.kind === "surge" || alert.kind === "drop") {
    // 급변 카드가 방금 같은 소리를 냈다. 테두리에서 한 번 더 울리지 않는다
    if (spikeChimeJustPlayed(nowMs)) return true;
    return playSpikeChime(alert.kind === "drop" ? "drop" : "spike", { force: true, urgent: true });
  }
  // 지정학 속보(`geo`)는 `playArrivalVoice` 안에서 4초 모스를 울린다 — 군용 비상경보는 초긴급일 때만 함께 울린다.
  return playArrivalVoice(alertSoundFamily(alert), {
    grade: "flash",
    nowMs,
    alertId: alert.id,
    criticalMilitaryAlarm: isCriticalMilitaryAlarmAlert(alert),
  });
}
