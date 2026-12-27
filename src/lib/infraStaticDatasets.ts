/**
 * 인프라·자원 정적 포인트 데이터셋 카탈로그 (2026-12-27).
 *
 * "지상의 군사·자원·에너지 시설" 정적 포인트 중 실제 공개 데이터로 채운 것들의
 * 파일·종류(kind)·출처·라이선스·표기 문구를 한 곳에 모은다.
 * 데이터는 `scripts/build-infra-static-datasets.py` 가 만들고
 * `public/data/lite/infra-static-datasets.manifest.json` 에 같은 목록이 남는다.
 *
 * 왜 카탈로그를 따로 두나:
 *   - 관찰창 범례 PR 이 토글·범례·출처 표시를 붙일 때 이 목록만 읽으면 된다.
 *   - `verify:data` 는 좌표만 본다. "어느 출처가 상업 이용 가능한가"는 여기서 못박는다.
 *
 * 라이선스 원칙: 상업 이용 가능한 소스만(CC BY 4.0 · 미국 정부 퍼블릭 도메인).
 * CC BY-NC / 독점 / AUP 로 상업 이용을 막는 소스(PeeringDB 등)는 싣지 않는다.
 */

export type InfraStaticDatasetId =
  | "internet-exchanges"
  | "lng-terminals"
  | "oil-refineries"
  | "dams"
  | "nuclear-sites"
  | "critical-minerals"
  | "gem-coal-plants"
  | "gem-coal-mines"
  | "gem-coal-terminals"
  | "gem-nuclear"
  | "gem-solar"
  | "gem-wind"
  | "gem-hydro"
  | "gem-geothermal"
  | "gem-bioenergy"
  | "gem-oil-gas-plants"
  | "gem-oil-gas-extraction"
  | "gem-iron-ore"
  | "gem-cement"
  | "gem-steel"
  | "gem-chemicals";

export type InfraStaticDataset = {
  /** 레이어 ID — 뷰포트 포인트 API 의 layer 파라미터 또는 GEM 레이어 id */
  id: InfraStaticDatasetId;
  /** public/data/lite/ 안의 파일 이름 (.json 과 .json.gz 가 함께 있다) */
  file: string;
  /** compact StaticPoint 의 k 값 */
  kind: string;
  labelKo: string;
  labelEn: string;
  source: string;
  sourceUrl: string;
  license: "CC BY 4.0" | "Public domain";
  /** 화면 표기 의무 문구 */
  attribution: string;
  /** 원본 릴리스 */
  release: string;
  /** lite 프로필에 실린 행 수 — 테스트가 파일과 대조한다 */
  rows: number;
  /** 다룬 나라 수(해당하면) */
  countries?: number;
  /** 좌표 정밀도가 도시 단위인 경우 */
  coordPrecision?: "city";
  /** 지리 층화 캡으로 전수가 아닌 표본인지 */
  sampled?: boolean;
  /** 같은 파일을 먼저 쓰는 레이어(뷰포트 로더) */
  viewportLayer?: string;
};

const GEM_URL = "https://source.coop/portolan-mirrors/global-energy-monitor-catalog";

function gem(
  id: InfraStaticDatasetId,
  kind: string,
  labelKo: string,
  labelEn: string,
  release: string,
  rows: number,
  countries: number,
  sampled: boolean,
): InfraStaticDataset {
  return {
    id,
    file: `${id}.json`,
    kind,
    labelKo,
    labelEn,
    source: `Global Energy Monitor — ${release}`,
    sourceUrl: GEM_URL,
    license: "CC BY 4.0",
    attribution: `Global Energy Monitor, ${release} (CC BY 4.0)`,
    release,
    rows,
    countries,
    sampled,
    viewportLayer: id,
  };
}

