/**
 * 속보 여러 건의 물리 근거를 서버에서 한 번에 본다.
 *
 * 사건 파일 자동 근거(`caseFile/autoSensors.ts`)를 그대로 돌리고, 「사건 발생」을 뒷받침한 근거만
 * 줄여서 돌려준다. 봉인된 원본(frozenPayload)은 내보내지 않는다. 배지는 종류·강도·거리·시간차만 있으면 된다.
 *
 * 속보는 48시간 안의 것이라 FIRMS는 D1(최근 48시간)만 읽고 NASA 보관 자료는 부르지 않는다.
 * 같은 속보는 10분 동안 기억해 화면 여러 개가 물어도 D1을 한 번만 읽는다.
 */

import { desc, gte } from "drizzle-orm";
import type { AppDb } from "@/db/client";
import { ukmtoIncidents } from "@/db/schema";
import { buildAutoSensorLinks, type AutoUkmtoRow } from "@/lib/caseFile/autoSensors";
import { evidenceSourceKind } from "@/lib/caseFile/sourceKind";
import type { CaseIncident } from "@/lib/caseFile/types";
import {
  FLASH_PHYSICAL_KINDS,
  type FlashPhysical,
  type FlashPhysicalAnchor,
  type FlashPhysicalEvidence,
  type FlashPhysicalKind,
} from "@/lib/news/flashPhysicalText";

/** 한 번에 받는 속보 수 */
export const FLASH_PHYSICAL_MAX_ANCHORS = 60;
/** 이보다 오래된 속보는 D1에 센서 기록이 없어 대조하지 않는다 */
export const FLASH_PHYSICAL_MAX_AGE_MS = 50 * 3_600_000;
const CACHE_MS = 10 * 60_000;
const CACHE_MAX = 2_000;
const CONCURRENCY = 6;

const cache = new Map<string, { at: number; value: FlashPhysical }>();

function cacheKey(a: FlashPhysicalAnchor): string {
  return [a.id, a.lat.toFixed(3), a.lng.toFixed(3), Math.round(a.at / 60_000), a.kind, a.selfUkmto ? 1 : 0].join("|");
}

/** 클라이언트가 보낸 앵커를 그대로 믿지 않고 모양·범위를 다시 본다 */
export function sanitizeAnchors(raw: unknown, now: number = Date.now()): FlashPhysicalAnchor[] {
  if (!Array.isArray(raw)) return [];
  const out: FlashPhysicalAnchor[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    if (out.length >= FLASH_PHYSICAL_MAX_ANCHORS) break;
    if (!r || typeof r !== "object") continue;
    const a = r as Record<string, unknown>;
    const id = typeof a.id === "string" ? a.id.trim().slice(0, 200) : "";
    const lat = typeof a.lat === "number" ? a.lat : Number.NaN;
    const lng = typeof a.lng === "number" ? a.lng : Number.NaN;
    const at = typeof a.at === "number" ? a.at : Number.NaN;
    const kind = a.kind === "strike" || a.kind === "maritime" ? a.kind : null;
    if (!id || !kind || seen.has(id)) continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    if (!Number.isFinite(at) || at > now + 3_600_000 || now - at > FLASH_PHYSICAL_MAX_AGE_MS) continue;
    seen.add(id);
    out.push({ id, lat, lng, at, kind, selfUkmto: a.selfUkmto === true });
  }
  return out;
}

function incidentOf(a: FlashPhysicalAnchor): CaseIncident {
  return {
    place: { label: "", lat: a.lat, lng: a.lng, precision: "source", source: "impact" },
    occurredAt: new Date(a.at).toISOString(),
    occurredAtSource: "article",
  };
}

function isFlashKind(kind: string): kind is FlashPhysicalKind {
  return (FLASH_PHYSICAL_KINDS as readonly string[]).includes(kind);
}

