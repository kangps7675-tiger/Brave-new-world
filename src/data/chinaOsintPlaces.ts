/**
 * 대중국 심층 OSINT 거점 사전 — 단일 진실 원천(SSOT).
 *
 * 전부 공개 자료에서 확인한 실제 좌표다. 비밀·비공개 정보는 없고, 공개 지도·백과 좌표·정부 공시만 쓴다.
 * 좌표 정밀도는 항목마다 `precision`·`precisionKm`에 적는다.
 *  - `exact`(1~3km): 시설·항만·발사장처럼 지도에서 바로 짚히는 곳
 *  - `site`(4~8km): 군집·단지 중심(사일로 벨트, 항만, 도시 구역)
 *  - `city`(10~25km): 도시·구역 중심까지만 확인한 곳(팹 소재 도시 등)
 *  - `region`: 성(省)·자치구 단위 감시(경계 상자)
 *
 * 이 파일은 순수 데이터·순수 함수만 둔다(React·네트워크 없음).
 */

export type ChinaOsintCategory =
  | "plarf-silo"
  | "space-launch"
  | "missile-base"
  | "theater-hq"
  | "naval-base"
  | "shipyard"
  | "airbase"
  | "taiwan-strait"
  | "reef"
  | "strait"
  | "gas-field"
  | "lac"
  | "energy-chokepoint"
  | "semiconductor"
  | "rare-earth"
  | "energy-infra"
  | "spr"
  | "overseas-base"
  | "watch-target"
  | "region";

export type ChinaOsintGroup =
  | "amphibious"
  | "rocket"
  | "maritime"
  | "lac"
  | "economic"
  | "energy"
  | "overseas"
  | "nuclear-test"
  | "cable";

export type ChinaOsintPrecision = "exact" | "site" | "city" | "region";

export type ChinaOsintPlace = {
  id: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  category: ChinaOsintCategory;
  group: ChinaOsintGroup;
  /** 교차감시 반경(km). 사건 좌표가 이 안에 들면 이 거점이 걸린다 */
  watchKm: number;
  precisionKm: number;
  precision: ChinaOsintPrecision;
  /** 성(省)·자치구 감시용 경계 상자 [서, 남, 동, 북] */
  bbox?: [number, number, number, number];
  /** 제목·요약 매칭용 (소문자) */
  aliases: string[];
  noteKo: string;
  noteEn: string;
};

export const CHINA_OSINT_GROUPS: readonly ChinaOsintGroup[] = [
  "amphibious",
  "rocket",
  "maritime",
  "lac",
  "economic",
  "energy",
  "overseas",
  "nuclear-test",
  "cable",
];

export const CHINA_OSINT_GROUP_LABEL: Record<ChinaOsintGroup, { ko: string; en: string }> = {
  amphibious: { ko: "대만해협·상륙·봉쇄", en: "Taiwan Strait / amphibious" },
  rocket: { ko: "로켓군·우주", en: "Rocket Force / space" },
  maritime: { ko: "남중국해·해상", en: "South China Sea / maritime" },
  lac: { ko: "서부 국경(LAC)", en: "Western LAC" },
  economic: { ko: "반도체·핵심광물", en: "Chips / critical minerals" },
  energy: { ko: "에너지·가스관·비축유", en: "Energy / pipelines / SPR" },
  overseas: { ko: "해외 군사 거점", en: "Overseas bases" },
  "nuclear-test": { ko: "핵실험장", en: "Nuclear test site" },
  cable: { ko: "해저 케이블", en: "Subsea cables" },
};

/**
 * 거점군별 「가능성」 문구. 직접 인과가 확인된 것이 아니라, 같은 자리·같은 때에 잡힌
 * 센서를 읽을 때 함께 놓는 맥락이다. 화면에는 항상 "직접 인과는 미확인"과 같이 나간다.
 */
export const CHINA_OSINT_CONTEXT: Record<ChinaOsintGroup, { ko: string; en: string }> = {
  amphibious: {
    ko: "해협 봉쇄·실탄 훈련·미사일 연소·회색지대 대치 가능성",
    en: "possible strait blockade, live-fire drill, missile burn or grey-zone standoff",
  },
  rocket: {
    ko: "미사일 연소 시험·발사 준비·로켓군 기동 가능성",
    en: "possible missile burn test, launch preparation or Rocket Force movement",
  },
  maritime: {
    ko: "암초·해역 봉쇄, 해경·밀리셔티아 대치, 항행 차단 가능성",
    en: "possible reef or maritime blockade, coast-guard or militia standoff, or shipping disruption",
  },
  lac: {
    ko: "국경(LAC) 대치·증원 이동 가능성",
    en: "possible Line of Actual Control standoff or reinforcement movement",
  },
  economic: {
    ko: "수출통제·공급망 충격·가격 변동 가능성",
    en: "possible export-control action, supply-chain shock or price move",
  },
  energy: {
    ko: "에너지 공급·봉쇄 리스크, 가스·원유 흐름 변화 가능성",
    en: "possible energy supply or blockade risk, change in gas or crude flows",
  },
  overseas: {
    ko: "해외 거점 전개·보급 활동·항만 접근 가능성",
    en: "possible overseas basing, resupply activity or port access",
  },
  "nuclear-test": {
    ko: "지하 핵실험·핵시설 활동 가능성(천층 지진과의 직접 인과는 미확인)",
    en: "possible underground nuclear test or nuclear-site activity (direct link to shallow quake unconfirmed)",
  },
  cable: {
    ko: "해저 케이블 절단·회색지대 사보타주 가능성",
    en: "possible subsea cable cut or grey-zone sabotage",
  },
};

const P = (p: ChinaOsintPlace): ChinaOsintPlace => p;

