export type LayerPanelLang = "ko" | "en";

export const LAYER_CATEGORY_COPY: Record<
  string,
  { title: { ko: string; en: string }; hint: { ko: string; en: string } }
> = {
  map: {
    title: { ko: "지도 · 지명", en: "Map & places" },
    hint: {
      ko: "도시명 · 철도 · 구름 (국경선·해안선은 항상 표시)",
      en: "City labels · railways · clouds (borders & coastlines always shown)",
    },
  },
  conflict: {
    title: { ko: "분쟁 · 영토", en: "Conflict & territory" },
    hint: {
      ko: "전선 · 공중위협 · 대치 지점 · 긴장 구역 · 중동 · 뉴스",
      en: "Front lines · air threats · standoffs · tension zones · Middle East · news",
    },
  },
  energy: {
    title: { ko: "에너지·자원", en: "Energy & resources" },
    hint: {
      ko: "원유·가스 수송 · 발전·채굴 · 광물",
      en: "Oil & gas transport · power & mining · minerals",
    },
  },
  transport: {
    title: { ko: "운송 · 통신", en: "Transport & telecom" },
    hint: {
      ko: "민항기 · 선박 · 항로 · 해저 케이블",
      en: "Civil aircraft · vessels · lanes · subsea cables",
    },
  },
  military: {
    title: { ko: "군사 · 안보", en: "Military & security" },
    hint: {
      ko: "기지, 항공, 정찰위성, 난민",
      en: "Bases, aviation, recon satellites, refugees",
    },
  },
  "military-trend": {
    title: { ko: "군사동향", en: "Military movements" },
    hint: {
      ko: "주요국 전군 편제 · 지휘부 · 전구 · 함대",
      en: "Major-country order of battle · commands · theaters · fleets",
    },
  },
  live: {
    title: { ko: "실시간 · 사건", en: "Live & events" },
    hint: {
      ko: "화재, 사이버, 선거, 우주",
      en: "Fires, cyber, elections, space",
    },
  },
  economy: {
    title: { ko: "경제 · 제재", en: "Economy & sanctions" },
    hint: {
      ko: "허브, 데이터센터, 제재",
      en: "Hubs, data centers, sanctions",
    },
  },
};

