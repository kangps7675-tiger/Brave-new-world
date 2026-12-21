/**
 * Flash 경보가 어느 소리를 내야 하는가 — 지정학·거시경제·폭락·급등.
 *
 * 소리를 내는 곳이 둘(`arrivalWatch`가 속보를 세운 직후, `FlashAlertOverlay`가 그리는 순간)이라
 * 고르는 규칙은 여기 한 자리에 둔다. 소리 재생기를 가져오지 않아 테스트에서 그대로 부를 수 있다.
 */

import type { AlertSoundFamily } from "@/lib/alertVoice";
import { isMajorMacroTitle } from "@/lib/bannerSeverity";
import type { FlashAlert } from "@/lib/flashAlert";

/**
 * 거시 속보 가운데 «떨어졌다»를 말하는 제목 — 폭락음으로 간다.
 * 비행기 추락(«plane crash»)이 섞이지 않도록 거시 속보(`isMajorMacroTitle`)로 이미 걸러진 제목에만 쓴다.
 */
const CRASH_TITLE_RE =
  /\b(?:crash\w*|plung\w*|tumbl\w*|sell[\s-]?off|circuit[\s-]?breakers?|trading\s?(?:halted|suspended)|black\s?(?:monday|friday|thursday)|bank\s?run|default\w*|collapse\w*)\b|폭락|급락|서킷\s?브레이커|사이드카|거래\s?정지|매매\s?정지|플래시\s?크래시|뱅크런|디폴트|채무\s?불이행|붕괴/i;

export type AlertSoundInput = Pick<FlashAlert, "kind" | "title" | "category" | "macro" | "marketSurge"> & {
  physicalAnomaly?: unknown;
};

export function alertSoundFamily(alert: AlertSoundInput): AlertSoundFamily {
  if (alert.kind === "surge") return "surge";
  if (alert.kind === "drop") return "crash";
  // 증시 장 시작·장 마감은 거시 일정 소식이다 — 거시 «차-칭»을 쓴다(모바일은 Flash를 안 세우므로 소리도 없다)
  if (alert.kind === "market_session") return "macro";
  // 물리 신호 속보(전력망·BGP 포함)는 지정학 속보와 같은 터미널 경보음으로 울린다 —
  // 실물시장 «급등음»이 물리 이상에 붙으면 방향을 잘못 읽힌다.
  if (alert.physicalAnomaly) return "geo";
  if (alert.kind === "market_surge") {
    return (alert.marketSurge?.changePercent ?? 0) < 0 ? "crash" : "surge";
  }
  const title = alert.title ?? "";
  const macroTitle = isMajorMacroTitle(title);
  // 거시 일정(발표 당일·전날)은 결과가 아니라 예고다 — 딩동
  if (alert.macro?.trigger === "imminent") return "schedule";
  if ((alert.macro || macroTitle) && CRASH_TITLE_RE.test(title)) return "crash";
  if (alert.macro || macroTitle) return "macro";
  if (alert.category === "capex" || alert.category === "filing" || alert.category === "rule") return "macro";
  return "geo";
}
