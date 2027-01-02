import { describe, expect, it } from "vitest";
import { flashpointBoxes, flashpointKeywords } from "./convergenceAlertReport";
import {
  CONVERGENCE_CAPTURE_MAX_GAP_MS,
  CONVERGENCE_MIN_SAMPLE_FOR_RATE,
  CONVERGENCE_SCORE_CENTER_RADIUS_KM,
  CONVERGENCE_SCORE_RADIUS_KM,
  CONVERGENCE_SCORE_WINDOW_HOURS,
  buildConvergenceAccuracyPayload,
  captureCoversWindow,
  convergenceSampleStatusFor,
  distanceToAlertKm,
  eventMatchesAlertTopic,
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
 *  - 0 < dt <= 72h · 경보 권역(상자) 안 · 1차 공식/확인(confirmed·tier1) 사건만 hit. 상자 밖 여유는 0km(v2).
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
  it("72h 안·권역 안(중심점만 아는 기록은 150km 안)의 Tier 1 사건이면 hit — 가장 이른 사건을 근거로 남긴다", () => {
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

  it("권역에서 먼 사건은 hit 가 아니다 → pending (아직 창 안)", () => {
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

  it("상자 밖 여유·창 옵션을 바꿀 수 있다", () => {
    const boxed = alert({
      center: undefined,
      bounds: { minLat: 24, maxLat: 26, minLng: 118, maxLng: 121 },
    });
    const ev = event({ lat: 27.0, lng: 119.5 }); // 상자 북쪽 가장자리에서 약 111km 밖
    expect(scoreConvergenceAlert(boxed, [ev], NOW)!.state).toBe("miss");
    expect(scoreConvergenceAlert(boxed, [ev], NOW, { radiusKm: 150 })!.state).toBe("hit");
    // 중심점만 아는 옛 기록은 150km 안만 인정한다
    const near = event({ lat: 25.7, lng: 119.5 }); // 중심에서 약 133km
    const far = event({ lat: 26.5, lng: 119.5 }); // 중심에서 약 222km
    expect(scoreConvergenceAlert(alert(), [near], NOW)!.state).toBe("hit");
    expect(scoreConvergenceAlert(alert(), [far], NOW)!.state).toBe("miss");
    expect(scoreConvergenceAlert(alert(), [far], NOW, { centerRadiusKm: 300 })!.state).toBe("hit");
    expect(CONVERGENCE_SCORE_CENTER_RADIUS_KM).toBe(150);
  });
});

/**
 * 규칙 v2 회귀 — 공개 적중률 API에서 나온 오탐 두 건을 같은 모양으로 박아 둔다.
 * 실제 기록의 사건 좌표는 보지 못했다. 보고된 거리(372km·479km)가 나오는 좌표로 다시 만들었다.
 */
describe("규칙 v2 — 권역 밖 사건은 가까워도 적중이 아니다", () => {
  const CASPIAN = "fp-central-asia-caspian";
  const RED_SEA = "fp-red-sea-bab-el-mandeb";

  function zoneAlert(flashpointId: string, over: Partial<ConvergenceAlertInput> = {}): ConvergenceAlertInput {
    const boxes = flashpointBoxes(flashpointId);
    return {
      id: `${flashpointId}:1`,
      flashpointId,
      triggeredAt: NOW - 80 * HOUR,
      center: undefined,
      bounds: boxes[0] ?? null,
      boxes,
      keywords: flashpointKeywords(flashpointId),
      axes: ["항공·해상", "예측시장", "공식발표"],
      ...over,
    };
  }

  it("중앙아시아·카스피해 경보 ↔ 상자 북쪽 끝에서 약 372km 밖 이란 공습은 적중이 아니다", () => {
    const natanzArea = event({
      id: "news:iran-strike",
      timestamp: NOW - 70 * HOUR,
      lat: 32.65,
      lng: 51.7,
      title: "Israel strikes Natanz nuclear site in Iran",
      sourceTier: 1,
      verified: true,
      topicText: "Israel strikes Natanz nuclear site in Iran",
    });
    const geometry = resolveAlertGeometry(zoneAlert(CASPIAN))!;
    expect(distanceToAlertKm(geometry, 32.65, 51.7)).toBeGreaterThan(370);
    expect(distanceToAlertKm(geometry, 32.65, 51.7)).toBeLessThan(375);
    const score = scoreConvergenceAlert(zoneAlert(CASPIAN), [natanzArea], NOW)!;
    expect(score.state).toBe("miss");
    expect(score.matchedEvent).toBeNull();
  });

  it("홍해·바브엘만데브 경보 ↔ 상자 북동쪽 약 478km 밖 사건은 적중이 아니다(공식 좌표 사건도 마찬가지)", () => {
    const farGulf = event({
      id: "ukmto:gulf-kidnap",
      timestamp: NOW - 70 * HOUR,
      lat: 24.0,
      lng: 49.2,
      title: "Hijack · Persian Gulf",
      sourceTier: 1,
      verified: true,
    });
    const geometry = resolveAlertGeometry(zoneAlert(RED_SEA))!;
    const km = distanceToAlertKm(geometry, 24.0, 49.2);
    expect(km).toBeGreaterThan(470);
    expect(km).toBeLessThan(490);
    expect(scoreConvergenceAlert(zoneAlert(RED_SEA), [farGulf], NOW)!.state).toBe("miss");
  });

  it("같은 상자 안이어도 주제(화약고 키워드)가 다른 뉴스는 적중이 아니다 — 카스피 상자 안의 이란 북부", () => {
    const tabriz = event({
      id: "news:tabriz",
      timestamp: NOW - 70 * HOUR,
      lat: 38.08,
      lng: 46.29,
      title: "Israel strikes Tabriz military site in Iran",
      topicText: "Israel strikes Tabriz military site in Iran",
    });
    const geometry = resolveAlertGeometry(zoneAlert(CASPIAN))!;
    expect(distanceToAlertKm(geometry, 38.08, 46.29)).toBe(0);
    expect(scoreConvergenceAlert(zoneAlert(CASPIAN), [tabriz], NOW)!.state).toBe("miss");
  });

  it("상자 안에서 키워드가 걸리는 확인 사건은 적중이다 — 규칙이 전부 막는 것은 아니다", () => {
    const aktau = event({
      id: "news:aktau",
      timestamp: NOW - 70 * HOUR,
      lat: 43.65,
      lng: 51.2,
      title: "Drone strike hits oil terminal near Aktau, Kazakhstan",
      topicText: "Drone strike hits oil terminal near Aktau, Kazakhstan",
    });
    const score = scoreConvergenceAlert(zoneAlert(CASPIAN), [aktau], NOW)!;
    expect(score.state).toBe("hit");
    expect(score.matchedEvent).toMatchObject({ id: "news:aktau", distanceKm: 0 });
  });

  it("공식 좌표 사건(UKMTO)은 상자 안이면 키워드 없이도 적중이다", () => {
    const official = event({
      id: "ukmto:red-sea",
      timestamp: NOW - 70 * HOUR,
      lat: 13.1,
      lng: 42.8,
      title: "Attack · Bab el-Mandeb",
    });
    expect(scoreConvergenceAlert(zoneAlert(RED_SEA), [official], NOW)!.state).toBe("hit");
  });

  it("상자가 둘인 화약고는 어느 상자 안이든 안이다", () => {
    const boxes = flashpointBoxes("fp-sahel");
    expect(boxes.length).toBeGreaterThanOrEqual(2);
    const second = boxes[1]!;
    const lat = (second.minLat + second.maxLat) / 2;
    const lng = (second.minLng + second.maxLng) / 2;
    const inSecond = event({ id: "ukmto:sahel-2", timestamp: NOW - 70 * HOUR, lat, lng, title: "Attack · Sahel" });
    // 첫 상자만 아는 옛 방식이었다면 이 사건은 상자 밖이다
    const firstOnly = zoneAlert("fp-sahel", { boxes: [boxes[0]!] });
    expect(scoreConvergenceAlert(firstOnly, [inSecond], NOW)!.state).toBe("miss");
    expect(scoreConvergenceAlert(zoneAlert("fp-sahel"), [inSecond], NOW)!.state).toBe("hit");
  });

  it("주제 조건 — 글이 있는 사건은 키워드가 걸려야 하고, 경보에 키워드가 없으면 통과시키지 않는다", () => {
    const kw = ["aktau", "caspian"];
    expect(eventMatchesAlertTopic({ topicText: null }, kw)).toBe(true);
    expect(eventMatchesAlertTopic({}, undefined)).toBe(true);
    expect(eventMatchesAlertTopic({ topicText: "Strike near Aktau port" }, kw)).toBe(true);
    expect(eventMatchesAlertTopic({ topicText: "Strike near Tehran" }, kw)).toBe(false);
    expect(eventMatchesAlertTopic({ topicText: "Strike near Aktau port" }, [])).toBe(false);
    expect(eventMatchesAlertTopic({ topicText: "Strike near Aktau port" }, undefined)).toBe(false);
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
    expect(payload.radiusKm).toBe(CONVERGENCE_SCORE_RADIUS_KM);
    expect(CONVERGENCE_SCORE_RADIUS_KM).toBe(0);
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

describe("사건 종류 — 실제 타격이 있으면 그것을 근거로, 없으면 무력 시위를 근거로", () => {
  it("무력 시위만 있어도 적중이고 종류가 show-of-force 로 남는다", () => {
    const drill = event({ id: "news:drill", kind: "show-of-force", title: "PLA conducts large drills near Taiwan Strait" });
    const score = scoreConvergenceAlert(alert(), [drill], NOW)!;
    expect(score.state).toBe("hit");
    expect(score.matchedEvent).toMatchObject({ id: "news:drill", kind: "show-of-force" });
  });

  it("실제 타격이 더 늦어도 그것을 근거로 남긴다", () => {
    const drill = event({ id: "news:drill", kind: "show-of-force", timestamp: NOW - 78 * HOUR });
    const strike = event({ id: "ukmto:strike", kind: "kinetic", timestamp: NOW - 40 * HOUR });
    const score = scoreConvergenceAlert(alert(), [drill, strike], NOW)!;
    expect(score.matchedEvent).toMatchObject({ id: "ukmto:strike", kind: "kinetic" });
  });

  it("종류를 안 적은 사건은 kinetic 으로 본다", () => {
    const score = scoreConvergenceAlert(alert(), [event()], NOW)!;
    expect(score.matchedEvent?.kind).toBe("kinetic");
  });

  it("요약이 적중을 종류별로 나눠 센다", () => {
    const a = scoreConvergenceAlert(alert({ id: "a" }), [event({ kind: "kinetic" })], NOW)!;
    const b = scoreConvergenceAlert(alert({ id: "b" }), [event({ kind: "show-of-force" })], NOW)!;
    const c = scoreConvergenceAlert(alert({ id: "c" }), [event({ kind: "show-of-force" })], NOW)!;
    const summary = summarizeConvergenceCases([a, b, c]);
    expect(summary).toMatchObject({ hits: 3, hitsKinetic: 1, hitsShowOfForce: 2 });
  });
});

describe("72시간이 지난 뒤 미적중 확정 유예", () => {
  it("유예 안에는 pending, 유예가 지나야 miss", () => {
    const grace = 90 * 60_000;
    const triggeredAt = NOW - 72 * HOUR - 30 * 60_000; // 창이 끝난 지 30분
    expect(scoreConvergenceAlert(alert({ triggeredAt }), [], NOW)!.state).toBe("miss");
    expect(scoreConvergenceAlert(alert({ triggeredAt }), [], NOW, { missGraceMs: grace })!.state).toBe("pending");
    expect(scoreConvergenceAlert(alert({ triggeredAt: NOW - 72 * HOUR - grace }), [], NOW, { missGraceMs: grace })!.state).toBe("miss");
  });

  it("유예 중이어도 사건이 잡히면 hit", () => {
    const triggeredAt = NOW - 72 * HOUR - 30 * 60_000;
    const late = event({ timestamp: triggeredAt + 71 * HOUR });
    expect(scoreConvergenceAlert(alert({ triggeredAt }), [late], NOW, { missGraceMs: 90 * 60_000 })!.state).toBe("hit");
  });
});

describe("미채점(unscored)은 적중률의 분자·분모에 넣지 않는다", () => {
  it("요약이 unscored 를 따로 세고 resolved 에서 뺀다", () => {
    const hit = scoreConvergenceAlert(alert({ id: "h" }), [event()], NOW)!;
    const miss = scoreConvergenceAlert(alert({ id: "m" }), [], NOW)!;
    const unscored = { ...scoreConvergenceAlert(alert({ id: "u" }), [], NOW)!, state: "unscored" as const };
    const summary = summarizeConvergenceCases([hit, miss, unscored]);
    expect(summary).toMatchObject({ totalEvaluated: 3, hits: 1, misses: 1, unscored: 1, pending: 0, resolved: 2 });
  });
});

describe("사건 수집이 경보 창을 덮었는가", () => {
  const M = 60_000;
  const T0 = Date.parse("2026-12-20T00:00:00Z");
  const runs = Array.from({ length: 1000 }, (_, i) => T0 + i * 10 * M); // 10분마다
  const NOW2 = T0 + 30 * HOUR;

  it("수집이 끊김 없이 이어졌으면 덮는다", () => {
    expect(captureCoversWindow(runs, T0 + HOUR, T0 + 10 * HOUR, NOW2)).toBe(true);
  });

  it("수집이 경보보다 늦게 시작했거나 기록이 없으면 덮지 못한다", () => {
    expect(captureCoversWindow(runs, T0 - 5 * HOUR, T0 + 10 * HOUR, NOW2)).toBe(false);
    expect(captureCoversWindow([], T0, T0 + HOUR, NOW2)).toBe(false);
  });

  it("창 안에 수집 공백(90분 초과)이 있으면 덮지 못한다", () => {
    const gapped = runs.filter((r) => r < T0 + 5 * HOUR || r > T0 + 8 * HOUR);
    expect(captureCoversWindow(gapped, T0 + HOUR, T0 + 10 * HOUR, NOW2)).toBe(false);
    // 공백이 유예(90분) 안이면 이어진 것으로 본다
    // 5시간 직전 실행(−10분)과 다음 실행(+70분) 사이 80분
    const short = runs.filter((r) => r < T0 + 5 * HOUR || r > T0 + 5 * HOUR + 60 * M);
    expect(captureCoversWindow(short, T0 + HOUR, T0 + 10 * HOUR, NOW2)).toBe(true);
    expect(CONVERGENCE_CAPTURE_MAX_GAP_MS).toBe(90 * M);
  });

  it("막 울린 경보는 확인할 구간이 없어 어긋난 것도 없다 — 단 수집이 먼저 시작돼 있어야 한다", () => {
    const start = T0 + 20 * HOUR;
    expect(captureCoversWindow(runs, start, start + 72 * HOUR, start + 30 * M)).toBe(true);
    const lateRuns = runs.filter((r) => r > start + 3 * HOUR);
    expect(captureCoversWindow(lateRuns, start, start + 72 * HOUR, start + 30 * M)).toBe(false);
  });

  it("창이 끝난 뒤의 최근 구간은 마지막 수집이 오기 전이라 확인하지 않는다", () => {
    const start = T0 + 10 * HOUR;
    const end = start + 72 * HOUR;
    // 창 끝 20분 뒤 — 끝 직전 구간은 아직 확인 대상이 아니다
    const upToEnd = runs.filter((r) => r <= end);
    expect(captureCoversWindow(upToEnd, start, end, end + 20 * M)).toBe(true);
  });
});
