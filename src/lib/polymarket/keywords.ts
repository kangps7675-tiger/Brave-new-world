import type { NewsTheater } from "@/lib/news/types";
import type { PolymarketFocus, PolymarketTopic } from "@/lib/polymarket/types";

/**
 * 마켓 질문에서 주체와 행위를 뽑는 사전.
 *
 * Polymarket 질문은 영어이고, 우리 뉴스·공식문서는 한국어 제목이 섞여 있다.
 * 그래서 한 항목에 영어·한국어 표기를 같이 두고, 대소문자를 무시한 부분 문자열로 찾는다.
 * 짧은 표기가 다른 단어 안에 우연히 들어가는 것을 막으려고 앞뒤 글자를 확인한다
 * (`이란`이 `무엇이란`에 걸리지 않게, `iran`이 `irans`에 걸리지 않게).
 */

export type SubjectEntry = {
  id: string;
  ko: string;
  en: string;
  theater: NewsTheater;
  variants: string[];
  focus?: { lat: number; lng: number };
  /** 국가 중대 일정(MAJOR_SCHEDULES)과 맞출 때 쓰는 나라 이름 */
  countryKo?: string;
  countryEn?: string;
};

export type ActionTone = "diplomacy" | "escalation" | "neutral";

export type ActionEntry = {
  id: string;
  ko: string;
  en: string;
  tone: ActionTone;
  variants: string[];
};

