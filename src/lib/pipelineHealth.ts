import { buildIodaAlertsUrl, IODA_SITE } from "@/lib/internetOutages";
import { readPaidApiGuardStatus, type PaidApiGuardStatus } from "@/lib/paidApiGuard";
import {
  readDataFreshness,
  summarizeFreshness,
  type DataFreshnessCheck,
  type FreshnessSummary,
} from "@/lib/dataFreshness";

/**
 * 실시간 파이프라인 생존 상태 — 무료 1차 출처 다섯 곳을 실제로 찔러 결과를 적는다.
 *
 * 이 파일이 지키는 선
 *  - 상태는 **실제 응답**에서만 나온다. 응답을 못 받았으면 `down`·`ok:false`이고,
 *    추측으로 `ok`를 만들지 않는다. 지연(ms)·HTTP 코드·확인 시각도 실제 값만 남긴다.
 *  - `ok`      = 2xx 응답이고 기대한 모양(JSON 배열 등)이며 기준 시간 안에 왔다
 *  - `degraded`= 2xx 이지만 모양이 깨졌거나(파싱 실패·기대 필드 없음) 응답이 느리다
 *  - `down`    = 2xx 가 아니다 (네트워크 오류·시간 초과·4xx/5xx)
 *  - 한 출처가 실패해도 나머지 상태는 그대로 내려 준다. 실패한 출처만 `ok:false`다.
 *  - 결과는 5분 기억한다. 같은 5분 안의 요청은 상류를 다시 부르지 않는다.
 *
 * 상류 주소는 저장소에서 이미 쓰는 것과 같은 곳이다 — `src/data/sourceCatalog.ts`,
 * `src/app/api/usgs-quakes/route.ts`, `src/lib/officialDocs/federalRegister.ts`,
 * `src/lib/internetOutages.ts`, `src/lib/adsbWarmFetch.ts`.
 */

export const HEALTH_CACHE_TTL_MS = 5 * 60_000;
/** 상류 요청 제한 시간. 한 출처가 멈춰도 전체 응답이 이 안에서 끝난다(동시에 찌른다) */
export const PROBE_TIMEOUT_MS = 7_000;
/** 이보다 느리면 살아 있지만 `degraded`로 적는다 */
export const DEGRADED_LATENCY_MS = 4_000;

const USER_AGENT = "StraitDesk/1.0 (+https://conflict-view.vercel.app; primary-source health check)";

export const PIPELINE_SOURCE_IDS = [
  "usgs",
  "federal-register",
  "ioda",
  "polymarket-gamma",
  "adsb-lol",
] as const;

export type PipelineSourceId = (typeof PIPELINE_SOURCE_IDS)[number];
export type PipelineHealthStatus = "ok" | "degraded" | "down";

export type PipelineSourceMeta = {
  id: PipelineSourceId;
  nameKo: string;
  nameEn: string;
  /** 사람이 읽는 원천 사이트 */
  siteUrl: string;
  /** 이번 확인에 실제로 찌른 원문 API 주소 */
  apiUrl: string;
  /** 상류 갱신 주기 */
  cadenceKo: string;
  cadenceEn: string;
  /** 우리 제품에서 이 출처를 쓰는 곳 */
  useKo: string;
  useEn: string;
};

export type PipelineSourceHealth = PipelineSourceMeta & {
  status: PipelineHealthStatus;
  /** status === "ok" 일 때만 true */
  ok: boolean;
  httpStatus: number | null;
  /** 응답을 받았을 때까지 걸린 시간. 응답 자체를 못 받았으면 null */
  latencyMs: number | null;
  /** 마지막 확인 시각 (ISO 8601) */
  checkedAt: string;
  /** 실패·저하 이유 코드. 정상이면 null */
  error: string | null;
};

export type PipelineHealthSummary = {
  total: number;
  ok: number;
  degraded: number;
  down: number;
};

export type PipelineHealthPayload = {
  /** 상태 보고서를 만들었으면 true. 라우트 자체가 실패하면 false */
  ok: boolean;
  /** 다섯 곳 모두 ok 이고, 핵심 데이터 신선도(`freshness`)도 모두 ok */
  allOk: boolean;
  checkedAt: string;
  /** 5분 기억에서 꺼냈는가 */
  cached: boolean;
  cacheTtlMs: number;
  sources: PipelineSourceHealth[];
  summary: PipelineHealthSummary;
  /**
   * 유료 API 일일 상한 상태(UTC) — 유료 원천이 상한에 닿았는지 상태줄이 읽는다.
   * 가드가 꺼져 있거나 저장소를 못 읽으면 null. 이 필드가 없던 응답도 받는다.
   */
  paidApi?: PaidApiGuardStatus | null;
  /**
   * 우리가 받아 둔 핵심 데이터의 신선도 — 핵심 해역 선박 수·가장 새 위치, 에너지 선물 기준일.
   * 출처에 요청이 닿아도 데이터가 비었거나 묵었으면 여기서 드러난다(2026-12-20). 이 필드가 없던 응답도 받는다.
   */
  freshness?: DataFreshnessCheck[];
  freshnessSummary?: FreshnessSummary;
};

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

