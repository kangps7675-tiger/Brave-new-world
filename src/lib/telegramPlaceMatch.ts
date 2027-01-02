/**
 * 텔레그램 본문 → 지명 사전 정확 매칭.
 * 사전 hit만 반환 (국가 중심 폴백·퍼지·LLM 없음).
 */

import israelOrefZones from "@/data/israel-oref-zones.json";
import { listUkraineAlertZones } from "@/lib/ukraineAlertZones";
import type { TelegramAlertRegion } from "@/lib/telegramAlerts";

export type TelegramPlaceHit = {
  label: string;
  lat: number;
  lng: number;
  source: "ukraine" | "israel" | "middle-east" | "east-asia";
  /**
   * 매칭 정밀도.
   *  - "city": 도시·오블라스트·해협 등 좁은 지점 (사건 발생지로 신뢰)
   *  - "country": 국가 단위 (부수 언급이 많아 발생지 신뢰도 낮음 — 제목 매칭일 때만 채택 권장)
   */
  precision: "city" | "country";
};

type PlaceEntry = {
  name: string;
  lat: number;
  lng: number;
  source: TelegramPlaceHit["source"];
  precision: "city" | "country";
  /** 표시용 라벨 (영문 우선) */
  label: string;
  /** 주 이름이 아니라 그 안의 도시·읍 — 같은 글에 주 이름이 함께 나오면 이쪽이 이긴다 */
  town?: boolean;
};

/**
 * 우크라이나 전선 도시·읍 — 경보 구역 사전(`ukraineAlertZones.ts`)에는 주 중심 도시만 있어
 * 「Nikopol district, Dnipropetrovsk region」 글이 더 긴 이름인 Dnipropetrovsk(드니프로 시 좌표)에 꿰였다
 * (2026-12-20 점검: 니코폴 속보가 100km 떨어진 드니프로에 찍힘). 좌표는 시가지 중심 대략값이다.
 */
const UKRAINE_FRONTLINE_TOWNS: Array<{ label: string; lat: number; lng: number; aliases: string[] }> = [
  { label: "Nikopol", lat: 47.57, lng: 34.4, aliases: ["Nikopol", "Нікополь", "Никополь", "니코폴"] },
  { label: "Marhanets", lat: 47.64, lng: 34.63, aliases: ["Marhanets", "Marganets", "Марганець", "Марганец"] },
  { label: "Kryvyi Rih", lat: 47.91, lng: 33.39, aliases: ["Kryvyi Rih", "Krivoy Rog", "Кривий Ріг", "Кривой Рог", "크리비리흐"] },
  { label: "Pavlohrad", lat: 48.53, lng: 35.87, aliases: ["Pavlohrad", "Pavlograd", "Павлоград"] },
  { label: "Synelnykove", lat: 48.32, lng: 35.52, aliases: ["Synelnykove", "Синельникове", "Синельниково"] },
  { label: "Kamianske", lat: 48.51, lng: 34.61, aliases: ["Kamianske", "Кам'янське", "Каменское"] },
  { label: "Kramatorsk", lat: 48.74, lng: 37.58, aliases: ["Kramatorsk", "Краматорськ", "Краматорск", "크라마토르스크"] },
  { label: "Sloviansk", lat: 48.85, lng: 37.6, aliases: ["Sloviansk", "Slovyansk", "Слов'янськ", "Славянск", "슬로뱐스크"] },
  { label: "Kostiantynivka", lat: 48.53, lng: 37.71, aliases: ["Kostiantynivka", "Kostyantynivka", "Костянтинівка", "Константиновка"] },
  { label: "Druzhkivka", lat: 48.63, lng: 37.53, aliases: ["Druzhkivka", "Дружківка", "Дружковка"] },
  { label: "Pokrovsk", lat: 48.28, lng: 37.18, aliases: ["Pokrovsk", "Покровськ", "Покровск", "포크로우스크"] },
  { label: "Dobropillia", lat: 48.47, lng: 37.08, aliases: ["Dobropillia", "Dobropillya", "Добропілля", "Доброполье"] },
  { label: "Lyman", lat: 48.99, lng: 37.81, aliases: ["Lyman", "Лиман"] },
  { label: "Kupiansk", lat: 49.71, lng: 37.62, aliases: ["Kupiansk", "Kupyansk", "Куп'янськ", "Купянск", "쿠피안스크"] },
  { label: "Izium", lat: 49.21, lng: 37.26, aliases: ["Izium", "Izyum", "Ізюм", "Изюм"] },
  { label: "Chuhuiv", lat: 49.84, lng: 36.69, aliases: ["Chuhuiv", "Чугуїв", "Чугуев"] },
  { label: "Vovchansk", lat: 50.29, lng: 36.94, aliases: ["Vovchansk", "Вовчанськ", "Волчанск"] },
  { label: "Lozova", lat: 48.89, lng: 36.32, aliases: ["Lozova", "Лозова", "Лозовая"] },
  { label: "Bilopillia", lat: 51.15, lng: 34.31, aliases: ["Bilopillia", "Білопілля", "Белополье"] },
  { label: "Okhtyrka", lat: 50.31, lng: 34.9, aliases: ["Okhtyrka", "Охтирка", "Ахтырка"] },
  { label: "Shostka", lat: 51.86, lng: 33.48, aliases: ["Shostka", "Шостка"] },
  { label: "Konotop", lat: 51.24, lng: 33.2, aliases: ["Konotop", "Конотоп"] },
  { label: "Huliaipole", lat: 47.66, lng: 36.26, aliases: ["Huliaipole", "Hulyaipole", "Гуляйполе"] },
  { label: "Orikhiv", lat: 47.57, lng: 35.79, aliases: ["Orikhiv", "Оріхів", "Орехов"] },
  { label: "Enerhodar", lat: 47.5, lng: 34.66, aliases: ["Enerhodar", "Energodar", "Енергодар", "Энергодар"] },
  { label: "Kremenchuk", lat: 49.07, lng: 33.42, aliases: ["Kremenchuk", "Кременчук"] },
  { label: "Bila Tserkva", lat: 49.8, lng: 30.12, aliases: ["Bila Tserkva", "Біла Церква", "Белая Церковь"] },
  { label: "Ochakiv", lat: 46.61, lng: 31.55, aliases: ["Ochakiv", "Очаків", "Очаков"] },
  { label: "Beryslav", lat: 46.84, lng: 33.43, aliases: ["Beryslav", "Берислав"] },
];