export const SUBJECTS: readonly SubjectEntry[] = [
  // 중동
  { id: "iran", ko: "이란", en: "Iran", theater: "middle-east", variants: ["iran", "iranian", "irgc", "tehran", "islamic republic", "이란", "테헤란", "혁명수비대", "이슬람공화국"], focus: { lat: 35.7, lng: 51.4 }, countryKo: "이란", countryEn: "Iran" },
  { id: "israel", ko: "이스라엘", en: "Israel", theater: "middle-east", variants: ["israel", "israeli", "idf", "이스라엘"], focus: { lat: 31.05, lng: 34.85 } },
  { id: "gaza", ko: "가자", en: "Gaza", theater: "middle-east", variants: ["gaza", "가자"], focus: { lat: 31.42, lng: 34.37 } },
  { id: "hamas", ko: "하마스", en: "Hamas", theater: "middle-east", variants: ["hamas", "하마스"], focus: { lat: 31.42, lng: 34.37 } },
  { id: "palestine", ko: "팔레스타인", en: "Palestine", theater: "middle-east", variants: ["palestine", "palestinian", "west bank", "팔레스타인", "서안지구", "요르단강 서안"], focus: { lat: 31.95, lng: 35.23 } },
  { id: "lebanon", ko: "레바논", en: "Lebanon", theater: "middle-east", variants: ["lebanon", "lebanese", "레바논"], focus: { lat: 33.85, lng: 35.86 } },
  { id: "hezbollah", ko: "헤즈볼라", en: "Hezbollah", theater: "middle-east", variants: ["hezbollah", "hizbullah", "헤즈볼라"], focus: { lat: 33.85, lng: 35.5 } },
  { id: "syria", ko: "시리아", en: "Syria", theater: "middle-east", variants: ["syria", "syrian", "시리아"], focus: { lat: 34.8, lng: 38.9 } },
  { id: "yemen", ko: "예멘", en: "Yemen", theater: "middle-east", variants: ["yemen", "yemeni", "예멘"], focus: { lat: 15.35, lng: 44.2 } },
  { id: "houthi", ko: "후티", en: "Houthi", theater: "middle-east", variants: ["houthi", "후티"], focus: { lat: 15.35, lng: 44.2 } },
  { id: "hormuz", ko: "호르무즈 해협", en: "Strait of Hormuz", theater: "middle-east", variants: ["hormuz", "persian gulf", "bandar abbas", "qeshm", "gulf of oman", "kharg", "호르무즈", "페르시아만", "반다르아바스"], focus: { lat: 26.6, lng: 56.3 } },
  { id: "bab-el-mandeb", ko: "바브엘만데브 해협", en: "Bab el-Mandeb", theater: "middle-east", variants: ["bab el-mandeb", "bab-el-mandeb", "bab al-mandab", "bab el mandeb", "bab al mandab", "만데브"], focus: { lat: 12.6, lng: 43.4 } },
  { id: "red-sea", ko: "홍해", en: "Red Sea", theater: "middle-east", variants: ["red sea", "홍해"], focus: { lat: 20.0, lng: 38.5 } },
  { id: "suez", ko: "수에즈", en: "Suez", theater: "middle-east", variants: ["suez", "수에즈"], focus: { lat: 30.0, lng: 32.6 } },
  { id: "saudi", ko: "사우디아라비아", en: "Saudi Arabia", theater: "middle-east", variants: ["saudi", "riyadh", "ksa", "kingdom of saudi arabia", "사우디"], focus: { lat: 24.7, lng: 46.7 } },
  { id: "oman", ko: "오만", en: "Oman", theater: "middle-east", variants: ["oman", "muscat", "오만"], focus: { lat: 21.0, lng: 57.0 } },
  { id: "kuwait", ko: "쿠웨이트", en: "Kuwait", theater: "middle-east", variants: ["kuwait", "쿠웨이트"], focus: { lat: 29.3, lng: 47.5 } },
  { id: "uae", ko: "아랍에미리트", en: "UAE", theater: "middle-east", variants: ["uae", "u.a.e.", "emirates", "abu dhabi", "dubai", "아랍에미리트"], focus: { lat: 24.4, lng: 54.4 } },
  { id: "qatar", ko: "카타르", en: "Qatar", theater: "middle-east", variants: ["qatar", "doha", "카타르"], focus: { lat: 25.3, lng: 51.2 } },
  { id: "iraq", ko: "이라크", en: "Iraq", theater: "middle-east", variants: ["iraq", "iraqi", "이라크"], focus: { lat: 33.3, lng: 44.4 } },
  { id: "turkey", ko: "튀르키예", en: "Türkiye", theater: "middle-east", variants: ["turkey", "turkiye", "türkiye", "튀르키예", "터키"], focus: { lat: 39.0, lng: 35.0 }, countryKo: "튀르키예", countryEn: "Türkiye" },
  { id: "egypt", ko: "이집트", en: "Egypt", theater: "middle-east", variants: ["egypt", "cairo", "이집트"], focus: { lat: 26.8, lng: 30.8 } },
  { id: "abraham-accords", ko: "아브라함 협정", en: "Abraham Accords", theater: "middle-east", variants: ["abraham accords", "아브라함"] },
  { id: "jordan", ko: "요르단", en: "Jordan", theater: "middle-east", variants: ["jordan", "amman", "요르단", "암만"], focus: { lat: 31.95, lng: 35.93 } },
  { id: "bahrain", ko: "바레인", en: "Bahrain", theater: "middle-east", variants: ["bahrain", "manama", "바레인"], focus: { lat: 26.07, lng: 50.55 } },
  { id: "khamenei", ko: "하메네이", en: "Khamenei", theater: "middle-east", variants: ["khamenei", "supreme leader", "하메네이", "최고지도자"], focus: { lat: 35.7, lng: 51.4 } },
  { id: "pezeshkian", ko: "페제시키안", en: "Pezeshkian", theater: "middle-east", variants: ["pezeshkian", "페제시키안"], focus: { lat: 35.7, lng: 51.4 } },
  { id: "araghchi", ko: "아라그치", en: "Araghchi", theater: "middle-east", variants: ["araghchi", "아라그치"], focus: { lat: 35.7, lng: 51.4 } },
  { id: "netanyahu", ko: "네타냐후", en: "Netanyahu", theater: "middle-east", variants: ["netanyahu", "네타냐후"], focus: { lat: 31.05, lng: 34.85 } },
  { id: "erdogan", ko: "에르도안", en: "Erdogan", theater: "middle-east", variants: ["erdogan", "erdoğan", "에르도안"], focus: { lat: 39.0, lng: 35.0 } },
  { id: "mbs", ko: "빈살만", en: "Mohammed bin Salman", theater: "middle-east", variants: ["mohammed bin salman", "bin salman", "mbs", "빈살만", "무함마드 빈 살만"], focus: { lat: 24.7, lng: 46.7 } },
  // 러시아·우크라이나
  { id: "ukraine", ko: "우크라이나", en: "Ukraine", theater: "russia-ukraine", variants: ["ukraine", "ukrainian", "kyiv", "우크라이나", "키이우"], focus: { lat: 49.0, lng: 31.2 }, countryKo: "우크라이나", countryEn: "Ukraine" },
  { id: "russia", ko: "러시아", en: "Russia", theater: "russia-ukraine", variants: ["russia", "russian", "russian federation", "kremlin", "moscow", "러시아", "크렘린"], focus: { lat: 55.75, lng: 37.6 }, countryKo: "러시아", countryEn: "Russia" },
  { id: "putin", ko: "푸틴", en: "Putin", theater: "russia-ukraine", variants: ["putin", "푸틴"], focus: { lat: 55.75, lng: 37.6 } },
  { id: "zelensky", ko: "젤렌스키", en: "Zelenskyy", theater: "russia-ukraine", variants: ["zelensky", "zelenskyy", "젤렌스키"], focus: { lat: 50.45, lng: 30.5 } },
  { id: "donbas", ko: "돈바스", en: "Donbas", theater: "russia-ukraine", variants: ["donbas", "donetsk", "luhansk", "돈바스", "도네츠크"], focus: { lat: 48.0, lng: 37.8 } },
  { id: "crimea", ko: "크림반도", en: "Crimea", theater: "russia-ukraine", variants: ["crimea", "크림"], focus: { lat: 45.3, lng: 34.4 } },
  { id: "belarus", ko: "벨라루스", en: "Belarus", theater: "russia-ukraine", variants: ["belarus", "minsk", "lukashenko", "벨라루스", "루카셴코"], focus: { lat: 53.9, lng: 27.6 } },
  { id: "medvedev", ko: "메드베데프", en: "Medvedev", theater: "russia-ukraine", variants: ["medvedev", "메드베데프"], focus: { lat: 55.75, lng: 37.6 } },
  { id: "lavrov", ko: "라브로프", en: "Lavrov", theater: "russia-ukraine", variants: ["lavrov", "라브로프"], focus: { lat: 55.75, lng: 37.6 } },
  { id: "black-sea", ko: "흑해", en: "Black Sea", theater: "russia-ukraine", variants: ["black sea", "흑해"], focus: { lat: 43.5, lng: 34.0 } },
  // 중국·대만
  { id: "taiwan", ko: "대만", en: "Taiwan", theater: "china-taiwan", variants: ["taiwan", "taipei", "대만", "타이베이"], focus: { lat: 23.7, lng: 121.0 }, countryKo: "대만", countryEn: "Taiwan" },
  { id: "china", ko: "중국", en: "China", theater: "china-taiwan", variants: ["china", "chinese", "prc", "people's republic of china", "ccp", "beijing", "중국", "베이징", "공산당"], focus: { lat: 39.9, lng: 116.4 }, countryKo: "중국", countryEn: "China" },
  { id: "xi-jinping", ko: "시진핑", en: "Xi Jinping", theater: "china-taiwan", variants: ["xi jinping", "시진핑"], focus: { lat: 39.9, lng: 116.4 } },
  { id: "south-china-sea", ko: "남중국해", en: "South China Sea", theater: "china-taiwan", variants: ["south china sea", "남중국해"], focus: { lat: 12.0, lng: 114.0 } },
  { id: "taiwan-strait", ko: "대만 해협", en: "Taiwan Strait", theater: "china-taiwan", variants: ["taiwan strait", "대만 해협"], focus: { lat: 24.5, lng: 119.5 } },
  // 한반도·일본
  { id: "north-korea", ko: "북한", en: "North Korea", theater: "korea", variants: ["north korea", "dprk", "pyongyang", "kim jong", "kim yo jong", "북한", "평양", "김정은", "김여정"], focus: { lat: 39.0, lng: 125.75 } },
  { id: "south-korea", ko: "한국", en: "South Korea", theater: "korea", variants: ["south korea", "republic of korea", "rok", "seoul", "한국", "서울", "대한민국"], focus: { lat: 37.55, lng: 126.99 }, countryKo: "한국", countryEn: "South Korea" },
  { id: "japan", ko: "일본", en: "Japan", theater: "japan", variants: ["japan", "japanese", "tokyo", "일본", "도쿄"], focus: { lat: 35.7, lng: 139.7 }, countryKo: "일본", countryEn: "Japan" },
  // 남아시아·동남아시아
  { id: "india", ko: "인도", en: "India", theater: "south-asia", variants: ["india", "indian", "delhi", "modi", "인도", "델리", "모디"], focus: { lat: 28.6, lng: 77.2 }, countryKo: "인도", countryEn: "India" },
  { id: "pakistan", ko: "파키스탄", en: "Pakistan", theater: "south-asia", variants: ["pakistan", "islamabad", "shehbaz", "파키스탄", "이슬라마바드"], focus: { lat: 33.7, lng: 73.0 } },
  { id: "kashmir", ko: "카슈미르", en: "Kashmir", theater: "south-asia", variants: ["kashmir", "카슈미르"], focus: { lat: 34.0, lng: 75.0 } },
  { id: "philippines", ko: "필리핀", en: "Philippines", theater: "southeast-asia", variants: ["philippines", "philippine", "manila", "marcos", "필리핀", "마닐라", "마르코스"], focus: { lat: 12.9, lng: 121.8 } },
  { id: "myanmar", ko: "미얀마", en: "Myanmar", theater: "southeast-asia", variants: ["myanmar", "burma", "미얀마"], focus: { lat: 19.8, lng: 96.1 } },
  // 동남아·오세아니아 — 마켓 질문에 자주 나오는데 사전에 없던 나라들
  { id: "vietnam", ko: "베트남", en: "Vietnam", theater: "southeast-asia", variants: ["vietnam", "vietnamese", "hanoi", "베트남", "하노이"], focus: { lat: 21.0, lng: 105.8 }, countryKo: "베트남", countryEn: "Vietnam" },
  { id: "thailand", ko: "태국", en: "Thailand", theater: "southeast-asia", variants: ["thailand", "thai", "bangkok", "태국", "방콕"], focus: { lat: 13.75, lng: 100.5 }, countryKo: "태국", countryEn: "Thailand" },
  { id: "indonesia", ko: "인도네시아", en: "Indonesia", theater: "southeast-asia", variants: ["indonesia", "indonesian", "jakarta", "prabowo", "인도네시아", "자카르타"], focus: { lat: -6.2, lng: 106.8 }, countryKo: "인도네시아", countryEn: "Indonesia" },
  { id: "malaysia", ko: "말레이시아", en: "Malaysia", theater: "southeast-asia", variants: ["malaysia", "malaysian", "kuala lumpur", "말레이시아"], focus: { lat: 3.14, lng: 101.69 }, countryKo: "말레이시아", countryEn: "Malaysia" },
  { id: "singapore", ko: "싱가포르", en: "Singapore", theater: "southeast-asia", variants: ["singapore", "싱가포르"], focus: { lat: 1.35, lng: 103.82 }, countryKo: "싱가포르", countryEn: "Singapore" },
  { id: "cambodia", ko: "캄보디아", en: "Cambodia", theater: "southeast-asia", variants: ["cambodia", "phnom penh", "캄보디아", "프놈펜"], focus: { lat: 11.55, lng: 104.9 } },
  { id: "bangladesh", ko: "방글라데시", en: "Bangladesh", theater: "south-asia", variants: ["bangladesh", "dhaka", "방글라데시", "다카"], focus: { lat: 23.8, lng: 90.4 } },
  { id: "sri-lanka", ko: "스리랑카", en: "Sri Lanka", theater: "south-asia", variants: ["sri lanka", "colombo", "스리랑카"], focus: { lat: 6.93, lng: 79.85 } },
  { id: "afghanistan", ko: "아프가니스탄", en: "Afghanistan", theater: "south-asia", variants: ["afghanistan", "afghan", "kabul", "taliban", "아프가니스탄", "탈레반"], focus: { lat: 34.5, lng: 69.2 } },
  // 남아메리카
  { id: "venezuela", ko: "베네수엘라", en: "Venezuela", theater: "south-america", variants: ["venezuela", "venezuelan", "caracas", "베네수엘라", "카라카스"], focus: { lat: 8.0, lng: -66.0 } },
  { id: "maduro", ko: "마두로", en: "Maduro", theater: "south-america", variants: ["maduro", "마두로"], focus: { lat: 10.5, lng: -66.9 } },
  { id: "cuba", ko: "쿠바", en: "Cuba", theater: "south-america", variants: ["cuba", "cuban", "havana", "쿠바"], focus: { lat: 22.0, lng: -79.5 } },
  { id: "guyana", ko: "가이아나", en: "Guyana", theater: "south-america", variants: ["guyana", "가이아나"], focus: { lat: 4.8, lng: -58.9 } },
  { id: "colombia", ko: "콜롬비아", en: "Colombia", theater: "south-america", variants: ["colombia", "콜롬비아"], focus: { lat: 4.6, lng: -74.1 } },
  { id: "panama-canal", ko: "파나마 운하", en: "Panama Canal", theater: "south-america", variants: ["panama canal", "파나마"], focus: { lat: 9.1, lng: -79.7 } },
  { id: "machado", ko: "마차도", en: "Machado", theater: "south-america", variants: ["machado", "마차도"], focus: { lat: 10.5, lng: -66.9 } },
  { id: "brazil", ko: "브라질", en: "Brazil", theater: "south-america", variants: ["brazil", "brazilian", "brasilia", "lula", "브라질", "룰라"], focus: { lat: -15.8, lng: -47.9 }, countryKo: "브라질", countryEn: "Brazil" },
  { id: "argentina", ko: "아르헨티나", en: "Argentina", theater: "south-america", variants: ["argentina", "argentine", "buenos aires", "milei", "아르헨티나", "밀레이"], focus: { lat: -34.6, lng: -58.4 }, countryKo: "아르헨티나", countryEn: "Argentina" },
  { id: "chile", ko: "칠레", en: "Chile", theater: "south-america", variants: ["chile", "chilean", "santiago", "칠레"], focus: { lat: -33.45, lng: -70.65 } },
  { id: "peru", ko: "페루", en: "Peru", theater: "south-america", variants: ["peru", "peruvian", "lima", "페루"], focus: { lat: -12.05, lng: -77.04 } },
  { id: "haiti", ko: "아이티", en: "Haiti", theater: "south-america", variants: ["haiti", "haitian", "port-au-prince", "아이티"], focus: { lat: 18.55, lng: -72.34 } },
  { id: "ecuador", ko: "에콰도르", en: "Ecuador", theater: "south-america", variants: ["ecuador", "quito", "에콰도르"], focus: { lat: -0.18, lng: -78.47 } },
  { id: "bolivia", ko: "볼리비아", en: "Bolivia", theater: "south-america", variants: ["bolivia", "bolivian", "볼리비아"], focus: { lat: -16.5, lng: -68.15 } },
  // 전용 무대가 없는 미주·오세아니아 — 뉴스 파이프라인이 global로 묶는 나라들
  { id: "mexico", ko: "멕시코", en: "Mexico", theater: "global", variants: ["mexico", "mexican", "sheinbaum", "멕시코", "셰인바움"], focus: { lat: 19.43, lng: -99.13 }, countryKo: "멕시코", countryEn: "Mexico" },
  { id: "canada", ko: "캐나다", en: "Canada", theater: "global", variants: ["canada", "canadian", "ottawa", "carney", "캐나다", "카니"], focus: { lat: 45.42, lng: -75.7 }, countryKo: "캐나다", countryEn: "Canada" },
  { id: "australia", ko: "호주", en: "Australia", theater: "global", variants: ["australia", "australian", "canberra", "호주", "캔버라"], focus: { lat: -35.28, lng: 149.13 }, countryKo: "호주", countryEn: "Australia" },
  { id: "new-zealand", ko: "뉴질랜드", en: "New Zealand", theater: "global", variants: ["new zealand", "wellington", "뉴질랜드"], focus: { lat: -41.29, lng: 174.78 } },
  // 아프리카
  { id: "sudan", ko: "수단", en: "Sudan", theater: "africa", variants: ["sudan", "khartoum", "수단"], focus: { lat: 15.5, lng: 32.5 } },
  { id: "libya", ko: "리비아", en: "Libya", theater: "africa", variants: ["libya", "리비아"], focus: { lat: 27.0, lng: 17.0 } },
  { id: "sahel", ko: "사헬", en: "Sahel", theater: "africa", variants: ["sahel", "niger", "mali", "boko haram", "사헬"], focus: { lat: 14.0, lng: 0.0 } },
  { id: "nigeria", ko: "나이지리아", en: "Nigeria", theater: "africa", variants: ["nigeria", "nigerian", "abuja", "나이지리아"], focus: { lat: 9.06, lng: 7.5 } },
  { id: "kenya", ko: "케냐", en: "Kenya", theater: "africa", variants: ["kenya", "kenyan", "nairobi", "al-shabaab", "케냐"], focus: { lat: -1.29, lng: 36.82 } },
  { id: "ethiopia", ko: "에티오피아", en: "Ethiopia", theater: "africa", variants: ["ethiopia", "ethiopian", "addis ababa", "tigray", "에티오피아"], focus: { lat: 9.03, lng: 38.74 } },
  { id: "somalia", ko: "소말리아", en: "Somalia", theater: "africa", variants: ["somalia", "mogadishu", "소말리아"], focus: { lat: 2.05, lng: 45.32 } },
  { id: "morocco", ko: "모로코", en: "Morocco", theater: "africa", variants: ["morocco", "moroccan", "rabat", "모로코"], focus: { lat: 34.02, lng: -6.84 } },
  { id: "algeria", ko: "알제리", en: "Algeria", theater: "africa", variants: ["algeria", "algerian", "algiers", "알제리"], focus: { lat: 36.75, lng: 3.06 } },
  { id: "tunisia", ko: "튀니지", en: "Tunisia", theater: "africa", variants: ["tunisia", "tunis", "튀니지"], focus: { lat: 36.8, lng: 10.18 } },
  { id: "south-africa", ko: "남아프리카공화국", en: "South Africa", theater: "africa", variants: ["south africa", "johannesburg", "pretoria", "남아프리카"], focus: { lat: -25.75, lng: 28.19 } },
  { id: "congo-drc", ko: "콩고민주공화국", en: "DR Congo", theater: "africa", variants: ["democratic republic of the congo", "dr congo", "drc", "kinshasa", "m23", "콩고"], focus: { lat: -4.33, lng: 15.31 } },
  { id: "rwanda", ko: "르완다", en: "Rwanda", theater: "africa", variants: ["rwanda", "kigali", "르완다"], focus: { lat: -1.94, lng: 30.06 } },
  { id: "uganda", ko: "우간다", en: "Uganda", theater: "africa", variants: ["uganda", "kampala", "우간다"], focus: { lat: 0.35, lng: 32.58 } },
  { id: "chad", ko: "차드", en: "Chad", theater: "africa", variants: ["chad", "차드"], focus: { lat: 12.13, lng: 15.06 } },
  { id: "cameroon", ko: "카메룬", en: "Cameroon", theater: "africa", variants: ["cameroon", "카메룬"], focus: { lat: 3.87, lng: 11.52 } },
  { id: "zimbabwe", ko: "짐바브웨", en: "Zimbabwe", theater: "africa", variants: ["zimbabwe", "harare", "짐바브웨"], focus: { lat: -17.83, lng: 31.05 } },
  { id: "mozambique", ko: "모잠비크", en: "Mozambique", theater: "africa", variants: ["mozambique", "cabo delgado", "모잠비크"], focus: { lat: -25.97, lng: 32.58 } },
  // 유럽·북대서양
  { id: "nato", ko: "나토", en: "NATO", theater: "atlantic", variants: ["nato", "나토"], focus: { lat: 50.85, lng: 4.35 } },
  { id: "europe", ko: "유럽연합", en: "European Union", theater: "atlantic", variants: ["european union", "europe", "eu", "brussels", "유럽연합", "유럽", "브뤼셀"], focus: { lat: 50.85, lng: 4.35 } },
  { id: "poland", ko: "폴란드", en: "Poland", theater: "atlantic", variants: ["poland", "polish", "warsaw", "폴란드"], focus: { lat: 52.2, lng: 21.0 } },
  { id: "germany", ko: "독일", en: "Germany", theater: "atlantic", variants: ["germany", "german", "berlin", "merz", "독일", "메르츠"], focus: { lat: 52.5, lng: 13.4 } },
  { id: "united-kingdom", ko: "영국", en: "United Kingdom", theater: "atlantic", variants: ["united kingdom", "uk", "u.k.", "britain", "british", "london", "starmer", "영국", "스타머"], focus: { lat: 51.5, lng: -0.12 }, countryKo: "영국", countryEn: "United Kingdom" },
  { id: "france", ko: "프랑스", en: "France", theater: "atlantic", variants: ["france", "french", "paris", "macron", "프랑스", "마크롱"], focus: { lat: 48.85, lng: 2.35 } },
  { id: "arctic", ko: "북극", en: "Arctic", theater: "arctic", variants: ["arctic", "북극"], focus: { lat: 80.0, lng: 0.0 } },
  { id: "italy", ko: "이탈리아", en: "Italy", theater: "atlantic", variants: ["italy", "italian", "rome", "이탈리아"], focus: { lat: 41.9, lng: 12.5 } },
  { id: "spain", ko: "스페인", en: "Spain", theater: "atlantic", variants: ["spain", "spanish", "madrid", "스페인"], focus: { lat: 40.42, lng: -3.7 } },
  { id: "netherlands", ko: "네덜란드", en: "Netherlands", theater: "atlantic", variants: ["netherlands", "dutch", "the hague", "amsterdam", "네덜란드"], focus: { lat: 52.08, lng: 4.31 } },
  { id: "belgium", ko: "벨기에", en: "Belgium", theater: "atlantic", variants: ["belgium", "belgian", "벨기에"], focus: { lat: 50.85, lng: 4.35 } },
  { id: "sweden", ko: "스웨덴", en: "Sweden", theater: "atlantic", variants: ["sweden", "swedish", "stockholm", "스웨덴"], focus: { lat: 59.33, lng: 18.07 } },
  { id: "norway", ko: "노르웨이", en: "Norway", theater: "atlantic", variants: ["norway", "norwegian", "oslo", "노르웨이"], focus: { lat: 59.91, lng: 10.75 } },
  { id: "finland", ko: "핀란드", en: "Finland", theater: "atlantic", variants: ["finland", "finnish", "helsinki", "핀란드"], focus: { lat: 60.17, lng: 24.94 } },
  { id: "denmark", ko: "덴마크", en: "Denmark", theater: "atlantic", variants: ["denmark", "danish", "copenhagen", "greenland", "덴마크"], focus: { lat: 55.68, lng: 12.57 } },
  { id: "ireland", ko: "아일랜드", en: "Ireland", theater: "atlantic", variants: ["ireland", "irish", "dublin", "아일랜드"], focus: { lat: 53.35, lng: -6.26 } },
  { id: "austria", ko: "오스트리아", en: "Austria", theater: "atlantic", variants: ["austria", "vienna", "오스트리아"], focus: { lat: 48.21, lng: 16.37 } },
  { id: "switzerland", ko: "스위스", en: "Switzerland", theater: "atlantic", variants: ["switzerland", "swiss", "geneva", "zurich", "스위스"], focus: { lat: 46.95, lng: 7.45 } },
  { id: "czechia", ko: "체코", en: "Czechia", theater: "atlantic", variants: ["czechia", "czech", "prague", "체코"], focus: { lat: 50.08, lng: 14.44 } },
  { id: "hungary", ko: "헝가리", en: "Hungary", theater: "atlantic", variants: ["hungary", "hungarian", "budapest", "orban", "헝가리", "오르반"], focus: { lat: 47.5, lng: 19.04 } },
  { id: "romania", ko: "루마니아", en: "Romania", theater: "atlantic", variants: ["romania", "romanian", "bucharest", "루마니아"], focus: { lat: 44.43, lng: 26.1 } },
  { id: "bulgaria", ko: "불가리아", en: "Bulgaria", theater: "atlantic", variants: ["bulgaria", "bulgarian", "sofia", "불가리아"], focus: { lat: 42.7, lng: 23.32 } },
  { id: "serbia", ko: "세르비아", en: "Serbia", theater: "atlantic", variants: ["serbia", "serbian", "belgrade", "코소보", "kosovo", "세르비아"], focus: { lat: 44.8, lng: 20.46 } },
  { id: "greece", ko: "그리스", en: "Greece", theater: "atlantic", variants: ["greece", "greek", "athens", "그리스"], focus: { lat: 37.98, lng: 23.73 } },
  { id: "portugal", ko: "포르투갈", en: "Portugal", theater: "atlantic", variants: ["portugal", "lisbon", "포르투갈"], focus: { lat: 38.72, lng: -9.14 } },
  { id: "moldova", ko: "몰도바", en: "Moldova", theater: "atlantic", variants: ["moldova", "chisinau", "transnistria", "몰도바"], focus: { lat: 47.0, lng: 28.86 } },
  { id: "armenia", ko: "아르메니아", en: "Armenia", theater: "atlantic", variants: ["armenia", "yerevan", "아르메니아"], focus: { lat: 40.18, lng: 44.51 } },
  { id: "azerbaijan", ko: "아제르바이잔", en: "Azerbaijan", theater: "atlantic", variants: ["azerbaijan", "baku", "아제르바이잔"], focus: { lat: 40.41, lng: 49.87 } },
  { id: "kazakhstan", ko: "카자흐스탄", en: "Kazakhstan", theater: "atlantic", variants: ["kazakhstan", "astana", "카자흐스탄"], focus: { lat: 51.17, lng: 71.45 } },
  { id: "von-der-leyen", ko: "폰데어라이엔", en: "von der Leyen", theater: "atlantic", variants: ["von der leyen", "폰데어라이엔"], focus: { lat: 50.85, lng: 4.35 } },
  { id: "tusk", ko: "투스크", en: "Tusk", theater: "atlantic", variants: ["tusk", "투스크"], focus: { lat: 52.2, lng: 21.0 } },
  // 미국
  { id: "united-states", ko: "미국", en: "United States", theater: "global", variants: ["united states", "u.s.", "u.s.a", "usa", "washington", "american", "미국", "워싱턴"], focus: { lat: 38.9, lng: -77.0 }, countryKo: "미국", countryEn: "United States" },
  { id: "trump", ko: "트럼프", en: "Trump", theater: "global", variants: ["trump", "트럼프"], focus: { lat: 38.9, lng: -77.0 } },
];

