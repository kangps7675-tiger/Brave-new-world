/**
 * 알림 소리 깨우기 — 첫 사용자 동작에서 Web Audio(AudioContext)를 확실히 resume한다.
 *
 * 브라우저 오토플레이 정책은 사용자가 화면을 만지기 전까지 AudioContext를 suspended로
 * 막아 둔다. 그러면 Flash 알림이 떠도 소리가 조용히 건너뛰어진다.
 * 지금까지는 속보 도착음(`arrivalSound`)과 폴리마켓 급변음(`spikeSound`)이 저마다
 * pointerdown/keydown에 `{ once: true }` 리스너를 걸어 깨웠는데,
 *  - 그 첫 동작이 다른 버튼(예: 로딩 중 클릭)에 먹히면 다시 기회가 없거나,
 *  - 한쪽만 깨고 다른 쪽은 그대로 잠겨 있는 식으로 어긋났다.
 *
 * 그래서 한 자리에서 둘 다 깨운다. pointerdown·keydown·touchstart·click마다 부르고,
 * 이미 running이면 각 prime이 아무 일도 하지 않는다(값싼 확인 하나다).
 */

import { primeArrivalAudio } from "@/lib/arrivalSound";
import { primeSpikeAudio } from "@/lib/polymarket/spikeSound";
import { primeTacticalAudio } from "@/lib/tacticalSounds";

const WAKE_EVENTS = ["pointerdown", "keydown", "touchstart", "click"] as const;

/** 지금 소리 문맥을 깨운다 — 제스처 핸들러 안에서 부르면 브라우저가 resume을 허락한다 */
export function primeAllAlertAudio(): void {
  primeArrivalAudio();
  primeSpikeAudio();
  primeTacticalAudio();
}

/** 첫 사용자 동작부터 계속 소리 문맥을 깨워 둔다. 정리 함수를 돌려준다 */
export function armAlertAudioWake(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const wake = () => primeAllAlertAudio();
  for (const name of WAKE_EVENTS) window.addEventListener(name, wake, { passive: true });
  return () => {
    for (const name of WAKE_EVENTS) window.removeEventListener(name, wake);
  };
}