/** 중동·걸프 주요 지점 — 영·한·현지 별칭 */
const MIDDLE_EAST_PLACES: Array<{
  label: string;
  lat: number;
  lng: number;
  aliases: string[];
}> = [
  { label: "Tehran", lat: 35.6892, lng: 51.389, aliases: ["Tehran", "Teheran", "تهران", "테헤란"] },
  { label: "Damascus", lat: 33.5138, lng: 36.2765, aliases: ["Damascus", "Dimashq", "دمشق", "다마스쿠스"] },
  { label: "Beirut", lat: 33.8938, lng: 35.5018, aliases: ["Beirut", "Beyrouth", "بيروت", "베이루트"] },
  { label: "Gaza", lat: 31.5017, lng: 34.4668, aliases: ["Gaza", "Gaza City", "Gaza Strip", "עזה", "غزة", "가자"] },
  { label: "Rafah", lat: 31.287, lng: 34.25, aliases: ["Rafah", "رفح", "רפיח", "라파"] },
  { label: "Khan Yunis", lat: 31.346, lng: 34.302, aliases: ["Khan Yunis", "Khan Younis", "خان يونس"] },
  { label: "Baghdad", lat: 33.3152, lng: 44.3661, aliases: ["Baghdad", "بغداد", "바그다드"] },
  { label: "Basra", lat: 30.508, lng: 47.783, aliases: ["Basra", "Basrah", "البصرة"] },
  { label: "Mosul", lat: 36.34, lng: 43.13, aliases: ["Mosul", "الموصل"] },
  { label: "Erbil", lat: 36.1911, lng: 44.0092, aliases: ["Erbil", "Irbil", "أربيل"] },
  { label: "Sanaa", lat: 15.3694, lng: 44.191, aliases: ["Sanaa", "Sana'a", "صنعاء", "사나"] },
  { label: "Aden", lat: 12.7855, lng: 45.0187, aliases: ["Aden", "عدن"] },
  { label: "Hodeidah", lat: 14.7978, lng: 42.9545, aliases: ["Hodeidah", "Hodeida", "Al Hudaydah", "الحديدة"] },
  { label: "Strait of Hormuz", lat: 26.5667, lng: 56.25, aliases: ["Hormuz", "Strait of Hormuz", "Hormuz Strait", "호르무즈"] },
  { label: "Strait of Bab el-Mandeb", lat: 12.5833, lng: 43.3333, aliases: ["Bab el-Mandeb", "Bab al-Mandab", "Bab-el-Mandeb"] },
  { label: "Red Sea", lat: 20.0, lng: 38.5, aliases: ["Red Sea", "البحر الأحمر", "홍해"] },
  { label: "Persian Gulf", lat: 26.0, lng: 52.0, aliases: ["Persian Gulf", "Arabian Gulf", "페르시아만"] },
  { label: "Tel Aviv", lat: 32.0853, lng: 34.7818, aliases: ["Tel Aviv", "Tel-Aviv", "Tel Aviv-Yafo", "텔아비브"] },
  { label: "Jerusalem", lat: 31.7683, lng: 35.2137, aliases: ["Jerusalem", "Yerushalayim", "القدس", "예루살렘"] },
  { label: "Haifa", lat: 32.794, lng: 34.9896, aliases: ["Haifa", "חיפה", "하이파"] },
  { label: "Ashkelon", lat: 31.6688, lng: 34.5743, aliases: ["Ashkelon", "Ashqelon", "אשקלון"] },
  { label: "Ashdod", lat: 31.8044, lng: 34.6553, aliases: ["Ashdod", "אשדוד"] },
  { label: "Beersheba", lat: 31.2518, lng: 34.7915, aliases: ["Beersheba", "Beer Sheva", "Be'er Sheva", "באר שבע"] },
  { label: "Sderot", lat: 31.525, lng: 34.596, aliases: ["Sderot", "שדרות"] },
  { label: "Netanya", lat: 32.3215, lng: 34.8532, aliases: ["Netanya", "נתניה"] },
  { label: "Dimona", lat: 31.0694, lng: 35.0333, aliases: ["Dimona", "דימונה"] },
  { label: "Eilat", lat: 29.5577, lng: 34.9519, aliases: ["Eilat", "אילת"] },
  { label: "Kiryat Shmona", lat: 33.2079, lng: 35.5702, aliases: ["Kiryat Shmona", "Kiryat Shemona", "קריית שמונה"] },
  { label: "Lebanon", lat: 33.8547, lng: 35.8623, aliases: ["Lebanon", "Lebanese", "لبنان", "레바논"] },
  { label: "Syria", lat: 34.8021, lng: 38.9968, aliases: ["Syria", "Syrian", "سوريا", "시리아"] },
  { label: "Iran", lat: 32.4279, lng: 53.688, aliases: ["Iran", "إيران", "이란"] },
  { label: "Yemen", lat: 15.5527, lng: 48.5164, aliases: ["Yemen", "Houthi", "اليمن", "예멘"] },
  { label: "Iraq", lat: 33.2232, lng: 43.6793, aliases: ["Iraq", "Iraqi", "العراق", "이라크"] },
];

