import { describe, expect, it } from "vitest";
import {
  FOUR_AXIS_DISCLAIMER_KO,
  FOUR_AXIS_STAGE_LABELS,
  evaluateFourAxisConvergence,
  formatFourAxisEvidence,
  fourAxisGeoCell,
  highestFourAxisStage,
  type FourAxisSignal,
} from "@/lib/fourAxisConvergence";

const NOW = Date.parse("2027-01-02T00:00:00.000Z");
const HOUR = 3_600_000;

function sig(over: Partial<FourAxisSignal> & Pick<FourAxisSignal, "id" | "axis">): FourAxisSignal {
  return {
    lat: 32.0,
    lng: 53.0,
    at: new Date(NOW - 2 * HOUR).toISOString(),
    severity: "moderate",
    sourceName: "Test Source",
    sourceUrl: "https://example.com/src",
    evidenceQuote: "quoted wording from source",
    ...over,
  };
}

describe("4축 수렴 사다리 — 단계 규칙", () => {
  it("단일 축은 조용히 지나간다 (NONE)", () => {
    const ev = evaluateFourAxisConvergence([sig({ id: "m1", axis: "market-velocity", severity: "high" })], { now: NOW });
    expect(ev.clusters).toEqual([]);
    expect(ev.silentClusterCount).toBe(1);
    expect(highestFourAxisStage(ev)).toBe("NONE");
  });

  it("같은 축 신호가 여러 건이어도 축은 1개로 센다", () => {
    const ev = evaluateFourAxisConvergence(
      [
        sig({ id: "p1", axis: "physical", severity: "high" }),
        sig({ id: "p2", axis: "physical", severity: "high", lat: 30, lng: 52 }),
        sig({ id: "n1", axis: "news-surge", severity: "moderate", lat: 31, lng: 54 }),
      ],
      { now: NOW },
    );
    // 물리 2건 + 보도 1건 = 축 2개, 그중 물리 high → ELEVATED (3축 아님)
    expect(ev.clusters).toHaveLength(1);
    expect(ev.clusters[0]!.axisCount).toBe(2);
    expect(ev.clusters[0]!.stage).toBe("ELEVATED");
    expect(ev.clusters[0]!.reason).toBe("two-axes-high-official-or-physical");
  });

  it("서로 다른 2축 + 고위험 공식·물리 신호 없음 → WATCH", () => {
    const ev = evaluateFourAxisConvergence(
      [
        sig({ id: "m1", axis: "market-velocity", severity: "moderate" }),
        sig({ id: "n1", axis: "news-surge", severity: "moderate" }),
      ],
      { now: NOW },
    );
    expect(ev.clusters[0]!.stage).toBe("WATCH");
    expect(ev.clusters[0]!.reason).toBe("two-axes");
    expect(ev.clusters[0]!.singleHighRisk).toBe(false);
  });

  it("2축 + 외교 고위험(철수) → ELEVATED", () => {
    const ev = evaluateFourAxisConvergence(
      [
        sig({ id: "d1", axis: "diplomatic", severity: "high", subtype: "embassy-evacuation" }),
        sig({ id: "n1", axis: "news-surge", severity: "moderate" }),
      ],
      { now: NOW },
    );
    expect(ev.clusters[0]!.stage).toBe("ELEVATED");
    expect(ev.clusters[0]!.reason).toBe("two-axes-high-official-or-physical");
  });

  it("3축 이상 + 외교·물리 축 포함 → IMMINENT, 근거 전체가 붙는다", () => {
    const ev = evaluateFourAxisConvergence(
      [
        sig({ id: "d1", axis: "diplomatic", severity: "high", subtype: "embassy-evacuation", at: new Date(NOW - 1 * HOUR).toISOString() }),
        sig({ id: "m1", axis: "market-velocity", severity: "high", at: new Date(NOW - 3 * HOUR).toISOString() }),
        sig({ id: "p1", axis: "physical", severity: "moderate", at: new Date(NOW - 2 * HOUR).toISOString() }),
        sig({ id: "n1", axis: "news-surge", severity: "moderate", at: new Date(NOW - 5 * HOUR).toISOString() }),
      ],
      { now: NOW },
    );
    const c = ev.clusters[0]!;
    expect(c.stage).toBe("IMMINENT");
    expect(c.reason).toBe("three-axes-with-official-or-physical");
    expect(c.axisCount).toBe(4);
    expect(c.axes).toEqual(["diplomatic", "market-velocity", "physical", "news-surge"]);
    // 근거는 최신순 + 출처·시각·인용·URL 그대로
    expect(c.evidence.map((e) => e.id)).toEqual(["d1", "p1", "m1", "n1"]);
    for (const e of c.evidence) {
      expect(e.sourceName).toBeTruthy();
      expect(e.sourceUrl).toBeTruthy();
      expect(e.evidenceQuote).toBeTruthy();
      expect(Number.isFinite(Date.parse(e.at))).toBe(true);
    }
    expect(ev.disclaimer.ko).toBe(FOUR_AXIS_DISCLAIMER_KO);
  });

  it("단일 고위험 외교 철수 신호 하나만으로도 WATCH(단일 고위험 표시)", () => {
    const ev = evaluateFourAxisConvergence(
      [sig({ id: "d1", axis: "diplomatic", severity: "high", subtype: "embassy-evacuation" })],
      { now: NOW },
    );
    expect(ev.clusters).toHaveLength(1);
    expect(ev.clusters[0]!.stage).toBe("WATCH");
    expect(ev.clusters[0]!.reason).toBe("single-high-risk");
    expect(ev.clusters[0]!.singleHighRisk).toBe(true);
    expect(ev.clusters[0]!.axisCount).toBe(1);
  });

  it("여행금지(Level 4) 단일 신호도 WATCH, 3단계 단일 신호는 NONE", () => {
    const l4 = evaluateFourAxisConvergence(
      [sig({ id: "d-l4", axis: "diplomatic", severity: "high", subtype: "level-4-travel-ban" })],
      { now: NOW },
    );
    expect(l4.clusters[0]!.stage).toBe("WATCH");
    expect(l4.clusters[0]!.singleHighRisk).toBe(true);

    const l3 = evaluateFourAxisConvergence(
      [sig({ id: "d-l3", axis: "diplomatic", severity: "moderate", subtype: "level-3-advisory" })],
      { now: NOW },
    );
    expect(l3.clusters).toEqual([]);
  });
});

