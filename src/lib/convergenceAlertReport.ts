/**
 * 수렴 경보 「발화 보고」 검증 — 클라이언트 Flash 감시자가 울린 수렴 경보를
 * D1에 남길 수 있는 기록으로 바꾼다(순수 함수).
 *
 * 왜 서버가 좌표를 다시 채우나
 *  - 클라이언트가 보낸 좌표·범위를 그대로 믿으면 누구나 아무 좌표에 「수렴 경보」를 심어
 *    적중률을 오염시킬 수 있다. flashpointId 가 알려진 화약고(21곳)일 때만 받고,
 *    중심·범위는 서버의 화약고 정의에서 가져온다.
 *  - 소문자·제어문자가 섞인 축 라벨은 정제해 길이를 제한한다.
 *  - triggeredAt 은 지금과 너무 멀면 버린다(미래 5분 초과 · 과거 24시간 초과).
 *  - 같은 화약고·같은 6시간 버킷은 한 건으로 묶는다(브라우저마다 울려도 한 건).
 */

import { PRECONFLICT_FLASHPOINTS } from "@/lib/preConflictConvergence";
import {
  CONVERGENCE_ALERT_BUCKET_MS,
  isValidLatLng,
  toEpochMs,
  type ConvergenceAlertBounds,
} from "@/lib/convergenceScoring";

export const CONVERGENCE_ALERT_REPORT_MAX = 20;
export const CONVERGENCE_ALERT_FUTURE_TOLERANCE_MS = 5 * 60_000;
export const CONVERGENCE_ALERT_STALE_MS = 24 * 3_600_000;

export type ConvergenceAlertTier = "elevated" | "critical";

export type ConvergenceAlertRecord = {
  id: string;
  flashpointId: string;
  triggeredAt: number;
  centerLat: number;
  centerLng: number;
  bounds: ConvergenceAlertBounds | null;
  axes: string[];
  axisCount: number;
  tier: ConvergenceAlertTier;
};

export type ConvergenceAlertReportRejection = { index: number; reason: string };

export type ConvergenceAlertReportParseResult = {
  records: ConvergenceAlertRecord[];
  rejected: ConvergenceAlertReportRejection[];
};

function cleanAxisLabel(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, 40);
}

type FlashpointLookup = {
  id: string;
  nameKo: string;
  lat: number;
  lng: number;
  boxes: readonly { minLat: number; maxLat: number; minLng: number; maxLng: number }[];
};

const FLASHPOINT_BY_ID: ReadonlyMap<string, FlashpointLookup> = new Map(
  PRECONFLICT_FLASHPOINTS.map((fp) => [fp.id, fp as FlashpointLookup]),
);

/** 알려진 화약고 id 인가 */
export function isKnownFlashpointId(id: string): boolean {
  return FLASHPOINT_BY_ID.has(id);
}

/**
 * 화약고의 권역 상자 전부. 기록에는 첫 상자만 남아서(`bounds`), 상자가 여럿인 곳(사헬·그린란드/GIUK)은
 * 채점할 때 이 함수로 정의를 다시 읽는다. 모르는 id는 빈 목록이다.
 */
export function flashpointBoxes(id: string): ConvergenceAlertBounds[] {
  const fp = FLASHPOINT_BY_ID.get(id);
  if (!fp || !Array.isArray(fp.boxes)) return [];
  return fp.boxes.map((b) => ({ minLat: b.minLat, maxLat: b.maxLat, minLng: b.minLng, maxLng: b.maxLng }));
}

/** 화약고 키워드(소문자). 뉴스 사건이 이 권역 이야기인지 가릴 때 쓴다. 모르는 id는 빈 목록이다 */
export function flashpointKeywords(id: string): readonly string[] {
  return PRECONFLICT_FLASHPOINTS.find((f) => f.id === id)?.keywords ?? [];
}

/**
 * 한 건을 검증·정규화한다. 실패하면 이유 문자열을 돌려준다.
 */
