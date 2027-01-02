import { and, desc, eq, gte, lte, or, sql } from "drizzle-orm";
import type { AisVessel, MilitaryAircraft, StaticPoint } from "@/data/geoTypes";
import { SUBMARINE_TUNNEL_SEED } from "@/data/submarineTunnels";
import { getDb } from "@/db";
import { adsbAircraft, aisVessels, submarineTunnels } from "@/db/schema";
import { enrichAisClassification, matchesStoredAisCategory } from "@/lib/aisVesselClass";
import { ADSB_CIV_MAX_AGE_MIN, thinWorldwide } from "@/lib/adsbWorld";
import { ingestWorkerBase } from "@/lib/d1LiveSnapshots";
import { balanceWorldSample, CHOKEPOINT_BOXES } from "@/lib/aisSampling";
import { clampAisFetchMax } from "@/lib/aisFetchLimits";
import { computeFeedFreshness } from "@/lib/feedFreshness";

/**
 * D1·워커 응답의 기준 시각.
 * - `receivedAt`: 행이 실제로 수집된 시각(최신 ingestedAt). 요청 시각으로 덮지 않는다.
 * - `asOf`: 데이터가 가리키는 실제 위치·관측 시각(최신 timestamp).
 * - `stale`: 신선 창을 넘긴 오래된 스냅샷·백필·스테일 폴백이면 true.
 */
type MaritimeFeedMeta = { receivedAt: string; asOf: string | null; stale: boolean };

/** D1 AIS 행의 기준 시각·스테일 계산 — 테스트가 직접 본다 */
export function computeAisFeedFreshness(
  rows: ReadonlyArray<{ ingestedAt: string; timestamp: string | null }>,
  nowMs?: number,
): MaritimeFeedMeta {
  const freshness = computeFeedFreshness({
    snapshotTimes: rows.map((r) => r.ingestedAt),
    observationTimes: rows.map((r) => r.timestamp),
    freshWindowMs: AIS_D1_TTL_MS,
    nowMs,
  });
  return {
    receivedAt: freshness.receivedAt ?? rows[0]?.ingestedAt ?? "",
    asOf: freshness.asOf,
    stale: freshness.stale,
  };
}

/** D1 ADS-B 행의 기준 시각·스테일 계산 — 군용/민항 신선도 창이 다르다 */
export function computeAdsbFeedFreshness(
  rows: ReadonlyArray<{ ingestedAt: string; timestamp: string | null }>,
  mode: "mil" | "civ",
  nowMs?: number,
): MaritimeFeedMeta {
  const freshness = computeFeedFreshness({
    snapshotTimes: rows.map((r) => r.ingestedAt),
    observationTimes: rows.map((r) => r.timestamp),
    freshWindowMs: mode === "civ" ? ADSB_CIV_D1_TTL_MS : ADSB_D1_TTL_MS,
    nowMs,
  });
  return {
    receivedAt: freshness.receivedAt ?? rows[0]?.ingestedAt ?? "",
    asOf: freshness.asOf,
    stale: freshness.stale,
  };
}

/** AIS/ADS-B D1 신선도 (Cron 15분 주기보다 길게 — 같거나 짧으면 매번 스태일로 취급된다) */
export const AIS_D1_TTL_MS = 25 * 60_000;
/** 군용 D1 신선도 — `/v2/mil` 은 매 틱(10분) 들어오므로 짧게 잡아 위치가 낡지 않게 한다 */
export const ADSB_D1_TTL_MS = 25 * 60_000;
/**
 * 민항 D1 신선도.
 *
 * 무료 회전은 15거점(`ADSB_CORE_HUBS`)을 3곳씩 5틱(50분)에 한 바퀴 돈다. 신선도를 군용과
 * 같이 25분으로 두면, 한 바퀴 중 마지막 두 틱의 허브가 만료돼 지구본에 동아시아·호주·
 * 남미가 통째로 사라졌다 — OpenSky 가 타임아웃할 때 보이던 증상이다.
 * 한 바퀴(50분)에 틱 하나 반을 더한 55분을 창으로 잡는다: 한 틱이 429·403 으로
 * 비어도 15거점이 거의 살아 있고, 위치가 한 시간을 넘게 낡지도 않는다.
 */
