import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { apiStubResponse } from "@/lib/apiStub";
import { authorizeCronRequest } from "@/lib/auth/cronAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const execFileAsync = promisify(execFile);
const ROOT = process.cwd();
const STATUS_PATH = path.join(ROOT, "public", "data", "sync-status.json");
const LOCK_PATH = path.join(ROOT, "public", "data", ".sync.lock");

const STALE_MS = Number(process.env.SYNC_STALE_MS || 6 * 60 * 60 * 1000);
const MIN_INTERVAL_MS = Number(process.env.SYNC_MIN_INTERVAL_MS || 15 * 60 * 1000);

function readStatus() {
  try {
    if (!fs.existsSync(STATUS_PATH)) {
      return {
        running: false,
        lastSuccessAt: null,
        staleMs: STALE_MS,
        source: "never-synced",
      };
    }
    return JSON.parse(fs.readFileSync(STATUS_PATH, "utf8")) as Record<string, unknown>;
  } catch {
    return { running: false, lastSuccessAt: null, error: "status-parse-failed" };
  }
}

/** 실행 상태 파일의 `running: true` 를 살아 있는 실행으로 볼 최대 나이 */
export const RUN_STATUS_MAX_AGE_MS = 20 * 60 * 1000;

/**
 * 상태 파일은 오래되어도 `running: true` 가 그대로 남는다(커밋된 public/data/sync-status.json 이
 * 2026-07 처럼 몇 달 전 값). 그걸 살아 있는 실행으로 읽으면 모든 방문자가 `useDataSync` 로
 * `/api/data-sync` 를 8초마다 40번까지 다시 부른다 — 최신 상태 갱신 시각이 있을 때만 running 으로 친다.
 */
export function isSyncStatusRunning(status: Record<string, unknown>, now = Date.now()): boolean {
  if (status.running !== true) return false;
  const stamp =
    typeof status.updatedAt === "string"
      ? status.updatedAt
      : typeof status.lastStartAt === "string"
        ? status.lastStartAt
        : null;
  if (!stamp) return false;
  const at = new Date(stamp).getTime();
  if (!Number.isFinite(at)) return false;
  const age = now - at;
  return age >= -60_000 && age < RUN_STATUS_MAX_AGE_MS;
}

function isLockActive() {
  if (!fs.existsSync(LOCK_PATH)) return false;
  const age = Date.now() - fs.statSync(LOCK_PATH).mtimeMs;
  return age < RUN_STATUS_MAX_AGE_MS;
}

function isStale(status: Record<string, unknown>) {
  const last = status.lastSuccessAt;
  if (typeof last !== "string" || !last) return true;
  const age = Date.now() - new Date(last).getTime();
  return !Number.isFinite(age) || age >= STALE_MS;
}

function tooSoon(status: Record<string, unknown>) {
  const lastStart = status.lastStartAt || status.lastSuccessAt;
  if (typeof lastStart !== "string" || !lastStart) return false;
  const age = Date.now() - new Date(lastStart).getTime();
  return Number.isFinite(age) && age < MIN_INTERVAL_MS;
}

export async function GET() {
  const stub = apiStubResponse("data-sync-get");
  if (stub) return stub;

  const status = readStatus();
  const stale = isStale(status);
  const lock = isLockActive() || isSyncStatusRunning(status);
  return NextResponse.json({
    ok: true,
    stale,
    running: lock,
    staleMs: STALE_MS,
    minIntervalMs: MIN_INTERVAL_MS,
    status,
    sources: {
      tensions: "curated regional seeds (re-merged on sync)",
      liveApis: ["GDELT", "ADS-B", "AIS"],
    },
    fetchedAt: new Date().toISOString(),
  });
}

/**
 * Trigger sync pipeline.
 * Query/body:
 *  - force=1
 *  - mode=quick|default|full
 *  - dry=1  → status only, no exec
 */
export async function POST(request: Request) {
  const stub = apiStubResponse("data-sync-post", request);
  if (stub) return stub;

  // 이 라우트는 최대 15분짜리 Node 자식 프로세스를 기동하고 유료 외부 API 쿼터를
  // 소모한다. force=1 은 스테일·최소간격 검사를 모두 우회하므로 무인증 노출 시
  // 자원 고갈 벡터가 된다 → cron 시크릿 게이트 필수 (fail-closed).
  if (!authorizeCronRequest(request, ["INGEST_CRON_SECRET", "DATA_SYNC_SECRET"])) {
    return NextResponse.json(
      { ok: false, error: "unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const url = new URL(request.url);
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const force =
    url.searchParams.get("force") === "1" ||
    body.force === true ||
    body.force === "1";
  const dry = url.searchParams.get("dry") === "1" || body.dry === true;
  const mode =
    (url.searchParams.get("mode") as string) ||
    (typeof body.mode === "string" ? body.mode : "default");

  const status = readStatus();
  const lock = isLockActive() || isSyncStatusRunning(status);

  if (lock) {
    return NextResponse.json(
      { ok: false, skipped: true, reason: "already-running", status },
      { status: 409 },
    );
  }

  if (!force && !isStale(status)) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: "fresh",
      status,
    });
  }

  if (!force && tooSoon(status)) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: "rate-limited",
      minIntervalMs: MIN_INTERVAL_MS,
      status,
    });
  }

  if (dry) {
    return NextResponse.json({ ok: true, dry: true, wouldRun: true, mode, status });
  }

  // Mark running before spawn so GET/poll clients don't race.
  try {
    fs.mkdirSync(path.dirname(STATUS_PATH), { recursive: true });
    fs.writeFileSync(LOCK_PATH, String(process.pid));
    const started = {
      ...status,
      running: true,
      lastStartAt: new Date().toISOString(),
      mode,
    };
    fs.writeFileSync(STATUS_PATH, JSON.stringify(started, null, 2));
  } catch {
    // ignore pre-write failures; script still writes its own status
  }

  const args = ["scripts/sync-live-data.js"];
  if (force) args.push("--force");
  if (mode === "quick") args.push("--quick");
  if (mode === "full") {
    args.push("--with-gdelt");
  }

  // Fire and forget so HTTP doesn't sit for minutes; client polls GET.
  void execFileAsync(process.execPath, args, {
    cwd: ROOT,
    timeout: 15 * 60 * 1000,
    env: { ...process.env, SYNC_FORCE: force ? "1" : process.env.SYNC_FORCE },
  }).catch((error: Error) => {
    try {
      const prev = readStatus();
      fs.writeFileSync(
        STATUS_PATH,
        JSON.stringify(
          {
            ...prev,
            running: false,
            lastError: error.message,
            lastFailAt: new Date().toISOString(),
          },
          null,
          2,
        ),
      );
      if (fs.existsSync(LOCK_PATH)) fs.unlinkSync(LOCK_PATH);
    } catch {
      // ignore
    }
  });

  return NextResponse.json({
    ok: true,
    started: true,
    mode,
    message: "sync started — poll GET /api/data-sync",
    status: { ...status, running: true, lastStartAt: new Date().toISOString() },
  });
}
