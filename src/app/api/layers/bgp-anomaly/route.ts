/**
 * 「BGP 경로 이상」 레이어 — AS별 공지 프리픽스(v4·v6)와 RIS 피어 가시성을 지금과
 * 기준선(기본 24시간 전)에서 맞대어 급감·급증을 관측 사실로 내보낸다.
 *
 * 추가 유료 API 0건 · LLM 0원. 원천은 RIPEstat 공개 Data API(`routing-history`) 하나뿐이다 —
 * 한 AS당 요청 1회로 현재(query_endtime)와 기준선(query_endtime − baselineHours)을 같은 기준으로 재구성한다.
 * 실접속 검증(2026-12-26, 무인증): routing-history 200 · 0.7~2.4초. routing-status의 과거 timestamp 조회는
 * 13~45초·타임아웃이 나서 기준선 원천으로 쓰지 않았다. Cloudflare Radar 공개 API는 토큰 없이 400으로 거절됐다.
 *
 * 가시성 = 그 시각 활성 프리픽스들의 `full_peers_seeing` 평균 ÷ `latest_max_ff_peers`(전체 풀피드 RIS 피어).
 *
 * 감시 대상은 국가가 아니라 AS 번호 목록이다 — `?asns=AS3356,AS1299` · 환경변수
 * `BGP_ANOMALY_ASNS` · 기본 목록 순으로 정하고, 어느 쪽이든 같은 판정을 한다.
 * 상류가 실패한 AS는 빼고 `failures`에 남긴다. 판정할 수 없으면 값을 지어내지 않고
 * `status: "insufficient_history"`(또는 전부 실패 시 `unavailable`)로 돌려준다.
 */
import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  BGP_ANOMALY_ATTRIBUTION,
  BGP_ANOMALY_BASELINE_HOURS_DEFAULT,
  BGP_ANOMALY_BASELINE_HOURS_MAX,
  BGP_ANOMALY_BASELINE_HOURS_MIN,
  BGP_ANOMALY_COMMERCIAL_NOTE,
  BGP_ANOMALY_DEFAULT_ASNS,
  BGP_ANOMALY_SOURCE_URL,
  detectBgpAnomalies,
  loadBgpAnomalyScan,
  parseBgpAnomalyEnvList,
  parseBgpResourceList,
  resolveBgpAnomalyOptions,
  summarizeBgpAnomalies,
  type BgpAnomalyFetchFailure,
  type BgpAnomalyStatus,
  type BgpAnomalySummary,
  type BgpResourceAssessment,
  type ResolvedBgpAnomalyOptions,
} from "@/lib/bgpAnomaly";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROUTE = "/api/layers/bgp-anomaly";
const CACHE_TTL_MS = 5 * 60_000;
/** 메모리 TTL 캐시 상한 — 쿼리로 임의 AS 목록이 들어와도 메모리가 무한히 늘지 않게 */
const CACHE_MAX_ENTRIES = 32;
const LAYER_HEADERS = publicCacheHeaders({ sMaxAge: 120, swr: 240 });

type CacheEntry = { expiresAt: number; value: BgpAnomalyLayerPayload };
const cache = new Map<string, CacheEntry>();

