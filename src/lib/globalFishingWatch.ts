/**
 * Global Fishing Watch(GFW) v3 Events API — 다크 선단(AIS 꺼짐·환적 접촉·표류) 어댑터.
 *
 * 라이선스 (2026-12-24 공식 문서 확인: https://globalfishingwatch.org/our-apis/documentation/docs/license-rate-limits)
 *  - GFW API는 비상업 이용만 허용한다(CC BY-NC 4.0). 요금·광고 등 상업 이용은 GFW와 별도 계약이 필요하다
 *    (apis@globalfishingwatch.org).
 *  - 출처 표기: "Powered by Global Fishing Watch." + https://globalfishingwatch.org 링크를 화면에 둔다.
 *  - 토큰은 서버 환경변수 GFW_API_TOKEN 에만 둔다. 클라이언트·공개 화면·응답 본문에 싣지 않는다.
 *  - 요청 한도: 하루 50,000회 · 월 1,500,000회(계정 합산). 계정당 토큰 최대 5개.
 *
 * 이벤트는 GFW 알고리즘이 AIS 궤적으로 추정한 값이다("apparent"). 의도적 AIS 꺼짐이나 환적을
 * 확정하지 않는다. 좌표 (0,0)·NaN·범위 밖 값은 버린다. 토큰이 없으면 가짜 데이터를 만들지 않고
 * `{ available: false, reason: "token_missing" }` 으로 돌려준다.
 */

import type { AisVessel } from "@/data/geoTypes";

export const GFW_API_ORIGIN = "https://gateway.api.globalfishingwatch.org";
export const GFW_EVENTS_URL = `${GFW_API_ORIGIN}/v3/events`;
export const GFW_ATTRIBUTION = "Powered by Global Fishing Watch.";
export const GFW_ATTRIBUTION_URL = "https://globalfishingwatch.org";
export const GFW_DOCS_URL = "https://globalfishingwatch.org/our-apis/documentation/docs/v3/events";
export const GFW_LICENSE = "CC BY-NC 4.0 (비상업 전용)";
export const GFW_LICENSE_NOTE =
  "Global Fishing Watch API는 비상업 이용만 허용한다(CC BY-NC 4.0). 상업 이용은 GFW와 별도 계약이 필요하다(apis@globalfishingwatch.org). 출처 표기 'Powered by Global Fishing Watch.'와 https://globalfishingwatch.org 링크가 필요하다.";
export const GFW_COMMERCIAL_USE = "license-required" as const;
export const GFW_DATA_LICENSE = "upstream" as const;
export const GFW_CAVEAT =
  "GFW 알고리즘이 AIS 궤적으로 추정한 이벤트다. AIS 꺼짐(GAP)은 의도적 차단 의심, ENCOUNTER는 환적 가능성일 뿐 확정이 아니다. public-global-gaps-events:latest 는 GFW 문서상 시험(prototype) 단계라 틀린 항목이나 빠진 항목이 있을 수 있다.";

export const GFW_DATASETS = {
  ais_disabling: "public-global-gaps-events:latest",
  encounter: "public-global-encounters-events:latest",
  loitering: "public-global-loitering-events:latest",
} as const;

export type GfwEventKind = keyof typeof GFW_DATASETS;
export const GFW_EVENT_KINDS: readonly GfwEventKind[] = [
  "ais_disabling",
  "encounter",
  "loitering",
] as const;

export const GFW_DEFAULT_LOOKBACK_DAYS = 14;
export const GFW_DEFAULT_LIMIT_PER_KIND = 100;
export const GFW_MAX_LIMIT_PER_KIND = 200;
export const GFW_DEFAULT_TIMEOUT_MS = 12_000;
export const GFW_DEFAULT_CACHE_TTL_MS = 10 * 60_000;

export type GfwVessel = {
  id: string | null;
  name: string | null;
  /** MMSI */
  ssvid: string | null;
  /** ISO3 국기 */
  flag: string | null;
  /** GFW vessel type (fishing · carrier · bunker · support …) */
  vesselType: string | null;
};

export type GfwRegions = {
  eez: string[];
  highSeas: string[];
  mpa: string[];
  rfmo: string[];
  fao: string[];
};

