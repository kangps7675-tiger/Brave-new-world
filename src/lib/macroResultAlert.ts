import { ANNOUNCEMENT_CALENDAR, announcementDayMs, type AnnouncementEvent } from "@/lib/announcementCalendar";
import { pushFlashAlert } from "@/lib/flashAlert";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { supportsReleaseResult, type ReleaseResultResponse } from "@/lib/macro/releaseResult";
import { buildMacroCountdownRows, type MacroMarketEvent } from "@/lib/polymarket/macroMarkets";

/**
 * 거시 일정의 결과 배너.
 *
 * 일정 배너(`macroAlert.ts`)는 «오늘 발표»까지만 알린다. 발표가 나온 뒤에는 실제 결과를 띄운다.
 * 결과는 공식 원문에서 읽은 값만 쓴다(`/api/macro-release`). 발표일(UTC)과 그 다음 날까지만 묻고,
 * 나온 결과는 한 번만 띄운다. 결과가 나왔으면 같은 일정의 «오늘 발표» 배너는 더 띄우지 않는다.
 */

const DAY_MS = 86_400_000;
/** 발표일 다음 날까지 묻는다 — FRED가 하루 늦게 채우는 날을 받는다 */
export const RESULT_WINDOW_DAYS_AFTER = 1;

export const resultShownKey = (eventId: string) => `result:${eventId}`;
export const imminentShownKey = (eventId: string) => `imminent:${eventId}`;

/** 지금 결과를 물어볼 일정 — 발표일이 오늘이거나 어제인 것 중 결과를 읽는 종류 */
export function resultTargets(now: Date, shown: ReadonlySet<string>): Array<AnnouncementEvent & { daysUntil: number }> {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const out: Array<AnnouncementEvent & { daysUntil: number }> = [];
  for (const event of ANNOUNCEMENT_CALENDAR) {
    if (!supportsReleaseResult(event.kind)) continue;
    const daysUntil = Math.round((announcementDayMs(event.date) - today) / DAY_MS);
    if (daysUntil > 0 || daysUntil < -RESULT_WINDOW_DAYS_AFTER) continue;
    if (shown.has(resultShownKey(event.id))) continue;
    out.push({ ...event, daysUntil });
  }
  return out;
}

export type ResultFetcher = (eventId: string) => Promise<ReleaseResultResponse | null>;

/**
 * 결과를 물어 나온 것만 위쪽 배너로 띄운다. 한 번에 하나만 세우고 남은 것은 다음 차례에 선다.
 * 돌려주는 값은 배너가 선 수. 결과가 이미 나온 일정은 «오늘 발표» 배너도 막는다(`shown`에 적는다).
 */
export async function checkMacroResults({
  now = new Date(),
  lang,
  markets,
  shown,
  fetchResult,
  push = pushFlashAlert,
}: {
  now?: Date;
  lang: LabelLanguage;
  markets: readonly MacroMarketEvent[];
  shown: Set<string>;
  fetchResult: ResultFetcher;
  push?: typeof pushFlashAlert;
}): Promise<number> {
  let pushed = 0;
  for (const event of resultTargets(now, shown)) {
    let response: ReleaseResultResponse | null = null;
    try {
      response = await fetchResult(event.id);
    } catch {
      response = null;
    }
    if (!response || response.status !== "out") continue;
    // 결과가 나온 일정은 «오늘 발표» 배너를 더 세우지 않는다
    shown.add(imminentShownKey(event.id));
    if (pushed > 0) continue;
    const [row] = buildMacroCountdownRows([event], markets);
    if (!row) continue;
    const { result } = response;
    const alert = push(
      {
        kind: "breaking",
        title: result.headline[lang],
        source: null,
        category: null,
        market: null,
        macro: {
          trigger: "result",
          row,
          result: { detail: result.detail[lang], source: result.source, sourceUrl: result.sourceUrl },
        },
        lat: null,
        lng: null,
      },
      now.getTime(),
    );
    if (!alert) continue;
    shown.add(resultShownKey(event.id));
    pushed += 1;
  }
  return pushed;
}
