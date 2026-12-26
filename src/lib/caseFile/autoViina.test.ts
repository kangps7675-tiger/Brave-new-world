import { beforeAll, describe, expect, it } from "vitest";
import { buildAutoViinaEvidence } from "@/lib/caseFile/autoViina";
import { buildClaimTemplates } from "@/lib/caseFile/claimTemplates";
import { evidenceSourceKind } from "@/lib/caseFile/sourceKind";
import { strengthCapFor } from "@/lib/caseFile/strengthCaps";
import { computeClaimVerdict } from "@/lib/caseFile/verdict";
import type { CaseFile } from "@/lib/caseFile/types";
import { emptyIncident } from "@/lib/caseFile/types";
import { GRID_TYPES, parseGridShard } from "@/lib/ukraineEvents/grid";

beforeAll(() => {
  process.env.CASE_EVIDENCE_HMAC_SECRET = "vitest-case-evidence-hmac";
});

const bit = (name: (typeof GRID_TYPES)[number]) => 1 << GRID_TYPES.indexOf(name);

function shardWith(rows: number[][]) {
  return parseGridShard({ v: 1, month: "2026-12", types: [...GRID_TYPES], rows })!;
}

function incidentCase(over: Partial<CaseFile["incident"]> = {}): CaseFile {
  const claims = buildClaimTemplates("strike");
  return {
    id: "case1",
    article: { text: "x" },
    eventType: "strike",
    incident: {
      place: { label: "오리히우", lat: 47.57, lng: 35.78, precision: "city", source: "gazetteer" },
      occurredAt: "2026-12-10T06:00:00Z",
      occurredAtSource: "body",
      ...over,
    },
    claims,
    verdict: "unconfirmed",
    rev: 1,
  };
}

const loader = (rows: number[][]) => async (months: string[]) => ({
  shards: months.includes("2026-12") ? [shardWith(rows)] : [],
  missing: months.filter((m) => m !== "2026-12" && m !== "2026-11"),
});

describe("VIINA 근거 자동 부착", () => {
  it("VIINA는 어느 주장에서도 약 이상이 아니고 주체는 쓰지 못한다", () => {
    expect(evidenceSourceKind("viina")).toBe("viina");
    for (const kind of ["place", "time", "occurrence", "damage", "means"] as const) {
      expect(strengthCapFor("viina", kind)).toBe("weak");
    }
    expect(strengthCapFor("viina", "actor")).toBeNull();
  });

  it("반경 안에 사건이 있으면 사건 발생의 약한 뒷받침으로 붙고 판정은 일부 확인까지만 간다", async () => {
    const rows = [[10, 4757, 3578, bit("airstrike"), 3, 1]];
    const out = await buildAutoViinaEvidence(incidentCase(), loader(rows));
    expect(out.attached).toBe(true);
    if (!out.attached) return;
    const occ = out.nextCase.claims.find((c) => c.kind === "occurrence")!;
    expect(occ.evidence).toHaveLength(1);
    expect(occ.evidence[0]).toMatchObject({ sourceKey: "viina", role: "supports", strength: "weak" });
    expect(occ.evidence[0]!.shows).toContain("사건 1건");
    expect(computeClaimVerdict(occ)).toBe("partial");
    // 봉인 본문에는 집계만 있고 사건 목록은 없다
    const payload = occ.evidence[0]!.frozenPayload as { results: Record<string, unknown> };
    expect(Object.keys(payload.results)).toContain("events");
    // 사건 번호 4757이 따로 실리면 안 된다. 조회 시각에 따라 바뀌는 resultHash·proofSig(16진수) 안에 4757이 우연히 들어가는 것은
    // 사건 목록이 아니다(CI에서 가끔 실패했다) — 16진 문자에 붙지 않은 4757만 센다
    expect(JSON.stringify(payload)).not.toMatch(/(?<![0-9a-f])4757(?![0-9a-f])/i);
  });

  it("사건이 없으면 맥락으로만 붙고 판정은 확인 못함이다", async () => {
    const out = await buildAutoViinaEvidence(incidentCase(), loader([]));
    expect(out.attached).toBe(true);
    if (!out.attached) return;
    const occ = out.nextCase.claims.find((c) => c.kind === "occurrence")!;
    expect(occ.evidence[0]).toMatchObject({ role: "context" });
    expect(computeClaimVerdict(occ)).toBe("unconfirmed");
    expect(out.note).toContain("일이 없었다는 뜻은 아닙니다");
  });

  it("우크라이나 밖이거나 위치·시각이 없으면 아무것도 붙이지 않는다", async () => {
    const abroad = incidentCase({ place: { label: "테헤란", lat: 35.7, lng: 51.4, precision: "city", source: "gazetteer" } });
    expect(await buildAutoViinaEvidence(abroad, loader([]))).toEqual({ attached: false, note: null });
    const noTime = { ...incidentCase(), incident: { ...emptyIncident(), place: incidentCase().incident.place } };
    expect(await buildAutoViinaEvidence(noTime, loader([]))).toEqual({ attached: false, note: null });
  });

  it("사건 날짜의 달 파일을 못 읽으면 사건 없음으로 적지 않고 붙이지 않는다", async () => {
    const out = await buildAutoViinaEvidence(incidentCase(), async (months) => ({ shards: [], missing: months }));
    expect(out.attached).toBe(false);
    expect(out.note).toContain("붙이지 못했습니다");
  });
});
