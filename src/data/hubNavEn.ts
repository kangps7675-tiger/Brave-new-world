import type { LabelLanguage } from "@/lib/layerPrefs";

/** 허브 메뉴(HoverNav)의 영어 표기. 한국어 원문은 hubNav.ts 에 있다. */
export const HUB_NETWORK_DESC: Record<LabelLanguage, string> = {
  ko: "국경 · 우군 관계망 · 영유권 주장 및 영향",
  en: "Borders · allied network · territorial claims and influence",
};

export const HUB_NETWORK_SUFFIX: Record<LabelLanguage, string> = {
  ko: "국경 · 우군 관계망",
  en: "borders · allied network",
};

export const HUB_CLAIMS_HEADING: Record<LabelLanguage, string> = {
  ko: "영유권 주장 및 영향",
  en: "Territorial claims and influence",
};

export const HUB_LABEL_EN: Record<string, string> = {
  "hub-chn": "China",
  "hub-rus": "Russia",
  "hub-prk": "North Korea",
  "hub-irn": "Iran",
};

export const CLAIM_EN: Record<string, { label: string; description: string }> = {
  "claim-chn-taiwan": { label: "Taiwan", description: "One-China claim · the Strait" },
  "claim-chn-scs": {
    label: "South China Sea (nine-dash line)",
    description: "Claimed waters incl. Spratlys and Paracels",
  },
  "claim-chn-senkaku": { label: "Senkaku / Diaoyu", description: "China–Japan sovereignty dispute" },
  "claim-chn-arunachal": { label: "Arunachal (Zangnan)", description: "China–India border claim" },
  "claim-rus-crimea": { label: "Crimea", description: "Annexation claim · Black Sea" },
  "claim-rus-donbas": { label: "Donbas", description: "Donetsk and Luhansk" },
  "claim-rus-abkhazia": { label: "Abkhazia", description: "Recognition · troop presence" },
  "claim-rus-s-ossetia": { label: "South Ossetia", description: "Recognition · troop presence" },
  "claim-prk-rok": {
    label: "Entire Korean Peninsula",
    description: "Old unification narrative · policy shift in late 2023",
  },
  "claim-prk-nll": { label: "West Sea NLL", description: "Rejects the Northern Limit Line · West Sea" },
  "claim-irn-tunbs": { label: "Abu Musa and Tunb islands", description: "Gulf island sovereignty" },
  "claim-irn-gulf": { label: "Persian Gulf sphere", description: "Gulf · Strait of Hormuz" },
  "claim-irn-levant": {
    label: "Levant axis",
    description: "Influence over Lebanon (Hezbollah) · Syria excluded after Assad",
  },
};