export const ACTIONS: readonly ActionEntry[] = [
  // 완화 쪽
  { id: "ceasefire", ko: "휴전", en: "ceasefire", tone: "diplomacy", variants: ["ceasefire", "cease-fire", "truce", "휴전", "정전"] },
  { id: "talks", ko: "협상", en: "talks", tone: "diplomacy", variants: ["negotiat", "talks", "협상", "대화"] },
  { id: "summit", ko: "회담", en: "summit", tone: "diplomacy", variants: ["summit", "meeting", "meet", "회담", "정상회담"] },
  { id: "peace-deal", ko: "평화 협정", en: "peace deal", tone: "diplomacy", variants: ["peace deal", "peace agreement", "평화 협정", "평화협정"] },
  { id: "agreement", ko: "합의", en: "agreement", tone: "diplomacy", variants: ["agreement", "합의"] },
  { id: "trade-deal", ko: "무역 협정", en: "trade deal", tone: "neutral", variants: ["trade deal", "trade agreement", "trade pact", "무역 협정", "무역협정", "무역 합의"] },
  { id: "join", ko: "가입", en: "join", tone: "diplomacy", variants: ["joining", "join", "가입"] },
  { id: "reopen", ko: "재개", en: "reopen", tone: "diplomacy", variants: ["reopen", "returns to normal", "재개", "정상화"] },
  // 격화 쪽
  { id: "strike", ko: "타격", en: "strike", tone: "escalation", variants: ["airstrike", "strike", "struck", "타격", "공습"] },
  { id: "attack", ko: "공격", en: "attack", tone: "escalation", variants: ["attack", "공격", "피격"] },
  { id: "invade", ko: "침공", en: "invasion", tone: "escalation", variants: ["invade", "invasion", "침공", "침략"] },
  { id: "blockade", ko: "봉쇄", en: "blockade", tone: "escalation", variants: ["blockade", "봉쇄"] },
  { id: "sanctions", ko: "제재", en: "sanctions", tone: "escalation", variants: ["sanction", "제재"] },
  { id: "closure", ko: "폐쇄", en: "closure", tone: "escalation", variants: ["closure", "closed", "폐쇄"] },
  { id: "airspace", ko: "공역", en: "airspace", tone: "escalation", variants: ["airspace", "공역"] },
  { id: "missile", ko: "미사일", en: "missile", tone: "escalation", variants: ["missile", "미사일"] },
  { id: "drone", ko: "드론", en: "drone", tone: "escalation", variants: ["drone", "드론"] },
  { id: "cyber", ko: "사이버 공격", en: "cyberattack", tone: "escalation", variants: ["cyberattack", "cyber attack", "cyber-attack", "cyber warfare", "cyberwar", "ransomware", "malware", "ddos", "data breach", "hacker", "hacking", "hacked", "해킹", "사이버 공격", "사이버공격", "랜섬웨어", "악성코드"] },
  { id: "troops", ko: "병력", en: "troops", tone: "escalation", variants: ["troops", "deployment", "병력", "파병"] },
  { id: "drill", ko: "훈련", en: "drill", tone: "escalation", variants: ["drill", "military exercise", "훈련"] },
  { id: "regime-fall", ko: "정권 붕괴", en: "regime fall", tone: "escalation", variants: ["regime fall", "regime collapse", "fall of the regime", "정권 붕괴", "정권이 무너"] },
  { id: "military-action", ko: "군사 행동", en: "military action", tone: "escalation", variants: ["military action", "military operation", "군사 행동", "군사작전"] },
  { id: "nuclear", ko: "핵", en: "nuclear", tone: "escalation", variants: ["nuclear", "핵무기", "핵실험"] },
  // 중립
  { id: "election", ko: "선거", en: "election", tone: "neutral", variants: ["election", "선거"] },
  { id: "resign", ko: "사임", en: "resign", tone: "neutral", variants: ["resign", "step down", "사임", "물러나"] },
  { id: "leader", ko: "지도부", en: "leadership", tone: "neutral", variants: ["leader", "leadership", "지도자", "지도부"] },
  { id: "president", ko: "대통령", en: "president", tone: "neutral", variants: ["president", "대통령"] },
  { id: "prime-minister", ko: "총리", en: "prime minister", tone: "neutral", variants: ["prime minister", "총리"] },
  { id: "general-secretary", ko: "총비서", en: "general secretary", tone: "neutral", variants: ["general secretary", "총비서"] },
  { id: "head-of-state", ko: "국가원수", en: "head of state", tone: "neutral", variants: ["head of state", "국가원수"] },
];

