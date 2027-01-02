/**
 * 수렴 경보 72시간 적중 채점 저장소 — D1 읽기·쓰기.
 *
 * 쓰기 두 곳
 *  1) `recordConvergenceAlerts`: 서버가 직접 판정한 경보를 한 번만 쌓는다(append-only).
 *     같은 화약고·같은 6시간 버킷은 `INSERT OR IGNORE` 로 한 건이다.
 *  2) `loadConvergenceAccuracy`: 읽을 때 아직 채점 전인 경보를 현재 사건 목록으로 채점해
 *     확정된 결과(hit · miss · 적중 근거 사건)를 그 줄에 처음 한 번만 적는다.
 *     이미 적은 결과는 다시 덮어쓰지 않는다.
 *
 * 읽는 것(추가 유료 API 0원)
 *  - `convergence_server_alert_records` — 서버가 기록한 경보(0073)
 *  - 기존 브라우저 보고는 convergence_alert_records(0071)에 보존하고 공개 표본에서 제외한다.
 *  - `ukmto_incidents` — 1차 공식 해상 사건 (lat·lng·발생 시각)
 *  - `news_stream_snapshots` — 지도 핀 좌표가 붙은 hero·flashHeroes (확인·Tier 1 만 자격)
 *
 * 사건 기록장과 수집 범위(v3, 2027-01-02)
 *  - 사건은 크론이 10분마다 `convergence_followup_events`에 쌓은 기록(`convergenceEventLog`)을 주 자료로 읽고,
 *    지금 떠 있는 스냅샷과 UKMTO 표를 보탠다. 스냅샷은 키마다 한 줄만 덮어써서 이력이 없기 때문이다.
 *  - 경보의 72시간 창을 수집이 빠짐없이 덮었는지(`captureCoversWindow`) 본다. 덮지 못한 경보(수집 시작 전의
 *    경보, 수집이 90분 넘게 끊긴 경보)는 `unscored`로 두고 적중률의 분자·분모에서 뺀다. 이 판정은 읽을 때마다
 *    다시 하고 저장하지 않는다. v1·v2 때 굳은 hit·miss도 수집 범위 밖이면 같은 규칙으로 미채점이 된다.
 *
 * 규칙 v2 이월(2027-01-02)
 *  - 결과는 처음 한 번 적고 덮어쓰지 않는 것이 원칙이지만, v1 규칙(상자 밖 600km까지 인정)으로 굳은
 *    「적중」은 읽을 때 v2로 다시 검증한다(`isStoredHitStillValid`). 통과하지 못한 줄은 지금 받을 수 있는
 *    사건으로 다시 채점해 그 결과로 바꾸고, 아직 72시간 안이면 결과를 비워 대기로 돌린다.
 *  - 다시 채점에 쓰는 사건은 지금 남아 있는 것뿐이다. 뉴스 스냅샷은 키마다 한 줄만 덮어써서 이력이 없다.
 *    그래서 오래된 경보는 다시 채점하면 「미적중」이 되기 쉽다 — 사건을 못 찾은 것이지 없었다는 증명이 아니다.
 *
 * 정직한 실패
 *  - D1을 못 읽거나 표가 없으면 예외를 던지지 않고 `unavailable`(ok:false · status "unavailable") 로 돌아간다.
 *    「0건(collecting)」과 섞지 않는다.
 *  - 경보 기록이 0건이면 collecting · summary 0 · hitRate null 이다.
 */

import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { loadCaptureRuns, loadCaptureSince, loadLoggedEvents } from "@/lib/convergenceEventLog";
import {
  CONVERGENCE_ACCURACY_DEFAULT_LIMIT,
  CONVERGENCE_CAPTURE_MAX_GAP_MS,
  CONVERGENCE_SCORE_RADIUS_KM,
  CONVERGENCE_SCORE_WINDOW_HOURS,
  CONVERGENCE_SCORING_ALGO_VERSION,
  CONVERGENCE_ALERT_BUCKET_MS,
  buildConvergenceAccuracyPayload,
  captureCoversWindow,
  normalizeConvergenceAccuracyLimit,
  scoreConvergenceAlerts,
  unavailableConvergenceAccuracy,
  type ConvergenceAccuracyPayload,
  type ConvergenceAlertBounds,
  type ConvergenceAlertInput,
  type ConvergenceAlertScore,
  type FollowupEventInput,
} from "@/lib/convergenceScoring";
import { flashpointBoxes, flashpointKeywords, type ConvergenceAlertRecord } from "@/lib/convergenceAlertReport";
import {
  classifyNewsEventKind,
  eventsFromNewsSnapshots,
  eventsFromUkmtoRows,
  isStoredHitStillValid,
  type NewsSnapshotDbRow,
  type UkmtoIncidentDbRow,
} from "@/lib/convergenceFollowupEvents";