async function loadUkmto(db: AppDb, anchors: readonly FlashPhysicalAnchor[]): Promise<AutoUkmtoRow[] | null> {
  if (!anchors.some((a) => a.kind === "maritime" && !a.selfUkmto)) return [];
  const oldest = Math.min(...anchors.map((a) => a.at)) - 24 * 3_600_000;
  try {
    const rows = await db
      .select({
        id: ukmtoIncidents.id,
        incidentTypeName: ukmtoIncidents.incidentTypeName,
        lat: ukmtoIncidents.lat,
        lng: ukmtoIncidents.lng,
        place: ukmtoIncidents.place,
        utcDateOfIncident: ukmtoIncidents.utcDateOfIncident,
        utcDateCreated: ukmtoIncidents.utcDateCreated,
      })
      .from(ukmtoIncidents)
      .where(gte(ukmtoIncidents.utcDateOfIncident, new Date(oldest).toISOString()))
      .orderBy(desc(ukmtoIncidents.utcDateOfIncident))
      .limit(200);
    return rows;
  } catch {
    return null;
  }
}

async function one(
  db: AppDb,
  anchor: FlashPhysicalAnchor,
  ukmto: AutoUkmtoRow[] | null,
): Promise<FlashPhysical> {
  const { links, unavailable } = await buildAutoSensorLinks(db, incidentOf(anchor), {
    eventType: anchor.kind,
    firmsArchive: false,
    ukmto: ukmto ?? undefined,
    skipUkmto: anchor.selfUkmto,
  });
  const evidence: FlashPhysicalEvidence[] = [];
  for (const link of links) {
    if (link.role !== "supports") continue;
    const kind = evidenceSourceKind(link.sourceKey);
    if (!isFlashKind(kind)) continue;
    evidence.push({
      kind,
      strength: link.strength,
      distanceKm: link.relevance?.distanceKm ?? null,
      timeDeltaMinutes: link.relevance?.timeDeltaMinutes ?? null,
    });
  }
  const missing: string[] = [...unavailable];
  if (anchor.kind === "maritime" && !anchor.selfUkmto && ukmto === null) missing.push("ukmto");
  return { checkedAt: new Date().toISOString(), evidence, unavailable: missing };
}

/** 앵커마다 물리 근거를 본다. 센서 하나가 실패해도 다른 속보·센서는 돌려준다 */
export async function computeFlashPhysicalBatch(
  db: AppDb,
  anchors: readonly FlashPhysicalAnchor[],
  now: number = Date.now(),
): Promise<Record<string, FlashPhysical>> {
  const out: Record<string, FlashPhysical> = {};
  const todo: FlashPhysicalAnchor[] = [];
  for (const a of anchors) {
    const hit = cache.get(cacheKey(a));
    if (hit && now - hit.at < CACHE_MS) out[a.id] = hit.value;
    else todo.push(a);
  }
  if (todo.length === 0) return out;
  const ukmto = await loadUkmto(db, todo);
  let next = 0;
  const workers = Array.from({ length: Math.min(CONCURRENCY, todo.length) }, async () => {
    while (next < todo.length) {
      const a = todo[next++]!;
      try {
        const value = await one(db, a, ukmto);
        out[a.id] = value;
        // 센서를 하나라도 못 읽었으면 기억하지 않는다. 다음 물음에 다시 본다
        if (value.unavailable.length === 0) cache.set(cacheKey(a), { at: now, value });
      } catch {
        out[a.id] = { checkedAt: new Date().toISOString(), evidence: [], unavailable: ["all"] };
      }
    }
  });
  await Promise.all(workers);
  if (cache.size > CACHE_MAX) {
    for (const [k, v] of cache) {
      if (now - v.at >= CACHE_MS || cache.size > CACHE_MAX) cache.delete(k);
    }
  }
  return out;
}

/** 테스트용 */
export function __resetFlashPhysicalCache(): void {
  cache.clear();
}
