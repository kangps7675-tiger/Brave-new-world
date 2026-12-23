/**
 * 속보 배지에 물리 근거를 잇는다.
 *
 * 서버(`/api/flash-physical`)가 사건 파일과 같은 함수(`caseFile/autoSensors.ts`)로
 * 위성 열점·공습 위협·공습경보·UKMTO 공격 경보를 속보 좌표·시각에 맞춰 보고,
 * 「사건 발생」을 뒷받침하는 근거만 돌려준다. 여기서는 그 근거를 사건 파일 규칙(`computeClaimVerdict`)으로
 * 다시 읽어 배지를 한 칸까지만 올린다.
 *
 * 올리는 규칙
 *  - 서로 다른 종류의 「중」 근거 2개 이상(사건 파일의 「확인」): 단독 보도·자료 없음 → 유력, 유력 → 확인
 *  - 「중」 근거 1종: 단독 보도 → 유력. 자료 없음과 유력은 그대로 둔다
 *  - 내리지는 않는다. 센서에 아무것도 없다는 것은 일이 없었다는 뜻이 아니다
 *
 * 좌표를 출처가 직접 준 속보(Liveuamap·UKMTO·NGA)만 대조한다. Liveuamap 자리에 들어온 텔레그램·mapa.ua
 * 대체 속보는 지명 사전 좌표라 뺀다. RSS 속보 좌표는 제목에서 지명을 찾아
 * 붙인 값이라 엉뚱한 곳의 열점이 붙을 수 있어서 뺀다. 타격·선박 피격 글이 아니면 대조하지 않는다.
 */

import type { Verdict } from "@/lib/caseFile/types";
import { computeClaimVerdict } from "@/lib/caseFile/verdict";
import { isShipIncident, type StackItem } from "@/lib/incidentStack/build";
import type { FlashVerdict, FlashVerdictInfo } from "@/lib/news/flashVerdict";
import { isStrikeEventText } from "@/lib/strikeFlames";
import {
  FLASH_PHYSICAL_KINDS,
  type FlashPhysical,
  type FlashPhysicalAnchor,
  type FlashPhysicalEvidence,
  type FlashPhysicalKind,
} from "@/lib/news/flashPhysicalText";

export * from "@/lib/news/flashPhysicalText";

/** 배지에 물리 근거를 대조할 속보인가. 대조하면 서버에 보낼 앵커를 만든다 */
export function flashPhysicalAnchor(item: StackItem): FlashPhysicalAnchor | null {
  if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng) || !Number.isFinite(item.at)) return null;
  const base = { id: item.id, lat: item.lat, lng: item.lng, at: item.at };
  if (item.source === "ukmto") return { ...base, kind: "maritime", selfUkmto: true };
  if (item.source === "nga") return { ...base, kind: "maritime" };
  if (item.source !== "liveua" || !item.liveua) return null;
  // 텔레그램·mapa.ua 대체 속보의 좌표는 글의 지명을 사전에서 찾은 도시 중심점이다. 출처가 준 좌표가 아니라
  // 8km 반경 대조에 엉뚱한 열점이 붙는다(2026-12-20 점검: 니코폴 속보가 드니프로 중심점에 찍힘). 대조하지 않는다.
  if ((item.liveua.origin ?? "liveuamap") !== "liveuamap") return null;
  if (item.sea !== null && isShipIncident(item)) return { ...base, kind: "maritime" };
  if (isStrikeEventText(item.liveua)) return { ...base, kind: "strike" };
  return null;
}

function isPhysicalKind(raw: unknown): raw is FlashPhysicalKind {
  return typeof raw === "string" && (FLASH_PHYSICAL_KINDS as readonly string[]).includes(raw);
}

/** 서버 응답 한 건을 믿을 수 있는 모양으로만 받는다 */
export function parseFlashPhysical(raw: unknown): FlashPhysical | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { checkedAt?: unknown; evidence?: unknown; unavailable?: unknown };
  if (typeof r.checkedAt !== "string" || !Array.isArray(r.evidence)) return null;
  const evidence: FlashPhysicalEvidence[] = [];
  for (const e of r.evidence) {
    if (!e || typeof e !== "object") continue;
    const row = e as Record<string, unknown>;
    if (!isPhysicalKind(row.kind)) continue;
    if (row.strength !== "medium" && row.strength !== "strong" && row.strength !== "weak") continue;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    evidence.push({
      kind: row.kind,
      strength: row.strength,
      distanceKm: num(row.distanceKm),
      timeDeltaMinutes: num(row.timeDeltaMinutes),
    });
  }
  const unavailable = Array.isArray(r.unavailable)
    ? r.unavailable.filter((x): x is string => typeof x === "string")
    : [];
  return { checkedAt: r.checkedAt, evidence, unavailable };
}

/** 사건 파일 규칙 그대로 — 뒷받침 근거만으로 「사건 발생」을 읽는다 */
export function physicalOccurrence(evidence: readonly FlashPhysicalEvidence[]): Verdict {
  return computeClaimVerdict({
    evidence: evidence.map((e, i) => ({
      id: `phys-${i}`,
      sourceKey: e.kind,
      role: "supports" as const,
      strength: e.strength,
      shows: "",
      limits: "",
      capturedAt: "",
      frozenPayload: null,
      commercialUse: "unknown" as const,
    })),
  });
}

function hasMediumOrStrong(evidence: readonly FlashPhysicalEvidence[]): boolean {
  return evidence.some((e) => e.strength === "medium" || e.strength === "strong");
}

/** 매체 판정 위에 물리 근거를 얹는다. 한 칸까지만 올리고, 내리지 않는다 */
export function applyFlashPhysical(
  info: FlashVerdictInfo,
  physical: FlashPhysical | null | undefined,
): FlashVerdictInfo {
  if (!physical) return info;
  const evidence = physical.evidence.filter((e) => e.strength !== "weak");
  if (evidence.length === 0) return info;
  const occurrence = physicalOccurrence(evidence);
  let next: FlashVerdict = info.verdict;
  if (occurrence === "confirmed") {
    if (info.verdict === "solo" || info.verdict === "nodata") next = "likely";
    else if (info.verdict === "likely") next = "confirmed";
  } else if (hasMediumOrStrong(evidence) && info.verdict === "solo") {
    next = "likely";
  }
  return {
    ...info,
    verdict: next,
    physical: { evidence, occurrence, raisedFrom: next === info.verdict ? null : info.verdict },
  };
}