/** GlobeDashboard / useLayerPanelCategories 아이템 id 기준 */
export const LAYER_ITEM_LABELS: Record<string, { ko: string; en: string }> = {
  "city-labels": { ko: "도시명", en: "City labels" },
  rail: { ko: "철도", en: "Railways" },
  clouds: { ko: "실시간 구름", en: "Live clouds" },
  ukraine: { ko: "누가 어디를 잡았나 (우크라·중동)", en: "Who holds the ground (UA · ME)" },
  neptun: { ko: "우크라이나 공중 위협 (실시간)", en: "Ukraine air threats (live)" },
  "east-asia-neon": { ko: "동아시아 대치·발사", en: "East Asia standoffs & launches" },
  "china-taiwan-incidents": { ko: "중국–대만 대치", en: "China–Taiwan standoffs" },
  "china-japan-incidents": { ko: "중국–일본 대치", en: "China–Japan standoffs" },
  "china-philippines-incidents": {
    ko: "중국–필리핀 해상 충돌",
    en: "China–Philippines maritime clashes",
  },
  "us-china-incidents": { ko: "미국–중국 군사 마찰", en: "US–China military friction" },
  "ukraine-strikes-russia": {
    ko: "우크라→러시아 타격 보도",
    en: "Ukraine strikes on Russia (reported)",
  },
  "conflict-events": { ko: "전장 이벤트", en: "Battlefield events" },
  "conflict-theater-ukraine": { ko: "우크라이나", en: "Ukraine" },
  "conflict-theater-iran": { ko: "이란", en: "Iran" },
  "conflict-theater-lebanon": { ko: "레바논", en: "Lebanon" },
  "conflict-theater-syria": { ko: "시리아", en: "Syria" },
  "conflict-theater-taiwan": { ko: "대만", en: "Taiwan" },
  "conflict-theater-korea": { ko: "한국", en: "Korea" },
  "conflict-theater-south-china-sea": { ko: "남중국해", en: "South China Sea" },
  "conflict-theater-kuril": { ko: "쿠릴", en: "Kurils" },
  "conflict-theater-baltic": { ko: "발트", en: "Baltic" },
  "conflict-theater-black-sea": { ko: "흑해", en: "Black Sea" },
  "conflict-theater-japan": { ko: "일본", en: "Japan" },
  "conflict-theater-caucasus": { ko: "캅카스", en: "Caucasus" },
  "conflict-theater-central-asia": { ko: "중앙아시아", en: "Central Asia" },
  "europe-drone-incidents": {
    ko: "유럽 드론·영공 침범",
    en: "European drone & airspace incursions",
  },
  "weekly-ship-moves": {
    ko: "주간 함선 동향",
    en: "Weekly ship movements",
  },
  "reef-watch": {
    ko: "남중국해 인공섬·암초",
    en: "South China Sea reefs & islands",
  },
  "nk-missile-tests": { ko: "북한 미사일·무기 시험", en: "North Korea missile & weapons tests" },
  "war-zones": { ko: "전쟁·교전 구역", en: "Active war zones" },
  "lsib-boundary": { ko: "국제 국경선", en: "International boundaries" },
  "diplomatic-tension": { ko: "외교 긴장 구역", en: "Diplomatic tension zones" },
  "east-asia-adiz": { ko: "방공식별구역", en: "Air defense zones" },
  "island-chains": { ko: "도련선·미군 방어선", en: "Island chains & US defense lines" },
  "newfeeds-iran": { ko: "이란·중동 공격 소식", en: "Iran & Middle East attack news" },
  "ukmto-incidents": { ko: "상선 피습·나포 경보", en: "Merchant vessel attack alerts" },
  "escalation-signals": { ko: "주목할 보도", en: "Notable news alerts" },
  "navarea-warnings": { ko: "해상 항행경보", en: "Maritime navigation warnings" },
  "launch-impact-zones": { ko: "미사일·발사체 탄착군", en: "Launch impact zones" },
  "military-exercises": { ko: "군사 훈련 구역", en: "Military exercise zones" },
  "tzeva-adom": { ko: "이스라엘 로켓·공습 경보", en: "Israel rocket & air raid alerts" },
  "axis-network": {
    ko: "CRINK 축",
    en: "CRINK axis",
  },
  "crink-osm-infra": {
    ko: "CRINK 인프라",
    en: "CRINK infrastructure",
  },
  "conflict-zones": { ko: "추정 분쟁 지역 (데모)", en: "Estimated conflict zones (demo)" },
  "arms-embargo": { ko: "무기 금수 국가", en: "Arms embargo states" },
  ucdp: { ko: "분쟁·전쟁 기록", en: "Conflict & war records" },
  "gdelt-war": { ko: "뉴스 · 전투·충돌", en: "News · combat & clashes" },
  "gdelt-diplomatic": { ko: "뉴스 · 외교 긴장", en: "News · diplomatic tension" },
  "gdelt-ocean": { ko: "뉴스 · 대양 경쟁", en: "News · ocean competition" },
  "gdelt-protest": { ko: "뉴스 · 시위", en: "News · protests" },
  "telegram-osint": { ko: "텔레그램 전장 소식", en: "Telegram battlefield updates" },
  "energy-pipelines": { ko: "원유·가스 수송망", en: "Oil & gas transport network" },
  "oil-pipelines": { ko: "송유관", en: "Oil pipelines" },
  "gas-pipelines": { ko: "가스관", en: "Gas pipelines" },
  "lng-terminals": { ko: "액화가스(LNG) 터미널", en: "LNG terminals" },
  "subsea-pipelines": { ko: "해저 파이프라인", en: "Subsea pipelines" },
  "gem-resources": { ko: "발전·채굴·산업 시설", en: "Power, mining & industrial sites" },
  "gem-group-coal": { ko: "석탄 (발전·광산·터미널)", en: "Coal" },
  "gem-group-power": { ko: "원자력·재생에너지", en: "Nuclear & renewables" },
  "gem-group-oil-gas": { ko: "석유·가스 발전·채굴", en: "Oil & gas power / extraction" },
  "gem-group-industry": { ko: "철강·시멘트·화학", en: "Steel, cement, chemicals" },
  "gem-coal-plants": { ko: "석탄 발전소", en: "Coal plants" },
  "gem-coal-mines": { ko: "석탄 광산", en: "Coal mines" },
  "gem-coal-terminals": { ko: "석탄 터미널", en: "Coal terminals" },
  "gem-nuclear": { ko: "원자력 발전", en: "Nuclear power" },
  "gem-solar": { ko: "태양광 발전", en: "Solar" },
  "gem-wind": { ko: "풍력 발전", en: "Wind" },
  "gem-hydro": { ko: "수력 발전", en: "Hydro" },
  "gem-geothermal": { ko: "지열 발전", en: "Geothermal" },
  "gem-bioenergy": { ko: "바이오에너지", en: "Bioenergy" },
  "gem-oil-gas-plants": { ko: "석유·가스 발전", en: "Oil & gas plants" },
  "gem-oil-gas-extraction": { ko: "석유·가스 채굴", en: "Oil & gas extraction" },
  "gem-iron-ore": { ko: "철광", en: "Iron ore" },
  "gem-cement": { ko: "시멘트 공장", en: "Cement" },
  "gem-steel": { ko: "철강 공장", en: "Steel" },
  "gem-chemicals": { ko: "화학 공장", en: "Chemicals" },
  "energy-other": { ko: "광물 매장지·원자력 시설", en: "Mineral deposits & nuclear sites" },
  resources: { ko: "광물·자원 매장지", en: "Mineral & resource deposits" },
  nuclear: { ko: "원자력 시설", en: "Nuclear facilities" },
  shipping: { ko: "해상 항로", en: "Shipping lanes" },
  "us-dfc-supply": { ko: "미국 개발금융 투자국", en: "US development finance partners" },
  "bri-trade": { ko: "일대일로 무역 연결", en: "Belt & Road trade links" },
  "strategic-corridors": {
    ko: "전략 물류·육상 회랑",
    en: "Strategic logistics corridors",
  },
  cables: { ko: "해저 케이블", en: "Subsea cables" },
  tunnels: { ko: "해저터널", en: "Subsea tunnels" },
  airports: { ko: "공항", en: "Airports" },
  ports: { ko: "항구", en: "Ports" },
  ixp: { ko: "인터넷 교환점", en: "Internet exchange points" },
  "logistics-risk": { ko: "해상 요충지·협로", en: "Maritime chokepoints & hubs" },
  "logistics-stress": { ko: "혼잡·위험 해협 표시", en: "Color risky & congested straits" },
  "gscpi-gauge": { ko: "공급망 압력", en: "Supply-chain pressure" },
  "critical-nodes": { ko: "핵심 인프라 노드", en: "Critical infrastructure nodes" },
  ais: { ko: "선박 (AIS)", en: "Vessels (AIS)" },
  "disguised-vessels": { ko: "위장·그림자 함대", en: "Spoofed & shadow fleet" },
  "military-bases": { ko: "군사기지", en: "Military bases" },
  "military-bases-us": { ko: "미군", en: "US forces" },
  "military-bases-rok": { ko: "한국", en: "South Korea" },
  "military-bases-japan": { ko: "일본", en: "Japan" },
  "military-bases-philippines": { ko: "필리핀", en: "Philippines" },
  "military-bases-eastern-nato": { ko: "동유럽 NATO 기지", en: "Eastern NATO bases" },
  "strategic-missile": {
    ko: "미사일 기지·시험장",
    en: "Missile bases & test sites",
  },
  "missile-silos": { ko: "중국 미사일 사일로", en: "Chinese missile silos" },
  "strategic-missile-bases": {
    ko: "러시아 전략미사일 부대",
    en: "Russian strategic missile bases",
  },
  "missile-test-sites": {
    ko: "인도·파키스탄 미사일 시험장",
    en: "India–Pakistan missile test sites",
  },
  "missile-silo-fields": {
    ko: "중국 사일로 후보 조사지",
    en: "Chinese silo survey grids",
  },
  "military-air": { ko: "군용기", en: "Military aircraft" },
  "major-military-oob": { ko: "주요국 전군 편제 (지휘·전구·함대)", en: "Major country order of battle" },
  intel: { ko: "정보·감시 거점", en: "Intel & surveillance sites" },
  refugee: { ko: "난민 캠프", en: "Refugee camps" },
  firms: { ko: "위성 화재 감지", en: "Satellite fire detection" },
  cyber: { ko: "사이버 공격", en: "Cyber attacks" },
  election: { ko: "선거 사건", en: "Election events" },
  space: { ko: "우주 발사", en: "Space launches" },
  "recon-satellites": { ko: "정찰위성", en: "Reconnaissance satellites" },
  "gps-interference": { ko: "GPS 재밍", en: "GPS jamming" },
  "air-traffic": { ko: "민항기", en: "Civil aircraft" },
  economic: { ko: "경제 중심지", en: "Economic hubs" },
  "ai-dc": { ko: "AI 데이터센터", en: "AI data centers" },
  sanctions: { ko: "제재 대상", en: "Sanctioned entities" },
};

