import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetConvergenceScoringCacheForTests,
  __resetConvergenceScoringTableReadyForTests,
  loadConvergenceAccuracy,
  recordConvergenceAlerts,
} from "./convergenceScoringStore";
import type { ConvergenceAlertRecord } from "./convergenceAlertReport";

/**
 * 수렴 경보 적중 채점 저장소 — 가짜 D1로 «무엇을 읽고, 무엇을 처음 한 번만 쓰는가»만 본다.
 *  - 기록 0건이면 collecting(200) · hitRate null.
 *  - D1을 못 읽으면 unavailable(ok:false) — 「0건」과 섞지 않는다.
 *  - 확정 결과(hit·miss)는 처음 한 번만 UPDATE 로 적고, 이미 적은 결과는 덮어쓰지 않는다.
 *    단 규칙 v1로 굳은 hit 가 v2(권역 안·주제·실제 사건)를 못 넘으면 읽을 때 다시 채점해 바꾼다.
 *  - 사건 수집(크론)이 경보의 72시간 창을 덮지 못했으면 unscored — 적중률의 분자·분모에서 빼고 저장하지 않는다.
 *  - 사건은 크론이 쌓은 기록장에서 읽는다(스냅샷에서 사라진 사건도 채점에 쓴다).
 *  - 60초 기억.
 */

type AlertDbRow = {
  id: string;
  flashpoint_id: string;
  triggered_at: number;
  center_lat: number;
  center_lng: number;
  bounds_json: string | null;
  axes_json: string | null;
  axis_count: number;
  tier: string;
  outcome: string | null;
  outcome_event_id: string | null;
  outcome_event_title: string | null;
  outcome_event_at: number | null;
  outcome_distance_km: number | null;
  outcome_event_source: string | null;
  outcome_event_url: string | null;
  outcome_at: number | null;
};

const NOW = Date.parse("2026-12-26T12:00:00Z");
const HOUR = 3_600_000;

const state = vi.hoisted(() => ({
  captureRuns: [] as number[],
  loggedRows: [] as Array<Record<string, unknown>>,
  alertRows: [] as AlertDbRow[],
  ukmtoRows: [] as Array<Record<string, unknown>>,
  snapshotRows: [] as Array<Record<string, unknown>>,
  runs: [] as string[],
  fail: false,
  allCalls: 0,
  changes: 1,
}));

vi.mock("@/db", () => ({
  getDb: async () => {
    if (state.fail) throw Object.assign(new Error("D1 unavailable"), { code: "D1_UNAVAILABLE" });
    return {
      run: async (query: unknown) => {
        state.runs.push(JSON.stringify(query));
        return { meta: { changes: state.changes } };
      },
      all: async (query: unknown) => {
        state.allCalls += 1;
        const text = JSON.stringify(query);
        if (text.includes("MIN(at)")) return [{ at: state.captureRuns[0] ?? null }];
        if (text.includes("convergence_capture_runs")) return state.captureRuns.map((at) => ({ at }));
        if (text.includes("convergence_followup_events")) return state.loggedRows;
        if (text.includes("convergence_server_alert_records")) return state.alertRows;
        if (text.includes("ukmto_incidents")) return state.ukmtoRows;
        if (text.includes("news_stream_snapshots")) return state.snapshotRows;
        return [];
      },
    };
  },
}));

function alertRow(over: Partial<AlertDbRow> = {}): AlertDbRow {
  return {
    id: "fp-taiwan-strait:1",
    flashpoint_id: "fp-taiwan-strait",
    triggered_at: NOW - 80 * HOUR,
    center_lat: 24.5,
    center_lng: 119.5,
    bounds_json: JSON.stringify({ minLat: 21.5, maxLat: 26.5, minLng: 117, maxLng: 123 }),
    axes_json: JSON.stringify(["항공·해상", "예측시장", "공식발표"]),
    axis_count: 3,
    tier: "elevated",
    outcome: null,
    outcome_event_id: null,
    outcome_event_title: null,
    outcome_event_at: null,
    outcome_distance_km: null,
    outcome_event_source: null,
    outcome_event_url: null,
    outcome_at: null,
    ...over,
  };
}

