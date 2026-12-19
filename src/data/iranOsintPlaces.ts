/**
 * 대이란 심층 OSINT 거점 사전 — 단일 진실 원천(SSOT).
 *
 * 전부 공개 자료에서 확인한 실제 좌표다. 비밀·비공개 정보는 없고, 공개 지도·위키백과·정부 공시만 쓴다.
 * 좌표 정밀도는 항목마다 `precision`·`precisionKm`에 적는다.
 *  - `exact`(1~3km): 시설·항만·발사장처럼 지도에서 바로 짚히는 곳
 *  - `site`(4~8km): 군집·단지 중심(미사일 기지, 항만, 도시 구역)
 *  - `city`(10~25km): 도시·구역 중심까지만 확인한 곳
 *  - `region`: 해역·성(省) 단위 감시(경계 상자는 bbox)
 *
 * 축(그룹)
 *  - nuclear: 나탄즈·포르도·이스파한·아라크·부셰르·파르친·테헤란 연구로
 *  - oil-maritime: 하르그섬·반다르아바스·자스크·라반·키시·아바단·호르무즈
 *  - missile-space: 시라즈·케르만샤·호라마바드·샤흐루드·셈난·차바하르·마슈하드·타브리즈
 *  - proxy-axis: 알부카말·주르프알사크르·바빌·호데이다·사나·다히예·베카
 *  - air-defense: 테헤란·이스파한·부셰르 방공 거점
 *  - strike-corridor: 이라크·시리아·요르단 공습 회랑(NOTAM·민항기 우회 감시)
 *  - shadow-fleet: 하르그 → 말레이시아 동부 STS → 중국 산둥 티폿 정유소
 *  - watch-anchor: 알우데이드·알다프라·이사·홍해(정찰기·급유기 집결 감시)
 *
 * 기존 `crinkPlaceGazetteer.ts`에 이미 있는 나탄즈·포르도·이스파한·부셰르 4곳은
 * 같은 좌표를 두 번 넣지 않도록 가제트 합칠 때 `IRAN_CRINK_DEDUPE_IDS`로 뺀다.
 *
 * 이 파일은 순수 데이터·순수 함수만 둔다(React·네트워크 없음).
 */

export type IranOsintCategory =
  | "nuclear-enrichment"
  | "nuclear-reactor"
  | "nuclear-research"
  | "nuclear-weaponization"
  | "nuclear-power"
  | "nuclear-fuel"
  | "oil-terminal"
  | "refinery"
  | "naval-base"
  | "island-logistics"
  | "chokepoint"
  | "missile-base"
  | "space-launch"
  | "port"
  | "proxy-base"
  | "proxy-port"
  | "proxy-supply"
  | "proxy-capital"
  | "air-defense"
  | "strike-corridor"
  | "ship-to-ship"
  | "teapot-refinery"
  | "recon-anchor";

export type IranOsintGroup =
  | "nuclear"
  | "oil-maritime"
  | "missile-space"
  | "proxy-axis"
  | "air-defense"
  | "strike-corridor"
  | "shadow-fleet"
  | "watch-anchor"
  | "cyber"
  | "internal"
  | "covert";

export type IranOsintPrecision = "exact" | "site" | "city" | "region";

export type IranOsintPlace = {
  id: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  category: IranOsintCategory;
  group: IranOsintGroup;
  /** 교차감시 반경(km). 사건 좌표가 이 안에 들면 이 거점이 걸린다 */
  watchKm: number;
  precisionKm: number;
  precision: IranOsintPrecision;
  /** 해역·지역 감시용 경계 상자 [서, 남, 동, 북] */
  bbox?: [number, number, number, number];
  /** 제목·요약 매칭용 (소문자) */
  aliases: string[];
  noteKo: string;
  noteEn: string;
};

export const IRAN_OSINT_GROUPS: readonly IranOsintGroup[] = [
  "nuclear",
  "oil-maritime",
  "missile-space",
  "proxy-axis",
  "air-defense",
  "strike-corridor",
  "shadow-fleet",
  "watch-anchor",
  "cyber",
  "internal",
  "covert",
];

export const IRAN_OSINT_GROUP_LABEL: Record<IranOsintGroup, { ko: string; en: string }> = {
  nuclear: { ko: "핵시설·사찰", en: "Nuclear sites / IAEA" },
  "oil-maritime": { ko: "원유·해상·호르무즈", en: "Oil / maritime / Hormuz" },
  "missile-space": { ko: "IRGC 미사일·우주", en: "IRGC missiles / space" },
  "proxy-axis": { ko: "저항의 축 보급·작전", en: "Axis of Resistance supply" },
  "air-defense": { ko: "방공망·요격", en: "Air defense" },
  "strike-corridor": { ko: "공습 회랑·공역", en: "Strike corridor / airspace" },
  "shadow-fleet": { ko: "그림자 유조선단 STS", en: "Shadow fleet STS route" },
  "watch-anchor": { ko: "정찰·급유기 집결", en: "ISR / tanker concentration" },
  cyber: { ko: "사이버전·인프라 해킹", en: "Cyber / infrastructure hacking" },
  internal: { ko: "리알화·전력난·시위", en: "Rial / power / protests" },
  covert: { ko: "해외 공작·부품 밀수", en: "Covert ops / parts smuggling" },
};

/**
 * 거점군별 「가능성」 문구. 직접 인과가 확인된 것이 아니라, 같은 자리·같은 때에 잡힌
 * 센서를 읽을 때 함께 놓는 맥락이다. 화면에는 항상 \"직접 인과는 미확인\"과 같이 나간다.
 */