/** 상세 문구 한글 → EN (긴 구문 우선) */
const DETAIL_KO_TO_EN: Array<[RegExp, string]> = [
  [/사건 (\d+)건/g, "$1 events"],
  [/교차 보도 묶음/g, "cross-reported clusters"],
  [/검은 원 빗금/g, "black hatched circles"],
  [/훈련·낙하지·케이블/g, "exercises · drop zones · cables"],
  [/중·러·이·북 허브·관계선/g, "CN·RU·IR·KP hubs · ties"],
  [/파이프라인·터미널/g, "pipelines · terminals"],
  [/공시 기반 훈련 구역/g, "notified exercise areas"],
  [/전장 열감지/g, "Battlefield thermal"],
  [/폭격추정/g, "est. strikes"],
  [/전 전장 공격·교전 보도/g, "attack & combat reports, all theaters"],
  [/주요 도시/g, "major cities"],
  [/노선/g, "routes"],
  [/서버 설정 꺼짐 \(NEPTUN_ENABLED\)/g, "Server setting off (NEPTUN_ENABLED)"],
  [/우크라이나 근처로 이동 시 로드/g, "Loads when near Ukraine"],
  [/우크라이나 근처로 이동/g, "Move near Ukraine"],
  [/예상 항로 포함/g, "with projected tracks"],
  [/드론·미사일/g, "Drones · missiles"],
  [/드론·순항·탄도 위치와 궤적 · 탄착 표시/g, "Drone · cruise · ballistic tracks · impacts"],
  [/공습 경보/g, "Air-raid alerts"],
  [/데모 궤적/g, "Demo tracks"],
  [/연결 오류/g, "Connection error"],
  [/연결 중/g, "Connecting"],
  [/불러오는 중…/g, "Loading…"],
  [/로드 실패/g, "Load failed"],
  [/데이터 빌드 필요/g, "Data build required"],
  [/점령·주장 경계/g, "occupation · claim boundaries"],
  [/전선 구역/g, "Front sectors"],
  [/피드 오류/g, "Feed error"],
  [/공격 지점/g, "Attack sites"],
  [/유가 민감/g, "oil-sensitive"],
  [/이란 국영·공식 · 빨간 점/g, "Iran state/official · red dots"],
  [/물류 스트레스 신호/g, "logistics stress signal"],
  [/홍해·호르무즈 등 · 비공식 소스/g, "Red Sea · Hormuz · unofficial sources"],
  [/물류·해상 제약/g, "logistics · maritime constraints"],
  [/항행 폐쇄·훈련 구역/g, "closures · exercise areas"],
  [/석탄·재생·석유가스·산업 \(GEM\)/g, "coal · renewables · oil/gas · industry (GEM)"],
  [/매장지·원전·연구시설/g, "deposits · nuclear · research"],
  [/발전소·연구시설/g, "plants · research"],
  [/광물·자원 매장지/g, "Mineral · resource deposits"],
  [/미국 개발금융 투자 대상국/g, "US DFC partner countries"],
  [/민항/g, "Civil flights"],
  [/군용 제외/g, "military excluded"],
  [/금융·무역 허브/g, "Finance · trade hubs"],
  [/전선 OSM/g, "front-line OSM"],
  [/1선 기지/g, "front-line bases"],
  [/폴란드·발트·핀란드/g, "Poland · Baltics · Finland"],
  [/데이터센터 시설/g, "Data center sites"],
  [/제재 국가·기업/g, "Sanctioned states · firms"],
  [/민간 항적 불러오는 중…/g, "Loading civil tracks…"],
  [/민간 항적 새로고침/g, "Refresh civil tracks"],
  [/유효/g, "Active"],
  [/경보/g, "Alerts"],
  [/상세/g, "detail"],
  [/광물/g, "Minerals"],
  [/원자력/g, "Nuclear"],
  [/실시간/g, "Live"],
  [/추적/g, "tracks"],
  [/개요/g, "overview"],
  [/(\d[\d,]*)\s*곳/g, "$1 sites"],
  [/(\d[\d,]*)\s*개/g, "$1"],
  [/(\d[\d,]*)\s*건/g, "$1"],
  [/(\d[\d,]*)\s*대/g, "$1"],
  [/호 /g, "arcs "],
  [/켜짐/g, "On"],
  [/꺼짐/g, "Off"],
  [/전역/g, "Global"],
  [/대륙/g, "Continent"],
  [/지역/g, "Regional"],
  [/근접/g, "Near"],
  [/도시와 마을/g, "Local"],
];

