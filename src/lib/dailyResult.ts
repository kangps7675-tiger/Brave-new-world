import {
  VERDICT_ACCURACY_MIN_SCORED_FOR_RATE,
  summarizeVerdictAccuracy,
  type VerdictAccuracyRecord,
} from "@/lib/verdictAccuracy";

/**
 * 하루 결과 카드의 숫자. 한국 날짜(KST) 하루 동안 기록·채점된 건수만 센다.
 *
 * 「적중률」은 하루 표본이 작아 흔들리므로 하루 숫자로는 내지 않는다. 누적 적중률은 채점 완료가
 * 최소 표본(5건) 이상일 때만 같이 싣고, 못 미치면 null이다. 하루 숫자는 건수일 뿐이다.
 */

const KST_OFFSET_MS = 9 * 3_600_000;
const DAY_MS = 86_400_000;

export type DailyResult = {
  /** KST 날짜(YYYY-MM-DD) */
  day: string;
  /** 그날 처음 배지를 저장한 사건 수 */
  recorded: number;
  /** 그중 처음 배지가 확인·유력이던 수 */
  recordedConfirmed: number;
  recordedLikely: number;
  /** 그날 채점이 끝난 사건 수 */
  scored: number;
  held: number;
  upgraded: number;
  retracted: number;
  /** 누적 채점 완료 건수 */
  cumulativeScored: number;
  /** 누적 적중률. 채점 완료가 최소 표본에 못 미치면 null */
  cumulativeHitRate: number | null;
  cumulativeInterval: [number, number] | null;
};

export function kstDayOf(ms: number): string {
  return new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** YYYY-MM-DD(KST) 하루의 [시작, 끝) 유닉스 ms. 형식이 틀리면 null */
export function kstDayRange(day: string): [number, number] | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const start = Date.parse(`${day}T00:00:00Z`) - KST_OFFSET_MS;
  if (!Number.isFinite(start)) return null;
  return [start, start + DAY_MS];
}

export function buildDailyResult(records: readonly VerdictAccuracyRecord[], day: string): DailyResult | null {
  const range = kstDayRange(day);
  if (!range) return null;
  const [from, to] = range;
  let recorded = 0;
  let recordedConfirmed = 0;
  let recordedLikely = 0;
  let scored = 0;
  let held = 0;
  let upgraded = 0;
  let retracted = 0;
  for (const r of records) {
    const seenMs = r.firstSeenAt * 1000;
    if (seenMs >= from && seenMs < to) {
      recorded += 1;
      if (r.verdict === "confirmed") recordedConfirmed += 1;
      else if (r.verdict === "likely") recordedLikely += 1;
    }
    if (r.outcome && r.evaluatedAt) {
      const evalMs = Date.parse(r.evaluatedAt);
      if (Number.isFinite(evalMs) && evalMs >= from && evalMs < to) {
        scored += 1;
        if (r.outcome === "held") held += 1;
        else if (r.outcome === "upgraded") upgraded += 1;
        else if (r.outcome === "retracted") retracted += 1;
      }
    }
  }
  const total = summarizeVerdictAccuracy(records);
  const enough = total.scoredRecords >= VERDICT_ACCURACY_MIN_SCORED_FOR_RATE;
  return {
    day,
    recorded,
    recordedConfirmed,
    recordedLikely,
    scored,
    held,
    upgraded,
    retracted,
    cumulativeScored: total.scoredRecords,
    cumulativeHitRate: enough ? total.hitRate : null,
    cumulativeInterval: enough ? total.hitInterval : null,
  };
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** 카드 맨 아래 한 줄. 누적 표본이 작으면 비율 없이 건수만 적는다 */
export function dailyResultFootnote(r: DailyResult, en: boolean): string {
  if (r.cumulativeHitRate == null || !r.cumulativeInterval) {
    return en
      ? `Cumulative: ${r.cumulativeScored} scored. Too few to state a rate (needs ${VERDICT_ACCURACY_MIN_SCORED_FOR_RATE}).`
      : `누적 채점 ${r.cumulativeScored}건. 비율을 말하기엔 표본이 적습니다(${VERDICT_ACCURACY_MIN_SCORED_FOR_RATE}건 이상 필요).`;
  }
  const [lo, hi] = r.cumulativeInterval;
  return en
    ? `Cumulative: ${r.cumulativeScored} scored, held or upgraded ${pct(r.cumulativeHitRate)} (95% range ${pct(lo)}–${pct(hi)}).`
    : `누적 채점 ${r.cumulativeScored}건, 유지·상향 ${pct(r.cumulativeHitRate)}(95% 구간 ${pct(lo)}~${pct(hi)}).`;
}
