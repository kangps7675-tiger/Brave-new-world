/**
 * 기업 속보 줄의 「발표 이후 변동」 — 순수 계산(React·네트워크 없음).
 *
 * 금융 속보 줄(`flashReaction.ts`)과 같은 규칙을 기업 기사 한 줄에 붙인다. 종목은 기사에 맨 처음 나온 S&P 500 종목 하나다.
 *  - 기준은 기사 시각 전에 닫힌 마지막 15분 봉 종가, 끝값은 기사 뒤에 닫힌 마지막 봉 종가다.
 *  - 기사 시각이 15분 안이면 「집계 중」, 6시간을 넘으면 보이지 않는다.
 *  - 봉이 없거나 기준 봉이 기사보다 45분 넘게 앞서면(휴장) 값을 채우지 않고 줄을 그리지 않는다.
 *  - 원인은 따지지 않는다. 같은 시간대에 다른 소식이 겹쳐도 구분하지 못한다.
 */

import { REACTION_BAR_MS, REACTION_MAX_AGE_MS, computeReactionRow } from "@/lib/flashReaction";
import type { WallHistoryPoint } from "@/lib/traderWall";

/** 한 번에 이력을 받는 종목 수 상한. 라우트 한도(60건/분)에서 월이 쓰는 몫을 빼고 남긴다 */
export const CORPORATE_REACTION_MAX_SYMBOLS = 6;

export type CorporateReaction =
  | { state: "pending" }
  | { state: "ready"; value: number; minutes: number }
  | { state: "none" };

/** 이력을 받을 가치가 있는 기사의 대표 종목만 고른다 — 15분~6시간 사이, 최신순, 종목 중복 없이 */
export function pickCorporateReactionSymbols(
  rows: readonly { pubAt: number | null; symbol: string | undefined }[],
  now: number,
  max: number = CORPORATE_REACTION_MAX_SYMBOLS,
): string[] {
  const picked: string[] = [];
  const ordered = rows
    .filter((row) => row.symbol && row.pubAt != null && Number.isFinite(row.pubAt))
    .slice()
    .sort((a, b) => (b.pubAt as number) - (a.pubAt as number));
  for (const row of ordered) {
    const age = now - (row.pubAt as number);
    if (age < REACTION_BAR_MS || age > REACTION_MAX_AGE_MS) continue;
    if (picked.includes(row.symbol as string)) continue;
    picked.push(row.symbol as string);
    if (picked.length >= max) break;
  }
  return picked;
}

export function computeCorporateReaction(
  symbol: string,
  pubAt: number | null,
  points: readonly WallHistoryPoint[] | null | undefined,
  now: number,
): CorporateReaction {
  if (pubAt == null || !Number.isFinite(pubAt) || pubAt > now) return { state: "none" };
  const age = now - pubAt;
  if (age > REACTION_MAX_AGE_MS) return { state: "none" };
  if (age < REACTION_BAR_MS) return { state: "pending" };
  const row = computeReactionRow({ symbol, kind: "pct" }, points, pubAt, now);
  if (!row) return { state: "none" };
  return { state: "ready", value: row.value, minutes: row.minutes };
}