export const ADSB_CIV_D1_TTL_MS = ADSB_CIV_MAX_AGE_MIN * 60_000;
/** 신선 샘플이 얇을 때 최근 스냅샷으로 max까지 채움 (위치는 수시간 이내) */
export const AIS_D1_BACKFILL_MS = 3 * 60 * 60_000;
/** 신선 데이터 없을 때 체크박스 빈 화면 방지용 스태일 허용 상한 */
export const AIS_D1_STALE_FALLBACK_MS = 48 * 60 * 60_000;
export const ADSB_D1_STALE_FALLBACK_MS = 6 * 60 * 60_000;

function isFresh(ingestedAt: string, maxAgeMs: number): boolean {
  const ts = Date.parse(ingestedAt);
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts <= maxAgeMs;
}

function rowToAis(row: typeof aisVessels.$inferSelect): AisVessel {
  const classified = enrichAisClassification({
    shipType: row.shipType,
    shipName: row.shipName,
    mmsi: row.mmsi,
  });
  return {
    id: row.id,
    mmsi: row.mmsi,
    shipName: row.shipName,
    lat: row.lat,
    lng: row.lng,
    speedOverGround: row.sog,
    courseOverGround: row.cog,
    trueHeading: row.trueHeading,
    timestamp: row.timestamp,
    shipType: row.shipType,
    shipTypeLabel: classified.shipTypeLabel ?? row.shipTypeLabel,
    category: classified.category,
    militaryKind: classified.militaryKind,
    disguised: classified.disguised || undefined,
    disguisedKind: classified.disguisedKind,
  };
}

function ensureMilitaryKind(vessel: AisVessel): AisVessel {
  // 워커/스냅샷의 other·type null도 선명 휴리스틱으로 재분류
  const classified = enrichAisClassification({
    shipType: vessel.shipType,
    shipName: vessel.shipName,
    mmsi: vessel.mmsi,
  });
  return {
    ...vessel,
    category: classified.category,
    shipTypeLabel: classified.shipTypeLabel ?? vessel.shipTypeLabel,
    militaryKind:
      classified.category === "military"
        ? classified.militaryKind ?? vessel.militaryKind
        : null,
    disguised: classified.disguised || vessel.disguised || undefined,
    disguisedKind: classified.disguisedKind ?? vessel.disguisedKind ?? null,
  };
}

/**
 * readAisFromD1의 D1 조회 예산 — 크기가 max 하나로만 정해진다.
 *
 * max=3000에서만 메인 조회가 9000행(3*max 상한), 길목 박스 조회가 600행(0.2*max)이라는
 * 경계에 정확히 닿았고, 실서버에서 그 요청만 19시간 전 스테일 23척을 돌려줬다
 * (aisFetchLimits.ts 참조). 안전 상한으로 클램프해 9000·600 경계에 다시 닿지 않게 한다.
 */
export function aisD1RowBudget(max: number): { max: number; rowLimit: number; perBox: number } {
  const safeMax = clampAisFetchMax(max);
  return {
    max: safeMax,
    rowLimit: Math.min(Math.max(safeMax * 3, 2000), 9000),
    perBox: Math.max(60, Math.floor(safeMax * 0.2)),
  };
}

