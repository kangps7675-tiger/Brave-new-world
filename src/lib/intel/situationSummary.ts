/**
 * 상황 요약 바와 「지난 확인 이후 변화」의 계산.
 *
 * 요약 바는 세계 전체를 숫자 하나로 줄이지 않는다. 대신 이미 쓰는 2축 등급의
 * 확전 계단별로 사건이 몇 건인지, 지난 확인 이후 새로 「확인」이 된 사건이 몇 건인지,
 * 자료를 언제 받았는지를 나란히 놓는다.
 *
 * 순수 함수만 둔다.
 */

import type { EscalationKind, EscalationLevel } from "@/lib/intel/escalationAssessment";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import type { WarningChange } from "@/lib/intel/theaterWarnings";
import type { NewsTheater } from "@/lib/news/types";

export type SituationCase = {
  id: string;
  title: string;
  at: number;
  verdict: FlashVerdict;
  kind: EscalationKind;
  level: EscalationLevel;
};

export type SituationBucket = "diplomatic" | "local" | "infrastructure" | "nuclear";

export const SITUATION_BUCKETS: readonly SituationBucket[] = ["diplomatic", "local", "infrastructure", "nuclear"];

export type SituationSummary = {
  counts: Record<SituationBucket, number>;
  total: number;
  /** 지난 확인 이후 「확인」 상태인 새 사건. 첫 방문이면 null */
  newlyConfirmed: number | null;
};

export function situationBucket(c: Pick<SituationCase, "kind" | "level">): SituationBucket {
  if (c.kind === "nuclear") return "nuclear";
  return c.level === 3 ? "infrastructure" : c.level === 2 ? "local" : "diplomatic";
}

export function summarizeSituations(
  cases: readonly SituationCase[],
  baseline: number | null,
  previousVerdicts: Readonly<Record<string, FlashVerdict>> | null = null,
): SituationSummary {
  const counts: Record<SituationBucket, number> = { diplomatic: 0, local: 0, infrastructure: 0, nuclear: 0 };
  for (const c of cases) counts[situationBucket(c)] += 1;
  let newlyConfirmed: number | null = null;
  if (baseline !== null) {
    newlyConfirmed = cases.filter((c) => {
      if (c.verdict !== "confirmed") return false;
      if (Number.isFinite(c.at) && c.at > baseline) return true;
      // 예전부터 있던 사건이 지난 확인 뒤에 「확인」으로 올라온 경우도 센다
      const before = previousVerdicts?.[c.id];
      return before !== undefined && before !== "confirmed";
    }).length;
  }
  return { counts, total: cases.length, newlyConfirmed };
}

/* ── 지난 확인 이후 변화 ───────────────────────────────────────── */

export type VerdictChange = { id: string; title: string; from: FlashVerdict; to: FlashVerdict };

/** 지난번에 본 판정과 지금 판정이 다른 사건 */
export function verdictChangesSince(
  previous: Readonly<Record<string, FlashVerdict>> | null,
  rows: readonly Pick<SituationCase, "id" | "title" | "verdict">[],
): VerdictChange[] {
  if (!previous) return [];
  const out: VerdictChange[] = [];
  for (const row of rows) {
    const before = previous[row.id];
    if (before === undefined || before === row.verdict) continue;
    out.push({ id: row.id, title: row.title, from: before, to: row.verdict });
  }
  return out;
}

export type TheaterChangeSince = { theater: NewsTheater; change: WarningChange };

/** 지난 확인 이후 계단이 바뀐 전장 — 전장마다 가장 최근 변화 한 줄 */
export function theaterChangesSince(
  rows: readonly { theater: NewsTheater; log: readonly WarningChange[] }[],
  baseline: number | null,
): TheaterChangeSince[] {
  if (baseline === null) return [];
  const out: TheaterChangeSince[] = [];
  for (const row of rows) {
    const latest = row.log.find((c) => c.at > baseline);
    if (latest) out.push({ theater: row.theater, change: latest });
  }
  return out;
}

/* ── 판정 스냅숏 저장 ─────────────────────────────────────────── */

export const VERDICT_SNAPSHOT_KEY = "straitdesk-verdict-snapshot-v1";
/** 저장할 사건 수 상한 — 기기 저장소를 오래 차지하지 않게 */
export const VERDICT_SNAPSHOT_LIMIT = 120;

const VERDICTS = new Set<FlashVerdict>(["confirmed", "likely", "solo", "nodata"]);

export function readVerdictSnapshot(storage: Pick<Storage, "getItem"> | null): Record<string, FlashVerdict> | null {
  try {
    const raw = storage?.getItem(VERDICT_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const out: Record<string, FlashVerdict> = {};
    for (const [id, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string" && VERDICTS.has(v as FlashVerdict)) out[id] = v as FlashVerdict;
    }
    return out;
  } catch {
    return null;
  }
}

export function writeVerdictSnapshot(
  storage: Pick<Storage, "setItem"> | null,
  rows: readonly Pick<SituationCase, "id" | "verdict" | "at">[],
): void {
  try {
    const newest = [...rows].sort((a, b) => b.at - a.at).slice(0, VERDICT_SNAPSHOT_LIMIT);
    const out: Record<string, FlashVerdict> = {};
    for (const row of newest) out[row.id] = row.verdict;
    storage?.setItem(VERDICT_SNAPSHOT_KEY, JSON.stringify(out));
  } catch {
    /* 저장 못 해도 이번 화면은 그대로 쓴다 */
  }
}