const CACHE_TTL_MS = 60_000;
/** 한 번에 읽는 경보 기록 상한 — 최근 500건이면 채점 표본으로 충분하다 */
export const CONVERGENCE_ALERT_READ_ROWS = 500;
/** 사건 후보 조회 상한 */
const UKMTO_EVENT_ROWS = 400;
const NEWS_SNAPSHOT_ROWS = 60;

const CONVERGENCE_ALERT_DDL = `CREATE TABLE IF NOT EXISTS convergence_server_alert_records (
  id TEXT PRIMARY KEY NOT NULL,
  flashpoint_id TEXT NOT NULL,
  triggered_at INTEGER NOT NULL,
  center_lat REAL NOT NULL,
  center_lng REAL NOT NULL,
  bounds_json TEXT,
  axes_json TEXT NOT NULL,
  axis_count INTEGER NOT NULL,
  tier TEXT NOT NULL,
  algo_version TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  outcome TEXT,
  outcome_event_id TEXT,
  outcome_event_title TEXT,
  outcome_event_at INTEGER,
  outcome_distance_km REAL,
  outcome_event_source TEXT,
  outcome_event_url TEXT,
  outcome_at INTEGER
)`;

let tableReady: Promise<void> | null = null;

async function ensureTables(): Promise<void> {
  if (!tableReady) {
    tableReady = (async () => {
      const db = await getDb();
      await db.run(sql.raw(CONVERGENCE_ALERT_DDL));
      await db.run(
        sql.raw(`CREATE INDEX IF NOT EXISTS idx_csar_triggered ON convergence_server_alert_records (triggered_at)`),
      );
      await db.run(
        sql.raw(`CREATE INDEX IF NOT EXISTS idx_csar_outcome ON convergence_server_alert_records (outcome, triggered_at)`),
      );
      await db.run(
        sql.raw(`CREATE INDEX IF NOT EXISTS idx_csar_flashpoint ON convergence_server_alert_records (flashpoint_id, triggered_at)`),
      );
    })().catch((error) => {
      tableReady = null;
      throw error;
    });
  }
  await tableReady;
}

/** 테스트 전용 */
export function __resetConvergenceScoringTableReadyForTests(): void {
  tableReady = null;
}

let cached: { key: string; at: number; payload: ConvergenceAccuracyPayload } | null = null;

/** 테스트 전용 */
export function __resetConvergenceScoringCacheForTests(): void {
  cached = null;
}

type AlertRow = {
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

function parseBoundsJson(raw: string | null): ConvergenceAlertBounds | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ConvergenceAlertBounds>;
    if (
      typeof parsed.minLat === "number" &&
      typeof parsed.maxLat === "number" &&
      typeof parsed.minLng === "number" &&
      typeof parsed.maxLng === "number"
    ) {
      return {
        minLat: parsed.minLat,
        maxLat: parsed.maxLat,
        minLng: parsed.minLng,
        maxLng: parsed.maxLng,
      };
    }
  } catch {
    // 깨진 JSON 은 없는 것으로 본다
  }
  return null;
}

function parseAxesJson(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string").slice(0, 12) : [];
  } catch {
    return [];
  }
}

function rowToAlertInput(row: AlertRow): ConvergenceAlertInput {
  return {
    id: row.id,
    triggeredAt: Number(row.triggered_at),
    center: { lat: Number(row.center_lat), lng: Number(row.center_lng) },
    bounds: parseBoundsJson(row.bounds_json),
    // 기록에는 첫 상자만 남아 있다 — 상자가 여럿인 화약고는 정의에서 전부 다시 읽는다
    boxes: flashpointBoxes(row.flashpoint_id),
    keywords: flashpointKeywords(row.flashpoint_id),
    axes: parseAxesJson(row.axes_json),
    flashpointId: row.flashpoint_id,
  };
}

