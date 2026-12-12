/**
 * 우크라이나 사건 파일에 VIINA 사건 보도를 근거로 자동으로 붙인다.
 *
 * 사건 위치가 우크라이나 안이고 위치·시각이 모두 있을 때만 붙인다. 사건 발생 주장에 붙이며,
 * 반경 안에 사건이 있으면 뒷받침, 없으면 맥락이다(보도가 없다는 것은 반박이 아니다).
 * 강도 상한은 약이라 이 근거만으로는 「일부 확인」까지만 갈 수 있다(strengthCaps.ts).
 */

import {
  buildProvenEvidenceLink,
  freezeViinaEvidence,
  resolveViinaQueryFromIncident,
} from "@/lib/caseFile/serverFreeze";
import type { CaseFile } from "@/lib/caseFile/types";
import type { GridShard } from "@/lib/ukraineEvents/grid";

/** 사건 발생이 맞는지 볼 때 처음 보는 반경 */
export const AUTO_VIINA_RADIUS_KM = 10;

export type AutoViinaResult =
  | { attached: true; nextCase: CaseFile; note: string }
  | { attached: false; note: string | null };

export async function buildAutoViinaEvidence(
  caseFile: CaseFile,
  loadShards: (months: string[]) => Promise<{ shards: GridShard[]; missing: string[] }>,
): Promise<AutoViinaResult> {
  const query = resolveViinaQueryFromIncident(caseFile.incident, { radiusKm: AUTO_VIINA_RADIUS_KM });
  // 우크라이나가 아니거나 위치·시각이 없으면 조용히 건너뛴다
  if ("error" in query) return { attached: false, note: null };

  const claim = caseFile.claims.find((c) => c.kind === "occurrence");
  if (!claim) return { attached: false, note: null };

  let frozen;
  try {
    frozen = await freezeViinaEvidence(query, loadShards);
  } catch {
    return { attached: false, note: "VIINA 사건 자료를 읽다가 문제가 생겨 붙이지 않았습니다." };
  }
  if ("error" in frozen) return { attached: false, note: `VIINA 사건 자료는 붙이지 못했습니다. ${frozen.error}.` };

  const link = buildProvenEvidenceLink({
    claimKind: claim.kind,
    role: frozen.nearby.events > 0 ? "supports" : "context",
    sourceKey: "viina",
    payload: frozen.payload,
    shows: frozen.shows,
    limits: frozen.limits,
    requestedStrength: "weak",
  });
  const nextCase: CaseFile = {
    ...caseFile,
    claims: caseFile.claims.map((c) => (c.id === claim.id ? { ...c, evidence: [...c.evidence, link] } : c)),
  };
  const note =
    frozen.nearby.events > 0
      ? `VIINA가 사건 지점 ${query.radiusKm}km 안에서 보도된 사건 ${frozen.nearby.events}건을 찾아 사건 발생의 약한 근거로 붙였습니다.`
      : `VIINA에는 사건 지점 ${query.radiusKm}km 안의 보도가 없어 맥락으로만 붙였습니다. 보도가 없다는 것이 일이 없었다는 뜻은 아닙니다.`;
  return { attached: true, nextCase, note };
}
