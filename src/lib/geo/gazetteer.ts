/**
 * 전역 공용 gazetteer — newfeedsI18n LOCATION_I18N / 지명 TITLE_PHRASE 를 승격.
 * 좌표는 기존 시드·공개 도시 중심으로만 채운다. 지명 매칭 실패 시 좌표를 지어내지 않는다.
 */
import type { ConflictTheater } from "@/lib/conflictEvents/types";
import { isContextRequiredPlaceWord, placeWordAllowed } from "@/lib/geo/ambiguousPlaceWords";

export type GazetteerPrecision = "city" | "region" | "country";

export type GazetteerEntry = {
  id: string;
  aliases: readonly string[];
  ko: string;
  en: string;
  lat: number;
  lng: number;
  theater: ConflictTheater;
  precision: GazetteerPrecision;
};

function e(
  id: string,
  aliases: string[],
  ko: string,
  en: string,
  lat: number,
  lng: number,
  theater: ConflictTheater,
  precision: GazetteerPrecision = "city",
): GazetteerEntry {
  const uniq = Array.from(new Set([id, ...aliases].map((a) => a.trim()).filter(Boolean)));
  return { id, aliases: uniq, ko, en, lat, lng, theater, precision };
}

/** 기존 LOCATION_I18N + 레바논/시리아/우크라이나/대만/한국 핵심 지명 */
export const GAZETTEER: readonly GazetteerEntry[] = [
  // —— 이란·걸프 (기존 LOCATION_I18N) ——
  e("iran", ["이란", "islamic republic of iran"], "이란", "Iran", 32.4279, 53.688, "iran", "country"),
  e("tehran", ["테헤란"], "테헤란", "Tehran", 35.6892, 51.389, "iran"),
  e("isfahan", ["esfahan", "이스파한"], "이스파한", "Isfahan", 32.6546, 51.668, "iran"),
  e("bushehr", ["부셰흐르"], "부셰흐르", "Bushehr", 28.9234, 50.8203, "iran"),
  e("bandar abbas", ["bandar", "반다르압바스", "반다르"], "반다르압바스", "Bandar Abbas", 27.1832, 56.2666, "iran"),
  e("hormuz", ["strait of hormuz", "호르무즈 해협", "호르무즈"], "호르무즈 해협", "Strait of Hormuz", 26.5667, 56.25, "iran", "region"),
  e("persian gulf", ["페르시아만"], "페르시아만", "Persian Gulf", 26.0, 52.0, "iran", "region"),
  e("gulf of oman", ["오만만"], "오만만", "Gulf of Oman", 24.5, 58.5, "iran", "region"),
  e("iraq", ["이라크"], "이라크", "Iraq", 33.2232, 43.6793, "iran", "country"),
  e("baghdad", ["바그다드"], "바그다드", "Baghdad", 33.3152, 44.3661, "iran"),
  e("natanz", ["나탄즈"], "나탄즈", "Natanz", 33.725, 51.726, "iran"),
  e("fordow", ["포르도"], "포르도", "Fordow", 34.8847, 50.9958, "iran"),
  e("kharg", ["하르그"], "하르그", "Kharg", 29.237, 50.314, "iran"),
  e("mashhad", ["마슈하드"], "마슈하드", "Mashhad", 36.2605, 59.6168, "iran"),
  e("shiraz", ["시라즈"], "시라즈", "Shiraz", 29.5918, 52.5837, "iran"),
  e("tabriz", ["타브리즈"], "타브리즈", "Tabriz", 38.0962, 46.2738, "iran"),
  e("kermanshah", ["케르만샤"], "케르만샤", "Kermanshah", 34.3142, 47.065, "iran"),
  e("israel", ["이스라엘"], "이스라엘", "Israel", 31.7683, 35.2137, "iran", "country"),
  e("tel aviv", ["텔아비브"], "텔아비브", "Tel Aviv", 32.0853, 34.7818, "iran"),
  e("jerusalem", ["예루살렘"], "예루살렘", "Jerusalem", 31.7683, 35.2137, "iran"),
  // —— 예멘–사우디 · 홍해 (2026-12-27 전장 칩 별도 전장으로 분리) ——
  e("red sea", ["홍해"], "홍해", "Red Sea", 20.0, 38.5, "yemen", "region"),
  e(
    "bab",
    ["bab el-mandeb", "bab el mandeb", "bab-el-mandeb", "바브엘만데브", "바브 엘 만데브", "バブ・エル・マンデブ", "曼德海峡", "Баб-эль-Мандеб", "باب المندب"],
    "바브엘만데브",
    "Bab el-Mandeb",
    12.5833,
    43.3333,
    "yemen",
    "region",
  ),
  e(
    "gulf of aden",
    ["아덴만", "gulf of aden", "アデン湾", "亚丁湾", "Аденский залив"],
    "아덴만",
    "Gulf of Aden",
    12.5,
    47.5,
    "yemen",
    "region",
  ),
  e(
    "gaza",
    ["가자", "gaza strip", "가자지구", "ガザ", "加沙", "сектор газа", "غزة"],
    "가자",
    "Gaza",
    31.5017,
    34.4668,
    "iran",
  ),
  e("rafah", ["라파", "ラファ", "拉法", "Рафах"], "라파", "Rafah", 31.2968, 34.2455, "iran"),
  e("yemen", ["예멘"], "예멘", "Yemen", 15.5527, 48.5164, "yemen", "country"),
  e("saudi arabia", ["사우디아라비아", "saudi"], "사우디아라비아", "Saudi Arabia", 23.8859, 45.0792, "yemen", "country"),
  // 예멘·사우디 주요 도시·시설 — GDELT·NewFeeds 머리글의 지명을 예멘–사우디 전장으로 묶는다
  e("sanaa", ["sana'a", "sana", "사나", "صنعاء"], "사나", "Sanaa", 15.3694, 44.191, "yemen"),
  e("hodeidah", ["hudaydah", "al hudaydah", "호데이다", "الحديدة"], "호데이다", "Hodeidah", 14.7978, 42.9545, "yemen"),
  e("aden", ["아덴", "عدن"], "아덴", "Aden", 12.7855, 45.0187, "yemen"),
  e("marib", ["마리브", "مأرب"], "마리브", "Marib", 15.4625, 45.3258, "yemen"),
  e("taiz", ["타이즈", "تعز"], "타이즈", "Taiz", 13.5795, 44.0209, "yemen"),
  e("saada", ["sa'dah", "사다", "صعدة"], "사다", "Saada", 16.9402, 43.7639, "yemen"),
  e("dhamar", ["다마르", "ذمار"], "다마르", "Dhamar", 14.5428, 44.4053, "yemen"),
  e("ibb", ["이브", "إب"], "이브", "Ibb", 13.9667, 44.1833, "yemen"),
  e("mukalla", ["al mukalla", "무칼라", "المكلا"], "무칼라", "Mukalla", 14.5425, 49.1242, "yemen"),
  e("riyadh", ["리야드", "الرياض"], "리야드", "Riyadh", 24.7136, 46.6753, "yemen"),
  e("jeddah", ["jiddah", "제다", "جدة"], "제다", "Jeddah", 21.4858, 39.1925, "yemen"),
  e("abqaiq", ["abqayq", "압카이크", "بقيق"], "압카이크", "Abqaiq", 25.937, 49.6776, "yemen"),
  e("dhahran", ["다란", "الظهران"], "다란", "Dhahran", 26.2361, 50.0393, "yemen"),
  e("yanbu", ["yanbu al bahr", "얀부", "ينبع"], "얀부", "Yanbu", 24.0895, 38.0618, "yemen"),
  e("jazan", ["jizan", "자잔", "جازان"], "자잔", "Jazan", 16.8892, 42.5511, "yemen"),
  e("abha", ["아브하", "أبها"], "아브하", "Abha", 18.2164, 42.5053, "yemen"),
  e("khamis mushait", ["khamis mushaiyt", "하미스무샤이트", "خميس مشيط"], "하미스무샤이트", "Khamis Mushait", 18.3, 42.7333, "yemen"),
  e("najran", ["나즈란", "نجران"], "나즈란", "Najran", 17.4917, 44.1322, "yemen"),
  e("ras tanura", ["라스타누라", "رأس تنورة"], "라스타누라", "Ras Tanura", 26.6435, 50.1594, "yemen"),
  e("bahrain", ["바레인"], "바레인", "Bahrain", 26.0667, 50.5577, "iran", "country"),
  e("qatar", ["카타르"], "카타르", "Qatar", 25.3548, 51.1839, "iran", "country"),
  e("uae", ["united arab emirates", "아랍에미리트"], "아랍에미리트", "UAE", 23.4241, 53.8478, "iran", "country"),
  e("kuwait", ["쿠웨이트"], "쿠웨이트", "Kuwait", 29.3117, 47.4818, "iran", "country"),
  e("turkey", ["튀르키예", "turkiye"], "튀르키예", "Turkey", 38.9637, 35.2433, "iran", "country"),
  e("afghanistan", ["아프가니스탄"], "아프가니스탄", "Afghanistan", 33.9391, 67.71, "iran", "country"),
  e("pakistan", ["파키스탄"], "파키스탄", "Pakistan", 30.3753, 69.3451, "iran", "country"),

  // —— 레바논 ——
  e("lebanon", ["레바논"], "레바논", "Lebanon", 33.8547, 35.8623, "lebanon", "country"),
  e("beirut", ["베이루트"], "베이루트", "Beirut", 33.8938, 35.5018, "lebanon"),
  e("tripoli lebanon", ["tripoli", "트리폴리"], "트리폴리", "Tripoli", 34.4333, 35.8333, "lebanon"),
  e("sidon", ["saida", "시돈"], "시돈", "Sidon", 33.5571, 35.3729, "lebanon"),
  e("tyre", ["sur lebanon", "티레"], "티레", "Tyre", 33.2704, 35.2038, "lebanon"),
  e("nabatieh", ["나바티예"], "나바티예", "Nabatieh", 33.3789, 35.4839, "lebanon"),
  e("baalbek", ["바알베크"], "바알베크", "Baalbek", 34.0058, 36.2181, "lebanon"),
  e("south lebanon", ["southern lebanon", "남레바논", "litani"], "남레바논", "South Lebanon", 33.27, 35.42, "lebanon", "region"),

  // —— 시리아 ——
  e("syria", ["시리아"], "시리아", "Syria", 34.8021, 38.9968, "syria", "country"),
  e("damascus", ["다마스쿠스"], "다마스쿠스", "Damascus", 33.5138, 36.2765, "syria"),
  e("aleppo", ["알레포"], "알레포", "Aleppo", 36.2021, 37.1343, "syria"),
  e("homs", ["홈스"], "홈스", "Homs", 34.7324, 36.7137, "syria"),
  e("idlib", ["이들리브"], "이들리브", "Idlib", 35.9306, 36.6339, "syria"),
  e("latakia", ["라타키아"], "라타키아", "Latakia", 35.5317, 35.79, "syria"),
  e("tartus", ["타르투스"], "타르투스", "Tartus", 34.889, 35.8866, "syria"),
  e("golan", ["골란", "quneitra", "쿠네이트라"], "골란", "Golan", 33.0, 35.75, "syria", "region"),
  e("deir ez-zor", ["deir ezzor", "데이르에조르"], "데이르에조르", "Deir ez-Zor", 35.3333, 40.15, "syria"),
  e("palmyra", ["tadmur", "팔미라"], "팔미라", "Palmyra", 34.5624, 38.284, "syria"),

  // —— 우크라이나·러시아 표적 (기존 타격 시드 좌표 재사용) ——
  e("ukraine", ["우크라이나"], "우크라이나", "Ukraine", 48.3794, 31.1656, "ukraine", "country"),
  e("kyiv", ["kiev", "키이우", "키예프"], "키이우", "Kyiv", 50.4501, 30.5234, "ukraine"),
  e("kharkiv", ["kharkov", "하르키우"], "하르키우", "Kharkiv", 49.9935, 36.2304, "ukraine"),
  e("odesa", ["odessa", "오데사"], "오데사", "Odesa", 46.4825, 30.7233, "ukraine"),
  e("dnipro", ["dnipropetrovsk", "드니프로"], "드니프로", "Dnipro", 48.4647, 35.0462, "ukraine"),
  e("lviv", ["리비우"], "리비우", "Lviv", 49.8397, 24.0297, "ukraine"),
  e("zaporizhzhia", ["zaporizhia", "자포리자"], "자포리자", "Zaporizhzhia", 47.8388, 35.1396, "ukraine"),
  e("mykolaiv", ["nikolaev", "미콜라이우"], "미콜라이우", "Mykolaiv", 46.975, 31.9946, "ukraine"),
  e("kherson", ["헤르손"], "헤르손", "Kherson", 46.6354, 32.6169, "ukraine"),
  e("donetsk", ["도네츠크"], "도네츠크", "Donetsk", 48.0159, 37.8028, "ukraine"),
  e("luhansk", ["루한스크"], "루한스크", "Luhansk", 48.574, 39.3078, "ukraine"),
  e("mariupol", ["마리우폴"], "마리우폴", "Mariupol", 47.0971, 37.5434, "ukraine"),
  e("bakhmut", ["바흐무트"], "바흐무트", "Bakhmut", 48.5956, 38.0005, "ukraine"),
  e("avdiivka", ["아브디이우카"], "아브디이우카", "Avdiivka", 48.1394, 37.7498, "ukraine"),
  e("pokrovsk", ["포크로우스크"], "포크로우스크", "Pokrovsk", 48.282, 37.1828, "ukraine"),
  e("crimea", ["krym", "크림"], "크림", "Crimea", 45.3453, 34.4997, "ukraine", "region"),
  e("sevastopol", ["세바스토폴"], "세바스토폴", "Sevastopol", 44.6166, 33.5254, "ukraine"),
  e("belgorod", ["벨고로드"], "벨고로드", "Belgorod", 50.5977, 36.5858, "ukraine"),
  e("kursk", ["쿠르스크"], "쿠르스크", "Kursk", 51.7304, 36.1926, "ukraine"),
  e("bryansk", ["브랸스크"], "브랸스크", "Bryansk", 53.2434, 34.364, "ukraine"),
  e("voronezh", ["보로네시"], "보로네시", "Voronezh", 51.672, 39.1843, "ukraine"),
  e("rostov", ["rostov-on-don", "로스토프"], "로스토프", "Rostov", 47.2357, 39.7015, "ukraine"),
  e("moscow", ["모스크바"], "모스크바", "Moscow", 55.7558, 37.6173, "ukraine"),
  e("engels", ["엥겔스"], "엥겔스", "Engels", 51.5013, 46.1258, "ukraine"),
  e("novorossiysk", ["노보로시스크"], "노보로시스크", "Novorossiysk", 44.7239, 37.7689, "ukraine"),
  e("tuapse", ["투압세"], "투압세", "Tuapse", 44.1053, 39.0803, "ukraine"),

  // —— 대만·동아시아 (중국 전장 시드 재사용) ——
  e("taiwan", ["대만"], "대만", "Taiwan", 23.6978, 120.9605, "taiwan", "country"),
  e(
    "taiwan strait",
    ["taiwan strait", "대만해협", "대만 해협", "台湾海峡", "台灣海峽", "Тайваньский пролив", "タイワン海峡"],
    "대만해협",
    "Taiwan Strait",
    24.5,
    119.5,
    "taiwan",
    "region",
  ),
  e("taipei", ["타이베이"], "타이베이", "Taipei", 25.033, 121.5654, "taiwan"),
  e("kaohsiung", ["가오슝"], "가오슝", "Kaohsiung", 22.6273, 120.3014, "taiwan"),
  e("kinmen", ["진먼"], "진먼", "Kinmen", 24.432, 118.317, "taiwan"),
  e("penghu", ["펑후"], "펑후", "Penghu", 23.571, 119.579, "taiwan"),
  e("bashi", ["bashi channel", "바시 해협"], "바시 해협", "Bashi Channel", 21.0, 121.5, "taiwan", "region"),

  // —— 남중국해 ——
  e("south china sea", ["남중국해", "south china sea"], "남중국해", "South China Sea", 12.0, 115.0, "south-china-sea", "region"),
  e("spratly", ["spratly islands", "난사", "스프래틀리"], "스프래틀리", "Spratly Islands", 10.0, 115.0, "south-china-sea", "region"),
  e("paracel", ["paracel islands", "시사", "파라셀", "호앙사"], "파라셀", "Paracel Islands", 16.5, 112.0, "south-china-sea", "region"),
  e("scarborough", ["scarborough shoal", "huangyan", "황옌다오", "스카버러"], "스카버러", "Scarborough Shoal", 15.15, 117.75, "south-china-sea"),
  e("west philippine sea", ["서필리핀해"], "서필리핀해", "West Philippine Sea", 15.0, 118.0, "south-china-sea", "region"),
  e("nine-dash", ["nine dash", "nine-dash line", "십단선", "구단선"], "구단선", "Nine-Dash Line", 12.0, 114.0, "south-china-sea", "region"),

  // —— 한국·북한 (미사일 시드 재사용) ——
  e("korea", ["한반도", "korean peninsula"], "한반도", "Korea", 38.0, 127.5, "korea", "country"),
  e("pyongyang", ["평양"], "평양", "Pyongyang", 39.0392, 125.7625, "korea"),
  e("sunan", ["순안"], "순안", "Sunan", 39.2, 125.67, "korea"),
  e("tongchang-ri", ["동창리"], "동창리", "Tongchang-ri", 39.66, 124.71, "korea"),
  e("sinpo", ["신포"], "신포", "Sinpo", 40.03, 128.18, "korea"),
  e("wonsan", ["원산", "kalma", "갈마"], "원산", "Wonsan", 39.15, 127.45, "korea"),
  e("sunchon", ["순천"], "순천", "Sunchon", 39.42, 125.93, "korea"),
  e("panghyon", ["방현"], "방현", "Panghyon", 39.88, 125.25, "korea"),
  e("punggye-ri", ["풍계리"], "풍계리", "Punggye-ri", 41.28, 129.09, "korea"),
  e("hwadae", ["화대"], "화대", "Hwadae", 40.8, 129.5, "korea"),
  e("kittaeryong", ["깃대령"], "깃대령", "Kittaeryong", 38.65, 127.1, "korea"),
  // —— 대북한 전략 거점 (좌표 출처는 src/data/dprkStrategicSites.ts) ——
  e("yongbyon", ["nyongbyon", "영변", "녕변", "영변 핵시설"], "영변", "Yongbyon", 39.8, 125.754, "korea"),
  // 동창리(서해위성발사장)는 worldPlaceMatch의 landmark(Sohae)가 이미 잡으므로 여기서는 두지 않는다.
  e("kangson", ["강선", "kangson enrichment"], "강선", "Kangson", 38.9292, 125.5781, "korea"),
  e("pyongsong", ["평성시", "pyongsong"], "평성", "Pyongsong", 39.2483, 125.8722, "korea"),
  e("kusong", ["구성시", "kusong"], "구성", "Kusong", 39.9792, 125.2521, "korea"),
  e("banghyon", ["방현동", "banghyon"], "방현", "Banghyon", 39.8912, 125.2347, "korea"),
  e("mayang-do", ["마양도", "mayangdo", "mayang-do"], "마양도", "Mayang-do", 39.9965, 128.1954, "korea"),
  e("kalma", ["갈마", "갈마비행장", "kalma airport", "kalma"], "갈마 비행장", "Kalma Airport", 39.1626, 127.4837, "korea"),
  e("rajin", ["나진", "나진항", "라진", "rason", "나선", "rajin port", "najin"], "나진", "Rajin (Najin)", 42.34, 130.3897, "korea"),
  e("khasan", ["하산", "하산역", "khasan border", "북러 국경"], "하산", "Khasan", 42.4308, 130.6434, "korea"),
  e("nampo", ["남포", "남포항", "남포시", "nampo port"], "남포", "Nampo", 38.7356, 125.4089, "korea"),
  e("chongjin", ["청진", "청진시", "청진항", "chongjin port"], "청진", "Chongjin", 41.7669, 129.7233, "korea"),
  e("manpo", ["만포", "만포시", "만포선"], "만포", "Manpo", 41.1547, 126.2877, "korea"),
  e("kanggye", ["강계", "강계시"], "강계", "Kanggye", 40.9704, 126.5806, "korea"),
  e("sinuiju", ["신의주", "신의주시", "신의주 국경"], "신의주", "Sinuiju", 40.1073, 124.4021, "korea"),
  e("dandong", ["단둥", "단둥시", "신압록강대교"], "단둥", "Dandong", 40.1211, 124.3943, "korea"),
  e("baengnyeong", ["백령도", "백령", "baengnyeongdo"], "백령도", "Baengnyeongdo", 37.9667, 124.65, "korea"),
  e("nll-west", ["northern limit line", "서해5도", "서해 NLL", "nll"], "서해5도·NLL", "West Sea NLL", 37.75, 124.9, "korea", "region"),
  e("taechon", ["태천", "태천군"], "태천", "Taechon", 39.9215, 125.4943, "korea"),
  e("seoul", ["서울"], "서울", "Seoul", 37.5665, 126.978, "korea"),
  e("yeonpyeong", ["연평"], "연평도", "Yeonpyeong", 37.667, 125.7, "korea"),
  e("dmz", ["demilitarized zone", "비무장지대"], "DMZ", "DMZ", 38.0, 127.0, "korea", "region"),
  e("east sea korea", ["동해", "east sea"], "동해", "East Sea", 38.5, 132.0, "korea", "region"),
  e("west sea korea", ["서해", "yellow sea", "황해"], "서해", "West Sea / Yellow Sea", 36.0, 124.0, "korea", "region"),
  e("south sea korea", ["남해", "korea strait", "대한해협"], "남해", "South Sea", 34.0, 128.0, "korea", "region"),

  // —— 쿠릴·북방영토 (공백 1순위) ——
  e("kuril", ["kurils", "kuril islands", "northern territories", "쿠릴", "북방영토", "북방 영토"], "쿠릴열도", "Kuril Islands", 45.0, 147.5, "kuril", "region"),
  e("iturup", ["etorofu", "이투루프", "에토로후"], "이투루프", "Iturup", 45.0, 147.9, "kuril"),
  e("kunashir", ["kunashiri", "쿠나시르", "구나시리"], "쿠나시르", "Kunashir", 44.1, 145.9, "kuril"),
  e("shikotan", ["시코탄"], "시코탄", "Shikotan", 43.8, 146.7, "kuril"),
  e("habomai", ["하보마이"], "하보마이", "Habomai", 43.4, 145.9, "kuril"),
  e("sakhalin", ["사할린"], "사할린", "Sakhalin", 51.0, 143.0, "kuril", "region"),
  e("okhotsk", ["sea of okhotsk", "오호츠크"], "오호츠크해", "Sea of Okhotsk", 55.0, 149.0, "kuril", "region"),

  // —— 일본·난세이제도 (JADIZ·대만 인접 서남제도) ——
  e("japan", ["일본"], "일본", "Japan", 36.2, 138.25, "japan", "country"),
  e("nansei", ["nansei islands", "ryukyu", "ryukyus", "난세이", "난세이제도", "난세이 제도", "류큐"], "난세이제도", "Nansei Islands", 26.5, 127.9, "japan", "region"),
  e("okinawa", ["오키나와", "okinawa prefecture"], "오키나와", "Okinawa", 26.5, 127.9, "japan", "region"),
  e("amami", ["amami oshima", "아마미", "아마미오시마"], "아마미", "Amami", 28.3, 129.5, "japan"),
  e("miyako", ["miyako-jima", "miyakojima", "미야코", "미야코지마"], "미야코", "Miyako", 24.8, 125.3, "japan"),
  e("yaeyama", ["야에야마"], "야에야마", "Yaeyama", 24.3, 124.0, "japan", "region"),
  e("ishigaki", ["이시가키"], "이시가키", "Ishigaki", 24.34, 124.16, "japan"),
  e("yonaguni", ["요나구니"], "요나구니", "Yonaguni", 24.45, 122.98, "japan"),
  e("senkaku", ["diaoyu", "diaoyu dao", "diaoyutai", "센카쿠", "댜오위", "댜오위다오", "댜오위타이", "尖閣"], "센카쿠/댜오위", "Senkaku / Diaoyu", 25.74, 123.47, "japan"),
  e("dokdo", ["takeshima", "liancourt", "liancourt rocks", "독도", "다케시마", "리앙쿠르"], "독도/다케시마", "Dokdo / Takeshima", 37.24, 131.87, "japan"),
  e("sea of japan", ["일본해", "sea of japan"], "일본해", "Sea of Japan", 40.0, 135.0, "japan", "region"),
  e("east china sea", ["동중국해", "east china sea"], "동중국해", "East China Sea", 30.0, 125.0, "japan", "region"),
  e("western pacific japan", ["서태평양", "일본 영해", "japanese territorial waters", "japan eez"], "서태평양·일본영해", "Western Pacific / Japan waters", 28.0, 140.0, "japan", "region"),
  e("tokyo", ["도쿄"], "도쿄", "Tokyo", 35.6762, 139.6503, "japan"),
  e("hokkaido", ["홋카이도"], "홋카이도", "Hokkaido", 43.2, 142.0, "japan", "region"),
  e("tsushima", ["쓰시마"], "쓰시마", "Tsushima", 34.2, 129.3, "japan"),

  // —— 발트·칼리닌그라드·수바우키 (공백 2순위) ——
  e("baltic", ["baltic sea", "발트해", "발트"], "발트해", "Baltic Sea", 56.0, 19.0, "baltic", "region"),
  e("kaliningrad", ["калининград", "칼리닌그라드", "koenigsberg", "königsberg"], "칼리닌그라드", "Kaliningrad", 54.7104, 20.4522, "baltic"),
  e("suwalki", ["suwałki", "수바우키", "suwalki gap", "suwałki gap"], "수바우키", "Suwałki", 54.1, 22.93, "baltic", "region"),
  e("vilnius", ["빌뉴스"], "빌뉴스", "Vilnius", 54.6872, 25.2797, "baltic"),
  e("riga", ["리가"], "리가", "Riga", 56.9496, 24.1052, "baltic"),
  e("tallinn", ["탈린"], "탈린", "Tallinn", 59.437, 24.7536, "baltic"),
  e("gdansk", ["gdańsk", "단치히", "그단스크"], "그단스크", "Gdansk", 54.352, 18.6466, "baltic"),
  e("szczecin", ["슈체친"], "슈체친", "Szczecin", 53.4285, 14.5528, "baltic"),
  e("gotland", ["고틀란드"], "고틀란드", "Gotland", 57.5, 18.55, "baltic"),
  e("bornholm", ["보른홀름"], "보른홀름", "Bornholm", 55.16, 14.94, "baltic"),
  e("svalbard", ["스발바르", "spitsbergen"], "스발바르", "Svalbard", 78.22, 15.65, "baltic", "region"),
  e("belarus", ["벨라루스", "belarus"], "벨라루스", "Belarus", 53.7098, 27.9534, "baltic", "country"),
  e("minsk", ["민스크"], "민스크", "Minsk", 53.9, 27.5667, "baltic"),
  e("poland", ["폴란드"], "폴란드", "Poland", 51.9194, 19.1451, "baltic", "country"),
  e("lithuania", ["리투아니아"], "리투아니아", "Lithuania", 55.1694, 23.8813, "baltic", "country"),
  e("latvia", ["라트비아"], "라트비아", "Latvia", 56.8796, 24.6032, "baltic", "country"),
  e("estonia", ["에스토니아"], "에스토니아", "Estonia", 58.5953, 25.0136, "baltic", "country"),

  // —— 흑해 (공백 3순위 · 우크라와 겹치면 도시 정밀도가 우선) ——
  e("black sea", ["흑해"], "흑해", "Black Sea", 43.5, 34.0, "black-sea", "region"),
  e("grain corridor", ["black sea grain", "곡물회랑", "곡물 회랑"], "흑해 곡물회랑", "Black Sea Grain Corridor", 44.5, 32.0, "black-sea", "region"),
  e("constanta", ["콘스탄차"], "콘스탄차", "Constanta", 44.1598, 28.6348, "black-sea"),
  e("varna", ["바르나"], "바르나", "Varna", 43.2141, 27.9147, "black-sea"),
  e("batumi", ["바투미"], "바투미", "Batumi", 41.6168, 41.6367, "black-sea"),
  e("poti", ["포티"], "포티", "Poti", 42.15, 41.67, "black-sea"),

  // —— 캅카스 (공백 4순위) ——
  e("caucasus", ["캅카스", "남캅카스", "south caucasus", "transcaucasus"], "캅카스", "Caucasus", 42.0, 45.0, "caucasus", "region"),
  e("azerbaijan", ["아제르바이잔"], "아제르바이잔", "Azerbaijan", 40.1431, 47.5769, "caucasus", "country"),
  e("armenia", ["아르메니아"], "아르메니아", "Armenia", 40.0691, 45.0382, "caucasus", "country"),
  e("georgia", ["조지아", "sakartvelo"], "조지아", "Georgia", 42.3154, 43.3569, "caucasus", "country"),
  e("baku", ["바쿠"], "바쿠", "Baku", 40.4093, 49.8671, "caucasus"),
  e("yerevan", ["예레반"], "예레반", "Yerevan", 40.1792, 44.4991, "caucasus"),
  e("tbilisi", ["트빌리시"], "트빌리시", "Tbilisi", 41.7151, 44.8271, "caucasus"),
  e("nagorno-karabakh", ["artsakh", "나고르노카라바흐", "카라바흐"], "나고르노카라바흐", "Nagorno-Karabakh", 39.8, 46.75, "caucasus", "region"),
  e("lachin", ["라친"], "라친", "Lachin", 39.6, 46.55, "caucasus"),
  e("zangezur", ["잔게주르", "syunik"], "잔게주르", "Zangezur", 39.2, 46.15, "caucasus", "region"),

  // —— 중앙아시아 (공백 5순위) ——
  e("central asia", ["중앙아시아", "central asia"], "중앙아시아", "Central Asia", 41.0, 64.0, "central-asia", "region"),
  e("kazakhstan", ["카자흐스탄"], "카자흐스탄", "Kazakhstan", 48.0196, 66.9237, "central-asia", "country"),
  e("uzbekistan", ["우즈베키스탄"], "우즈베키스탄", "Uzbekistan", 41.3775, 64.5853, "central-asia", "country"),
  e("kyrgyzstan", ["키르기스스탄", "키르기즈"], "키르기스스탄", "Kyrgyzstan", 41.2044, 74.7661, "central-asia", "country"),
  e("tajikistan", ["타지키스탄"], "타지키스탄", "Tajikistan", 38.861, 71.2761, "central-asia", "country"),
  e("turkmenistan", ["투르크메니스탄"], "투르크메니스탄", "Turkmenistan", 38.9697, 59.5563, "central-asia", "country"),
  e("astana", ["nur-sultan", "아스타나"], "아스타나", "Astana", 51.1694, 71.4491, "central-asia"),
  e("almaty", ["알마티"], "알마티", "Almaty", 43.222, 76.8512, "central-asia"),
  e("tashkent", ["타슈켄트"], "타슈켄트", "Tashkent", 41.2995, 69.2401, "central-asia"),
  e("bishkek", ["비슈케크"], "비슈케크", "Bishkek", 42.8746, 74.5698, "central-asia"),

  // —— 대러시아 전략 거점 (좌표 출처는 src/data/russiaOsintPlaces.ts, 2026-12-20 확인) ——
  e("severomorsk", ["североморск", "세베로모르스크", "northern fleet hq"], "세베로모르스크", "Severomorsk", 69.0667, 33.4167, "ukraine"),
  e("gadzhiyevo", ["гаджиево", "가지예보", "yagelnaya"], "가지예보", "Gadzhiyevo", 69.2503, 33.315, "ukraine"),
  e("vidyayevo", ["видиево", "비댜예보", "ura bay"], "비댜예보", "Vidyayevo", 69.3167, 32.8, "ukraine"),
  e("murmansk", ["мурманск", "무르만스크"], "무르만스크", "Murmansk", 68.9706, 33.075, "ukraine"),
  e("olenya", ["оленья", "올레냐", "olenya air base"], "올레냐 기지", "Olenya air base", 68.1517, 33.465, "ukraine"),
  e("plesetsk", ["плесецк", "플레세츠크"], "플레세츠크", "Plesetsk", 62.9256, 40.5778, "ukraine"),
  e("kapustin-yar", ["капустин яр", "카푸스틴야르"], "카푸스틴야르", "Kapustin Yar", 48.59, 45.72, "ukraine"),
  e("vostochny", ["восточный", "보스토치니", "vostochny cosmodrome"], "보스토치니 우주기지", "Vostochny Cosmodrome", 51.8846, 128.3348, "ukraine"),
  e("dombarovsky", ["домбаровский", "돔바롭스키", "yasny", "ясный"], "돔바롭스키", "Dombarovsky", 51.0489, 59.8533, "ukraine"),
  e("alabuga", ["алабуга", "알라부가", "yelabuga", "елабуга", "옐라부가"], "알라부가", "Alabuga", 55.8214, 52.0482, "ukraine"),
  e("uralvagonzavod", ["уралвагонзавод", "우랄바곤자보드", "nizhny tagil", "нижний тагил"], "우랄바곤자보드", "Uralvagonzavod", 57.9246, 60.0954, "ukraine"),
  e("sarov", ["саров", "사로프", "vniief"], "사로프", "Sarov", 54.9236, 43.3417, "ukraine"),
  e("severodvinsk", ["северодвинск", "세베로드빈스크", "sevmash", "севмаш"], "세베로드빈스크", "Severodvinsk", 64.5667, 39.8667, "ukraine"),
  e("izhevsk", ["ижевск", "이젭스크", "kalashnikov"], "이젭스크", "Izhevsk", 56.8375, 53.1825, "ukraine"),
  e("vilyuchinsk", ["вилючинск", "빌류친스크", "rybachiy", "рыбачий"], "빌류친스크", "Vilyuchinsk", 52.9306, 158.4028, "ukraine"),
  e("petropavlovsk-kamchatsky", ["петропавловск-камчатский", "페트로파블롭스크"], "페트로파블롭스크캄차츠키", "Petropavlovsk-Kamchatsky", 53.0167, 158.65, "ukraine"),
  e("vladivostok", ["владивосток", "블라디보스토크", "pacific fleet"], "블라디보스토크", "Vladivostok", 43.115, 131.8853, "ukraine"),
  e("ust-luga", ["усть-луга", "우스트루가"], "우스트루가", "Ust-Luga", 59.6603, 28.2769, "baltic"),
  e("primorsk", ["приморск", "프리모르스크"], "프리모르스크", "Primorsk", 60.3667, 28.6167, "baltic"),
  e("sabetta", ["сабетта", "사베타", "yamal lng"], "사베타", "Sabetta", 71.2733, 72.0725, "ukraine"),
  e("nagurskoye", ["нагурское", "나구르스코예", "alexandra land"], "나구르스코예", "Nagurskoye", 80.7986, 47.4797, "ukraine"),
  e("kotelny-temp", ["котельный", "코텔니", "temp air base"], "코텔니(템프)", "Kotelny (Temp air base)", 75.7667, 137.58, "ukraine"),
  e("tiksi", ["тикси", "틱시"], "틱시", "Tiksi", 71.65, 128.8667, "ukraine"),
  e("astrakhan", ["астрахань", "아스트라한"], "아스트라한", "Astrakhan", 46.35, 48.035, "ukraine"),
  e("iturup", ["итуруп", "이투루프", "burevestnik", "буревестник"], "이투루프", "Iturup", 44.92, 147.6217, "kuril"),
  e("tartus", ["тартус", "타르투스"], "타르투스", "Tartus", 34.8833, 35.8833, "syria"),
  e("khmeimim", ["хмеймим", "흐메이밈", "hmeimim"], "흐메이밈", "Khmeimim", 35.4117, 35.945, "syria"),
];

