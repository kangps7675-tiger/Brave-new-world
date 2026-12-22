/**
 * 주요국 항모·러시아 키로프급 기함 호버 상세 카드 (순수 함수).
 *
 * 평소에는 라벨을 숨기고 아이콘만 두므로, 마우스를 올렸을 때 이 카드가
 * 함명·함번·함급·소속 국가·상태·확인 해역(모항 기준)·기준 시각·근거 출처를 모두 보여 준다.
 */
import type { UsCarrier } from "@/data/usCarriers";
import {
  FOREIGN_CARRIER_CLASS_KIND_LABELS,
  FOREIGN_CARRIER_LOCATION_BADGE,
  FOREIGN_CARRIER_PALETTES,
} from "@/data/foreignCarrierMeta";
import type { HoverCard } from "@/components/globe/types";
import type { LabelLanguage } from "@/lib/layerPrefs";

export type ForeignCarrierHoverCard = Extract<HoverCard, { kind: "carrier" }>;

export function buildForeignCarrierHoverCard(
  carrier: UsCarrier,
  lang: LabelLanguage,
): ForeignCarrierHoverCard | null {
  const foreign = carrier.foreign;
  if (!foreign) return null;
  const en = lang === "en";
  const palette = FOREIGN_CARRIER_PALETTES[foreign.country];
  const classBadge = FOREIGN_CARRIER_CLASS_KIND_LABELS[foreign.classKind][en ? "en" : "ko"];
  const locationBadge = en
    ? FOREIGN_CARRIER_LOCATION_BADGE.en
    : FOREIGN_CARRIER_LOCATION_BADGE.ko;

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
    body: en
      ? "Reference snapshot from official statements or the home port. Not live tracking."
      : "공개 발표·모항 기준 스냅샷입니다. 실시간 위치 추적이 아닙니다.",
  };
}
