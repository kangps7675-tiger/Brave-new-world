import type { HoverCard } from "@/components/globe/types";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { MapCardDetail } from "@/lib/mapCardDetail";
import { SWING_BLOC_DISCLAIMER, type SwingBlocCountry } from "@/data/swingBlocs";

/**
 * 스윙 · BRICS+ 국가의 호버 카드와 클릭 상세 카드.
 *
 * 호버 카드에는 핵심 4줄(정체성 태그 · 공식 입장 · 제재 참여/우회 · 지렛대 · 참고 심볼)만 싣고,
 * 클릭 상세 카드(MapCardDetail → 양피지)에는 심층 팩트 4갈래와 확인된 출처 링크를 모두 싣는다.
 * 매수·매도 의견은 어느 쪽에도 넣지 않는다 — 심볼은 참고용이라고 함께 적는다.
 */

function joinStatements(list: readonly { ko: string; en: string }[], lang: LabelLanguage): string {
  return list.map((s) => (lang === "en" ? s.en : s.ko)).join(" ");
}

export function swingBlocSymbolsLine(country: SwingBlocCountry, lang: LabelLanguage, withNote = true): string {
  const items = country.symbols.map((s) => {
    const label = lang === "en" ? s.labelEn : s.labelKo;
    return `${s.symbol} (${label})`;
  });
  const line = items.join(" · ");
  if (!withNote) return line;
  return lang === "en" ? `${line} — reference only, not buy/sell advice` : `${line} — 참고용, 매수·매도 의견 아님`;
}

/** 지구본 폴리곤 호버 — `useHoverCard.ts`가 `polygonLayer === "swing-bloc"`에서 부른다 */
export function buildSwingBlocHoverCard(
  country: SwingBlocCountry,
  lang: LabelLanguage,
): Extract<HoverCard, { kind: "polygon" }> {
  const en = lang === "en";
  const name = en ? country.nameEn : country.nameKo;
  const hub = en ? country.hubEn : country.hubKo;
  const tags = (en ? country.tagsEn : country.tagsKo).join(" · ");
  const body = [
    `${en ? "Stance" : "공식 입장"}: ${en ? country.deep.stance[0]?.en : country.deep.stance[0]?.ko}`,
    `${en ? "Sanctions workaround" : "제재 참여·우회"}: ${en ? country.deep.sanctions[0]?.en : country.deep.sanctions[0]?.ko}`,
    `${en ? "Leverage" : "해협·원자재 지렛대"}: ${en ? country.deep.leverage[0]?.en : country.deep.leverage[0]?.ko}`,
    `${en ? "Reference symbols" : "연관 참고 심볼"}: ${swingBlocSymbolsLine(country, lang)}`,
    en ? `Sources: ${country.sources.length} verified links in the detail card` : `출처: 상세 카드에 확인된 링크 ${country.sources.length}건`,
  ].join("\n\n");
  return {
    kind: "polygon",
    title: `${country.flag} ${name} · ${hub}`,
    detail: tags,
    badge: en ? "Swing · BRICS+ · hedging basket" : "스윙 · BRICS+ · 실리 한 묶음",
    meta: [country.iso, en ? "amber fill = in neither adversarial bloc" : "앰버 채움 = 서방/반서방 어느 쪽도 아님", `as of ${country.asOf}`].join(" · "),
    body,
    hint: en
      ? "Click for the full swing card (sources & deep facts inside)"
      : "클릭하면 상세 카드 — 심층 팩트·출처 링크",
  };
}

/** 클릭 상세 카드 — 지도가 거점으로 날아가 착지한 뒤 양피지로 열린다(MapCardDetailParchment) */
export function buildSwingBlocDetail(country: SwingBlocCountry, lang: LabelLanguage): MapCardDetail {
  const en = lang === "en";
  const name = en ? country.nameEn : country.nameKo;
  const hub = en ? country.hubEn : country.hubKo;
  const tags = (en ? country.tagsEn : country.tagsKo).join(" · ");

  const paragraphs = en
    ? [
        `${country.flag} ${name} (${hub}) is part of the Swing · BRICS+ basket — separate from the adversarial West / Anti-West mode. It is not bound to either camp; its weight comes from hedging on sanctions, payment currencies, chokepoints, resources and defence suppliers.`,
        `${SWING_BLOC_DISCLAIMER.en} Facts as of ${country.asOf}.`,
      ]
    : [
        `${country.flag} ${name}(${hub})은 서방 / 반서방의 대항 구도와 다른 「스윙 및 브릭스」 한 묶음에 속합니다. 어느 진영에도 붙지 않고 제재·결제 통화·해협·원자재·방산 공급처를 실리로 오가는 것이 무게입니다.`,
        `${SWING_BLOC_DISCLAIMER.ko} 기준 시점은 ${country.asOf}입니다.`,
      ];

  const rows: MapCardDetail["rows"] = [
    {
      label: en ? "Identity · official stance" : "정체성 · 공식 입장",
      value: `${tags}\n${joinStatements(country.deep.stance, lang)}`,
    },
    {
      label: en ? "Sanctions participation · workaround" : "제재 참여 · 우회",
      value: joinStatements(country.deep.sanctions, lang),
    },
    {
      label: en ? "Two-way defence & security ties" : "양다리 방산 · 안보 교차 거래",
      value: joinStatements(country.deep.defense, lang),
    },
    {
      label: en ? "Chokepoint · resource leverage" : "해협 · 원자재 · 공급망 지렛대",
      value: joinStatements(country.deep.leverage, lang),
    },
    {
      label: en ? "Reference market symbols" : "연관 시장 참고 심볼",
      value: swingBlocSymbolsLine(country, lang),
    },
    {
      label: en ? "Key numbers" : "핵심 수치",
      value: country.facts
        .map((f) => `${en ? f.labelEn : f.labelKo}: ${en ? f.valueEn : f.valueKo}`)
        .join(" / "),
    },
    {
      label: en ? "As of" : "기준 시점",
      value: country.asOf,
    },
  ];

  const first = country.sources[0];
  return {
    id: `swing-bloc:${country.id}`,
    kicker: en ? "Swing · BRICS+ core country" : "스윙 · BRICS+ 핵심국",
    title: `${name} · ${hub}`,
    paragraphs,
    rows,
    sourceLabel: first ? (en ? first.labelEn : first.labelKo) : null,
    sourceUrl: first?.url ?? null,
    links: country.sources.map((s) => ({
      label: en ? s.labelEn : s.labelKo,
      url: s.url,
    })),
    lat: country.lat,
    lng: country.lng,
  };
}
