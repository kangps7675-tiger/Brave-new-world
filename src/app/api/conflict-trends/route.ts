import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import {
  buildTrendPayload,
  gdeltTimelineUrl,
  isTrendScope,
  parseGdeltTimeline,
  seriesForScope,
  type RawPoint,
  type TrendScopeId,
  type TrendSeriesDef,
} from "@/lib/conflictTrends";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/conflict-trends?scope=world|fronts|local&days=30
 *
 * GDELT 2.0 DOC API로 전선별 '최근 30일 보도 빈도'를 집계한다.
 *
 * GDELT는 IP당 5초에 1회만 받아 준다(429). 그래서
 *  - 한 번에 한 질의만, 호출 간 5.2초 간격으로 내보내고(인스턴스 안에서 직렬화)
 *  - 결과는 인스턴스 메모리에 30분, 응답은 CDN에 30분 담는다.
 * 화면은 scope를 world → fronts → local 순서로 차례로 부른다. 첫 요청이
 * 30초 안에 다 못 채우면 채운 것만 주고, 남은 수(`remaining`)를 알려 준다.
 */
const SERIES_TTL_MS = 30 * 60_000;
const MIN_GAP_MS = 5_200;
/** 전선 5개(호출 간 5.2초 + 응답)가 한 번에 끝나는 폭 */
const REQUEST_DEADLINE_MS = 30_000;
const RETRY_WAIT_MS = 6_000;
const GDELT_UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";

type FetchOutcome = { points: RawPoint[]; stale?: boolean } | { error: string };

/** TTL이 지나도 GDELT가 응답하지 않으면 마지막으로 받은 값을 계속 쓴다 */
const lastGood = new Map<string, RawPoint[]>();

let lastCallAt = 0;
let queue: Promise<unknown> = Promise.resolve();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** GDELT 호출은 인스턴스 전체에서 한 줄로 세운다 (동시에 나가면 서로 429를 만든다) */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function fetchTimeline(query: string, days: number, deadline: number): Promise<FetchOutcome> {
  const url = gdeltTimelineUrl(query, days);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (Date.now() > deadline) return { error: "timeout" };
    const wait = Math.max(0, lastCallAt + MIN_GAP_MS - Date.now());
    if (wait > 0) await sleep(wait);
    if (Date.now() > deadline) return { error: "timeout" };
    lastCallAt = Date.now();
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": GDELT_UA, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });
      if (res.status === 429 || res.status === 503) {
        // 남은 시간을 넘기지 않는 선에서만 쉰다
        await sleep(Math.min(RETRY_WAIT_MS, Math.max(0, deadline - Date.now())));
        continue;
      }
      if (!res.ok) return { error: `http_${res.status}` };
      const json = await res.json().catch(() => null);
      const points = parseGdeltTimeline(json);
      if (points.length === 0) return { error: "empty" };
      return { points };
    } catch {
      await sleep(1_200);
    }
  }
  return { error: "rate_limited" };
}

async function readSeries(
  def: TrendSeriesDef,
  days: number,
  deadline: number,
): Promise<FetchOutcome> {
  const key = `conflict-trends:${def.id}:${days}d`;
  const hit = getCached<RawPoint[]>(key);
  if (hit) return { points: hit };
  const outcome = await enqueue(() => fetchTimeline(def.query, days, deadline));
  if ("points" in outcome) {
    setCached(key, outcome.points, SERIES_TTL_MS);
    lastGood.set(key, outcome.points);
    return outcome;
  }
  // GDELT가 막혀 있을 때 — 예전에 받아 둔 값이 있으면 그걸 쓰고 그렇다고 밝힌다
  const previous = lastGood.get(key);
  if (previous) return { points: previous, stale: true };
  return outcome;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const scopeRaw = searchParams.get("scope");
    const scope: TrendScopeId = isTrendScope(scopeRaw) ? scopeRaw : "world";
    const daysParam = Number(searchParams.get("days"));
    const days = Number.isFinite(daysParam)
      ? Math.min(30, Math.max(7, Math.round(daysParam)))
      : 30;

    const defs = seriesForScope(scope);
    const deadline = Date.now() + REQUEST_DEADLINE_MS;
    const points = new Map<string, RawPoint[] | { error: string }>();
    const stale: string[] = [];
    let remaining = 0;

    for (const def of defs) {
      const outcome = await readSeries(def, days, deadline);
      if ("points" in outcome) {
        points.set(def.id, outcome.points);
        if (outcome.stale) stale.push(def.id);
      } else if (outcome.error === "timeout") {
        remaining += 1;
        points.set(def.id, { error: "timeout" });
      } else {
        points.set(def.id, { error: outcome.error });
      }
    }

    const payload = buildTrendPayload({
      scope,
      defs,
      points,
      days,
      todayIso: new Date().toISOString().slice(0, 10),
      fetchedAt: new Date().toISOString(),
    });

    const headers: HeadersInit =
      payload.series.length === 0
        ? NO_STORE_HEADERS
        : remaining > 0
          ? { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=0" }
          : publicCacheHeaders({ sMaxAge: 1800, swr: 3600 });

    return NextResponse.json(
      { ...payload, remaining, stale },
      { headers },
    );
  } catch (error) {
    return NextResponse.json(
      {
        scope: "world",
        days: 30,
        series: [],
        unavailable: [],
        remaining: 0,
        fetchedAt: new Date().toISOString(),
        attribution: "GDELT 2.0 DOC API",
        stale: [],
        error: publicErrorMessage(error, "충돌 추세 집계 실패"),
      },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
