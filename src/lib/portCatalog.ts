/**
 * 전 세계 주요 상업·에너지 항구 목록 — 항로 확인의 출발·도착 후보.
 *
 * 좌표는 공개 지도 기준 항만 위치의 근사치다. `gateway`는 seaRoutes의 길목 노드로,
 * 항구에서 그 노드까지는 바다만 따라 우회한 접근로(legToNode)를 쓴다.
 * 목록에 없는 항구는 /api/port-search(지오코딩)로 찾아 같은 방식으로 잇는다.
 */

import type { SeaPortPoint } from "@/lib/seaRoutes";

export type Port = {
  id: string;
  ko: string;
  en: string;
  countryKo: string;
  countryEn: string;
  lat: number;
  lng: number;
  /** seaRoutes 길목 노드 id */
  gateway: string;
  /** 검색용 별칭 (한·영) */
  alias?: readonly string[];
  /** 큰 항구 — 검색 결과 정렬에서 위로 */
  major?: boolean;
};

export const PORTS: readonly Port[] = [
  // 대한민국
  { id: "ulsan", ko: "울산", en: "Ulsan", countryKo: "대한민국", countryEn: "South Korea", lat: 35.5, lng: 129.38, gateway: "korea-east", alias: ["울산항", "온산", "Ulsan Port"], major: true },
  { id: "busan", ko: "부산", en: "Busan", countryKo: "대한민국", countryEn: "South Korea", lat: 35.1, lng: 129.04, gateway: "korea-strait", alias: ["부산항", "부산신항", "Busan New Port", "Pusan"], major: true },
  { id: "incheon", ko: "인천", en: "Incheon", countryKo: "대한민국", countryEn: "South Korea", lat: 37.45, lng: 126.6, gateway: "yellow-sea", alias: ["인천항", "Inchon"], major: true },
  { id: "gwangyang", ko: "광양", en: "Gwangyang", countryKo: "대한민국", countryEn: "South Korea", lat: 34.9, lng: 127.7, gateway: "korea-strait", alias: ["광양항", "여수", "Yeosu"], major: true },
  { id: "pohang", ko: "포항", en: "Pohang", countryKo: "대한민국", countryEn: "South Korea", lat: 36.03, lng: 129.38, gateway: "korea-east", alias: ["포항항"] },
  { id: "daesan", ko: "대산", en: "Daesan", countryKo: "대한민국", countryEn: "South Korea", lat: 36.95, lng: 126.35, gateway: "yellow-sea", alias: ["대산항"] },
  { id: "pyeongtaek", ko: "평택·당진", en: "Pyeongtaek", countryKo: "대한민국", countryEn: "South Korea", lat: 36.97, lng: 126.82, gateway: "yellow-sea", alias: ["평택항", "당진", "Dangjin"] },

  // 일본
  { id: "yokohama", ko: "요코하마", en: "Yokohama", countryKo: "일본", countryEn: "Japan", lat: 35.45, lng: 139.66, gateway: "japan-e", alias: ["요코하마항", "도쿄", "Tokyo", "Tokyo Bay"], major: true },
  { id: "nagoya", ko: "나고야", en: "Nagoya", countryKo: "일본", countryEn: "Japan", lat: 34.99, lng: 136.86, gateway: "japan-e", alias: ["나고야항"], major: true },
  { id: "osaka", ko: "오사카", en: "Osaka", countryKo: "일본", countryEn: "Japan", lat: 34.65, lng: 135.43, gateway: "japan-e", alias: ["고베", "Kobe", "한신"] },
  { id: "kitakyushu", ko: "기타큐슈", en: "Kitakyushu", countryKo: "일본", countryEn: "Japan", lat: 33.9, lng: 130.9, gateway: "japan-sea-c", alias: ["모지", "Moji"] },
  { id: "niigata", ko: "니가타", en: "Niigata", countryKo: "일본", countryEn: "Japan", lat: 37.9, lng: 139.05, gateway: "japan-sea-c", alias: ["니가타항"] },
  { id: "chiba", ko: "지바", en: "Chiba", countryKo: "일본", countryEn: "Japan", lat: 35.6, lng: 140.1, gateway: "japan-e" },

  // 중국
  { id: "shanghai", ko: "상하이", en: "Shanghai", countryKo: "중국", countryEn: "China", lat: 31.23, lng: 121.49, gateway: "ecs", alias: ["상해", "양산", "Yangshan"], major: true },
  { id: "ningbo", ko: "닝보·저우산", en: "Ningbo", countryKo: "중국", countryEn: "China", lat: 29.87, lng: 121.55, gateway: "ecs", alias: ["닝보", "Zhoushan", "저우산"], major: true },
  { id: "shenzhen", ko: "선전", en: "Shenzhen", countryKo: "중국", countryEn: "China", lat: 22.5, lng: 113.9, gateway: "pearl-river", alias: ["옌티엔", "Yantian", "선전항"], major: true },
  { id: "guangzhou", ko: "광저우", en: "Guangzhou", countryKo: "중국", countryEn: "China", lat: 22.75, lng: 113.6, gateway: "pearl-river", alias: ["난사", "Nansha", "황푸", "Huangpu"], major: true },
  { id: "hong-kong", ko: "홍콩", en: "Hong Kong", countryKo: "홍콩", countryEn: "Hong Kong", lat: 22.3, lng: 114.15, gateway: "hong-kong-sea", alias: ["Hongkong", "콰이칭"], major: true },
  { id: "qingdao", ko: "칭다오", en: "Qingdao", countryKo: "중국", countryEn: "China", lat: 36.07, lng: 120.32, gateway: "yellow-sea", alias: ["칭다오항"], major: true },
  { id: "tianjin", ko: "톈진", en: "Tianjin", countryKo: "중국", countryEn: "China", lat: 38.98, lng: 117.7, gateway: "bohai", alias: ["신강", "Xingang", "톈진항"], major: true },
  { id: "dalian", ko: "다롄", en: "Dalian", countryKo: "중국", countryEn: "China", lat: 38.92, lng: 121.63, gateway: "bohai", alias: ["대련"] },
  { id: "xiamen", ko: "샤먼", en: "Xiamen", countryKo: "중국", countryEn: "China", lat: 24.45, lng: 118.07, gateway: "taiwan-strait", alias: ["하문"] },
  { id: "yantai", ko: "옌타이", en: "Yantai", countryKo: "중국", countryEn: "China", lat: 37.55, lng: 121.4, gateway: "bohai" },
  { id: "rizhao", ko: "르자오", en: "Rizhao", countryKo: "중국", countryEn: "China", lat: 35.4, lng: 119.32, gateway: "yellow-sea" },
  { id: "zhanjiang", ko: "잔장", en: "Zhanjiang", countryKo: "중국", countryEn: "China", lat: 21.2, lng: 110.4, gateway: "south-china" },
  { id: "lianyungang", ko: "롄윈강", en: "Lianyungang", countryKo: "중국", countryEn: "China", lat: 34.75, lng: 119.37, gateway: "yellow-sea" },
  { id: "fuzhou", ko: "푸저우", en: "Fuzhou", countryKo: "중국", countryEn: "China", lat: 26.03, lng: 119.6, gateway: "taiwan-strait" },

  // 대만
  { id: "kaohsiung", ko: "가오슝", en: "Kaohsiung", countryKo: "대만", countryEn: "Taiwan", lat: 22.6, lng: 120.28, gateway: "taiwan-strait", alias: ["고웅"], major: true },
  { id: "keelung", ko: "지룽", en: "Keelung", countryKo: "대만", countryEn: "Taiwan", lat: 25.15, lng: 121.75, gateway: "taiwan-n", alias: ["기륭"] },
  { id: "taichung", ko: "타이중", en: "Taichung", countryKo: "대만", countryEn: "Taiwan", lat: 24.3, lng: 120.5, gateway: "taiwan-strait" },

  // 동남아
  { id: "singapore", ko: "싱가포르", en: "Singapore", countryKo: "싱가포르", countryEn: "Singapore", lat: 1.26, lng: 103.85, gateway: "singapore", alias: ["싱가폴"], major: true },
  { id: "port-klang", ko: "포트클랑", en: "Port Klang", countryKo: "말레이시아", countryEn: "Malaysia", lat: 3.0, lng: 101.36, gateway: "malacca", alias: ["클랑"] },
  { id: "tanjung-pelepas", ko: "탄중펠레파스", en: "Tanjung Pelepas", countryKo: "말레이시아", countryEn: "Malaysia", lat: 1.36, lng: 103.55, gateway: "singapore", alias: ["PTP"] },
  { id: "laem-chabang", ko: "람차방", en: "Laem Chabang", countryKo: "태국", countryEn: "Thailand", lat: 13.08, lng: 100.88, gateway: "gulf-thailand", major: true },
  { id: "bangkok", ko: "방콕", en: "Bangkok", countryKo: "태국", countryEn: "Thailand", lat: 13.55, lng: 100.58, gateway: "gulf-thailand" },
  { id: "ho-chi-minh", ko: "호찌민", en: "Ho Chi Minh City", countryKo: "베트남", countryEn: "Vietnam", lat: 10.7, lng: 106.75, gateway: "natuna", alias: ["HCMC", "깟라이", "Cat Lai", "사이공"], major: true },
  { id: "haiphong", ko: "하이퐁", en: "Haiphong", countryKo: "베트남", countryEn: "Vietnam", lat: 20.85, lng: 106.7, gateway: "south-china", alias: ["Hai Phong"] },
  { id: "manila", ko: "마닐라", en: "Manila", countryKo: "필리핀", countryEn: "Philippines", lat: 14.6, lng: 120.95, gateway: "sc-east", major: true },
  { id: "jakarta", ko: "자카르타", en: "Jakarta", countryKo: "인도네시아", countryEn: "Indonesia", lat: -6.1, lng: 106.88, gateway: "sunda", alias: ["탄중프리오크", "Tanjung Priok"], major: true },
  { id: "surabaya", ko: "수라바야", en: "Surabaya", countryKo: "인도네시아", countryEn: "Indonesia", lat: -7.2, lng: 112.72, gateway: "lombok", alias: ["탄중페락", "Tanjung Perak"] },
  { id: "medan", ko: "메단", en: "Medan", countryKo: "인도네시아", countryEn: "Indonesia", lat: 3.78, lng: 98.68, gateway: "malacca-w", alias: ["벨라완", "Belawan"] },
  { id: "batam", ko: "바탐", en: "Batam", countryKo: "인도네시아", countryEn: "Indonesia", lat: 1.12, lng: 104.03, gateway: "singapore" },

  // 남아시아
  { id: "mumbai", ko: "뭄바이", en: "Mumbai", countryKo: "인도", countryEn: "India", lat: 18.95, lng: 72.84, gateway: "indian-n", alias: ["JNPT", "나바셰바", "Nhava Sheva", "봄베이"], major: true },
  { id: "mundra", ko: "문드라", en: "Mundra", countryKo: "인도", countryEn: "India", lat: 22.74, lng: 69.7, gateway: "indian-n" },
  { id: "chennai", ko: "첸나이", en: "Chennai", countryKo: "인도", countryEn: "India", lat: 13.1, lng: 80.3, gateway: "bay-bengal", alias: ["마드라스"] },
  { id: "kolkata", ko: "콜카타", en: "Kolkata", countryKo: "인도", countryEn: "India", lat: 22.55, lng: 88.3, gateway: "bay-bengal-n", alias: ["할디아", "Haldia"] },
  { id: "visakhapatnam", ko: "비샤카파트남", en: "Visakhapatnam", countryKo: "인도", countryEn: "India", lat: 17.7, lng: 83.3, gateway: "bay-bengal", alias: ["비자그"] },
  { id: "colombo", ko: "콜롬보", en: "Colombo", countryKo: "스리랑카", countryEn: "Sri Lanka", lat: 6.95, lng: 79.85, gateway: "sri-lanka-s", major: true },
  { id: "chittagong", ko: "치타공", en: "Chittagong", countryKo: "방글라데시", countryEn: "Bangladesh", lat: 22.3, lng: 91.8, gateway: "bay-bengal-n", alias: ["Chattogram"] },
  { id: "karachi", ko: "카라치", en: "Karachi", countryKo: "파키스탄", countryEn: "Pakistan", lat: 24.85, lng: 66.98, gateway: "indian-n", alias: ["카심", "Port Qasim"] },
  { id: "gwadar", ko: "과다르", en: "Gwadar", countryKo: "파키스탄", countryEn: "Pakistan", lat: 25.12, lng: 62.33, gateway: "arabian-c" },

  // 중동
  { id: "ras-tanura", ko: "라스타누라", en: "Ras Tanura", countryKo: "사우디아라비아", countryEn: "Saudi Arabia", lat: 26.65, lng: 50.16, gateway: "gulf-mid", major: true },
  { id: "juaymah", ko: "주아이마", en: "Juaymah", countryKo: "사우디아라비아", countryEn: "Saudi Arabia", lat: 26.9, lng: 50.2, gateway: "gulf-mid" },
  { id: "ras-laffan", ko: "라스라판", en: "Ras Laffan", countryKo: "카타르", countryEn: "Qatar", lat: 25.9, lng: 51.55, gateway: "gulf-mid", major: true },
  { id: "jebel-ali", ko: "제벨알리", en: "Jebel Ali", countryKo: "아랍에미리트", countryEn: "United Arab Emirates", lat: 25.01, lng: 55.06, gateway: "gulf-mid", alias: ["두바이", "Dubai"], major: true },
  { id: "shuaiba", ko: "쿠웨이트(슈와이바)", en: "Kuwait (Shuaiba)", countryKo: "쿠웨이트", countryEn: "Kuwait", lat: 29.03, lng: 48.17, gateway: "gulf-n", alias: ["쿠웨이트", "Kuwait"] },
  { id: "basrah", ko: "바스라", en: "Basrah", countryKo: "이라크", countryEn: "Iraq", lat: 29.7, lng: 48.8, gateway: "gulf-n", alias: ["Basra Oil Terminal", "바스라"] },
  { id: "bandar-abbas", ko: "반다르아바스", en: "Bandar Abbas", countryKo: "이란", countryEn: "Iran", lat: 27.1, lng: 56.1, gateway: "hormuz-w", major: true },
  { id: "bandar-imam", ko: "반다르이맘", en: "Bandar Imam Khomeini", countryKo: "이란", countryEn: "Iran", lat: 30.4, lng: 49.1, gateway: "gulf-n", alias: ["이맘 호메이니", "Imam Khomeini"] },
  { id: "fujairah", ko: "푸자이라", en: "Fujairah", countryKo: "아랍에미리트", countryEn: "United Arab Emirates", lat: 25.12, lng: 56.37, gateway: "hormuz-e", major: true },
  { id: "khor-fakkan", ko: "호르파칸", en: "Khor Fakkan", countryKo: "아랍에미리트", countryEn: "United Arab Emirates", lat: 25.35, lng: 56.38, gateway: "hormuz-e" },
  { id: "sohar", ko: "소하르", en: "Sohar", countryKo: "오만", countryEn: "Oman", lat: 24.5, lng: 56.7, gateway: "oman" },
  { id: "muscat", ko: "무스카트", en: "Muscat", countryKo: "오만", countryEn: "Oman", lat: 23.62, lng: 58.6, gateway: "oman" },
  { id: "salalah", ko: "살랄라", en: "Salalah", countryKo: "오만", countryEn: "Oman", lat: 16.95, lng: 54.0, gateway: "salalah-off" },
  { id: "aden", ko: "아덴", en: "Aden", countryKo: "예멘", countryEn: "Yemen", lat: 12.8, lng: 45.0, gateway: "aden" },
  { id: "hodeidah", ko: "호데이다", en: "Hodeidah", countryKo: "예멘", countryEn: "Yemen", lat: 14.8, lng: 42.95, gateway: "red-sea-s" },
  { id: "jeddah", ko: "제다", en: "Jeddah", countryKo: "사우디아라비아", countryEn: "Saudi Arabia", lat: 21.5, lng: 39.15, gateway: "red-sea-c", major: true },
  { id: "yanbu", ko: "얀부", en: "Yanbu", countryKo: "사우디아라비아", countryEn: "Saudi Arabia", lat: 24.1, lng: 38.1, gateway: "red-sea-n" },
  { id: "port-sudan", ko: "포트수단", en: "Port Sudan", countryKo: "수단", countryEn: "Sudan", lat: 19.6, lng: 37.2, gateway: "red-sea-c" },
  { id: "djibouti", ko: "지부티", en: "Djibouti", countryKo: "지부티", countryEn: "Djibouti", lat: 11.6, lng: 43.15, gateway: "bab" },
  { id: "aqaba", ko: "아카바", en: "Aqaba", countryKo: "요르단", countryEn: "Jordan", lat: 29.5, lng: 35.0, gateway: "red-sea-n" },
  { id: "suez", ko: "수에즈", en: "Suez", countryKo: "이집트", countryEn: "Egypt", lat: 29.95, lng: 32.55, gateway: "suez" },
  { id: "port-said", ko: "포트사이드", en: "Port Said", countryKo: "이집트", countryEn: "Egypt", lat: 31.26, lng: 32.3, gateway: "port-said" },
  { id: "alexandria", ko: "알렉산드리아", en: "Alexandria", countryKo: "이집트", countryEn: "Egypt", lat: 31.2, lng: 29.9, gateway: "med-e" },
  { id: "damietta", ko: "다미에타", en: "Damietta", countryKo: "이집트", countryEn: "Egypt", lat: 31.5, lng: 31.8, gateway: "port-said" },
  { id: "iskenderun", ko: "이스켄데룬", en: "Iskenderun", countryKo: "튀르키예", countryEn: "Türkiye", lat: 36.6, lng: 36.2, gateway: "levant" },
  { id: "mersin", ko: "메르신", en: "Mersin", countryKo: "튀르키예", countryEn: "Türkiye", lat: 36.8, lng: 34.65, gateway: "levant" },
  { id: "haifa", ko: "하이파", en: "Haifa", countryKo: "이스라엘", countryEn: "Israel", lat: 32.82, lng: 34.99, gateway: "levant" },
  { id: "beirut", ko: "베이루트", en: "Beirut", countryKo: "레바논", countryEn: "Lebanon", lat: 33.9, lng: 35.5, gateway: "levant" },

  // 유럽
  { id: "rotterdam", ko: "로테르담", en: "Rotterdam", countryKo: "네덜란드", countryEn: "Netherlands", lat: 51.95, lng: 4.14, gateway: "north-sea-s", alias: ["로테르담항"], major: true },
  { id: "antwerp", ko: "앤트워프", en: "Antwerp", countryKo: "벨기에", countryEn: "Belgium", lat: 51.26, lng: 4.4, gateway: "north-sea-s", alias: ["Antwerpen", "앤트베르펜"], major: true },
  { id: "hamburg", ko: "함부르크", en: "Hamburg", countryKo: "독일", countryEn: "Germany", lat: 53.55, lng: 9.95, gateway: "german-bight", major: true },
  { id: "bremerhaven", ko: "브레머하펜", en: "Bremerhaven", countryKo: "독일", countryEn: "Germany", lat: 53.55, lng: 8.55, gateway: "german-bight", alias: ["브레멘", "Bremen"] },
  { id: "le-havre", ko: "르아브르", en: "Le Havre", countryKo: "프랑스", countryEn: "France", lat: 49.48, lng: 0.1, gateway: "channel", major: true },
  { id: "dunkirk", ko: "됭케르크", en: "Dunkirk", countryKo: "프랑스", countryEn: "France", lat: 51.03, lng: 2.37, gateway: "dover", alias: ["Dunkerque"] },
  { id: "felixstowe", ko: "펠릭스토우", en: "Felixstowe", countryKo: "영국", countryEn: "United Kingdom", lat: 51.96, lng: 1.32, gateway: "dover", major: true },
  { id: "southampton", ko: "사우샘프턴", en: "Southampton", countryKo: "영국", countryEn: "United Kingdom", lat: 50.9, lng: -1.4, gateway: "channel" },
  { id: "london", ko: "런던", en: "London", countryKo: "영국", countryEn: "United Kingdom", lat: 51.5, lng: 0.5, gateway: "channel", alias: ["템스", "Thames", "Tilbury"] },
  { id: "liverpool", ko: "리버풀", en: "Liverpool", countryKo: "영국", countryEn: "United Kingdom", lat: 53.4, lng: -3.0, gateway: "channel-w" },
  { id: "gothenburg", ko: "예테보리", en: "Gothenburg", countryKo: "스웨덴", countryEn: "Sweden", lat: 57.7, lng: 11.9, gateway: "kattegat", alias: ["Göteborg"] },
  { id: "oslo", ko: "오슬로", en: "Oslo", countryKo: "노르웨이", countryEn: "Norway", lat: 59.9, lng: 10.7, gateway: "skagerrak" },
  { id: "copenhagen", ko: "코펜하겐", en: "Copenhagen", countryKo: "덴마크", countryEn: "Denmark", lat: 55.7, lng: 12.6, gateway: "kattegat", alias: ["København"] },
  { id: "gdansk", ko: "그단스크", en: "Gdansk", countryKo: "폴란드", countryEn: "Poland", lat: 54.4, lng: 18.7, gateway: "baltic-w" },
  { id: "klaipeda", ko: "클라이페다", en: "Klaipeda", countryKo: "리투아니아", countryEn: "Lithuania", lat: 55.7, lng: 21.1, gateway: "baltic-c" },
  { id: "riga", ko: "리가", en: "Riga", countryKo: "라트비아", countryEn: "Latvia", lat: 57.0, lng: 24.1, gateway: "baltic-c" },
  { id: "tallinn", ko: "탈린", en: "Tallinn", countryKo: "에스토니아", countryEn: "Estonia", lat: 59.45, lng: 24.75, gateway: "gulf-finland" },
  { id: "helsinki", ko: "헬싱키", en: "Helsinki", countryKo: "핀란드", countryEn: "Finland", lat: 60.17, lng: 24.9, gateway: "gulf-finland" },
  { id: "st-petersburg", ko: "상트페테르부르크", en: "St Petersburg", countryKo: "러시아", countryEn: "Russia", lat: 59.9, lng: 30.2, gateway: "gulf-finland", alias: ["Saint Petersburg", "우스트루가", "Ust-Luga"] },
  { id: "lisbon", ko: "리스본", en: "Lisbon", countryKo: "포르투갈", countryEn: "Portugal", lat: 38.7, lng: -9.15, gateway: "lisbon-off", alias: ["Lisboa"] },
  { id: "algeciras", ko: "알헤시라스", en: "Algeciras", countryKo: "스페인", countryEn: "Spain", lat: 36.13, lng: -5.44, gateway: "gibraltar" },
  { id: "valencia", ko: "발렌시아", en: "Valencia", countryKo: "스페인", countryEn: "Spain", lat: 39.45, lng: -0.3, gateway: "med-w" },
  { id: "barcelona", ko: "바르셀로나", en: "Barcelona", countryKo: "스페인", countryEn: "Spain", lat: 41.35, lng: 2.17, gateway: "med-w" },
  { id: "marseille", ko: "마르세유", en: "Marseille", countryKo: "프랑스", countryEn: "France", lat: 43.3, lng: 5.35, gateway: "med-w", alias: ["포스", "Fos"] },
  { id: "genoa", ko: "제노바", en: "Genoa", countryKo: "이탈리아", countryEn: "Italy", lat: 44.4, lng: 8.9, gateway: "ligurian", alias: ["Genova", "제노바항"] },
  { id: "trieste", ko: "트리에스테", en: "Trieste", countryKo: "이탈리아", countryEn: "Italy", lat: 45.65, lng: 13.75, gateway: "adriatic" },
  { id: "piraeus", ko: "피레우스", en: "Piraeus", countryKo: "그리스", countryEn: "Greece", lat: 37.94, lng: 23.63, gateway: "aegean", alias: ["아테네", "Athens"] },
  { id: "constanta", ko: "콘스탄차", en: "Constanta", countryKo: "루마니아", countryEn: "Romania", lat: 44.17, lng: 28.65, gateway: "black-sea-w" },
  { id: "odesa", ko: "오데사", en: "Odesa", countryKo: "우크라이나", countryEn: "Ukraine", lat: 46.48, lng: 30.73, gateway: "black-sea-w", alias: ["Odessa"] },
  { id: "novorossiysk", ko: "노보로시스크", en: "Novorossiysk", countryKo: "러시아", countryEn: "Russia", lat: 44.72, lng: 37.79, gateway: "black-sea-e" },
  { id: "poti", ko: "포티", en: "Poti", countryKo: "조지아", countryEn: "Georgia", lat: 42.15, lng: 41.67, gateway: "black-sea-e" },
  { id: "batumi", ko: "바투미", en: "Batumi", countryKo: "조지아", countryEn: "Georgia", lat: 41.65, lng: 41.64, gateway: "black-sea-e" },

  // 아프리카
  { id: "durban", ko: "더반", en: "Durban", countryKo: "남아프리카공화국", countryEn: "South Africa", lat: -29.87, lng: 31.03, gateway: "durban" },
  { id: "richards-bay", ko: "리처즈베이", en: "Richards Bay", countryKo: "남아프리카공화국", countryEn: "South Africa", lat: -28.78, lng: 32.04, gateway: "durban" },
  { id: "cape-town", ko: "케이프타운", en: "Cape Town", countryKo: "남아프리카공화국", countryEn: "South Africa", lat: -33.9, lng: 18.44, gateway: "cape" },
  { id: "lagos", ko: "라고스", en: "Lagos", countryKo: "나이지리아", countryEn: "Nigeria", lat: 6.45, lng: 3.4, gateway: "gulf-guinea" },
  { id: "tema", ko: "테마", en: "Tema", countryKo: "가나", countryEn: "Ghana", lat: 5.6, lng: 0.02, gateway: "gulf-guinea" },
  { id: "abidjan", ko: "아비장", en: "Abidjan", countryKo: "코트디부아르", countryEn: "Côte d’Ivoire", lat: 5.3, lng: -4.0, gateway: "abidjan-off" },
  { id: "dakar", ko: "다카르", en: "Dakar", countryKo: "세네갈", countryEn: "Senegal", lat: 14.7, lng: -17.4, gateway: "dakar" },
  { id: "mombasa", ko: "몸바사", en: "Mombasa", countryKo: "케냐", countryEn: "Kenya", lat: -4.05, lng: 39.66, gateway: "east-africa" },
  { id: "dar-es-salaam", ko: "다르에스살람", en: "Dar es Salaam", countryKo: "탄자니아", countryEn: "Tanzania", lat: -6.8, lng: 39.28, gateway: "east-africa" },

  // 아메리카
  { id: "houston", ko: "휴스턴", en: "Houston", countryKo: "미국", countryEn: "United States", lat: 29.73, lng: -95.27, gateway: "galveston", major: true },
  { id: "corpus-christi", ko: "코퍼스크리스티", en: "Corpus Christi", countryKo: "미국", countryEn: "United States", lat: 27.8, lng: -97.4, gateway: "galveston" },
  { id: "new-orleans", ko: "뉴올리언스", en: "New Orleans", countryKo: "미국", countryEn: "United States", lat: 29.9, lng: -90.1, gateway: "mississippi" },
  { id: "mobile", ko: "모빌", en: "Mobile", countryKo: "미국", countryEn: "United States", lat: 30.7, lng: -88.0, gateway: "mississippi" },
  { id: "miami", ko: "마이애미", en: "Miami", countryKo: "미국", countryEn: "United States", lat: 25.8, lng: -80.2, gateway: "florida" },
  { id: "savannah", ko: "서배너", en: "Savannah", countryKo: "미국", countryEn: "United States", lat: 32.1, lng: -81.1, gateway: "us-east-s" },
  { id: "charleston", ko: "찰스턴", en: "Charleston", countryKo: "미국", countryEn: "United States", lat: 32.8, lng: -79.9, gateway: "us-east-s" },
  { id: "norfolk", ko: "노퍽", en: "Norfolk", countryKo: "미국", countryEn: "United States", lat: 36.9, lng: -76.3, gateway: "us-east-mid" },
  { id: "new-york", ko: "뉴욕·뉴저지", en: "New York", countryKo: "미국", countryEn: "United States", lat: 40.7, lng: -74.0, gateway: "ny", alias: ["Newark", "뉴저지", "NY"], major: true },
  { id: "boston", ko: "보스턴", en: "Boston", countryKo: "미국", countryEn: "United States", lat: 42.35, lng: -71.05, gateway: "ny" },
  { id: "halifax", ko: "핼리팩스", en: "Halifax", countryKo: "캐나다", countryEn: "Canada", lat: 44.65, lng: -63.6, gateway: "atl-n" },
  { id: "los-angeles", ko: "로스앤젤레스·롱비치", en: "Los Angeles", countryKo: "미국", countryEn: "United States", lat: 33.74, lng: -118.27, gateway: "us-west-s", alias: ["Long Beach", "롱비치", "LA"], major: true },
  { id: "oakland", ko: "오클랜드", en: "Oakland", countryKo: "미국", countryEn: "United States", lat: 37.8, lng: -122.3, gateway: "us-west-s", alias: ["샌프란시스코", "San Francisco", "SFO"] },
  { id: "seattle", ko: "시애틀·타코마", en: "Seattle", countryKo: "미국", countryEn: "United States", lat: 47.6, lng: -122.35, gateway: "us-west-n", alias: ["Tacoma", "타코마"] },
  { id: "vancouver", ko: "밴쿠버", en: "Vancouver", countryKo: "캐나다", countryEn: "Canada", lat: 49.3, lng: -123.1, gateway: "us-west-n" },
  { id: "manzanillo", ko: "만사니요(멕시코)", en: "Manzanillo", countryKo: "멕시코", countryEn: "Mexico", lat: 19.05, lng: -104.3, gateway: "mexico-pacific" },
  { id: "balboa", ko: "발보아", en: "Balboa", countryKo: "파나마", countryEn: "Panama", lat: 8.95, lng: -79.57, gateway: "panama-s" },
  { id: "colon", ko: "콜론", en: "Colon", countryKo: "파나마", countryEn: "Panama", lat: 9.36, lng: -79.9, gateway: "panama-n" },
  { id: "cartagena", ko: "카르타헤나", en: "Cartagena", countryKo: "콜롬비아", countryEn: "Colombia", lat: 10.4, lng: -75.5, gateway: "caribbean-w" },
  { id: "kingston", ko: "킹스턴", en: "Kingston", countryKo: "자메이카", countryEn: "Jamaica", lat: 17.97, lng: -76.8, gateway: "caribbean-c" },
  { id: "san-juan", ko: "산후안", en: "San Juan", countryKo: "푸에르토리코", countryEn: "Puerto Rico", lat: 18.45, lng: -66.1, gateway: "caribbean-e" },
  { id: "santos", ko: "산투스", en: "Santos", countryKo: "브라질", countryEn: "Brazil", lat: -23.98, lng: -46.3, gateway: "santos-off", major: true },
  { id: "rio-de-janeiro", ko: "리우데자네이루", en: "Rio de Janeiro", countryKo: "브라질", countryEn: "Brazil", lat: -22.9, lng: -43.18, gateway: "santos-off", alias: ["Rio"] },
  { id: "paranagua", ko: "파라나구아", en: "Paranaguá", countryKo: "브라질", countryEn: "Brazil", lat: -25.5, lng: -48.5, gateway: "brazil-s" },
  { id: "buenos-aires", ko: "부에노스아이레스", en: "Buenos Aires", countryKo: "아르헨티나", countryEn: "Argentina", lat: -34.6, lng: -58.4, gateway: "laplata" },
  { id: "montevideo", ko: "몬테비데오", en: "Montevideo", countryKo: "우루과이", countryEn: "Uruguay", lat: -34.9, lng: -56.2, gateway: "laplata" },
  { id: "itaqui", ko: "이타키", en: "Itaqui", countryKo: "브라질", countryEn: "Brazil", lat: -2.6, lng: -44.35, gateway: "amazon-off" },
  { id: "belem", ko: "벨렝", en: "Belém", countryKo: "브라질", countryEn: "Brazil", lat: -1.4, lng: -48.5, gateway: "amazon-off" },
  { id: "callao", ko: "카야오", en: "Callao", countryKo: "페루", countryEn: "Peru", lat: -12.05, lng: -77.15, gateway: "pacific-sa", alias: ["리마", "Lima"] },
  { id: "valparaiso", ko: "발파라이소", en: "Valparaíso", countryKo: "칠레", countryEn: "Chile", lat: -33.05, lng: -71.6, gateway: "chile" },
  { id: "san-antonio", ko: "산안토니오(칠레)", en: "San Antonio", countryKo: "칠레", countryEn: "Chile", lat: -33.6, lng: -71.6, gateway: "chile" },

  // 오세아니아
  { id: "port-hedland", ko: "포트헤들랜드", en: "Port Hedland", countryKo: "호주", countryEn: "Australia", lat: -20.31, lng: 118.6, gateway: "australia-nw", major: true },
  { id: "dampier", ko: "댐피어", en: "Dampier", countryKo: "호주", countryEn: "Australia", lat: -20.65, lng: 116.7, gateway: "australia-nw" },
  { id: "darwin", ko: "다윈", en: "Darwin", countryKo: "호주", countryEn: "Australia", lat: -12.47, lng: 130.85, gateway: "timor" },
  { id: "fremantle", ko: "프리맨틀", en: "Fremantle", countryKo: "호주", countryEn: "Australia", lat: -32.05, lng: 115.75, gateway: "australia-w", alias: ["퍼스", "Perth"] },
  { id: "adelaide", ko: "애들레이드", en: "Adelaide", countryKo: "호주", countryEn: "Australia", lat: -34.8, lng: 138.5, gateway: "south-aus" },
  { id: "melbourne", ko: "멜버른", en: "Melbourne", countryKo: "호주", countryEn: "Australia", lat: -37.85, lng: 144.9, gateway: "bass" },
  { id: "sydney", ko: "시드니", en: "Sydney", countryKo: "호주", countryEn: "Australia", lat: -33.85, lng: 151.2, gateway: "sydney-off", alias: ["Port Botany", "포트보타니"] },
  { id: "brisbane", ko: "브리즈번", en: "Brisbane", countryKo: "호주", countryEn: "Australia", lat: -27.4, lng: 153.1, gateway: "brisbane-off" },
  { id: "newcastle-au", ko: "뉴캐슬(호주)", en: "Newcastle", countryKo: "호주", countryEn: "Australia", lat: -32.93, lng: 151.78, gateway: "sydney-off" },
  { id: "auckland", ko: "오클랜드(뉴질랜드)", en: "Auckland", countryKo: "뉴질랜드", countryEn: "New Zealand", lat: -36.84, lng: 174.77, gateway: "nz-n" },
  { id: "tauranga", ko: "타우랑가", en: "Tauranga", countryKo: "뉴질랜드", countryEn: "New Zealand", lat: -37.64, lng: 176.18, gateway: "nz-n" },
];

