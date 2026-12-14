import { describe, expect, it } from "vitest";
import {
  appendLeadRecord,
  buildLeadRecord,
  LEAD_RECORD_MAX,
  parseLeadRecords,
  summarizeLeadRecords,
  type LeadRecord,
} from "@/lib/polymarket/leadRecord";
import type { PolymarketEvidencePayload } from "@/lib/polymarket/types";

const NOW = Date.parse("2026-12-15T03:00:00Z");

function evidence(samples: { at: string; source: string }[], total = samples.length): PolymarketEvidencePayload {
  return { ok: true, press: { match: "exact", samples, total, windowHours: 48 } } as unknown as PolymarketEvidencePayload;
}

const base = { marketId: "m1", question: "q?", spikeAt: NOW, delta: 0.042 };

describe("시차 기록", () => {
  it("보도가 먼저면 앞선 분을 적는다", () => {
    const row = buildLeadRecord({ ...base, evidence: evidence([{ at: "2026-12-15T02:40:00Z", source: "Reuters" }]) });
    expect(row.kind).toBe("news-first");
    expect(row.gapMinutes).toBe(20);
    expect(row.deltaPp).toBe(4.2);
  });

  it("보도 0건을 확인했으면 확률이 먼저로 적는다", () => {
    expect(buildLeadRecord({ ...base, evidence: evidence([], 0) }).kind).toBe("market-first");
  });

  it("응답이 없으면 판단 못 함이다", () => {
    const row = buildLeadRecord({ ...base, evidence: null });
    expect(row.kind).toBe("unknown");
    expect(row.gapMinutes).toBeNull();
  });

  it("시각을 못 읽는 보도는 분을 지어내지 않는다", () => {
    const row = buildLeadRecord({ ...base, evidence: evidence([{ at: "??", source: "X" }]) });
    expect(row.kind).toBe("unknown");
    expect(row.gapMinutes).toBeNull();
  });

  it("같은 id는 한 번만 쌓고 100건을 넘기지 않는다", () => {
    const row = buildLeadRecord({ ...base, evidence: null });
    expect(appendLeadRecord([row], row)).toHaveLength(1);
    let list: LeadRecord[] = [];
    for (let i = 0; i < LEAD_RECORD_MAX + 5; i += 1) list = appendLeadRecord(list, { ...row, id: `m:${i}` });
    expect(list).toHaveLength(LEAD_RECORD_MAX);
  });

  it("깨진 저장값은 빈 목록이다", () => {
    expect(parseLeadRecords("{x")).toEqual([]);
    expect(parseLeadRecords(JSON.stringify([{ id: 1 }]))).toEqual([]);
  });

  it("요약은 앞선 분의 중앙값을 낸다", () => {
    const mk = (gap: number, i: number): LeadRecord => ({ ...buildLeadRecord({ ...base, evidence: null }), id: `a${i}`, kind: "news-first", gapMinutes: gap });
    const s = summarizeLeadRecords([mk(10, 1), mk(30, 2), mk(50, 3)]);
    expect(s.medianGapMinutes).toBe(30);
    expect(summarizeLeadRecords([]).medianGapMinutes).toBeNull();
  });
});
