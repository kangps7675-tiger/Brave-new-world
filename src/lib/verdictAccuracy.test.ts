import { describe, expect, it } from "vitest";
import type { FlashVerdictInfo } from "@/lib/news/flashVerdict";
import type { HeroBreakingItem, NewsStreamItem } from "@/lib/news/types";
import { newsClusterKey } from "@/lib/news/clusterKey";
import {
  VERDICT_ACCURACY_ALGO_VERSION,
  VERDICT_ACCURACY_MIN_SCORED_FOR_RATE,
  VERDICT_ACCURACY_MIN_VERIFY_HOURS,
  buildAccuracyClusters,
  buildVerdictAccuracyId,
  buildVerdictAccuracyPayload,
  gradeVerdictAccuracy,
  isRetractionForCluster,
  outcomeLabel,
  planVerdictAccuracy,
  summarizeVerdictAccuracy,
  unavailableVerdictAccuracy,
  verdictAccuracyCollectingText,
  verdictAccuracyHeadline,
  verdictAccuracyReasonLine,
  verdictAccuracyTheaterLine,
  wilsonInterval,
  verdictAccuracyVerdictLine,
  type AccuracyClusterObservation,
  type VerdictAccuracyRecord,
} from "./verdictAccuracy";

/**
 * 사건 배지 판정 적중률의 순수 계산 — 지어내지 않는지, 언제 채점하는지.
 *
 * 핵심 계약
 *  - 처음 본 사건은 초기 판정·시각·규칙 판·출처·제목으로 한 번만 저장한다(중복 저장 없음).
 *  - 채점 전(창 미경과·관측 없음)은 대기이고 어느 분모에도 넣지 않는다.
 *  - 같은 배지면 유지 적중, 올라가면 상향 확정, 내려가거나 철회·정정 문구가 잡히면 오보·철회다.
 *  - 기록이 없거나 채점이 최소 표본 미만이면 비율을 지어내지 않고 「실측 누적 중」으로 둔다.
 */

const T0 = Date.parse("2026-12-21T00:00:00Z");
const HOUR = 3_600_000;
const T0_SEC = Math.floor(T0 / 1000);
const TITLE = "Iran seizes tanker near Strait of Hormuz";
const CLUSTER = newsClusterKey(TITLE);

function verdictInfo(over: Partial<FlashVerdictInfo> = {}): FlashVerdictInfo {
  return {
    verdict: "likely",
    independentCount: 1,
    sources: ["Reuters"],
    partyOnly: false,
    tier1Confirmed: true,
    ...over,
  };
}

function hero(over: Partial<HeroBreakingItem> = {}): HeroBreakingItem {
  return {
    id: "news-1",
    title: TITLE,
    link: "https://example.com/news/1",
    source: "Reuters",
    publisher: "Reuters",
    pubDate: new Date(T0).toISOString(),
    theater: "middle-east",
    trustTier: 1,
    heroStatus: "confirmed",
    urgencyScore: 80,
    breakingGrade: 8,
    breakingRank: "A",
    ageMinutes: 5,
    clusterId: CLUSTER,
    verdict: verdictInfo(),
    ...over,
  };
}

function item(over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "news-2",
    title: "Iran seizes tanker near Strait of Hormuz",
    link: "https://example.com/news/2",
    source: "AP",
    publisher: "AP",
    pubDate: new Date(T0).toISOString(),
    theater: "middle-east",
    trustTier: 1,
    ...over,
  };
}

function observation(over: Partial<AccuracyClusterObservation> = {}): AccuracyClusterObservation {
  return {
    clusterId: CLUSTER,
    verdict: "likely",
    independentCount: 1,
    sources: ["Reuters"],
    title: TITLE,
    link: "https://example.com/news/1",
    theater: "middle-east",
    retraction: false,
    ...over,
  };
}

function record(over: Partial<VerdictAccuracyRecord> = {}): VerdictAccuracyRecord {
  return {
    id: buildVerdictAccuracyId(CLUSTER),
    clusterId: CLUSTER,
    algoVersion: VERDICT_ACCURACY_ALGO_VERSION,
    verdict: "likely",
    independentCount: 1,
    sources: ["Reuters"],
    title: TITLE,
    link: "https://example.com/news/1",
    theater: "middle-east",
    firstSeenAt: T0_SEC,
    recordedAt: new Date(T0).toISOString(),
    outcome: null,
    outcomeReason: null,
    observedVerdict: null,
    observedAt: null,
    evaluatedAt: null,
    ...over,
  };
}

