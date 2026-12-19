/**
 * 대러시아 심층 OSINT 거점 사전 — 단일 진실 원천(SSOT).
 *
 * 전부 공개 자료(위키백과·각국 정부·공개 항만·에너지 시설 문서)에서 확인한 실제 좌표다.
 * 비밀·비공개 정보는 없고, 공개 지도·백과 좌표·공시만 쓴다.
 * 좌표를 새로 넣을 때는 `sourceUrl`의 공개 문서와 대조하고, 같은 자리면 기존 항목을 고친다.
 *
 * 정밀도:
 *  - `exact`(1~3km): 시설·공장·기지처럼 지도에서 바로 짚히는 곳
 *  - `site`(4~8km): 단지·기지 중심(항만·조선소·비행장)
 *  - `city`(10~25km): 도시 중심까지만 확인한 곳
 *  - `area`(25km 이상): 시험장·열도처럼 범위로 감시하는 곳
 *
 * 기존 `src/data/energyFacilities.ts`에 같은 시설이 있으면 중복 항목을 만들지 않고
 * `energyFacilityId`로 그 항목을 가리킨다(좌표·이름은 그쪽이 SSOT).
 *
 * 이 파일은 순수 데이터·순수 함수만 둔다(React·네트워크 없음).
 */

export type RussiaOsintGroup =
  | "nuclear-strategic"
  | "defense-industry"
  | "pacific-far-east"
  | "energy-trade"
  | "arctic-nsr"
  | "command"
  | "africa-syria";

export type RussiaOsintPrecision = "exact" | "site" | "city" | "area";

export type RussiaOsintPlace = {
  id: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  group: RussiaOsintGroup;
  kindKo: string;
  kindEn: string;
  /** 교차감시 반경(km). 사건 좌표가 이 안에 들면 이 거점이 걸린다 */
  watchKm: number;
  /** 좌표 오차 한계(km) */
  precisionKm: number;
  precision: RussiaOsintPrecision;
  /** 제목·요약 매칭용 (한국어·영어·러시아어) */
  aliases: string[];
  /** 기존 energyFacilities.ts와 같은 시설이면 그 id */
  energyFacilityId?: string;
  noteKo: string;
  noteEn: string;
  /** 좌표 확인에 쓴 공개 문서 */
  sourceUrl: string;
};

export const RUSSIA_OSINT_GROUP_LABEL: Record<RussiaOsintGroup, { ko: string; en: string }> = {
  "nuclear-strategic": { ko: "핵·전략", en: "Nuclear / strategic" },
  "defense-industry": { ko: "군수·드론·조선", en: "Defense industry" },
  "pacific-far-east": { ko: "극동·태평양함대", en: "Far East / Pacific Fleet" },
  "energy-trade": { ko: "원유·LNG·제재 회피", en: "Oil / LNG / sanctions" },
  "arctic-nsr": { ko: "북극·NSR", en: "Arctic / NSR" },
  command: { ko: "지휘부·발트", en: "Command / Baltic" },
  "africa-syria": { ko: "아프리카 군단·시리아", en: "Africa Corps / Syria" },
};

/**
 * 거점군별 「가능성」 문구. 직접 인과가 확인된 것이 아니라, 같은 자리·같은 때에 잡힌
 * 센서를 읽을 때 함께 놓는 맥락이다. 화면에는 항상 "직접 인과는 미확인"과 같이 나간다.
 */
export const RUSSIA_OSINT_CONTEXT: Record<RussiaOsintGroup, { ko: string; en: string }> = {
  "nuclear-strategic": {
    ko: "전략폭격기·핵잠·미사일 부대의 이동·시험·경계태세 변화 가능성",
    en: "possible strategic bomber, SSBN or missile force movement, test or alert change",
  },
  "defense-industry": {
    ko: "드론·전차·탄약·잠수함 생산 차질, 시설 타격 또는 증산 움직임 가능성",
    en: "possible disruption to drone, tank, munitions or submarine production, a strike on the site, or a surge in output",
  },
  "pacific-far-east": {
    ko: "태평양함대·극동 항공 전개의 변화 가능성",
    en: "possible change in Pacific Fleet or Far East aviation posture",
  },
  "energy-trade": {
    ko: "원유·LNG 수출 중단, 선적 지연, 제재 회피 경로 변화 가능성",
    en: "possible oil or LNG export halt, loading delay or change in sanctions-evasion routing",
  },
  "arctic-nsr": {
    ko: "북극항로(NSR) 통항·쇄빙 지원·북극 전진기지 전개의 변화 가능성",
    en: "possible change in Northern Sea Route transit, icebreaker support or Arctic forward-base deployment",
  },
  command: {
    ko: "지휘부 발표·발트해 함대 움직임과 연동된 긴장 변화 가능성",
    en: "possible tension change linked to command announcements or Baltic Fleet movement",
  },
  "africa-syria": {
    ko: "아프리카 군단(구 바그너) 또는 시리아·지중해 병참선의 수송·용병·자원 이권 변화 가능성",
    en: "possible change in Africa Corps (ex-Wagner) or Syria / Mediterranean logistics, mercenaries or resource concessions",
  },
};

/**
 * 지구본 「전략 거점」 레이어와 상황실 도감이 함께 쓰는 군사·전략 거점군.
 * 중국 쪽 `STRATEGIC_CHINA_GROUPS`처럼 산업 거점(원유·LNG 수출항·가스프롬 본사 같은
 * `energy-trade`)은 군사 거점이 아니므로 뺀다. 정부·군 공개 자료의 좌표만 쓴다.
 */
export const RUSSIA_STRATEGIC_GROUPS: readonly RussiaOsintGroup[] = [
  "nuclear-strategic",
  "defense-industry",
  "pacific-far-east",
  "command",
  "arctic-nsr",
  "africa-syria",
];

const RUSSIA_STRATEGIC_GROUP_SET = new Set<RussiaOsintGroup>(RUSSIA_STRATEGIC_GROUPS);

export function isRussiaStrategicGroup(group: RussiaOsintGroup): boolean {
  return RUSSIA_STRATEGIC_GROUP_SET.has(group);
}