export const IRAN_OSINT_CONTEXT: Record<IranOsintGroup, { ko: string; en: string }> = {
  nuclear: {
    ko: "핵시설 타격·농축·사찰 이상, 방사능 누출 우려 가능성",
    en: "possible strike on a nuclear site, enrichment or safeguards anomaly, or radiological release concern",
  },
  "oil-maritime": {
    ko: "원유 수출·유조선·호르무즈 봉쇄·해상 충돌 가능성",
    en: "possible crude-export disruption, tanker incident, Hormuz closure or naval clash",
  },
  "missile-space": {
    ko: "미사일·드론 발사, 우주 발사장 준비, IRGC 기동 가능성",
    en: "possible missile or drone launch, space-launch preparation or IRGC movement",
  },
  "proxy-axis": {
    ko: "대리세력 보급·교전·확전 가능성",
    en: "possible proxy resupply, fighting or escalation",
  },
  "air-defense": {
    ko: "방공망 교전·요격·공습 회랑 가능성",
    en: "possible air-defense engagement, interception or strike corridor",
  },
  "strike-corridor": {
    ko: "이스라엘·미국 공습 회랑, 공역 통제·민항기 우회 가능성",
    en: "possible Israeli or US strike corridor, airspace restriction or civilian flight diversion",
  },
  "shadow-fleet": {
    ko: "그림자 유조선단 STS 환적·제재 회피·원유 흐름 변화 가능성",
    en: "possible shadow-fleet STS transfer, sanctions evasion or change in crude flows",
  },
  "watch-anchor": {
    ko: "미군·동맹군 정찰·급유기 집결, 전력 투사 가능성",
    en: "possible US or allied ISR and tanker concentration or power projection",
  },
  cyber: {
    ko: "IRGC·MOIS 사이버 부대의 전력·수도 인프라 해킹, CISA·FBI 권고 가능성",
    en: "possible IRGC or MOIS cyber unit hack of power or water infrastructure, or CISA/FBI advisory",
  },
  internal: {
    ko: "리알화 폭락·전력난·가스 부족·반정부 시위 확산 가능성",
    en: "possible rial collapse, power or gas shortage, or spread of anti-government protests",
  },
  covert: {
    ko: "해외 암살·공작 적발, 샤헤드 드론·미사일 부품 밀수 가능성",
    en: "possible overseas assassination or covert plot disclosure, or Shahed drone and missile parts smuggling",
  },
};

/** 기존 crinkPlaceGazetteer에 같은 시설이 이미 있는 항목 — 가제트에 중복으로 넣지 않는다 */
export const IRAN_CRINK_DEDUPE_IDS: ReadonlySet<string> = new Set([
  "ir-natanz",
  "ir-fordow",
  "ir-isfahan",
  "ir-bushehr",
]);

/** 딥 사이트·방공 수색 시 핵·지하폭발 맥락으로 함께 보는 핵시설 id */
export const IRAN_NUCLEAR_PLACE_IDS: readonly string[] = [
  "ir-natanz",
  "ir-fordow",
  "ir-isfahan",
  "ir-arak",
  "ir-bushehr",
  "ir-parchin",
  "ir-tehran-research-reactor",
];