const SPECIFICITY: Record<GazetteerPrecision, number> = {
  city: 3,
  region: 2,
  country: 1,
};

function escapeRe(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function aliasHits(haystack: string, alias: string): boolean {
  const trimmed = alias.trim();
  if (!trimmed) return false;
  // 「tyre」(타이어)·「صور」(사진들)처럼 흔한 낱말과 같은 별칭은 그 지역 단서가 같은 글에 있어야 지명이다
  if (!placeWordAllowed(trimmed, haystack)) return false;
  if (/[a-z]/i.test(trimmed) && !/[가-힣]/.test(trimmed)) {
    const re = new RegExp(`\\b${escapeRe(trimmed)}\\b`, "i");
    return re.test(haystack);
  }
  return haystack.toLowerCase().includes(trimmed.toLowerCase());
}

export function matchGazetteer(text: string): GazetteerEntry | null {
  const blob = text.trim();
  if (!blob) return null;
  let best: { entry: GazetteerEntry; aliasLen: number; spec: number } | null = null;
  for (const entry of GAZETTEER) {
    for (const alias of entry.aliases) {
      if (!aliasHits(blob, alias)) continue;
      const spec = SPECIFICITY[entry.precision];
      const aliasLen = alias.length;
      if (
        !best ||
        spec > best.spec ||
        (spec === best.spec && aliasLen > best.aliasLen)
      ) {
        best = { entry, aliasLen, spec };
      }
    }
  }
  return best?.entry ?? null;
}

/**
 * 글에 나온 지명 전부 — 위치 검증(`geoVerify`)이 좌표와 본문 지명을 하나씩 대조할 때 쓴다.
 * 같은 항목은 한 번만, 나라 단위는 뺀다(나라 중심은 사건 자리가 아니다).
 */
export function matchGazetteerAll(text: string): GazetteerEntry[] {
  const blob = text.trim();
  if (!blob) return [];
  const out: GazetteerEntry[] = [];
  for (const entry of GAZETTEER) {
    if (entry.precision === "country") continue;
    if (entry.aliases.some((alias) => aliasHits(blob, alias))) out.push(entry);
  }
  return out;
}

/** newfeedsI18n 하위 호환 — 소문자 키 → ko/en */
export const LOCATION_I18N: Record<string, { ko: string; en: string }> = (() => {
  const out: Record<string, { ko: string; en: string }> = {};
  for (const entry of GAZETTEER) {
    const labels = { ko: entry.ko, en: entry.en };
    out[entry.id] = labels;
    for (const alias of entry.aliases) {
      out[alias.toLowerCase()] = labels;
    }
  }
  return out;
})();

/** 영문 헤드라인 지명 → 한국어. 긴 구문 우선. */
export const PLACE_TITLE_PHRASE_KO: [RegExp, string][] = GAZETTEER.flatMap((entry) =>
  entry.aliases
    // 흔한 낱말과 같은 별칭은 문맥을 못 보는 일괄 치환에서 뺀다(「burning tyre」가 「burning 티레」가 된다)
    .filter((alias) => /[a-z]/i.test(alias) && alias.length >= 3 && !isContextRequiredPlaceWord(alias))
    .map((alias): [RegExp, string] => [
      new RegExp(`\\b${escapeRe(alias)}\\b`, "gi"),
      entry.ko,
    ]),
).sort((a, b) => b[0].source.length - a[0].source.length);

export function gazetteerById(id: string): GazetteerEntry | undefined {
  return GAZETTEER.find((entry) => entry.id === id);
}

/**
 * 해역·해협처럼 "지명 하나가 곳 사건의 자리"가 되는 곳.
 * 도시가 아니어도 속보 본문에서 이 이름이 보이면 그 자리를 속보 위치로 쓴다.
 * 나라 이름(중심 좌표)은 여기에 넣지 않는다 — 나라 하나로 지도 핀을 찍으면 사건 자리가 아니다.
 */
export const MARITIME_PLACE_IDS: ReadonlySet<string> = new Set([
  "hormuz",
  "bab",
  "gulf of aden",
  "red sea",
  "persian gulf",
  "gulf of oman",
  "black sea",
  "baltic",
  "taiwan strait",
  "bashi",
  "south china sea",
]);