const BY_ID = new Map(PORTS.map((p) => [p.id, p]));

export function portById(id: string): Port | undefined {
  return BY_ID.get(id);
}

/** 검색 규칙용 정규화 — 소문자, 발음구별부호·공백·구두점 제거 */
export function normalizePortQuery(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s\-_.·()/]/g, "");
}

export type PortHaystack = { text: string; weight: number };

export function portHaystacks(p: Port): PortHaystack[] {
  const out: PortHaystack[] = [
    { text: normalizePortQuery(p.en), weight: 0 },
    { text: normalizePortQuery(p.ko), weight: 0 },
    { text: normalizePortQuery(p.countryKo), weight: -20 },
    { text: normalizePortQuery(p.countryEn), weight: -20 },
  ];
  for (const a of p.alias ?? []) out.push({ text: normalizePortQuery(a), weight: -5 });
  return out.filter((h) => h.text.length > 0);
}

const HAY = new Map<string, PortHaystack[]>(PORTS.map((p) => [p.id, portHaystacks(p)]));

/**
 * 항구 하나의 검색 점수 — 정확 일치 120, 앞부분 일치 90(길이 차만큼 감점), 부분 일치 55.
 * 전 세계 항구 색인(`portDirectory`)도 같은 규칙을 써서, 손수 고른 항구와 WPI 항구가
 * 한 목록에서 같은 기준으로 줄을 선다.
 */
