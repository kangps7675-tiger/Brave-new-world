/**
 * 분쟁·요충지 국가의 BGP 라우팅 표시 변화 감시.
 *
 * RIPEstat Data API의 `country-resource-stats`를 국가별로 읽는다.
 * - 키 없이 열리고, `resolution=1h`로 최근 48시간의 RIPE RIS 관측 프리픽스(v4·v6)와 ASN 수를 준다.
 * - RIPEstat은 요청 IP당 동시 8개로 제한하므로 국가 6곳을 병렬로 한 번씩만 묻는다.
 *   (라우트 메모리 캐시 5분 + CDN 캐시가 1차 방어다.)
 * - `country-routing-stats`는 자원을 “UA,IR,TW,IL,RU,PS”처럼 쉼표로 묶으면 400을 돌려주고
 *   기본 해상도가 주 단위라, 시간별 표시가 있는 `country-resource-stats`를 쓴다.
 *
 * 상류가 실패한 나라는 빼고 `failures`에 남긴다. 없는 값을 지어내지 않는다.
 * 여섯 곳 모두 실패하면 `ok:false`다.
 *
 * 라이선스: RIPEstat(RIPE NCC) 데이터는 약관 3.3에서 비상업 이용만 허용한다.
 * 재포장·재배포와 유료 서비스에 얹는 것은 RIPE NCC의 서면 허가가 필요하다(stat@ripe.net).
 * 지금 서비스는 무료 티어만 켜져 있어 출처 표기와 함께 비상업으로 쓴다.
 */

import { BGP_FOCUS } from "@/lib/facilityFocus";

export type BgpCountryCode = "UA" | "IR" | "TW" | "IL" | "RU" | "PS";

export type BgpCountry = {
  code: BgpCountryCode;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
};

/**
 * BGP 감시 국가 — 좌표는 수도 도심이 아니라 그 나라의 핵심 통신 거점(IXP·통신사 데이터센터·
 * 해저케이블 육양지)이다. 좌표·출처는 `@/lib/facilityFocus`의 `BGP_FOCUS`가 원천이다.
 */
export const BGP_COUNTRIES: readonly BgpCountry[] = [
  { code: "UA", nameKo: "우크라이나", nameEn: "Ukraine", lat: BGP_FOCUS.UA.lat, lng: BGP_FOCUS.UA.lng },
  { code: "IR", nameKo: "이란", nameEn: "Iran", lat: BGP_FOCUS.IR.lat, lng: BGP_FOCUS.IR.lng },
  { code: "TW", nameKo: "대만", nameEn: "Taiwan", lat: BGP_FOCUS.TW.lat, lng: BGP_FOCUS.TW.lng },
  { code: "IL", nameKo: "이스라엘", nameEn: "Israel", lat: BGP_FOCUS.IL.lat, lng: BGP_FOCUS.IL.lng },
  { code: "RU", nameKo: "러시아", nameEn: "Russia", lat: BGP_FOCUS.RU.lat, lng: BGP_FOCUS.RU.lng },
  { code: "PS", nameKo: "팔레스타인", nameEn: "Palestine", lat: BGP_FOCUS.PS.lat, lng: BGP_FOCUS.PS.lng },
];

export const RIPESTAT_BASE = "https://stat.ripe.net/data";
export const RIPESTAT_SITE = "https://stat.ripe.net/";
export const BGP_ATTRIBUTION = "RIPE NCC (RIPEstat)";
export const BGP_COMMERCIAL_NOTE = "RIPEstat 데이터는 비상업 이용만 허용 (유료화 전 RIPE NCC 서면 허가 필요)";

/** 24시간 변동이 이 기준을 넘으면 경보로 올린다(관측된 평시 변동은 IPv4 0.3% 안팎, IPv6 4% 안팎) */
export const BGP_THRESHOLDS = {
  /** IPv4 프리픽스 감소: 비율과 개수를 둘 다 넘어야 경보 */
  dropPct: -2,
  dropMin: 25,
  /** IPv6 프리픽스 감소 — 수가 적고 시간별 결측이 커서 기준을 더 높게 둔다 */
  v6DropPct: -6,
  v6DropMin: 40,
  /** 직전 관측(보통 1시간) 대비 급감 */
  stepDropPct: -1,
  stepDropMin: 20,
  /** IPv4 프리픽스 급증 */
  surgePct: 5,
  surgeMin: 25,
  /** IPv6 프리픽스 급증 */
  v6SurgePct: 10,
  v6SurgeMin: 50,
  /** ASN 수 변화 */
  asnChangePct: 2,
  asnChangeMin: 5,
} as const;

/** 최근 48시간을 시간별로 받는다 */
export const BGP_WINDOW_HOURS = 48;
const FETCH_TIMEOUT_MS = 12_000;
const DAY_MS = 24 * 60 * 60_000;
/** 24시간 전 기준점을 찾을 때 허용하는 오차 — 시간별 집계에 빈 시간이 있어 넉넉히 둔다 */
const BASE_TOLERANCE_MS = 6 * 60 * 60_000;