export const IRAN_OSINT_PLACES: readonly IranOsintPlace[] = [
  /* ── 핵시설 ─────────────────────────────────────────────── */
  {
    id: "ir-natanz",
    nameKo: "나탄즈 농축시설",
    nameEn: "Natanz Fuel Enrichment Plant",
    lat: 33.725,
    lng: 51.725,
    category: "nuclear-enrichment",
    group: "nuclear",
    watchKm: 60,
    precisionKm: 3,
    precision: "exact",
    aliases: ["natanz", "natanz enrichment", "나탄즈", "نطنز"],
    noteKo: "우라늄 농축 시설. 지하 농축동과 위성 열점·지진·통신 장애를 교차 감시한다.",
    noteEn: "Uranium enrichment site. Cross-watch satellite heat, shallow quakes and network outages near the plant.",
  },
  {
    id: "ir-fordow",
    nameKo: "포르도 농축시설",
    nameEn: "Fordow Fuel Enrichment Plant",
    lat: 34.885,
    lng: 50.993,
    category: "nuclear-enrichment",
    group: "nuclear",
    watchKm: 50,
    precisionKm: 2,
    precision: "exact",
    aliases: ["fordow", "fordu", "fordu enrichment", "포르도", "فردو"],
    noteKo: "산 밑 지하 농축 시설. 깊은 지하라 천층 지진과 전력·통신 이상을 함께 본다.",
    noteEn: "Underground enrichment site inside a mountain. Watch shallow quakes together with power and network anomalies.",
  },
  {
    id: "ir-isfahan",
    nameKo: "이스파한 핵기술센터",
    nameEn: "Isfahan Nuclear Technology Center",
    lat: 32.574,
    lng: 51.826,
    category: "nuclear-fuel",
    group: "nuclear",
    watchKm: 50,
    precisionKm: 3,
    precision: "exact",
    aliases: ["isfahan nuclear", "esfahan nuclear", "isfahan nuclear technology", "이스파한 핵", "اصفهان"],
    noteKo: "우라늄 전환·핵연료 연구 단지. 사찰 대상 시설이 밀집해 있다.",
    noteEn: "Uranium conversion and nuclear fuel research complex with multiple safeguarded facilities.",
  },
  {
    id: "ir-arak",
    nameKo: "아라크 중수로(IR-40)",
    nameEn: "Arak IR-40 Heavy Water Reactor",
    lat: 34.373,
    lng: 49.241,
    category: "nuclear-reactor",
    group: "nuclear",
    watchKm: 50,
    precisionKm: 3,
    precision: "exact",
    aliases: ["arak", "ir-40", "ir40", "khondab", "아라크", "اراک", "خنداب"],
    noteKo: "중수로와 중수 생산 시설. 칸다브 지역에 있다.",
    noteEn: "Heavy-water reactor and heavy-water production plant at Khondab.",
  },
  {
    id: "ir-bushehr",
    nameKo: "부셰르 원전",
    nameEn: "Bushehr Nuclear Power Plant",
    lat: 28.83,
    lng: 50.886,
    category: "nuclear-power",
    group: "nuclear",
    watchKm: 50,
    precisionKm: 2,
    precision: "exact",
    aliases: ["bushehr nuclear", "bushehr plant", "부셰르 원전", "بوشهر"],
    noteKo: "페르시아만 연안 가동 원전. 해안 방공 거점과 함께 본다.",
    noteEn: "Operating nuclear power plant on the Persian Gulf coast, watched with the coastal air-defense site.",
  },
  {
    id: "ir-parchin",
    nameKo: "파르친 군사·핵 시설",
    nameEn: "Parchin Military Complex",
    lat: 35.523,
    lng: 51.771,
    category: "nuclear-weaponization",
    group: "nuclear",
    watchKm: 50,
    precisionKm: 5,
    precision: "site",
    aliases: ["parchin", "파르친", "پارچین"],
    noteKo: "탄약·미사일 시험과 핵폭발 관련 의혹이 제기된 군사 단지.",
    noteEn: "Military complex linked to missile testing and past nuclear-weaponization allegations.",
  },
  {
    id: "ir-tehran-research-reactor",
    nameKo: "테헤란 연구용 원자로",
    nameEn: "Tehran Research Reactor",
    lat: 35.738,
    lng: 51.389,
    category: "nuclear-research",
    group: "nuclear",
    watchKm: 30,
    precisionKm: 2,
    precision: "exact",
    aliases: ["tehran research reactor", "trr", "amir abad", "테헤란 연구용 원자로", "تهران"],
    noteKo: "테헤란 아미르아바드의 연구용 원자로. 수도권 방공과 함께 본다.",
    noteEn: "Research reactor in Amir Abad, Tehran, watched alongside the capital air-defense site.",
  },

  /* ── 원유·해상·호르무즈 ─────────────────────────────────── */
  {
    id: "ir-kharg",
    nameKo: "하르그섬 원유 수출기지",
    nameEn: "Kharg Island Oil Terminal",
    lat: 29.245,
    lng: 50.31,
    category: "oil-terminal",
    group: "oil-maritime",
    watchKm: 60,
    precisionKm: 5,
    precision: "exact",
    aliases: ["kharg", "kharg island", "kharg terminal", "하르그", "هارگ", "جزیره خارگ"],
    noteKo: "이란 원유 수출의 대부분이 지나는 섬. 유조선·다크플리트 AIS를 감시한다.",
    noteEn: "Island terminal handling most Iranian crude exports. Watch tanker and dark-fleet AIS around it.",
  },
  {
    id: "ir-bandar-abbas",
    nameKo: "반다르아바스 해군·IRGC 사령부",
    nameEn: "Bandar Abbas Naval Base",
    lat: 27.183,
    lng: 56.267,
    category: "naval-base",
    group: "oil-maritime",
    watchKm: 60,
    precisionKm: 8,
    precision: "site",
    aliases: ["bandar abbas", "bandar abbas naval", "반다르아바스", "بندرعباس"],
    noteKo: "호르무즈 북쪽의 이란 해군·IRGC 해군 거점. 소형정·기뢰정과 UKMTO 경보를 함께 본다.",
    noteEn: "Iranian navy and IRGC Navy hub north of Hormuz. Watch fast boats, minelayers and UKMTO warnings.",
  },
  {
    id: "ir-jask",
    nameKo: "자스크 원유 터미널",
    nameEn: "Jask Oil Terminal",
    lat: 25.643,
    lng: 57.774,
    category: "oil-terminal",
    group: "oil-maritime",
    watchKm: 45,
    precisionKm: 4,
    precision: "exact",
    aliases: ["jask", "jask terminal", "자스크", "جاسک"],
    noteKo: "호르무즈 밖 오만만 쪽 원유 터미널. 고어-자스크 송유관 종점.",
    noteEn: "Crude terminal on the Gulf of Oman outside Hormuz, endpoint of the Goreh-Jask pipeline.",
  },
  {
    id: "ir-lavan",
    nameKo: "라반섬 원유 터미널",
    nameEn: "Lavan Island Oil Terminal",
    lat: 26.81,
    lng: 53.36,
    category: "oil-terminal",
    group: "oil-maritime",
    watchKm: 40,
    precisionKm: 4,
    precision: "exact",
    aliases: ["lavan", "lavan island", "라반섬", "لاوان"],
    noteKo: "페르시아만 중부 라반 유전의 수출 터미널.",
    noteEn: "Export terminal for the Lavan offshore oil field in the central Persian Gulf.",
  },
  {
    id: "ir-kish",
    nameKo: "키시섬",
    nameEn: "Kish Island",
    lat: 26.533,
    lng: 53.983,
    category: "island-logistics",
    group: "oil-maritime",
    watchKm: 40,
    precisionKm: 5,
    precision: "exact",
    aliases: ["kish island", "kish", "키시섬", "کیش"],
    noteKo: "페르시아만 상업·물류 섬. 주변 유조선 정박과 AIS 저속을 본다.",
    noteEn: "Commercial and logistics island in the Persian Gulf. Watch anchored tankers and slow AIS traffic nearby.",
  },
  {
    id: "ir-abadan",
    nameKo: "아바단 정유소",
    nameEn: "Abadan Refinery",
    lat: 30.339,
    lng: 48.293,
    category: "refinery",
    group: "oil-maritime",
    watchKm: 40,
    precisionKm: 4,
    precision: "exact",
    aliases: ["abadan", "abadan refinery", "아바단", "آبادان"],
    noteKo: "이란 최대 규모 정유소 중 하나. 아르반드강 하구·이라크 국경과 가깝다.",
    noteEn: "One of Iran's largest refineries, near the Arvand River mouth and the Iraqi border.",
  },
  {
    id: "ir-hormuz",
    nameKo: "호르무즈 해협",
    nameEn: "Strait of Hormuz",
    lat: 26.57,
    lng: 56.25,
    category: "chokepoint",
    group: "oil-maritime",
    watchKm: 80,
    precisionKm: 40,
    precision: "site",
    aliases: ["strait of hormuz", "hormuz", "호르무즈", "هرمز"],
    noteKo: "세계 원유·LNG 해상 수송의 병목. AIS·UKMTO·GPS 교란을 함께 본다.",
    noteEn: "Global crude and LNG chokepoint. Watch AIS, UKMTO warnings and GPS jamming together.",
  },

  /* ── IRGC 미사일·드론·우주 ──────────────────────────────── */
  {
    id: "ir-shiraz",
    nameKo: "시라즈 IRGC 남부 기지",
    nameEn: "Shiraz IRGC Base",
    lat: 29.591,
    lng: 52.584,
    category: "missile-base",
    group: "missile-space",
    watchKm: 50,
    precisionKm: 12,
    precision: "city",
    aliases: ["shiraz", "시라즈", "شیراز"],
    noteKo: "파르스 주 중심. 지하 미사일 기지와 남부 방공 축으로 거론된다.",
    noteEn: "Fars province hub cited in reporting on underground missile sites and southern air defense.",
  },
  {
    id: "ir-kermanshah",
    nameKo: "케르만샤 미사일 기지",
    nameEn: "Kermanshah Missile Base",
    lat: 34.314,
    lng: 47.065,
    category: "missile-base",
    group: "missile-space",
    watchKm: 50,
    precisionKm: 12,
    precision: "city",
    aliases: ["kermanshah", "케르만샤", "کرمانشاه"],
    noteKo: "서부 국경 방면 미사일 기지. 이스라엘 방면 중거리 탄도탄 발사대가 있다.",
    noteEn: "Western Iran missile base area associated with medium-range ballistic missile launchers.",
  },
  {
    id: "ir-khorramabad",
    nameKo: "호라마바드 미사일 기지",
    nameEn: "Khorramabad Missile Base",
    lat: 33.488,
    lng: 48.355,
    category: "missile-base",
    group: "missile-space",
    watchKm: 50,
    precisionKm: 12,
    precision: "city",
    aliases: ["khorramabad", "호라마바드", "خرم‌آباد"],
    noteKo: "루레스탄 주 산악의 지하 미사일 시설로 거론되는 거점.",
    noteEn: "Mountainous Lorestan hub cited for underground missile facilities.",
  },
  {
    id: "ir-shahroud",
    nameKo: "샤흐루드 우주·미사일 발사장",
    nameEn: "Shahroud Space and Missile Complex",
    lat: 36.418,
    lng: 54.976,
    category: "space-launch",
    group: "missile-space",
    watchKm: 50,
    precisionKm: 12,
    precision: "site",
    aliases: ["shahroud", "shahrud", "샤흐루드", "شاهرود"],
    noteKo: "셈난 주 북부의 우주·미사일 시험 거점. 위성 발사·연소 시험을 본다.",
    noteEn: "Space and missile test complex in northern Semnan province. Watch launches and burn tests.",
  },
  {
    id: "ir-semnan",
    nameKo: "셈난 이맘 호메이니 우주센터",
    nameEn: "Imam Khomeini Space Center",
    lat: 35.235,
    lng: 53.921,
    category: "space-launch",
    group: "missile-space",
    watchKm: 50,
    precisionKm: 5,
    precision: "exact",
    aliases: ["imam khomeini space center", "semnan space", "semnan", "셈난", "سمنان"],
    noteKo: "이란의 주 위성 발사장. 발사 전 공역 경보와 열점을 함께 본다.",
    noteEn: "Iran's main satellite launch site. Watch airspace warnings and heat signatures before launches.",
  },
  {
    id: "ir-chabahar",
    nameKo: "차바하르 인도양 항만",
    nameEn: "Chabahar Port",
    lat: 25.292,
    lng: 60.643,
    category: "port",
    group: "missile-space",
    watchKm: 50,
    precisionKm: 8,
    precision: "site",
    aliases: ["chabahar", "chahbahar", "차바하르", "چابهار"],
    noteKo: "오만만·인도양 쪽 항만. IRGC 해군 거점과 대외 교역로가 겹친다.",
    noteEn: "Port on the Gulf of Oman and Indian Ocean, overlapping IRGC Navy presence and trade routes.",
  },
  {
    id: "ir-mashhad",
    nameKo: "마슈하드 IRGC 기지",
    nameEn: "Mashhad IRGC Base",
    lat: 36.297,
    lng: 59.606,
    category: "missile-base",
    group: "missile-space",
    watchKm: 40,
    precisionKm: 12,
    precision: "city",
    aliases: ["mashhad", "마슈하드", "مشهد"],
    noteKo: "북동부 라자비 호라산 주 중심. 동부 방공·미사일 축.",
    noteEn: "Northeastern hub in Razavi Khorasan, tied to eastern air defense and missile axes.",
  },
  {
    id: "ir-tabriz",
    nameKo: "타브리즈 IRGC 기지",
    nameEn: "Tabriz IRGC Base",
    lat: 38.073,
    lng: 46.296,
    category: "missile-base",
    group: "missile-space",
    watchKm: 40,
    precisionKm: 12,
    precision: "city",
    aliases: ["tabriz", "타브리즈", "تبریز"],
    noteKo: "북서부 아제르바이잔 지방 중심. 아르메니아·튀르키예 국경 방면 거점.",
    noteEn: "Northwestern hub near the Armenian and Turkish borders.",
  },

  /* ── 대리세력 보급·작전축 ───────────────────────────────── */
  {
    id: "ir-al-bukamal",
    nameKo: "알부카말 국경 거점",
    nameEn: "Al-Bukamal Border Crossing",
    lat: 34.47,
    lng: 40.919,
    category: "proxy-supply",
    group: "proxy-axis",
    watchKm: 40,
    precisionKm: 10,
    precision: "site",
    aliases: ["al-bukamal", "albukamal", "abu kamal", "bukamal", "알부카말", "البوكمال"],
    noteKo: "시리아·이라크 국경의 이란 보급로 관문. 이맘 알리 기지 주변 교통·공격을 본다.",
    noteEn: "Border gateway on the Iran supply route into Syria. Watch strikes and traffic around the Imam Ali base area.",
  },
  {
    id: "ir-jurf-al-sakhr",
    nameKo: "주르프알사크르",
    nameEn: "Jurf al-Sakhr",
    lat: 32.86,
    lng: 44.2,
    category: "proxy-base",
    group: "proxy-axis",
    watchKm: 40,
    precisionKm: 10,
    precision: "site",
    aliases: ["jurf al-sakhr", "jurf al-sakhar", "jurf", "주르프알사크르", "جرف الصخر"],
    noteKo: "바그다드 남서쪽 카타이브 헤즈볼라 거점. 이라크군과의 대치가 잦다.",
    noteEn: "Kataib Hezbollah stronghold southwest of Baghdad, with recurring standoffs with Iraqi forces.",
  },
  {
    id: "ir-babylon",
    nameKo: "바빌(힐라)",
    nameEn: "Babylon (Hillah)",
    lat: 32.536,
    lng: 44.421,
    category: "proxy-base",
    group: "proxy-axis",
    watchKm: 40,
    precisionKm: 15,
    precision: "city",
    aliases: ["babylon", "babil", "hillah", "바빌", "بابل"],
    noteKo: "바빌 주 중심. 친이란 민병대와 미국군 모두 겨냥하는 거점이 있다.",
    noteEn: "Babil province hub with sites targeted by both Iran-aligned militias and US forces.",
  },
  {
    id: "ir-hodeidah",
    nameKo: "호데이다 항구",
    nameEn: "Hodeidah Port",
    lat: 14.798,
    lng: 42.954,
    category: "proxy-port",
    group: "proxy-axis",
    watchKm: 50,
    precisionKm: 8,
    precision: "site",
    aliases: ["hodeidah", "hudaydah", "hodaydah", "호데이다", "الحديدة"],
    noteKo: "후티의 홍해 관문. 이란 무기·연료 보급과 홍해 선박 공격을 함께 본다.",
    noteEn: "Houthi Red Sea gateway, watched for Iranian resupply and attacks on Red Sea shipping.",
  },
  {
    id: "ir-sanaa",
    nameKo: "사나",
    nameEn: "Sanaa",
    lat: 15.369,
    lng: 44.191,
    category: "proxy-capital",
    group: "proxy-axis",
    watchKm: 40,
    precisionKm: 15,
    precision: "city",
    aliases: ["sanaa", "sana'a", "사나", "صنعاء"],
    noteKo: "후티 통치 중심. 이스라엘·미국 공습과 미사일 발사 보도를 본다.",
    noteEn: "Houthi political center, watched for Israeli and US strikes and missile launches.",
  },
  {
    id: "ir-dahieh",
    nameKo: "베이루트 다히예",
    nameEn: "Dahieh, Beirut",
    lat: 33.85,
    lng: 35.51,
    category: "proxy-base",
    group: "proxy-axis",
    watchKm: 30,
    precisionKm: 5,
    precision: "site",
    aliases: ["dahieh", "dahiyeh", "beirut suburb", "다히예", "الضاحية"],
    noteKo: "헤즈볼라 베이루트 거점. 이스라엘 공습과 지도부 동향을 본다.",
    noteEn: "Hezbollah stronghold in Beirut, watched for Israeli strikes and leadership movements.",
  },
  {
    id: "ir-bekaa",
    nameKo: "베카밸리",
    nameEn: "Bekaa Valley",
    lat: 34.006,
    lng: 36.211,
    category: "proxy-base",
    group: "proxy-axis",
    watchKm: 40,
    precisionKm: 20,
    precision: "site",
    aliases: ["bekaa", "beqaa", "baalbek", "베카", "바알베크", "البقاع"],
    noteKo: "헤즈볼라 훈련·보급 축. 시리아 국경 너머 이란 보급로와 이어진다.",
    noteEn: "Hezbollah training and supply belt connected to the Iranian supply route across the Syrian border.",
  },

  /* ── 방공망·공습 회랑 ───────────────────────────────────── */
  {
    id: "ir-tehran-airdef",
    nameKo: "테헤란 방공 거점",
    nameEn: "Tehran Air Defense District",
    lat: 35.696,
    lng: 51.423,
    category: "air-defense",
    group: "air-defense",
    watchKm: 40,
    precisionKm: 10,
    precision: "site",
    aliases: ["tehran air defense", "tehran air defense district", "테헤란 방공", "پدافند تهران"],
    noteKo: "수도권 방공망의 중심. 요격·공습 경보와 NOTAM을 함께 본다.",
    noteEn: "Center of the capital-area air defense network. Watch interception alerts and NOTAMs with it.",
  },
  {
    id: "ir-isfahan-airdef",
    nameKo: "이스파한 방공 거점",
    nameEn: "Isfahan Air Defense District",
    lat: 32.65,
    lng: 51.68,
    category: "air-defense",
    group: "air-defense",
    watchKm: 40,
    precisionKm: 10,
    precision: "site",
    aliases: ["isfahan air defense", "esfahan air defense", "이스파한 방공", "پدافند اصفهان"],
    noteKo: "핵시설·산업 시설이 밀집한 중부 방공망의 중심.",
    noteEn: "Central air defense hub around dense nuclear and industrial sites.",
  },
  {
    id: "ir-bushehr-airdef",
    nameKo: "부셰르 방공 거점",
    nameEn: "Bushehr Air Defense District",
    lat: 28.97,
    lng: 50.85,
    category: "air-defense",
    group: "air-defense",
    watchKm: 40,
    precisionKm: 10,
    precision: "site",
    aliases: ["bushehr air defense", "بوشهر پدافند", "부셰르 방공"],
    noteKo: "페르시아만 연안 원전을 지키는 방공망. 걸프 정찰기와 함께 본다.",
    noteEn: "Coastal air defense guarding the Bushehr nuclear plant, watched alongside Gulf ISR aircraft.",
  },
  {
    id: "ir-iq-alqaim",
    nameKo: "알카임 국경 회랑",
    nameEn: "Al-Qaim Border Corridor",
    lat: 34.368,
    lng: 41.093,
    category: "strike-corridor",
    group: "strike-corridor",
    watchKm: 50,
    precisionKm: 10,
    precision: "site",
    aliases: ["al-qaim", "al qaim", "qaim", "알카임", "القائم"],
    noteKo: "이라크 서부 국경. 시리아 방면 이란 보급로와 공습 회랑이 겹친다.",
    noteEn: "Western Iraqi border town where the Iranian supply route into Syria overlaps a strike corridor.",
  },
  {
    id: "ir-sy-deir-ezzor",
    nameKo: "데이르에조르",
    nameEn: "Deir ez-Zor",
    lat: 35.335,
    lng: 40.14,
    category: "strike-corridor",
    group: "strike-corridor",
    watchKm: 50,
    precisionKm: 15,
    precision: "city",
    aliases: ["deir ez-zor", "deir ezzor", "deir al-zour", "데이르에조르", "دير الزور"],
    noteKo: "유프라테스강 중류의 이란·러시아 작전 거점. 공습 신호가 잦다.",
    noteEn: "Iranian and Russian operating hub on the Euphrates with frequent strike reporting.",
  },
  {
    id: "ir-sy-t4",
    nameKo: "T4 공군기지(팔미라)",
    nameEn: "T4 Air Base (Palmyra)",
    lat: 34.55,
    lng: 37.83,
    category: "strike-corridor",
    group: "strike-corridor",
    watchKm: 50,
    precisionKm: 10,
    precision: "site",
    aliases: ["t4 air base", "t-4 airbase", "palmyra", "t4", "티포 공군기지", "تدمر"],
    noteKo: "시리아 중부 이란 드론·수송기 운용 거점. 이스라엘 공습 대상이 돼 왔다.",
    noteEn: "Central Syrian base used for Iranian drones and transport, repeatedly struck by Israel.",
  },
  {
    id: "ir-jo-muwaffaq",
    nameKo: "무와파크 살티 공군기지",
    nameEn: "Muwaffaq Salti Air Base",
    lat: 31.825,
    lng: 36.782,
    category: "strike-corridor",
    group: "strike-corridor",
    watchKm: 50,
    precisionKm: 5,
    precision: "exact",
    aliases: ["muwaffaq salti", "muwaffaq", "azraq", "무와파크 살티", "مؤفق السلطي"],
    noteKo: "요르단 동부 미군 거점. 이란 방면 공습 회랑의 서쪽 발진지로 거론된다.",
    noteEn: "US hub in eastern Jordan cited as a western launch point for strikes toward Iran.",
  },
  {
    id: "ir-iq-erbil",
    nameKo: "에르빌",
    nameEn: "Erbil",
    lat: 36.191,
    lng: 44.009,
    category: "strike-corridor",
    group: "strike-corridor",
    watchKm: 50,
    precisionKm: 15,
    precision: "city",
    aliases: ["erbil", "arbil", "에르빌", "أربيل"],
    noteKo: "쿠르드자치구 중심. 미군 주둔과 이란 탄도탄·드론 공격이 겹쳐 왔다.",
    noteEn: "Kurdistan Region hub overlapping US presence and past Iranian missile and drone attacks.",
  },
  {
    id: "ir-iq-baghdad",
    nameKo: "바그다드",
    nameEn: "Baghdad",
    lat: 33.315,
    lng: 44.366,
    category: "strike-corridor",
    group: "strike-corridor",
    watchKm: 50,
    precisionKm: 15,
    precision: "city",
    aliases: ["baghdad", "바그다드", "بغداد"],
    noteKo: "이라크 수도. 미국 대사관·친이란 민병대 공격과 공역 통제를 본다.",
    noteEn: "Iraqi capital, watched for attacks on the US embassy, militia strikes and airspace closures.",
  },

  /* ── 그림자 유조선단 STS 경로 ───────────────────────────── */
  {
    id: "ir-my-sts-east",
    nameKo: "말레이시아 동부 해상 STS 구역",
    nameEn: "East Malaysia STS Zone",
    lat: 5.0,
    lng: 103.6,
    category: "ship-to-ship",
    group: "shadow-fleet",
    watchKm: 80,
    precisionKm: 60,
    precision: "region",
    bbox: [102.0, 2.5, 105.5, 7.5],
    aliases: ["malaysia sts", "malaysia ship-to-ship", "terengganu", "kuantan", "말레이시아 STS", "말레이시아 환적"],
    noteKo: "하르그섬을 떠난 이란 유조선이 AIS를 끄고 환적하는 동부 해상 구역.",
    noteEn: "Eastern Malaysian waters where tankers from Kharg turn off AIS and transfer cargo ship-to-ship.",
  },
  {
    id: "ir-malacca",
    nameKo: "말라카 해협",
    nameEn: "Strait of Malacca",
    lat: 2.5,
    lng: 101.2,
    category: "chokepoint",
    group: "shadow-fleet",
    watchKm: 80,
    precisionKm: 50,
    precision: "site",
    aliases: ["malacca", "strait of malacca", "말라카", "ملقا"],
    noteKo: "페르시아만 원유가 동아시아로 가는 병목. STS 후 산둥 방면 항로가 지난다.",
    noteEn: "Chokepoint for Gulf crude bound for East Asia, on the route from the STS zone toward Shandong.",
  },
  {
    id: "ir-cn-dongying",
    nameKo: "산둥 둥잉 티폿 정유",
    nameEn: "Dongying Teapot Refineries",
    lat: 37.434,
    lng: 118.675,
    category: "teapot-refinery",
    group: "shadow-fleet",
    watchKm: 50,
    precisionKm: 15,
    precision: "city",
    aliases: ["dongying", "동잉", "东营", "둥잉"],
    noteKo: "산둥성 소규모 독립(티폿) 정유 밀집지. 이란 원유 최대 도착지 중 하나로 지목된다.",
    noteEn: "Shandong cluster of small independent teapot refineries, cited as a top destination for Iranian crude.",
  },
  {
    id: "ir-cn-yantai",
    nameKo: "산둥 옌타이",
    nameEn: "Yantai",
    lat: 37.464,
    lng: 121.448,
    category: "teapot-refinery",
    group: "shadow-fleet",
    watchKm: 50,
    precisionKm: 15,
    precision: "city",
    aliases: ["yantai", "옌타이", "烟台"],
    noteKo: "산둥반도 항만·정유 거점. 이란·러시아 원유 수입 항로가 붙는다.",
    noteEn: "Shandong Peninsula port and refining hub on Iranian and Russian crude import routes.",
  },
  {
    id: "ir-cn-qingdao",
    nameKo: "산둥 칭다오",
    nameEn: "Qingdao",
    lat: 36.067,
    lng: 120.383,
    category: "teapot-refinery",
    group: "shadow-fleet",
    watchKm: 50,
    precisionKm: 15,
    precision: "city",
    aliases: ["qingdao", "칭다오", "青岛"],
    noteKo: "산둥 최대 항만. 유조선 접안·환적 기록을 함께 본다.",
    noteEn: "Shandong's largest port, watched alongside tanker berthing and transfer records.",
  },
  {
    id: "ir-cn-rizhao",
    nameKo: "산둥 르자오",
    nameEn: "Rizhao",
    lat: 35.417,
    lng: 119.527,
    category: "teapot-refinery",
    group: "shadow-fleet",
    watchKm: 50,
    precisionKm: 15,
    precision: "city",
    aliases: ["rizhao", "르자오", "日照"],
    noteKo: "산둥 남부 원유 수입·정유 항만.",
    noteEn: "Crude import and refining port in southern Shandong.",
  },

  /* ── 정찰기·급유기 집결 감시 거점 ───────────────────────── */
  {
    id: "ir-qa-aludeid",
    nameKo: "알우데이드 공군기지",
    nameEn: "Al Udeid Air Base",
    lat: 25.117,
    lng: 51.315,
    category: "recon-anchor",
    group: "watch-anchor",
    watchKm: 60,
    precisionKm: 4,
    precision: "exact",
    aliases: ["al udeid", "al udeid air base", "알우데이드", "العديد"],
    noteKo: "카타르의 미 중부사령부 전진 거점. 정찰기·공중급유기 집결을 본다.",
    noteEn: "Qatar forward hub for US Central Command, watched for ISR and tanker concentration.",
  },
  {
    id: "ir-ae-dhafra",
    nameKo: "알다프라 공군기지",
    nameEn: "Al Dhafra Air Base",
    lat: 24.248,
    lng: 54.547,
    category: "recon-anchor",
    group: "watch-anchor",
    watchKm: 60,
    precisionKm: 4,
    precision: "exact",
    aliases: ["al dhafra", "al dhafra air base", "알다프라", "الظفرة"],
    noteKo: "아부다비의 미·프랑스 공군 거점. U-2·RQ-4·E-3 운용으로 알려져 있다.",
    noteEn: "US and French air base near Abu Dhabi, known for U-2, RQ-4 and E-3 operations.",
  },
  {
    id: "ir-bh-isa",
    nameKo: "바레인 이사 공군기지",
    nameEn: "Isa Air Base",
    lat: 25.918,
    lng: 50.591,
    category: "recon-anchor",
    group: "watch-anchor",
    watchKm: 60,
    precisionKm: 4,
    precision: "exact",
    aliases: ["isa air base", "shaikh isa", "이사 공군기지", "عيسى"],
    noteKo: "미 5함대와 붙은 바레인 공군기지. 해상초계기(P-8) 운용 거점.",
    noteEn: "Bahraini base tied to the US Fifth Fleet and P-8 maritime patrol aircraft.",
  },
  {
    id: "ir-redsea",
    nameKo: "홍해 호위 해역",
    nameEn: "Red Sea Escort Zone",
    lat: 20.0,
    lng: 38.5,
    category: "recon-anchor",
    group: "watch-anchor",
    watchKm: 80,
    precisionKm: 80,
    precision: "region",
    bbox: [32.5, 12.0, 43.5, 28.0],
    aliases: ["red sea", "bab el-mandeb", "홍해", "باب المندب"],
    noteKo: "후티 위협이 걸린 홍해 호위 해역. 정찰기·급유기와 UKMTO 경보를 함께 본다.",
    noteEn: "Red Sea escort zone under Houthi threat, watched with ISR, tankers and UKMTO warnings.",
  },
];