function record(over: Partial<ConvergenceAlertRecord> = {}): ConvergenceAlertRecord {
  return {
    id: "fp-taiwan-strait:99",
    flashpointId: "fp-taiwan-strait",
    triggeredAt: NOW - 60_000,
    centerLat: 24.5,
    centerLng: 119.5,
    bounds: { minLat: 21.5, maxLat: 26.5, minLng: 117, maxLng: 123 },
    axes: ["항공·해상", "예측시장", "공식발표"],
    axisCount: 3,
    tier: "elevated",
    ...over,
  };
}

/** 10분마다 끊김 없이 돈 수집 기록 — 어떤 경보의 창이든 덮는다 */
function continuousRuns(fromMs: number, toMs: number): number[] {
  const out: number[] = [];
  for (let t = fromMs; t <= toMs; t += 10 * 60_000) out.push(t);
  return out;
}

beforeEach(() => {
  state.captureRuns = continuousRuns(NOW - 240 * HOUR, NOW);
  state.loggedRows = [];
  state.alertRows = [];
  state.ukmtoRows = [];
  state.snapshotRows = [];
  state.runs = [];
  state.fail = false;
  state.allCalls = 0;
  state.changes = 1;
  __resetConvergenceScoringTableReadyForTests();
  __resetConvergenceScoringCacheForTests();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("loadConvergenceAccuracy", () => {
  it("경보 기록이 0건이면 collecting · summary 0 · hitRate null", async () => {
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.ok).toBe(true);
    expect(payload.status).toBe("collecting");
    expect(payload.summary).toMatchObject({
      totalEvaluated: 0,
      hits: 0,
      misses: 0,
      pending: 0,
      hitRate: null,
      sampleStatus: "insufficient",
    });
    expect(payload.recent).toEqual([]);
    expect(payload.sources.alertsRecorded).toBe(0);
  });

  it("72h 안에 반경 안 UKMTO 공식 사건이 있으면 hit 로 채점하고 처음 한 번만 표에 적는다", async () => {
    state.alertRows = [alertRow()];
    state.ukmtoRows = [
      {
        id: "u-1",
        lat: 24.7,
        lng: 119.6,
        incident_type_name: "Attack",
        place: "Taiwan Strait",
        detail: "vessel attacked",
        utc_date_of_incident: "2026-12-24T10:00:00Z",
        utc_date_created: "2026-12-24T10:30:00Z",
      },
    ];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.status).toBe("live");
    expect(payload.summary.hits).toBe(1);
    expect(payload.summary.misses).toBe(0);
    expect(payload.summary.pending).toBe(0);
    expect(payload.summary.hitRate).toBeNull(); // 표본 1건 — 비율을 말하지 않는다
    expect(payload.recent[0]).toMatchObject({
      id: "fp-taiwan-strait:1",
      state: "hit",
      matchedEvent: { id: "ukmto:u-1", title: "Attack · Taiwan Strait" },
    });
    expect(payload.sources).toMatchObject({ alertsRecorded: 1, eventsConsidered: 1, officialEvents: 1, newsEvents: 0 });

    // DDL 4줄 + UPDATE 1줄
    const updates = state.runs.filter((q) => q.includes("UPDATE convergence_server_alert_records"));
    expect(updates).toHaveLength(1);
    expect(updates[0]).toContain("hit");
    expect(updates[0]).toContain("ukmto:u-1");
  });

  it("72h 가 지나고 사건이 없으면 miss 로 채점한다", async () => {
    state.alertRows = [alertRow()];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.summary.misses).toBe(1);
    expect(payload.recent[0]!.state).toBe("miss");
    expect(state.runs.some((q) => q.includes("UPDATE convergence_server_alert_records") && q.includes("miss"))).toBe(true);
  });

  it("아직 72h 가 지나지 않았고 사건도 없으면 pending — 표에 적지 않는다", async () => {
    state.alertRows = [alertRow({ triggered_at: NOW - 10 * HOUR })];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.summary.pending).toBe(1);
    expect(payload.recent[0]!.state).toBe("pending");
    expect(state.runs.filter((q) => q.includes("UPDATE convergence_server_alert_records"))).toHaveLength(0);
  });

  it("이미 적은 결과는 덮어쓰지 않는다 — 지금 사건이 없어도 저장된 hit 를 그대로 보여 준다", async () => {
    state.alertRows = [
      alertRow({
        outcome: "hit",
        outcome_event_id: "news:old",
        outcome_event_title: "Chinese drone strike hits Taiwan island base, soldiers killed",
        outcome_event_at: NOW - 70 * HOUR,
        outcome_distance_km: 0,
        outcome_event_source: "Wire",
        outcome_event_url: "https://example.com/a",
        outcome_at: NOW - 60 * HOUR,
      }),
    ];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.recent[0]).toMatchObject({
      state: "hit",
      matchedEvent: {
        id: "news:old",
        title: "Chinese drone strike hits Taiwan island base, soldiers killed",
        distanceKm: 0,
        source: "Wire",
      },
    });
    expect(state.runs.filter((q) => q.includes("UPDATE convergence_server_alert_records"))).toHaveLength(0);
  });

  it("뉴스 스냅샷의 확인된 핀도 사건으로 센다", async () => {
    state.alertRows = [alertRow({ triggered_at: NOW - 12 * HOUR, outcome: null })];
    state.snapshotRows = [
      {
        cache_key: "news:default:ko",
        fetched_at: "2026-12-26T06:00:00Z",
        payload_json: JSON.stringify({
          hero: {
            id: "h1",
            title: "Chinese warship fires on Taiwan coast guard vessel in Taiwan Strait, two killed",
            titleKo: "중국군, 대만 해안경비함 공격 — 대만해협서 2명 사망",
            link: "https://example.com/n",
            pubDate: "2026-12-26T05:00:00Z",
            trustTier: 2,
            lat: 24.6,
            lng: 119.4,
            verdict: { verdict: "confirmed", tier1Confirmed: true },
          },
        }),
      },
    ];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.summary.hits).toBe(1);
    expect(payload.recent[0]!.matchedEvent?.id).toBe("news:h1");
    expect(payload.sources).toMatchObject({ newsEvents: 1, officialEvents: 0 });
  });

  it("v1로 굳은 적중이 권역 밖(372km)이면 v2로 다시 채점해 바꾼다 — 사건이 없으면 miss 로 적는다", async () => {
    state.alertRows = [
      alertRow({
        id: "fp-central-asia-caspian:1",
        flashpoint_id: "fp-central-asia-caspian",
        bounds_json: JSON.stringify({ minLat: 36, maxLat: 47.5, minLng: 46, maxLng: 71 }),
        center_lat: 41.5,
        center_lng: 55,
        outcome: "hit",
        outcome_event_id: "news:iran-strike",
        outcome_event_title: "Israel strikes Natanz nuclear site in Iran",
        outcome_event_at: NOW - 70 * HOUR,
        outcome_distance_km: 372.5,
        outcome_event_source: "Wire",
        outcome_event_url: "https://example.com/iran",
        outcome_at: NOW - 60 * HOUR,
      }),
    ];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.recent[0]).toMatchObject({ state: "miss", matchedEvent: null });
    expect(payload.summary).toMatchObject({ hits: 0, misses: 1 });
    const revise = state.runs.filter(
      (q) => q.includes("UPDATE convergence_server_alert_records") && q.includes("outcome = 'hit'"),
    );
    expect(revise).toHaveLength(1);
  });

  it("v1 적중이 탈락했는데 아직 72시간 안이면 결과를 비워 대기로 돌린다", async () => {
    state.alertRows = [
      alertRow({
        triggered_at: NOW - 20 * HOUR,
        outcome: "hit",
        outcome_event_id: "ukmto:far",
        outcome_event_title: "Hijack · Persian Gulf",
        outcome_event_at: NOW - 10 * HOUR,
        outcome_distance_km: 479,
        outcome_at: NOW - 9 * HOUR,
      }),
    ];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.recent[0]).toMatchObject({ state: "pending", matchedEvent: null });
    expect(payload.summary).toMatchObject({ hits: 0, misses: 0, pending: 1 });
  });

  it("다시 채점해 v2 사건이 실제로 잡히면 그 사건으로 hit 를 바꿔 적는다", async () => {
    state.alertRows = [
      alertRow({
        outcome: "hit",
        outcome_event_id: "news:far",
        outcome_event_title: "Chinese drone strike hits Taiwan island base, soldiers killed",
        outcome_event_at: NOW - 70 * HOUR,
        outcome_distance_km: 300,
        outcome_at: NOW - 60 * HOUR,
      }),
    ];
    state.ukmtoRows = [
      {
        id: "in-box",
        lat: 24.5,
        lng: 119.5,
        incident_type_name: "Attack",
        place: "Taiwan Strait",
        detail: "attacked",
        utc_date_of_incident: new Date(NOW - 70 * HOUR).toISOString(),
        utc_date_created: new Date(NOW - 70 * HOUR).toISOString(),
      },
    ];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.recent[0]).toMatchObject({ state: "hit", matchedEvent: { id: "ukmto:in-box", distanceKm: 0 } });
  });

  it("사건 수집이 창을 덮지 못한 경보는 unscored — 적중률 분모에서 빼고 표에 적지 않는다", async () => {
    // 수집 기록이 없다 = 이 경보 때는 사건을 쌓은 적이 없다
    state.captureRuns = [];
    state.alertRows = [alertRow({ triggered_at: NOW - 100 * HOUR })];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.recent[0]).toMatchObject({ state: "unscored" });
    expect(payload.summary).toMatchObject({ misses: 0, hits: 0, unscored: 1, resolved: 0, hitRate: null });
    expect(state.runs.filter((q) => q.includes("UPDATE convergence_server_alert_records"))).toHaveLength(0);
  });

  it("수집이 경보보다 늦게 시작했으면 옛 경보는 미적중이 아니라 unscored", async () => {
    const alertAt = NOW - 100 * HOUR;
    state.captureRuns = continuousRuns(alertAt + 30 * HOUR, NOW);
    state.alertRows = [alertRow({ triggered_at: alertAt })];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.recent[0]!.state).toBe("unscored");
    expect(payload.sources.captureSince).toBe(new Date(alertAt + 30 * HOUR).toISOString());
  });

  it("창 안에 수집이 90분 넘게 끊겼으면 unscored, 덮였으면 miss", async () => {
    const alertAt = NOW - 100 * HOUR;
    const gapped = continuousRuns(alertAt - HOUR, NOW).filter(
      (r) => r < alertAt + 20 * HOUR || r > alertAt + 24 * HOUR,
    );
    state.captureRuns = gapped;
    state.alertRows = [alertRow({ triggered_at: alertAt })];
    expect((await loadConvergenceAccuracy({ now: NOW })).recent[0]!.state).toBe("unscored");
    __resetConvergenceScoringCacheForTests();
    state.captureRuns = continuousRuns(alertAt - HOUR, NOW);
    expect((await loadConvergenceAccuracy({ now: NOW })).recent[0]!.state).toBe("miss");
  });

  it("v1 때 적힌 miss 도 수집 범위 밖이면 unscored 로 본다(표는 고치지 않는다)", async () => {
    state.captureRuns = [];
    state.alertRows = [alertRow({ triggered_at: NOW - 100 * HOUR, outcome: "miss", outcome_at: NOW - 20 * HOUR })];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.recent[0]!.state).toBe("unscored");
    expect(payload.summary.misses).toBe(0);
    expect(state.runs.filter((q) => q.includes("UPDATE convergence_server_alert_records"))).toHaveLength(0);
  });

  it("72시간이 지나도 마지막 수집이 오는 90분은 기다린다 — 그 안에는 pending, 지나면 miss", async () => {
    state.alertRows = [alertRow({ triggered_at: NOW - 72 * HOUR - 30 * 60_000 })];
    expect((await loadConvergenceAccuracy({ now: NOW })).recent[0]!.state).toBe("pending");
    __resetConvergenceScoringCacheForTests();
    state.alertRows = [alertRow({ triggered_at: NOW - 72 * HOUR - 100 * 60_000 })];
    expect((await loadConvergenceAccuracy({ now: NOW })).recent[0]!.state).toBe("miss");
  });

  it("스냅샷에서 사라진 사건도 기록장에서 읽어 적중으로 채점한다", async () => {
    state.alertRows = [alertRow({ triggered_at: NOW - 100 * HOUR })];
    state.loggedRows = [
      {
        id: "news:logged-1",
        at: NOW - 80 * HOUR,
        lat: 24.6,
        lng: 119.4,
        title: "중국군, 대만 해안경비함 공격 — 대만해협서 2명 사망",
        topic_text: "Chinese warship fires on Taiwan coast guard vessel in Taiwan Strait, two killed 중국군, 대만 해안경비함 공격 — 대만해협서 2명 사망",
        source_tier: 1,
        verified: 1,
        confirmed: 1,
        kind: "kinetic",
        source_label: "Wire",
        url: "https://example.com/logged",
      },
    ];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.recent[0]).toMatchObject({
      state: "hit",
      matchedEvent: { id: "news:logged-1", kind: "kinetic", distanceKm: 0 },
    });
    expect(payload.sources).toMatchObject({ loggedEvents: 1 });
    expect(payload.sources.captureRuns).toBeGreaterThan(100);
    expect(payload.summary).toMatchObject({ hits: 1, hitsKinetic: 1, hitsShowOfForce: 0 });
  });

  it("무력 시위(훈련)만 기록장에 있어도 적중이고 종류가 show-of-force 로 센다", async () => {
    state.alertRows = [alertRow({ triggered_at: NOW - 100 * HOUR })];
    state.loggedRows = [
      {
        id: "news:drill-1",
        at: NOW - 80 * HOUR,
        lat: 24.6,
        lng: 119.7,
        title: "PLA conducts large drills near Taiwan Strait",
        topic_text: "PLA conducts large drills near Taiwan Strait",
        source_tier: 1,
        verified: 1,
        confirmed: 0,
        kind: "show-of-force",
        source_label: "Wire",
        url: null,
      },
    ];
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.recent[0]).toMatchObject({ state: "hit", matchedEvent: { kind: "show-of-force" } });
    expect(payload.summary).toMatchObject({ hits: 1, hitsKinetic: 0, hitsShowOfForce: 1 });
  });

  it("D1을 못 읽으면 unavailable · ok:false (0건과 섞지 않는다)", async () => {
    state.fail = true;
    const payload = await loadConvergenceAccuracy({ now: NOW });
    expect(payload.ok).toBe(false);
    expect(payload.status).toBe("unavailable");
    expect(payload.recent).toEqual([]);
  });

  it("60초 기억 — 같은 limit 재요청은 D1 을 다시 읽지 않는다", async () => {
    state.alertRows = [alertRow({ triggered_at: NOW - 10 * HOUR })];
    await loadConvergenceAccuracy({ now: NOW });
    const callsAfterFirst = state.allCalls;
    await loadConvergenceAccuracy({ now: NOW + 30_000 });
    expect(state.allCalls).toBe(callsAfterFirst);
    await loadConvergenceAccuracy({ now: NOW + 61_000 });
    expect(state.allCalls).toBeGreaterThan(callsAfterFirst);
  });
});

