/**
 * 조준경(레티클) 오버레이 상태 — 순수 계산만 한다.
 *
 * - 화면에 띄우는 목표 좌표·출처·좌표 신뢰 등급을 정한다.
 * - 등급은 실제 데이터 근거로만 가른다:
 *     exact       — 원문(보고서·공식 문서)에 좌표가 적혀 있음 (보고서 명시 좌표 핀)
 *     unconfirmed — 출처가 좌표를 줬지만 정확한 주소·시설은 공개되지 않음 (속보·인프라)
 *     estimated   — 집계·사건 모델이 붙인 대략 좌표 (수렴 경보·GDELT/ACLED 교전)
 * - 확실한 척하지 않는다. 등급 문구를 항상 함께 돌려준다.
 */

import type { ShowreelStop, ShowreelStopKind } from "@/lib/showreel/selectShowreelStops";

export type ReticleCertainty = "exact" | "unconfirmed" | "estimated";

export type ReticleBadge = { ko: string; en: string };

export const RETICLE_CERTAINTY_BADGE: Record<ReticleCertainty, ReticleBadge> = {
  exact: { ko: "원문 명시 좌표", en: "Coordinate stated in source text" },
  unconfirmed: { ko: "정확한 주소 미공개", en: "Exact address not released" },
  estimated: { ko: "추정 위치", en: "Estimated position" },
};

export type ReticleTarget = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  labelEn?: string;
  source: string;
  certainty: ReticleCertainty;
  badge: ReticleBadge;
  /** `26.6000°N 56.3000°E` */
  coordText: string;
  /** 조준이 끝난 뒤 카메라 줌 (없으면 null) */
  zoom?: number | null;
};

function finiteCoord(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/** 좌표를 도·분·초 대신 소수 4자리 방위 표기로 — `26.6000°N 56.3000°E` */
export function formatReticleCoords(lat: number, lng: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(4)}°${ns} ${Math.abs(lng).toFixed(4)}°${ew}`;
}

/** 레티클 목표를 만든다. 좌표가 이상하거나 이름이 비면 null */
export function makeReticleTarget(input: {
  id: string;
  lat: number;
  lng: number;
  label: string;
  labelEn?: string;
  source: string;
  certainty: ReticleCertainty;
  zoom?: number | null;
}): ReticleTarget | null {
  const coord = finiteCoord(input.lat, input.lng);
  if (!coord) return null;
  const label = (input.label ?? "").trim();
  if (!label) return null;
  return {
    id: input.id,
    lat: coord.lat,
    lng: coord.lng,
    label,
    ...(input.labelEn?.trim() ? { labelEn: input.labelEn.trim() } : {}),
    source: (input.source ?? "").trim() || "출처 미확인",
    certainty: input.certainty,
    badge: RETICLE_CERTAINTY_BADGE[input.certainty],
    coordText: formatReticleCoords(coord.lat, coord.lng),
    zoom: typeof input.zoom === "number" && Number.isFinite(input.zoom) ? input.zoom : null,
  };
}

/** 쇼릴 정류장 종류 → 좌표 신뢰 등급 */
export function showreelStopCertainty(kind: ShowreelStopKind): ReticleCertainty {
  if (kind === "breaking") return "unconfirmed";
  return "estimated";
}

/** 쇼릴 정류장 → 레티클 목표 */
export function reticleTargetFromShowreelStop(
  stop: ShowreelStop,
  en: boolean,
  zoom?: number | null,
): ReticleTarget | null {
  return makeReticleTarget({
    id: stop.id,
    lat: stop.lat,
    lng: stop.lng,
    label: en ? stop.titleEn || stop.title : stop.title,
    labelEn: stop.titleEn,
    source: stop.source ?? (en ? "Live showreel" : "라이브 쇼릴"),
    certainty: showreelStopCertainty(stop.kind),
    zoom,
  });
}

/** 온톨로지 노드 종류 → 좌표 신뢰 등급. 좌표를 그릴 수 없는 종류는 null */
export function reticleCertaintyForNodeKind(kind: string): ReticleCertainty | null {
  switch (kind) {
    case "breaking":
    case "infra":
    case "cable":
      return "unconfirmed";
    case "event":
    case "convergence":
      return "estimated";
    default:
      return null;
  }
}