const PLACE_BY_ID = new Map(IRAN_OSINT_PLACES.map((p) => [p.id, p]));

export function iranOsintPlaceById(id: string): IranOsintPlace | undefined {
  return PLACE_BY_ID.get(id);
}

export function iranOsintPlacesByGroup(group: IranOsintGroup): IranOsintPlace[] {
  return IRAN_OSINT_PLACES.filter((p) => p.group === group);
}

export function iranOsintPlacesByCategory(category: IranOsintCategory): IranOsintPlace[] {
  return IRAN_OSINT_PLACES.filter((p) => p.category === category);
}

/** 경계 상자 안인지. 상자가 없으면 false */
export function inIranOsintBbox(place: IranOsintPlace, lat: number, lng: number): boolean {
  if (!place.bbox) return false;
  const [west, south, east, north] = place.bbox;
  return lat >= south && lat <= north && lng >= west && lng <= east;
}

function normalize(s: string): string {
  return s.toLowerCase().normalize("NFKC").replace(/\s+/g, " ").trim();
}

function textHasAlias(blob: string, alias: string): boolean {
  const a = normalize(alias);
  if (a.length < 2) return false;
  // 짧은 라틴 약어(t4 등)는 단어 경계로 본다
  if (/^[a-z0-9-]+$/.test(a)) {
    return new RegExp(`(^|[^a-z0-9])${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(blob);
  }
  return blob.includes(a);
}

/**
 * 제목·요약에서 대이란 OSINT 거점을 찾는다. 가장 긴 별칭이 이긴다.
 * region 항목은 텍스트 매칭에 쓰지 않는다(너무 넓다).
 */
export function resolveIranOsintPlaceText(text: string): IranOsintPlace | null {
  const blob = normalize(text);
  if (!blob) return null;
  let best: { place: IranOsintPlace; len: number } | null = null;
  for (const place of IRAN_OSINT_PLACES) {
    if (place.precision === "region" && place.group === "watch-anchor") continue;
    for (const alias of place.aliases) {
      if (!textHasAlias(blob, alias)) continue;
      const len = normalize(alias).length;
      if (!best || len > best.len) best = { place, len };
    }
  }
  return best?.place ?? null;
}

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export type IranOsintHit = {
  place: IranOsintPlace;
  km: number;
};

/** 좌표가 거점 감시 반경(또는 해역 경계 상자) 안에 드는지. 가까운 순으로 돌려준다 */
export function iranOsintPlacesAt(lat: number, lng: number): IranOsintHit[] {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  const hits: IranOsintHit[] = [];
  for (const place of IRAN_OSINT_PLACES) {
    if (place.precision === "region") {
      if (inIranOsintBbox(place, lat, lng)) {
        hits.push({ place, km: haversineKm(lat, lng, place.lat, place.lng) });
      }
      continue;
    }
    const km = haversineKm(lat, lng, place.lat, place.lng);
    if (km <= place.watchKm) hits.push({ place, km });
  }
  return hits.sort((a, b) => a.km - b.km);
}

export function nearestIranOsintPlace(lat: number, lng: number): IranOsintHit | null {
  const hits = iranOsintPlacesAt(lat, lng);
  if (hits.length > 0) return hits[0]!;
  let best: IranOsintHit | null = null;
  for (const place of IRAN_OSINT_PLACES) {
    if (place.precision === "region") continue;
    const km = haversineKm(lat, lng, place.lat, place.lng);
    if (!best || km < best.km) best = { place, km };
  }
  return best;
}
