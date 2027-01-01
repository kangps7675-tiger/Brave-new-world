import type { LayerPrefs } from "@/lib/layerPrefs";

/**
 * 지구본 위에 바로 꺼내 둔 레이어 체크박스 일곱.
 *
 * 2026-12-19 — 순서를 선박·민항기·군용기·진영색으로 맞추고 전선·구름을 뒤에 붙였다.
 * 진영색은 설정 키가 비어 있으면 켜진 것으로 본다(`defaultOn`).
 * 2026-12-15 — 레이어 서랍의 체크박스 목록은 첫 화면에서 사실상 쓰이지 않는다.
 * 배·비행기·전선·구름처럼 "지금 켜고 끄면서 보는" 것만 지구본 위에 꺼내 두고,
 * 서랍은 처음 화면을 고르는 「직접 설정」에서만 연다.
 *
 * 칩의 `layerId` 는 레이어 패널이 쓰던 이름 그대로다. 레이어를 하나 켰을 때 뜨는
 * 설명 코치(`layerOnboarding`)가 `[data-layer-toggle="…"]` 로 스위치를 찾으므로,
 * 칩에 같은 이름을 달아 두면 코치가 서랍이 아니라 이 칩을 가리킨다.
 */
export type ExternalLayerChipId =
  | "vessels"
  | "civair"
  | "milair"
  | "factions"
  | "frontline"
  | "clouds"
  | "nightside";

export type ExternalLayerChipMode = "conflict" | "economy" | "live";

export type ExternalLayerChip = {
  id: ExternalLayerChipId;
  prefKey: keyof LayerPrefs;
  /** 레이어 패널·설명 코치가 쓰는 레이어 id */
  layerId: string;
  ko: string;
  en: string;
  /** 마우스를 올렸을 때·스크린리더가 읽는 한 줄 */
  hintKo: string;
  hintEn: string;
  /** 저장값에 키가 없을 때 켜진 것으로 본다 */
  defaultOn?: boolean;
  /** 이 화면 모드에서만 보인다. 비워 두면 모든 모드 */
  modes?: ExternalLayerChipMode[];
};

export const EXTERNAL_LAYER_CHIPS: ExternalLayerChip[] = [
  {
    id: "vessels",
    prefKey: "showAis",
    layerId: "ais",
    ko: "선박",
    en: "Ships",
    hintKo: "선박 위치 (AIS)",
    hintEn: "Ship positions (AIS)",
  },
  {
    id: "civair",
    prefKey: "showAirTraffic",
    layerId: "air-traffic",
    ko: "민항기",
    en: "Civilian",
    hintKo: "민간 항공기 운항 (ADS-B)",
    hintEn: "Civilian air traffic (ADS-B)",
  },
  {
    id: "milair",
    prefKey: "showMilitaryActivity",
    layerId: "military-activity",
    ko: "군용기",
    en: "Military",
    hintKo: "지금 떠 있는 군용기 (ADS-B)",
    hintEn: "Military aircraft in the air now (ADS-B)",
  },
  {
    id: "factions",
    prefKey: "showFactionColors",
    layerId: "faction-colors",
    ko: "진영색",
    en: "Blocs",
    hintKo: "진영 모드 2분리(서방/반서방 ↔ 스윙·BRICS+) 영토 음영 — 전선과 따로 켜고 끈다",
    hintEn: "Two faction modes (West/Anti-West ↔ Swing·BRICS+) territory fills — separate from the front line",
    defaultOn: true,
    modes: ["conflict"],
  },
  {
    id: "frontline",
    prefKey: "showUkraineControl",
    layerId: "ukraine",
    ko: "전선",
    en: "Front",
    hintKo: "누가 어디를 잡았나 — 전선·점령 경계 (진영색과 따로)",
    hintEn: "Who holds the ground — front and control lines (independent of Blocs)",
  },
  {
    id: "clouds",
    prefKey: "showClouds",
    layerId: "clouds",
    ko: "구름",
    en: "Clouds",
    hintKo: "실시간 구름 — 확대하면 옅어진다",
    hintEn: "Live cloud cover — fades as you zoom in",
  },
  {
    // 2027-01-02 필성 「지형일때도 야경뷰 가능하도록」 — 지형 보기는 전환 때 야경을 끄고 시작하고
    // 켜는 스위치가 범례(관측창)에만 있었다. 인텔·지형 어느 쪽에서나 이 칸으로 켠다.
    id: "nightside",
    prefKey: "showNightSide",
    layerId: "night-side",
    ko: "야경",
    en: "Night",
    hintKo: "밤 쪽 음영과 도시 불빛 — 인텔·지형 모두 켤 수 있다",
    hintEn: "Night-side shade and city lights — works on both Intel and Terrain",
  },
];

/**
 * 이 일곱은 지구본 위 칩으로 직접 켜고 끄므로, 켤 때 설명 코치를 띄우지 않는다.
 * 칩 자체가 이름이자 스위치라서 설명할 것이 남지 않는다.
 */
export const EXTERNAL_CHIP_LAYER_IDS = new Set<string>(
  EXTERNAL_LAYER_CHIPS.map((chip) => chip.layerId),
);

/** 지금 값 → 칩이 켜져 있는가. 저장값에 키가 없으면 `defaultOn`이 아닌 칩은 꺼진 것으로 본다 */
export function isChipOn(prefs: Partial<LayerPrefs>, chip: ExternalLayerChip): boolean {
  const value = prefs[chip.prefKey];
  if (chip.defaultOn) return value !== false;
  return value === true;
}

/** 지금 화면 모드에서 보이는 칩만 남긴다 */
export function chipsForMode(mode: ExternalLayerChipMode): ExternalLayerChip[] {
  return EXTERNAL_LAYER_CHIPS.filter((chip) => !chip.modes || chip.modes.includes(mode));
}