export type BgpSeriesPoint = {
  ms: number;
  v4: number;
  v6: number;
  asns: number;
};

export type BgpDelta = { delta: number; pct: number };

export type BgpAnomalyKind = "prefix-drop" | "prefix-surge" | "asn-change";

export type BgpCountrySnapshot = {
  code: BgpCountryCode;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  /** 마지막 집계 시각 (UTC ISO) */
  observedAt: string;
  /** 직전 관측과의 간격(시간) — 보통 1 */
  stepHours: number | null;
  v4: number;
  v6: number;
  asns: number;
  /** 직전 관측 대비 IPv4 프리픽스 수 변화 */
  v4Step: BgpDelta | null;
  /** 직전 관측 대비 ASN 수 변화 */
  asnsStep: BgpDelta | null;
  v4Change24h: BgpDelta | null;
  v6Change24h: BgpDelta | null;
  asnsChange24h: BgpDelta | null;
  alerts: BgpAnomalyKind[];
  sourceUrl: string;
};

export type BgpCountryFailure = {
  code: BgpCountryCode;
  error: string;
};

export type BgpRoutingPayload = {
  ok: boolean;
  fetchedAt: string;
  countries: BgpCountrySnapshot[];
  failures: BgpCountryFailure[];
  alertCount: number;
  thresholds: typeof BGP_THRESHOLDS;
  sourceUrl: string;
  attribution: string;
  commercialNote: string;
  error?: string;
};

export function countryResourceStatsUrl(code: BgpCountryCode, starttimeIso?: string): string {
  const params = new URLSearchParams({ resource: code, resolution: "1h" });
  if (starttimeIso) params.set("starttime", starttimeIso);
  return `${RIPESTAT_BASE}/country-resource-stats/data.json?${params.toString()}`;
}

export function bgpCountrySourceUrl(code: BgpCountryCode): string {
  return countryResourceStatsUrl(code);
}

/* ── 파서 ─────────────────────────────────────────────── */

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/** RIPEstat 타임라인 시각("2026-12-18T15:00:00", 타임존 없음 → UTC)을 ms로 */
function parseRipeTime(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(value);
  const t = Date.parse(hasZone ? value : `${value}Z`);
  return Number.isFinite(t) ? t : null;
}

/**
 * RIPEstat `country-resource-stats` JSON → 시각 오름차순 시리즈.
 * 같은 시각이 여러 번 나오면 마지막 값을 쓴다. 값이 비어 있는 행(-1·null 포함)은 버린다.
 */
export function parseCountryResourceStats(json: unknown): BgpSeriesPoint[] {
  if (!json || typeof json !== "object") return [];
  const data = (json as { data?: unknown }).data;
  if (!data || typeof data !== "object") return [];
  const stats = (data as { stats?: unknown }).stats;
  if (!Array.isArray(stats)) return [];

  const byMs = new Map<number, BgpSeriesPoint>();
  for (const row of stats) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const timeline = r.timeline;
    let startRaw: unknown = null;
    if (Array.isArray(timeline) && timeline[0] && typeof timeline[0] === "object") {
      startRaw = (timeline[0] as Record<string, unknown>).starttime;
    }
    const ms = parseRipeTime(startRaw);
    if (ms == null) continue;
    const v4 = finiteNumber(r.v4_prefixes_ris);
    const v6 = finiteNumber(r.v6_prefixes_ris);
    const asns = finiteNumber(r.asns_ris);
    if (v4 == null || v6 == null || asns == null) continue;
    if (v4 < 0 || v6 < 0 || asns < 0) continue;
    byMs.set(ms, { ms, v4, v6, asns });
  }
  return [...byMs.values()].sort((a, b) => a.ms - b.ms);
}

/* ── 계산 ─────────────────────────────────────────────── */

function deltaBetween(base: number, current: number): BgpDelta {
  const delta = current - base;
  const pct = base === 0 ? 0 : (delta / base) * 100;
  return { delta, pct };
}

function basePoint(points: BgpSeriesPoint[], targetMs: number): BgpSeriesPoint | null {
  let best: BgpSeriesPoint | null = null;
  let bestGap = Infinity;
  for (const p of points) {
    const gap = Math.abs(p.ms - targetMs);
    if (gap <= BASE_TOLERANCE_MS && gap < bestGap) {
      best = p;
      bestGap = gap;
    }
  }
  return best;
}

function isDrop(d: BgpDelta, pctMin: number, minCount: number): boolean {
  return d.pct <= pctMin && d.delta <= -minCount;
}

function isSurge(d: BgpDelta, pctMin: number, minCount: number): boolean {
  return d.pct >= pctMin && d.delta >= minCount;
}

