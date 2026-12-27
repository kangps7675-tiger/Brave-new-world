import type { AnnualContingency, AnnualReport, ContingencyTier } from "./types";

export type TierMove = "up" | "down" | "same" | "new";

const RANK: Record<ContingencyTier, number> = { I: 1, II: 2, III: 3 };

/** 지난해판과 올해판의 등급을 맞댄 결과. 지난해판 자료가 없으면 null */
export function tierMove(c: AnnualContingency): TierMove | null {
  if (c.prevTier === undefined) return null;
  if (c.prevTier === null) return "new";
  if (RANK[c.tier] < RANK[c.prevTier]) return "up";
  if (RANK[c.tier] > RANK[c.prevTier]) return "down";
  return "same";
}

export type TierMoveSummary = {
  up: AnnualContingency[];
  down: AnnualContingency[];
  same: number;
  fresh: AnnualContingency[];
  dropped: NonNullable<AnnualReport["previous"]>["dropped"];
};

export function summarizeTierMoves(report: AnnualReport): TierMoveSummary | null {
  if (!report.previous) return null;
  const out: TierMoveSummary = { up: [], down: [], same: 0, fresh: [], dropped: report.previous.dropped };
  for (const c of report.contingencies) {
    const m = tierMove(c);
    if (m === "up") out.up.push(c);
    else if (m === "down") out.down.push(c);
    else if (m === "new") out.fresh.push(c);
    else if (m === "same") out.same += 1;
  }
  return out;
}

/** 칸 안 이름 뒤에 붙는 표시. 같은 등급이면 비운다 */
export function moveTag(c: AnnualContingency): string {
  const m = tierMove(c);
  if (m === "new") return "신규";
  if (m === "up" || m === "down") return `${c.prevTier}→${c.tier}등급`;
  return "";
}