describe("배지 관측 뽑기", () => {
  it("hero·flashHeroes의 배지와 출처·제목을 사건 열쇠로 묶고, 나머지 글은 철회 문구 대조용으로 모은다", () => {
    const payload = {
      hero: hero(),
      flashHeroes: [hero({ id: "news-3", clusterId: "other-event", verdict: verdictInfo({ verdict: "confirmed", independentCount: 2, sources: ["Reuters", "AP"] }) })],
      verified: [item(), item({ id: "news-4", title: "Unrelated headline here", summary: "Something else." })],
      stateMedia: [],
    };
    const { clusters, texts } = buildAccuracyClusters(payload);
    expect(clusters).toHaveLength(2);
    expect(clusters[0]).toMatchObject({
      clusterId: CLUSTER,
      verdict: "likely",
      independentCount: 1,
      sources: ["Reuters"],
      title: TITLE,
      link: "https://example.com/news/1",
      theater: "middle-east",
      retraction: false,
    });
    expect(clusters[1]!.verdict).toBe("confirmed");
    expect(texts).toHaveLength(4);
  });

  it("같은 사건이 hero와 flashHeroes에 겹쳐도 한 번만 센다", () => {
    const payload = { hero: hero(), flashHeroes: [hero({ id: "news-3" })], verified: [], stateMedia: [] };
    const { clusters } = buildAccuracyClusters(payload);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]!.verdict).toBe("likely");
  });

  it("배지가 없는 hero는 저장 대상으로 삼지 않는다 — 배지를 지어내지 않는다", () => {
    const payload = { hero: hero({ verdict: undefined }), flashHeroes: [], verified: [], stateMedia: [] };
    expect(buildAccuracyClusters(payload).clusters).toEqual([]);
  });

  it("같은 사건을 다루는 후속 글에 철회·부인 문구가 있으면 retraction으로 표시한다", () => {
    const payload = {
      hero: hero(),
      flashHeroes: [],
      verified: [item({ id: "news-9", title: "Iran denies report it seized tanker near Strait of Hormuz" })],
      stateMedia: [],
    };
    expect(buildAccuracyClusters(payload).clusters[0]!.retraction).toBe(true);
  });

  it("배지가 붙은 사건 자기 제목에 부인 단어가 있어도 철회로 표시하지 않는다", () => {
    const denialTitle = "Iran denies report it seized tanker near Strait of Hormuz";
    const payload = {
      hero: hero({ title: denialTitle, clusterId: newsClusterKey(denialTitle) }),
      flashHeroes: [],
      verified: [],
      stateMedia: [],
    };
    expect(buildAccuracyClusters(payload).clusters[0]!.retraction).toBe(false);
  });

  it("철회 문구가 있어도 사건 열쇠 낱말이 겹치지 않으면 철회로 보지 않는다", () => {
    expect(isRetractionForCluster(CLUSTER, "Unrelated ministry denies a report about farming")).toBe(false);
    expect(isRetractionForCluster(CLUSTER, "Iran denies report it seized tanker near Strait of Hormuz")).toBe(true);
    expect(isRetractionForCluster(CLUSTER, "Correction: tanker seizure near Strait of Hormuz was a drill")).toBe(true);
    expect(isRetractionForCluster(CLUSTER, "이란, 호르무즈 유조선 나포 보도 반박")).toBe(false);
  });

  it("당사자의 흔한 부인(denies 한 낱말)은 철회로 보지 않는다", () => {
    expect(isRetractionForCluster(CLUSTER, "Iran denies seizing tanker near Strait of Hormuz")).toBe(false);
  });

  it("러시아·우크라이나 같은 흔한 낱말만 겹치면 철회로 보지 않는다 — 2026-12-23 점검의 거짓 철회", () => {
    const cluster = newsClusterKey("Russia strikes Ukraine energy grid overnight killing civilians");
    expect(
      isRetractionForCluster(cluster, "Russia denied the report of strikes on Ukraine hospital, civilians killed elsewhere"),
    ).toBe(false);
    expect(
      isRetractionForCluster(cluster, "Correction: Ukraine strikes report about energy talks was about earlier overnight attack"),
    ).toBe(false);
  });

  it("흔한 낱말을 뺀 열쇠 낱말이 둘보다 적으면 철회로 보지 않는다", () => {
    const cluster = newsClusterKey("Russia says Ukraine attack killed civilians");
    expect(isRetractionForCluster(cluster, "Retraction: Russia says Ukraine attack killed civilians claim false")).toBe(false);
  });
});

