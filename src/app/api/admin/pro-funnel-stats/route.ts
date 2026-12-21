import { NextResponse } from "next/server";
import { desc, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { uiEvents } from "@/db/schema";
import {
  authorizeCaseEditor,
  hasCaseEditorSecret,
  unauthorizedResponse,
} from "@/lib/caseFile/auth";
import { ingestWorkerBase } from "@/lib/d1LiveSnapshots";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import {
  PRO_FUNNEL_EVENTS,
  aggregateProFunnelStats,
  type ProFunnelUiEventRow,
} from "@/lib/proFunnelStats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Pro 버튼 퍼널 조회 — `Authorization: Bearer <CASE_EDITOR_SECRET>` (fail-closed).
 *
 * 관리자 전용 수치라 시크릿 미설정·불일치 모두 401이다(로컬 예외 없음).
 * D1 `ui_events`에서 pro_* 5종만 읽어 최근 24h / 7d / 전체 창으로 접어 돌려준다:
 *   - 이벤트별 `uniqueVisitors`(고유 인원) · `totalEvents`(총 횟수)
 *   - `featureClicks`: 잠금 줄의 `feature`별 클릭 분포
 *
 * Vercel처럼 D1 바인딩이 없는 곳은 cron 워커 `GET /pro-funnel-stats`(Bearer INGEST_CRON_SECRET)로
 * 같은 행을 가져와 같은 순수 집계 함수로 접는다 — briefing-stats와 같은 D1→워커 폴백.
 * GET이라 미들웨어의 cross-site 쓰기 가드·sessionGuard와는 무관하고, Bearer 인증만 통과하면 된다.
 */

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const MAX_ROWS = 50_000;

type StatsSource = "d1" | "ingest-worker";

type RawWorkerRow = {
  id?: unknown;
  event?: unknown;
  metaJson?: unknown;
  meta_json?: unknown;
  createdAt?: unknown;
  created_at?: unknown;
};

function mapWorkerRows(raw: unknown): ProFunnelUiEventRow[] | null {
  if (!Array.isArray(raw)) return null;
  const rows: ProFunnelUiEventRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as RawWorkerRow;
    const event = typeof r.event === "string" ? r.event : "";
    if (!event) continue;
    const metaJson = typeof r.metaJson === "string" ? r.metaJson : typeof r.meta_json === "string" ? r.meta_json : null;
    const createdAt =
      typeof r.createdAt === "string"
        ? r.createdAt
        : typeof r.created_at === "string"
          ? r.created_at
          : "";
    const id =
      typeof r.id === "number" && Number.isFinite(r.id)
        ? r.id
        : typeof r.id === "string" && /^\d+$/.test(r.id)
          ? Number(r.id)
          : null;
    rows.push({ id, event, metaJson, createdAt });
  }
  return rows;
}

/** D1 바인딩(또는 D1 HTTP 자격증명)이 있을 때 직접 조회 */
async function readProFunnelRowsFromD1(): Promise<ProFunnelUiEventRow[] | null> {
  try {
    const db = await getDb();
    const rows = await db
      .select({
        id: uiEvents.id,
        event: uiEvents.event,
        metaJson: uiEvents.metaJson,
        createdAt: uiEvents.createdAt,
      })
      .from(uiEvents)
      .where(inArray(uiEvents.event, [...PRO_FUNNEL_EVENTS]))
      .orderBy(desc(uiEvents.createdAt), desc(uiEvents.id))
      .limit(MAX_ROWS);
    return rows.map((row) => ({
      id: row.id,
      event: row.event,
      metaJson: row.metaJson,
      createdAt: row.createdAt,
    }));
  } catch {
    return null;
  }
}

/** Vercel(D1 바인딩 없음) — cron 워커의 GET /pro-funnel-stats 로 같은 행을 읽는다 */
async function readProFunnelRowsFromWorker(): Promise<ProFunnelUiEventRow[] | null> {
  const base = ingestWorkerBase();
  if (!base) return null;
  try {
    const secret = process.env.INGEST_CRON_SECRET?.trim();
    const headers: Record<string, string> = { Accept: "application/json" };
    if (secret) headers.Authorization = `Bearer ${secret}`;
    const res = await fetch(`${base}/pro-funnel-stats?limit=${MAX_ROWS}`, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as { rows?: unknown };
    return mapWorkerRows(payload.rows);
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  // 관리자 시크릿 추측 폭주 진입 자체를 IP당 분당 30회로 제한한다.
  const limited = enforceIpRateLimit(request, RATE_PRESETS.adminSensitive);
  if (limited) return limited;

  // fail-closed — 시크릿이 없으면 개발에서도 열지 않는다
  if (!hasCaseEditorSecret() || !authorizeCaseEditor(request)) {
    return unauthorizedResponse();
  }

  let source: StatsSource = "d1";
  let rows = await readProFunnelRowsFromD1();
  if (rows === null) {
    source = "ingest-worker";
    rows = await readProFunnelRowsFromWorker();
  }
  if (rows === null) {
    return NextResponse.json(
      { ok: false, error: "stats_unavailable" },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const stats = aggregateProFunnelStats(rows, Date.now());
  return NextResponse.json(
    {
      ok: true,
      source,
      truncated: rows.length >= MAX_ROWS,
      ...stats,
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
