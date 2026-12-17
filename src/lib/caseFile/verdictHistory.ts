import { VERDICT_LABEL } from "@/lib/caseFile/verdict";
import type {
  CaseFile,
  CaseRevisionRecord,
  EvidenceRole,
  EvidenceStrength,
  Verdict,
} from "@/lib/caseFile/types";

/**
 * 판정 이력 — `case_revisions`에 쌓인 스냅샷에서 전체 판정이 바뀐 자리만 뽑는다.
 *
 * 저장은 이미 되고 있다. 수정 한 건마다 그때의 사건 파일 전체가 `payload.caseFile`에 남는다.
 * 이 모듈은 그 스냅샷을 앞뒤로 비교할 뿐이고 새로 저장하는 값은 없다.
 * 스냅샷이 깨졌거나 판정을 못 읽는 수정 기록은 건너뛰고, 건너뛴 만큼을 `unreadable`로 밝힌다.
 */

export type VerdictStepEvidence = {
  sourceKey: string;
  role: EvidenceRole;
  strength: EvidenceStrength;
  shows: string;
};

export type VerdictStep = {
  rev: number;
  at: string;
  /** 직전 판정. 첫 기록이면 null */
  from: Verdict | null;
  to: Verdict;
  /** 이 수정에서 새로 붙은 근거 */
  addedEvidence: VerdictStepEvidence[];
  /** 이 수정에서 빠진 근거 개수 */
  removedEvidenceCount: number;
  reason: string | null;
};

export type VerdictHistory = {
  steps: VerdictStep[];
  current: Verdict | null;
  /** 첫 기록에서 처음 「확인」이 되기까지(ms). 아직이면 null */
  msToFirstConfirmed: number | null;
  /** 「확인」이었다가 다른 판정으로 내려간 횟수 */
  downgrades: number;
  /** 읽지 못해 건너뛴 수정 기록 수 */
  unreadable: number;
};

const VERDICTS: readonly Verdict[] = ["confirmed", "partial", "unconfirmed", "refuted"];

function readCaseFile(payload: unknown): Pick<CaseFile, "verdict" | "claims"> | null {
  if (!payload || typeof payload !== "object") return null;
  const cf = (payload as { caseFile?: unknown }).caseFile;
  if (!cf || typeof cf !== "object") return null;
  const verdict = (cf as { verdict?: unknown }).verdict;
  if (typeof verdict !== "string" || !VERDICTS.includes(verdict as Verdict)) return null;
  const claims = (cf as { claims?: unknown }).claims;
  return { verdict: verdict as Verdict, claims: Array.isArray(claims) ? (claims as CaseFile["claims"]) : [] };
}

function evidenceIndex(claims: CaseFile["claims"]): Map<string, VerdictStepEvidence> {
  const out = new Map<string, VerdictStepEvidence>();
  for (const c of claims) {
    for (const e of c?.evidence ?? []) {
      if (!e || typeof e.id !== "string") continue;
      out.set(e.id, { sourceKey: e.sourceKey, role: e.role, strength: e.strength, shows: e.shows });
    }
  }
  return out;
}

export function buildVerdictHistory(revisions: CaseRevisionRecord[]): VerdictHistory {
  const sorted = [...revisions].sort((a, b) => a.rev - b.rev);
  const steps: VerdictStep[] = [];
  let prev: { verdict: Verdict; evidence: Map<string, VerdictStepEvidence> } | null = null;
  // 근거 비교는 직전 수정이 아니라 직전 «단계» 기준이다. 판정이 안 바뀐 수정에서 붙은 근거가 사라지지 않게 한다.
  let lastStepEvidence: Map<string, VerdictStepEvidence> | null = null;
  let unreadable = 0;
  let firstAt: number | null = null;
  let firstConfirmedAt: number | null = null;
  let downgrades = 0;

  for (const r of sorted) {
    const snap = readCaseFile(r.payload);
    if (!snap) {
      unreadable += 1;
      continue;
    }
    const evidence = evidenceIndex(snap.claims);
    const at = Date.parse(r.at);
    if (firstAt === null && Number.isFinite(at)) firstAt = at;

    if (!prev || prev.verdict !== snap.verdict) {
      const added: VerdictStepEvidence[] = [];
      let removed = 0;
      if (lastStepEvidence) {
        for (const [id, ev] of evidence) if (!lastStepEvidence.has(id)) added.push(ev);
        for (const id of lastStepEvidence.keys()) if (!evidence.has(id)) removed += 1;
      } else {
        for (const ev of evidence.values()) added.push(ev);
      }
      steps.push({
        rev: r.rev,
        at: r.at,
        from: prev?.verdict ?? null,
        to: snap.verdict,
        addedEvidence: added,
        removedEvidenceCount: removed,
        reason: r.reason?.trim() ? r.reason.trim() : null,
      });
      lastStepEvidence = evidence;
      if (prev?.verdict === "confirmed") downgrades += 1;
      if (snap.verdict === "confirmed" && firstConfirmedAt === null && Number.isFinite(at)) firstConfirmedAt = at;
    }
    prev = { verdict: snap.verdict, evidence };
  }

  return {
    steps,
    current: prev?.verdict ?? null,
    msToFirstConfirmed:
      firstAt !== null && firstConfirmedAt !== null ? Math.max(0, firstConfirmedAt - firstAt) : null,
    downgrades,
    unreadable,
  };
}

/** 걸린 시간을 한국어 한 마디로. 1분 아래는 «1분 안», 이틀 넘으면 일 단위 */
export function formatElapsed(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "1분 안";
  if (min < 60) return `${min}분`;
  const hours = Math.floor(min / 60);
  if (hours < 48) return `${hours}시간`;
  return `${Math.floor(hours / 24)}일`;
}

export function stepTitle(step: Pick<VerdictStep, "from" | "to">): string {
  return step.from
    ? `${VERDICT_LABEL[step.from]} → ${VERDICT_LABEL[step.to]}`
    : `처음 기록: ${VERDICT_LABEL[step.to]}`;
}