describe("사후 채점 규칙", () => {
  it("관측이 없으면 채점하지 않는다 — 관측 없음을 적중으로 세지 않는다", () => {
    expect(
      gradeVerdictAccuracy({ verdict: "likely", firstSeenAt: T0_SEC, observation: null, now: T0 + 48 * HOUR }),
    ).toBeNull();
  });

  it("최소 창(6시간) 전에는 배지가 같아도 채점하지 않는다", () => {
    expect(
      gradeVerdictAccuracy({
        verdict: "likely",
        firstSeenAt: T0_SEC,
        observation: { verdict: "likely" },
        now: T0 + (VERDICT_ACCURACY_MIN_VERIFY_HOURS - 1) * HOUR,
      }),
    ).toBeNull();
  });

  it("창이 지난 뒤 같은 배지면 유지 적중", () => {
    expect(
      gradeVerdictAccuracy({
        verdict: "likely",
        firstSeenAt: T0_SEC,
        observation: { verdict: "likely" },
        now: T0 + VERDICT_ACCURACY_MIN_VERIFY_HOURS * HOUR,
      }),
    ).toEqual({ outcome: "held", outcomeReason: "same_verdict" });
  });

  it("배지가 올라가면 상향 확정 — 단독→유력, 유력→확인, 자료 없음→단독", () => {
    const at = T0 + 12 * HOUR;
    expect(
      gradeVerdictAccuracy({ verdict: "solo", firstSeenAt: T0_SEC, observation: { verdict: "likely" }, now: at }),
    ).toEqual({ outcome: "upgraded", outcomeReason: "verdict_upgraded" });
    expect(
      gradeVerdictAccuracy({ verdict: "likely", firstSeenAt: T0_SEC, observation: { verdict: "confirmed" }, now: at }),
    ).toEqual({ outcome: "upgraded", outcomeReason: "verdict_upgraded" });
    expect(
      gradeVerdictAccuracy({ verdict: "nodata", firstSeenAt: T0_SEC, observation: { verdict: "solo" }, now: at }),
    ).toEqual({ outcome: "upgraded", outcomeReason: "verdict_upgraded" });
  });

  it("배지가 내려가면 오보·철회(하향)", () => {
    expect(
      gradeVerdictAccuracy({
        verdict: "confirmed",
        firstSeenAt: T0_SEC,
        observation: { verdict: "solo" },
        now: T0 + 12 * HOUR,
      }),
    ).toEqual({ outcome: "retracted", outcomeReason: "verdict_downgraded" });
  });

  it("철회·정정 문구는 창을 기다리지 않고 오보·철회로 채점한다", () => {
    expect(
      gradeVerdictAccuracy({
        verdict: "confirmed",
        firstSeenAt: T0_SEC,
        observation: { verdict: "confirmed", retraction: true },
        now: T0 + 5 * 60_000,
      }),
    ).toEqual({ outcome: "retracted", outcomeReason: "retraction_text" });
  });
});