export async function readAisFromD1(options: {
  category?: "military" | "commercial" | "other" | "all";
  max: number;
  maxAgeMs?: number;
  west?: number;
  south?: number;
  east?: number;
  north?: number;
}): Promise<{ vessels: AisVessel[]; count: number; source: "d1" } & MaritimeFeedMeta | null> {
  try {
    const db = await getDb();
    const budget = aisD1RowBudget(options.max);
    const maxAge = options.maxAgeMs ?? AIS_D1_TTL_MS;
    const hasBbox =
      options.west != null &&
      options.south != null &&
      options.east != null &&
      options.north != null;
    // bbox는 SQL에서 건다 — 최신 N행만 읽고 나서 JS로 거르면 그 N행 밖의 해역(예: 호르무즈)이 통째로 비었다.
    const whereBbox = hasBbox
      ? and(
          gte(aisVessels.lat, options.south!),
          lte(aisVessels.lat, options.north!),
          options.west! <= options.east!
            ? and(gte(aisVessels.lng, options.west!), lte(aisVessels.lng, options.east!))
            : or(gte(aisVessels.lng, options.west!), lte(aisVessels.lng, options.east!)),
        )
      : undefined;
    const rows = await db
      .select()
      .from(aisVessels)
      .where(whereBbox)
      .orderBy(desc(aisVessels.ingestedAt))
      .limit(budget.rowLimit);

    // 전 지구 표본 — 최신순 9000행은 수신국이 촘촘한 유럽에 쏠려 호르무즈·홍해가 비므로 길목을 따로 읽어 합친다
    if (!hasBbox) {
      const perBox = budget.perBox;
      const boxRows = await Promise.all(
        CHOKEPOINT_BOXES.map((b) =>
          db
            .select()
            .from(aisVessels)
            .where(
              and(
                gte(aisVessels.lat, b.south),
                lte(aisVessels.lat, b.north),
                gte(aisVessels.lng, b.west),
                lte(aisVessels.lng, b.east),
              ),
            )
            .orderBy(desc(aisVessels.ingestedAt))
            .limit(perBox),
        ),
      );
      const seenIds = new Set(rows.map((r) => r.id));
      for (const list of boxRows) {
        for (const r of list) {
          if (!seenIds.has(r.id)) {
            seenIds.add(r.id);
            rows.push(r);
          }
        }
      }
    }

    const byCategory = (pool: typeof rows) =>
      pool.filter((r) => matchesStoredAisCategory(r.category, options.category));

    const fresh = byCategory(rows.filter((r) => isFresh(r.ingestedAt, maxAge)));
    let filtered = fresh;
    // 한 cron 분량이 얇으면 최근 수시간 스냅샷으로 max까지 백필
    if (filtered.length < budget.max) {
      const seen = new Set(filtered.map((r) => r.id));
      const backfill = byCategory(
        rows.filter(
          (r) =>
            isFresh(r.ingestedAt, AIS_D1_BACKFILL_MS) && !seen.has(r.id),
        ),
      );
      filtered = [...filtered, ...backfill];
    }
    // 그래도 비면 스태일 허용 (빈 체크박스 방지)
    if (filtered.length === 0) {
      filtered = byCategory(
        rows.filter((r) => isFresh(r.ingestedAt, AIS_D1_STALE_FALLBACK_MS)),
      );
    }
    // 지정학 military인데 군함이 0이면 all로 완화
    if (filtered.length === 0 && options.category === "military") {
      filtered = rows.filter(
        (r) => isFresh(r.ingestedAt, AIS_D1_STALE_FALLBACK_MS),
      );
    }
    const picked = hasBbox ? filtered.slice(0, budget.max) : balanceWorldSample(filtered, budget.max);
    const vessels = picked.map(rowToAis);
    if (vessels.length === 0) return null;
    const freshness = computeAisFeedFreshness(picked);
    return {
      source: "d1",
      receivedAt: freshness.receivedAt,
      asOf: freshness.asOf,
      stale: freshness.stale,
      count: vessels.length,
      vessels,
    };
  } catch {
    return null;
  }
}

export async function writeAisToD1(
  vessels: AisVessel[],
  provider: string,
): Promise<number> {
  if (vessels.length === 0) return 0;
  const db = await getDb();
  const ingestedAt = new Date().toISOString();
  let written = 0;
  const chunk = 40;
  for (let i = 0; i < vessels.length; i += chunk) {
    const slice = vessels.slice(i, i + chunk);
    await db
      .insert(aisVessels)
      .values(
        slice.map((v) => ({
          id: v.mmsi || v.id,
          mmsi: v.mmsi,
          shipName: v.shipName,
          lat: v.lat,
          lng: v.lng,
          sog: v.speedOverGround,
          cog: v.courseOverGround,
          trueHeading: v.trueHeading,
          shipType: v.shipType,
          shipTypeLabel: v.shipTypeLabel,
          category: v.category,
          provider,
          timestamp: v.timestamp,
          ingestedAt,
        })),
      )
      .onConflictDoUpdate({
        target: aisVessels.id,
        set: {
          shipName: sql`COALESCE(NULLIF(excluded.ship_name, ''), ais_vessels.ship_name)`,
          lat: sql`excluded.lat`,
          lng: sql`excluded.lng`,
          sog: sql`excluded.sog`,
          cog: sql`excluded.cog`,
          trueHeading: sql`excluded.true_heading`,
          shipType: sql`COALESCE(excluded.ship_type, ais_vessels.ship_type)`,
          shipTypeLabel: sql`COALESCE(excluded.ship_type_label, ais_vessels.ship_type_label)`,
          category: sql`CASE
            WHEN excluded.category = 'other'
              AND excluded.ship_type IS NULL
              AND ais_vessels.category IN ('military', 'commercial')
            THEN ais_vessels.category
            ELSE excluded.category
          END`,
          provider: sql`excluded.provider`,
          timestamp: sql`excluded.timestamp`,
          ingestedAt: sql`excluded.ingested_at`,
        },
      });
    written += slice.length;
  }
  return written;
}

