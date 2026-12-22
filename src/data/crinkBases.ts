/**
 * CRINK(중·러·이·북) **공개 핵심 기지** 시드 — 순수 자료만 둔다(React·네트워크 없음).
 *
 * 원칙
 *  - 공개 출처(백과·위키데이터·공개 위성 지도)에서 이름과 좌표가 확인된 곳만 수록한다.
 *    추정 좌표·비공개 지하시설·위성으로만 짐작한 곳은 넣지 않는다.
 *  - 좌표는 공개 지도/백과의 시설 중심 좌표다. 정밀도가 낮은 곳은 `precisionKm`에 적는다.
 *  - `source`·`sourceUrl`·`asOf`·`coordSource`를 모두 남긴다 — 화면에서 근거를 바로 연다.
 *  - 유형은 `naval`(해군 기지·조선소) · `airbase`(공군 기지) · `strategic`(전략 시설: 원전·농축) 셋뿐이다.
 *  - 3D 블록은 상징 치수다(`lib/crinkBases3d`). 실측 도면이 아니다.
 */

export type CrinkCountry = "RU" | "CN" | "IR" | "KP";
export type CrinkBaseKind = "naval" | "airbase" | "strategic";

export type CrinkBase = {
  id: string;
  country: CrinkCountry;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  kind: CrinkBaseKind;
  /** 확인된 사실만 한두 문장으로 적는다 */
  noteKo: string;
  noteEn: string;
  /** 공개 출처 한 줄 */
  source: string;
  sourceUrl: string;
  /** 좌표 확인 경로 */
  coordSource: string;
  /** 좌표·출처 확인 기준일 (YYYY-MM-DD) */
  asOf: string;
  /** 좌표 불확실 반경(km) */
  precisionKm: number;
  /** 뉴스·문서·시장 대조에 쓰는 별칭(소문자 비교) */
  aliases: readonly string[];
};

export const CRINK_COUNTRY_META: Record<
  CrinkCountry,
  { ko: string; en: string; fill: string; outline: string }
> = {
  /** 중국 — 칠흑 */
  CN: { ko: "중국", en: "China", fill: "#09090b", outline: "#94a3b8" },
  /** 러시아 — 다크 버건디 */
  RU: { ko: "러시아", en: "Russia", fill: "#6b111c", outline: "#d05061" },
  /** 이란 — 다크 올리브 */
  IR: { ko: "이란", en: "Iran", fill: "#3f4a1f", outline: "#b3b25e" },
  /** 북한 — 다크 애시 */
  KP: { ko: "북한", en: "North Korea", fill: "#2f3238", outline: "#9ca3af" },
};

export const CRINK_BASE_KIND_LABEL: Record<CrinkBaseKind, { ko: string; en: string }> = {
  naval: { ko: "해군 기지·조선소", en: "Naval base / shipyard" },
  airbase: { ko: "공군 기지", en: "Air base" },
  strategic: { ko: "전략 시설", en: "Strategic site" },
};

export const CRINK_BASE_ATTRIBUTION =
  "위키백과 · 위키데이터 · 공개 위성 지도 좌표 기준. 추정·비공개 시설 미포함.";

const AS_OF = "2026-12-22";
const WIKI_COORD = "Wikipedia 시설 문서 좌표(2026-12-22 대조)";
const PLAAF_LIST_URL =
  "https://en.wikipedia.org/wiki/List_of_People%27s_Liberation_Army_Air_Force_airbases";

