/**
 * 수렴 경보 채점용 「후속 사건 기록장」 — 사건을 그때그때 쌓아 두는 D1 표 두 개.
 *
 * 왜 쌓나(2027-01-02)
 *  - 뉴스 스냅샷(`news_stream_snapshots`)은 키마다 한 줄만 덮어써서 지금 떠 있는 속보만 남는다. 경보 뒤
 *    72시간 안에 났던 사건이 채점 시점에 표에 없을 수 있고, 그러면 「없었다」가 아니라 「못 찾았다」인데도
 *    미적중으로 세게 된다. 10분 크론이 받은 뉴스에서 후보 사건을 골라 여기에 남기면 채점은 이 기록을 본다.
 *
 * 두 표
 *  - `convergence_followup_events`: 자격(1차·확인)이 있고 경보급 사건 또는 무력 시위로 읽히며 어느 화약고
 *    상자 안에 든 뉴스 사건. id 가 같으면 한 번만 쌓는다.
 *  - `convergence_capture_runs`: 수집이 돈 시각. 경보의 72시간 창을 수집이 빠짐없이 덮었는지(`captureCoversWindow`)
 *    보는 근거다. 이 기록이 없는 기간의 경보는 채점하지 않는다.
 *
 * 표는 첫 쓰기·읽기 때 만든다(`CREATE TABLE IF NOT EXISTS`). 실패해도 예외를 던지지 않고 실패 수를 돌려준다.
 */

import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import type { FollowupEventInput, FollowupKind } from "@/lib/convergenceScoring";

/** 사건은 60일, 수집 실행은 120일 남긴다 — 실행 기록이 사건보다 오래 남아야 옛 경보의 범위를 다시 잴 수 있다 */
export const EVENT_LOG_RETENTION_MS = 60 * 86_400_000;
export const CAPTURE_RUN_RETENTION_MS = 120 * 86_400_000;
/** 한 번의 수집에서 쌓는 사건 상한 */
export const EVENT_LOG_MAX_PER_RUN = 200;
/** 기록장에서 한 번에 읽는 사건 상한 */
export const EVENT_LOG_READ_ROWS = 5000;

const EVENTS_DDL = `CREATE TABLE IF NOT EXISTS convergence_followup_events (
  id TEXT PRIMARY KEY NOT NULL,
  at INTEGER NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  title TEXT NOT NULL,
  topic_text TEXT,
  source_tier INTEGER,
  verified INTEGER NOT NULL DEFAULT 0,
  confirmed INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL,
  source_label TEXT,
  url TEXT,
  recorded_at INTEGER NOT NULL
)`;
const RUNS_DDL = `CREATE TABLE IF NOT EXISTS convergence_capture_runs (
  at INTEGER PRIMARY KEY NOT NULL
)`;

let tablesReady: Promise<void> | null = null;

async function ensureEventLogTables(): Promise<void> {
  if (!tablesReady) {
    tablesReady = (async () => {
      const db = await getDb();
      await db.run(sql.raw(EVENTS_DDL));
      await db.run(sql.raw(`CREATE INDEX IF NOT EXISTS idx_cfe_at ON convergence_followup_events (at)`));
      await db.run(sql.raw(RUNS_DDL));
    })().catch((error) => {
      tablesReady = null;
      throw error;
    });
  }
  await tablesReady;
}

/** 테스트 전용 */
export function __resetEventLogTablesReadyForTests(): void {
  tablesReady = null;
}

type EventRow = {
  id: string;
  at: number;
  lat: number;
  lng: number;
  title: string;
  topic_text: string | null;
  source_tier: number | null;
  verified: number;
  confirmed: number;
  kind: string;
  source_label: string | null;
  url: string | null;
};