describe("저장 계획 — 초기 스냅샷과 중복 방지", () => {
  it("처음 본 사건은 초기 판정·시각·규칙 판·출처·제목으로 한 번 저장한다", () => {
    const plan = planVerdictAccuracy({ existing: [], observations: [observation()], payloadTexts: [], now: T0 });
    expect(plan.updates).toEqual([]);
    expect(plan.inserts).toHaveLength(1);
    expect(plan.inserts[0]).toMatchObject({
      id: buildVerdictAccuracyId(CLUSTER),
      clusterId: CLUSTER,
      algoVersion: VERDICT_ACCURACY_ALGO_VERSION,
      verdict: "likely",
      independentCount: 1,
      sources: ["Reuters"],
      title: TITLE,
      link: "https://example.com/news/1",
      theater: "middle-east",
      firstSeenAt: T0_SEC,
      recordedAt: new Date(T0).toISOString(),
      outcome: null,
      outcomeReason: null,
      observedVerdict: null,
      observedAt: null,
      evaluatedAt: null,
    });
  });

  it("같은 요청에 같은 사건이 두 번 들어와도 한 건만 저장한다", () => {
    const plan = planVerdictAccuracy({
      existing: [],
      observations: [observation(), observation({ verdict: "confirmed" })],
      payloadTexts: [],
      now: T0,
    });
    expect(plan.inserts).toHaveLength(1);
    expect(plan.inserts[0]!.verdict).toBe("likely");
  });

  it("이미 저장된 사건은 다시 저장하지 않는다 — 창 전에는 채점도 하지 않는다", () => {
    const plan = planVerdictAccuracy({
      existing: [record()],
      observations: [observation()],
      payloadTexts: [],
      now: T0 + 2 * HOUR,
    });
    expect(plan.inserts).toEqual([]);
    expect(plan.updates).toEqual([]);
  });

  it("창이 지나 같은 배지가 다시 보이면 유지 적중으로 한 번 채점한다", () => {
    const plan = planVerdictAccuracy({
      existing: [record()],
      observations: [observation()],
      payloadTexts: [],
      now: T0 + 8 * HOUR,
    });
    expect(plan.inserts).toEqual([]);
    expect(plan.updates).toEqual([
      {
        id: buildVerdictAccuracyId(CLUSTER),
        outcome: "held",
        outcomeReason: "same_verdict",
        observedVerdict: "likely",
        observedAt: Math.floor((T0 + 8 * HOUR) / 1000),
        evaluatedAt: new Date(T0 + 8 * HOUR).toISOString(),
      },
    ]);
  });

  it("상향·하향도 같은 자리에서 채점한다", () => {
    const up = planVerdictAccuracy({
      existing: [record({ verdict: "solo" })],
      observations: [observation({ verdict: "confirmed" })],
      payloadTexts: [],
      now: T0 + 8 * HOUR,
    });
    expect(up.updates[0]).toMatchObject({ outcome: "upgraded", outcomeReason: "verdict_upgraded", observedVerdict: "confirmed" });

    const down = planVerdictAccuracy({
      existing: [record({ verdict: "confirmed" })],
      observations: [observation({ verdict: "likely" })],
      payloadTexts: [],
      now: T0 + 8 * HOUR,
    });
    expect(down.updates[0]).toMatchObject({ outcome: "retracted", outcomeReason: "verdict_downgraded", observedVerdict: "likely" });
  });

  it("이미 채점이 끝난 기록은 다시 쓰지 않는다", () => {
    const graded = record({ outcome: "held", outcomeReason: "same_verdict", observedVerdict: "likely", observedAt: T0_SEC + 8 * 3600, evaluatedAt: new Date(T0 + 8 * HOUR).toISOString() });
    const plan = planVerdictAccuracy({
      existing: [graded],
      observations: [observation({ verdict: "confirmed" })],
      payloadTexts: ["Iran denies seizing tanker near Strait of Hormuz"],
      now: T0 + 30 * HOUR,
    });
    expect(plan.inserts).toEqual([]);
    expect(plan.updates).toEqual([]);
  });

  it("철회·반박 기사가 들어오면 같은 사건의 대기 기록을 오보·철회로 채점한다", () => {
    const plan = planVerdictAccuracy({
      existing: [record({ verdict: "confirmed" })],
      observations: [],
      payloadTexts: ["Iran denies report it seized tanker near Strait of Hormuz"],
      now: T0 + 2 * HOUR,
    });
    expect(plan.updates).toHaveLength(1);
    expect(plan.updates[0]).toMatchObject({
      outcome: "retracted",
      outcomeReason: "retraction_text",
      observedVerdict: "confirmed",
    });
  });

  it("다른 규칙 판의 기록은 섞지 않는다", () => {
    const plan = planVerdictAccuracy({
      existing: [record({ algoVersion: "v0", id: "v0:other" })],
      observations: [observation()],
      payloadTexts: [],
      now: T0,
    });
    expect(plan.inserts).toHaveLength(1);
    expect(plan.updates).toEqual([]);
  });
});