/** 지구본·해상 이상 징후 표준 포맷 — GFW 이벤트 하나를 화면·API 가 같이 쓴다. */
export type GfwDarkFleetEvent = {
  id: string;
  kind: GfwEventKind;
  lat: number;
  lng: number;
  /** ISO 8601 UTC */
  start: string;
  /** ISO 8601 UTC. 진행 중이면 null */
  end: string | null;
  durationHours: number | null;
  vessel: GfwVessel;
  /** encounter 일 때 상대 선박 */
  counterpart: GfwVessel | null;
  /** encounter.type (carrier-fishing 등) */
  encounterType: string | null;
  /** encounter.medianDistanceKilometers */
  distanceKm: number | null;
  /** encounter.medianSpeedKnots */
  speedKnots: number | null;
  potentialRisk: boolean | null;
  regions: GfwRegions | null;
  dataset: string;
  attribution: string;
  sourceUrl: string;
};

/** AIS_Vessel(위장선 레이어)에 섞어 그릴 때 호버 카드가 원천을 밝히는 메타. */
export type GfwEventMeta = {
  kind: GfwEventKind;
  start: string;
  end: string | null;
  durationHours: number | null;
  vesselSsvid: string | null;
  vesselFlag: string | null;
  vesselType: string | null;
  counterpartName: string | null;
  counterpartFlag: string | null;
  encounterType: string | null;
  potentialRisk: boolean | null;
  attribution: string;
  sourceUrl: string;
};

export type GfwUnavailableReason =
  | "token_missing"
  | "license_required"
  | "timeout"
  | "upstream_error"
  | "invalid_response";

export type GfwEventsMeta = {
  source: "global-fishing-watch";
  attribution: string;
  attributionUrl: string;
  docsUrl: string;
  license: string;
  licenseNote: string;
  commercialUse: typeof GFW_COMMERCIAL_USE;
  caveat: string;
  fetchedAt: string;
  cached: boolean;
  kinds: GfwEventKind[];
  dateRange: { startDate: string; endDate: string };
};

export type GfwEventsAvailable = GfwEventsMeta & {
  available: true;
  reason: null;
  count: number;
  events: GfwDarkFleetEvent[];
  countsByKind: Record<GfwEventKind, number>;
  failedKinds: GfwEventKind[];
};

export type GfwEventsUnavailable = GfwEventsMeta & {
  available: false;
  reason: GfwUnavailableReason;
  count: 0;
  events: [];
};

export type GfwEventsResult = GfwEventsAvailable | GfwEventsUnavailable;

export type FetchGfwEventsOptions = {
  /** 서버 환경변수 GFW_API_TOKEN 값. 없으면 요청하지 않고 token_missing 을 돌려준다. */
  token: string | null | undefined;
  kinds?: readonly GfwEventKind[];
  /** YYYY-MM-DD (포함) */
  startDate?: string;
  /** YYYY-MM-DD (제외) */
  endDate?: string;
  limitPerKind?: number;
  timeoutMs?: number;
  cacheTtlMs?: number;
  now?: () => number;
  fetchImpl?: typeof fetch;
};

const DAY_MS = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isoDateUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function resolveGfwDateRange(
  nowMs: number,
  startDate?: string,
  endDate?: string,
  lookbackDays = GFW_DEFAULT_LOOKBACK_DAYS,
): { startDate: string; endDate: string } {
  const todayUtc = Math.floor(nowMs / DAY_MS) * DAY_MS;
  const days = Math.max(1, Math.min(60, Math.floor(lookbackDays)));
  const fallbackStart = isoDateUtc(todayUtc - (days - 1) * DAY_MS);
  // end-date 는 제외 구간이라 오늘까지 보려면 내일 날짜를 보낸다.
  const fallbackEnd = isoDateUtc(todayUtc + DAY_MS);
  const s = startDate && DATE_RE.test(startDate) ? startDate : fallbackStart;
  const e = endDate && DATE_RE.test(endDate) ? endDate : fallbackEnd;
  if (s >= e) return { startDate: fallbackStart, endDate: fallbackEnd };
  return { startDate: s, endDate: e };
}

export function normalizeGfwKinds(kinds?: readonly GfwEventKind[]): GfwEventKind[] {
  if (!kinds || kinds.length === 0) return [...GFW_EVENT_KINDS];
  const out: GfwEventKind[] = [];
  for (const kind of GFW_EVENT_KINDS) {
    if (kinds.includes(kind)) out.push(kind);
  }
  return out.length ? out : [...GFW_EVENT_KINDS];
}

export function parseGfwKindsParam(raw: string | null | undefined): GfwEventKind[] | null {
  if (!raw) return null;
  const wanted = new Set(raw.split(",").map((s) => s.trim().toLowerCase()));
  const picked: GfwEventKind[] = [];
  if (wanted.has("ais_disabling") || wanted.has("gap") || wanted.has("ais-disabling")) {
    picked.push("ais_disabling");
  }
  if (wanted.has("encounter") || wanted.has("encounters")) picked.push("encounter");
  if (wanted.has("loitering")) picked.push("loitering");
  return picked.length ? picked : null;
}