describe("recordConvergenceAlerts", () => {
  it("발화 보고를 append-only 로 넣고 결과 건수를 돌려준다", async () => {
    const result = await recordConvergenceAlerts([record(), record({ id: "fp-korea-nll:99" })], NOW);
    expect(result).toEqual({ inserted: 2, skipped: 0, failed: 0 });
    const inserts = state.runs.filter((q) => q.includes("INSERT OR IGNORE INTO convergence_server_alert_records"));
    expect(inserts).toHaveLength(2);
    expect(inserts[0]).toContain("fp-taiwan-strait:99");
  });

  it("이미 있는 id(IGNORE)는 skipped 로 센다", async () => {
    state.changes = 0;
    const result = await recordConvergenceAlerts([record()], NOW);
    expect(result).toEqual({ inserted: 0, skipped: 1, failed: 0 });
  });

  it("빈 목록은 아무것도 하지 않는다", async () => {
    const result = await recordConvergenceAlerts([], NOW);
    expect(result).toEqual({ inserted: 0, skipped: 0, failed: 0 });
    expect(state.runs).toEqual([]);
  });

  it("D1이 죽어도 예외를 던지지 않고 failed 로 센다", async () => {
    state.fail = true;
    const result = await recordConvergenceAlerts([record()], NOW);
    expect(result.failed).toBe(1);
    expect(result.inserted).toBe(0);
  });
});
