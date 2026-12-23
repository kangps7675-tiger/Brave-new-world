/**
 * 외국 항모·키로프급 기함 시드 + D1 오버라이드 병합 (순수 함수).
 *
 * 원칙
 *  - `FOREIGN_CARRIERS_SEED`가 기본값이다. D1 행이 없거나 검증을 통과하지 못하면 시드를 그대로 둔다.
 *  - 검증(`validateNavalPositionOverride`)을 통과한 행만, 그리고 시드 기준일보다 오래되지 않은
 *    행만 시드를 덮어쓴다. 미검증·추정·결측 레코드는 0% 반영된다.
 *  - 같은 함정에 유효한 행이 여러 개면 `as_of`가 가장 최신인 행이 이긴다.
 *  - 시드 객체는 절대 변형하지 않는다(복사본을 돌려준다).
 */
import type { ForeignCarrier } from "@/data/foreignCarriers";
import {
  validateNavalPositionOverride,
  type NavalPositionOverrideDraft,
  type NavalPositionRejectReason,
} from "./validation";

export type NavalOverrideRejection = {
  shipId: string;
  reasons: NavalPositionRejectReason[];
};

export type MergeForeignCarriersResult = {
  carriers: ForeignCarrier[];
  /** 이번 병합에서 시드를 덮어쓴 함정 id */
  appliedIds: string[];
  /** 검증에서 거부된 D1 행 — 사유 코드를 그대로 남긴다 */
  rejected: NavalOverrideRejection[];
};

/** 시드와 `foreign` 메타를 얕은 복사해 반환용 기준 배열을 만든다 */
export function cloneForeignCarrierSeed(seed: readonly ForeignCarrier[]): ForeignCarrier[] {
  return seed.map((carrier) => ({ ...carrier, foreign: { ...carrier.foreign } }));
}

function asOfMs(asOf: string): number {
  const ms = Date.parse(asOf);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * D1 오버라이드 행을 시드에 병합한다.
 * `rows`는 D1에서 읽은 행(또는 API 입력) 배열이며 `shipId`·`as_of`(snake_case) 모두 허용한다.
 */
export function mergeForeignCarrierOverrides(
  seed: readonly ForeignCarrier[],
  rows: readonly unknown[],
  now: Date | number = Date.now(),
): MergeForeignCarriersResult {
  const rejected: NavalOverrideRejection[] = [];
  const chosen = new Map<string, NavalPositionOverrideDraft>();

  for (const row of rows) {
    const result = validateNavalPositionOverride(row, now);
    if (!result.ok) {
      rejected.push({ shipId: result.shipId, reasons: result.reasons });
      continue;
    }
    const draft = result.value;
    const previous = chosen.get(draft.shipId);
    if (!previous || asOfMs(draft.asOf) >= asOfMs(previous.asOf)) {
      chosen.set(draft.shipId, draft);
    }
  }

  const appliedIds: string[] = [];
  const carriers = seed.map((carrier) => {
    const override = chosen.get(carrier.id);
    if (!override) return { ...carrier, foreign: { ...carrier.foreign } };
    appliedIds.push(carrier.id);
    return {
      ...carrier,
      lat: override.lat,
      lng: override.lng,
      status: override.status,
      location: override.locationKo,
      notes: override.noteKo ? override.noteKo : carrier.notes,
      asOf: override.asOf,
      evidenceUrl: override.evidenceUrl,
      foreign: {
        ...carrier.foreign,
        asOf: override.asOf,
        evidenceUrl: override.evidenceUrl,
        locationEn: override.locationEn,
        statusLabelKo: override.statusLabelKo,
        statusLabelEn: override.statusLabelEn,
      },
    };
  });

  return { carriers, appliedIds, rejected };
}