function rowToEvent(row: EventRow): FollowupEventInput | null {
  const at = Number(row.at);
  const lat = Number(row.lat);
  const lng = Number(row.lng);
  if (!Number.isFinite(at) || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const kind: FollowupKind = row.kind === "show-of-force" ? "show-of-force" : "kinetic";
  const tier = row.source_tier == null ? null : Number(row.source_tier);
  return {
    id: row.id,
    timestamp: at,
    lat,
    lng,
    title: row.title,
    sourceTier: tier === 1 || tier === 2 || tier === 3 ? tier : null,
    verified: Number(row.verified) === 1,
    confirmed: Number(row.confirmed) === 1,
    source: row.source_label,
    url: row.url,
    kind,
    topicText: row.topic_text,
  };
}

/**
 * 사건을 기록장에 쌓는다. 같은 id 는 건너뛴다. 오래된 사건·수집 기록은 같은 호출에서 지운다.
 * 한 건이 실패해도 나머지는 쌓고, 실패 수를 돌려준다.
 */
export async function recordFollowupEvents(
  events: readonly FollowupEventInput[],
  now: number = Date.now(),
): Promise<{ inserted: number; skipped: number; failed: number }> {
  let inserted = 0;
  let skipped = 0;
  let failed = 0;
  try {
    await ensureEventLogTables();
    const db = await getDb();
    for (const event of events.slice(0, EVENT_LOG_MAX_PER_RUN)) {
      const id = event.id;
      const at = typeof event.timestamp === "number" ? event.timestamp : Number.NaN;
      if (!id || !Number.isFinite(at) || typeof event.lat !== "number" || typeof event.lng !== "number" || !event.kind) {
        skipped += 1;
        continue;
      }
      try {
        const res = await db.run(sql`
          INSERT OR IGNORE INTO convergence_followup_events
            (id, at, lat, lng, title, topic_text, source_tier, verified, confirmed, kind, source_label, url, recorded_at)
          VALUES
            (${id}, ${at}, ${event.lat}, ${event.lng}, ${event.title}, ${event.topicText ?? null},
             ${typeof event.sourceTier === "number" ? event.sourceTier : null},
             ${event.verified === true ? 1 : 0}, ${event.confirmed === true ? 1 : 0},
             ${event.kind}, ${event.source ?? null}, ${event.url ?? null}, ${now})
        `);
        const changes = (res as { meta?: { changes?: number } } | undefined)?.meta?.changes;
        if (typeof changes === "number" && changes > 0) inserted += 1;
        else skipped += 1;
      } catch {
        failed += 1;
      }
    }
    try {
      await db.run(sql`DELETE FROM convergence_followup_events WHERE at < ${now - EVENT_LOG_RETENTION_MS}`);
      await db.run(sql`DELETE FROM convergence_capture_runs WHERE at < ${now - CAPTURE_RUN_RETENTION_MS}`);
    } catch {
      // 지우기 실패는 다음 수집에서 다시 한다
    }
  } catch {
    failed += Math.max(1, events.length);
  }
  return { inserted, skipped, failed };
}

/** 수집이 돌았다는 기록을 남긴다. 성공하면 true */
export async function recordCaptureRun(now: number = Date.now()): Promise<boolean> {
  try {
    await ensureEventLogTables();
    const db = await getDb();
    await db.run(sql`INSERT OR IGNORE INTO convergence_capture_runs (at) VALUES (${now})`);
    return true;
  } catch {
    return false;
  }
}

/** 기록장의 사건을 읽는다. 표를 못 읽으면 예외를 던진다(호출부가 정한다) */
export async function loadLoggedEvents(sinceMs: number, untilMs: number): Promise<FollowupEventInput[]> {
  await ensureEventLogTables();
  const db = await getDb();
  const rows = await db.all<EventRow>(sql`
    SELECT id, at, lat, lng, title, topic_text, source_tier, verified, confirmed, kind, source_label, url
    FROM convergence_followup_events
    WHERE at >= ${sinceMs} AND at <= ${untilMs}
    ORDER BY at ASC
    LIMIT ${EVENT_LOG_READ_ROWS}
  `);
  const out: FollowupEventInput[] = [];
  for (const row of rows) {
    const event = rowToEvent(row);
    if (event) out.push(event);
  }
  return out;
}

/** 수집 실행 시각(오름차순)을 읽는다. 표를 못 읽으면 예외를 던진다 */
export async function loadCaptureRuns(sinceMs: number): Promise<number[]> {
  await ensureEventLogTables();
  const db = await getDb();
  const rows = await db.all<{ at: number }>(sql`
    SELECT at FROM convergence_capture_runs WHERE at >= ${sinceMs} ORDER BY at ASC LIMIT 20000
  `);
  return rows.map((r) => Number(r.at)).filter((n) => Number.isFinite(n));
}

/** 수집이 처음 돈 시각(epoch ms). 기록이 없거나 표를 못 읽으면 null */
export async function loadCaptureSince(): Promise<number | null> {
  try {
    await ensureEventLogTables();
    const db = await getDb();
    const rows = await db.all<{ at: number | null }>(sql`SELECT MIN(at) AS at FROM convergence_capture_runs`);
    const at = rows[0]?.at;
    return at == null || !Number.isFinite(Number(at)) ? null : Number(at);
  } catch {
    return null;
  }
}