/**
 * 동아시아 전선 — 대만해협·남중국해·한반도.
 * 텔레그램 경보에서 이 지역이 나오는 일은 드물지만, 나올 때 좌표가 없으면
 * 전선 속보 목록에 올릴 수 없어 사전에 둔다. 바다 이름은 해역 중심점이라
 * "대략 이 해역"이라는 뜻이고, 화면에는 해역 이름을 그대로 쓴다.
 * 나라 단위(대만·북한)는 다른 지명이 없을 때만 쓰는 낮은 정밀도로 둔다.
 */
const EAST_ASIA_PLACES: Array<{
  label: string;
  lat: number;
  lng: number;
  /** 지도·속보에서 쓸 지역 갈래 */
  regionId: "taiwan" | "korea";
  precision?: "city" | "country";
  aliases: string[];
}> = [
  { label: "Taipei", lat: 25.033, lng: 121.5654, regionId: "taiwan", aliases: ["Taipei", "臺北", "台北", "타이베이"] },
  { label: "Kaohsiung", lat: 22.6273, lng: 120.3014, regionId: "taiwan", aliases: ["Kaohsiung", "高雄", "가오슝"] },
  { label: "Keelung", lat: 25.1283, lng: 121.7419, regionId: "taiwan", aliases: ["Keelung", "基隆", "지룽"] },
  { label: "Taichung", lat: 24.1477, lng: 120.6736, regionId: "taiwan", aliases: ["Taichung", "臺中", "台中", "타이중"] },
  { label: "Tainan", lat: 22.9999, lng: 120.227, regionId: "taiwan", aliases: ["Tainan", "臺南", "台南", "타이난"] },
  { label: "Hualien", lat: 23.9911, lng: 121.6111, regionId: "taiwan", aliases: ["Hualien", "花蓮", "화롄"] },
  { label: "Hsinchu", lat: 24.8138, lng: 120.9675, regionId: "taiwan", aliases: ["Hsinchu", "新竹", "신주"] },
  { label: "Kinmen", lat: 24.4368, lng: 118.3171, regionId: "taiwan", aliases: ["Kinmen", "Quemoy", "金門", "金门", "진먼", "금문도"] },
  { label: "Matsu Islands", lat: 26.1605, lng: 119.9499, regionId: "taiwan", aliases: ["Matsu Islands", "Matsu", "馬祖", "마쭈"] },
  { label: "Penghu", lat: 23.5711, lng: 119.5793, regionId: "taiwan", aliases: ["Penghu", "Pescadores", "澎湖", "펑후"] },
  { label: "Pratas Island", lat: 20.7, lng: 116.72, regionId: "taiwan", aliases: ["Pratas Island", "Pratas", "Dongsha", "東沙", "둥사"] },
  { label: "Taiping Island", lat: 10.377, lng: 114.365, regionId: "taiwan", aliases: ["Taiping Island", "Itu Aba", "太平島", "太平岛", "타이핑"] },
  {
    label: "Taiwan Strait",
    lat: 24.5,
    lng: 119.5,
    regionId: "taiwan",
    aliases: ["Taiwan Strait", "Taiwan Straits", "臺灣海峽", "台灣海峽", "台湾海峡", "대만해협", "대만 해협"],
  },
  { label: "South China Sea", lat: 14.0, lng: 114.0, regionId: "taiwan", aliases: ["South China Sea", "남중국해", "南中國海", "南海"] },
  { label: "Scarborough Shoal", lat: 15.15, lng: 117.75, regionId: "taiwan", aliases: ["Scarborough Shoal", "Huangyan Dao", "Bajo de Masinloc", "黃岩島", "黄岩岛", "황옌다오", "스카버러"] },
  { label: "Second Thomas Shoal", lat: 9.75, lng: 115.85, regionId: "taiwan", aliases: ["Second Thomas Shoal", "Ayungin", "Ren'ai Reef", "仁愛暗沙", "仁爱暗沙", "아윙긴"] },
  { label: "Spratly Islands", lat: 9.5, lng: 114.0, regionId: "taiwan", aliases: ["Spratly Islands", "Spratlys", "南沙群島", "南沙群岛", "스프래틀리"] },
  { label: "Paracel Islands", lat: 16.5, lng: 112.0, regionId: "taiwan", aliases: ["Paracel Islands", "Paracels", "西沙群島", "西沙群岛", "서사군도"] },
  { label: "Senkaku Islands", lat: 25.75, lng: 123.48, regionId: "taiwan", aliases: ["Senkaku Islands", "Senkaku", "Diaoyu Islands", "Diaoyu", "尖閣諸島", "钓鱼岛", "釣魚台", "센카쿠", "댜오위다오"] },
  { label: "East China Sea", lat: 28.0, lng: 125.0, regionId: "taiwan", aliases: ["East China Sea", "동중국해", "東中國海", "东海"] },
  { label: "Yellow Sea", lat: 35.0, lng: 123.0, regionId: "korea", aliases: ["Yellow Sea", "황해", "서해", "黃海", "黄海"] },
  { label: "Seoul", lat: 37.5665, lng: 126.978, regionId: "korea", aliases: ["Seoul", "서울", "ソウル"] },
  { label: "Incheon", lat: 37.4563, lng: 126.7052, regionId: "korea", aliases: ["Incheon", "인천", "仁川"] },
  { label: "Pyongyang", lat: 39.0392, lng: 125.7625, regionId: "korea", aliases: ["Pyongyang", "평양", "平壤"] },
  { label: "Yeonpyeong Island", lat: 37.66, lng: 125.7, regionId: "korea", aliases: ["Yeonpyeong Island", "Yeonpyeong", "연평도", "延坪島"] },
  { label: "Baengnyeong Island", lat: 37.97, lng: 124.63, regionId: "korea", aliases: ["Baengnyeong Island", "Baengnyeong", "백령도", "白翎島"] },
  { label: "DMZ", lat: 38.32, lng: 127.2, regionId: "korea", aliases: ["DMZ", "Demilitarized Zone", "비무장지대"] },
  {
    label: "North Korea",
    lat: 40.34,
    lng: 127.51,
    regionId: "korea",
    precision: "country",
    aliases: ["North Korea", "DPRK", "북한", "조선민주주의인민공화국"],
  },
  {
    label: "Taiwan",
    lat: 23.7,
    lng: 120.96,
    regionId: "taiwan",
    precision: "country",
    aliases: ["Taiwan", "대만", "臺灣", "台灣", "台湾"],
  },
];

