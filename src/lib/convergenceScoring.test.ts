import { describe, expect, it } from "vitest";
import {
  CONVERGENCE_MIN_SAMPLE_FOR_RATE,
  CONVERGENCE_SCORE_RADIUS_KM,
  CONVERGENCE_SCORE_WINDOW_HOURS,
  buildConvergenceAccuracyPayload,
  convergenceSampleStatusFor,
  distanceToAlertKm,
  haversineKm,
  isVerifiedFollowup,
  normalizeConvergenceAccuracyLimit,
  resolveAlertGeometry,
  scoreConvergenceAlert,
  scoreConvergenceAlerts,
  summarizeConvergenceCases,
  toEpochMs,
  unavailableConvergenceAccuracy,
  type ConvergenceAlertInput,
  type FollowupEventInput,
} from "./convergenceScoring";

/**
 * 수렴 경보 72h 적중 채점 — 순수 규칙.
 *  - 0 < dt <= 72h · 600km 이내 · 1차 공식/확인(confirmed·tier1) 사건만 hit.
 *  - 72h 지났는데 없으면 miss, 아직이면 pending.
 *  - 채점 완료 10건 미만이면 hitRate null(insufficient) — 작은 표본의 비율을 말하지 않는다.
 */

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-26T12:00:00Z");

function alert(over: Partial<ConvergenceAlertInput> = {}): ConvergenceAlertInput {
  return {
    id: "fp-taiwan-strait:100",
    triggeredAt: NOW - 80 * HOUR,
    center: { lat: 24.5, lng: 119.5 },
    axes: ["항공·해상", "예측시장", "공식발표"],
    ...over,
  };
}

function event(over: Partial<FollowupEventInput> = {}): FollowupEventInput {
  return {
    id: "ev-1",
    timestamp: NOW - 70 * HOUR,
    lat: 24.5,
    lng: 119.5,
    title: "PLA exercises near Taiwan Strait",
    sourceTier: 1,
    verified: true,
    ...over,
  };
}

describe("시각·거리 도우미", () => {
  it("toEpochMs — ms·초·ISO·해석 불가", () => {
    expect(toEpochMs(NOW)).toBe(NOW);
    expect(toEpochMs(Math.floor(NOW / 1000))).toBe(NOW);
    expect(toEpochMs("2026-12-26T12:00:00Z")).toBe(NOW);
    expect(toEpochMs("언젠가")).toBeNull();
    expect(toEpochMs(Number.NaN)).toBeNull();
    expect(toEpochMs(null)).toBeNull();
  });

  it("haversineKm — 서울↔부산 약 325km", () => {
    const km = haversineKm(37.5665, 126.978, 35.1796, 129.0756);
    expect(km).toBeGreaterThan(315);
    expect(km).toBeLessThan(335);
  });

  it("범위 상자 안이면 거리 0, 밖이면 가장 가까운 가장자리까지의 거리", () => {
    const geometry = resolveAlertGeometry({
      bounds: { minLat: 24, maxLat: 26, minLng: 118, maxLng: 121 },
    })!;
    expect(geometry.center).toEqual({ lat: 25, lng: 119.5 });
    expect(distanceToAlertKm(geometry, 25, 119)).toBe(0);
    expect(distanceToAlertKm(geometry, 27, 119)).toBeCloseTo(haversineKm(27, 119, 26, 119), 5);
  });

  it("중심도 범위도 없으면 null(집계에서 뺀다)", () => {
    expect(resolveAlertGeometry({})).toBeNull();
    expect(resolveAlertGeometry({ center: { lat: 999, lng: 0 } })).toBeNull();
  });
});

describe("사건 자격", () => {
  it("sourceTier 1 · verified · confirmed 만 자격 있다", () => {
    expect(isVerifiedFollowup({ sourceTier: 1 })).toBe(true);
    expect(isVerifiedFollowup({ sourceTier: "tier1" })).toBe(true);
    expect(isVerifiedFollowup({ verified: "confirmed" })).toBe(true);
    expect(isVerifiedFollowup({ verified: true })).toBe(true);
    expect(isVerifiedFollowup({ confirmed: true })).toBe(true);
    expect(isVerifiedFollowup({ sourceTier: 2 })).toBe(false);
    expect(isVerifiedFollowup({ sourceTier: 3, verified: false })).toBe(false);
    expect(isVerifiedFollowup({})).toBe(false);
  });
});