const ASCII_ONLY = /^[\x20-\x7e]+$/;
const HANGUL = /[가-힣]/;
const ALNUM = /[a-z0-9]/;
/** 영어 활용형 — strike(s)·attack(ed)·sanction(ing)처럼 뒤에 붙는 꼬리 */
const INFLECTION = /^(s|es|ed|ing|d)(?![a-z0-9])/;

/**
 * 한국어 동음이의 국가 표기 — 같은 글자가 보통 명사·동사로 더 자주 쓰인다.
 * 나라를 가리키는 문맥일 때만 참으로 보고, 그 밖에는 우연한 부분 문자열로 버린다.
 *   수단: «외교적 수단», «모든 수단», «수단으로/수단을» (방법) ↔ 수단 내전·수단 정부 (Sudan)
 *   가자: «…로 가자», «…에 가자», «가자고/가자마자» (가다) ↔ 가자 지구·가자에서 (Gaza)
 *   인도: «인도적 지원», «인도주의», «인도하다/인도된» (구호·안내) ↔ 인도 정부·인도에서 (India)
 *   (인도네시아·인도차이나·인도양 같은 다른 고유명사도 뺀다)
 */
function isKoreanHomonymFalseHit(text: string, at: number, variant: string): boolean {
  const before = text.slice(Math.max(0, at - 10), at);
  const after = text.slice(at + variant.length);
  if (variant === "수단") {
    if (
      /(?:외교적|군사적|정치적|경제적|법적|물리적|강제|모든|어떤|다양한|효과적|적절한|유일한|최후의|필요한|다른|무력|평화적|외교|설득|보복|제재|압박)\s*$/.test(
        before,
      )
    ) {
      return true;
    }
    if (/^(?:으로서?|으로|를|을|이\s*없|은\s*없|가\s*없|도\s*없|만\s*있|과\s*방법|와\s*방법)/.test(after)) {
      return true;
    }
    if (/^\s*(?:이|가|은|는|도|만)?\s*(?:없다|없는|없어|없음|없고|없나|없으면|필요|유일|하나|불과)/.test(after)) {
      return true;
    }
    return false;
  }
  if (variant === "가자") {
    if (/(?:으로|로|에|에게|하러|보러|사러|먹으러|가서|와서|나가|들어|함께|같이)\s+$/.test(before)) {
      return true;
    }
    if (/^(?:고|마자|면|서|니까|겠|네|요|자|다|미)/.test(after)) return true;
    return false;
  }
  if (variant === "인도") {
    if (/^(?:적|주의|하|되|된|될|됐|받|해|했|할|하기|하는|하지|하여|하면|하러|해주|해도|해왔|해냈|해낼|해내|되는|됨|되었|네시아|차이나|양|유럽)/.test(after)) {
      return true;
    }
    if (/(?:길|방향|사람들을|군중을|아이를|고객을|관객을|손님을)\s*$/.test(before)) return true;
    return false;
  }
  return false;
}