describe("4축 수렴 사다리 — 시간 창·좌표 클러스터", () => {
  it("48시간 창 밖의 신호는 세지 않는다", () => {
    const signals = [
      sig({ id: "p-old", axis: "physical", severity: "high", at: new Date(NOW - 49 * HOUR).toISOString() }),
      sig({ id: "n1", axis: "news-surge", severity: "moderate" }),
    ];
    const ev = evaluateFourAxisConvergence(signals, { now: NOW });
    // 물리 신호가 창 밖이라 단일 축 → NONE
    expect(ev.clusters).toEqual([]);
    expect(ev.activeSignalCount).toBe(1);
  });

  it("떨어진 권역의 축들은 합치지 않는다 (좌표 기반)", () => {
    const ev = evaluateFourAxisConvergence(
      [
        sig({ id: "d-iran", axis: "diplomatic", severity: "high", subtype: "embassy-evacuation", lat: 32.17, lng: 54.93 }),
        sig({ id: "p-ukraine", axis: "physical", severity: "high", lat: 48.5, lng: 34.0 }),
        sig({ id: "m-taiwan", axis: "market-velocity", severity: "high", lat: 24.5, lng: 119.5 }),
      ],
      { now: NOW },
    );
    // 이란 권역: 외교 단독(고위험) → WATCH 단일 고위험
    // 우크라이나: 물리 단독 → NONE, 대만: 시장 단독 → NONE
    expect(ev.clusters).toHaveLength(1);
    expect(ev.clusters[0]!.stage).toBe("WATCH");
    expect(ev.clusters[0]!.singleHighRisk).toBe(true);
    expect(ev.clusters[0]!.evidence.map((e) => e.id)).toEqual(["d-iran"]);
  });

  it("1,500km 안의 신호는 같은 클러스터로 묶는다 (테헤란↔소하르 약 1,360km)", () => {
    const ev = evaluateFourAxisConvergence(
      [
        sig({ id: "d-iran", axis: "diplomatic", severity: "high", lat: 32.17, lng: 54.93 }),
        sig({ id: "p-sohar", axis: "physical", severity: "high", lat: 24.49, lng: 56.71 }),
        sig({ id: "n-iran", axis: "news-surge", severity: "moderate", lat: 35.7, lng: 51.4 }),
      ],
      { now: NOW },
    );
    expect(ev.clusters).toHaveLength(1);
    expect(ev.clusters[0]!.stage).toBe("IMMINENT");
    expect(ev.clusters[0]!.axisCount).toBe(3);
  });

  it("형식이 깨진 신호는 세지 않고 무시 목록에 남긴다", () => {
    const ev = evaluateFourAxisConvergence(
      [
        sig({ id: "bad-date", axis: "physical", at: "not-a-date" }),
        sig({ id: "bad-lat", axis: "physical", lat: Number.NaN }),
        sig({ id: "no-source", axis: "physical", sourceName: "" }),
        sig({ id: "ok", axis: "news-surge" }),
      ],
      { now: NOW },
    );
    expect(ev.ignoredSignals).toEqual(["bad-date", "bad-lat", "no-source"]);
    expect(ev.activeSignalCount).toBe(1);
    expect(ev.clusters).toEqual([]);
  });

  it("단계 정렬은 IMMINENT → ELEVATED → WATCH 순", () => {
    const ev = evaluateFourAxisConvergence(
      [
        // 권역 A: WATCH (2축, 고위험 없음)
        sig({ id: "a-m", axis: "market-velocity", lat: 10, lng: 10 }),
        sig({ id: "a-n", axis: "news-surge", lat: 10, lng: 10 }),
        // 권역 B: IMMINENT
        sig({ id: "b-d", axis: "diplomatic", severity: "high", lat: -30, lng: 100 }),
        sig({ id: "b-p", axis: "physical", severity: "high", lat: -30, lng: 100 }),
        sig({ id: "b-n", axis: "news-surge", lat: -30, lng: 100 }),
      ],
      { now: NOW },
    );
    expect(ev.clusters.map((c) => c.stage)).toEqual(["IMMINENT", "WATCH"]);
  });

  it("위·경도 10도 격자 칸 이름은 좌표만으로 만든다", () => {
    expect(fourAxisGeoCell(35.7, 51.4)).toBe("n30e050");
    expect(fourAxisGeoCell(-15.0, -58.0)).toBe("s20w060");
  });

  it("근거 한 줄은 출처·시각·인용을 담는다", () => {
    const line = formatFourAxisEvidence(
      sig({ id: "x", axis: "physical", sourceName: "UKMTO #283", at: "2026-12-31T22:56:00.000Z", evidenceQuote: "tanker explosion" }),
    );
    expect(line).toContain("물리적 전조");
    expect(line).toContain("UKMTO #283");
    expect(line).toContain("2026-12-31T22:56:00.000Z");
    expect(line).toContain("tanker explosion");
    expect(FOUR_AXIS_STAGE_LABELS.IMMINENT.ko).toBeTruthy();
  });
});