export const CHINA_OSINT_PLACES: ChinaOsintPlace[] = [
  /* ── 로켓군(PLARF) 사일로 3대 벨트 ──────────────────────────── */
  P({
    id: "cn-yumen-silo",
    nameKo: "위먼 사일로군",
    nameEn: "Yumen silo field",
    lat: 40.13,
    lng: 96.44,
    category: "plarf-silo",
    group: "rocket",
    watchKm: 80,
    precisionKm: 8,
    precision: "site",
    aliases: ["yumen", "위먼", "yumen silo", "위먼 사일로"],
    noteKo: "PLARF 확인 사일로군 중심 · 약 119기(위성 판독). 공식 확인이 아닙니다.",
    noteEn: "Center of the identified PLARF silo field, ~119 silos (imagery). Not officially confirmed.",
  }),
  P({
    id: "cn-hami-silo",
    nameKo: "하미 사일로군",
    nameEn: "Hami silo field",
    lat: 42.32,
    lng: 92.5,
    category: "plarf-silo",
    group: "rocket",
    watchKm: 80,
    precisionKm: 8,
    precision: "site",
    aliases: ["hami", "하미", "hami silo", "하미 사일로"],
    noteKo: "PLARF 확인 사일로군 중심 · 약 110기(위성 판독).",
    noteEn: "Center of the identified PLARF silo field, ~110 silos (imagery).",
  }),
  P({
    id: "cn-jilantai-silo",
    nameKo: "지란타이(항긴기) 사일로군",
    nameEn: "Jilantai (Hanggin Banner) silo field",
    lat: 40.12,
    lng: 108.12,
    category: "plarf-silo",
    group: "rocket",
    watchKm: 80,
    precisionKm: 8,
    precision: "site",
    aliases: ["jilantai", "지란타이", "hanggin", "항긴기", "hanggin banner", "지란타이 사일로"],
    noteKo: "PLARF 확인 사일로군 중심 · 약 83기(위성 판독). 내몽골 항긴기.",
    noteEn: "Center of the identified PLARF silo field, ~83 silos (imagery), Hanggin Banner, Inner Mongolia.",
  }),

  /* ── 우주 발사장 4곳 ───────────────────────────────────────── */
  P({
    id: "cn-jiuquan",
    nameKo: "주취안 위성발사센터",
    nameEn: "Jiuquan Satellite Launch Center",
    lat: 40.958,
    lng: 100.291,
    category: "space-launch",
    group: "rocket",
    watchKm: 60,
    precisionKm: 2,
    precision: "exact",
    aliases: ["jiuquan", "주취안", "주천", "jscl", "동펑", "dongfeng"],
    noteKo: "유인·극궤도 발사장. 고비사막.",
    noteEn: "Manned and polar-orbit launch site in the Gobi.",
  }),
  P({
    id: "cn-taiyuan",
    nameKo: "타이위안 위성발사센터",
    nameEn: "Taiyuan Satellite Launch Center",
    lat: 38.849,
    lng: 111.608,
    category: "space-launch",
    group: "rocket",
    watchKm: 60,
    precisionKm: 2,
    precision: "exact",
    aliases: ["taiyuan", "타이위안", "태원", "wuzhai", "우자이"],
    noteKo: "태양동기궤도·군사위성 발사장. 산시성 우자이.",
    noteEn: "Sun-synchronous and military satellite launches, Wuzhai, Shanxi.",
  }),
  P({
    id: "cn-xichang",
    nameKo: "시창 위성발사센터",
    nameEn: "Xichang Satellite Launch Center",
    lat: 28.246,
    lng: 102.027,
    category: "space-launch",
    group: "rocket",
    watchKm: 60,
    precisionKm: 2,
    precision: "exact",
    aliases: ["xichang", "시창", "서창", "beiguan"],
    noteKo: "정지궤도·달 탐사 발사장. 쓰촨성.",
    noteEn: "Geostationary and lunar launches, Sichuan.",
  }),
  P({
    id: "cn-wenchang",
    nameKo: "원창 우주발사장",
    nameEn: "Wenchang Space Launch Site",
    lat: 19.614,
    lng: 110.951,
    category: "space-launch",
    group: "rocket",
    watchKm: 60,
    precisionKm: 2,
    precision: "exact",
    aliases: ["wenchang", "원창", "문창", "하이난 발사장"],
    noteKo: "대형 로켓·우주정거장 화물 발사장. 하이난성.",
    noteEn: "Heavy-lift and space-station cargo launches, Hainan.",
  }),

  /* ── 미사일 기지 소재지(보도 기준 도시) ─────────────────────── */
  P({
    id: "cn-plarf-huaihua",
    nameKo: "화이화 (로켓군 기지 소재 도시)",
    nameEn: "Huaihua (PLARF base city)",
    lat: 27.57,
    lng: 110.002,
    category: "missile-base",
    group: "rocket",
    watchKm: 60,
    precisionKm: 12,
    precision: "city",
    aliases: ["huaihua", "화이화", "회화"],
    noteKo: "로켓군 기지 사령부가 있다고 알려진 후난성 도시. 도시 중심 좌표.",
    noteEn: "Hunan city reported to host a PLARF base headquarters. City-center coordinate.",
  }),
  P({
    id: "cn-plarf-kunming",
    nameKo: "쿤밍 (로켓군 기지 소재 도시)",
    nameEn: "Kunming (PLARF base city)",
    lat: 25.046,
    lng: 102.709,
    category: "missile-base",
    group: "rocket",
    watchKm: 60,
    precisionKm: 12,
    precision: "city",
    aliases: ["kunming", "쿤밍", "곤명"],
    noteKo: "로켓군 기지 사령부가 있다고 알려진 윈난성 도시. 도시 중심 좌표.",
    noteEn: "Yunnan city reported to host a PLARF base headquarters. City-center coordinate.",
  }),
  P({
    id: "cn-plarf-baoji",
    nameKo: "바오지 (로켓군 기지 소재 도시)",
    nameEn: "Baoji (PLARF base city)",
    lat: 34.363,
    lng: 107.238,
    category: "missile-base",
    group: "rocket",
    watchKm: 60,
    precisionKm: 12,
    precision: "city",
    aliases: ["baoji", "바오지", "보계"],
    noteKo: "로켓군 기지 사령부가 있다고 알려진 산시성 도시. 도시 중심 좌표.",
    noteEn: "Shaanxi city reported to host a PLARF base headquarters. City-center coordinate.",
  }),
  P({
    id: "cn-plarf-tonghua",
    nameKo: "퉁화 (로켓군 기지 소재 도시)",
    nameEn: "Tonghua (PLARF base city)",
    lat: 41.728,
    lng: 125.94,
    category: "missile-base",
    group: "rocket",
    watchKm: 60,
    precisionKm: 12,
    precision: "city",
    aliases: ["tonghua", "퉁화", "통화"],
    noteKo: "로켓군 기지 사령부가 있다고 알려진 지린성 도시. 도시 중심 좌표.",
    noteEn: "Jilin city reported to host a PLARF base headquarters. City-center coordinate.",
  }),

  /* ── 5대 전구 사령부 소재지 ─────────────────────────────────── */
  P({
    id: "cn-theater-east-nanjing",
    nameKo: "난징 (동부전구 사령부)",
    nameEn: "Nanjing (Eastern Theater Command HQ)",
    lat: 32.061,
    lng: 118.779,
    category: "theater-hq",
    group: "amphibious",
    watchKm: 40,
    precisionKm: 15,
    precision: "city",
    aliases: ["eastern theater command", "동부전구", "东部战区", "난징", "nanjing"],
    noteKo: "동부전구 사령부 소재지. 대만·동중국해 방면 주력.",
    noteEn: "Seat of the Eastern Theater Command, oriented toward Taiwan and the East China Sea.",
  }),
  P({
    id: "cn-theater-south-guangzhou",
    nameKo: "광저우 (남부전구 사령부)",
    nameEn: "Guangzhou (Southern Theater Command HQ)",
    lat: 23.13,
    lng: 113.26,
    category: "theater-hq",
    group: "maritime",
    watchKm: 40,
    precisionKm: 15,
    precision: "city",
    aliases: ["southern theater command", "남부전구", "南部战区", "광저우", "guangzhou"],
    noteKo: "남부전구 사령부 소재지. 남중국해·대만 방면 지원.",
    noteEn: "Seat of the Southern Theater Command, focused on the South China Sea and supporting Taiwan contingencies.",
  }),
  P({
    id: "cn-theater-north-shenyang",
    nameKo: "선양 (북부전구 사령부)",
    nameEn: "Shenyang (Northern Theater Command HQ)",
    lat: 41.803,
    lng: 123.428,
    category: "theater-hq",
    group: "amphibious",
    watchKm: 40,
    precisionKm: 15,
    precision: "city",
    aliases: ["northern theater command", "북부전구", "北部战区", "선양", "shenyang"],
    noteKo: "북부전구 사령부 소재지. 한반도·러시아·일본 방면.",
    noteEn: "Seat of the Northern Theater Command, covering the Korean Peninsula, Russia and Japan approaches.",
  }),
  P({
    id: "cn-theater-west-chengdu",
    nameKo: "청두 (서부전구 사령부)",
    nameEn: "Chengdu (Western Theater Command HQ)",
    lat: 30.66,
    lng: 104.063,
    category: "theater-hq",
    group: "lac",
    watchKm: 40,
    precisionKm: 15,
    precision: "city",
    aliases: ["western theater command", "서부전구", "西部战区", "청두", "chengdu"],
    noteKo: "서부전구 사령부 소재지. 인도 국경(LAC)·신장·티베트 방면.",
    noteEn: "Seat of the Western Theater Command, covering the India border (LAC), Xinjiang and Tibet.",
  }),
  P({
    id: "cn-theater-central-beijing",
    nameKo: "베이징 (중부전구 사령부·중앙군사위)",
    nameEn: "Beijing (Central Theater Command HQ / CMC)",
    lat: 39.907,
    lng: 116.398,
    category: "theater-hq",
    group: "amphibious",
    watchKm: 40,
    precisionKm: 15,
    precision: "city",
    aliases: ["central theater command", "중부전구", "中部战区", "베이징", "beijing", "중앙군사위"],
    noteKo: "중부전구와 중앙군사위가 있는 수도권. 전략예비.",
    noteEn: "Central Theater Command and the Central Military Commission, in the capital region.",
  }),

  /* ── 해군·조선소·공군 거점 ──────────────────────────────────── */
  P({
    id: "cn-jiangnan-shipyard",
    nameKo: "상하이 장싱다오(강남조선소)",
    nameEn: "Jiangnan Shipyard (Changxing Island, Shanghai)",
    lat: 31.354,
    lng: 121.737,
    category: "shipyard",
    group: "amphibious",
    watchKm: 30,
    precisionKm: 2,
    precision: "exact",
    aliases: ["jiangnan", "jiangnan shipyard", "강남조선소", "창싱다오", "changxing"],
    noteKo: "항공모함·대형 구축함 건조 거점. 상하이 창싱다오.",
    noteEn: "Aircraft-carrier and large destroyer yard on Changxing Island, Shanghai.",
  }),
  P({
    id: "cn-hudong-zhonghua",
    nameKo: "상하이 후둥중화조선소",
    nameEn: "Hudong-Zhonghua Shipbuilding (Shanghai)",
    lat: 31.277,
    lng: 121.569,
    category: "shipyard",
    group: "amphibious",
    watchKm: 30,
    precisionKm: 2,
    precision: "exact",
    aliases: ["hudong", "hudong-zhonghua", "후둥중화", "沪东中华", "후둥"],
    noteKo: "075·076형 대형 상륙함 건조 거점.",
    noteEn: "Builder of Type 075/076 large amphibious ships.",
  }),
  P({
    id: "cn-dalian-shipyard",
    nameKo: "다롄 조선소(항모 조선소)",
    nameEn: "Dalian Shipbuilding Industry (aircraft carrier yard)",
    lat: 38.941,
    lng: 121.609,
    category: "shipyard",
    group: "amphibious",
    watchKm: 30,
    precisionKm: 2,
    precision: "exact",
    aliases: ["dalian shipyard", "다롄", "대련", "dalian", "다롄 조선소"],
    noteKo: "중국 항공모함 개조·건조 거점. 랴오닝성 다롄.",
    noteEn: "Chinese aircraft carrier refit and construction yard, Dalian, Liaoning.",
  }),
  P({
    id: "cn-huludao",
    nameKo: "후루다오(핵잠수함 조선소)",
    nameEn: "Huludao (nuclear submarine yard)",
    lat: 40.711,
    lng: 120.837,
    category: "shipyard",
    group: "rocket",
    watchKm: 30,
    precisionKm: 4,
    precision: "site",
    aliases: ["huludao", "후루다오", "호로도"],
    noteKo: "핵추진 잠수함(SSBN·SSN) 건조 거점으로 알려진 랴오닝성 후루다오.",
    noteEn: "Liaoning yard reported as the builder of nuclear submarines (SSBN/SSN).",
  }),
  P({
    id: "cn-qingdao",
    nameKo: "칭다오(북해함대)",
    nameEn: "Qingdao (North Sea Fleet HQ)",
    lat: 36.067,
    lng: 120.383,
    category: "naval-base",
    group: "amphibious",
    watchKm: 30,
    precisionKm: 6,
    precision: "site",
    aliases: ["qingdao", "칭다오", "청도", "북해함대", "north sea fleet"],
    noteKo: "북해함대 사령부 소재지. 산둥성.",
    noteEn: "Seat of the PLAN North Sea Fleet, Shandong.",
  }),
  P({
    id: "cn-ningbo-zhoushan",
    nameKo: "닝보·저우산(동해함대)",
    nameEn: "Ningbo–Zhoushan (East Sea Fleet)",
    lat: 29.86,
    lng: 121.624,
    category: "naval-base",
    group: "amphibious",
    watchKm: 40,
    precisionKm: 8,
    precision: "site",
    aliases: ["ningbo", "zhoushan", "닝보", "저우산", "舟山", "동해함대", "east sea fleet"],
    noteKo: "동해함대 사령부(닝보)와 주요 군항(저우산). 저장성.",
    noteEn: "East Sea Fleet headquarters (Ningbo) and major naval base (Zhoushan), Zhejiang.",
  }),
  P({
    id: "cn-zhanjiang",
    nameKo: "잔장(남해함대)",
    nameEn: "Zhanjiang (South Sea Fleet HQ)",
    lat: 21.27,
    lng: 110.358,
    category: "naval-base",
    group: "maritime",
    watchKm: 30,
    precisionKm: 6,
    precision: "site",
    aliases: ["zhanjiang", "잔장", "담강", "남해함대", "south sea fleet"],
    noteKo: "남해함대 사령부 소재지. 광둥성.",
    noteEn: "Seat of the PLAN South Sea Fleet, Guangdong.",
  }),
  P({
    id: "cn-sanya-yulin",
    nameKo: "싼야 위린(핵잠 기지)",
    nameEn: "Sanya Yulin (SSBN base)",
    lat: 18.225,
    lng: 109.529,
    category: "naval-base",
    group: "maritime",
    watchKm: 30,
    precisionKm: 2,
    precision: "exact",
    aliases: ["yulin", "sanya", "위린", "싼야", "三亚", "榆林", "유린"],
    noteKo: "전략핵잠수함(SSBN) 기지로 알려진 하이난성 싼야 위린.",
    noteEn: "Hainan's Yulin base, reported home of the PLAN SSBN force.",
  }),
  P({
    id: "cn-fuzhou-changle-airbase",
    nameKo: "푸저우 창러 공군기지",
    nameEn: "Fuzhou Changle air base",
    lat: 25.935,
    lng: 119.663,
    category: "airbase",
    group: "amphibious",
    watchKm: 30,
    precisionKm: 3,
    precision: "exact",
    aliases: ["fuzhou", "푸저우", "복주", "창러", "changle"],
    noteKo: "대만해협 서안 전선 공군기지(국제공항 겸용). 푸젠성.",
    noteEn: "Front-line air base facing the Taiwan Strait (dual-use with the airport), Fujian.",
  }),
  P({
    id: "cn-xiamen-xiangan-airbase",
    nameKo: "샤먼 샹안 공군·공항 거점",
    nameEn: "Xiamen Xiang'an air base / airport",
    lat: 24.554,
    lng: 118.353,
    category: "airbase",
    group: "amphibious",
    watchKm: 30,
    precisionKm: 3,
    precision: "exact",
    aliases: ["xiamen", "샤먼", "하문", "샹안", "xiang'an"],
    noteKo: "진먼 맞은편 푸젠성 샤먼의 공항·군사 거점.",
    noteEn: "Fujian air/airport node at Xiamen, directly opposite Kinmen.",
  }),

  /* ── 대만해협·동중국해 ──────────────────────────────────────── */
  P({
    id: "cn-fuzhou",
    nameKo: "푸저우",
    nameEn: "Fuzhou",
    lat: 26.074,
    lng: 119.296,
    category: "taiwan-strait",
    group: "amphibious",
    watchKm: 45,
    precisionKm: 12,
    precision: "city",
    aliases: ["fuzhou", "푸저우", "복주", "福州"],
    noteKo: "대만해협 서안 북단. 동부전구 육군 73집단군 주둔.",
    noteEn: "Northern gate of the Taiwan Strait's western shore; 73rd Group Army area.",
  }),
  P({
    id: "cn-xiamen",
    nameKo: "샤먼",
    nameEn: "Xiamen",
    lat: 24.48,
    lng: 118.089,
    category: "taiwan-strait",
    group: "amphibious",
    watchKm: 45,
    precisionKm: 10,
    precision: "city",
    aliases: ["xiamen", "샤먼", "하문", "厦门"],
    noteKo: "진먼 바로 맞은편. 73집단군 상륙 축.",
    noteEn: "Directly opposite Kinmen; 73rd Group Army amphibious axis.",
  }),
  P({
    id: "cn-pingtan",
    nameKo: "핑탄섬",
    nameEn: "Pingtan Island",
    lat: 25.547,
    lng: 119.777,
    category: "taiwan-strait",
    group: "amphibious",
    watchKm: 45,
    precisionKm: 6,
    precision: "site",
    aliases: ["pingtan", "핑탄", "평담", "平潭", "하이탄"],
    noteKo: "푸젠 본토에서 가장 가까운 대만 방면 섬. 실탄훈련 공시 빈발.",
    noteEn: "Island closest to Taiwan on the Fujian side; frequent live-fire notices.",
  }),
  P({
    id: "cn-zhangzhou",
    nameKo: "장저우",
    nameEn: "Zhangzhou",
    lat: 24.513,
    lng: 117.647,
    category: "taiwan-strait",
    group: "amphibious",
    watchKm: 45,
    precisionKm: 12,
    precision: "city",
    aliases: ["zhangzhou", "장저우", "漳州"],
    noteKo: "푸젠 남부. 동부전구 73집단군 예하.",
    noteEn: "Southern Fujian, under the Eastern Theater Command's 73rd Group Army.",
  }),
  P({
    id: "cn-shantou",
    nameKo: "산터우",
    nameEn: "Shantou",
    lat: 23.354,
    lng: 116.682,
    category: "taiwan-strait",
    group: "amphibious",
    watchKm: 45,
    precisionKm: 12,
    precision: "city",
    aliases: ["shantou", "산터우", "산두", "汕头", "swatow"],
    noteKo: "광둥 동부 해안. 대만 남서 방면 접근로.",
    noteEn: "Eastern Guangdong coast facing southwestern Taiwan approaches.",
  }),
  P({
    id: "cn-miyako-strait",
    nameKo: "미야코 해협",
    nameEn: "Miyako Strait",
    lat: 25.383,
    lng: 126.417,
    category: "strait",
    group: "maritime",
    watchKm: 90,
    precisionKm: 55,
    precision: "site",
    aliases: ["miyako strait", "미야코 해협", "宮古海峡", "미야코"],
    noteKo: "동중국해와 태평양을 잇는 해협. 중국·러시아 함정 통과 공시 빈발.",
    noteEn: "Choke point between the East China Sea and the Pacific; frequent Chinese and Russian transits.",
  }),
  P({
    id: "cn-bashi-channel",
    nameKo: "바시 해협",
    nameEn: "Bashi Channel",
    lat: 21.417,
    lng: 121.5,
    category: "strait",
    group: "maritime",
    watchKm: 90,
    precisionKm: 60,
    precision: "site",
    aliases: ["bashi", "바시 해협", "巴士海峡", "바시"],
    noteKo: "대만 남부와 루손을 잇는 해협. 서태평양 출입로.",
    noteEn: "Strait between southern Taiwan and Luzon, a gateway to the Western Pacific.",
  }),
  P({
    id: "cn-osumi-strait",
    nameKo: "오스미 해협",
    nameEn: "Osumi Strait",
    lat: 30.9,
    lng: 130.7,
    category: "strait",
    group: "maritime",
    watchKm: 70,
    precisionKm: 40,
    precision: "site",
    aliases: ["osumi strait", "오스미 해협", "大隅海峡", "오스미"],
    noteKo: "규슈 남단 해협. 중국 해군 함정의 태평양 진출 통로.",
    noteEn: "Strait south of Kyushu, a PLAN gateway into the Pacific.",
  }),
  P({
    id: "cn-chunxiao-gas",
    nameKo: "춘샤오 가스전 (동중국해)",
    nameEn: "Chunxiao gas field (East China Sea)",
    lat: 26.7,
    lng: 125.0,
    category: "gas-field",
    group: "energy",
    watchKm: 70,
    precisionKm: 30,
    precision: "site",
    aliases: ["chunxiao", "춘샤오", "春晓", "시라카바", "shirakaba"],
    noteKo: "동중국해 가스전(일본명 시라카바). 중·일 EEZ 경계 분쟁 해역.",
    noteEn: "East China Sea gas field (Shirakaba in Japanese) in the contested China–Japan EEZ boundary area.",
  }),

  /* ── 남중국해 암초 ─────────────────────────────────────────── */
  P({
    id: "cn-woody-island",
    nameKo: "우디섬(융싱다오)",
    nameEn: "Woody Island (Yongxing Island)",
    lat: 16.834,
    lng: 112.337,
    category: "reef",
    group: "maritime",
    watchKm: 60,
    precisionKm: 2,
    precision: "exact",
    aliases: ["woody island", "yongxing", "우디", "융싱", "영흥도", "永兴岛"],
    noteKo: "서사군도(파라셀) 최대 거점. 활주로·항만·미사일 진지.",
    noteEn: "Largest PRC outpost in the Paracels, with runway, port and missile sites.",
  }),
  P({
    id: "cn-fiery-cross",
    nameKo: "피어리크로스 암초",
    nameEn: "Fiery Cross Reef",
    lat: 9.549,
    lng: 112.889,
    category: "reef",
    group: "maritime",
    watchKm: 60,
    precisionKm: 2,
    precision: "exact",
    aliases: ["fiery cross", "피어리크로스", "영서초", "화양초", "永暑礁"],
    noteKo: "스프래틀리 군사기지(활주로·항만). 남사군도.",
    noteEn: "Spratly military base with runway and port, in the southern Spratlys.",
  }),
  P({
    id: "cn-mischief-reef",
    nameKo: "미스치프 암초",
    nameEn: "Mischief Reef",
    lat: 9.917,
    lng: 115.533,
    category: "reef",
    group: "maritime",
    watchKm: 60,
    precisionKm: 2,
    precision: "exact",
    aliases: ["mischief", "미스치프", "메이지", "美济礁"],
    noteKo: "스프래틀리 기지. 필리핀 EEZ 내로 판단되는 해역.",
    noteEn: "Spratly outpost in waters judged to lie within the Philippine EEZ.",
  }),
  P({
    id: "cn-subi-reef",
    nameKo: "수비 암초",
    nameEn: "Subi Reef",
    lat: 10.913,
    lng: 114.062,
    category: "reef",
    group: "maritime",
    watchKm: 60,
    precisionKm: 2,
    precision: "exact",
    aliases: ["subi", "수비", "주비", "渚碧礁"],
    noteKo: "스프래틀리 기지(활주로). 티투섬과 가까운 대치 축.",
    noteEn: "Spratly base with runway, part of the standoff axis near Thitu Island.",
  }),
  P({
    id: "cn-scarborough",
    nameKo: "스카버러 암초",
    nameEn: "Scarborough Shoal",
    lat: 15.183,
    lng: 117.767,
    category: "reef",
    group: "maritime",
    watchKm: 60,
    precisionKm: 2,
    precision: "exact",
    aliases: ["scarborough", "스카버러", "황옌다오", "黄岩岛", "panatag"],
    noteKo: "중국 해경 봉쇄·물대포 대치가 반복되는 암초.",
    noteEn: "Shoal where Chinese coast-guard blockades and water-cannon confrontations recur.",
  }),
  P({
    id: "cn-second-thomas",
    nameKo: "세컨드 토마스 암초",
    nameEn: "Second Thomas Shoal",
    lat: 9.733,
    lng: 115.867,
    category: "reef",
    group: "maritime",
    watchKm: 60,
    precisionKm: 2,
    precision: "exact",
    aliases: ["second thomas", "세컨드 토마스", "아융인", "ayungin", "仁爱礁"],
    noteKo: "필리핀 보급선 차단·충돌 대치의 최전선(BRP 시에라 마드레).",
    noteEn: "Front line of Philippine resupply blockades and collisions (BRP Sierra Madre).",
  }),

  /* ── 서부 국경(LAC) · 에너지·수송 초크포인트 ─────────────────── */
  P({
    id: "cn-ladakh-pangong",
    nameKo: "라다크·판공호",
    nameEn: "Ladakh / Pangong Tso",
    lat: 33.718,
    lng: 78.897,
    category: "lac",
    group: "lac",
    watchKm: 80,
    precisionKm: 20,
    precision: "site",
    aliases: ["ladakh", "pangong", "라다크", "판공호", "班公湖", "galwan"],
    noteKo: "중·인 국경(LAC) 대치 해역. 판공호.",
    noteEn: "Pangong Tso on the China–India Line of Actual Control.",
  }),
  P({
    id: "cn-galwan",
    nameKo: "갈완 계곡",
    nameEn: "Galwan Valley",
    lat: 34.749,
    lng: 78.166,
    category: "lac",
    group: "lac",
    watchKm: 50,
    precisionKm: 8,
    precision: "site",
    aliases: ["galwan", "갈완", "加勒万"],
    noteKo: "2020년 충돌 지점. 라다크 동부 LAC.",
    noteEn: "Site of the 2020 clash on the eastern Ladakh LAC.",
  }),
  P({
    id: "cn-shigatse-airbase",
    nameKo: "르카쩌(시가체) 공군기지",
    nameEn: "Shigatse (Rikaze) airbase",
    lat: 29.352,
    lng: 89.307,
    category: "airbase",
    group: "lac",
    watchKm: 60,
    precisionKm: 2,
    precision: "exact",
    aliases: ["shigatse", "rikaze", "르카쩌", "시가체", "日喀则"],
    noteKo: "티베트 서부 공군기지(시가체 평화공항). LAC 방면 전진 거점.",
    noteEn: "Tibetan air base at Shigatse (Peace Airport), a forward node toward the LAC.",
  }),
  P({
    id: "cn-kyaukpyu",
    nameKo: "짜욱퓨 (미얀마-윈난 가스관)",
    nameEn: "Kyaukpyu (Myanmar–Yunnan pipeline)",
    lat: 19.425,
    lng: 93.532,
    category: "energy-chokepoint",
    group: "energy",
    watchKm: 70,
    precisionKm: 4,
    precision: "site",
    aliases: ["kyaukpyu", "짜욱퓨", "교표", "皎漂"],
    noteKo: "미얀마-중국 가스·원유관의 인도양 기점. 말라카 우회로.",
    noteEn: "Indian Ocean terminus of the Myanmar–China gas and oil pipelines, bypassing Malacca.",
  }),
  P({
    id: "cn-kashgar",
    nameKo: "카슈가르 (중국-파키스탄 경제회랑)",
    nameEn: "Kashgar (CPEC)",
    lat: 39.468,
    lng: 75.994,
    category: "energy-chokepoint",
    group: "energy",
    watchKm: 70,
    precisionKm: 12,
    precision: "city",
    aliases: ["kashgar", "카슈가르", "카스", "喀什", "cpec"],
    noteKo: "CPEC 육로 관문. 중국-파키스탄 경제회랑의 신장 측 기점.",
    noteEn: "Xinjiang gateway of the China–Pakistan Economic Corridor.",
  }),

  /* ── 반도체 팹 ─────────────────────────────────────────────── */
  P({
    id: "cn-smic-shanghai",
    nameKo: "SMIC 상하이(장장)",
    nameEn: "SMIC Shanghai (Zhangjiang)",
    lat: 31.208,
    lng: 121.61,
    category: "semiconductor",
    group: "economic",
    watchKm: 15,
    precisionKm: 3,
    precision: "site",
    aliases: ["smic", "중심국제", "中芯国际", "장장", "zhangjiang", "상하이 팹"],
    noteKo: "중국 최대 파운드리 SMIC 본사·주력 팹. 장장하이테크파크 중심 좌표.",
    noteEn: "Headquarters and main fabs of SMIC, China's largest foundry (Zhangjiang Hi-Tech Park center).",
  }),
  P({
    id: "cn-smic-beijing",
    nameKo: "SMIC 베이징",
    nameEn: "SMIC Beijing",
    lat: 39.795,
    lng: 116.507,
    category: "semiconductor",
    group: "economic",
    watchKm: 15,
    precisionKm: 6,
    precision: "city",
    aliases: ["smic 베이징", "smic beijing", "베이징 파운드리", "北京经济技术开发区"],
    noteKo: "SMIC 베이징 팹 소재지(베이징경제기술개발구 중심 좌표).",
    noteEn: "SMIC Beijing fab site (Beijing Economic-Technological Development Area center).",
  }),
  P({
    id: "cn-smic-shenzhen",
    nameKo: "SMIC 선전",
    nameEn: "SMIC Shenzhen",
    lat: 22.547,
    lng: 114.054,
    category: "semiconductor",
    group: "economic",
    watchKm: 15,
    precisionKm: 10,
    precision: "city",
    aliases: ["smic 선전", "smic shenzhen", "선전 팹", "심천"],
    noteKo: "SMIC 선전 팹 소재지(선전시 중심 좌표).",
    noteEn: "SMIC Shenzhen fab site (Shenzhen city-center coordinate).",
  }),
  P({
    id: "cn-ymtc-wuhan",
    nameKo: "YMTC 우한(창장저장)",
    nameEn: "YMTC Wuhan (Yangtze Memory)",
    lat: 30.595,
    lng: 114.298,
    category: "semiconductor",
    group: "economic",
    watchKm: 15,
    precisionKm: 10,
    precision: "city",
    aliases: ["ymtc", "yangtze memory", "창장저장", "长江存储", "우한", "wuhan"],
    noteKo: "낸드 플래시 YMTC 소재지(우한시 중심 좌표).",
    noteEn: "NAND flash maker YMTC (Wuhan city-center coordinate).",
  }),
  P({
    id: "cn-cxmt-hefei",
    nameKo: "CXMT 허페이(창신저장)",
    nameEn: "CXMT Hefei (ChangXin Memory)",
    lat: 31.821,
    lng: 117.227,
    category: "semiconductor",
    group: "economic",
    watchKm: 15,
    precisionKm: 10,
    precision: "city",
    aliases: ["cxmt", "changxin", "창신저장", "长鑫存储", "허페이", "hefei"],
    noteKo: "D램 CXMT 소재지(허페이시 중심 좌표).",
    noteEn: "DRAM maker CXMT (Hefei city-center coordinate).",
  }),

  /* ── 희토류·핵심광물 ───────────────────────────────────────── */
  P({
    id: "cn-baotou-rare-earth",
    nameKo: "바오터우 희토류",
    nameEn: "Baotou rare earth",
    lat: 40.621,
    lng: 109.953,
    category: "rare-earth",
    group: "economic",
    watchKm: 40,
    precisionKm: 12,
    precision: "city",
    aliases: ["baotou", "바오터우", "백두", "包头", "바이윈어보", "bayunobo", "바오강"],
    noteKo: "내몽골 바이윈어보 광산·바오강 희토류 제련 거점.",
    noteEn: "Inner Mongolia rare-earth mining (Bayan Obo) and Baogang refining hub.",
  }),
  P({
    id: "cn-ganzhou-rare-earth",
    nameKo: "간저우 중희토류",
    nameEn: "Ganzhou heavy rare earth",
    lat: 25.831,
    lng: 114.933,
    category: "rare-earth",
    group: "economic",
    watchKm: 40,
    precisionKm: 12,
    precision: "city",
    aliases: ["ganzhou", "간저우", "감주", "赣州", "장시 희토류"],
    noteKo: "장시성 중희토류(디스프로슘·터븀) 채굴·분리 거점.",
    noteEn: "Jiangxi hub for heavy rare-earth (dysprosium, terbium) mining and separation.",
  }),
  P({
    id: "cn-sichuan-lithium",
    nameKo: "쓰촨 리튬 벨트",
    nameEn: "Sichuan lithium belt",
    lat: 30.05,
    lng: 101.962,
    category: "rare-earth",
    group: "economic",
    watchKm: 120,
    precisionKm: 60,
    precision: "site",
    aliases: ["sichuan lithium", "쓰촨 리튬", "가쯔", "garze", "kangding", "리탕", "litang", "자지카"],
    noteKo: "쓰촨 간쯔·캉딩 일대 리튬 광 belt(자지카 등). 좌표는 간쯔주 중심.",
    noteEn: "Sichuan lithium belt around Garzê/Kangding (Jiajika etc.). Coordinate is the prefecture center.",
  }),

  /* ── 에너지 가스관·전략비축유 ───────────────────────────────── */
  P({
    id: "cn-heihe-gas",
    nameKo: "헤이허 (시베리아의 힘 가스관)",
    nameEn: "Heihe (Power of Siberia pipeline)",
    lat: 50.24,
    lng: 127.521,
    category: "energy-infra",
    group: "energy",
    watchKm: 50,
    precisionKm: 10,
    precision: "city",
    aliases: ["heihe", "헤이허", "흑하", "黑河", "power of siberia", "시베리아의 힘"],
    noteKo: "러시아-중국 가스관(시베리아의 힘) 중국 측 입수점. 헤이룽장성.",
    noteEn: "Chinese entry point of the Russia–China Power of Siberia gas pipeline, Heilongjiang.",
  }),
  P({
    id: "cn-horgos-gas",
    nameKo: "호르고스 (중앙아 가스관)",
    nameEn: "Horgos (Central Asia gas pipeline)",
    lat: 44.213,
    lng: 80.41,
    category: "energy-infra",
    group: "energy",
    watchKm: 50,
    precisionKm: 8,
    precision: "site",
    aliases: ["horgos", "khorgos", "호르고스", "훠얼궈스", "霍尔果斯"],
    noteKo: "투르크메니스탄·중앙아 가스관 중국 측 입수점. 신장 자치구.",
    noteEn: "Chinese entry point of the Central Asia (Turkmenistan) gas pipeline, Xinjiang.",
  }),
  P({
    id: "cn-dalian-spr",
    nameKo: "다롄 전략비축유",
    nameEn: "Dalian strategic petroleum reserve",
    lat: 38.933,
    lng: 121.65,
    category: "spr",
    group: "energy",
    watchKm: 40,
    precisionKm: 6,
    precision: "site",
    aliases: ["dalian spr", "다롄 비축유", "다롄 spr", "大连原油"],
    noteKo: "다롄항 일대 국가전략비축유(SPR) 기지.",
    noteEn: "National strategic petroleum reserve site at Dalian port.",
  }),
  P({
    id: "cn-qingdao-spr",
    nameKo: "칭다오 전략비축유",
    nameEn: "Qingdao strategic petroleum reserve",
    lat: 36.083,
    lng: 120.317,
    category: "spr",
    group: "energy",
    watchKm: 40,
    precisionKm: 6,
    precision: "site",
    aliases: ["qingdao spr", "칭다오 비축유", "칭다오 spr", "青岛原油"],
    noteKo: "칭다오항 일대 전략비축유(SPR) 기지.",
    noteEn: "Strategic petroleum reserve site at Qingdao port.",
  }),
  P({
    id: "cn-ningbo-spr",
    nameKo: "닝보·저우산 전략비축유",
    nameEn: "Ningbo–Zhoushan strategic petroleum reserve",
    lat: 29.933,
    lng: 121.833,
    category: "spr",
    group: "energy",
    watchKm: 40,
    precisionKm: 6,
    precision: "site",
    aliases: ["ningbo spr", "zhoushan spr", "닝보 비축유", "저우산 비축유", "舟山原油"],
    noteKo: "닝보-저우산항 전략비축유(SPR)·원유 저장 기지.",
    noteEn: "Strategic petroleum reserve and crude storage at Ningbo–Zhoushan port.",
  }),

  /* ── 해외 군사·전략 항만('진주목걸이') ───────────────────────── */
  P({
    id: "cn-overseas-djibouti",
    nameKo: "지부티 PLA 해군기지",
    nameEn: "Djibouti PLA support base",
    lat: 11.587,
    lng: 43.061,
    category: "overseas-base",
    group: "overseas",
    watchKm: 40,
    precisionKm: 2,
    precision: "exact",
    aliases: ["djibouti", "지부티", "도라레", "doraleh", "吉布提"],
    noteKo: "중국 인민해방군 첫 상설 해외기지. 도라레항.",
    noteEn: "The PLA's first permanent overseas base, at Doraleh.",
  }),
  P({
    id: "cn-overseas-ream",
    nameKo: "캄보디아 림 해군기지",
    nameEn: "Ream Naval Base (Cambodia)",
    lat: 10.507,
    lng: 103.612,
    category: "overseas-base",
    group: "overseas",
    watchKm: 40,
    precisionKm: 2,
    precision: "exact",
    aliases: ["ream", "림", "시아누크빌", "sihanoukville", "云壤", "柬埔寨"],
    noteKo: "캄보디아 시아누크빌 림 해군기지. 중국 측 접근·사용 확대가 보도되는 거점.",
    noteEn: "Ream naval base at Sihanoukville, Cambodia, reported to see expanded Chinese access.",
  }),
  P({
    id: "cn-overseas-gwadar",
    nameKo: "파키스탄 과다르",
    nameEn: "Gwadar (Pakistan)",
    lat: 25.111,
    lng: 62.34,
    category: "overseas-base",
    group: "overseas",
    watchKm: 40,
    precisionKm: 3,
    precision: "exact",
    aliases: ["gwadar", "과다르", "瓜达尔", "과다르항"],
    noteKo: "파키스탄 과다르항. CPEC·인도양 거점.",
    noteEn: "Gwadar port, Pakistan: CPEC and Indian Ocean node.",
  }),
  P({
    id: "cn-overseas-hambantota",
    nameKo: "스리랑카 함반토타",
    nameEn: "Hambantota (Sri Lanka)",
    lat: 6.119,
    lng: 81.108,
    category: "overseas-base",
    group: "overseas",
    watchKm: 40,
    precisionKm: 3,
    precision: "exact",
    aliases: ["hambantota", "함반토타", "汉班托塔", "항반토타"],
    noteKo: "중국이 99년 임차한 스리랑카 함반토타항.",
    noteEn: "Hambantota port, Sri Lanka, leased to a Chinese firm for 99 years.",
  }),
  P({
    id: "cn-overseas-chancay",
    nameKo: "페루 찬카이항",
    nameEn: "Chancay Port (Peru)",
    lat: -11.593,
    lng: -77.277,
    category: "overseas-base",
    group: "overseas",
    watchKm: 40,
    precisionKm: 3,
    precision: "exact",
    aliases: ["chancay", "찬카이", "钱凯", "페루 찬카이"],
    noteKo: "중국 자본으로 건설한 페루 찬카이항. 남미 태평양 관문.",
    noteEn: "Chinese-financed Chancay port in Peru, a gateway on South America's Pacific coast.",
  }),

  /* ── 대만 에너지·케이블·핵실험장 감시 대상 ────────────────────── */
  P({
    id: "tw-taichung-lng",
    nameKo: "타이중 LNG 터미널",
    nameEn: "Taichung LNG terminal",
    lat: 24.295,
    lng: 120.491,
    category: "watch-target",
    group: "energy",
    watchKm: 45,
    precisionKm: 4,
    precision: "site",
    aliases: ["taichung lng", "타이중 lng", "타이중 터미널", "台中液化天然气", "taichung terminal"],
    noteKo: "타이중항 LNG 인수·발전 거점. 주변 AIS 선박·입항 이상 감시(대만 에너지 봉쇄 전조).",
    noteEn: "Taichung port LNG terminal; watch nearby AIS and berthing anomalies as an energy-blockade precursor.",
  }),
  P({
    id: "tw-yongan-lng",
    nameKo: "융안 LNG 터미널",
    nameEn: "Yongan LNG terminal (Kaohsiung)",
    lat: 22.823,
    lng: 120.227,
    category: "watch-target",
    group: "energy",
    watchKm: 45,
    precisionKm: 4,
    precision: "site",
    aliases: ["yongan lng", "융안 lng", "융안", "永安液化天然气", "kaohsiung lng"],
    noteKo: "가오슝 융안 LNG 터미널. 주변 AIS 선박·입항 이상 감시.",
    noteEn: "Yongan LNG terminal at Kaohsiung; watch nearby AIS and berthing anomalies.",
  }),
  P({
    id: "tw-matsu-cable",
    nameKo: "마쭈 해저 인터넷 케이블 구간",
    nameEn: "Matsu subsea internet cable zone",
    lat: 26.151,
    lng: 119.927,
    category: "watch-target",
    group: "cable",
    watchKm: 50,
    precisionKm: 12,
    precision: "site",
    aliases: ["matsu", "마쭈", "馬祖", "马祖", "마주", "matsu cable"],
    noteKo: "마쭈 해저 인터넷 케이블 구간. 저속 선회 선박·케이블 단절 보도 감시.",
    noteEn: "Matsu subsea internet-cable zone; watch loitering vessels and cable-cut reports.",
  }),
  P({
    id: "tw-kinmen-cable",
    nameKo: "진먼 해저 인터넷 케이블 구간",
    nameEn: "Kinmen subsea internet cable zone",
    lat: 24.44,
    lng: 118.33,
    category: "watch-target",
    group: "cable",
    watchKm: 50,
    precisionKm: 10,
    precision: "site",
    aliases: ["kinmen", "진먼", "金门", "金門", "금문", "kinmen cable"],
    noteKo: "진먼 해저 인터넷 케이블 구간. 저속 선회 선박·케이블 단절 보도 감시.",
    noteEn: "Kinmen subsea internet-cable zone; watch loitering vessels and cable-cut reports.",
  }),
  P({
    id: "cn-lop-nur",
    nameKo: "로프누르 (핵실험장)",
    nameEn: "Lop Nur (nuclear test site)",
    lat: 40.167,
    lng: 90.583,
    category: "watch-target",
    group: "nuclear-test",
    watchKm: 120,
    precisionKm: 40,
    precision: "site",
    aliases: ["lop nur", "로프누르", "罗布泊", "마란", "malan", "신장 핵실험장"],
    noteKo: "신장 로프누르 핵실험장 일대. 얕은 깊이 지진 포착 시 교차 맥락으로만 쓴다(직접 인과 미확인).",
    noteEn: "Lop Nur nuclear test site area in Xinjiang; used only as context for shallow quakes (direct link unconfirmed).",
  }),

  /* ── 성(省) 단위 감시 구역 ──────────────────────────────────── */
  P({
    id: "cn-region-fujian",
    nameKo: "푸젠성",
    nameEn: "Fujian province",
    lat: 25.9,
    lng: 118.3,
    category: "region",
    group: "amphibious",
    watchKm: 0,
    precisionKm: 0,
    precision: "region",
    bbox: [115.8, 23.5, 120.7, 28.4],
    aliases: ["fujian", "푸젠", "복건", "福建"],
    noteKo: "대만해협 서안 전역(성 경계 상자). BGP·전력 장애·정찰기 연동 감시.",
    noteEn: "Fujian province bounding box (Taiwan Strait western shore) for outages and ISR activity.",
  }),
  P({
    id: "cn-region-guangdong",
    nameKo: "광둥성",
    nameEn: "Guangdong province",
    lat: 23.4,
    lng: 113.5,
    category: "region",
    group: "maritime",
    watchKm: 0,
    precisionKm: 0,
    precision: "region",
    bbox: [109.6, 20.2, 117.3, 25.5],
    aliases: ["guangdong", "광둥", "广东"],
    noteKo: "남부전구·남중국해 북부 연안(성 경계 상자).",
    noteEn: "Guangdong province bounding box (Southern Theater Command, northern SCS coast).",
  }),
  P({
    id: "cn-region-bohai",
    nameKo: "보하이 해역(발해)",
    nameEn: "Bohai Sea",
    lat: 38.8,
    lng: 120.0,
    category: "region",
    group: "amphibious",
    watchKm: 0,
    precisionKm: 0,
    precision: "region",
    bbox: [117.5, 37.0, 122.6, 41.0],
    aliases: ["bohai", "보하이", "발해", "渤海", "보하이만"],
    noteKo: "보하이 해역(경계 상자). 대형 민간 카페리·Ro-Ro선 집결 감시(상륙 예비선단).",
    noteEn: "Bohai Sea bounding box for watching large civilian ferry and Ro-Ro concentrations (amphibious sealift reserve).",
  }),
  P({
    id: "cn-region-xinjiang",
    nameKo: "신장 자치구",
    nameEn: "Xinjiang",
    lat: 41.0,
    lng: 85.0,
    category: "region",
    group: "rocket",
    watchKm: 0,
    precisionKm: 0,
    precision: "region",
    bbox: [73.5, 34.4, 96.4, 49.2],
    aliases: ["xinjiang", "신장", "新疆", "위구르"],
    noteKo: "신장 자치구(경계 상자). 사일로 벨트·핵실험장·BGP/전력 감시.",
    noteEn: "Xinjiang bounding box for silo fields, the test site and outage monitoring.",
  }),
];