export function buildGfwEventsUrl(
  kind: GfwEventKind,
  opts: { startDate: string; endDate: string; limit: number; offset?: number },
): string {
  const params = new URLSearchParams();
  params.set("datasets[0]", GFW_DATASETS[kind]);
  params.set("start-date", opts.startDate);
  params.set("end-date", opts.endDate);
  params.set("limit", String(opts.limit));
  params.set("offset", String(opts.offset ?? 0));
  // AIS 꺼짐은 GFW 분류 모델이 '의도적 차단'으로 추정한 갭만 받는다(12시간 이상 · 해안 50해리 밖 등).
  if (kind === "ais_disabling") params.set("gap-intentional-disabling", "true");
  return `${GFW_EVENTS_URL}?${params.toString()}`;
}

/** 유효한 해상 좌표인지 — (0,0)·NaN·범위 밖은 버린다. */
export function isValidGfwCoord(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return false;
  // Null Island — GFW 응답에 좌표 누락이 0,0 으로 오는 경우를 버린다.
  if (Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6) return false;
  return true;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function toIsoOrNull(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

function toStrOrNull(value: unknown): string | null {
  if (typeof value === "string") {
    const s = value.trim();
    return s ? s : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const v of value) {
    const s = toStrOrNull(v);
    if (s) out.push(s);
  }
  return out;
}

function normalizeVessel(raw: unknown): GfwVessel {
  const v = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    id: toStrOrNull(v.id),
    name: toStrOrNull(v.name),
    ssvid: toStrOrNull(v.ssvid),
    flag: toStrOrNull(v.flag)?.toUpperCase() ?? null,
    vesselType: toStrOrNull(v.type)?.toLowerCase() ?? null,
  };
}

function kindFromEntryType(rawType: unknown): GfwEventKind | null {
  if (typeof rawType !== "string") return null;
  const t = rawType.trim().toLowerCase();
  if (t.includes("gap") || t.includes("disabl")) return "ais_disabling";
  if (t.includes("encounter") || t.includes("rendezvous")) return "encounter";
  if (t.includes("loiter")) return "loitering";
  return null;
}

function normalizeRegions(raw: unknown): GfwRegions | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const regions: GfwRegions = {
    eez: toStringArray(r.eez),
    highSeas: toStringArray(r.highSeas),
    mpa: toStringArray(r.mpa),
    rfmo: toStringArray(r.rfmo),
    fao: toStringArray(r.fao),
  };
  return regions.eez.length + regions.highSeas.length + regions.mpa.length + regions.rfmo.length + regions.fao.length > 0
    ? regions
    : null;
}

/**
 * GFW v3 Events 응답 → GfwDarkFleetEvent[].
 * 응답 구조가 어긋나면 null(라우트가 invalid_response 로 처리).
 */