function parsePayload(raw: string | null): MilitaryAircraft | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as MilitaryAircraft;
  } catch {
    return null;
  }
}

function rowToAircraft(row: typeof adsbAircraft.$inferSelect): MilitaryAircraft {
  const fromJson = parsePayload(row.payloadJson);
  if (fromJson) return fromJson;
  return {
    id: row.hex,
    hex: row.hex,
    callsign: row.callsign,
    registration: row.registration,
    lat: row.lat,
    lng: row.lng,
    altitude: row.altitude,
    altitudeGeom: row.altitudeGeom,
    groundSpeed: row.groundSpeed,
    indicatedAirspeed: null,
    trueAirspeed: null,
    mach: null,
    track: row.track,
    trackRate: null,
    roll: null,
    magHeading: null,
    trueHeading: null,
    baroRate: null,
    geomRate: null,
    squawk: row.squawk,
    emergency: row.emergency,
    type: row.type,
    category: row.category,
    dbFlags: row.dbFlags,
    windDirection: null,
    windSpeed: null,
    navAltitudeMcp: null,
    navHeading: null,
    navModes: null,
    seen: null,
    seenPos: null,
    rssi: null,
    acasAdvisory: null,
    timestamp: row.ingestedAt,
  };
}

export async function readAdsbFromD1(options: {
  mode: "mil" | "civ";
  max: number;
  west?: number;
  south?: number;
  east?: number;
  north?: number;
  maxAgeMs?: number;
}): Promise<{
  aircraft: MilitaryAircraft[];
  count: number;
  source: "d1";
} & MaritimeFeedMeta | null> {
  try {
    const db = await getDb();
    const maxAge =
      options.maxAgeMs ??
      (options.mode === "civ" ? ADSB_CIV_D1_TTL_MS : ADSB_D1_TTL_MS);
    const hasBbox =
      options.west != null &&
      options.south != null &&
      options.east != null &&
      options.north != null;

    // 최신 N행만 읽고 자르면, 마지막 틱이 한 지역(예: 보강 수집 3곳)만 담았을 때
    // 그 지역만 남고 다른 지역 행은 신선도 안에 있는데도 통째로 빠졌다.
    // 신선도 창 전체(＋여유분)를 읽고 나중에 위경도로 고르게 추린다.
    const candidateLimit = Math.min(Math.max(options.max * 3, 2_500), 10_000);
    const whereFor = (cutoffIso: string) => {
      const modeFilter = eq(adsbAircraft.mode, options.mode);
      const freshFilter = gte(adsbAircraft.ingestedAt, cutoffIso);
      if (!hasBbox) return and(modeFilter, freshFilter);
      return and(
        modeFilter,
        freshFilter,
        gte(adsbAircraft.lat, options.south!),
        lte(adsbAircraft.lat, options.north!),
        gte(adsbAircraft.lng, options.west!),
        lte(adsbAircraft.lng, options.east!),
      );
    };
    const load = (cutoffMs: number) =>
      db
        .select()
        .from(adsbAircraft)
        .where(whereFor(new Date(Date.now() - cutoffMs).toISOString()))
        .orderBy(desc(adsbAircraft.ingestedAt))
        .limit(candidateLimit);

    let rows = await load(maxAge);
    if (rows.length === 0) rows = await load(ADSB_D1_STALE_FALLBACK_MS);
    if (rows.length === 0) return null;

    // 군용기는 격자로 솎지 않는다(있는 대로). 민항만 전 세계에 고르게 뽑는다.
    const picked =
      hasBbox || options.mode === "mil" ? rows.slice(0, options.max) : selectWorldwideAdsbRows(rows, options.max);
    const aircraft = picked.map(rowToAircraft);
    if (aircraft.length === 0) return null;
    // 항공기 payload의 timestamp는 관측 시각, 행의 ingestedAt은 수집 시각이다.
    const freshness = computeAdsbFeedFreshness(
      picked.map((r) => ({
        ingestedAt: r.ingestedAt,
        timestamp: parsePayload(r.payloadJson)?.timestamp ?? null,
      })),
      options.mode,
    );
    return {
      source: "d1",
      receivedAt: freshness.receivedAt,
      asOf: freshness.asOf,
      stale: freshness.stale,
      count: aircraft.length,
      aircraft,
    };
  } catch {
    return null;
  }
}