const EAST_ASIA_REGION_BY_LABEL = new Map<string, "taiwan" | "korea">(
  EAST_ASIA_PLACES.map((p) => [p.label, p.regionId]),
);

/** 동아시아 지명이면 지도·속보 지역 갈래(대만·한반도)를 돌려준다 */
export function eastAsiaRegionForLabel(label: string): "taiwan" | "korea" | null {
  return EAST_ASIA_REGION_BY_LABEL.get(label) ?? null;
}

/**
 * 우크라이나 경보문은 지명을 변화형으로 쓴다 — "Одеської області", "Дніпропетровщина",
 * "на Київщині". 정확 일치 사전으로는 절반이 걸리지 않아, 어간이 긴 것만 골라
 * 뒤에 변화 어미가 붙은 형태까지 찾는다. 정확 일치가 하나도 없을 때만 쓴다.
 */
const UKRAINE_STEMS: Array<{ stem: string; zone: string }> = [
  { stem: "дніпропетров", zone: "Dnipro" },
  { stem: "днепропетров", zone: "Dnipro" },
  { stem: "дніпр", zone: "Dnipro" },
  { stem: "днепр", zone: "Dnipro" },
  { stem: "запорізьк", zone: "Zaporizhzhia" },
  { stem: "запоріж", zone: "Zaporizhzhia" },
  { stem: "запорож", zone: "Zaporizhzhia" },
  { stem: "кіровоград", zone: "Kirovohrad" },
  { stem: "кировоград", zone: "Kirovohrad" },
  { stem: "кропивниц", zone: "Kropyvnytskyi" },
  { stem: "миколаїв", zone: "Mykolaiv" },
  { stem: "миколаєв", zone: "Mykolaiv" },
  { stem: "николаев", zone: "Mykolaiv" },
  { stem: "одещ", zone: "Odesa" },
  { stem: "одес", zone: "Odesa" },
  { stem: "харків", zone: "Kharkiv" },
  { stem: "харков", zone: "Kharkiv" },
  { stem: "харьков", zone: "Kharkiv" },
  { stem: "чернігів", zone: "Chernihiv" },
  { stem: "чернігов", zone: "Chernihiv" },
  { stem: "чернигов", zone: "Chernihiv" },
  { stem: "полтав", zone: "Poltava" },
  { stem: "херсон", zone: "Kherson" },
  { stem: "донеч", zone: "Donetsk" },
  { stem: "донец", zone: "Donetsk" },
  { stem: "луганщ", zone: "Luhansk" },
  { stem: "луганськ", zone: "Luhansk" },
  { stem: "луганск", zone: "Luhansk" },
  { stem: "київщ", zone: "Kyiv" },
  { stem: "київськ", zone: "Kyiv" },
  { stem: "києв", zone: "Kyiv" },
  { stem: "киевщ", zone: "Kyiv" },
  { stem: "киев", zone: "Kyiv" },
  { stem: "житомир", zone: "Zhytomyr" },
  { stem: "віннич", zone: "Vinnytsia" },
  { stem: "виннич", zone: "Vinnytsia" },
  { stem: "львівщ", zone: "Lviv" },
  { stem: "львовск", zone: "Lviv" },
  { stem: "тернопіл", zone: "Ternopil" },
  { stem: "тернопол", zone: "Ternopil" },
  { stem: "рівнен", zone: "Rivne" },
  { stem: "ровен", zone: "Rivne" },
  { stem: "волин", zone: "Volyn" },
  { stem: "хмельнич", zone: "Khmelnytskyi" },
  { stem: "черкащ", zone: "Cherkasy" },
  { stem: "черкас", zone: "Cherkasy" },
  { stem: "чернівеч", zone: "Chernivtsi" },
  { stem: "чернівц", zone: "Chernivtsi" },
  { stem: "черновц", zone: "Chernivtsi" },
  { stem: "закарпат", zone: "Zakarpattia" },
  { stem: "ужгород", zone: "Uzhhorod" },
  { stem: "івано-франків", zone: "Ivano-Frankivsk" },
  { stem: "сумськ", zone: "Sumy" },
  { stem: "сумщин", zone: "Sumy" },
  { stem: "крим", zone: "Crimea" },
];