describe("저장 계획 — 열쇠가 바뀐 같은 사건", () => {
  // 속보 묶음 열쇠는 묶음의 가장 새 기사 제목으로 정해진다. 같은 사건에 새 기사가 붙으면 열쇠가 바뀐다.
  const FIRST_TITLE = "Drone attack damages two apartment buildings in Kyiv";
  const LATER_TITLE = "Russian attack damages two apartment buildings and shop in Kyiv";
  const FIRST_ID = buildVerdictAccuracyId(newsClusterKey(FIRST_TITLE));
  const firstRecord = (over: Partial<VerdictAccuracyRecord> = {}) =>
    record({ id: FIRST_ID, clusterId: newsClusterKey(FIRST_TITLE), title: FIRST_TITLE, verdict: "solo", ...over });
  const laterObs = (over: Partial<AccuracyClusterObservation> = {}) =>
    observation({ clusterId: newsClusterKey(LATER_TITLE), title: LATER_TITLE, verdict: "likely", ...over });

  it("열쇠가 바뀌어도 제목이 같은 사건이면 처음 기록으로 채점하고 새로 저장하지 않는다", () => {
    const plan = planVerdictAccuracy({
      existing: [firstRecord()],
      observations: [laterObs()],
      payloadTexts: [],
      now: T0 + 8 * HOUR,
    });
    expect(plan.inserts).toEqual([]);
    expect(plan.updates).toHaveLength(1);
    expect(plan.updates[0]).toMatchObject({
      id: FIRST_ID,
      outcome: "upgraded",
      outcomeReason: "verdict_upgraded",
      observedVerdict: "likely",
    });
  });

  it("창 전이면 같은 사건으로 붙이기만 하고 새로 저장하지도 채점하지도 않는다", () => {
    const plan = planVerdictAccuracy({
      existing: [firstRecord()],
      observations: [laterObs()],
      payloadTexts: [],
      now: T0 + 2 * HOUR,
    });
    expect(plan.inserts).toEqual([]);
    expect(plan.updates).toEqual([]);
  });

  it("제목 낱말이 겹치지 않는 다른 사건은 붙이지 않고 따로 저장한다", () => {
    const plan = planVerdictAccuracy({
      existing: [firstRecord()],
      observations: [observation()],
      payloadTexts: [],
      now: T0 + 8 * HOUR,
    });
    expect(plan.inserts).toHaveLength(1);
    expect(plan.inserts[0]!.title).toBe(TITLE);
    expect(plan.updates).toEqual([]);
  });

  it("하루 넘은 기록에는 낱말로 붙이지 않는다 — 같은 도시의 다음 공격일 수 있다", () => {
    const plan = planVerdictAccuracy({
      existing: [firstRecord()],
      observations: [laterObs()],
      payloadTexts: [],
      now: T0 + 30 * HOUR,
    });
    expect(plan.inserts).toHaveLength(1);
    expect(plan.updates).toEqual([]);
  });

  it("열쇠가 그대로인 기록이 있으면 그 기록이 먼저다", () => {
    const sameKeyRecord = record({ id: buildVerdictAccuracyId(newsClusterKey(LATER_TITLE)), clusterId: newsClusterKey(LATER_TITLE), title: LATER_TITLE, verdict: "likely" });
    const plan = planVerdictAccuracy({
      existing: [firstRecord(), sameKeyRecord],
      observations: [laterObs()],
      payloadTexts: [],
      now: T0 + 8 * HOUR,
    });
    expect(plan.inserts).toEqual([]);
    expect(plan.updates).toHaveLength(1);
    expect(plan.updates[0]).toMatchObject({ id: sameKeyRecord.id, outcome: "held" });
  });

  it("낱말로 붙인 기록은 철회 문구 대조에서 다시 채점하지 않는다", () => {
    const plan = planVerdictAccuracy({
      existing: [firstRecord()],
      observations: [laterObs()],
      payloadTexts: ["Kyiv officials retract report that drone attack damaged two apartment buildings"],
      now: T0 + 8 * HOUR,
    });
    expect(plan.updates).toHaveLength(1);
  });
});