/** 짧은 표기가 다른 단어 안에 우연히 들어가는 것을 막는다. */
export function hasVariant(text: string, variant: string): boolean {
  const v = variant.toLowerCase();
  if (!v) return false;
  let from = 0;
  for (;;) {
    const at = text.indexOf(v, from);
    if (at < 0) return false;
    const before = at > 0 ? text[at - 1]! : "";
    const after = at + v.length < text.length ? text[at + v.length]! : "";
    if (ASCII_ONLY.test(v)) {
      // `meet`이 `meeting`에 걸리지 않게 양쪽을 본다. 다만 복수·과거형은 꼬리로 인정한다.
      if (!ALNUM.test(before)) {
        if (!ALNUM.test(after)) return true;
        if (INFLECTION.test(text.slice(at + v.length))) return true;
      }
    } else if (!HANGUL.test(before)) {
      // 한국어는 조사가 붙으므로(`이란의`) 뒤쪽은 보지 않는다. 앞 글자만 막는다.
      // 다만 «수단/가자/인도»처럼 보통 명사·동사로 더 자주 쓰이는 표기는 문맥을 본다.
      if (!isKoreanHomonymFalseHit(text, at, v)) return true;
    }
    from = at + 1;
  }
}

/**
 * 사안어 — 행위어(ACTIONS)만으로는 실제 기사 표현을 다 받지 못한다.
 * `airspace` 시장에 `NOTAM`·`운항`·`공항`이 적힌 기사는 붙어야 하고, 그 말이 없이
 * 나라 이름만 겹치는 기사는 붙으면 안 된다. 그래서 행위어마다 그 사안에서만 쓰는 말을 덧붙인다.
 */