export const INFRA_STATIC_DATASETS: readonly InfraStaticDataset[] = [
  {
    id: "internet-exchanges",
    file: "internet-exchanges.json",
    kind: "internet-exchange",
    labelKo: "인터넷 교환점 (IXP)",
    labelEn: "Internet exchanges (IXP)",
    source: "World Bank — Internet Exchange Points (globally geocoded IXP list)",
    sourceUrl: "https://datacatalog.worldbank.org/search/dataset/0037932/internet-exchange-points",
    license: "CC BY 4.0",
    attribution: "World Bank, Internet Exchange Points (CC BY 4.0)",
    release: "World Bank Data Catalog release 2020",
    rows: 876,
    countries: 150,
    coordPrecision: "city",
    viewportLayer: "internet-exchanges",
  },
  {
    id: "lng-terminals",
    file: "lng-terminals.json",
    kind: "lng-terminal",
    labelKo: "LNG 터미널",
    labelEn: "LNG terminals",
    source: "Global Energy Monitor — Global Gas Infrastructure Tracker, LNG terminals",
    sourceUrl: GEM_URL,
    license: "CC BY 4.0",
    attribution: "Global Energy Monitor, Global Gas Infrastructure Tracker, October 2026 (CC BY 4.0)",
    release: "Global Gas Infrastructure Tracker, October 2026",
    rows: 477,
    countries: 99,
    viewportLayer: "lng-terminals",
  },
  {
    id: "oil-refineries",
    file: "oil-refineries.json",
    kind: "oil-refinery",
    labelKo: "정유공장",
    labelEn: "Oil refineries",
    source: "Climate TRACE v6 — oil and gas refining assets",
    sourceUrl: "https://climatetrace.org/data",
    license: "CC BY 4.0",
    attribution: "Climate TRACE (CC BY 4.0)",
    release: "Climate TRACE v6 oil and gas refining assets",
    rows: 728,
    countries: 110,
    viewportLayer: "oil-refineries",
  },
  {
    id: "dams",
    file: "dams.json",
    kind: "dam",
    labelKo: "대형 댐",
    labelEn: "Large dams",
    source: "Global Dam Watch database v1.0 — barriers (large dams)",
    sourceUrl: "https://doi.org/10.6084/m9.figshare.25988293",
    license: "CC BY 4.0",
    attribution: "Global Dam Watch v1.0 (Lehner et al., 2024; CC BY 4.0)",
    release: "Global Dam Watch database v1.0 (2024)",
    rows: 1403,
    countries: 113,
    viewportLayer: "dams",
  },
  {
    id: "nuclear-sites",
    file: "nuclear-sites.json",
    kind: "nuclear-site",
    labelKo: "원자력 발전소",
    labelEn: "Nuclear power plants",
    source: "Global Energy Monitor — Global Nuclear Power Tracker",
    sourceUrl: GEM_URL,
    license: "CC BY 4.0",
    attribution: "Global Energy Monitor, Global Nuclear Power Tracker, August 2026 (CC BY 4.0)",
    release: "Global Nuclear Power Tracker, August 2026",
    rows: 300,
    countries: 51,
    viewportLayer: "nuclear-sites",
  },
  {
    id: "critical-minerals",
    file: "resources.json",
    kind: "resource",
    labelKo: "핵심광물 매장지",
    labelEn: "Critical mineral deposits",
    source:
      "USGS Professional Paper 1802 — Global Distribution of Selected Mines, Deposits, and Districts of Critical Minerals (2017)",
    sourceUrl: "https://www.sciencebase.gov/catalog/item/594d3c8ee4b062508e39b332",
    license: "Public domain",
    attribution:
      "U.S. Geological Survey, Global Distribution of Selected Mines, Deposits, and Districts of Critical Minerals (PP 1802, 2017)",
    release: "USGS data release 10.5066/F7GH9GQR",
    rows: 2121,
    countries: 116,
    viewportLayer: "resources",
  },
  gem("gem-coal-plants", "gem-coal-plant", "석탄 발전소", "Coal plants", "Global Integrated Power Tracker, September 2026 (coal)", 220, 22, true),
  gem("gem-coal-mines", "gem-coal-mine", "석탄 광산", "Coal mines", "Global Coal Mine Tracker, August 2026", 180, 25, true),
  gem("gem-coal-terminals", "gem-coal-terminal", "석탄 터미널", "Coal terminals", "Global Coal Terminals Tracker, December 2024", 80, 27, true),
  gem("gem-nuclear", "gem-nuclear", "원자력 발전 (유닛)", "Nuclear units", "Global Nuclear Power Tracker, August 2026", 160, 20, true),
  gem("gem-solar", "gem-solar", "태양광 발전", "Solar", "Global Solar Power Tracker, February 2026", 250, 46, true),
  gem("gem-wind", "gem-wind", "풍력 발전", "Wind", "Global Wind Power Tracker, February 2026", 220, 33, true),
  gem("gem-hydro", "gem-hydro", "수력 발전", "Hydropower", "Global Hydropower Tracker, March 2026", 180, 53, true),
  gem("gem-geothermal", "gem-geothermal", "지열 발전", "Geothermal", "Global Geothermal Power Tracker, March 2026", 80, 12, true),
  gem("gem-bioenergy", "gem-bioenergy", "바이오에너지", "Bioenergy", "Global Bioenergy Power Tracker, September 2026", 120, 40, true),
  gem("gem-oil-gas-plants", "gem-oil-gas-plant", "석유·가스 발전", "Oil & gas plants", "Global Oil and Gas Plant Tracker, August 2026", 220, 41, true),
  gem("gem-oil-gas-extraction", "gem-oil-gas-extraction", "석유·가스 채굴", "Oil & gas extraction", "Global Oil and Gas Extraction Tracker, March 2026", 200, 38, true),
  gem("gem-iron-ore", "gem-iron-ore", "철광산", "Iron ore mines", "Global Iron Ore Mines Tracker, September 2026", 120, 28, true),
  gem("gem-cement", "gem-cement", "시멘트", "Cement", "Global Cement and Concrete Tracker, July 2026", 160, 45, true),
  gem("gem-steel", "gem-steel", "철강", "Steel", "Global Iron and Steel Tracker, September 2026", 160, 47, true),
  gem("gem-chemicals", "gem-chemical", "화학", "Chemicals", "Global Chemicals Tracker, November 2026", 140, 40, true),
];

const BY_ID = new Map<string, InfraStaticDataset>(
  INFRA_STATIC_DATASETS.map((d) => [d.id, d]),
);

export function infraStaticDataset(id: string): InfraStaticDataset | undefined {
  return BY_ID.get(id);
}

/** 뷰포트 레이어 id(resources 등) 로 데이터셋 찾기 */
export function infraStaticDatasetForViewportLayer(layer: string): InfraStaticDataset | undefined {
  return INFRA_STATIC_DATASETS.find((d) => d.viewportLayer === layer);
}

/** 레이어 id 목록 → 중복 제거한 출처 표기 문구 */
export function infraStaticAttributions(layerIds: readonly string[]): string[] {
  const out: string[] = [];
  for (const id of layerIds) {
    const def = infraStaticDataset(id);
    if (def && !out.includes(def.attribution)) out.push(def.attribution);
  }
  return out;
}

/** 로더가 읽어야 하는 파일 이름 목록 (public/data/lite/*.json) */
export function infraStaticFiles(): string[] {
  return INFRA_STATIC_DATASETS.map((d) => d.file);
}