export const CRINK_BASES: readonly CrinkBase[] = [
  /* ───────────────────────── 러시아 ───────────────────────── */
  {
    id: "ru-severomorsk",
    country: "RU",
    nameKo: "세베로모르스크 (북방함대 사령부)",
    nameEn: "Severomorsk (Northern Fleet HQ)",
    lat: 69.0667,
    lng: 33.4167,
    kind: "naval",
    noteKo: "북방함대 사령부가 있는 폐쇄도시. 바렌츠해 잠수함 작전의 출발점이다.",
    noteEn: "Closed town hosting the Northern Fleet headquarters and the hub for Barents Sea submarine operations.",
    source: "Wikipedia — Severomorsk",
    sourceUrl: "https://en.wikipedia.org/wiki/Severomorsk",
    coordSource: WIKI_COORD,
    asOf: AS_OF,
    precisionKm: 3,
    aliases: ["severomorsk", "североморск", "세베로모르스크", "northern fleet", "북방함대"],
  },
  {
    id: "ru-vladivostok",
    country: "RU",
    nameKo: "블라디보스토크 (태평양함대 사령부)",
    nameEn: "Vladivostok (Pacific Fleet HQ)",
    lat: 43.115,
    lng: 131.8853,
    kind: "naval",
    noteKo: "태평양함대 사령부가 있는 극동 최대 항구도시다.",
    noteEn: "Far East port city hosting the Pacific Fleet headquarters.",
    source: "Wikipedia — Vladivostok",
    sourceUrl: "https://en.wikipedia.org/wiki/Vladivostok",
    coordSource: WIKI_COORD,
    asOf: AS_OF,
    precisionKm: 4,
    aliases: ["vladivostok", "владивосток", "블라디보스토크", "pacific fleet", "태평양함대"],
  },
  {
    id: "ru-engels",
    country: "RU",
    nameKo: "엥겔스-2 공군기지",
    nameEn: "Engels-2 air base",
    lat: 51.48111,
    lng: 46.21056,
    kind: "airbase",
    noteKo: "Tu-95·Tu-160 전략폭격기 기지. 러시아 장거리항공 관할로 공개돼 있다.",
    noteEn: "Strategic bomber base for Tu-95 and Tu-160 aircraft under Russian Long-Range Aviation.",
    source: "Wikipedia — Engels-2 air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Engels-2_air_base",
    coordSource: WIKI_COORD,
    asOf: AS_OF,
    precisionKm: 2,
    aliases: ["engels", "engels-2", "энгельс", "엥겔스"],
  },
  {
    id: "ru-sevastopol",
    country: "RU",
    nameKo: "세바스토폴 해군기지",
    nameEn: "Sevastopol Naval Base",
    lat: 44.60778,
    lng: 33.53,
    kind: "naval",
    noteKo: "흑해함대 주 기지. 국제적으로는 우크라이나 영토로 인정되며 러시아가 점령 중이다.",
    noteEn: "Main Black Sea Fleet base in Crimea. Internationally recognised as Ukrainian territory under Russian occupation.",
    source: "Wikipedia — Sevastopol Naval Base",
    sourceUrl: "https://en.wikipedia.org/wiki/Sevastopol_Naval_Base",
    coordSource: WIKI_COORD,
    asOf: AS_OF,
    precisionKm: 2,
    aliases: ["sevastopol", "севастополь", "세바스토폴", "black sea fleet", "흑해함대"],
  },

  /* ───────────────────────── 중국 ───────────────────────── */
  {
    id: "cn-yulin",
    country: "CN",
    nameKo: "위린 해군기지 (하이난 싼야)",
    nameEn: "Yulin Naval Base (Sanya, Hainan)",
    lat: 18.22528,
    lng: 109.52917,
    kind: "naval",
    noteKo: "하이난성 싼야 위린항. 남해함대 잠수함 부대가 주둔하는 기지로 공개 자료에 나온다.",
    noteEn: "Yulin naval base at Sanya, Hainan, described in open sources as home to South Sea Fleet submarine units.",
    source: "Wikipedia — Yulin Naval Base",
    sourceUrl: "https://en.wikipedia.org/wiki/Yulin_Naval_Base",
    coordSource: WIKI_COORD,
    asOf: AS_OF,
    precisionKm: 2,
    aliases: ["yulin", "sanya", "위린", "싼야", "유린", "榆林", "三亚", "yulin naval"],
  },
  {
    id: "cn-yuchi",
    country: "CN",
    nameKo: "위츠 해군기지 (칭다오)",
    nameEn: "Yuchi Naval Base (Qingdao)",
    lat: 35.72361,
    lng: 119.99667,
    kind: "naval",
    noteKo: "산둥성 칭다오 위츠만의 해군기지. 북해함대 관할이며 랴오닝함 모항으로 보도된다.",
    noteEn: "Yuchi Bay naval base at Qingdao, Shandong, under the North Sea Fleet and reported homeport of the carrier Liaoning.",
    source: "Wikipedia — Yuchi Naval Base",
    sourceUrl: "https://en.wikipedia.org/wiki/Yuchi_Naval_Base",
    coordSource: WIKI_COORD,
    asOf: AS_OF,
    precisionKm: 2,
    aliases: ["yuchi", "위츠", "유치", "칭다오 위츠", "yuchi naval"],
  },
  {
    id: "cn-zhanjiang",
    country: "CN",
    nameKo: "잔장 (남해함대 사령부)",
    nameEn: "Zhanjiang (South Sea Fleet HQ)",
    lat: 21.27,
    lng: 110.358,
    kind: "naval",
    noteKo: "광둥성 잔장. 남해함대 사령부가 있는 군항 도시다.",
    noteEn: "Zhanjiang, Guangdong, the naval port city hosting the South Sea Fleet headquarters.",
    source: "Wikipedia — Zhanjiang",
    sourceUrl: "https://en.wikipedia.org/wiki/Zhanjiang",
    coordSource: WIKI_COORD,
    asOf: AS_OF,
    precisionKm: 6,
    aliases: ["zhanjiang", "잔장", "담강", "湛江", "south sea fleet", "남해함대"],
  },
  {
    id: "cn-fuzhou-airbase",
    country: "CN",
    nameKo: "푸저우 이쉬 공군기지",
    nameEn: "Fuzhou Yixu Air Base",
    lat: 26.00389,
    lng: 119.31278,
    kind: "airbase",
    noteKo: "푸젠성 푸저우의 군용 공군기지. 동부전구 공군 예하로 공개 목록에 있다.",
    noteEn: "Military air base at Fuzhou, Fujian, listed under the Eastern Theater Command air force.",
    source: "Wikipedia — Fuzhou Yixu Airport / PLAAF airbases",
    sourceUrl: "https://en.wikipedia.org/wiki/Fuzhou_Yixu_Airport",
    coordSource: `${WIKI_COORD} · ${PLAAF_LIST_URL}`,
    asOf: AS_OF,
    precisionKm: 2,
    aliases: ["fuzhou air base", "fuzhou yixu", "yixu", "푸저우 공군", "이쉬", "义序"],
  },
  {
    id: "cn-jinjiang-airbase",
    country: "CN",
    nameKo: "취안저우 진장 공군기지 (진장공항)",
    nameEn: "Quanzhou Jinjiang Air Base",
    lat: 24.79889,
    lng: 118.58944,
    kind: "airbase",
    noteKo: "푸젠성 취안저우의 군·민 겸용 공항. 남부전구 공군 예하 공군기지로 공개 목록에 있다.",
    noteEn: "Dual-use airport at Quanzhou, Fujian, listed with a Southern Theater Command air force presence.",
    source: "Wikipedia — Quanzhou Jinjiang International Airport",
    sourceUrl: "https://en.wikipedia.org/wiki/Quanzhou_Jinjiang_International_Airport",
    coordSource: `${WIKI_COORD} · ${PLAAF_LIST_URL}`,
    asOf: AS_OF,
    precisionKm: 2,
    aliases: ["jinjiang", "quanzhou", "진장", "취안저우", "晋江", "泉州"],
  },

  /* ───────────────────────── 이란 ───────────────────────── */
  {
    id: "ir-bandar-abbas",
    country: "IR",
    nameKo: "반다르아바스 해군기지",
    nameEn: "Bandar Abbas Naval Base",
    lat: 27.1428,
    lng: 56.2125,
    kind: "naval",
    noteKo: "호르무즈 해협 북쪽의 이란 해군·IRGC 해군 거점이자 이란 해군 사령부 소재지다.",
    noteEn: "Iranian Navy and IRGC Navy base north of the Strait of Hormuz, and seat of the Iranian Navy headquarters.",
    source: "Wikidata — Bandar Abbas Naval Base (Q96724987)",
    sourceUrl: "https://www.wikidata.org/wiki/Q96724987",
    coordSource: "Wikidata 좌표 27°08′34″N 56°12′45″E (2026-12-22 대조)",
    asOf: AS_OF,
    precisionKm: 2,
    aliases: ["bandar abbas", "bandar abbas naval", "반다르아바스", "بندرعباس"],
  },
  {
    id: "ir-bushehr",
    country: "IR",
    nameKo: "부셰르 원자력발전소",
    nameEn: "Bushehr Nuclear Power Plant",
    lat: 28.82962,
    lng: 50.88596,
    kind: "strategic",
    noteKo: "페르시아만 연안의 가동 원전. 이란 원자력청(AEOI)이 운영 주체로 공개돼 있다.",
    noteEn: "Operating nuclear power plant on the Persian Gulf coast, listed under the Atomic Energy Organization of Iran.",
    source: "Wikipedia — Bushehr Nuclear Power Plant",
    sourceUrl: "https://en.wikipedia.org/wiki/Bushehr_Nuclear_Power_Plant",
    coordSource: WIKI_COORD,
    asOf: AS_OF,
    precisionKm: 1,
    aliases: ["bushehr", "bushehr nuclear", "부셰르", "بوشهر"],
  },
  {
    id: "ir-natanz",
    country: "IR",
    nameKo: "나탄즈 핵시설",
    nameEn: "Natanz Nuclear Facility",
    lat: 33.725,
    lng: 51.725,
    kind: "strategic",
    noteKo: "이스파한주 나탄즈의 우라늄 농축 시설. 지하 농축동과 지상 건물이 공개 자료에 확인돼 있다.",
    noteEn: "Uranium enrichment facility in Natanz County, Isfahan province, with an underground hall and above-ground buildings in open sources.",
    source: "Wikipedia — Natanz Nuclear Facility",
    sourceUrl: "https://en.wikipedia.org/wiki/Natanz_Nuclear_Facility",
    coordSource: WIKI_COORD,
    asOf: AS_OF,
    precisionKm: 2,
    aliases: ["natanz", "나탄즈", "نطنز"],
  },

  /* ───────────────────────── 북한 ───────────────────────── */
  {
    id: "kp-sinpo",
    country: "KP",
    nameKo: "신포 (신포 남부 조선소)",
    nameEn: "Sinpo (Sinpo South Shipyard)",
    lat: 40.03472,
    lng: 128.18556,
    kind: "naval",
    noteKo: "함경남도 신포시. 신포 남부 조선소에서 잠수함과 SLBM 시험 관련 시설이 공개됐다.",
    noteEn: "Sinpo, South Hamgyong; the Sinpo South Shipyard has been publicly linked to submarine and SLBM test facilities.",
    source: "Wikipedia — Sinpo",
    sourceUrl: "https://en.wikipedia.org/wiki/Sinpo",
    coordSource: WIKI_COORD,
    asOf: AS_OF,
    precisionKm: 5,
    aliases: ["sinpo", "신포", "신포조선소", "sinpo shipyard", "신포 남부"],
  },
  {
    id: "kp-wonsan",
    country: "KP",
    nameKo: "원산 (동해함대 군항)",
    nameEn: "Wonsan (East Sea Fleet naval base)",
    lat: 39.1475,
    lng: 127.4461,
    kind: "naval",
    noteKo: "강원도 원산시. 동해함대 사령부가 있는 동해 연안 군항·항만 거점이다.",
    noteEn: "Wonsan, Kangwon, the east-coast naval port hosting the Korean People's Navy East Sea Fleet headquarters.",
    source: "Wikipedia — Wonsan",
    sourceUrl: "https://en.wikipedia.org/wiki/Wonsan",
    coordSource: WIKI_COORD,
    asOf: AS_OF,
    precisionKm: 6,
    aliases: ["wonsan", "원산", "원산항", "원산 군항"],
  },
];

export function crinkBaseById(id: string): CrinkBase | undefined {
  return CRINK_BASES.find((b) => b.id === id);
}