export const ISSUE_CUES: Readonly<Record<string, readonly string[]>> = {
  airspace: ["notam", "no-fly", "no fly", "aviation", "항공", "airport", "공항", "flight", "운항", "요격", "intercept", "체공", "방공", "air defense", "격추", "shoot down", "downed", "드론", "drone", "무인기", "미사일", "missile", "strike", "airstrike", "air strike", "공습", "타격", "폭격"],
  closure: ["shut", "shut down", "닫", "통제", "restrict", "재개", "reopen", "resume", "폐항"],
  blockade: ["embargo", "봉쇄", "검문", "interdict", "blockade", "해상 봉쇄"],
  strike: ["airstrike", "air strike", "폭격", "공습", "struck", "bombing"],
  attack: ["피격", "raid", "assault", "공격"],
  missile: ["ballistic", "탄도", "rocket", "로켓", "hypersonic", "극초음속"],
  drone: ["uav", "무인기", "drone"],
  cyber: ["cyberattack", "cyber attack", "cyber-attack", "hacking", "hacked", "ransomware", "malware", "ddos", "data breach", "bgp", "해킹", "사이버 공격", "사이버공격", "랜섬웨어", "악성코드"],
  nuclear: ["enrich", "우라늄", "원심분리", "iaea", "핵"],
  ceasefire: ["cease-fire", "truce", "정전", "휴전", "armistice"],
  talks: ["negotiat", "협상", "대화", "중재", "mediation"],
  summit: ["정상회담", "회담", "summit"],
  "peace-deal": ["평화협정", "평화 협정", "peace agreement", "peace plan", "평화안"],
  sanctions: ["제재", "embargo", "sanction"],
  invade: ["invasion", "침공", "침략", "incursion", "지상군", "ground offensive"],
  troops: ["deployment", "파병", "병력", "reinforce", "증원"],
  drill: ["military exercise", "훈련", "exercise", "연합훈련"],
  "regime-fall": ["정권 붕괴", "regime collapse", "fall of", "overthrow", "쿠데타", "coup"],
  "military-action": ["military operation", "군사작전", "군사 작전", "operation"],
  election: ["선거", "vote", "투표", "ballot"],
  resign: ["사임", "step down", "resign", "물러나", "impeach", "탄핵"],
  leader: ["지도자", "지도부", "leadership", "successor", "후계", "총비서", "대통령", "총리"],
  president: ["대통령", "president"],
  "prime-minister": ["총리", "prime minister"],
  "general-secretary": ["총비서", "general secretary"],
  "head-of-state": ["국가원수", "head of state"],
  agreement: ["합의", "agreement", "deal"],
  "trade-deal": ["trade deal", "trade agreement", "trade pact", "tariff", "무역", "관세", "통상"],
  join: ["가입", "join", "accession"],
  reopen: ["재개", "reopen", "returns to normal", "정상화"],
};

/**
 * 주체에 딸린 곁지명 — 이란의 공역 폐쇄는 호르무즈 기사로도 드러난다.
 * 나라 이름만 겹치는 먼 나라까지 넓히지 않으려고, 실제로 같은 사안이 되는 지명만 적는다.
 */
export const SUBJECT_REGIONS: Readonly<Record<string, readonly string[]>> = {
  iran: ["hormuz"],
  oman: ["hormuz"],
  qatar: ["hormuz"],
  uae: ["hormuz"],
  saudi: ["hormuz", "red-sea"],
  yemen: ["bab-el-mandeb", "red-sea"],
  houthi: ["bab-el-mandeb", "red-sea"],
  egypt: ["suez", "red-sea"],
  israel: ["gaza"],
  ukraine: ["black-sea"],
  russia: ["black-sea"],
  china: ["taiwan-strait", "south-china-sea"],
  taiwan: ["taiwan-strait"],
  philippines: ["south-china-sea"],
};

const SUBJECTS_BY_ID = new Map(SUBJECTS.map((s) => [s.id, s]));
const ACTIONS_BY_ID = new Map(ACTIONS.map((a) => [a.id, a]));

/** 같은 글을 여러 마켓에 대 볼 때의 중간 캐시 — 서버리스 메모리를 붙들지 않게 상한을 둔다 */
const KEYWORD_CACHE = new Map<string, string[]>();
const KEYWORD_CACHE_LIMIT = 2_048;

/** 무대별 주체 목록 — 기사에 붙은 무대 표기가 맞는지 볼 때 쓴다 */
const SUBJECTS_BY_THEATER = (() => {
  const map = new Map<NewsTheater, SubjectEntry[]>();
  for (const subject of SUBJECTS) {
    const list = map.get(subject.theater);
    if (list) list.push(subject);
    else map.set(subject.theater, [subject]);
  }
  return map;
})();

/**
 * 기사에 붙은 무대 표기를 믿을 수 있는지.
 *
 * 뉴스 스트림은 기사마다 무대를 하나 붙이는데, 여러 무대가 섮인 기사는 엉뚝한 무대에 들어간다.
 * `Trump: I talked to Putin, I want to see a permanent ceasefire in Ukraine`가 middle-east로,
 * `Wheat Extends Drop ... Ukraine 'Holiday' Truce`가 china-taiwan으로 분류된 것을 실데이터에서 했다.
 * 그런 기사를 «다른 무대»라는 이유로 버리면 보도 축이 0건이 된다.
 * 다만 진짜 그 무대 기사까지 끌어오면 오탐이 된다(`Japan's invasion of Northeast China`).
 * 그래서 글에 그 무대 주체가 하나도 없을 때만 «표기가 틀렸다»고 본다.
 */
export function theaterSubjectsPresent(text: string, theater: NewsTheater | null): boolean {
  if (!theater) return false;
  const subjects = SUBJECTS_BY_THEATER.get(theater) ?? [];
  const lower = text.toLowerCase();
  return subjects.some((subject) => subject.variants.some((v) => hasVariant(lower, v)));
}

export function subjectById(id: string): SubjectEntry | null {
  return SUBJECTS_BY_ID.get(id) ?? null;
}

export function actionById(id: string): ActionEntry | null {
  return ACTIONS_BY_ID.get(id) ?? null;
}

export function isSubjectId(id: string): boolean {
  return SUBJECTS_BY_ID.has(id);
}

export function isActionId(id: string): boolean {
  return ACTIONS_BY_ID.has(id);
}

