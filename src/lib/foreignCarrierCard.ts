/**
 * 주요국 항모·러시아 키로프급 기함 호버 상세 카드 (순수 함수).
 *
 * 평소에는 라벨을 숨기고 아이콘만 두므로, 마우스를 올렸을 때 이 카드가
 * 함명·함번·함급·소속 국가·상태·확인 해역(모항 기준)·기준 시각·근거 출처를 모두 보여 준다.
 */
import type { UsCarrier } from "@/data/usCarriers";
import { US_CARRIER_STATUS_COLORS } from "@/data/usCarriers";
import { carrierStatusLabel } from "@/lib/hoverLabels";
import {
  FOREIGN_CARRIER_CLASS_KIND_LABELS,
  FOREIGN_CARRIER_LOCATION_BADGE,
  FOREIGN_CARRIER_PALETTES,
} from "@/data/foreignCarrierMeta";
import type { HoverCard } from "@/components/globe/types";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { carrierEvidenceDisplay } from "@/lib/maritime/navalEvidenceValidator";

export type ForeignCarrierHoverCard = Extract<HoverCard, { kind: "carrier" }>;

export function buildForeignCarrierHoverCard(
  carrier: UsCarrier,
  lang: LabelLanguage,
  now: Date | number = Date.now(),
): ForeignCarrierHoverCard | null {
  const foreign = carrier.foreign;
  if (!foreign) return null;
  const en = lang === "en";
  const palette = FOREIGN_CARRIER_PALETTES[foreign.country];
  const classBadge = FOREIGN_CARRIER_CLASS_KIND_LABELS[foreign.classKind][en ? "en" : "ko"];
  const locationBadge = en
    ? FOREIGN_CARRIER_LOCATION_BADGE.en
    : FOREIGN_CARRIER_LOCATION_BADGE.ko;
  const evidence = carrierEvidenceDisplay(carrier, en ? "en" : "ko", now);

  return {
    kind: "carrier",
    title: en ? foreign.nameEn : foreign.nameKo,
    badge: classBadge,
    rows: [
      { label: en ? "Hull no." : "함번", value: carrier.hull },
      { label: en ? "Class" : "함급", value: en ? foreign.classNameEn : foreign.className },
      {
        label: en ? "Full load" : "만재배수량",
        value: en ? foreign.displacementEn : foreign.displacementKo,
      },
      {
        label: en ? "Operator" : "소속 국가",
        value: en ? palette.operatorEn : palette.operatorKo,
      },
      { label: en ? "Status" : "상태", value: en ? foreign.statusLabelEn : foreign.statusLabelKo },
      {
        label: en ? "Confirmed area" : "확인 해역",
        value: en ? foreign.locationEn : carrier.location,
      },
      { label: en ? "As of" : "기준 시각", value: foreign.asOf },
    ],
    hint: locationBadge,
    sourceUrl: foreign.evidenceUrl,
    accent: palette.stroke,
    evidenceBadge: evidence.tierLabel,
    staleNote: evidence.staleLabel ?? undefined,
    body: en
      ? "Reference snapshot from official statements or the home port. Not live tracking."
      : "공개 발표·모항 기준 스냅샷입니다. 실시간 위치 추적이 아닙니다.",
  };
}

/**
 * 미국 항모 호버 카드 — `buildForeignCarrierHoverCard`와 같은 행 모양.
 * 기존 `buildHoverCard`의 static 카드는 그대로 두고(회귀 방지), 호버 레이어의
 * 「심층 OSINT 보고서」 CTA를 붙이는 카드만 이 모양을 쓴다.
 */
export function buildUsCarrierHoverCard(
  carrier: UsCarrier,
  lang: LabelLanguage,
  now: Date | number = Date.now(),
): ForeignCarrierHoverCard | null {
  if (carrier.foreign) return null;
  const en = lang === "en";
  const liveAis = /^AIS/i.test(carrier.location);
  const asOf = carrier.asOf ? carrier.asOf.slice(0, 10) : null;
  const evidence = carrierEvidenceDisplay(carrier, en ? "en" : "ko", now);
  return {
    kind: "carrier",
    title: carrier.name,
    badge: en ? "US Navy carrier" : "미 해군 항모",
    rows: [
      { label: en ? "Hull no." : "함번", value: carrier.hull },
      { label: en ? "Status" : "상태", value: carrierStatusLabel(carrier.status, lang) },
      { label: en ? "Air wing" : "항공단", value: carrier.airwing },
      { label: en ? "Location" : "확인 해역", value: carrier.location },
      {
        label: en ? "As of" : "기준 시각",
        value: asOf ?? (en ? "Unconfirmed" : "미확인"),
      },
    ],
    hint: liveAis
      ? en
        ? "Live AIS position (auto-matched)"
        : "AIS 실시간 위치(자동 매칭)"
      : en
        ? "Published snapshot · not live tracking"
        : "공개 스냅샷 · 실시간 추적 아님",
    sourceUrl: carrier.evidenceUrl,
    accent: US_CARRIER_STATUS_COLORS[carrier.status],
    evidenceBadge: evidence.tierLabel,
    staleNote: evidence.staleLabel ?? undefined,
    body: en
      ? "Reference snapshot. Not live tracking."
      : "공개 스냅샷입니다. 실시간 위치 추적이 아닙니다.",
  };
}