function matchedFromStoredOutcome(row: AlertRow): ConvergenceAlertScore["matchedEvent"] {
  if (row.outcome !== "hit") return null;
  const title = row.outcome_event_title ?? "";
  const id = row.outcome_event_id;
  // 종류는 저장하지 않았다 — UKMTO 피습은 kinetic, 뉴스는 제목으로 다시 가른다
  const kind =
    typeof id === "string" && id.startsWith("ukmto:") ? "kinetic" : (classifyNewsEventKind(title) ?? "kinetic");
  return {
    id,
    kind,
    title,
    at: row.outcome_event_at != null ? Number(row.outcome_event_at) : Number(row.triggered_at),
    distanceKm: row.outcome_distance_km != null ? Number(row.outcome_distance_km) : 0,
    source: row.outcome_event_source,
    url: row.outcome_event_url,
  };
}

/**
 * 경보 발화 보고를 D1에 쌓는다(append-only). 같은 id 는 조용히 건너뛴다.
 * 실패해도 예외를 던지지 않는다 — 요청 하나 때문에 감시자를 막지 않는다.
 */
export async function recordConvergenceAlerts(
  records: readonly ConvergenceAlertRecord[],
  now: number = Date.now(),
): Promise<{ inserted: number; skipped: number; failed: number }> {
  let inserted = 0;
  let skipped = 0;
  let failed = 0;
  if (records.length === 0) return { inserted, skipped, failed };
  try {
    await ensureTables();
    const db = await getDb();
    const recordedAt = new Date(now).toISOString();
    for (const rec of records) {
      try {
        const res = await db.run(sql`
          INSERT OR IGNORE INTO convergence_server_alert_records
            (id, flashpoint_id, triggered_at, center_lat, center_lng, bounds_json, axes_json,
             axis_count, tier, algo_version, recorded_at)
          SELECT
             ${rec.id}, ${rec.flashpointId}, ${rec.triggeredAt}, ${rec.centerLat}, ${rec.centerLng},
             ${rec.bounds ? JSON.stringify(rec.bounds) : null}, ${JSON.stringify(rec.axes)},
             ${rec.axisCount}, ${rec.tier}, ${CONVERGENCE_SCORING_ALGO_VERSION}, ${recordedAt}
          WHERE NOT EXISTS (
            SELECT 1 FROM convergence_server_alert_records
            WHERE flashpoint_id = ${rec.flashpointId}
              AND triggered_at > ${rec.triggeredAt - CONVERGENCE_ALERT_BUCKET_MS}
          )
        `);
        const changes = (res as { meta?: { changes?: number } } | undefined)?.meta?.changes;
        if (typeof changes === "number" && changes > 0) inserted += 1;
        else skipped += 1;
      } catch {
        failed += 1;
      }
    }
  } catch {
    failed += records.length;
  }
  return { inserted, skipped, failed };
}

async function loadEvents(
  sinceMs: number,
  now: number,
): Promise<{ events: FollowupEventInput[]; official: number; news: number; logged: number }> {
  const db = await getDb();
  const window = { sinceMs, untilMs: now };

  let ukmtoRows: UkmtoIncidentDbRow[] = [];
  try {
    ukmtoRows = await db.all<UkmtoIncidentDbRow>(sql`
      SELECT id, lat, lng, incident_type_name, place, detail, utc_date_created, utc_date_of_incident
      FROM ukmto_incidents
      ORDER BY COALESCE(utc_date_created, utc_date_of_incident) DESC
      LIMIT ${UKMTO_EVENT_ROWS}
    `);
  } catch {
    ukmtoRows = [];
  }
  const officialEvents = eventsFromUkmtoRows(ukmtoRows, window);

  // 크론이 쌓아 둔 기록장이 주 자료다(경보 뒤 72시간 안에 났던 사건이 스냅샷에서 사라져도 남는다)
  let loggedEvents: FollowupEventInput[] = [];
  try {
    loggedEvents = await loadLoggedEvents(sinceMs, now);
  } catch {
    loggedEvents = [];
  }

  // 지금 떠 있는 스냅샷은 기록장에 아직 안 든 최신 사건을 보태는 용도다
  let snapshotRows: NewsSnapshotDbRow[] = [];
  try {
    const sinceIso = new Date(sinceMs).toISOString();
    snapshotRows = await db.all<NewsSnapshotDbRow>(sql`
      SELECT cache_key, payload_json, fetched_at
      FROM news_stream_snapshots
      WHERE fetched_at >= ${sinceIso}
      ORDER BY fetched_at DESC
      LIMIT ${NEWS_SNAPSHOT_ROWS}
    `);
  } catch {
    snapshotRows = [];
  }
  const snapshotEvents = eventsFromNewsSnapshots(snapshotRows, window);

  const seen = new Set<string>();
  const newsEvents: FollowupEventInput[] = [];
  for (const event of [...loggedEvents, ...snapshotEvents]) {
    const id = event.id ?? "";
    if (id && seen.has(id)) continue;
    if (id) seen.add(id);
    newsEvents.push(event);
  }

  return {
    events: [...officialEvents, ...newsEvents],
    official: officialEvents.length,
    news: newsEvents.length,
    logged: loggedEvents.length,
  };
}

