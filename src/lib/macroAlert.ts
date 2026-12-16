import { upcomingAnnouncements } from "@/lib/announcementCalendar";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  buildMacroCountdownRows,
  displayOutcomeLabel,
  type MacroCountdownRow,
  type MacroMarketEvent,
} from "@/lib/polymarket/macroMarkets";

/**
 * 매크로 일정 위쪽 배너를 띄울 때와 띄우지 않을 때.
 *
 * 위쪽 가운데 배너는 «지금 봐야 할 것»만 받는다. D-2 이상 남은 일정은 수신함의 매크로
 * 카운트다운 그래프가 미리 보여 주므로, 배너까지 띄우면 며칠 전부터 같은 일정이
 * 속보 자리를 덮는다. 그래서 배너는
 *  - D-0(오늘)·D-1(내일)로 다가온 일정, 또는
 *  - 그 일정에 붙은 Polymarket 시장이 직전에 받아 둔 값에서 크게 움직였을 때
 * 만 선다.
 *
 * 같은 일정·같은 방향의 급변은 한 번만 띄운다(`shown`이 기억한다).
 */

/** 이 일수 이하만 «임박»으로 본다 — D-0·D-1 */
export const MACRO_BANNER_MAX_DAYS = 1;
/** 연결된 시장의 대표 결과 확률이 이만큼(확률 포인트 0~1) 움직이면 급변으로 본다 */
export const MACRO_SPIKE_THRESHOLD = 0.05;
/** 배너 후보로 훑을 앞쪽 일정 수 */
export const MACRO_BANNER_LOOKAHEAD = 8;

export type MacroBannerTrigger = "imminent" | "spike";

export type MacroBannerMarket = {
  question: string;
  probability: number;
  change: number | null;
  url: string | null;
};

export type MacroBannerCandidate = {
  /** 같은 배너를 두 번 띄우지 않기 위한 키 */
  key: string;
  trigger: MacroBannerTrigger;
  row: MacroCountdownRow;
  /** 급변 폭(+상승 / -하락, 확률 포인트). 임박이면 null */
  move: number | null;
  title: string;
  /** 배너 둘째 줄에 세울 Polymarket 값 — 맞는 시장이 없으면 null */
  market: MacroBannerMarket | null;
};

/** D-0·D-1만 위쪽 배너를 띄운다. D-2 이상은 배너를 띄우지 않는다 */
export function isMacroBannerImminent(daysUntil: number): boolean {
  return Number.isFinite(daysUntil) && daysUntil >= 0 && daysUntil <= MACRO_BANNER_MAX_DAYS;
}

export function macroBannerTitle(
  row: MacroCountdownRow,
  trigger: MacroBannerTrigger,
  move: number | null,
  lang: LabelLanguage,
): string {
  const en = lang === "en";
  const label = row.event.label[lang];
  if (trigger === "spike") {
    const up = (move ?? 0) > 0;
    return en ? `${label} market ${up ? "jumps" : "drops"}` : `${label} 예측 시장 ${up ? "급등" : "급락"}`;
  }
  if (row.event.daysUntil <= 0) return en ? `${label} is due today` : `오늘 ${label} 발표`;
  return en ? `${label} tomorrow · D-1` : `내일 ${label} 발표 · D-1`;
}

function marketLineFor(
  row: MacroCountdownRow,
  lang: LabelLanguage,
  change: number | null,
): MacroBannerMarket | null {
  const match = row.match;
  if (!match) return null;
  const outcome = displayOutcomeLabel(match.outcome.label, lang === "en" ? "en" : "ko");
  return {
    question: `${row.event.label[lang]} · ${outcome}`,
    probability: match.outcome.probability,
    change,
    url: match.event.url,
  };
}

/**
 * 지금 띄울 배너 후보 — 순수 계산.
 *
 * `previousPrices`는 직전에 받아 둔 대표 결과의 토큰별 확률이다. 급변 폭은 이 값과
 * 이번 값의 차이로만 잰다(처음 받은 값에는 비교할 기준이 없으므로 급변으로 보지 않는다).
 * `shown`에 이미 들어 있는 키는 다시 내지 않는다.
 */
export function selectMacroBannerCandidates(input: {
  now?: Date;
  markets: readonly MacroMarketEvent[];
  previousPrices?: ReadonlyMap<string, number> | null;
  shown?: ReadonlySet<string> | null;
  lang?: LabelLanguage;
  limit?: number;
}): MacroBannerCandidate[] {
  const lang = input.lang ?? "ko";
  const upcoming = upcomingAnnouncements(input.now ?? new Date(), input.limit ?? MACRO_BANNER_LOOKAHEAD);
  const rows = buildMacroCountdownRows(upcoming, input.markets);
  const out: MacroBannerCandidate[] = [];

  for (const row of rows) {
    const match = row.match;
    let move: number | null = null;
    if (match) {
      const prev = input.previousPrices?.get(match.outcome.tokenId);
      if (typeof prev === "number" && Number.isFinite(prev)) {
        const delta = match.outcome.probability - prev;
        if (Math.abs(delta) >= MACRO_SPIKE_THRESHOLD) move = delta;
      }
    }

    if (move != null && match) {
      const key = `spike:${row.event.id}:${move > 0 ? "up" : "down"}`;
      if (!input.shown?.has(key)) {
        out.push({
          key,
          trigger: "spike",
          row,
          move,
          title: macroBannerTitle(row, "spike", move, lang),
          market: marketLineFor(row, lang, move),
        });
        continue;
      }
    }

    if (isMacroBannerImminent(row.event.daysUntil)) {
      const key = `imminent:${row.event.id}`;
      if (!input.shown?.has(key)) {
        out.push({
          key,
          trigger: "imminent",
          row,
          move: null,
          title: macroBannerTitle(row, "imminent", null, lang),
          market: marketLineFor(row, lang, null),
        });
      }
    }
  }
  return out;
}

/**
 * 다음 폴 기준이 될 확률을 `previousPrices`에 적어 둔다.
 * 일정에 붙은 대표 결과의 토큰만 적는다 — 붙지 않은 시장은 배너와 상관없다.
 */
export function rememberMacroPrices(
  prices: Map<string, number>,
  markets: readonly MacroMarketEvent[],
  now: Date = new Date(),
): void {
  const upcoming = upcomingAnnouncements(now, MACRO_BANNER_LOOKAHEAD);
  for (const row of buildMacroCountdownRows(upcoming, markets)) {
    if (row.match) prices.set(row.match.outcome.tokenId, row.match.outcome.probability);
  }
}