describe("집계 — 표본이 모자라면 비율을 만들지 않는다", () => {
  const decidedRecord = (verdict: VerdictAccuracyRecord["verdict"], outcome: NonNullable<VerdictAccuracyRecord["outcome"]>, i: number) =>
    record({
      id: buildVerdictAccuracyId(`${CLUSTER}-${i}`),
      clusterId: `${CLUSTER}-${i}`,
      verdict,
      outcome,
      outcomeReason: outcome === "held" ? "same_verdict" : outcome === "upgraded" ? "verdict_upgraded" : "verdict_downgraded",
      observedVerdict: verdict,
      observedAt: T0_SEC + 8 * 3600 + i,
      evaluatedAt: new Date(T0 + 8 * HOUR + i * 1000).toISOString(),
    });

  it("기록이 0건이면 적중률은 null이고 상태는 collecting이다", () => {
    const payload = buildVerdictAccuracyPayload([], { now: T0 });
    expect(payload.ok).toBe(true);
    expect(payload.status).toBe("collecting");
    expect(payload.summary.totalRecords).toBe(0);
    expect(payload.summary.hitRate).toBeNull();
    expect(payload.summary.byVerdict.every((entry) => entry.hitRate === null && entry.total === 0)).toBe(true);
    expect(payload.recent).toEqual([]);
  });

  it("채점 완료가 최소 표본(5건) 미만이면 비율을 말하지 않고 「실측 누적 중 (N건 기록 · 채점 대기)」로 적는다", () => {
    const records = [
      decidedRecord("confirmed", "held", 1),
      decidedRecord("likely", "held", 2),
      decidedRecord("solo", "retracted", 3),
    ];
    const payload = buildVerdictAccuracyPayload(records, { now: T0 });
    expect(payload.status).toBe("live");
    expect(payload.summary.totalRecords).toBe(3);
    expect(payload.summary.scoredRecords).toBe(3);
    expect(payload.summary.hitRate).toBeNull();
    expect(payload.summary.byVerdict.every((entry) => entry.hitRate === null)).toBe(true);
    expect(verdictAccuracyHeadline(payload.summary, "ko")).toBe("실측 누적 중 (3건 기록 · 채점 대기)");
    expect(verdictAccuracyHeadline(payload.summary, "ko")).not.toContain("%");
    expect(verdictAccuracyCollectingText(0, "ko")).toBe("실측 누적 중 (0건 기록 · 채점 대기)");
    expect(verdictAccuracyCollectingText(7, "ko")).toBe("실측 누적 중 (7건 기록 · 채점 대기)");
  });

  it("최소 표본을 넘으면 적중(유지+상향)을 채점 완료로 나눈다 — 오보·철회는 숨기지 않는다", () => {
    const records = [
      decidedRecord("confirmed", "held", 1),
      decidedRecord("confirmed", "held", 2),
      decidedRecord("confirmed", "upgraded", 3),
      decidedRecord("likely", "retracted", 4),
      decidedRecord("likely", "held", 5),
      record({ id: "pending-1", clusterId: "pending-1" }),
    ];
    const summary = summarizeVerdictAccuracy(records);
    expect(summary.totalRecords).toBe(6);
    expect(summary.scoredRecords).toBe(5);
    expect(summary.pendingRecords).toBe(1);
    expect(summary.held).toBe(3);
    expect(summary.upgraded).toBe(1);
    expect(summary.retracted).toBe(1);
    expect(summary.hitRate).toBeCloseTo(4 / 5, 10);

    const confirmed = summary.byVerdict.find((entry) => entry.verdict === "confirmed")!;
    expect(confirmed).toMatchObject({ total: 3, decided: 3, held: 2, upgraded: 1, retracted: 0, pending: 0 });
    // 판정별로도 채점 5건 미만이면 비율을 표시하지 않는다
    expect(confirmed.hitRate).toBeNull();

    const likely = summary.byVerdict.find((entry) => entry.verdict === "likely")!;
    expect(likely).toMatchObject({ total: 3, decided: 2, held: 1, upgraded: 0, retracted: 1, pending: 1 });
    expect(likely.hitRate).toBeNull();

    const headline = verdictAccuracyHeadline(summary, "ko");
    expect(headline).toBe("적중률 80% · 95% 구간 38~96% (채점 5건: 유지 3 · 상향 1 · 오보·철회 1)");
    expect(VERDICT_ACCURACY_MIN_SCORED_FOR_RATE).toBe(5);
  });

  it("판정 하나에 채점이 5건 넘게 모이면 판정별 적중률을 낸다", () => {
    const records = [
      decidedRecord("confirmed", "held", 1),
      decidedRecord("confirmed", "held", 2),
      decidedRecord("confirmed", "held", 3),
      decidedRecord("confirmed", "upgraded", 4),
      decidedRecord("confirmed", "retracted", 5),
      decidedRecord("likely", "held", 6),
    ];
    const summary = summarizeVerdictAccuracy(records);
    const confirmed = summary.byVerdict.find((entry) => entry.verdict === "confirmed")!;
    expect(confirmed).toMatchObject({ total: 5, decided: 5, held: 3, upgraded: 1, retracted: 1 });
    expect(confirmed.hitRate).toBeCloseTo(4 / 5, 10);
    expect(verdictAccuracyVerdictLine(confirmed, "ko")).toBe(
      "확인 · 80% · 95% 구간 38~96% (채점 5건: 유지 3 · 상향 1 · 오보·철회 1)",
    );
    const likely = summary.byVerdict.find((entry) => entry.verdict === "likely")!;
    expect(likely.hitRate).toBeNull();
  });

  it("판정별 줄 — 기록이 없으면 null, 표본 부족이면 건수만, 충분하면 비율과 분해를 적는다", () => {
    const summary = summarizeVerdictAccuracy([
      decidedRecord("confirmed", "held", 1),
      decidedRecord("confirmed", "retracted", 2),
    ]);
    const confirmed = summary.byVerdict.find((entry) => entry.verdict === "confirmed")!;
    expect(verdictAccuracyVerdictLine(confirmed, "ko")).toBe(
      "확인 · 채점 2건(유지 1 · 상향 0 · 오보·철회 1) · 표본 5건 미만이라 적중률 미표시",
    );
    const pendingOnly = verdictAccuracyVerdictLine(
      { ...confirmed, decided: 0, held: 0, upgraded: 0, retracted: 0, pending: 2 },
      "ko",
    );
    expect(pendingOnly).toBe("확인 · 2건 기록 · 채점 대기");
    const enough = verdictAccuracyVerdictLine({ ...confirmed, hitRate: 0.5 }, "ko");
    expect(enough).toBe("확인 · 50% (채점 2건: 유지 1 · 상향 0 · 오보·철회 1)");
    const nodata = summary.byVerdict.find((entry) => entry.verdict === "nodata")!;
    expect(verdictAccuracyVerdictLine(nodata, "ko")).toBeNull();
    expect(outcomeLabel("retracted", "ko")).toBe("오보·철회");
    expect(outcomeLabel("upgraded", "en")).toBe("Upgraded");
  });

  it("최근 채점 사례는 채점이 끝난 것만, 최신 채점 순으로 limit 만큼 싣는다", () => {
    const records = [
      decidedRecord("confirmed", "held", 1),
      decidedRecord("likely", "upgraded", 2),
      decidedRecord("solo", "retracted", 3),
      record({ id: "pending-2", clusterId: "pending-2" }),
    ];
    const payload = buildVerdictAccuracyPayload(records, { now: T0, limit: 2 });
    expect(payload.recent).toHaveLength(2);
    expect(payload.recent.map((row) => row.outcome)).toEqual(["retracted", "upgraded"]);
    expect(payload.recent.every((row) => row.outcome !== null)).toBe(true);
    expect(payload.recent[0]).toMatchObject({ verdict: "solo", outcomeReason: "verdict_downgraded" });
  });

  it("영어 화면 문구에는 한국어가 남지 않는다", () => {
    const summary = summarizeVerdictAccuracy([
      decidedRecord("confirmed", "held", 1),
      decidedRecord("confirmed", "held", 2),
      decidedRecord("confirmed", "upgraded", 3),
      decidedRecord("confirmed", "retracted", 4),
      decidedRecord("confirmed", "held", 5),
    ]);
    const confirmed = summary.byVerdict[0]!;
    const texts = [
      verdictAccuracyHeadline(summary, "en"),
      verdictAccuracyHeadline(summarizeVerdictAccuracy([]), "en"),
      verdictAccuracyVerdictLine(confirmed, "en") ?? "",
      verdictAccuracyVerdictLine({ ...confirmed, hitRate: null, decided: 3, held: 3, upgraded: 0, retracted: 0 }, "en") ?? "",
      outcomeLabel("held", "en"),
      outcomeLabel("upgraded", "en"),
      outcomeLabel("retracted", "en"),
    ];
    for (const text of texts) expect(text).not.toMatch(/[가-힣]/);
    expect(verdictAccuracyHeadline(summarizeVerdictAccuracy([]), "en")).toBe(
      "Collecting live measurements (0 recorded · awaiting scoring)",
    );
  });

  it("저장소를 못 읽었으면 unavailable · ok:false로 답한다 — 0건과 섞지 않는다", () => {
    const payload = unavailableVerdictAccuracy(T0);
    expect(payload).toMatchObject({ ok: false, status: "unavailable", error: "unavailable" });
    expect(payload.summary.totalRecords).toBe(0);
    expect(payload.summary.hitRate).toBeNull();
  });
});