const PLACE_BY_ID = new Map(CHINA_OSINT_PLACES.map((p) => [p.id, p]));

export function chinaOsintPlaceById(id: string): ChinaOsintPlace | undefined {
  return PLACE_BY_ID.get(id);
}

export function chinaOsintPlacesByGroup(group: ChinaOsintGroup): ChinaOsintPlace[] {
  return CHINA_OSINT_PLACES.filter((p) => p.group === group);
}

export function chinaOsintPlacesByCategory(category: ChinaOsintCategory): ChinaOsintPlace[] {
  return CHINA_OSINT_PLACES.filter((p) => p.category === category);
}

/** 경계 상자 안인지. 상자가 없으면 false */
export function inChinaOsintBbox(place: ChinaOsintPlace, lat: number, lng: number): boolean {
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
  // 짧은 라틴 약어(smic 등)는 단어 경계로 본다
  if (/^[a-z0-9]+$/.test(a)) {
    return new RegExp(`(^|[^a-z0-9])${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(blob);
  }
  return blob.includes(a);
}

/**
 * 제목·요약에서 대중국 OSINT 거점을 찾는다. 가장 긴 별칭이 이긴다.
 * region 항목은 텍스트 매칭에 쓰지 않는다(너무 넓다).
 */
export function resolveChinaOsintPlaceText(text: string): ChinaOsintPlace | null {
  const blob = normalize(text);
  if (!blob) return null;
  let best: { place: ChinaOsintPlace; len: number } | null = null;
  for (const place of CHINA_OSINT_PLACES) {
    if (place.precision === "region") continue;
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

export type ChinaOsintHit = {
  place: ChinaOsintPlace;
  km: number;
};

/** 좌표가 거점 감시 반경(또는 성 경계 상자) 안에 드는지. 가까운 순으로 돌려준다 */
export function chinaOsintPlacesAt(lat: number, lng: number): ChinaOsintHit[] {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  const hits: ChinaOsintHit[] = [];
  for (const place of CHINA_OSINT_PLACES) {
    if (place.precision === "region") {
      if (inChinaOsintBbox(place, lat, lng)) {
        hits.push({ place, km: haversineKm(lat, lng, place.lat, place.lng) });
      }
      continue;
    }
    const km = haversineKm(lat, lng, place.lat, place.lng);
    if (km <= place.watchKm) hits.push({ place, km });
  }
  return hits.sort((a, b) => a.km - b.km);
}

export function nearestChinaOsintPlace(lat: number, lng: number): ChinaOsintHit | null {
  const hits = chinaOsintPlacesAt(lat, lng);
  if (hits.length > 0) return hits[0]!;
  // 반경 밖이어도 가장 가까운 거점 하나(참고용)는 돌려준다
  let best: ChinaOsintHit | null = null;
  for (const place of CHINA_OSINT_PLACES) {
    if (place.precision === "region") continue;
    const km = haversineKm(lat, lng, place.lat, place.lng);
    if (!best || km < best.km) best = { place, km };
  }
  return best;
}