const UA_LABEL_BY_NORM = new Map<string, string>([
  ["kyiv", "Kyiv"],
  ["киев", "Kyiv"],
  ["київ", "Kyiv"],
  ["kharkiv", "Kharkiv"],
  ["харків", "Kharkiv"],
  ["odesa", "Odesa"],
  ["odessa", "Odesa"],
  ["одеса", "Odesa"],
  ["dnipro", "Dnipro"],
  ["дніпро", "Dnipro"],
  ["zaporizhzhia", "Zaporizhzhia"],
  ["zaporizhzhya", "Zaporizhzhia"],
  ["запоріжжя", "Zaporizhzhia"],
  ["donetsk", "Donetsk"],
  ["донецьк", "Donetsk"],
  ["luhansk", "Luhansk"],
  ["луганськ", "Luhansk"],
  ["sumy", "Sumy"],
  ["суми", "Sumy"],
  ["chernihiv", "Chernihiv"],
  ["чернігів", "Chernihiv"],
  ["kherson", "Kherson"],
  ["херсон", "Kherson"],
  ["mykolaiv", "Mykolaiv"],
  ["миколаїв", "Mykolaiv"],
  ["lviv", "Lviv"],
  ["львів", "Lviv"],
  ["crimea", "Crimea"],
  ["sevastopol", "Sevastopol"],
]);