export const RUSSIA_OSINT_PLACES: readonly RussiaOsintPlace[] = [
  /* ── 핵·전략 ─────────────────────────────────────────────── */
  {
    id: "ru-severomorsk",
    nameKo: "세베로모르스크(북방함대 사령부)",
    nameEn: "Severomorsk (Northern Fleet HQ)",
    lat: 69.0667,
    lng: 33.4167,
    group: "nuclear-strategic",
    kindKo: "북방함대 사령부·기지",
    kindEn: "Northern Fleet HQ and base",
    watchKm: 25,
    precisionKm: 3,
    precision: "site",
    aliases: ["severomorsk", "североморск", "세베로모르스크", "northern fleet", "북방함대", "северный флот"],
    noteKo: "북방함대 사령부가 있는 폐쇄도시. 바렌츠해 핵잠수함 작전의 출발점이다.",
    noteEn: "Closed town hosting the Northern Fleet headquarters, the hub for Barents Sea submarine operations.",
    sourceUrl: "https://en.wikipedia.org/wiki/Severomorsk",
  },
  {
    id: "ru-gadzhiyevo",
    nameKo: "가지예보(야겔나야만 SSBN 기지)",
    nameEn: "Gadzhiyevo (Yagelnaya Bay SSBN base)",
    lat: 69.2503,
    lng: 33.315,
    group: "nuclear-strategic",
    kindKo: "전략핵잠(SSBN) 기지",
    kindEn: "SSBN base",
    watchKm: 15,
    precisionKm: 3,
    precision: "site",
    aliases: ["gadzhiyevo", "гаджиево", "가지예보", "yagelnaya", "ягельная", "야겔나야"],
    noteKo: "북방함대 전략핵잠수함(보레이급 등)의 주 기지다.",
    noteEn: "Main base for Northern Fleet ballistic-missile submarines (Borei class and others).",
    sourceUrl: "https://en.wikipedia.org/wiki/Gadzhiyevo",
  },
  {
    id: "ru-vidyayevo",
    nameKo: "비댜예보(우라만)",
    nameEn: "Vidyayevo (Ura Bay)",
    lat: 69.3167,
    lng: 32.8,
    group: "nuclear-strategic",
    kindKo: "핵잠수함 기지",
    kindEn: "Nuclear submarine base",
    watchKm: 12,
    precisionKm: 3,
    precision: "site",
    aliases: ["vidyayevo", "видиево", "비댜예보", "ura bay", "우라만"],
    noteKo: "우라만에 있는 핵잠수함 기지. 인근에 LNG 환적 부두가 생겼다.",
    noteEn: "Nuclear submarine base on Ura Bay, near the newer LNG reloading terminal.",
    sourceUrl: "https://en.wikipedia.org/wiki/Vidyayevo",
  },
  {
    id: "ru-murmansk",
    nameKo: "무르만스크",
    nameEn: "Murmansk",
    lat: 68.9706,
    lng: 33.075,
    group: "command",
    kindKo: "항구·군수 물류 거점",
    kindEn: "Port and military logistics hub",
    watchKm: 20,
    precisionKm: 4,
    precision: "city",
    aliases: ["murmansk", "мурманск", "무르만스크"],
    noteKo: "코랄반도 방면 군수와 상업 물류가 모이는 항구도시다.",
    noteEn: "Arctic port city funnelling military logistics and commercial freight for the Kola Peninsula.",
    sourceUrl: "https://en.wikipedia.org/wiki/Murmansk",
  },
  {
    id: "ru-olenya",
    nameKo: "올레냐 공군기지",
    nameEn: "Olenya air base",
    lat: 68.1517,
    lng: 33.465,
    group: "nuclear-strategic",
    kindKo: "전략폭격기 기지",
    kindEn: "Strategic bomber base",
    watchKm: 15,
    precisionKm: 2,
    precision: "site",
    aliases: ["olenya", "оленья", "올레냐", "올레니야", "olenegorsk"],
    noteKo: "Tu-95·Tu-160 전략폭격기가 전개되는 콜라반도 기지다.",
    noteEn: "Kola Peninsula base for Tu-95 and Tu-160 strategic bombers.",
    sourceUrl: "https://en.wikipedia.org/wiki/Olenya_airbase",
  },
  {
    id: "ru-plesetsk",
    nameKo: "플레세츠크 우주기지",
    nameEn: "Plesetsk Cosmodrome",
    lat: 62.9256,
    lng: 40.5778,
    group: "nuclear-strategic",
    kindKo: "우주·ICBM 시험장",
    kindEn: "Space and ICBM test site",
    watchKm: 20,
    precisionKm: 4,
    precision: "site",
    aliases: ["plesetsk", "плесецк", "플레세츠크", "plesetsk cosmodrome"],
    noteKo: "러시아 군사 위성 발사와 ICBM 시험의 주 기지다.",
    noteEn: "Russia's main site for military satellite launches and ICBM tests.",
    sourceUrl: "https://en.wikipedia.org/wiki/Plesetsk_Cosmodrome",
  },
  {
    id: "ru-kapustin-yar",
    nameKo: "카푸스틴야르 시험장",
    nameEn: "Kapustin Yar",
    lat: 48.59,
    lng: 45.72,
    group: "nuclear-strategic",
    kindKo: "미사일 시험장",
    kindEn: "Missile test range",
    watchKm: 20,
    precisionKm: 5,
    precision: "site",
    aliases: ["kapustin yar", "капустин яр", "카푸스틴야르", "카푸스틴 야르"],
    noteKo: "탄도미사일·순항미사일 시험 발사가 보고되는 사격장이다.",
    noteEn: "Firing range where ballistic and cruise missile tests are reported.",
    sourceUrl: "https://en.wikipedia.org/wiki/Kapustin_Yar",
  },
  {
    id: "ru-vostochny",
    nameKo: "보스토치니 우주기지",
    nameEn: "Vostochny Cosmodrome",
    lat: 51.8846,
    lng: 128.3348,
    group: "nuclear-strategic",
    kindKo: "우주발사장",
    kindEn: "Space launch site",
    watchKm: 20,
    precisionKm: 4,
    precision: "site",
    aliases: ["vostochny", "восточный", "보스토치니", "vostochny cosmodrome"],
    noteKo: "극동 아무르주에 있는 러시아 신형 우주발사장이다.",
    noteEn: "Russia's newer civilian cosmodrome in Amur Oblast in the Far East.",
    sourceUrl: "https://en.wikipedia.org/wiki/Vostochny_Cosmodrome",
  },
  {
    id: "ru-dombarovsky",
    nameKo: "돔바롭스키(야스니) ICBM 기지",
    nameEn: "Dombarovsky (Yasny) ICBM base",
    lat: 51.0489,
    lng: 59.8533,
    group: "nuclear-strategic",
    kindKo: "ICBM 기지",
    kindEn: "ICBM base",
    watchKm: 20,
    precisionKm: 4,
    precision: "site",
    aliases: ["dombarovsky", "домбаровский", "돔바롭스키", "yasny", "ясный", "야스니"],
    noteKo: "아방가르드 극초음속 활공체를 운용하는 전략미사일사단이 있다.",
    noteEn: "Strategic missile division operating Avangard hypersonic glide vehicles.",
    sourceUrl: "https://en.wikipedia.org/wiki/Dombarovsky_(air_base)",
  },
  {
    id: "ru-engels-2",
    nameKo: "엥겔스-2 공군기지",
    nameEn: "Engels-2 air base",
    lat: 51.4811,
    lng: 46.2106,
    group: "nuclear-strategic",
    kindKo: "전략폭격기 기지",
    kindEn: "Strategic bomber base",
    watchKm: 15,
    precisionKm: 2,
    precision: "site",
    aliases: ["engels", "энгельс", "엥겔스", "engels-2", "engels 2"],
    noteKo: "Tu-95·Tu-160 전략폭격기 기지로 우크라이나 방면 미사일 발사가 보고된다.",
    noteEn: "Tu-95 and Tu-160 bomber base linked to missile launches toward Ukraine.",
    sourceUrl: "https://en.wikipedia.org/wiki/Engels-2_air_base",
  },
  {
    id: "ru-novaya-zemlya",
    nameKo: "노바야젬랴(미추시하만 핵시험장)",
    nameEn: "Novaya Zemlya (Mityushikha Bay test site)",
    lat: 73.6406,
    lng: 54.58,
    group: "nuclear-strategic",
    kindKo: "핵시험장·지진 감시",
    kindEn: "Nuclear test site and seismic watch",
    watchKm: 60,
    precisionKm: 20,
    precision: "area",
    aliases: ["novaya zemlya", "новая земля", "노바야젬랴", "mityushikha", "митюшиха", "미추시하"],
    noteKo: "구소련 핵시험장이 있던 북극 열도. 천층 지진이 잡히면 함께 놓고 보는 곳이다.",
    noteEn: "Arctic archipelago with the former Soviet nuclear test site; shallow quakes here are read alongside it.",
    sourceUrl: "https://en.wikipedia.org/wiki/Mityushikha_Bay",
  },
  /* ── 군수·드론·조선 ──────────────────────────────────────── */
  {
    id: "ru-alabuga",
    nameKo: "알라부가(옐라부가 샤헤드 드론 공장)",
    nameEn: "Alabuga / Yelabuga drone factory",
    lat: 55.8214,
    lng: 52.0482,
    group: "defense-industry",
    kindKo: "드론 생산 공장",
    kindEn: "Drone production plant",
    watchKm: 12,
    precisionKm: 2,
    precision: "exact",
    aliases: ["alabuga", "алабуга", "알라부가", "yelabuga", "елабуга", "옐라부가", "shahed", "geran"],
    noteKo: "타타르스탄 알라부가 경제특구의 샤헤드(게란) 계열 드론 조립 공장이다.",
    noteEn: "Shahed/Geran-type drone assembly plant in the Alabuga special economic zone, Tatarstan.",
    sourceUrl: "https://en.wikipedia.org/wiki/Yelabuga_drone_factory",
  },
  {
    id: "ru-uralvagonzavod",
    nameKo: "우랄바곤자보드",
    nameEn: "Uralvagonzavod",
    lat: 57.9246,
    lng: 60.0954,
    group: "defense-industry",
    kindKo: "전차·장갑차 공장",
    kindEn: "Tank and armored vehicle plant",
    watchKm: 12,
    precisionKm: 2,
    precision: "exact",
    aliases: ["uralvagonzavod", "уралвагонзавод", "우랄바곤자보드", "nizhny tagil", "нижний тагил", "니즈니타길"],
    noteKo: "니즈니타길의 러시아 최대 전차 생산 공장이다.",
    noteEn: "Russia's largest tank plant, in Nizhny Tagil.",
    sourceUrl: "https://en.wikipedia.org/wiki/Uralvagonzavod",
  },
  {
    id: "ru-tula",
    nameKo: "툴라(국영 무기공장·방공 개발)",
    nameEn: "Tula (arms plant and air-defense design)",
    lat: 54.2006,
    lng: 37.6148,
    group: "defense-industry",
    kindKo: "방공·포탄 생산",
    kindEn: "Air-defense and munitions production",
    watchKm: 12,
    precisionKm: 3,
    precision: "exact",
    aliases: ["tula", "тула", "툴라", "kbp", "кбп", "툴라 무기"],
    noteKo: "방공체계 설계와 탄약 생산이 모인 군수 도시다.",
    noteEn: "Defense-industrial city known for air-defense design and munitions production.",
    sourceUrl: "https://en.wikipedia.org/wiki/Tula_Arms_Plant",
  },
  {
    id: "ru-izhevsk",
    nameKo: "이젭스크(칼라시니코프)",
    nameEn: "Izhevsk (Kalashnikov Concern)",
    lat: 56.8375,
    lng: 53.1825,
    group: "defense-industry",
    kindKo: "소화기·드론 생산",
    kindEn: "Small arms and drone production",
    watchKm: 12,
    precisionKm: 2,
    precision: "exact",
    aliases: ["izhevsk", "ижевск", "이젭스크", "kalashnikov", "калашников", "칼라시니코프"],
    noteKo: "칼라시니코프 사의 소화기와 무인기 생산 거점이다.",
    noteEn: "Home base of Kalashnikov Concern small arms and drone production.",
    sourceUrl: "https://en.wikipedia.org/wiki/Kalashnikov_Concern",
  },
  {
    id: "ru-sarov",
    nameKo: "사로프(VNIIEF 핵무기 연구소)",
    nameEn: "Sarov (VNIIEF nuclear weapons research)",
    lat: 54.9236,
    lng: 43.3417,
    group: "defense-industry",
    kindKo: "핵무기 연구·조립",
    kindEn: "Nuclear weapons research and assembly",
    watchKm: 12,
    precisionKm: 3,
    precision: "site",
    aliases: ["sarov", "саров", "사로프", "vniief", "арзамас-16", "arzamas-16"],
    noteKo: "러시아 핵무기 설계·조립의 중심 도시(폐쇄도시)다.",
    noteEn: "Closed city at the centre of Russian nuclear weapons design and assembly.",
    sourceUrl: "https://en.wikipedia.org/wiki/Sarov",
  },
  {
    id: "ru-severodvinsk",
    nameKo: "세베로드빈스크(세브마시 조선소)",
    nameEn: "Severodvinsk (Sevmash shipyard)",
    lat: 64.5667,
    lng: 39.8667,
    group: "defense-industry",
    kindKo: "핵잠수함 조선소",
    kindEn: "Nuclear submarine shipyard",
    watchKm: 15,
    precisionKm: 4,
    precision: "site",
    aliases: ["severodvinsk", "северодвинск", "세베로드빈스크", "sevmash", "севмаш", "세브마시"],
    noteKo: "백해 연안의 핵잠수함 건조·개량 조선소가 있는 도시다.",
    noteEn: "White Sea city whose Sevmash yard builds and refits nuclear submarines.",
    sourceUrl: "https://en.wikipedia.org/wiki/Severodvinsk",
  },
  {
    id: "ru-kazan-kapo",
    nameKo: "카잔 항공공장(고르부노프)",
    nameEn: "Kazan Aircraft Plant (Gorbunov)",
    lat: 55.8618,
    lng: 49.1158,
    group: "defense-industry",
    kindKo: "전략폭격기 생산·개량",
    kindEn: "Strategic bomber production and overhaul",
    watchKm: 12,
    precisionKm: 2,
    precision: "exact",
    aliases: ["kazan aircraft", "капо", "kapo", "gorbunov", "горбунов", "카잔 항공"],
    noteKo: "Tu-160 전략폭격기 생산·개량을 맡는 공장이다.",
    noteEn: "Plant building and overhauling Tu-160 strategic bombers.",
    sourceUrl: "https://en.wikipedia.org/wiki/Kazan_Aircraft_Production_Association",
  },
  {
    id: "ru-komsomolsk-amur",
    nameKo: "콤소몰스크나아무레(극동 항공공장)",
    nameEn: "Komsomolsk-on-Amur aircraft plant",
    lat: 50.5667,
    lng: 137.0,
    group: "defense-industry",
    kindKo: "전투기 생산",
    kindEn: "Fighter production",
    watchKm: 15,
    precisionKm: 8,
    precision: "city",
    aliases: ["komsomolsk-on-amur", "комсомольск-на-амуре", "콤소몰스크", "knaapo", "knaaz"],
    noteKo: "극동의 Su-57 등 전투기 생산 거점이다(도시 중심 좌표).",
    noteEn: "Far East fighter production hub (Su-57 and others); city-centre coordinates.",
    sourceUrl: "https://en.wikipedia.org/wiki/Komsomolsk-on-Amur",
  },
  /* ── 극동·태평양함대 ─────────────────────────────────────── */
  {
    id: "ru-vladivostok",
    nameKo: "블라디보스토크(태평양함대 사령부)",
    nameEn: "Vladivostok (Pacific Fleet HQ)",
    lat: 43.115,
    lng: 131.8853,
    group: "pacific-far-east",
    kindKo: "태평양함대 사령부",
    kindEn: "Pacific Fleet headquarters",
    watchKm: 25,
    precisionKm: 4,
    precision: "city",
    aliases: ["vladivostok", "владивосток", "블라디보스토크", "pacific fleet", "태평양함대"],
    noteKo: "태평양함대 사령부가 있는 극동 최대 항구도시다.",
    noteEn: "Far East port city hosting the Pacific Fleet headquarters.",
    sourceUrl: "https://en.wikipedia.org/wiki/Vladivostok",
  },
  {
    id: "ru-petropavlovsk",
    nameKo: "페트로파블롭스크캄차츠키",
    nameEn: "Petropavlovsk-Kamchatsky",
    lat: 53.0167,
    lng: 158.65,
    group: "pacific-far-east",
    kindKo: "캄차카 함대 거점",
    kindEn: "Kamchatka fleet hub",
    watchKm: 25,
    precisionKm: 5,
    precision: "city",
    aliases: ["petropavlovsk-kamchatsky", "петропавловск-камчатский", "페트로파블롭스크", "캄차카"],
    noteKo: "아바차만 연안의 태평양함대 핵잠·함정 거점이다.",
    noteEn: "Avacha Bay hub for Pacific Fleet submarines and ships.",
    sourceUrl: "https://en.wikipedia.org/wiki/Petropavlovsk-Kamchatsky",
  },
  {
    id: "ru-vilyuchinsk",
    nameKo: "빌류친스크(리바치 SSBN 기지)",
    nameEn: "Vilyuchinsk (Rybachiy SSBN base)",
    lat: 52.9306,
    lng: 158.4028,
    group: "pacific-far-east",
    kindKo: "전략핵잠(SSBN) 기지",
    kindEn: "SSBN base",
    watchKm: 15,
    precisionKm: 4,
    precision: "site",
    aliases: ["vilyuchinsk", "вилючинск", "빌류친스크", "rybachiy", "рыбачий", "리바치"],
    noteKo: "태평양함대 전략핵잠수함 기지가 있는 폐쇄도시다.",
    noteEn: "Closed town hosting the Pacific Fleet ballistic-missile submarine base.",
    sourceUrl: "https://en.wikipedia.org/wiki/Vilyuchinsk",
  },
  {
    id: "ru-yuzhno-sakhalinsk",
    nameKo: "유즈노사할린스크",
    nameEn: "Yuzhno-Sakhalinsk",
    lat: 46.9667,
    lng: 142.7333,
    group: "pacific-far-east",
    kindKo: "사할린 거점",
    kindEn: "Sakhalin hub",
    watchKm: 25,
    precisionKm: 5,
    precision: "city",
    aliases: ["yuzhno-sakhalinsk", "южно-сахалинск", "유즈노사할린스크", "사할린", "sakhalin"],
    noteKo: "사할린섬의 행정·군수 거점이자 북방 원유·가스 물류의 배후다.",
    noteEn: "Sakhalin administrative and logistics hub behind northern oil and gas projects.",
    sourceUrl: "https://en.wikipedia.org/wiki/Yuzhno-Sakhalinsk",
  },
  {
    id: "ru-iturup-burevestnik",
    nameKo: "이투루프(부레베스트니크 비행장)",
    nameEn: "Iturup (Burevestnik air base)",
    lat: 44.92,
    lng: 147.6217,
    group: "pacific-far-east",
    kindKo: "쿠릴 전진 비행장",
    kindEn: "Kuril forward air base",
    watchKm: 20,
    precisionKm: 3,
    precision: "site",
    aliases: ["burevestnik", "буревестник", "이투루프", "iturup", "итуруп", "쿠릴", "kuril"],
    noteKo: "쿠릴열도 이투루프섬의 전진 비행장이다.",
    noteEn: "Forward air base on Iturup in the Kuril Islands.",
    sourceUrl: "https://en.wikipedia.org/wiki/Burevestnik_Airport",
  },
  /* ── 원유·LNG·제재 회피 ──────────────────────────────────── */
  {
    id: "ru-ust-luga",
    nameKo: "우스트루가 항",
    nameEn: "Ust-Luga port",
    lat: 59.6603,
    lng: 28.2769,
    group: "energy-trade",
    kindKo: "발트 석유·LNG 수출항",
    kindEn: "Baltic oil and LNG export port",
    watchKm: 12,
    precisionKm: 3,
    precision: "site",
    aliases: ["ust-luga", "ust luga", "усть-луга", "우스트루가"],
    energyFacilityId: "ru-ust-luga",
    noteKo: "발트해 최대 원유·석유제품·LNG 수출항. 그림자 유조선단의 출항지로 자주 지목된다.",
    noteEn: "Largest Baltic oil, product and LNG export port, often named as a departure point for shadow-fleet tankers.",
    sourceUrl: "https://en.wikipedia.org/wiki/Ust-Luga",
  },
  {
    id: "ru-primorsk",
    nameKo: "프리모르스크 석유터미널",
    nameEn: "Primorsk oil terminal",
    lat: 60.3667,
    lng: 28.6167,
    group: "energy-trade",
    kindKo: "발트 원유 수출터미널",
    kindEn: "Baltic oil export terminal",
    watchKm: 10,
    precisionKm: 3,
    precision: "site",
    aliases: ["primorsk", "приморск", "프리모르스크"],
    energyFacilityId: "ru-primorsk",
    noteKo: "핀란드만 북안의 원유 수출터미널이다.",
    noteEn: "Crude export terminal on the northern shore of the Gulf of Finland.",
    sourceUrl: "https://en.wikipedia.org/wiki/Primorsk,_Leningrad_Oblast",
  },
  {
    id: "ru-sabetta",
    nameKo: "사베타(야말 LNG)",
    nameEn: "Sabetta (Yamal LNG)",
    lat: 71.2733,
    lng: 72.0725,
    group: "energy-trade",
    kindKo: "북극 LNG 수출항",
    kindEn: "Arctic LNG export port",
    watchKm: 15,
    precisionKm: 3,
    precision: "site",
    aliases: ["sabetta", "сабетта", "사베타", "yamal lng", "ямал спг", "야말 lng"],
    noteKo: "야말반도 LNG 수출항. 겨울철 북극항로 쇄빙 호송이 여기서 출발한다.",
    noteEn: "Yamal Peninsula LNG export port; winter Northern Sea Route icebreaker convoys start here.",
    sourceUrl: "https://en.wikipedia.org/wiki/Sabetta",
  },
  {
    id: "ru-ura-guba-lng",
    nameKo: "우라만 LNG 환적장",
    nameEn: "Ura Bay LNG reloading terminal",
    lat: 69.3375,
    lng: 32.9273,
    group: "energy-trade",
    kindKo: "LNG 선박 간 환적",
    kindEn: "Ship-to-ship LNG reloading",
    watchKm: 10,
    precisionKm: 2,
    precision: "site",
    aliases: ["ura guba", "ура губа", "우라만 lng", "lng reloading", "арктическая перевалка"],
    noteKo: "쇄빙 LNG선에서 일반선으로 옮겨 싣는 부두다. EU 제재 대상 환적 거점으로 거론된다.",
    noteEn: "Reloading pier moving LNG from ice-class carriers to conventional tankers; cited in EU sanctions debate.",
    sourceUrl: "https://arctictradelanes.com/port/ura-guba-murmansk-lng-reloading-terminal",
  },
  {
    id: "ru-belokamenka",
    nameKo: "벨로카멘카(무르만스크 LNG)",
    nameEn: "Belokamenka (Murmansk LNG)",
    lat: 69.0774,
    lng: 33.1553,
    group: "energy-trade",
    kindKo: "LNG 대형 모듈 제작·저장",
    kindEn: "LNG mega-module yard and storage",
    watchKm: 10,
    precisionKm: 3,
    precision: "site",
    aliases: ["belokamenka", "белокаменка", "벨로카멘카", "murmansk lng", "мурманский спг"],
    noteKo: "노바텍의 대형 해상구조물 제작소와 무르만스크 LNG 터미널 부지가 있는 곳이다.",
    noteEn: "Site of Novatek's large offshore structures yard and the Murmansk LNG terminal.",
    sourceUrl: "https://www.gem.wiki/Murmansk_LNG_Terminal",
  },
  {
    id: "ru-novorossiysk",
    nameKo: "노보로시스크 항",
    nameEn: "Novorossiysk port",
    lat: 44.7333,
    lng: 37.7833,
    group: "energy-trade",
    kindKo: "흑해 원유 수출항",
    kindEn: "Black Sea oil export port",
    watchKm: 12,
    precisionKm: 3,
    precision: "site",
    aliases: ["novorossiysk", "новороссийск", "노보로시스크"],
    energyFacilityId: "ru-novorossiysk-sheskharis",
    noteKo: "흑해 최대 원유 수출항. 그림자 유조선·해상 드론 위협이 겹치는 곳이다.",
    noteEn: "Largest Black Sea oil export port, where shadow tankers and naval drone threats overlap.",
    sourceUrl: "https://en.wikipedia.org/wiki/Port_of_Novorossiysk",
  },
  {
    id: "ru-astrakhan",
    nameKo: "아스트라한",
    nameEn: "Astrakhan",
    lat: 46.35,
    lng: 48.035,
    group: "energy-trade",
    kindKo: "카스피해 이란 군수·물류 거점",
    kindEn: "Caspian Iran military-logistics hub",
    watchKm: 25,
    precisionKm: 5,
    precision: "city",
    aliases: ["astrakhan", "астрахань", "아스트라한"],
    noteKo: "볼가·카스피해 수로를 거쳐 이란으로 가는 군수·상업 화물의 거점이다.",
    noteEn: "Hub for military and commercial cargo moving via the Volga and Caspian toward Iran.",
    sourceUrl: "https://en.wikipedia.org/wiki/Astrakhan",
  },
  {
    id: "ru-kaspiysk",
    nameKo: "카스피스크(카스피해 소함대)",
    nameEn: "Kaspiysk (Caspian Flotilla)",
    lat: 42.8803,
    lng: 47.6383,
    group: "energy-trade",
    kindKo: "카스피해 소함대 기지",
    kindEn: "Caspian Flotilla base",
    watchKm: 20,
    precisionKm: 4,
    precision: "city",
    aliases: ["kaspiysk", "каспийск", "카스피스크", "caspian flotilla", "каспийская флотилия"],
    noteKo: "카스피해 소함대 기지. 이란 군수 회랑의 해상 쪽 거점이다.",
    noteEn: "Caspian Flotilla base, the maritime end of the Iran military-logistics corridor.",
    sourceUrl: "https://en.wikipedia.org/wiki/Kaspiysk",
  },
  /* ── 지휘부·발트 ─────────────────────────────────────────── */
  {
    id: "ru-kaliningrad",
    nameKo: "칼리닌그라드(발트함대 사령부)",
    nameEn: "Kaliningrad (Baltic Fleet HQ)",
    lat: 54.7003,
    lng: 20.4531,
    group: "command",
    kindKo: "발트함대 사령부·요새",
    kindEn: "Baltic Fleet HQ and exclave",
    watchKm: 30,
    precisionKm: 4,
    precision: "city",
    aliases: ["kaliningrad", "калининград", "칼리닌그라드", "baltic fleet", "балтийский флот", "발트함대"],
    noteKo: "발트함대 사령부와 미사일·전자전 부대가 모인 러시아 영토다.",
    noteEn: "Russian exclave hosting the Baltic Fleet headquarters and missile and electronic-warfare units.",
    sourceUrl: "https://en.wikipedia.org/wiki/Kaliningrad",
  },
  {
    id: "ru-gazprom-lakhta",
    nameKo: "라흐타(가즈프롬 본사)",
    nameEn: "Lakhta (Gazprom HQ)",
    lat: 59.987,
    lng: 30.1781,
    group: "energy-trade",
    kindKo: "가즈프롬 본사",
    kindEn: "Gazprom headquarters",
    watchKm: 10,
    precisionKm: 1,
    precision: "exact",
    aliases: ["lakhta", "лахта", "라흐타", "gazprom hq", "газпром"],
    noteKo: "상트페테르부르크 라흐타의 가즈프롬 본사다.",
    noteEn: "Gazprom headquarters at Lakhta, Saint Petersburg.",
    sourceUrl: "https://en.wikipedia.org/wiki/Lakhta_Center",
  },
  {
    id: "ru-kremlin",
    nameKo: "모스크바 크렘린",
    nameEn: "Moscow Kremlin",
    lat: 55.7517,
    lng: 37.6178,
    group: "command",
    kindKo: "대통령실",
    kindEn: "Presidential executive office",
    watchKm: 15,
    precisionKm: 1,
    precision: "exact",
    aliases: ["kremlin", "кремль", "크렘린", "moscow kremlin", "московский кремль"],
    noteKo: "대통령 행정부와 안전보장회의가 있는 곳이다.",
    noteEn: "Seat of the presidential administration and Security Council.",
    sourceUrl: "https://en.wikipedia.org/wiki/Kremlin",
  },
  {
    id: "ru-mod-frunzenskaya",
    nameKo: "러시아 국방부(프룬젠스카야)",
    nameEn: "Russian Ministry of Defence (Frunzenskaya)",
    lat: 55.7242,
    lng: 37.5883,
    group: "command",
    kindKo: "국방부 본부",
    kindEn: "Defence Ministry headquarters",
    watchKm: 12,
    precisionKm: 1,
    precision: "exact",
    aliases: ["frunzenskaya", "фрунзенская", "프룬젠스카야", "russian ministry of defence", "минобороны"],
    noteKo: "모스크바 프룬젠스카야 제방의 러시아 국방부 본부다.",
    noteEn: "Russian Ministry of Defence headquarters on Frunzenskaya Embankment, Moscow.",
    sourceUrl: "https://en.wikipedia.org/wiki/Frunzenskaya_Embankment",
  },
  /* ── 북극·NSR ────────────────────────────────────────────── */
  {
    id: "ru-nagurskoye",
    nameKo: "나구르스코예(알렉산드라랜드)",
    nameEn: "Nagurskoye (Alexandra Land)",
    lat: 80.7986,
    lng: 47.4797,
    group: "arctic-nsr",
    kindKo: "북극 전진기지·비행장",
    kindEn: "Arctic forward base and airfield",
    watchKm: 25,
    precisionKm: 3,
    precision: "site",
    aliases: ["nagurskoye", "нагурское", "나구르스코예", "alexandra land", "земля александры", "알렉산드라랜드"],
    noteKo: "프란츠요제프제도 알렉산드라랜드의 북극 전진기지다.",
    noteEn: "Russian Arctic forward base on Alexandra Land in Franz Josef Land.",
    sourceUrl: "https://en.wikipedia.org/wiki/Nagurskoye",
  },
  {
    id: "ru-kotelny-temp",
    nameKo: "코텔니섬(템프 공군기지)",
    nameEn: "Kotelny Island (Temp air base)",
    lat: 75.7667,
    lng: 137.58,
    group: "arctic-nsr",
    kindKo: "북극 전진 비행장",
    kindEn: "Arctic forward air base",
    watchKm: 25,
    precisionKm: 3,
    precision: "site",
    aliases: ["kotelny", "котельный", "코텔니", "temp air base", "темп", "северный клевер"],
    noteKo: "신시베리아제도 코텔니섬의 템프 전진 비행장이다.",
    noteEn: "Temp forward air base on Kotelny Island in the New Siberian Islands.",
    sourceUrl: "https://en.wikipedia.org/wiki/Temp_(air_base)",
  },
  {
    id: "ru-tiksi",
    nameKo: "틱시",
    nameEn: "Tiksi",
    lat: 71.65,
    lng: 128.8667,
    group: "arctic-nsr",
    kindKo: "북극항로 기착항·기지",
    kindEn: "NSR port of call and base",
    watchKm: 25,
    precisionKm: 4,
    precision: "city",
    aliases: ["tiksi", "тикси", "틱시"],
    noteKo: "랍테프해 연안의 북극항로 기착항이자 군사 거점이다.",
    noteEn: "Northern Sea Route port of call and military base on the Laptev Sea.",
    sourceUrl: "https://en.wikipedia.org/wiki/Tiksi",
  },
  {
    id: "ru-atomflot",
    nameKo: "아톰플로트(무르만스크 원자력 쇄빙선 기지)",
    nameEn: "Atomflot (Murmansk nuclear icebreaker base)",
    lat: 69.0472,
    lng: 33.0781,
    group: "arctic-nsr",
    kindKo: "원자력 쇄빙선 모항",
    kindEn: "Nuclear icebreaker home port",
    watchKm: 12,
    precisionKm: 2,
    precision: "site",
    aliases: ["atomflot", "атомфлот", "아톰플로트", "rosatomflot", "росатомфлот"],
    noteKo: "러시아 원자력 쇄빙선대의 모항이자 정비 기지다.",
    noteEn: "Home port and service base of Russia's nuclear icebreaker fleet.",
    sourceUrl: "https://bellona.org/news/nuclear-issues/radioactive-waste-and-spent-nuclear-fuel/2003-06-atomflot",
  },
  /* ── 아프리카 군단·시리아/지중해 병참선 ─────────────────── */
  {
    id: "ru-tartus",
    nameKo: "타르투스(러시아 해군 기지)",
    nameEn: "Tartus (Russian naval base)",
    lat: 34.8833,
    lng: 35.8833,
    group: "africa-syria",
    kindKo: "지중해 해군 보급기지",
    kindEn: "Mediterranean naval support base",
    watchKm: 20,
    precisionKm: 3,
    precision: "site",
    aliases: ["tartus", "тартус", "타르투스"],
    noteKo: "시리아 지중해 연안의 러시아 해군 보급·정비 기지다.",
    noteEn: "Russian naval supply and maintenance base on Syria's Mediterranean coast.",
    sourceUrl: "https://en.wikipedia.org/wiki/Tartus",
  },
  {
    id: "ru-khmeimim",
    nameKo: "흐메이밈 공군기지",
    nameEn: "Khmeimim air base",
    lat: 35.4117,
    lng: 35.945,
    group: "africa-syria",
    kindKo: "지중해 공군·수송 거점",
    kindEn: "Mediterranean air and transport hub",
    watchKm: 20,
    precisionKm: 3,
    precision: "site",
    aliases: ["khmeimim", "hmeimim", "хмеймим", "흐메이밈", "latakia air base"],
    noteKo: "라타키아 인근의 러시아 공군기지. 아프리카行 수송기의 경유 거점으로 지목된다.",
    noteEn: "Russian air base near Latakia, cited as a staging point for transport flights to Africa.",
    sourceUrl: "https://en.wikipedia.org/wiki/Khmeimim_Air_Base",
  },
  {
    id: "ru-mali-bamako",
    nameKo: "바마코(말리)",
    nameEn: "Bamako (Mali)",
    lat: 12.6392,
    lng: -8.0028,
    group: "africa-syria",
    kindKo: "아프리카 군단 거점(말리)",
    kindEn: "Africa Corps hub (Mali)",
    watchKm: 30,
    precisionKm: 5,
    precision: "city",
    aliases: ["bamako", "бамако", "바마코", "mali", "мали", "말리"],
    noteKo: "아프리카 군단(구 바그너)의 말리 거점이 있는 수도다.",
    noteEn: "Capital hosting the Africa Corps (ex-Wagner) presence in Mali.",
    sourceUrl: "https://en.wikipedia.org/wiki/Bamako",
  },
  {
    id: "ru-mali-menaka",
    nameKo: "메나카(말리)",
    nameEn: "Ménaka (Mali)",
    lat: 15.9167,
    lng: 2.4,
    group: "africa-syria",
    kindKo: "사헬 작전 거점",
    kindEn: "Sahel operations hub",
    watchKm: 30,
    precisionKm: 5,
    precision: "city",
    aliases: ["ménaka", "menaka", "менака", "메나카"],
    noteKo: "말리 동부 사헬 지대의 군사 작전·수송 거점이다.",
    noteEn: "Military operations and transport hub in eastern Mali's Sahel belt.",
    sourceUrl: "https://en.wikipedia.org/wiki/M%C3%A9naka",
  },
  {
    id: "ru-niger-niamey",
    nameKo: "니아메(니제르)",
    nameEn: "Niamey (Niger)",
    lat: 13.5136,
    lng: 2.1089,
    group: "africa-syria",
    kindKo: "아프리카 군단 거점(니제르)",
    kindEn: "Africa Corps hub (Niger)",
    watchKm: 30,
    precisionKm: 5,
    precision: "city",
    aliases: ["niamey", "ниамей", "니아메", "niger", "нигер", "니제르"],
    noteKo: "아프리카 군단이 들어온 니제르의 수도다.",
    noteEn: "Niger's capital, where the Africa Corps has taken over Western military sites.",
    sourceUrl: "https://en.wikipedia.org/wiki/Niamey",
  },
  {
    id: "ru-niger-airbase-101",
    nameKo: "니아메 공군기지 101",
    nameEn: "Niamey Air Base 101",
    lat: 13.4817,
    lng: 2.1703,
    group: "africa-syria",
    kindKo: "수송기·무인기 기지",
    kindEn: "Transport and drone airfield",
    watchKm: 15,
    precisionKm: 3,
    precision: "site",
    aliases: ["air base 101", "airbase 101", "база 101", "니아메 공항", "diori hamani"],
    noteKo: "미군이 떠난 뒤 러시아 측이 접근한 니아메 공항 일대다.",
    noteEn: "Niamey airport area that Russian forces moved into after the US withdrawal.",
    sourceUrl: "https://en.wikipedia.org/wiki/Diori_Hamani_International_Airport",
  },
  {
    id: "ru-burkina-ouagadougou",
    nameKo: "와가두구(부르키나파소)",
    nameEn: "Ouagadougou (Burkina Faso)",
    lat: 12.3686,
    lng: -1.5275,
    group: "africa-syria",
    kindKo: "아프리카 군단 거점(부르키나파소)",
    kindEn: "Africa Corps hub (Burkina Faso)",
    watchKm: 30,
    precisionKm: 5,
    precision: "city",
    aliases: ["ouagadougou", "уагадугу", "와가두구", "burkina faso", "буркина-фасо", "부르키나파소"],
    noteKo: "아프리카 군단이 배치된 부르키나파소의 수도다.",
    noteEn: "Burkina Faso's capital, where the Africa Corps is deployed.",
    sourceUrl: "https://en.wikipedia.org/wiki/Ouagadougou",
  },
  {
    id: "ru-car-bangui",
    nameKo: "방기(중앙아프리카공화국)",
    nameEn: "Bangui (Central African Republic)",
    lat: 4.3733,
    lng: 18.5628,
    group: "africa-syria",
    kindKo: "아프리카 군단 거점(중앙아공)",
    kindEn: "Africa Corps hub (CAR)",
    watchKm: 30,
    precisionKm: 5,
    precision: "city",
    aliases: ["bangui", "банги", "방기", "central african republic", "중앙아프리카공화국", "중앙아공"],
    noteKo: "구 바그너 시절부터 러시아 용병과 광산 이권이 이어진 중앙아프리카공화국의 수도다.",
    noteEn: "CAR's capital, where Russian mercenaries and mining concessions have continued since the Wagner era.",
    sourceUrl: "https://en.wikipedia.org/wiki/Bangui",
  },
  {
    id: "ru-libya-benghazi",
    nameKo: "벵가지(리비아)",
    nameEn: "Benghazi (Libya)",
    lat: 32.1167,
    lng: 20.0667,
    group: "africa-syria",
    kindKo: "아프리카 군단 거점(리비아)",
    kindEn: "Africa Corps hub (Libya)",
    watchKm: 30,
    precisionKm: 5,
    precision: "city",
    aliases: ["benghazi", "бенгази", "벵가지", "libya", "ливия", "리비아"],
    noteKo: "리비아 동부의 거점. 구 바그너·아프리카 군단과 러시아 군수 접촉이 보고된다.",
    noteEn: "Eastern Libyan hub where ex-Wagner and Africa Corps military contacts are reported.",
    sourceUrl: "https://en.wikipedia.org/wiki/Benghazi",
  },
  {
    id: "ru-libya-bani-walid",
    nameKo: "바니왈리드(리비아)",
    nameEn: "Bani Walid (Libya)",
    lat: 31.7619,
    lng: 14.0139,
    group: "africa-syria",
    kindKo: "용병·장비 집결지(리비아)",
    kindEn: "Mercenary and equipment staging site (Libya)",
    watchKm: 30,
    precisionKm: 5,
    precision: "city",
    aliases: ["bani walid", "бани валид", "바니왈리드"],
    noteKo: "리비아 서부의 러시아 측 용병·장비 집결지로 거론되는 곳이다.",
    noteEn: "Western Libyan town cited as a Russian-linked mercenary and equipment staging site.",
    sourceUrl: "https://en.wikipedia.org/wiki/Bani_Walid",
  },
];