type ProbeSpec = {
  id: PipelineSourceId;
  nameKo: string;
  nameEn: string;
  siteUrl: string;
  cadenceKo: string;
  cadenceEn: string;
  useKo: string;
  useEn: string;
  probeUrl: (nowMs: number) => string;
  /** 응답 JSON이 이 출처의 피드 모양인지 */
  hasExpectedShape: (json: unknown) => boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 무료 1차 출처. 키가 필요 없고, 우리 제품이 실제로 읽는 곳만 둔다.
 * 순서는 화면에 보이는 순서 그대로다.
 */
const PROBE_SPECS: readonly ProbeSpec[] = [
  {
    id: "usgs",
    nameKo: "미 지질조사국(USGS) 지진",
    nameEn: "US Geological Survey (USGS) Earthquakes",
    siteUrl: "https://earthquake.usgs.gov/",
    cadenceKo: "지진 발생 즉시 · FDSN 실시간 피드",
    cadenceEn: "Continuous · FDSN live feed",
    useKo: "사건 파일 지진 교차검증",
    useEn: "Case-file quake cross-check",
    probeUrl: () =>
      "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minmagnitude=4&limit=1&orderby=time",
    hasExpectedShape: (json) => isRecord(json) && Array.isArray(json.features),
  },
  {
    id: "federal-register",
    nameKo: "미국 연방관보",
    nameEn: "U.S. Federal Register",
    siteUrl: "https://www.federalregister.gov/",
    cadenceKo: "평일 매일 공시 · API 실시간 조회",
    cadenceEn: "Daily on weekdays · live API",
    useKo: "공식 문서·제재 원문 피드",
    useEn: "Official documents feed",
    probeUrl: () =>
      "https://www.federalregister.gov/api/v1/documents.json?per_page=1&order=newest",
    hasExpectedShape: (json) => isRecord(json) && Array.isArray(json.results),
  },
  {
    id: "ioda",
    nameKo: "조지아텍 인터넷 차단 감시(IODA)",
    nameEn: "Georgia Tech IODA Internet Outages",
    siteUrl: `${IODA_SITE}/`,
    cadenceKo: "10분 간격 표본",
    cadenceEn: "10-minute samples",
    useKo: "국가 단위 인터넷 차단 경보",
    useEn: "Country-level outage alerts",
    // 최근 24시간 창에서 1건만 — 응답 크기를 작게 두고 상류 부담을 줄인다
    probeUrl: (nowMs) => buildIodaAlertsUrl(nowMs / 1000 - 86_400, nowMs / 1000, 1),
    hasExpectedShape: (json) => isRecord(json) && Array.isArray(json.data),
  },
  {
    id: "polymarket-gamma",
    nameKo: "Polymarket 예측시장",
    nameEn: "Polymarket prediction market",
    siteUrl: "https://polymarket.com/",
    cadenceKo: "실시간 호가·확률",
    cadenceEn: "Live odds and prices",
    useKo: "예측시장 확률·급변 알림",
    useEn: "Prediction-market odds and spike alerts",
    probeUrl: () => "https://gamma-api.polymarket.com/events?limit=1&active=true&closed=false",
    hasExpectedShape: (json) => Array.isArray(json),
  },
  {
    id: "adsb-lol",
    nameKo: "항공기 실시간 항적(ADS-B) 군용기",
    nameEn: "Military aircraft tracking (ADS-B)",
    siteUrl: "https://adsb.lol/",
    cadenceKo: "수초~수십초 · ADS-B 수신",
    cadenceEn: "Every few seconds · ADS-B receivers",
    useKo: "군용기·공중급유기 항적",
    useEn: "Military and tanker tracks",
    probeUrl: () => "https://api.adsb.lol/v2/mil",
    hasExpectedShape: (json) => isRecord(json) && Array.isArray(json.ac),
  },
];

function metaOf(spec: ProbeSpec, nowMs: number): PipelineSourceMeta {
  return {
    id: spec.id,
    nameKo: spec.nameKo,
    nameEn: spec.nameEn,
    siteUrl: spec.siteUrl,
    apiUrl: spec.probeUrl(nowMs),
    cadenceKo: spec.cadenceKo,
    cadenceEn: spec.cadenceEn,
    useKo: spec.useKo,
    useEn: spec.useEn,
  };
}

/**
 * 출처 하나를 실제로 찌른다. 어떤 실패에도 던지지 않고 `down` 결과를 돌려준다 —
 * 화면이 만든 상태를 받지 않도록, 결과는 이 함수의 응답에서만 나온다.
 */
export async function probeSource(
  spec: ProbeSpec,
  nowMs: number,
  fetchImpl: FetchLike = fetch,
  timeoutMs: number = PROBE_TIMEOUT_MS,
): Promise<PipelineSourceHealth> {
  const meta = metaOf(spec, nowMs);
  const checkedAt = new Date(nowMs).toISOString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();

  const result = (
    status: PipelineHealthStatus,
    fields: { httpStatus?: number | null; latencyMs?: number | null; error?: string | null },
  ): PipelineSourceHealth => ({
    ...meta,
    status,
    ok: status === "ok",
    httpStatus: fields.httpStatus ?? null,
    latencyMs: fields.latencyMs ?? null,
    checkedAt,
    error: fields.error ?? null,
  });

  try {
    const res = await fetchImpl(meta.apiUrl, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: controller.signal,
      cache: "no-store",
    });
    const httpStatus = res.status;

    if (!res.ok) {
      return result("down", {
        httpStatus,
        latencyMs: Math.max(0, Date.now() - started),
        error: `http_${httpStatus}`,
      });
    }

    let json: unknown;
    try {
      json = await res.json();
    } catch {
      return result("degraded", {
        httpStatus,
        latencyMs: Math.max(0, Date.now() - started),
        error: "invalid_json",
      });
    }

    const latencyMs = Math.max(0, Date.now() - started);
    if (!spec.hasExpectedShape(json)) {
      return result("degraded", { httpStatus, latencyMs, error: "unexpected_shape" });
    }
    if (latencyMs > DEGRADED_LATENCY_MS) {
      return result("degraded", { httpStatus, latencyMs, error: "slow" });
    }
    return result("ok", { httpStatus, latencyMs, error: null });
  } catch {
    // AbortController가 끊었으면 시간 초과, 아니면 네트워크 오류. 응답을 받지 못했으므로 latency는 null
    return result("down", {
      httpStatus: null,
      latencyMs: null,
      error: controller.signal.aborted ? "timeout" : "network",
    });
  } finally {
    clearTimeout(timer);
  }
}

