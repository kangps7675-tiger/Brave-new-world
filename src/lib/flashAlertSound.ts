/**
 * Flash 알림 소리 — 화면 가장자리 번쩍·배너가 뜰 때 한 번 울린다.
 *
 * 종류마다 다른 소리를 쓴다.
 *  - 폴리마켓 급등·급락(`surge`·`drop`)과 실물 시장 급변(`market_surge`):
 *    급변 알림음(상승·하락 방향대로).
 *  - 속보(`breaking`) — 속보·매크로 발표·전력/BGP·공시·국책 투자:
 *    속보 도착음(탁 탁 탁 뚜-).
 *
 * 중복 방지: 속보 도착음은 `arrivalWatch`가 Flash를 세운 직후에 이미 울린다.
 * 그래서 직전에 울렸으면(`arrivalBreakingRecentlyPlayed`) 여기서는 다시 울리지 않는다 —
 * 매크로·전력·공시처럼 다른 감시자가 세운 Flash만 여기서 소리를 받는다.
 *
 * 음소거(`cv-sound-enabled`)면 조용하다. 소리는 모션 줄이기 설정과 무관하게 낼 수 있다 —
 * 번쩍임·펄스만 모션을 따르고, "알림이 왔다"는 소리는 귀에 맡긴다.
 */

import type { FlashAlert } from "@/lib/flashAlert";
import { arrivalBreakingRecentlyPlayed, playArrivalBreaking } from "@/lib/arrivalSound";
import { playSpikeChime } from "@/lib/polymarket/spikeSound";
import { readSoundEnabled } from "@/lib/soundPrefs";

/** 이 Flash가 어떤 소리를 내야 하는가 — 테스트와 화면이 같이 보는 이름 */
export function flashAlertSoundKind(alert: FlashAlert): "surge" | "drop" | "breaking" {
  if (alert.kind === "surge" || alert.kind === "drop") return alert.kind;
  if (alert.kind === "market_surge") {
    return (alert.marketSurge?.changePercent ?? 0) < 0 ? "drop" : "surge";
  }
  return "breaking";
}

/** 이 Flash가 쓰는 급변 알림음 갈래 — spikeSound는 "spike" | "drop" 둘만 안다 */
function spikeChimeKind(kind: "surge" | "drop"): "spike" | "drop" {
  return kind === "drop" ? "drop" : "spike";
}

/** Flash 알림 소리 하나를 울린다. 실제로 소리를 걸었으면(또는 이미 울렸으면) true */
export function playFlashAlertSound(alert: FlashAlert): boolean {
  if (!readSoundEnabled()) return false;
  const kind = flashAlertSoundKind(alert);
  if (kind === "surge" || kind === "drop") {
    return playSpikeChime(spikeChimeKind(kind), { force: true });
  }
  // 방금 arrivalWatch가 같은 속보로 이미 속보음을 울렸으면 겹쳐 울리지 않는다
  if (arrivalBreakingRecentlyPlayed()) return true;
  return playArrivalBreaking();
}
