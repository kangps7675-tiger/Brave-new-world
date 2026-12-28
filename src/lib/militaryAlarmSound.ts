/**
 * 초긴급 지정학 Flash 군용 비상경보 — 4초 모스 전보음 `FLASH`와 동시에 겹쳐 울리는 비상 사이렌.
 * 일반 지정학 Flash는 모스만 울리고, 이 소리는 초긴급 지정학 속보에서만 울린다
 * (판정 `lib/criticalMilitaryAlarm`, 전역 30분 쿨다운 `lib/militaryAlarmCooldown`).
 *
 * 음원 파일: `public/sounds/military-alarm.mp3`
 *  - "Military Alarm & Noise" by qubodup — https://freesound.org/people/qubodup/sounds/184357/
 *  - CC0 1.0 / US Government Public Domain — https://creativecommons.org/publicdomain/zero/1.0/
 *  - 미 정부 기관 녹음이라 퍼블릭 도메인이고 CC0으로 올라와 있다. 업로더는
 *    "This sound is cc0/public domain but I highly recommend that you include a link to this page
 *     when using it"라고 적어 페이지 링크 표기를 권고한다 — 「출처 ▸」 모달과
 *    `public/sounds/ATTRIBUTION.md`에 출처·링크를 남긴다.
 *  - 원본 프리뷰 8.0초(48kHz 스테레오)에서 앞 4.0초만 쓰고 끝 1초를 페이드아웃해
 *    모노 44.1kHz 112kbps로 다듬었다. 모스 «FLASH» 길이(4초)에 맞춘 길이다.
 *
 * 규칙
 *  - 앱 음소거(`cv-sound-enabled`)를 따른다. 소리가 꺼져 있으면 조용히 false.
 *  - `Audio`가 없는 환경(SSR·노드 테스트)에서는 던지지 않고 false.
 *  - 브라우저가 `play()`를 막아도(autoplay 정책) 조용히 넘어간다 — 화면 표시는 그대로다.
 *  - 4초 경보가 겹쳐 울리지 않게 한 번에 하나만 — 울리는 중에 다시 부르면 false.
 */

import { readSoundEnabled } from "@/lib/soundPrefs";
import { isLandingSoundSuspended } from "@/lib/landingSoundGate";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";

/** 공개 경로 — `public/sounds/military-alarm.mp3` */
export const MILITARY_ALARM_SRC = "/sounds/military-alarm.mp3";

/**
 * 모스 경보음(지정학 `geo`, 마스터 0.24)과 겹쳐도 둘 다 또렷하게 들리는 볼륨.
 * 0.35~0.45 안에서 고른다.
 */
export const MILITARY_ALARM_VOLUME = 0.4;

/** 다듬어 둔 음원 길이 — 「울리는 중」 상태를 끝내는 기준 */
export const MILITARY_ALARM_MS = 4_000;

type MilitaryAlarmAudio = {
  volume: number;
  preload?: string;
  currentTime?: number;
  play: () => Promise<void> | void;
  addEventListener?: (type: string, listener: () => void) => void;
};

let cached: MilitaryAlarmAudio | null = null;
let active: MilitaryAlarmAudio | null = null;
let playing = false;

function alarmAudioCtor(): (new (src?: string) => unknown) | null {
  // `Audio`는 브라우저 전역 — 노드·SSR에는 없다. typeof로 안전하게 본다.
  return typeof Audio === "function" ? Audio : null;
}

function finish(audio: MilitaryAlarmAudio): void {
  if (active === audio) {
    active = null;
    playing = false;
  }
}

function createAlarmAudio(): MilitaryAlarmAudio | null {
  const Ctor = alarmAudioCtor();
  if (!Ctor) return null;
  try {
    const audio = new Ctor(MILITARY_ALARM_SRC) as MilitaryAlarmAudio;
    audio.volume = MILITARY_ALARM_VOLUME;
    audio.preload = "auto";
    audio.addEventListener?.("ended", () => finish(audio));
    audio.addEventListener?.("error", () => finish(audio));
    return audio;
  } catch {
    return null;
  }
}

/**
 * 첫 사용자 동작에서 음원을 미리 받아 둔다 — 경보 순간의 네트워크 지연으로
 * 모스와 사이렌이 어긋나지 않게. 브라우저 밖에서는 조용히 지나간다.
 */
export function preloadMilitaryAlarm(): void {
  if (isMobileAudioBlocked()) return;
  if (cached) return;
  cached = createAlarmAudio();
}

/** 테스트·세션 초기화용 — 캐시한 오디오와 「울리는 중」 상태를 비운다 */
export function resetMilitaryAlarmSound(): void {
  cached = null;
  active = null;
  playing = false;
}

/**
 * 군용 비상경보를 한 번 울린다. 실제로 소리를 걸었으면 true.
 *
 * - 음소거·`Audio` 없음·이미 울리는 중 → false (던지지 않는다)
 * - `play()`가 거부돼도 false를 돌려주지 않고 true로 둔다 — 소리를 «걸었»고,
 *   거부는 브라우저 정책이지 오류가 아니다. 대신 다음 경보를 위해 상태는 풀어 둔다.
 */
export function playMilitaryAlarm(): boolean {
  if (isMobileAudioBlocked()) return false;
  if (isLandingSoundSuspended() || !readSoundEnabled()) return false;
  if (playing) return false;
  const audio = cached ?? createAlarmAudio();
  if (!audio) return false;
  cached = audio;
  try {
    audio.volume = MILITARY_ALARM_VOLUME;
    try {
      audio.currentTime = 0;
    } catch {
      // 메타데이터가 아직 없을 때의 시도 오류는 무시한다
    }
    active = audio;
    playing = true;
    const result = audio.play();
    if (result && typeof result.catch === "function") {
      result.catch(() => finish(audio));
    }
    return true;
  } catch {
    finish(audio);
    return false;
  }
}