let cache: { at: number; payload: PipelineHealthPayload } | null = null;

/** 테스트가 5분 기억을 비운다 */
export function __resetPipelineHealthCacheForTests(): void {
  cache = null;
}

export async function getPipelineHealth(
  options: {
    fetchImpl?: FetchLike;
    nowMs?: number;
    timeoutMs?: number;
    bypassCache?: boolean;
    /** 테스트가 D1·시세 대신 넣는다 */
    readFreshness?: (nowMs: number) => Promise<DataFreshnessCheck[]>;
  } = {},
): Promise<PipelineHealthPayload> {
  const nowMs = options.nowMs ?? Date.now();

  if (
    !options.bypassCache &&
    cache &&
    nowMs >= cache.at &&
    nowMs - cache.at < HEALTH_CACHE_TTL_MS
  ) {
    return { ...cache.payload, cached: true };
  }

  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const checkedAt = new Date(nowMs).toISOString();

  const readFreshness = options.readFreshness ?? ((now: number) => readDataFreshness(now));
  const freshnessPromise = readFreshness(nowMs).catch(() => [] as DataFreshnessCheck[]);

  const sources = await Promise.all(
    PROBE_SPECS.map(async (spec) => {
      try {
        return await probeSource(spec, nowMs, fetchImpl, options.timeoutMs);
      } catch {
        // probeSource는 던지지 않지만, 예상 밖 오류가 나도 남의 상태를 지어내지 않는다
        return {
          ...metaOf(spec, nowMs),
          status: "down" as const,
          ok: false,
          httpStatus: null,
          latencyMs: null,
          checkedAt,
          error: "probe_error",
        };
      }
    }),
  );

  const summary: PipelineHealthSummary = { total: sources.length, ok: 0, degraded: 0, down: 0 };
  for (const source of sources) summary[source.status] += 1;

  // 유료 API 상한 상태는 상류를 찌르지 않고 D1 카운터만 읽는다 (가드 꺼짐·저장소 실패면 null)
  const paidApi = await readPaidApiGuardStatus({ now: nowMs });

  const freshness = await freshnessPromise;
  const freshnessSummary = summarizeFreshness(freshness);

  const payload: PipelineHealthPayload = {
    ok: true,
    allOk: summary.ok === summary.total && freshnessSummary.ok === freshnessSummary.total,
    checkedAt,
    cached: false,
    cacheTtlMs: HEALTH_CACHE_TTL_MS,
    sources,
    summary,
    paidApi,
    freshness,
    freshnessSummary,
  };
  cache = { at: nowMs, payload };
  return payload;
}