const EARTH_RADIUS_KM = 6371.0088;

export function russiaOsintHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

const BY_ID = new Map(RUSSIA_OSINT_PLACES.map((p) => [p.id, p]));

export function russiaOsintPlaceById(id: string): RussiaOsintPlace | undefined {
  return BY_ID.get(id);
}

export type RussiaOsintPlaceHit = { place: RussiaOsintPlace; km: number };

/** 좌표 주변 거점 — 가까운 순. 반경 안에 없으면 빈 배열 */
export function russiaOsintPlacesNear(
  lat: number,
  lng: number,
  radiusKm = 150,
  places: readonly RussiaOsintPlace[] = RUSSIA_OSINT_PLACES,
): RussiaOsintPlaceHit[] {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  const out: RussiaOsintPlaceHit[] = [];
  for (const place of places) {
    const km = russiaOsintHaversineKm(lat, lng, place.lat, place.lng);
    if (km <= radiusKm || km <= place.watchKm) out.push({ place, km });
  }
  return out.sort((a, b) => a.km - b.km);
}

/** 가장 가까운 거점 하나 (반경 안) */
export function nearestRussiaOsintPlace(
  lat: number,
  lng: number,
  radiusKm = 200,
): RussiaOsintPlaceHit | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let best: RussiaOsintPlaceHit | null = null;
  for (const place of RUSSIA_OSINT_PLACES) {
    const km = russiaOsintHaversineKm(lat, lng, place.lat, place.lng);
    if (km > radiusKm && km > place.watchKm) continue;
    if (!best || km < best.km) best = { place, km };
  }
  return best;
}