describe("경보 하나 채점", () => {
  it("72h 안·600km 안의 Tier 1 사건이면 hit — 가장 이른 사건을 근거로 남긴다", () => {
    const early = event({ id: "ev-early", timestamp: NOW - 78 * HOUR });
    const late = event({ id: "ev-late", timestamp: NOW - 20 * HOUR });
    const score = scoreConvergenceAlert(alert(), [late, early], NOW)!;
    expect(score.state).toBe("hit");
    expect(score.matchedEvent?.id).toBe("ev-early");
    expect(score.matchedEvent?.distanceKm).toBe(0);
    expect(score.windowHours).toBe(CONVERGENCE_SCORE_WINDOW_HOURS);
    expect(score.radiusKm).toBe(CONVERGENCE_SCORE_RADIUS_KM);
  });

  it("경보보다 먼저 난 사건(dt <= 0)은 쓰지 않는다", () => {
    const before = event({ timestamp: NOW - 82 * HOUR });
    const score = scoreConvergenceAlert(alert(), [before], NOW)!;
    expect(score.state).toBe("miss");
    expect(score.matchedEvent).toBeNull();
  });

  it("72h 가 지나 난 사건은 쓰지 않는다 → miss", () => {
    const tooLate = event({ timestamp: NOW - 80 * HOUR + 72 * HOUR + 1000 });
    const score = scoreConvergenceAlert(alert(), [tooLate], NOW)!;
    expect(score.state).toBe("miss");
  });

  it("600km 밖 사건은 hit 가 아니다 → pending (아직 창 안)", () => {
    const triggeredAt = NOW - 10 * HOUR;
    const far = event({ timestamp: NOW - 5 * HOUR, lat: 35.0, lng: 119.5 }); // ~1,167km 북쪽
    const score = scoreConvergenceAlert(alert({ triggeredAt }), [far], NOW)!;
    expect(score.state).toBe("pending");
    expect(score.matchedEvent).toBeNull();
  });

  it("검증되지 않은 보도(Tier 3·미확인)는 가까워도 hit 가 아니다", () => {
    const unverified = event({ sourceTier: 3, verified: false, confirmed: false });
    const score = scoreConvergenceAlert(alert(), [unverified], NOW)!;
    expect(score.state).toBe("miss");
  });

  it("confirmed·tier1 문자열도 자격이 있다", () => {
    expect(
      scoreConvergenceAlert(alert(), [event({ sourceTier: null, verified: "confirmed" })], NOW)!.state,
    ).toBe("hit");
    expect(
      scoreConvergenceAlert(alert(), [event({ sourceTier: "tier1", verified: null })], NOW)!.state,
    ).toBe("hit");
  });

  it("72h 가 지나지 않았고 사건도 없으면 pending", () => {
    const score = scoreConvergenceAlert(alert({ triggeredAt: NOW - 30 * HOUR }), [], NOW)!;
    expect(score.state).toBe("pending");
    expect(score.elapsedHours).toBe(30);
  });

  it("정확히 72h 가 지난 시점에는 miss", () => {
    const triggeredAt = NOW - 72 * HOUR;
    expect(scoreConvergenceAlert(alert({ triggeredAt }), [], NOW)!.state).toBe("miss");
    expect(scoreConvergenceAlert(alert({ triggeredAt: NOW - 72 * HOUR + 1 }), [], NOW)!.state).toBe("pending");
  });

  it("범위 상자 안에 든 사건은 중심에서 멀어도 hit (경보 범위 기준)", () => {
    const score = scoreConvergenceAlert(
      alert({ center: undefined, bounds: { minLat: 24, maxLat: 26, minLng: 118, maxLng: 121 }, triggeredAt: NOW - 80 * HOUR }),
      [event({ lat: 25.9, lng: 120.9, timestamp: NOW - 70 * HOUR })],
      NOW,
    )!;
    expect(score.state).toBe("hit");
    expect(score.matchedEvent?.distanceKm).toBe(0);
  });

  it("좌표·시각이 깨진 경보는 null (0으로 뭉개지 않는다)", () => {
    expect(scoreConvergenceAlert(alert({ center: null, bounds: null }), [], NOW)).toBeNull();
    expect(scoreConvergenceAlert(alert({ triggeredAt: "언젠가" }), [], NOW)).toBeNull();
  });

  it("반경·창 옵션을 바꿀 수 있다", () => {
    const ev = event({ lat: 30, lng: 119.5 }); // ~611km
    expect(scoreConvergenceAlert(alert(), [ev], NOW)!.state).toBe("miss");
    expect(scoreConvergenceAlert(alert(), [ev], NOW, { radiusKm: 800 })!.state).toBe("hit");
  });
});

