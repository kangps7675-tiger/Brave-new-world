import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildDailyResult, dailyResultFootnote, kstDayOf, kstDayRange } from "./dailyResult";
import type { VerdictAccuracyRecord } from "./verdictAccuracy";

const DAY = "2026-12-26";
// KST 2026-12-26 12:00 = UTC 03:00
const noonSec = Date.parse("2026-12-26T03:00:00Z") / 1000;

function rec(over: Partial<VerdictAccuracyRecord>): VerdictAccuracyRecord {
  return {
    id: Math.random().toString(36),
    clusterId: "c",
    algoVersion: "v3",
    verdict: "likely",
    independentCount: 2,
    sources: [],
    title: "t",
    link: null,
    theater: null,
    firstSeenAt: noonSec,
    recordedAt: new Date(noonSec * 1000).toISOString(),
    outcome: null,
    outcomeReason: null,
    observedVerdict: null,
    observedAt: null,
    evaluatedAt: null,
    ...over,
  };
}

describe("한국 날짜 하루", () => {
  it("KST 자정 경계를 맞춘다", () => {
    expect(kstDayOf(Date.parse("2026-12-25T15:00:00Z"))).toBe("2026-12-26");
    expect(kstDayOf(Date.parse("2026-12-25T14:59:59Z"))).toBe("2026-12-25");
    expect(kstDayRange("2026-12-26")).toEqual([Date.parse("2026-12-25T15:00:00Z"), Date.parse("2026-12-26T15:00:00Z")]);
    expect(kstDayRange("2026-13")).toBeNull();
  });
});

describe("하루 결과 집계", () => {
  it("그날 기록과 그날 채점만 센다", () => {
    const records = [
      rec({ verdict: "confirmed" }),
      rec({ verdict: "likely" }),
      rec({ firstSeenAt: noonSec - 2 * 86_400 }),
      rec({ firstSeenAt: noonSec - 2 * 86_400, outcome: "held", evaluatedAt: new Date(noonSec * 1000).toISOString() }),
      rec({ firstSeenAt: noonSec - 2 * 86_400, outcome: "retracted", evaluatedAt: new Date(noonSec * 1000).toISOString() }),
      rec({ firstSeenAt: noonSec - 3 * 86_400, outcome: "upgraded", evaluatedAt: new Date((noonSec - 86_400 * 2) * 1000).toISOString() }),
    ];
    const r = buildDailyResult(records, DAY)!;
    expect(r.recorded).toBe(2);
    expect(r.recordedConfirmed).toBe(1);
    expect(r.recordedLikely).toBe(1);
    expect(r.scored).toBe(2);
    expect(r.held).toBe(1);
    expect(r.retracted).toBe(1);
    expect(r.upgraded).toBe(0);
  });

  it("누적 채점이 5건 미만이면 비율을 내지 않는다", () => {
    const records = [rec({ outcome: "held", evaluatedAt: new Date(noonSec * 1000).toISOString() })];
    const r = buildDailyResult(records, DAY)!;
    expect(r.cumulativeHitRate).toBeNull();
    expect(dailyResultFootnote(r, false)).toContain("표본이 적습니다");
  });

  it("5건 이상이면 구간과 함께 적는다", () => {
    const records = Array.from({ length: 6 }, () =>
      rec({ outcome: "held", evaluatedAt: new Date(noonSec * 1000).toISOString() }),
    );
    const r = buildDailyResult(records, DAY)!;
    expect(r.cumulativeHitRate).toBe(1);
    expect(dailyResultFootnote(r, false)).toMatch(/95% 구간 \d+%~\d+%/);
  });

  it("날짜 형식이 틀리면 null", () => {
    expect(buildDailyResult([], "어제")).toBeNull();
  });
});

describe("배선", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  it("이미지 라우트는 숫자를 쿼리로 받지 않고 서버에서 읽는다", () => {
    const src = read("src/app/api/og/daily-result/route.tsx");
    expect(src).toContain("loadDailyResult");
    expect(src).not.toMatch(/searchParams\.get\("(n|held|retracted|r)"\)/);
    expect(src).toContain("보도가 사실이라는 뜻이 아닙니다");
  });
  it("적중률 블록에서 카드로 이어진다", () => {
    expect(read("src/components/globe/PipelineHealthStrip.tsx")).toContain("data-daily-result-link");
  });
});