export function layerCategoryTitle(
  id: string,
  lang: LayerPanelLang,
  fallback: string,
): string {
  return LAYER_CATEGORY_COPY[id]?.title[lang] ?? fallback;
}

export function layerCategoryHint(
  id: string,
  lang: LayerPanelLang,
  fallback?: string,
): string | undefined {
  const hint = LAYER_CATEGORY_COPY[id]?.hint[lang];
  return hint ?? fallback;
}

export function layerItemLabel(
  id: string,
  lang: LayerPanelLang,
  fallback: string,
): string {
  return LAYER_ITEM_LABELS[id]?.[lang] ?? fallback;
}

/**
 * 레이어 패널 항목 id 로는 이어지지 않는 LayerPrefs 키의 이름 — 자동 강등 토스트가 쓴다.
 * 여기 없으면 키를 camelCase 로 풀어 `Us Carriers` 같은 영문 키가 화면에 새어 나온다(2026-12-26).
 */
export const LAYER_PREF_KEY_LABELS: Partial<Record<string, { ko: string; en: string }>> = {
  showUsCarriers: { ko: "미 항공모함", en: "US carriers" },
  showClouds: { ko: "실시간 구름", en: "Live clouds" },
  showCelestial: { ko: "해·달 위치", en: "Sun & moon position" },
  showAisMilitary: { ko: "군용 선박 (AIS)", en: "Military vessels (AIS)" },
  showAisCommercial: { ko: "상선 (AIS)", en: "Merchant vessels (AIS)" },
  showUcdpEvents: { ko: "분쟁·전쟁 기록", en: "Conflict & war records" },
};