function cacheGet(key: string): BgpAnomalyLayerPayload | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function cacheSet(key: string, value: BgpAnomalyLayerPayload): void {
  while (cache.size >= CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
}

export type BgpAnomalyLayerStatus = BgpAnomalyStatus | "unavailable";

export type BgpAnomalyLayerPayload = {
  ok: boolean;
  cached: boolean;
  status: BgpAnomalyLayerStatus;
  generatedAt: string;
  source: "ripestat:routing-history";
  watchlist: string[];
  watchlistSource: "query" | "env" | "default";
  ignoredResources: string[];
  baselineHours: number;
  thresholds: ResolvedBgpAnomalyOptions;
  stats: BgpAnomalySummary & { failed: number };
  /** watch·anomaly로 올라온 AS 수 */
  count: number;
  results: BgpResourceAssessment[];
  signals: BgpResourceAssessment[];
  failures: BgpAnomalyFetchFailure[];
  sourceUrl: string;
  attribution: string;
  commercialNote: string;
  note: string;
  limitations: string[];
  error?: string;
};

const LIMITATIONS = [
  "RIPEstat routing-history의 스냅숏 경계는 8시간(00·08·16 UTC)이고 최신 값(query_endtime)도 몇 시간 늦을 수 있다. 분 단위 경로 이상은 잡지 못한다.",
  "기준선은 query_endtime에서 baselineHours 전 시점 하나다. 요일·시간대별 평시 변동을 평균하지 않으므로 정기 점검·주말 같은 주기 변동에 약하다.",
  "가시성은 활성 프리픽스별 full_peers_seeing 평균 ÷ latest_max_ff_peers다. 전체 피어 수는 최신 스냅숏 값 하나를 기준선 비율에도 쓰므로, 그 사이 전체 피어가 1~2명 바뀌면 0.3~0.6% 오차가 낀다.",
  "프리픽스 수와 가시성만 본다. 개별 프리픽스의 하이재킹·경로 누출(AS 경로 변경)은 구분하지 못한다.",
  "가시성은 RIPE RIS 풀피드 피어 기준이며 전 세계 모든 경로를 대표하지 않는다.",
  "감시 대상은 기본 ASN 목록·?asns= 쿼리·BGP_ANOMALY_ASNS 환경변수로 정한다. 국가를 하드코딩하지 않는다.",
  "이 신호는 관측 사실만 말한다. 정전·하이재킹·차단 같은 원인은 판정하지 않는다.",
];

function parseBaselineHours(raw: string | null): number {
  if (raw == null || raw.trim() === "") return BGP_ANOMALY_BASELINE_HOURS_DEFAULT;
  const n = Number(raw);
  if (!Number.isFinite(n)) return BGP_ANOMALY_BASELINE_HOURS_DEFAULT;
  return Math.min(BGP_ANOMALY_BASELINE_HOURS_MAX, Math.max(BGP_ANOMALY_BASELINE_HOURS_MIN, Math.round(n)));
}

function resolveWatchlist(searchParams: URLSearchParams): {
  watchlist: string[];
  source: "query" | "env" | "default";
  ignored: string[];
} {
  const ignored: string[] = [];
  const queryRaw = searchParams.get("asns");
  if (queryRaw != null && queryRaw.trim() !== "") {
    const parsed = parseBgpResourceList(queryRaw);
    ignored.push(...parsed.ignored);
    if (parsed.resources.length > 0) {
      return { watchlist: parsed.resources, source: "query", ignored };
    }
  }
  const envList = parseBgpAnomalyEnvList(process.env.BGP_ANOMALY_ASNS);
  if (envList.length > 0) {
    return { watchlist: envList, source: "env", ignored };
  }
  return { watchlist: [...BGP_ANOMALY_DEFAULT_ASNS], source: "default", ignored };
}

function buildNote(
  status: BgpAnomalyLayerStatus,
  stats: BgpAnomalySummary & { failed: number },
  watchlist: string[],
  baselineHours: number,
): string {
  if (status === "unavailable") {
    return "RIPEstat routing-history에 닿지 못해 판정하지 않았습니다.";
  }
  if (watchlist.length === 0) {
    return "감시할 AS가 없어 판정하지 않았습니다.";
  }
  if (status === "insufficient_history") {
    return `감시 AS ${watchlist.length}곳 중 기준선·현재 스냅숏을 갖춘 곳이 없어 판정하지 않았습니다(기준선 ${baselineHours}시간 전).`;
  }
  if (status === "anomaly" || status === "watch") {
    return `감시 AS ${stats.total}곳 중 ${stats.anomaly + stats.watch}곳에서 기준선(${baselineHours}시간 전) 대비 프리픽스·가시성 변동이 기준을 넘었습니다. 원인은 미확인입니다.`;
  }
  return `감시 AS ${stats.total}곳을 기준선(${baselineHours}시간 전)과 비교했고 기준을 넘은 변동은 없습니다.`;
}

function unavailablePayload(nowMs: number, message: string, watchlist: string[], source: "query" | "env" | "default", ignored: string[], baselineHours: number): BgpAnomalyLayerPayload {
  return {
    ok: false,
    cached: false,
    status: "unavailable",
    generatedAt: new Date(nowMs).toISOString(),
    source: "ripestat:routing-history",
    watchlist,
    watchlistSource: source,
    ignoredResources: ignored,
    baselineHours,
    thresholds: resolveBgpAnomalyOptions(),
    stats: { status: "insufficient_history", total: 0, anomaly: 0, watch: 0, normal: 0, insufficientHistory: 0, failed: 0 },
    count: 0,
    results: [],
    signals: [],
    failures: [],
    sourceUrl: BGP_ANOMALY_SOURCE_URL,
    attribution: BGP_ANOMALY_ATTRIBUTION,
    commercialNote: BGP_ANOMALY_COMMERCIAL_NOTE,
    note: "RIPEstat routing-history에 닿지 못해 판정하지 않았습니다.",
    limitations: [...LIMITATIONS],
    error: message,
  };
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.bgpRouting);
  if (limited) return limited;

  const nowMs = Date.now();
  const searchParams = new URL(request.url).searchParams;
  const { watchlist, source, ignored } = resolveWatchlist(searchParams);
  const baselineHours = parseBaselineHours(searchParams.get("baselineHours"));
  const thresholds = resolveBgpAnomalyOptions();

  const cacheKey = `layers:bgp-anomaly:v1:${baselineHours}:${watchlist.join(",")}`;
  const hit = cacheGet(cacheKey);
  if (hit) {
    return NextResponse.json({ ...hit, cached: true }, { headers: hit.ok ? LAYER_HEADERS : NO_STORE_HEADERS });
  }

  try {
    const scan = await loadBgpAnomalyScan({ resources: watchlist, baselineHours });
    const results = detectBgpAnomalies(scan.currentSnapshots, scan.baselineSnapshots);
    const summary = summarizeBgpAnomalies(results);
    const failed = scan.failures.length;
    const status: BgpAnomalyLayerStatus =
      scan.currentSnapshots.length === 0 ? "unavailable" : summary.status;
    const signals = results.filter((r) => r.status === "anomaly" || r.status === "watch");
    const stats = { ...summary, failed };

    const payload: BgpAnomalyLayerPayload = {
      ok: status !== "unavailable",
      cached: false,
      status,
      generatedAt: new Date(nowMs).toISOString(),
      source: "ripestat:routing-history",
      watchlist: scan.watchlist,
      watchlistSource: source,
      ignoredResources: ignored,
      baselineHours: scan.baselineHours,
      thresholds,
      stats,
      count: signals.length,
      results,
      signals,
      failures: scan.failures,
      sourceUrl: BGP_ANOMALY_SOURCE_URL,
      attribution: BGP_ANOMALY_ATTRIBUTION,
      commercialNote: BGP_ANOMALY_COMMERCIAL_NOTE,
      note: buildNote(status, stats, scan.watchlist, baselineHours),
      limitations: [...LIMITATIONS],
      ...(status === "unavailable" ? { error: scan.failures[0]?.error ?? "upstream_failed" } : {}),
    };

    if (payload.ok) {
      cacheSet(cacheKey, payload);
    } else {
      logApiRoute(ROUTE, "error", "upstream_failed", { message: payload.error ?? "unknown" });
    }

    return NextResponse.json(payload, { headers: payload.ok ? LAYER_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "BGP 경로 이상 자료를 불러오지 못했습니다");
    logApiRoute(ROUTE, "error", "build_failed", { message });
    return NextResponse.json(
      unavailablePayload(nowMs, message, watchlist, source, ignored, baselineHours),
      { headers: NO_STORE_HEADERS },
    );
  }
}