/**
 * 전 세계 민항 표본 고르기.
 *
 * D1에는 여러 틱이 섞여 있고(민항 신선도 55분 ≈ 5~6틱), 틱마다 담긴 지역이 다르다.
 * 정렬 순서대로 `max` 만 자르면 뒤 틱의 지역이 사라지므로 위경도 셀에 상한을 두고
 * 라운드로빈으로 전 세계에 나눠 담는다(대륙·대양이 한쪽에 몰리지 않게).
 */
export function selectWorldwideAdsbRows<T extends { lat: number; lng: number }>(
  rows: readonly T[],
  max: number,
): T[] {
  return thinWorldwide(rows, { cellDeg: 8, perCell: 24, max });
}

/** Vercel 등 D1 바인딩 없을 때 cron 워커 /ais 로 폴백 */
export async function readAisFromIngestWorker(options: {
  category?: "military" | "commercial" | "other" | "all";
  max: number;
}): Promise<{ vessels: AisVessel[]; count: number; source: "d1" } & MaritimeFeedMeta | null> {
  const base = ingestWorkerBase();
  if (!base) return null;
  const category = options.category ?? "all";
  try {
    const qs = new URLSearchParams({
      max: String(options.max),
      category,
    });
    const res = await fetch(`${base}/ais?${qs.toString()}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as { vessels?: AisVessel[]; receivedAt?: string; asOf?: string };
    if (!Array.isArray(payload.vessels) || payload.vessels.length === 0) return null;
    const vessels = payload.vessels
      .map(ensureMilitaryKind)
      .filter((v) => {
        if (!options.category || options.category === "all") return true;
        return v.category === options.category;
      });
    if (vessels.length === 0) return null;
    const freshness = computeFeedFreshness({
      snapshotTimes: [payload.receivedAt ?? null],
      observationTimes: vessels.map((v) => v.timestamp),
      freshWindowMs: AIS_D1_TTL_MS,
    });
    return {
      source: "d1",
      receivedAt: freshness.receivedAt ?? payload.receivedAt ?? vessels[0]?.timestamp ?? "",
      asOf: freshness.asOf ?? payload.asOf ?? null,
      stale: freshness.stale,
      count: vessels.length,
      vessels,
    };
  } catch {
    return null;
  }
}

/** Vercel 등 D1 바인딩 없을 때 cron 워커 /adsb 로 폴백 */
export async function readAdsbFromIngestWorker(options: {
  mode: "mil" | "civ";
  max: number;
  west?: number;
  south?: number;
  east?: number;
  north?: number;
}): Promise<{
  aircraft: MilitaryAircraft[];
  count: number;
  source: "d1";
} & MaritimeFeedMeta | null> {
  const base = ingestWorkerBase();
  if (!base) return null;
  try {
    const qs = new URLSearchParams({
      mode: options.mode,
      max: String(options.max),
    });
    if (options.west != null) qs.set("west", String(options.west));
    if (options.south != null) qs.set("south", String(options.south));
    if (options.east != null) qs.set("east", String(options.east));
    if (options.north != null) qs.set("north", String(options.north));
    const res = await fetch(`${base}/adsb?${qs.toString()}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      aircraft?: MilitaryAircraft[];
      receivedAt?: string;
      asOf?: string;
    };
    if (!Array.isArray(payload.aircraft) || payload.aircraft.length === 0) return null;
    const freshness = computeFeedFreshness({
      snapshotTimes: [payload.receivedAt ?? null],
      observationTimes: payload.aircraft.map((ac) => ac.timestamp),
      freshWindowMs: options.mode === "civ" ? ADSB_CIV_D1_TTL_MS : ADSB_D1_TTL_MS,
    });
    return {
      source: "d1",
      receivedAt: freshness.receivedAt ?? payload.receivedAt ?? payload.aircraft[0]?.timestamp ?? "",
      asOf: freshness.asOf ?? payload.asOf ?? null,
      stale: freshness.stale,
      count: payload.aircraft.length,
      aircraft: payload.aircraft,
    };
  } catch {
    return null;
  }
}