export function layerPrefKeyLabel(
  prefKey: string,
  lang: LayerPanelLang,
): string | undefined {
  return LAYER_PREF_KEY_LABELS[prefKey]?.[lang];
}

export function localizeLayerDetail(detail: string, lang: LayerPanelLang): string {
  if (lang !== "en" || !detail) return detail;
  let out = detail;
  for (const [re, en] of DETAIL_KO_TO_EN) {
    out = out.replace(re, en);
  }
  return out.replace(/\s{2,}/g, " ").trim();
}

type ToggleLike = {
  id: string;
  label: string;
  detail?: string;
  options?: ToggleLike[];
};

function localizeToggleTree<T extends ToggleLike>(item: T, lang: LayerPanelLang): T {
  return {
    ...item,
    label: layerItemLabel(item.id, lang, item.label),
    detail:
      item.detail !== undefined ? localizeLayerDetail(item.detail, lang) : item.detail,
    options: item.options?.map((opt) => localizeToggleTree(opt, lang)),
  };
}

export function localizeLayerCategories<
  T extends {
    id: string;
    title: string;
    hint?: string;
    items: ToggleLike[];
  },
>(categories: T[], lang: LayerPanelLang): T[] {
  return categories.map((category) => ({
    ...category,
    title: layerCategoryTitle(category.id, lang, category.title),
    hint:
      category.hint !== undefined
        ? layerCategoryHint(category.id, lang, category.hint)
        : category.hint,
    items: category.items.map((item) => localizeToggleTree(item, lang)),
  }));
}