export function scorePortHaystacks(hays: readonly PortHaystack[], needles: readonly string[]): number {
  let best = -1;
  for (const h of hays) {
    for (const needle of needles) {
      if (h.text === needle) best = Math.max(best, 120 + h.weight);
      else if (h.text.startsWith(needle)) best = Math.max(best, 90 + h.weight - Math.min(20, h.text.length - needle.length));
      else if (h.text.includes(needle)) best = Math.max(best, 55 + h.weight);
    }
  }
  return best;
}

/** 흔한 한국어 국가 약칭 → 영문 국가명 정규화 값 */
const COUNTRY_QUERY: Record<string, string> = {
  한국: "southkorea",
  우리나라: "southkorea",
  미국: "unitedstates",
  중국: "china",
  일본: "japan",
  대만: "taiwan",
  러시아: "russia",
  인도: "india",
  호주: "australia",
  캐나다: "canada",
  브라질: "brazil",
  독일: "germany",
  프랑스: "france",
  영국: "unitedkingdom",
  네덜란드: "netherlands",
  이탈리아: "italy",
  스페인: "spain",
  그리스: "greece",
  튀르키예: "turkiye",
  사우디: "saudiarabia",
  아랍에미리트: "unitedarabemirates",
  이란: "iran",
  이라크: "iraq",
  오만: "oman",
  이집트: "egypt",
  남아공: "southafrica",
  싱가포르: "singapore",
  말레이시아: "malaysia",
  인도네시아: "indonesia",
  태국: "thailand",
  베트남: "vietnam",
  필리핀: "philippines",
};

/** 검색어가 나라 이름의 흔한 한국어 약칭이면 정규화된 영문 국가명을 함께 돌려준다 */
export function countryQueryAlias(normalizedQuery: string): string | undefined {
  return COUNTRY_QUERY[normalizedQuery];
}

export function searchPorts(query: string, limit = 8): Port[] {
  const q = normalizePortQuery(query);
  if (!q) return PORTS.filter((p) => p.major).slice(0, limit);
  const queries = [q];
  const country = COUNTRY_QUERY[q];
  if (country) queries.push(country);
  const scored: Array<{ p: Port; score: number }> = [];
  for (const p of PORTS) {
    const best = scorePortHaystacks(HAY.get(p.id) ?? [], queries);
    if (best <= 0) continue;
    scored.push({ p, score: best + (p.major ? 6 : 0) });
  }
  scored.sort((a, b) => b.score - a.score || a.p.ko.localeCompare(b.p.ko, "ko"));
  return scored.slice(0, limit).map((s) => s.p);
}

/** 지도·항로 계산에 넘길 좌표·길목 정보 */
export function portPoint(p: Port): SeaPortPoint {
  return { lat: p.lat, lng: p.lng, gateway: p.gateway };
}