/**
 * 제목·요약에서 가장 구체적인(별칭이 긴) 거점 1건.
 * 3자 미만 별칭은 우연히 걸리므로 쓰지 않는다.
 */
export function resolveRussiaOsintPlace(text: string): RussiaOsintPlace | null {
  const blob = text.toLowerCase();
  if (!blob.trim()) return null;
  let best: { place: RussiaOsintPlace; len: number } | null = null;
  for (const place of RUSSIA_OSINT_PLACES) {
    for (const alias of place.aliases) {
      const a = alias.toLowerCase();
      if (a.length < 3) continue;
      if (!blob.includes(a)) continue;
      if (!best || a.length > best.len) best = { place, len: a.length };
    }
  }
  return best?.place ?? null;
}

/** 이 텍스트에 여러 거점이 걸리면 중복 없이 최대 limit곳 */
export function resolveRussiaOsintPlaces(text: string, limit = 3): RussiaOsintPlace[] {
  const blob = text.toLowerCase();
  if (!blob.trim()) return [];
  const scored: { place: RussiaOsintPlace; len: number }[] = [];
  for (const place of RUSSIA_OSINT_PLACES) {
    let maxLen = 0;
    for (const alias of place.aliases) {
      const a = alias.toLowerCase();
      if (a.length < 3) continue;
      if (blob.includes(a) && a.length > maxLen) maxLen = a.length;
    }
    if (maxLen > 0) scored.push({ place, len: maxLen });
  }
  return scored
    .sort((a, b) => b.len - a.len)
    .slice(0, limit)
    .map((row) => row.place);
}
