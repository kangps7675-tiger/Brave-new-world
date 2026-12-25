import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import {
  FAA_NAS_SITE,
  FAA_NAS_STATUS_URL,
  FAA_TFR_LIST_URL,
  FAA_TFR_SITE,
  FAA_TFR_WFS_URL,
  NOTAM_ATTRIBUTION,
  NOTAM_SCOPE_LABEL,
  NOTAM_SCOPE_NOTE,
  dropExpiredAlerts,
  indexTfrGeometry,
  normalizeTfrAlerts,
  parseNasStatusXml,
  type AirspaceAlert,
  type TfrGeometryEntry,
} from "@/lib/notam";
import { buildLaunchHazardPrecursors } from "@/lib/globalMissileWatch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** TFR 목록·NAS 상태는 몇 분 단위로 바뀐다. 2분 캐시면 충분하다. */
const CACHE_TTL_MS = 120_000;
/** 상류가 죽어도 마지막 성공 응답을 최대 1시간까지 보여 준다(화면이 비지 않게). */
const STALE_TTL_MS = 60 * 60_000;
/** 폴리곤 레이어는 천천히 바뀌므로 30분 캐시. 실패하면 이전 인덱스를 그대로 쓴다. */
const GEOMETRY_TTL_MS = 30 * 60_000;
const FETCH_TIMEOUT_MS = 10_000;
const USER_AGENT = "StraitDesk/1.0 FAA TFR + NAS-status bridge";

type AlertCache = { at: number; alerts: AirspaceAlert[] };

let tfrCache: AlertCache | null = null;
let nasCache: AlertCache | null = null;
let geometryCache: { at: number; index: Map<string, TfrGeometryEntry> } | null = null;

type SourceState = {
  id: "faa-tfr" | "faa-nas-status";
  name: string;
  url: string;
  ok: boolean;
  cached: boolean;
  stale: boolean;
  fetchedAt: string | null;
  error?: string;
  warnings?: string[];
};

async function fetchText(url: string, accept: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { Accept: accept, "User-Agent": USER_AGENT },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      throw Object.assign(new Error(`upstream_http_${res.status}`), {
        publicCode: `upstream_http_${res.status}`,
      });
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url: string): Promise<unknown> {
  return JSON.parse(await fetchText(url, "application/json"));
}

function errorCode(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "publicCode" in error) {
    return String((error as { publicCode: unknown }).publicCode);
  }
  return publicErrorMessage(error, fallback);
}

/** TFR 목록 + 도형. 도형만 실패해도 목록은 살린다(좌표 없이 장소·날짜만). */
async function loadTfr(): Promise<{ alerts: AirspaceAlert[]; state: SourceState }> {
  const now = Date.now();
  const base: Pick<SourceState, "id" | "name" | "url"> = {
    id: "faa-tfr",
    name: "FAA Temporary Flight Restrictions (TFR)",
    url: FAA_TFR_SITE,
  };

  if (tfrCache && now - tfrCache.at < CACHE_TTL_MS) {
    return {
      alerts: tfrCache.alerts,
      state: {
        ...base,
        ok: true,
        cached: true,
        stale: false,
        fetchedAt: new Date(tfrCache.at).toISOString(),
      },
    };
  }

  const warnings: string[] = [];
  try {
    const listJson = await fetchJson(FAA_TFR_LIST_URL);

    let geometry =
      geometryCache && now - geometryCache.at < GEOMETRY_TTL_MS ? geometryCache.index : null;
    if (!geometry) {
      try {
        geometry = indexTfrGeometry(await fetchJson(FAA_TFR_WFS_URL));
        geometryCache = { at: now, index: geometry };
      } catch (error) {
        warnings.push(`geometry_failed:${errorCode(error, "fetch_failed")}`);
        logApiRoute("/api/notam", "warn", "tfr_geometry_failed", { message: warnings[0] });
        // 목록이 성공했으므로 이전 도형(있으면)으로 계속 간다.
        geometry = geometryCache?.index ?? new Map<string, TfrGeometryEntry>();
      }
    }
    if (geometry === null) geometry = new Map<string, TfrGeometryEntry>();

    const alerts = normalizeTfrAlerts(listJson, geometry, now);
    tfrCache = { at: now, alerts };

    return {
      alerts,
      state: {
        ...base,
        ok: true,
        cached: false,
        stale: false,
        fetchedAt: new Date(now).toISOString(),
        ...(warnings.length > 0 ? { warnings } : {}),
      },
    };
  } catch (error) {
    const code = errorCode(error, "fetch_failed");
    logApiRoute("/api/notam", "error", "tfr_fetch_failed", { message: code });

    if (tfrCache && now - tfrCache.at < STALE_TTL_MS) {
      return {
        alerts: tfrCache.alerts,
        state: {
          ...base,
          ok: false,
          cached: true,
          stale: true,
          error: code,
          fetchedAt: new Date(tfrCache.at).toISOString(),
        },
      };
    }
    return {
      alerts: [],
      state: {
        ...base,
        ok: false,
        cached: false,
        stale: false,
        error: code,
        fetchedAt: null,
      },
    };
  }
}