export function normalizePlaceKey(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[''`ʼ]/g, "")
    .replace(/\s+/g, " ")
    // NFKD로 쪼개진 한글을 음절로 재결합 (조사 경계 매칭을 위해 필수)
    .normalize("NFC");
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 너무 짧아 오탐 위험이 큰 키인지.
 * 라틴/키릴은 3자 미만 배제(us, un 등), 한글/한자는 2자부터 허용(이란·예멘·가자).
 */
function isTooShortKey(key: string): boolean {
  const hasCjk = /[가-힣぀-ヿ一-鿿]/.test(key);
  return hasCjk ? key.length < 2 : key.length < 3;
}

/**
 * 한국어 조사 화이트리스트 — 지명 바로 뒤에 이것들이 오면 경계로 인정한다.
 * "이란을/이란에/이란은" = 매칭, "이란성(쌍둥이)/대이란" = 비매칭.
 * 긴 조사를 먼저 (에서 > 에). 형태소 분석기 없이 A의 핵심 감각만 가져온 것.
 */
const KO_JOSA =
  "에서|에게|한테|으로|까지|부터|보다|이나|을|를|은|는|이|가|에|의|와|과|로|도|만|랑|나|께";

/**
 * 단어 경계 안에서 지명 등장 여부.
 * 앞: 라틴·한글 등 글자/숫자가 붙어 있으면 비매칭(대이란 등 부수언급 차단).
 * 뒤: 글자/숫자가 없거나(영어 표준 경계), 한국어 조사가 붙은 경우만 인정.
 */
export function textHasExactPlace(haystackNorm: string, placeNorm: string): boolean {
  if (!placeNorm || isTooShortKey(placeNorm)) return false;
  if (!haystackNorm.includes(placeNorm)) return false;
  const esc = escapeRegExp(placeNorm);
  try {
    const re = new RegExp(
      `(?<![\\p{L}\\p{N}])${esc}(?:${KO_JOSA})?(?![\\p{L}\\p{N}])`,
      "iu",
    );
    return re.test(haystackNorm);
  } catch {
    // 구형 엔진 폴백 — 공백/구두점 경계 + 조사
    const re = new RegExp(
      `(^|[^\\p{L}\\p{N}])${esc}(?:${KO_JOSA})?([^\\p{L}\\p{N}]|$)`,
      "iu",
    );
    return re.test(haystackNorm);
  }
}

/** 국가 단위 라벨 — 부수 언급이 많아 발생지 신뢰도가 낮은 항목 */
const COUNTRY_LEVEL_LABELS = new Set<string>([
  "Iran",
  "Syria",
  "Lebanon",
  "Yemen",
  "Iraq",
]);

function buildGazetteer(): PlaceEntry[] {
  const entries: PlaceEntry[] = [];

  for (const z of listUkraineAlertZones()) {
    const key = normalizePlaceKey(z.name);
    if (isTooShortKey(key)) continue;
    entries.push({
      name: z.name,
      lat: z.lat,
      lng: z.lng,
      source: "ukraine",
      precision: "city",
      label: UA_LABEL_BY_NORM.get(key) ?? z.name.replace(/\s+Oblast$/i, "").replace(/\s+City$/i, ""),
    });
  }

  for (const town of UKRAINE_FRONTLINE_TOWNS) {
    for (const alias of town.aliases) {
      const key = normalizePlaceKey(alias);
      if (isTooShortKey(key)) continue;
      entries.push({
        name: alias,
        lat: town.lat,
        lng: town.lng,
        source: "ukraine",
        precision: "city",
        label: town.label,
        town: true,
      });
    }
  }

  for (const z of israelOrefZones as Array<{ name: string; lat: number; lng: number }>) {
    const key = normalizePlaceKey(z.name);
    if (isTooShortKey(key)) continue;
    entries.push({
      name: z.name,
      lat: z.lat,
      lng: z.lng,
      source: "israel",
      precision: "city",
      label: z.name,
    });
  }

  for (const place of MIDDLE_EAST_PLACES) {
    const precision: "city" | "country" = COUNTRY_LEVEL_LABELS.has(place.label)
      ? "country"
      : "city";
    for (const alias of place.aliases) {
      const key = normalizePlaceKey(alias);
      if (isTooShortKey(key)) continue;
      entries.push({
        name: alias,
        lat: place.lat,
        lng: place.lng,
        source: "middle-east",
        precision,
        label: place.label,
      });
    }
  }

  for (const place of EAST_ASIA_PLACES) {
    const precision: "city" | "country" = place.precision ?? "city";
    for (const alias of place.aliases) {
      const key = normalizePlaceKey(alias);
      if (isTooShortKey(key)) continue;
      entries.push({
        name: alias,
        lat: place.lat,
        lng: place.lng,
        source: "east-asia",
        precision,
        label: place.label,
      });
    }
  }

  // 긴 이름 우선 (Kharkiv Oblast > Kharkiv, Strait of Hormuz > Hormuz)
  entries.sort((a, b) => b.name.length - a.name.length);
  return entries;
}

const GAZETTEER = buildGazetteer();

function sourcePriority(regionHint: TelegramAlertRegion | undefined, source: PlaceEntry["source"]): number {
  if (regionHint === "ukraine") {
    if (source === "ukraine") return 0;
    if (source === "middle-east" || source === "israel" || source === "east-asia") return 1;
    return 2;
  }
  if (regionHint === "middle-east") {
    if (source === "israel" || source === "middle-east") return 0;
    if (source === "ukraine" || source === "east-asia") return 1;
    return 2;
  }
  return 0;
}

/**
 * 우크라이나 주 이름 변화형 매칭 — 정확 일치 사전이 놓친 "Одеської області" 같은 표기를 잡는다.
 * 어간 뒤에는 키릴 문자 어미만 붙을 수 있고, 앞에는 키릴 문자가 붙으면 안 된다.
 */
export function matchUkraineStemPlace(text: string): TelegramPlaceHit | null {
  const haystack = normalizePlaceKey(text ?? "");
  if (haystack.length < 4) return null;
  const zones = new Map(listUkraineAlertZones().map((z) => [z.name, z] as const));
  // 키이우 시의 «Дніпровський район»(드니프로우스키 구)는 드니프로 시가 아니다.
  // 짧은 어간 дніпр/днепр는 이 구 이름에 걸리므로, 같은 글에 키이우 어간이 있으면 건너뛴다.
  const mentionsKyiv = /(?<![\p{Script=Cyrillic}])(?:київ|києв|киев)/iu.test(haystack);
  for (const { stem, zone } of UKRAINE_STEMS) {
    if (zone === "Dnipro" && mentionsKyiv && (stem === "дніпр" || stem === "днепр")) continue;
    const entry = zones.get(zone);
    if (!entry) continue;
    let re: RegExp;
    try {
      re = new RegExp(`(?<![\\p{Script=Cyrillic}])${stem}[\\p{Script=Cyrillic}]*(?![\\p{Script=Cyrillic}])`, "iu");
    } catch {
      re = new RegExp(`(^|[^а-яіїєґё])${stem}[а-яіїєґё]*`, "iu");
    }
    if (!re.test(haystack)) continue;
    return {
      label: UA_LABEL_BY_NORM.get(normalizePlaceKey(entry.name)) ?? entry.name.replace(/\s+Oblast$/i, ""),
      lat: entry.lat,
      lng: entry.lng,
      source: "ukraine",
      precision: "city",
    };
  }
  return null;
}

/**
 * 영어 경보의 「Kyiv's Dnipro district」·「Dnipro district of Kyiv」는 키이우 시의 구 이름이다.
 * 정확 일치에서 Dnipro(6자)가 Kyiv(4자)보다 길어 드니프로 시로 찍혔다(2026-12-23 4차 점검).
 * 같은 글에 키이우가 있고 Dnipro 바로 뒤에 district·raion이 오면 Dnipro 후보를 뺀다.
 */
function isKyivDniproDistrict(haystackNorm: string): boolean {
  return /\b(?:kyiv|kiev)s?\b/.test(haystackNorm) && /\bdnipro(?:vskyi|vskiy|vsky)?\s+(?:district|raion|rayon)\b/.test(haystackNorm);
}

/**
 * 본문에서 사전 지명이 정확히 잡히면 좌표 반환.
 * 여러 개면 지역 힌트 우선 → 더 긴 이름.
 * 정확 일치가 없으면 우크라이나 주 이름 변화형(어간)까지 본다.
 */
export function resolveTelegramPlace(
  text: string,
  regionHint?: TelegramAlertRegion,
): TelegramPlaceHit | null {
  const raw = text?.trim();
  if (!raw) return null;
  const haystack = normalizePlaceKey(raw);
  if (haystack.length < 3) return null;

  let best: PlaceEntry | null = null;
  let bestPri = 99;

  const precisionRank = (p: "city" | "country") => (p === "city" ? 0 : 1);
  const skipDnipro = isKyivDniproDistrict(haystack);

  for (const entry of GAZETTEER) {
    if (skipDnipro && entry.label === "Dnipro") continue;
    const placeNorm = normalizePlaceKey(entry.name);
    if (!textHasExactPlace(haystack, placeNorm)) continue;
    const pri = sourcePriority(regionHint, entry.source);
    let better = false;
    if (!best) {
      better = true;
    } else if (pri !== bestPri) {
      better = pri < bestPri;
    } else if (precisionRank(entry.precision) !== precisionRank(best.precision)) {
      // 같은 소스면 도시(city)를 국가(country)보다 우선 — 부수 국가언급 오탐 방지
      better = precisionRank(entry.precision) < precisionRank(best.precision);
    } else if (Boolean(entry.town) !== Boolean(best.town)) {
      // 주 이름(Dnipropetrovsk)보다 그 안의 도시(Nikopol)가 사건 자리에 가깝다
      better = Boolean(entry.town);
    } else {
      better = entry.name.length > best.name.length;
    }
    if (better) {
      best = entry;
      bestPri = pri;
    }
  }

  // 「Kyiv's」는 정규화 뒤 «kyivs»라 정확 일치에 안 걸린다. 키이우 구 이름 글이면 키이우로 둔다.
  if (!best && skipDnipro) best = GAZETTEER.find((e) => e.label === "Kyiv" && e.source === "ukraine") ?? null;
  if (!best) return matchUkraineStemPlace(raw);
  return {
    label: best.label,
    lat: best.lat,
    lng: best.lng,
    source: best.source,
    precision: best.precision,
  };
}

/**
 * 공격국/피격국(발생지) 구분 — 여러 지명이 나올 때 "사건이 벌어진 곳"을 고른다.
 *
 * 정확도 원칙(과잉 추론 금지):
 *  - 명확한 신호가 있을 때만 override. 애매하면 resolveTelegramPlace(기존 최선)로 폴백.
 *  - 한국어("X를 공습")와 영어("strike on X")는 어순이 반대라, 언어별 신호를 각각 본다.
 *  - 발사·출처 신호(from/by, "X발", "X이 발사")가 붙은 지명은 발생지에서 제외(=공격국).
 */

// 피격지(발생지) 근처에 오는 신호
const IMPACT_CUE_EN =
  /\b(on|at|in|into|toward|towards|hits?|struck|strikes?\s+on|shelling|bombard\w*|bombed|near|targets?|targeting)\b/i;
const IMPACT_CUE_KO = /(공습|공격|타격|폭격|포격|피격|피습|사상자|폭발|미사일\s*낙하|를|을|에|향해)/;

// 공격 주체(출처) 신호(영어) — 이 지명은 발생지가 아님. (한국어는 주격 조사로 판정)
const SOURCE_CUE_EN = /\b(from|by|launched\s+by|fired\s+(from|by))\b/i;

type PlaceOccurrence = { hit: TelegramPlaceHit; index: number; matchLen: number };

/** 텍스트에서 매칭된 지명들을 등장 위치·매칭 길이와 함께 (라벨당 최초 1회) */
function collectPlaceOccurrences(rawText: string): PlaceOccurrence[] {
  const haystack = normalizePlaceKey(rawText);
  if (haystack.length < 3) return [];
  const byLabel = new Map<string, PlaceOccurrence>();
  const skipDnipro = isKyivDniproDistrict(haystack);

  for (const entry of GAZETTEER) {
    if (skipDnipro && entry.label === "Dnipro") continue;
    const placeNorm = normalizePlaceKey(entry.name);
    if (isTooShortKey(placeNorm)) continue;
    if (!textHasExactPlace(haystack, placeNorm)) continue;
    const idx = haystack.indexOf(placeNorm);
    if (idx < 0) continue;
    const prev = byLabel.get(entry.label);
    if (prev && prev.index <= idx) continue;
    byLabel.set(entry.label, {
      index: idx,
      matchLen: placeNorm.length,
      hit: {
        label: entry.label,
        lat: entry.lat,
        lng: entry.lng,
        source: entry.source,
        precision: entry.precision,
      },
    });
  }
  return [...byLabel.values()];
}

/**
 * 글에 나온 도시·지역 이름이 몇 갈래인지. 여러 도시를 늘어놓은 하루치 정리 글이나
 * 여러 곳을 맞힌 보도를 한 점에 꿰지 않으려고 센다.
 */
export function countPlaceLabels(text: string): number {
  return new Set(collectPlaceOccurrences(text).map((o) => o.hit.label)).size;
}

/** 지명 바로 뒤에 붙은 한국어 조사 하나 (없으면 null) */
const JOSA_TARGET = /^(을|를|에서|에게|에)/; // 목적·처소 → 사건 대상/발생지
const JOSA_SUBJECT = /^(이|가)(?![가-힣])/; // 주격 → 행위자(공격 주체)
function immediateJosa(afterImm: string): "target" | "subject" | null {
  if (JOSA_TARGET.test(afterImm)) return "target";
  if (JOSA_SUBJECT.test(afterImm)) return "subject";
  return null;
}

/** 지명 주변 창(window)에 신호가 있는지 — 앞뒤 각각 확인 */
function windowAround(hay: string, index: number, len: number, span = 14): { before: string; after: string } {
  const before = hay.slice(Math.max(0, index - span), index);
  const after = hay.slice(index + len, index + len + span);
  return { before, after };
}

/**
 * 발생지 우선 매칭. 명확한 신호가 있을 때만 기존 최선과 다르게 고른다.
 */
export function resolveImpactPlace(
  text: string,
  regionHint?: TelegramAlertRegion,
): TelegramPlaceHit | null {
  const raw = text?.trim();
  if (!raw) return null;
  const fallback = resolveTelegramPlace(raw, regionHint);

  const occ = collectPlaceOccurrences(raw);
  if (occ.length <= 1) return fallback; // 지명 0~1개면 구분할 게 없음

  const haystack = normalizePlaceKey(raw);
  let best: { occ: PlaceOccurrence; score: number } | null = null;

  for (const o of occ) {
    const { before, after } = windowAround(haystack, o.index, o.matchLen);
    const afterImm = haystack.slice(o.index + o.matchLen);
    let score = 0;

    // 한국어 문법: 지명 바로 뒤 조사가 핵심 신호
    //  - 목적/처소격(을/를/에/에서) → 사건 대상·발생지 (강한 +)
    //  - 주격(이/가) → 행위자(공격 주체) → 발생지 아님 (강한 -)
    const josa = immediateJosa(afterImm);
    if (josa === "target") score += 3;
    else if (josa === "subject") score -= 3;

    // 영어 어순: 전치사 뒤(strike ON x) = 대상 / from·by = 출처
    if (IMPACT_CUE_EN.test(before)) score += 2;
    if (SOURCE_CUE_EN.test(before)) score -= 3;

    // 한국어 약한 보조: 근처에 공습·폭격 등 동사가 있으면 +1 (조사 없을 때 대비)
    if (josa == null && IMPACT_CUE_KO.test(after)) score += 1;

    // 도시(city)는 발생지일 확률↑ (약한 가중)
    if (o.hit.precision === "city") score += 1;

    if (!best || score > best.score) best = { occ: o, score };
  }

  // 신호가 뚜렷할 때만 override (score >= 2). 아니면 기존 최선 유지.
  if (best && best.score >= 2) return best.occ.hit;
  return fallback;
}

/**
 * «발사한 쪽» 지명 — 글에 출처 문법이 분명할 때만 돌려준다(보고서 지도용).
 *
 * 규칙(어느 나라든 같다):
 *  - 영어: 지명 앞 «from / by / launched from / fired from» 또는 지명 바로 뒤 «launched / fired / struck …»
 *    («was/were attacked» 같은 수동태는 출처가 아니다)
 *  - 한국어: 지명 뒤 주격·화제 조사(이/가/은/는) 또는 «에서/로부터» + 발사·공격 동사,
 *    «당했다/피격» 같은 피동 표현이 붙으면 출처가 아니다
 * 확실한 신호(점수 2 이상)가 없으면 null — 원점을 지어내지 않는다.
 */
export type OriginPlaceHit = {
  label: string;
  lat: number;
  lng: number;
  /** 출처 문법 점수 (2 이상일 때만 반환) */
  score: number;
};

const ORIGIN_BEFORE_EN =
  /\b(?:launched from|fired from|launched by|fired by|from|by|out of)\s+(?:the\s+)?(?:(?!(?:in|on|at|into|near|over|toward|towards|hit|hits|struck|strikes?|attack|attacked|targeted)\b)[\p{L}-]+\s+){0,2}$/iu;
const ORIGIN_AFTER_EN =
  /^(?:\s*,\s*)?(?:has\s+|had\s+|have\s+)?(?:[\p{L}-]+\s+){0,2}?(?:launched|launches|launching|fired|fires|firing|struck|strikes|attacked|attacks|hit|hits|targeted|bombed|bombard\w*|intercepted|intercepts)\b/iu;
const ORIGIN_PASSIVE_AFTER_EN = /^\s*(?:was|were|is|are|has been|have been|had been|got|gets|being)\b/iu;
const ORIGIN_KOREAN_JOSA = /^(?:이|가|은|는|측이|군이)(?![가-힣])/;
const ORIGIN_KOREAN_FROM = /^(?:에서|로부터)(?![가-힣])/;
const ORIGIN_PASSIVE_KO = /당했|당한|받았|맞았|피격|피습|공격받/;
const ORIGIN_FIRE_VERB = /\b(?:launched|launches|launching|fired|fires|firing|shot|struck|strikes|attacked|attacks|targeted|bombed|bombard\w*|intercepted|intercepts)\b|발사|쏘았|쐈|쏜|공격|타격|폭격|요격|격추/i;

export function resolveOriginPlace(text: string): OriginPlaceHit | null {
  const raw = text?.trim();
  if (!raw) return null;
  const hay = normalizePlaceKey(raw);
  if (hay.length < 3 || !ORIGIN_FIRE_VERB.test(hay)) return null;
  const occ = collectPlaceOccurrences(raw);
  if (occ.length === 0) return null;

  let best: { label: string; lat: number; lng: number; score: number } | null = null;
  for (const o of occ) {
    const { before, after } = windowAround(hay, o.index, o.matchLen, 44);
    const afterImm = hay.slice(o.index + o.matchLen);
    let score = 0;

    if (ORIGIN_BEFORE_EN.test(before)) score += 3;
    if (ORIGIN_AFTER_EN.test(after) && !ORIGIN_PASSIVE_AFTER_EN.test(afterImm)) score += 2;

    if (ORIGIN_KOREAN_FROM.test(afterImm) && ORIGIN_FIRE_VERB.test(hay.slice(o.index + o.matchLen, o.index + o.matchLen + 60))) {
      score += 3;
    } else if (ORIGIN_KOREAN_JOSA.test(afterImm)) {
      if (ORIGIN_PASSIVE_KO.test(hay.slice(o.index + o.matchLen, o.index + o.matchLen + 14))) {
        score -= 3;
      } else {
        score += 2;
      }
    }
    if (score <= 0) continue;
    if (!best || score > best.score) {
      best = { label: o.hit.label, lat: o.hit.lat, lng: o.hit.lng, score };
    }
  }
  return best && best.score >= 2 ? best : null;
}