/** 글에서 잡히는 모든 핵심어 id (주체 → 행위 순). */
export function matchKeywordIds(text: string): string[] {
  const cached = KEYWORD_CACHE.get(text);
  if (cached) return cached;
  const lower = text.toLowerCase();
  const ids: string[] = [];
  for (const s of SUBJECTS) {
    if (s.variants.some((v) => hasVariant(lower, v))) ids.push(s.id);
  }
  for (const a of ACTIONS) {
    if (a.variants.some((v) => hasVariant(lower, v))) ids.push(a.id);
  }
  // 한 요청에서 같은 기사 텍스트를 마켓 수만큼 다시 훑는다 — 결과가 같으니 한 번만 계산한다
  if (KEYWORD_CACHE.size >= KEYWORD_CACHE_LIMIT) KEYWORD_CACHE.clear();
  KEYWORD_CACHE.set(text, ids);
  return ids;
}

export type MarketKeywords = {
  ids: string[];
  subjectIds: string[];
  /** 질문에 실제로 나온 주체 — 태그로 딸려온 나라는 뺙ည다 */
  questionSubjectIds: string[];
  /**
   * 질문이 실제로 다루는 주체 하나 — 사전 순서에서 처음 걸린 좌표 있는 주체다.
   * 태그로 딸려온 나라(`united-states`)를 주체로 치지 않고 «이 마켓의 나라»를 고를 때 쓴다.
   */
  primarySubjectId: string | null;
  actionIds: string[];
  topic: PolymarketTopic;
  theater: NewsTheater | null;
  focus: PolymarketFocus | null;
  subjects: { ko: string[]; en: string[] };
};

/** 마켓 질문·사건 제목·태그에서 핵심어와 무대를 뽑는다. */
export function resolveMarketKeywords(parts: Array<string | null | undefined>): MarketKeywords {
  const text = parts.filter((p): p is string => Boolean(p && p.trim())).join(" ");
  const lower = text.toLowerCase();
  const subjectIds: string[] = [];
  for (const s of SUBJECTS) {
    if (s.variants.some((v) => hasVariant(lower, v))) subjectIds.push(s.id);
  }
  const actionIds: string[] = [];
  for (const a of ACTIONS) {
    if (a.variants.some((v) => hasVariant(lower, v))) actionIds.push(a.id);
  }

  // 사건 제목·태그까지 넣으면 질문에 없는 나라가 섞인다. 무대와 좌표는 질문 쪽을 먼저 본다.
  const questionLower = (parts[0] ?? "").toLowerCase();
  const questionSubjectIds: string[] = [];
  for (const s of SUBJECTS) {
    if (s.variants.some((v) => hasVariant(questionLower, v))) questionSubjectIds.push(s.id);
  }
  const primary =
    SUBJECTS.find((s) => s.focus && s.variants.some((v) => hasVariant(questionLower, v))) ??
    SUBJECTS.find((s) => s.focus && subjectIds.includes(s.id)) ??
    null;

  const focus = primary?.focus
    ? {
        lat: primary.focus.lat,
        lng: primary.focus.lng,
        labelKo: primary.ko,
        labelEn: primary.en,
      }
    : null;

  return {
    ids: [...subjectIds, ...actionIds],
    subjectIds,
    questionSubjectIds,
    primarySubjectId: primary?.id ?? null,
    actionIds,
    topic: classifyTopic(parts),
    theater: primary?.theater ?? null,
    focus,
    subjects: {
      ko: subjectIds.map((id) => SUBJECTS_BY_ID.get(id)?.ko ?? id),
      en: subjectIds.map((id) => SUBJECTS_BY_ID.get(id)?.en ?? id),
    },
  };
}

const MARITIME_CUES = [
  "strait", "해협", "airspace", "공역", "hormuz", "호르무즈", "mandeb", "만데브",
  "red sea", "홍해", "suez", "수에즈", "black sea", "흑해", "shipping", "해운",
  "tanker", "vessel", "선박", "port traffic", "blockade", "봉쇄", "naval", "해군",
  "panama canal", "파나마", "traffic returns", "통항",
];

const CONFLICT_CUES = [
  "ceasefire", "휴전", "정전", "war", "전쟁", "invade", "침공", "invasion",
  "strike", "타격", "공습", "attack", "공격", "military action", "군사 행동",
  "military operation", "missile", "미사일", "drone", "드론", "front", "전선",
  "peace deal", "평화 협정", "troops", "병력", "offensive", "공세", "drill", "훈련",
];

const LEADERSHIP_CUES = [
  "leader", "지도자", "leadership", "지도부", "president", "대통령", "prime minister",
  "총리", "general secretary", "총비서", "head of state", "국가원수", "election",
  "선거", "regime fall", "정권 붕괴", "out as", "resign", "사임", "step down",
  "successor", "후계", "join abraham", "다음 총비서",
];

function cueScore(lower: string, cues: readonly string[]): number {
  let score = 0;
  for (const cue of cues) {
    if (hasVariant(lower, cue)) score += 1;
  }
  return score;
}

/** 질문·제목·태그를 해협/전선/지도부/기타로 나눈다. 점수가 같으면 해협 → 전선 → 지도부 순. */
export function classifyTopic(parts: Array<string | null | undefined>): PolymarketTopic {
  const lower = parts.filter((p): p is string => Boolean(p && p.trim())).join(" ").toLowerCase();
  const maritime = cueScore(lower, MARITIME_CUES);
  const conflict = cueScore(lower, CONFLICT_CUES);
  const leadership = cueScore(lower, LEADERSHIP_CUES);
  const best = Math.max(maritime, conflict, leadership);
  if (best === 0) return "other";
  if (maritime === best) return "maritime";
  if (conflict === best) return "conflict";
  return "leadership";
}

/** 뉴스·문서 한 건이 마켓의 핵심어와 몇 개 맞는지. 주체가 하나도 없으면 근거로 보지 않는다. */
export function matchAgainstMarket(
  text: string,
  market: Pick<MarketKeywords, "ids" | "subjectIds">,
): { matched: string[]; hasSubject: boolean } {
  const hit = new Set(matchKeywordIds(text));
  const matched = market.ids.filter((id) => hit.has(id));
  const hasSubject = matched.some((id) => market.subjectIds.includes(id));
  return { matched, hasSubject };
}

/** 근거로 인정하는 최소 조건 — 핵심어 2개 이상, 그중 주체 1개 이상. */
export function isEvidenceMatch(
  text: string,
  market: Pick<MarketKeywords, "ids" | "subjectIds">,
): { ok: boolean; matched: string[] } {
  const { matched, hasSubject } = matchAgainstMarket(text, market);
  return { ok: matched.length >= 2 && hasSubject, matched };
}

/** 마켓의 주체와 나라 이름이 겹치는지 (국가 중대 일정을 붙일 때). */
export function matchesCountry(subjectIds: readonly string[], countryKo: string, countryEn: string): boolean {
  const ko = countryKo.trim();
  const en = countryEn.trim().toLowerCase();
  return subjectIds.some((id) => {
    const entry = SUBJECTS_BY_ID.get(id);
    if (!entry) return false;
    if (entry.countryKo && entry.countryKo === ko) return true;
    if (entry.countryEn && entry.countryEn.toLowerCase() === en) return true;
    return false;
  });
}

/**
 * 근거로 붙일지 — 주체와 사안이 둘 다 걸려야 한다.
 *
 * 예전에는 «핵심어 2개 이상 + 주체 1개» 였다. 주체 두 개만 겹치면
 * (`Iran` + `Israel`) 공역과 무관한 기사가 붙었고, 반대로 주체 하나만 나온
 * 짧은 속보(`이란 공역 폐쇄`)는 떨어졌다. 그래서 세는 방식을 바꿨다.
 *
 *   주체(마켓의 나라·인물, 또는 그 주체에 딸린 곁지명) 가 걸리고
 *   그 사안(마켓 행위어와 그 사안에서만 쓰는 말) 이 걸려야 참
 *
 * 곁지명은 `SUBJECT_REGIONS`에 적어 둔 것만 본다(이란↔호르무즈).
 */