describe("사후분석 틀 — 신뢰구간·철회 사유·전장별", () => {
  const rec = (
    i: number,
    outcome: NonNullable<VerdictAccuracyRecord["outcome"]>,
    reason: NonNullable<VerdictAccuracyRecord["outcomeReason"]>,
    theater: string | null,
  ) =>
    record({
      id: buildVerdictAccuracyId(`pm-${i}`),
      clusterId: `pm-${i}`,
      outcome,
      outcomeReason: reason,
      theater,
      evaluatedAt: new Date(T0 + i * 1000).toISOString(),
    });

  it("Wilson 구간은 표본이 작을수록 넓고, 표본이 없으면 null이다", () => {
    const small = wilsonInterval(4, 5)!;
    const large = wilsonInterval(80, 100)!;
    expect(Math.round(small[0] * 100)).toBe(38);
    expect(Math.round(small[1] * 100)).toBe(96);
    expect(small[1] - small[0]).toBeGreaterThan(large[1] - large[0]);
    expect(wilsonInterval(0, 0)).toBeNull();
    expect(wilsonInterval(6, 5)).toBeNull();
  });

  it("5건 미만이면 구간도 만들지 않는다", () => {
    const summary = summarizeVerdictAccuracy([
      rec(1, "held", "same_verdict", "middle-east"),
      rec(2, "held", "same_verdict", "middle-east"),
    ]);
    expect(summary.hitRate).toBeNull();
    expect(summary.hitInterval).toBeNull();
  });

  it("오보·철회를 문구와 하향으로 나눠 센다", () => {
    const summary = summarizeVerdictAccuracy([
      rec(1, "retracted", "retraction_text", "middle-east"),
      rec(2, "retracted", "retraction_text", "middle-east"),
      rec(3, "retracted", "verdict_downgraded", "ukraine"),
      rec(4, "held", "same_verdict", "ukraine"),
      rec(5, "held", "same_verdict", "ukraine"),
    ]);
    expect(summary.retracted).toBe(3);
    expect(summary.retractedByText).toBe(2);
    expect(summary.retractedByDowngrade).toBe(1);
    expect(verdictAccuracyReasonLine(summary, "ko")).toBe(
      "오보·철회 3건: 정정·철회·반박 문구 2 · 배지 하향 1",
    );
    expect(verdictAccuracyReasonLine(summarizeVerdictAccuracy([]), "ko")).toBeNull();
  });

  it("전장별로 채점·철회를 세고 표본이 모자라면 비율을 말하지 않는다", () => {
    const summary = summarizeVerdictAccuracy([
      rec(1, "retracted", "retraction_text", "middle-east"),
      rec(2, "held", "same_verdict", "middle-east"),
      rec(3, "held", "same_verdict", null),
    ]);
    const me = summary.byTheater.find((t) => t.theater === "middle-east")!;
    expect(me).toMatchObject({ decided: 2, hits: 1, retracted: 1, hitRate: null, hitInterval: null });
    expect(summary.byTheater.some((t) => t.theater === "unknown")).toBe(true);
    expect(verdictAccuracyTheaterLine(me, "ko")).toBe(
      "middle-east · 채점 2건(오보·철회 1) · 표본 5건 미만이라 적중률 미표시",
    );
  });
});