export async function writeAdsbToD1(
  aircraft: MilitaryAircraft[],
  mode: "mil" | "civ",
  hub?: string,
): Promise<number> {
  if (aircraft.length === 0) return 0;
  const db = await getDb();
  const ingestedAt = new Date().toISOString();
  let written = 0;
  const chunk = 30;
  for (let i = 0; i < aircraft.length; i += chunk) {
    const slice = aircraft.slice(i, i + chunk);
    await db
      .insert(adsbAircraft)
      .values(
        slice.map((ac) => ({
          id: `${mode}:${ac.hex}`,
          hex: ac.hex,
          mode,
          callsign: ac.callsign,
          registration: ac.registration,
          lat: ac.lat,
          lng: ac.lng,
          altitude: ac.altitude,
          altitudeGeom: ac.altitudeGeom,
          groundSpeed: ac.groundSpeed,
          track: ac.track,
          type: ac.type,
          category: ac.category,
          dbFlags: ac.dbFlags,
          squawk: ac.squawk,
          emergency: ac.emergency,
          payloadJson: JSON.stringify(ac),
          hub: hub ?? null,
          ingestedAt,
        })),
      )
      .onConflictDoUpdate({
        target: adsbAircraft.id,
        set: {
          callsign: sql`excluded.callsign`,
          registration: sql`excluded.registration`,
          lat: sql`excluded.lat`,
          lng: sql`excluded.lng`,
          altitude: sql`excluded.altitude`,
          altitudeGeom: sql`excluded.altitude_geom`,
          groundSpeed: sql`excluded.ground_speed`,
          track: sql`excluded.track`,
          type: sql`excluded.type`,
          category: sql`excluded.category`,
          dbFlags: sql`excluded.db_flags`,
          squawk: sql`excluded.squawk`,
          emergency: sql`excluded.emergency`,
          payloadJson: sql`excluded.payload_json`,
          hub: sql`excluded.hub`,
          ingestedAt: sql`excluded.ingested_at`,
        },
      });
    written += slice.length;
  }
  return written;
}

function tunnelRowToPoint(row: typeof submarineTunnels.$inferSelect): StaticPoint {
  return {
    id: row.id,
    kind: "submarine-tunnel",
    name: row.name,
    lat: row.lat,
    lng: row.lng,
    tier: row.tier,
    meta: {
      nameEn: row.nameEn,
      country: row.country,
      lengthKm: row.lengthKm,
      startLat: row.startLat,
      startLng: row.startLng,
      endLat: row.endLat,
      endLng: row.endLng,
      riskNote: row.riskNote,
      relatedTickers: row.relatedTickers,
    },
  };
}

export async function readSubmarineTunnelsFromD1(): Promise<{
  tunnels: StaticPoint[];
  count: number;
  source: "d1" | "seed";
} | null> {
  try {
    const db = await getDb();
    const rows = await db.select().from(submarineTunnels).limit(200);
    if (rows.length === 0) {
      return { tunnels: SUBMARINE_TUNNEL_SEED, count: SUBMARINE_TUNNEL_SEED.length, source: "seed" };
    }
    return {
      source: "d1",
      count: rows.length,
      tunnels: rows.map(tunnelRowToPoint),
    };
  } catch {
    return { tunnels: SUBMARINE_TUNNEL_SEED, count: SUBMARINE_TUNNEL_SEED.length, source: "seed" };
  }
}

/** 시드가 D1에 없으면 한 번 채워 둔다 (warm) */
export async function ensureSubmarineTunnelsSeeded(): Promise<number> {
  try {
    const db = await getDb();
    const existing = await db.select({ id: submarineTunnels.id }).from(submarineTunnels).limit(1);
    if (existing.length > 0) return 0;
    const ingestedAt = new Date().toISOString();
    await db.insert(submarineTunnels).values(
      SUBMARINE_TUNNEL_SEED.map((t) => ({
        id: t.id,
        name: t.name,
        nameEn: typeof t.meta?.nameEn === "string" ? t.meta.nameEn : null,
        lat: t.lat,
        lng: t.lng,
        startLat: typeof t.meta?.startLat === "number" ? t.meta.startLat : null,
        startLng: typeof t.meta?.startLng === "number" ? t.meta.startLng : null,
        endLat: typeof t.meta?.endLat === "number" ? t.meta.endLat : null,
        endLng: typeof t.meta?.endLng === "number" ? t.meta.endLng : null,
        country: typeof t.meta?.country === "string" ? t.meta.country : null,
        lengthKm: typeof t.meta?.lengthKm === "number" ? t.meta.lengthKm : null,
        riskNote: typeof t.meta?.riskNote === "string" ? t.meta.riskNote : null,
        relatedTickers:
          typeof t.meta?.relatedTickers === "string" ? t.meta.relatedTickers : null,
        tier: t.tier ?? 1,
        ingestedAt,
      })),
    );
    return SUBMARINE_TUNNEL_SEED.length;
  } catch {
    return 0;
  }
}
