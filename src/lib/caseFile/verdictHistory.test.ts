import { describe, expect, it } from "vitest";
import { buildVerdictHistory, formatElapsed, stepTitle } from "@/lib/caseFile/verdictHistory";
import type { CaseRevisionRecord, Verdict } from "@/lib/caseFile/types";

function ev(id: string, strength: "strong" | "medium" | "weak" = "medium", role: "supports" | "contradicts" | "context" = "supports") {
  return { id, sourceKey: `src-${id}`, role, strength, shows: `shows ${id}`, limits: "", capturedAt: "", frozenPayload: null, commercialUse: "ok" };
}

function rev(n: number, at: string, verdict: Verdict, ids: string[], reason?: string): CaseRevisionRecord {
  return {
    caseId: "c1",
    rev: n,
    at,
    op: n === 1 ? "create" : "add_evidence",
    reason,
    payload: { caseFile: { verdict, claims: [{ id: "k", evidence: ids.map((i) => ev(i)) }] } },
  };
}

describe("buildVerdictHistory", () => {
  it("판정이 바뀐 자리만 남기고 그때 붙은 근거를 적는다", () => {
    const h = buildVerdictHistory([
      rev(1, "2026-12-01T00:00:00Z", "unconfirmed", []),
      rev(2, "2026-12-01T01:00:00Z", "unconfirmed", ["a"]),
      rev(3, "2026-12-01T03:00:00Z", "partial", ["a", "b"]),
      rev(4, "2026-12-02T00:00:00Z", "confirmed", ["a", "b", "c"]),
    ]);
    expect(h.steps.map((s) => s.to)).toEqual(["unconfirmed", "partial", "confirmed"]);
    expect(h.steps[1].from).toBe("unconfirmed");
    // 2번 수정은 판정이 안 바뀌었으므로 근거 a는 3번 단계에 함께 잡힌다
    expect(h.steps[1].addedEvidence.map((e) => e.sourceKey)).toEqual(["src-a", "src-b"]);
    expect(h.steps[2].addedEvidence.map((e) => e.sourceKey)).toEqual(["src-c"]);
    expect(h.current).toBe("confirmed");
    expect(h.msToFirstConfirmed).toBe(24 * 3600_000);
    expect(h.downgrades).toBe(0);
  });

  it("확인에서 내려간 횟수를 세고, 확인이 안 된 사건은 걸린 시간을 비운다", () => {
    const down = buildVerdictHistory([
      rev(1, "2026-12-01T00:00:00Z", "confirmed", ["a"]),
      rev(2, "2026-12-03T00:00:00Z", "refuted", ["a", "x"], "반박 근거"),
    ]);
    expect(down.downgrades).toBe(1);
    expect(down.steps[1].reason).toBe("반박 근거");
    const none = buildVerdictHistory([rev(1, "2026-12-01T00:00:00Z", "partial", ["a"])]);
    expect(none.msToFirstConfirmed).toBeNull();
  });

  it("빠진 근거 수를 센다", () => {
    const h = buildVerdictHistory([
      rev(1, "2026-12-01T00:00:00Z", "confirmed", ["a", "b"]),
      rev(2, "2026-12-01T02:00:00Z", "partial", ["a"]),
    ]);
    expect(h.steps[1].removedEvidenceCount).toBe(1);
  });

  it("읽을 수 없는 기록은 건너뛰고 개수를 밝힌다. 판정을 지어내지 않는다", () => {
    const bad: CaseRevisionRecord = { caseId: "c1", rev: 2, at: "2026-12-01T01:00:00Z", op: "update_claim", payload: { foo: 1 } };
    const h = buildVerdictHistory([rev(1, "2026-12-01T00:00:00Z", "partial", []), bad]);
    expect(h.unreadable).toBe(1);
    expect(h.steps).toHaveLength(1);
    expect(buildVerdictHistory([bad]).current).toBeNull();
  });

  it("rev가 뒤섞여 와도 순서대로 비교한다", () => {
    const h = buildVerdictHistory([
      rev(2, "2026-12-01T02:00:00Z", "confirmed", ["a"]),
      rev(1, "2026-12-01T00:00:00Z", "unconfirmed", []),
    ]);
    expect(h.steps.map((s) => s.rev)).toEqual([1, 2]);
  });
});

describe("표시 보조", () => {
  it("걸린 시간", () => {
    expect(formatElapsed(10_000)).toBe("1분 안");
    expect(formatElapsed(90 * 60_000)).toBe("1시간");
    expect(formatElapsed(72 * 3600_000)).toBe("3일");
  });
  it("단계 제목", () => {
    expect(stepTitle({ from: null, to: "partial" })).toBe("처음 기록: 일부 확인");
    expect(stepTitle({ from: "partial", to: "confirmed" })).toBe("일부 확인 → 확인");
  });
});