describe("정직한 집계", () => {
  function cases(hits: number, misses: number, pending = 0) {
    const out = [];
    for (let i = 0; i < hits; i += 1) {
      out.push(scoreConvergenceAlert(alert({ id: `h${i}` }), [event({ id: `e${i}` })], NOW)!);
    }
    for (let i = 0; i < misses; i += 1) {
      out.push(scoreConvergenceAlert(alert({ id: `m${i}` }), [], NOW)!);
    }
    for (let i = 0; i < pending; i += 1) {
      out.push(scoreConvergenceAlert(alert({ id: `p${i}`, triggeredAt: NOW - 5 * HOUR }), [], NOW)!);
    }
    return out;
  }

  it("표본 10건 미만이면 insufficient · hitRate null · hitInterval null", () => {
    const summary = summarizeConvergenceCases(cases(6, 3, 2));
    expect(summary.totalEvaluated).toBe(11);
    expect(summary.hits).toBe(6);
    expect(summary.misses).toBe(3);
    expect(summary.pending).toBe(2);
    expect(summary.resolved).toBe(9);
    expect(summary.hitRate).toBeNull();
    expect(summary.hitInterval).toBeNull();
    expect(summary.sampleStatus).toBe("insufficient");
    expect(summary.minSampleForRate).toBe(CONVERGENCE_MIN_SAMPLE_FOR_RATE);
  });

  it("10~29건은 building — hitRate 와 95% Wilson 구간을 함께 낸다", () => {
    const summary = summarizeConvergenceCases(cases(8, 2, 1));
    expect(summary.resolved).toBe(10);
    expect(summary.sampleStatus).toBe("building");
    expect(summary.hitRate).toBeCloseTo(0.8, 4);
    expect(summary.hitInterval).not.toBeNull();
    expect(summary.hitInterval![0]).toBeLessThan(0.8);
    expect(summary.hitInterval![1]).toBeGreaterThan(0.8);
    // pending 은 분모에 넣지 않는다 — 8/10 이지 8/11 이 아니다
    expect(summary.totalEvaluated).toBe(11);
  });

  it("30건 이상은 ready", () => {
    const summary = summarizeConvergenceCases(cases(20, 10));
    expect(summary.sampleStatus).toBe("ready");
    expect(summary.hitRate).toBeCloseTo(20 / 30, 4);
  });

  it("샘플 상태 경계", () => {
    expect(convergenceSampleStatusFor(0)).toBe("insufficient");
    expect(convergenceSampleStatusFor(9)).toBe("insufficient");
    expect(convergenceSampleStatusFor(10)).toBe("building");
    expect(convergenceSampleStatusFor(29)).toBe("building");
    expect(convergenceSampleStatusFor(30)).toBe("ready");
  });

  it("scoreConvergenceAlerts — 최신 경보 순으로 정렬하고 요약을 붙인다", () => {
    const a1 = alert({ id: "old", triggeredAt: NOW - 90 * HOUR });
    const a2 = alert({ id: "new", triggeredAt: NOW - 10 * HOUR });
    const { cases: scored, summary } = scoreConvergenceAlerts([a1, a2], [], NOW);
    expect(scored.map((c) => c.id)).toEqual(["new", "old"]);
    expect(scored[0]!.state).toBe("pending");
    expect(scored[1]!.state).toBe("miss");
    expect(summary.totalEvaluated).toBe(2);
    expect(summary.hitRate).toBeNull();
  });
});

describe("응답 모델", () => {
  it("기록 0건이면 collecting · hitRate null (지어내지 않는다)", () => {
    const payload = buildConvergenceAccuracyPayload({
      alertsRecorded: 0,
      cases: [],
      eventsConsidered: 0,
      officialEvents: 0,
      newsEvents: 0,
      now: NOW,
    });
    expect(payload.ok).toBe(true);
    expect(payload.status).toBe("collecting");
    expect(payload.summary.totalEvaluated).toBe(0);
    expect(payload.summary.hitRate).toBeNull();
    expect(payload.summary.sampleStatus).toBe("insufficient");
    expect(payload.recent).toEqual([]);
  });

  it("기록이 있으면 live · recent 는 limit 로 자른다", () => {
    const list = Array.from({ length: 5 }, (_, i) =>
      scoreConvergenceAlert(alert({ id: `a${i}`, triggeredAt: NOW - (90 - i) * HOUR }), [], NOW)!,
    );
    const payload = buildConvergenceAccuracyPayload({
      alertsRecorded: 5,
      cases: list,
      eventsConsidered: 7,
      officialEvents: 3,
      newsEvents: 4,
      now: NOW,
      limit: 2,
    });
    expect(payload.status).toBe("live");
    expect(payload.recent).toHaveLength(2);
    expect(payload.sources).toMatchObject({ alertsRecorded: 5, eventsConsidered: 7, officialEvents: 3, newsEvents: 4 });
    expect(payload.windowHours).toBe(72);
    expect(payload.radiusKm).toBe(600);
  });

  it("limit 정규화 · unavailable 본문", () => {
    expect(normalizeConvergenceAccuracyLimit(null)).toBe(20);
    expect(normalizeConvergenceAccuracyLimit("3")).toBe(3);
    expect(normalizeConvergenceAccuracyLimit(999)).toBe(50);
    expect(normalizeConvergenceAccuracyLimit("abc")).toBe(20);

    const payload = unavailableConvergenceAccuracy(NOW);
    expect(payload.ok).toBe(false);
    expect(payload.status).toBe("unavailable");
    expect(payload.summary.hitRate).toBeNull();
    expect(payload.recent).toEqual([]);
  });
});
