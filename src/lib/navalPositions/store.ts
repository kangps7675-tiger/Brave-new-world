/**
 * 외국 항모·키로프급 기함 위치 D1 오버라이드 저장소.
 *
 * 읽기: `loadMergedForeignCarriers()` — D1을 읽어 검증 통과 행만 시드에 병합한다.
 *   D1이 연결되지 않았거나(로컬·Vercel) 조회가 실패하면 **조용히** 정적 시드로 폴백한다
 *   (로그·예외 없음 · 서비스 중단 0건).
 * 쓰기: `applyNavalPositionDrafts()` — 검증을 마친 초안을 upsert한다.
 *   이미 D1에 더 새로운 `as_of`가 있으면 덮어쓰지 않고 `older_than_existing`으로 거부한다.
 */
import { getDb } from "@/db";
import { navalPositionOverrides } from "@/db/schema";
import { FOREIGN_CARRIERS_SEED, type ForeignCarrier } from "@/data/foreignCarriers";
import {
  cloneForeignCarrierSeed,
  mergeForeignCarrierOverrides,
  type NavalOverrideRejection,
} from "./merge";
import {
  navalAsOfDateKey,
  type NavalPositionOverrideDraft,
  type NavalPositionRejectReason,
} from "./validation";

export type ForeignCarriersSource = "d1" | "seed-fallback";

export type LoadedForeignCarriers = {
  carriers: ForeignCarrier[];
  appliedIds: string[];
  rejected: NavalOverrideRejection[];
  /** d1 = D1을 읽었다(오버라이드 0건이어도) · seed-fallback = D1 미연결·실패로 시드만 */
  source: ForeignCarriersSource;
};

/** D1 오버라이드 표 전체 — D1 미연결·실패면 null (예외를 던지지 않는다) */
export async function loadNavalPositionOverrideRows(): Promise<unknown[] | null> {
  try {
    const db = await getDb();
    const rows = await db.select().from(navalPositionOverrides);
    return Array.isArray(rows) ? rows : null;
  } catch {
    return null;
  }
}

/** 시드 + D1 검증 통과 오버라이드 병합. 실패하면 조용히 시드만 돌려준다. */
export async function loadMergedForeignCarriers(
  now: number = Date.now(),
): Promise<LoadedForeignCarriers> {
  const rows = await loadNavalPositionOverrideRows();
  if (rows === null) {
    return {
      carriers: cloneForeignCarrierSeed(FOREIGN_CARRIERS_SEED),
      appliedIds: [],
      rejected: [],
      source: "seed-fallback",
    };
  }
  try {
    const merged = mergeForeignCarrierOverrides(FOREIGN_CARRIERS_SEED, rows, now);
    return { ...merged, source: "d1" };
  } catch {
    return {
      carriers: cloneForeignCarrierSeed(FOREIGN_CARRIERS_SEED),
      appliedIds: [],
      rejected: [],
      source: "seed-fallback",
    };
  }
}

/** 검증을 마친 오버라이드 한 건을 D1에 upsert한다. 실패는 호출부가 처리하도록 던진다. */
export async function upsertNavalPositionOverride(
  draft: NavalPositionOverrideDraft,
): Promise<string> {
  const db = await getDb();
  const updatedAt = new Date().toISOString();
  const values = {
    shipId: draft.shipId,
    status: draft.status,
    lat: draft.lat,
    lng: draft.lng,
    locationKo: draft.locationKo,
    locationEn: draft.locationEn,
    statusLabelKo: draft.statusLabelKo,
    statusLabelEn: draft.statusLabelEn,
    noteKo: draft.noteKo,
    asOf: draft.asOf,
    evidenceUrl: draft.evidenceUrl,
    sourceTier: draft.sourceTier,
    updatedBy: draft.updatedBy || "api",
    updatedAt,
  };
  await db
    .insert(navalPositionOverrides)
    .values(values)
    .onConflictDoUpdate({
      target: navalPositionOverrides.shipId,
      set: {
        status: values.status,
        lat: values.lat,
        lng: values.lng,
        locationKo: values.locationKo,
        locationEn: values.locationEn,
        statusLabelKo: values.statusLabelKo,
        statusLabelEn: values.statusLabelEn,
        noteKo: values.noteKo,
        asOf: values.asOf,
        evidenceUrl: values.evidenceUrl,
        sourceTier: values.sourceTier,
        updatedBy: values.updatedBy,
        updatedAt: values.updatedAt,
      },
    });
  return updatedAt;
}

export type ApplyNavalDraftsResult = {
  applied: string[];
  rejected: NavalOverrideRejection[];
  storageErrors: number;
  dbUnavailable: boolean;
};

function existingAsOfMap(rows: readonly unknown[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const id = typeof rec.shipId === "string" ? rec.shipId : "";
    const asOf = typeof rec.asOf === "string" ? rec.asOf : "";
    const key = navalAsOfDateKey(asOf);
    if (id && key) map.set(id, key);
  }
  return map;
}

/**
 * 검증된 초안을 D1에 반영한다.
 * 기존 D1 행보다 `as_of` 날짜가 오래된 초안은 `older_than_existing`으로 거부한다.
 */
export async function applyNavalPositionDrafts(
  drafts: readonly NavalPositionOverrideDraft[],
): Promise<ApplyNavalDraftsResult> {
  const rows = await loadNavalPositionOverrideRows();
  if (rows === null) {
    return { applied: [], rejected: [], storageErrors: 0, dbUnavailable: true };
  }
  const existingDates = existingAsOfMap(rows);
  const applied: string[] = [];
  const rejected: NavalOverrideRejection[] = [];
  let storageErrors = 0;

  for (const draft of drafts) {
    const previousDate = existingDates.get(draft.shipId);
    const nextDate = navalAsOfDateKey(draft.asOf);
    if (previousDate && nextDate && previousDate > nextDate) {
      const reasons: NavalPositionRejectReason[] = ["older_than_existing"];
      rejected.push({ shipId: draft.shipId, reasons });
      continue;
    }
    try {
      await upsertNavalPositionOverride(draft);
      if (nextDate) existingDates.set(draft.shipId, nextDate);
      applied.push(draft.shipId);
    } catch {
      storageErrors += 1;
      rejected.push({ shipId: draft.shipId, reasons: ["storage_error"] });
    }
  }

  return { applied, rejected, storageErrors, dbUnavailable: false };
}