/**
 * GET /api/convergence-accuracy 뒤의 읽기 한 곳.
 *  - 경보 기록을 읽고, 아직 채점 전인 줄은 지금 사건으로 채점해 확정 결과를 처음 한 번 적는다.
 *  - 경보 기록이 0건이면 200 · collecting · hitRate null.
 *  - D1을 못 읽으면 unavailable (ok:false · status "unavailable").
 */
export async function loadConvergenceAccuracy(
  options: { limit?: number | string | null; now?: number; bypassCache?: boolean } = {},
): Promise<ConvergenceAccuracyPayload> {
  const now = options.now ?? Date.now();
  const limit = normalizeConvergenceAccuracyLimit(options.limit ?? CONVERGENCE_ACCURACY_DEFAULT_LIMIT);
  const key = `limit:${limit}`;
  if (!options.bypassCache && cached && cached.key === key && now - cached.at < CACHE_TTL_MS) {
    return cached.payload;
  }

  try {
    await ensureTables();
    const db = await getDb();
    const rows = await db.all<AlertRow>(sql`
      SELECT id, flashpoint_id, triggered_at, center_lat, center_lng, bounds_json, axes_json,
             axis_count, tier, outcome, outcome_event_id, outcome_event_title, outcome_event_at,
             outcome_distance_km, outcome_event_source, outcome_event_url, outcome_at
      FROM convergence_server_alert_records
      ORDER BY triggered_at DESC
      LIMIT ${CONVERGENCE_ALERT_READ_ROWS}
    `);

    if (rows.length === 0) {
      const payload = buildConvergenceAccuracyPayload({
        alertsRecorded: 0,
        cases: [],
        eventsConsidered: 0,
        officialEvents: 0,
        newsEvents: 0,
        now,
        limit,
      });
      cached = { key, at: now, payload };
      return payload;
    }

    let minTriggeredAt = now;
    for (const row of rows) {
      const t = Number(row.triggered_at);
      if (Number.isFinite(t) && t < minTriggeredAt) minTriggeredAt = t;
    }
    // 기록장은 60일 남긴다 — 그보다 오래된 경보까지 사건을 훑지 않는다
    const sinceMs = Math.max(minTriggeredAt, now - 60 * 86_400_000);

    const { events, official, news, logged } = await loadEvents(sinceMs, now);

    // 사건 수집(크론)이 경보마다 72시간 창을 덮었는지 본다. 기록을 못 읽으면 어느 경보도 덮였다고 보지 않는다
    let captureRuns: number[] = [];
    try {
      captureRuns = await loadCaptureRuns(minTriggeredAt - CONVERGENCE_CAPTURE_MAX_GAP_MS);
    } catch {
      captureRuns = [];
    }
    const captureSince = await loadCaptureSince();
    const windowMs = CONVERGENCE_SCORE_WINDOW_HOURS * 3_600_000;

    // 순수 채점기로 한 번 훑고. 72시간이 지난 뒤에도 마지막 수집이 오기까지 한 번 더 기다린 다음 미적중을 확정한다
    const { cases } = scoreConvergenceAlerts(rows.map(rowToAlertInput), events, now, {
      missGraceMs: CONVERGENCE_CAPTURE_MAX_GAP_MS,
    });
    const freshById = new Map(cases.map((c) => [c.id, c]));

    // 이미 확정된 결과는 그대로 두고(덮어쓰지 않는다), 새로 확정된 것만 표에 적는다
    const merged: ConvergenceAlertScore[] = [];
    const toPersist: ConvergenceAlertScore[] = [];
    const toRevise: ConvergenceAlertScore[] = [];
    for (const row of rows) {
      const fresh = freshById.get(row.id);
      if (!fresh) continue;
      const triggeredAt = Number(row.triggered_at);
      const covered = captureCoversWindow(captureRuns, triggeredAt, triggeredAt + windowMs, now);
      if (!covered) {
        // 사건 수집이 이 경보의 창을 덮지 못했다 — 못 찾은 것을 미적중으로 세지 않고 집계에서 뺀다(저장하지 않는다)
        const partial = fresh.matchedEvent ?? matchedFromStoredOutcome(row);
        merged.push({ ...fresh, state: "unscored", matchedEvent: partial });
        continue;
      }
      if (row.outcome === "hit") {
        const stored = matchedFromStoredOutcome(row);
        const stillValid = isStoredHitStillValid(
          { eventId: stored?.id ?? null, title: stored?.title ?? "", distanceKm: stored?.distanceKm ?? null },
          flashpointKeywords(row.flashpoint_id),
          CONVERGENCE_SCORE_RADIUS_KM,
        );
        if (stillValid) {
          merged.push({ ...fresh, state: "hit", matchedEvent: stored });
        } else {
          // v1로 굳은 적중이 v2 규칙을 못 넘는다 — 지금 받을 수 있는 사건으로 다시 채점한 결과로 바꾼다
          merged.push(fresh);
          toRevise.push(fresh);
        }
      } else if (row.outcome === "miss") {
        merged.push({ ...fresh, state: "miss", matchedEvent: null });
      } else {
        merged.push(fresh);
        if (fresh.state === "hit" || fresh.state === "miss") toPersist.push(fresh);
      }
    }
    merged.sort((a, b) => b.triggeredAt - a.triggeredAt || a.id.localeCompare(b.id));

    if (toPersist.length > 0) {
      for (const c of toPersist.slice(0, 100)) {
        try {
          await db.run(sql`
            UPDATE convergence_server_alert_records
            SET outcome = ${c.state},
                outcome_event_id = ${c.matchedEvent?.id ?? null},
                outcome_event_title = ${c.matchedEvent?.title ?? null},
                outcome_event_at = ${c.matchedEvent?.at ?? null},
                outcome_distance_km = ${c.matchedEvent?.distanceKm ?? null},
                outcome_event_source = ${c.matchedEvent?.source ?? null},
                outcome_event_url = ${c.matchedEvent?.url ?? null},
                outcome_at = ${now}
            WHERE id = ${c.id} AND outcome IS NULL
          `);
        } catch {
          // 한 줄 실패가 응답을 막지 않는다 — 다음 읽기에서 다시 시도한다
        }
      }
    }

    for (const c of toRevise.slice(0, 100)) {
      try {
        // 다시 채점해도 아직 72시간 안이면(pending) 결과를 비워 대기로 돌린다
        await db.run(sql`
          UPDATE convergence_server_alert_records
          SET outcome = ${c.state === "pending" ? null : c.state},
              outcome_event_id = ${c.matchedEvent?.id ?? null},
              outcome_event_title = ${c.matchedEvent?.title ?? null},
              outcome_event_at = ${c.matchedEvent?.at ?? null},
              outcome_distance_km = ${c.matchedEvent?.distanceKm ?? null},
              outcome_event_source = ${c.matchedEvent?.source ?? null},
              outcome_event_url = ${c.matchedEvent?.url ?? null},
              outcome_at = ${c.state === "pending" ? null : now}
          WHERE id = ${c.id} AND outcome = 'hit'
        `);
      } catch {
        // 한 줄 실패가 응답을 막지 않는다 — 다음 읽기에서 다시 검증한다
      }
    }

    const payload = buildConvergenceAccuracyPayload({
      alertsRecorded: rows.length,
      cases: merged,
      eventsConsidered: events.length,
      officialEvents: official,
      newsEvents: news,
      loggedEvents: logged,
      captureSince,
      captureRuns: captureRuns.length,
      now,
      limit,
    });
    cached = { key, at: now, payload };
    return payload;
  } catch {
    return unavailableConvergenceAccuracy(now);
  }
}