/** 공항 폐쇄·Ground Stop. 운영 지연 프로그램은 파서가 버린다. */
async function loadNas(): Promise<{ alerts: AirspaceAlert[]; state: SourceState }> {
  const now = Date.now();
  const base: Pick<SourceState, "id" | "name" | "url"> = {
    id: "faa-nas-status",
    name: "FAA NAS Status (공항 폐쇄·Ground Stop)",
    url: FAA_NAS_SITE,
  };

  if (nasCache && now - nasCache.at < CACHE_TTL_MS) {
    return {
      alerts: nasCache.alerts,
      state: {
        ...base,
        ok: true,
        cached: true,
        stale: false,
        fetchedAt: new Date(nasCache.at).toISOString(),
      },
    };
  }

  try {
    const xml = await fetchText(FAA_NAS_STATUS_URL, "application/xml");
    const alerts = parseNasStatusXml(xml, now);
    nasCache = { at: now, alerts };

    return {
      alerts,
      state: { ...base, ok: true, cached: false, stale: false, fetchedAt: new Date(now).toISOString() },
    };
  } catch (error) {
    const code = errorCode(error, "fetch_failed");
    logApiRoute("/api/notam", "error", "nas_fetch_failed", { message: code });

    if (nasCache && now - nasCache.at < STALE_TTL_MS) {
      return {
        alerts: nasCache.alerts,
        state: {
          ...base,
          ok: false,
          cached: true,
          stale: true,
          error: code,
          fetchedAt: new Date(nasCache.at).toISOString(),
        },
      };
    }
    return {
      alerts: [],
      state: { ...base, ok: false, cached: false, stale: false, error: code, fetchedAt: null },
    };
  }
}

const PUBLIC_CACHE = { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" };
const NO_STORE = { "Cache-Control": "no-store" };

/**
 * 항공고시보(NOTAM)·공역 경보 피드 — **미국 FAA 범위**.
 *
 * - 키 없이 열려 있는 두 FAA 소스만 쓴다. FAA NOTAM 전체 API는 키가 필요해(401) 붙이지 않았다.
 * - TFR: `tfr.faa.gov/tfrapi/getTfrList` + GeoServer WFS 폴리곤.
 * - 공항 상태: `nasstatus.faa.gov/api/airport-status-information` (폐쇄·Ground Stop).
 * - 소스별 성공/실패·stale 을 따로 표시해 한쪽이 죽어도 다른 쪽은 보인다.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.notam);
  if (limited) return limited;

  const [tfr, nas] = await Promise.all([loadTfr(), loadNas()]);

  const merged = dropExpiredAlerts([...tfr.alerts, ...nas.alerts]);
  const alerts = merged.alerts;
  const degraded = !tfr.state.ok || !nas.state.ok;
  const stale = tfr.state.stale || nas.state.stale;
  const cached = tfr.state.cached && nas.state.cached;

  const payload = {
    alerts,
    count: alerts.length,
    /** 탄도미사일 · 발사체 낙하 · 재진입 위험구역 공역경보 — 글로벌 발사 사전 징후 */
    launchHazards: buildLaunchHazardPrecursors({
      notams: alerts.map((a) => ({
        id: a.id,
        category: a.category,
        categoryLabel: a.categoryLabel,
        title: a.title,
        summary: a.summary,
        status: a.status,
        effectiveAt: a.effectiveAt,
        expiresAt: a.expiresAt,
        area: { lat: a.area.lat, lng: a.area.lng, radiusNm: a.area.radiusNm },
        geometry: a.geometry,
        sourceKey: a.source,
        sourceUrl: a.sourceUrl,
      })),
    }),
    counts: {
      tfr: alerts.filter((alert) => alert.kind === "tfr").length,
      airportStatus: alerts.filter((alert) => alert.kind === "airport-status").length,
      active: alerts.filter((alert) => alert.status === "active").length,
      upcoming: alerts.filter((alert) => alert.status === "upcoming").length,
      standing: alerts.filter((alert) => alert.status === "standing").length,
      expiredDropped: merged.droppedExpired,
    },
    scope: {
      label: NOTAM_SCOPE_LABEL,
      global: false,
      note: NOTAM_SCOPE_NOTE,
      sites: { tfr: FAA_TFR_SITE, nasStatus: FAA_NAS_SITE },
    },
    sources: [tfr.state, nas.state],
    attribution: NOTAM_ATTRIBUTION,
    fetchedAt: new Date().toISOString(),
    cached,
    stale,
    degraded,
  };

  return NextResponse.json(payload, {
    headers: degraded && alerts.length === 0 ? NO_STORE : PUBLIC_CACHE,
  });
}