export function buildBgpCountrySnapshot(country: BgpCountry, points: BgpSeriesPoint[]): BgpCountrySnapshot | null {
  const latest = points[points.length - 1];
  if (!latest) return null;
  const prev = points.length > 1 ? points[points.length - 2]! : null;
  const base = basePoint(points, latest.ms - DAY_MS);

  const v4Step = prev ? deltaBetween(prev.v4, latest.v4) : null;
  const asnsStep = prev ? deltaBetween(prev.asns, latest.asns) : null;
  const v4Change24h = base ? deltaBetween(base.v4, latest.v4) : null;
  const v6Change24h = base ? deltaBetween(base.v6, latest.v6) : null;
  const asnsChange24h = base ? deltaBetween(base.asns, latest.asns) : null;

  const alerts: BgpAnomalyKind[] = [];
  const dropHit =
    (v4Change24h != null && isDrop(v4Change24h, BGP_THRESHOLDS.dropPct, BGP_THRESHOLDS.dropMin)) ||
    (v6Change24h != null && isDrop(v6Change24h, BGP_THRESHOLDS.v6DropPct, BGP_THRESHOLDS.v6DropMin)) ||
    (v4Step != null && isDrop(v4Step, BGP_THRESHOLDS.stepDropPct, BGP_THRESHOLDS.stepDropMin));
  if (dropHit) alerts.push("prefix-drop");

  const surgeHit =
    (v4Change24h != null && isSurge(v4Change24h, BGP_THRESHOLDS.surgePct, BGP_THRESHOLDS.surgeMin)) ||
    (v6Change24h != null && isSurge(v6Change24h, BGP_THRESHOLDS.v6SurgePct, BGP_THRESHOLDS.v6SurgeMin));
  if (surgeHit) alerts.push("prefix-surge");

  const asnHit =
    (asnsChange24h != null &&
      Math.abs(asnsChange24h.pct) >= BGP_THRESHOLDS.asnChangePct &&
      Math.abs(asnsChange24h.delta) >= BGP_THRESHOLDS.asnChangeMin) ||
    (asnsStep != null &&
      Math.abs(asnsStep.delta) >= BGP_THRESHOLDS.asnChangeMin &&
      Math.abs(asnsStep.pct) >= BGP_THRESHOLDS.asnChangePct);
  if (asnHit) alerts.push("asn-change");

  return {
    code: country.code,
    nameKo: country.nameKo,
    nameEn: country.nameEn,
    lat: country.lat,
    lng: country.lng,
    observedAt: new Date(latest.ms).toISOString(),
    stepHours: prev ? (latest.ms - prev.ms) / 3_600_000 : null,
    v4: latest.v4,
    v6: latest.v6,
    asns: latest.asns,
    v4Step,
    asnsStep,
    v4Change24h,
    v6Change24h,
    asnsChange24h,
    alerts,
    sourceUrl: bgpCountrySourceUrl(country.code),
  };
}

/* ── 로더 ─────────────────────────────────────────────── */

function reasonOf(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "AbortError") return "timeout";
    return error.message || "fetch_failed";
  }
  return String(error);
}

function ripeStarttime(nowMs: number): string {
  // RIPEstat은 타임존 없는 ISO를 UTC로 읽는다
  return new Date(nowMs - BGP_WINDOW_HOURS * 3_600_000).toISOString().slice(0, 19);
}

async function fetchCountry(
  country: BgpCountry,
  fetchImpl: typeof fetch,
  nowMs: number,
  timeoutMs: number,
): Promise<BgpCountrySnapshot> {
  const url = countryResourceStatsUrl(country.code, ripeStarttime(nowMs));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "CrossCheckGlobe/1.0 RIPEstat country-resource-stats bridge",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`upstream_http_${res.status}`);
    const json: unknown = await res.json();
    const points = parseCountryResourceStats(json);
    const snapshot = buildBgpCountrySnapshot(country, points);
    if (!snapshot) throw new Error("empty_series");
    return snapshot;
  } finally {
    clearTimeout(timer);
  }
}

export type LoadBgpRoutingOptions = {
  fetchImpl?: typeof fetch;
  nowMs?: number;
  timeoutMs?: number;
};

export async function loadBgpRouting(options: LoadBgpRoutingOptions = {}): Promise<BgpRoutingPayload> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const nowMs = options.nowMs ?? Date.now();
  const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;

  const settled = await Promise.allSettled(
    BGP_COUNTRIES.map((country) => fetchCountry(country, fetchImpl, nowMs, timeoutMs)),
  );

  const countries: BgpCountrySnapshot[] = [];
  const failures: BgpCountryFailure[] = [];
  settled.forEach((result, index) => {
    const code = BGP_COUNTRIES[index]!.code;
    if (result.status === "fulfilled") countries.push(result.value);
    else failures.push({ code, error: reasonOf(result.reason) });
  });

  const alertCount = countries.reduce((sum, c) => sum + c.alerts.length, 0);

  return {
    ok: countries.length > 0,
    fetchedAt: new Date(nowMs).toISOString(),
    countries,
    failures,
    alertCount,
    thresholds: BGP_THRESHOLDS,
    sourceUrl: RIPESTAT_SITE,
    attribution: BGP_ATTRIBUTION,
    commercialNote: BGP_COMMERCIAL_NOTE,
    ...(countries.length === 0 && failures.length > 0 ? { error: failures[0]!.error } : {}),
  };
}