export function parseConvergenceAlertReport(
  raw: unknown,
  index: number,
  now: number,
): { record: ConvergenceAlertRecord } | { reason: string } {
  void index;
  if (!raw || typeof raw !== "object") return { reason: "invalid_item" };
  const input = raw as Record<string, unknown>;

  const flashpointId = typeof input.flashpointId === "string" ? input.flashpointId.trim() : "";
  const flashpoint = FLASHPOINT_BY_ID.get(flashpointId);
  if (!flashpoint) return { reason: "unknown_flashpoint" };
  if (!isValidLatLng(flashpoint.lat, flashpoint.lng)) return { reason: "flashpoint_coords_invalid" };

  const triggeredAt = toEpochMs(
    typeof input.triggeredAt === "number" || typeof input.triggeredAt === "string"
      ? input.triggeredAt
      : null,
  );
  if (triggeredAt == null) return { reason: "invalid_triggered_at" };
  if (triggeredAt > now + CONVERGENCE_ALERT_FUTURE_TOLERANCE_MS) return { reason: "triggered_in_future" };
  if (triggeredAt < now - CONVERGENCE_ALERT_STALE_MS) return { reason: "triggered_too_old" };

  const axesRaw = Array.isArray(input.axes) ? input.axes : [];
  const axes: string[] = [];
  for (const item of axesRaw.slice(0, 8)) {
    const label = cleanAxisLabel(item);
    if (label && !axes.includes(label)) axes.push(label);
  }

  const rawAxisCount =
    typeof input.axisCount === "number" && Number.isFinite(input.axisCount)
      ? Math.floor(input.axisCount)
      : axes.length;
  const axisCount = rawAxisCount > 0 ? rawAxisCount : axes.length;
  if (axisCount < 3) return { reason: "axis_count_below_threshold" };
  if (axisCount > 12) return { reason: "axis_count_too_high" };

  const tier: ConvergenceAlertTier =
    input.tier === "elevated" || input.tier === "critical"
      ? input.tier
      : axisCount >= 4
        ? "critical"
        : "elevated";

  const box = Array.isArray(flashpoint.boxes) && flashpoint.boxes.length > 0 ? flashpoint.boxes[0]! : null;
  const bounds: ConvergenceAlertBounds | null = box
    ? { minLat: box.minLat, maxLat: box.maxLat, minLng: box.minLng, maxLng: box.maxLng }
    : null;

  const bucket = Math.floor(triggeredAt / CONVERGENCE_ALERT_BUCKET_MS);
  return {
    record: {
      id: `${flashpointId}:${bucket}`,
      flashpointId,
      triggeredAt,
      centerLat: flashpoint.lat,
      centerLng: flashpoint.lng,
      bounds,
      axes,
      axisCount,
      tier,
    },
  };
}

/**
 * 요청 본문을 받아 검증된 기록 목록으로 바꾼다.
 * `{ alerts: [...] }` 배열과 단일 보고 객체(`{ flashpointId, ... }`) 둘 다 받는다.
 */
export function parseConvergenceAlertReports(body: unknown, now: number): ConvergenceAlertReportParseResult {
  let list: unknown[];
  if (Array.isArray(body)) {
    list = body;
  } else if (body && typeof body === "object" && Array.isArray((body as { alerts?: unknown }).alerts)) {
    list = (body as { alerts: unknown[] }).alerts;
  } else if (body && typeof body === "object") {
    list = [body];
  } else {
    return { records: [], rejected: [{ index: 0, reason: "invalid_body" }] };
  }

  const records: ConvergenceAlertRecord[] = [];
  const rejected: ConvergenceAlertReportRejection[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < list.length; i += 1) {
    if (i >= CONVERGENCE_ALERT_REPORT_MAX) {
      rejected.push({ index: i, reason: "too_many" });
      continue;
    }
    const parsed = parseConvergenceAlertReport(list[i], i, now);
    if ("reason" in parsed) {
      rejected.push({ index: i, reason: parsed.reason });
      continue;
    }
    if (seen.has(parsed.record.id)) {
      rejected.push({ index: i, reason: "duplicate_in_request" });
      continue;
    }
    seen.add(parsed.record.id);
    records.push(parsed.record);
  }
  return { records, rejected };
}