export type SignalCheck = {
  ok: boolean;
  /** 마켓 핵심어 중 걸린 것 */
  matched: string[];
  /** 어느 쪽으로 주체가 걸렸는지 — 마켓 주체 / 곁지명 */
  entity: "subject" | "region" | null;
  /** 사안어가 걸렸는지 */
  issue: boolean;
};

function cueHit(lower: string, cues: readonly string[]): boolean {
  return cues.some((cue) => hasVariant(lower, cue));
}

/** 해협·항로 이야기인지 — 곁지명만으로 붙일 때는 같은 해협 얘기인지 한 번 더 본다 */
const CHOKEPOINT_CUES = [
  "hormuz", "호르무즈", "bab el-mandeb", "bab-el-mandeb", "만데브", "red sea", "홍해",
  "suez", "수에즈", "black sea", "흑해", "taiwan strait", "대만 해협", "south china sea",
  "남중국해", "panama canal", "파나마", "strait", "해협", "tanker", "유조선", "shipping",
  "해운", "vessel", "선박", "port", "항만", "transit", "통항",
];

/**
 * 사안 자체를 가리키는 말 — 마켓 행위어가 없을 때만 쓴다.
 * `war`·`전쟁` 같은 넓은 말은 넣지 않는다(`war crimes`가 걸린다).
 */
const ESCALATION_ISSUE = [
  "strike", "airstrike", "air strike", "공습", "타격", "missile", "미사일", "ballistic",
  "drone", "드론", "attack", "공격", "invasion", "침공", "blockade", "봉쇄",
  "cyberattack", "cyber attack", "hacking", "ransomware", "data breach", "해킹", "사이버 공격",
  "airspace", "공역", "notam", "closure", "폐쇄", "sanctions", "제재", "offensive",
  "공세", "military operation", "군사작전", "troops", "병력", "deployment", "파병",
];

function issueHitFor(lower: string, hit: Set<string>, actionIds: readonly string[], topic: PolymarketTopic): boolean {
  if (actionIds.some((id) => hit.has(id))) return true;
  for (const id of actionIds) {
    const cues = ISSUE_CUES[id];
    if (cues && cueHit(lower, cues)) return true;
  }
  // 행위어가 아예 없는 마켓(주체만 있는 질문)만 주제 단서로 본다
  if (actionIds.length === 0) {
    if (topic === "maritime") return cueScore(lower, MARITIME_CUES) > 0;
    if (topic === "conflict") return cueHit(lower, ESCALATION_ISSUE);
    if (topic === "leadership") return cueScore(lower, LEADERSHIP_CUES) > 0;
  }
  return false;
}

export function matchMarketSignal(
  text: string,
  market: {
    ids: readonly string[];
    subjectIds: readonly string[];
    /** 질문에 실제로 나온 주체 — 있으면 이걸 먼저 본다(태그로 딸려온 나라를 주체로 치지 않는다) */
    entityIds?: readonly string[];
    /** 없으면 ids에서 행위어만 골라 쓴다 */
    actionIds?: readonly string[];
    topic?: PolymarketTopic;
  },
): SignalCheck {
  const lower = text.toLowerCase();
  const hit = new Set(matchKeywordIds(lower));
  const matched = market.ids.filter((id) => hit.has(id));
  const actionIds = market.actionIds ?? market.ids.filter((id) => ACTIONS_BY_ID.has(id));
  const topic = market.topic ?? "other";
  const entityIds = market.entityIds && market.entityIds.length > 0 ? market.entityIds : market.subjectIds;

  const subjectHit = entityIds.some((id) => hit.has(id));
  const regionIds = new Set<string>();
  for (const id of entityIds) {
    for (const region of SUBJECT_REGIONS[id] ?? []) regionIds.add(region);
  }
  const regionHit = [...regionIds].some((id) => hit.has(id));
  const entity: SignalCheck["entity"] = subjectHit ? "subject" : regionHit ? "region" : null;

  const issue = issueHitFor(lower, hit, actionIds, topic);

  // 행위어가 아예 없는 마켓(주체만 있는 질문)은 주체 둘이 겹칠 때만 붙인다
  const ok =
    entity != null &&
    (actionIds.length > 0 ? issue : subjectHit && market.ids.filter((id) => hit.has(id)).length >= 2) &&
    // 곁지명만 걸렸을 때는 같은 해협·항로 얘기인지 한 번 더 본다
    (entity !== "region" || cueHit(lower, CHOKEPOINT_CUES));

  return { ok, matched, entity, issue };
}

/**
 * 느슨한 두 번째 기준 — 질문의 행위어가 좁을 때만 쓴다.
 *
 * «Will the Iranian regime fall by June 30, 2027?»처럼 행위어가 `regime-fall` 하나뿐인
 * 마켓은, 같은 무대에서 이란이 나오는 기사·공식문서가 수백 건이어도 정확히 «정권 붕괴»를
 * 말한 것만 세므로 0건이 된다. 그럴 때 보도·문서 축을 통째로 비우는 대신, 주체와 무대가
 * 분명한 자료까지 한 단계 넓혀 센다. 넓힌 사실은 화면과 결론에 그대로 적는다.
 *
 *   주체(또는 곁지명) 가 걸리고
 *   그 무대의 사안어(격화·외교 행위어, 주제 단서)가 걸려야 참
 *
 * 곁지명만 걸렸을 때는 같은 해협·항로 얘기인지 한 번 더 본다 — 엄격 매칭과 같은 규칙이다.
 */
export function matchMarketFallback(
  text: string,
  market: {
    ids: readonly string[];
    subjectIds: readonly string[];
    entityIds?: readonly string[];
    topic?: PolymarketTopic;
  },
): { ok: boolean; matched: string[]; entity: "subject" | "region" | null } {
  const lower = text.toLowerCase();
  const hit = new Set(matchKeywordIds(lower));
  const matched = market.ids.filter((id) => hit.has(id));
  const entityIds = market.entityIds && market.entityIds.length > 0 ? market.entityIds : market.subjectIds;

  const subjectHit = entityIds.some((id) => hit.has(id));
  const regionIds = new Set<string>();
  for (const id of entityIds) {
    for (const region of SUBJECT_REGIONS[id] ?? []) regionIds.add(region);
  }
  const regionHit = [...regionIds].some((id) => hit.has(id));
  const entity: "subject" | "region" | null = subjectHit ? "subject" : regionHit ? "region" : null;
  if (!entity) return { ok: false, matched, entity };
  if (entity === "region" && !cueHit(lower, CHOKEPOINT_CUES)) return { ok: false, matched, entity };

  // 중립 행위어(선거·대통령 같은 말)만으로는 붙이지 않는다 — 사안이 아니라 배경일 수 있다
  const actionHit = [...hit].some((id) => {
    const action = ACTIONS_BY_ID.get(id);
    return action != null && action.tone !== "neutral";
  });
  // 행위어가 사전에 없어도 사안어(핵·제재·공습…)가 있으면 같은 사안으로 본다
  const issueCueHit = Object.values(ISSUE_CUES).some((cues) => cueHit(lower, cues));
  const topic = market.topic ?? "other";
  const topicCue =
    topic === "maritime"
      ? cueScore(lower, MARITIME_CUES) > 0
      : topic === "conflict"
        ? cueHit(lower, ESCALATION_ISSUE)
        : topic === "leadership"
          ? cueScore(lower, LEADERSHIP_CUES) > 0
          : false;

  return { ok: actionHit || issueCueHit || topicCue, matched, entity };
}

/** 무대 id를 theater_signal_daily에서 쓰는 id 목록으로 넓힌다. */
export function signalTheaterIds(theater: NewsTheater | null): string[] {
  if (!theater) return [];
  if (theater === "russia-ukraine") return ["russia-ukraine", "ukraine"];
  if (theater === "china-taiwan") return ["china-taiwan", "taiwan"];
  return [theater];
}