export function normalizeGfwEvents(
  payload: unknown,
  ctx: { kind: GfwEventKind; dataset?: string },
): GfwDarkFleetEvent[] | null {
  if (!payload || typeof payload !== "object") return null;
  const entries = (payload as { entries?: unknown }).entries;
  if (!Array.isArray(entries)) return null;

  const dataset = ctx.dataset ?? GFW_DATASETS[ctx.kind];
  const events: GfwDarkFleetEvent[] = [];
  const seen = new Set<string>();

  for (const raw of entries) {
    if (!raw || typeof raw !== "object") continue;
    const e = raw as Record<string, unknown>;
    const id = toStrOrNull(e.id);
    if (!id) continue;
    const pos = (e.position && typeof e.position === "object" ? e.position : {}) as Record<string, unknown>;
    const lat = toNumber(pos.lat);
    const lng = toNumber(pos.lon ?? pos.lng);
    if (lat == null || lng == null || !isValidGfwCoord(lat, lng)) continue;
    const start = toIsoOrNull(e.start);
    if (!start) continue;
    const end = toIsoOrNull(e.end);
    let durationHours: number | null = null;
    if (end) {
      const ms = Date.parse(end) - Date.parse(start);
      if (Number.isFinite(ms) && ms >= 0) durationHours = Math.round((ms / 3_600_000) * 10) / 10;
    }
    const kind = kindFromEntryType(e.type) ?? ctx.kind;
    const dedupeKey = `${kind}:${id}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const encounter =
      e.encounter && typeof e.encounter === "object" ? (e.encounter as Record<string, unknown>) : null;
    const counterpart = encounter ? normalizeVessel(encounter.vessel) : null;
    const hasCounterpart = counterpart
      ? Boolean(counterpart.id || counterpart.name || counterpart.ssvid)
      : false;
    const riskRaw = encounter?.potentialRisk;
    events.push({
      id,
      kind,
      lat,
      lng,
      start,
      end,
      durationHours,
      vessel: normalizeVessel(e.vessel),
      counterpart: hasCounterpart ? counterpart : null,
      encounterType: toStrOrNull(encounter?.type)?.toLowerCase() ?? null,
      distanceKm: toNumber(encounter?.medianDistanceKilometers),
      speedKnots: toNumber(encounter?.medianSpeedKnots),
      potentialRisk: typeof riskRaw === "boolean" ? riskRaw : null,
      regions: normalizeRegions(e.regions),
      dataset,
      attribution: GFW_ATTRIBUTION,
      sourceUrl: GFW_ATTRIBUTION_URL,
    });
  }

  events.sort((a, b) => Date.parse(b.start) - Date.parse(a.start));
  return events;
}

export function gfwKindLabel(kind: GfwEventKind, lang: "ko" | "en" = "ko"): string {
  if (lang === "en") {
    switch (kind) {
      case "ais_disabling":
        return "AIS disabling (GAP)";
      case "encounter":
        return "At-sea encounter";
      default:
        return "Loitering";
    }
  }
  switch (kind) {
    case "ais_disabling":
      return "AIS 꺼짐 의심(GAP)";
    case "encounter":
      return "해상 접촉(환적 가능성)";
    default:
      return "해상 표류(loitering)";
  }
}

export function formatGfwEventTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return `${new Date(ms).toISOString().slice(5, 16).replace("T", " ")} UTC`;
}

/**
 * GFW 이벤트를 기존 위장·다크플리트 선박 마커(AisVessel)로 바꾼다.
 * 기존 AIS 2,500척 상한 경로(aisVessels)와 잠수함 숨김 규칙은 건드리지 않는다 —
 * 이 배열은 disguisedVessels 쪽에만 섞인다.
 */
export function gfwEventsToAisVessels(events: readonly GfwDarkFleetEvent[]): AisVessel[] {
  const out: AisVessel[] = [];
  for (const e of events) {
    if (!isValidGfwCoord(e.lat, e.lng)) continue;
    const markerKey = `gfw:${e.kind}:${e.id}`;
    out.push({
      id: `gfw-${e.kind}-${e.id}`,
      mmsi: markerKey,
      shipName: e.vessel.name,
      lat: e.lat,
      lng: e.lng,
      speedOverGround: e.speedKnots,
      courseOverGround: null,
      trueHeading: null,
      timestamp: e.start,
      shipType: null,
      shipTypeLabel: null,
      category: "other",
      militaryKind: null,
      disguised: true,
      disguisedKind: "dark-fleet",
      sanctionsMatch: null,
      gfwEvent: {
        kind: e.kind,
        start: e.start,
        end: e.end,
        durationHours: e.durationHours,
        vesselSsvid: e.vessel.ssvid,
        vesselFlag: e.vessel.flag,
        vesselType: e.vessel.vesselType,
        counterpartName: e.counterpart?.name ?? null,
        counterpartFlag: e.counterpart?.flag ?? null,
        encounterType: e.encounterType,
        potentialRisk: e.potentialRisk,
        attribution: GFW_ATTRIBUTION,
        sourceUrl: GFW_ATTRIBUTION_URL,
      },
    });
  }
  return out;
}

export function buildGfwEventsMeta(
  nowMs: number,
  kinds: GfwEventKind[],
  dateRange: { startDate: string; endDate: string },
  cached: boolean,
): GfwEventsMeta {
  return {
    source: "global-fishing-watch",
    attribution: GFW_ATTRIBUTION,
    attributionUrl: GFW_ATTRIBUTION_URL,
    docsUrl: GFW_DOCS_URL,
    license: GFW_LICENSE,
    licenseNote: GFW_LICENSE_NOTE,
    commercialUse: GFW_COMMERCIAL_USE,
    caveat: GFW_CAVEAT,
    fetchedAt: new Date(nowMs).toISOString(),
    cached,
    kinds,
    dateRange,
  };
}

const gfwCache = new Map<string, { expiresAt: number; result: GfwEventsAvailable }>();

/** 테스트용 캐시 비우기 */
export function clearGfwEventsCache(): void {
  gfwCache.clear();
}

class GfwTimeoutError extends Error {
  constructor() {
    super("gfw_timeout");
    this.name = "GfwTimeoutError";
  }
}

async function fetchKind(
  fetchImpl: typeof fetch,
  url: string,
  token: string,
  kind: GfwEventKind,
  timeoutMs: number,
): Promise<
  | { kind: GfwEventKind; ok: true; events: GfwDarkFleetEvent[] }
  | { kind: GfwEventKind; ok: false; reason: GfwUnavailableReason; status?: number }
> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const req = fetchImpl(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new GfwTimeoutError());
      }, timeoutMs);
    });
    const res = await Promise.race([req, timeout]);
    if (!res.ok) return { kind, ok: false, reason: "upstream_error", status: res.status };
    const json: unknown = await Promise.race([res.json(), timeout]);
    const events = normalizeGfwEvents(json, { kind, dataset: GFW_DATASETS[kind] });
    if (!events) return { kind, ok: false, reason: "invalid_response" };
    return { kind, ok: true, events };
  } catch (error) {
    const name = (error as { name?: string } | null)?.name;
    const reason: GfwUnavailableReason =
      name === "AbortError" || name === "GfwTimeoutError" || error instanceof GfwTimeoutError
        ? "timeout"
        : "upstream_error";
    return { kind, ok: false, reason };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * GFW v3 Events(의도적 AIS 꺼짐 · 해상 접촉 · 표류)를 받아 표준 포맷으로 돌려준다.
 * 토큰 미설정 → 요청 0회 · `{ available: false, reason: "token_missing" }`.
 * 업스트림 실패 → 가짜 데이터 없이 available:false. 성공 결과는 TTL 캐시.
 */
export async function fetchGfwDarkFleetEvents(
  opts: FetchGfwEventsOptions,
): Promise<GfwEventsResult> {
  const nowMs = (opts.now ?? Date.now)();
  const kinds = normalizeGfwKinds(opts.kinds);
  const dateRange = resolveGfwDateRange(nowMs, opts.startDate, opts.endDate);
  const limit = Math.max(
    1,
    Math.min(GFW_MAX_LIMIT_PER_KIND, Math.floor(opts.limitPerKind ?? GFW_DEFAULT_LIMIT_PER_KIND)),
  );
  const meta = buildGfwEventsMeta(nowMs, kinds, dateRange, false);
  const token = (opts.token ?? "").trim();

  if (!token) {
    return { ...meta, available: false, reason: "token_missing", count: 0, events: [] };
  }

  const cacheKey = `${kinds.join(",")}|${dateRange.startDate}|${dateRange.endDate}|${limit}`;
  const ttlMs = opts.cacheTtlMs ?? GFW_DEFAULT_CACHE_TTL_MS;
  const hit = gfwCache.get(cacheKey);
  if (hit && nowMs < hit.expiresAt && ttlMs > 0) {
    return { ...hit.result, cached: true };
  }
  if (ttlMs <= 0) gfwCache.delete(cacheKey);

  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? GFW_DEFAULT_TIMEOUT_MS;
  const settled = await Promise.all(
    kinds.map((kind) =>
      fetchKind(
        fetchImpl,
        buildGfwEventsUrl(kind, { startDate: dateRange.startDate, endDate: dateRange.endDate, limit }),
        token,
        kind,
        timeoutMs,
      ),
    ),
  );

  const okResults = settled.filter(
    (r): r is Extract<(typeof settled)[number], { ok: true }> => r.ok,
  );
  const failed = settled.filter((r) => !r.ok);

  if (okResults.length === 0) {
    // 전부 실패 — 실패는 캐시하지 않는다. 이유는 실패 종류를 그대로 보여 준다.
    const reasons = new Set(failed.map((r) => (r.ok ? "" : r.reason)));
    const reason: GfwUnavailableReason = reasons.has("timeout")
      ? "timeout"
      : reasons.size === 1 && reasons.has("invalid_response")
        ? "invalid_response"
        : "upstream_error";
    return { ...meta, available: false, reason, count: 0, events: [] };
  }

  const seen = new Set<string>();
  const merged: GfwDarkFleetEvent[] = [];
  for (const r of okResults) {
    for (const ev of r.events) {
      const key = `${ev.kind}:${ev.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(ev);
    }
  }
  merged.sort((a, b) => Date.parse(b.start) - Date.parse(a.start));

  const countsByKind: Record<GfwEventKind, number> = {
    ais_disabling: 0,
    encounter: 0,
    loitering: 0,
  };
  for (const ev of merged) countsByKind[ev.kind] += 1;

  const result: GfwEventsAvailable = {
    ...meta,
    available: true,
    reason: null,
    count: merged.length,
    events: merged,
    countsByKind,
    failedKinds: failed.map((r) => r.kind),
  };
  if (ttlMs > 0) gfwCache.set(cacheKey, { expiresAt: nowMs + ttlMs, result });
  return result;
}
