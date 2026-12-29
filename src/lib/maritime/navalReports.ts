/**
 * 해상군사활동 보도·훈련·공식발표 문장 분류.
 *
 * ── 왜 따로 두는가 ──────────────────────────────────────────────
 * 항행경보(NAVAREA)는 문형이 정해져 있어 정규식으로 국가·종류를 가려낼 수 있다.
 * 반면 뉴스 제목은 사람이 쓴 문장이라 "함정 이름"과 "활동 동사"가 함께 있어야
 * 군사 해양활동으로 본다. 함정 도입·수출, 인사, 기념행사, 사고 구조처럼
 * 배는 나오지만 활동이 아닌 기사가 절반이라 걸러 내는 규칙이 필요하다.
 *
 * 국가는 **본문에 먼저 나온 주체**를 쓴다. "중국·필리핀 남중국해 충돌"은
 * 중국 해경이 먼저 나오므로 중국, "U.S., Japanese EOD teams"는 미국이다.
 * 어느 나라 함정·부대인지 문장에 없으면 국가를 지어내지 않고 null을 돌려준다.
 *
 * 해역 좌표는 **보도에 적힌 해역의 대략 중심**이다. 배의 항적이 아니므로
 * 호출부가 `precision: "reported-area"`로 표기한다.
 */

import type { NavalActivityKind, NavalCountryCode } from "./navalActivity";

export type NavalReportVerdict =
  | { naval: true; kind: NavalActivityKind }
  | { naval: false };

/* ─────────────────────────── 해역 중심점 ─────────────────────────── */

type SeaArea = {
  /** 영문·한국어 표기 (소문자 비교) */
  names: readonly string[];
  label: string;
  lat: number;
  lng: number;
};

/**
 * 보도에 자주 나오는 해역의 대략 중심.
 * 정확한 해양 경계가 아니라 "그 해역 어디쯤"을 보여 주기 위한 값이다.
 */
export const NAVAL_SEA_AREAS: readonly SeaArea[] = [
  {
    names: [
      "south china sea",
      "남중국해",
      "남중국 해",
      "南海",
      "南中国海",
      "Южно-Китайское море",
      // 중국·대만 보도는 섬·초소 이름으로 해역을 말한다
      "黄岩岛",
      "黃岩島",
      "scarborough",
      "南沙群岛",
      "西沙群岛",
    ],
    label: "South China Sea",
    lat: 12,
    lng: 113,
  },
  {
    names: [
      "east china sea",
      "동중국해",
      "동중국 해",
      "东海",
      "東海",
      "Восточно-Китайское море",
      "钓鱼岛",
      "釣魚島",
      "senkaku",
      "diaoyu",
    ],
    label: "East China Sea",
    lat: 28,
    lng: 125,
  },
  { names: ["yellow sea", "west sea", "황해", "서해", "黄海", "黃海", "Жёлтое море"], label: "Yellow Sea", lat: 36, lng: 123 },
  {
    names: ["sea of japan", "east sea", "일본해", "동해", "日本海", "Японское море"],
    label: "Sea of Japan",
    lat: 40,
    lng: 135,
  },
  {
    names: ["taiwan strait", "대만해협", "대만 해협", "台湾海峡", "台灣海峽", "台海", "Тайваньский пролив"],
    label: "Taiwan Strait",
    lat: 24.5,
    lng: 119.5,
  },
  { names: ["luzon strait", "루손해협", "巴士海峡", "巴士海峽"], label: "Luzon Strait", lat: 21, lng: 121.5 },
  {
    names: ["philippine sea", "필리핀해", "필리핀 해", "菲律宾海", "Филиппинское море"],
    label: "Philippine Sea",
    lat: 20,
    lng: 132,
  },
  { names: ["sea of okhotsk", "오호츠크해", "鄂霍次克海", "Охотское море"], label: "Sea of Okhotsk", lat: 54, lng: 150 },
  { names: ["bering sea", "베링해"], label: "Bering Sea", lat: 58, lng: -178 },
  { names: ["chukchi sea", "추크치해"], label: "Chukchi Sea", lat: 70, lng: -170 },
  { names: ["beaufort sea", "보퍼트해"], label: "Beaufort Sea", lat: 72, lng: -145 },
  { names: ["east siberian sea", "동시베리아해"], label: "East Siberian Sea", lat: 74, lng: 160 },
  { names: ["laptev sea", "랍테프해"], label: "Laptev Sea", lat: 76, lng: 125 },
  { names: ["kara sea", "카라해"], label: "Kara Sea", lat: 74, lng: 60 },
  { names: ["barents sea", "바렌츠해", "巴伦支海", "Баренцево море", "Баренцев"], label: "Barents Sea", lat: 73, lng: 40 },
  { names: ["norwegian sea", "노르웨이해"], label: "Norwegian Sea", lat: 66, lng: 5 },
  { names: ["giuk gap", "giuk"], label: "GIUK gap", lat: 62, lng: -10 },
  { names: ["baltic sea", "발트해", "波罗的海", "Балтийское море", "Балтика", "Балтийск"], label: "Baltic Sea", lat: 58, lng: 20 },
  { names: ["black sea", "흑해", "黑海", "Чёрное море", "Черное море", "Черноморск"], label: "Black Sea", lat: 43.5, lng: 34 },
  { names: ["sea of azov", "아조프해", "亚速海", "Азовское море"], label: "Sea of Azov", lat: 46, lng: 37 },
  { names: ["mediterranean", "지중해", "地中海", "Средиземное море"], label: "Mediterranean", lat: 35, lng: 18 },
  { names: ["aegean", "에게해"], label: "Aegean Sea", lat: 38.5, lng: 25 },
  { names: ["adriatic", "아드리아해"], label: "Adriatic Sea", lat: 43, lng: 15 },
  { names: ["north sea", "북해"], label: "North Sea", lat: 56, lng: 3 },
  { names: ["english channel", "영국해협"], label: "English Channel", lat: 50, lng: 0 },
  { names: ["gulf of aden", "아덴만", "亚丁湾", "Аденский залив"], label: "Gulf of Aden", lat: 12.5, lng: 47 },
  { names: ["red sea", "홍해", "红海", "紅海", "Красное море"], label: "Red Sea", lat: 20, lng: 38 },
  { names: ["arabian sea", "아라비아해", "阿拉伯海", "Аравийское море"], label: "Arabian Sea", lat: 15, lng: 65 },
  { names: ["bay of bengal", "벵골만", "孟加拉湾", "Бенгальский залив"], label: "Bay of Bengal", lat: 15, lng: 88 },
  { names: ["andaman sea", "안다만해"], label: "Andaman Sea", lat: 10, lng: 95 },
  { names: ["persian gulf", "arabian gulf", "페르시아만"], label: "Persian Gulf", lat: 26, lng: 52 },
  { names: ["strait of hormuz", "hormuz", "호르무즈", "霍尔木兹海峡", "Ормузский пролив"], label: "Strait of Hormuz", lat: 26.5, lng: 56.5 },
  { names: ["gulf of oman", "오만만"], label: "Gulf of Oman", lat: 24.5, lng: 58.5 },
  { names: ["strait of malacca", "malacca", "말라카해협"], label: "Strait of Malacca", lat: 4, lng: 100 },
  { names: ["sunda strait", "순다해협"], label: "Sunda Strait", lat: -6, lng: 105.5 },
  { names: ["bab el-mandeb", "bab al-mandab", "바브엘만데브"], label: "Bab el-Mandeb", lat: 12.6, lng: 43.4 },
  { names: ["suez", "수에즈"], label: "Suez", lat: 29, lng: 32.5 },
  { names: ["sea of marmara", "마르마라해"], label: "Sea of Marmara", lat: 40.7, lng: 28 },
  { names: ["coral sea", "산호해"], label: "Coral Sea", lat: -18, lng: 155 },
  { names: ["tasman sea", "태즈먼해"], label: "Tasman Sea", lat: -37, lng: 160 },
  { names: ["indian ocean", "인도양", "印度洋", "Индийский океан"], label: "Indian Ocean", lat: -10, lng: 75 },
  { names: ["north pacific", "북태평양"], label: "North Pacific", lat: 30, lng: 170 },
  { names: ["south pacific", "남태평양"], label: "South Pacific", lat: -20, lng: -160 },
  { names: ["western pacific", "서태평양", "西太平洋", "Западная часть Тихого океана"], label: "Western Pacific", lat: 20, lng: 140 },
  { names: ["pacific ocean", "태평양", "太平洋", "Тихий океан"], label: "Pacific Ocean", lat: 20, lng: -160 },
  { names: ["north atlantic", "북대서양"], label: "North Atlantic", lat: 40, lng: -40 },
  { names: ["south atlantic", "남대서양"], label: "South Atlantic", lat: -30, lng: -20 },
  { names: ["atlantic ocean", "대서양", "大西洋", "Атлантический океан"], label: "Atlantic Ocean", lat: 30, lng: -40 },
  { names: ["caribbean", "카리브해"], label: "Caribbean Sea", lat: 15, lng: -75 },
  { names: ["gulf of mexico", "멕시코만"], label: "Gulf of Mexico", lat: 25, lng: -90 },
  { names: ["arctic ocean", "북극해", "北冰洋", "Северный Ледовитый океан"], label: "Arctic Ocean", lat: 85, lng: 0 },
  { names: ["southern ocean", "남극해"], label: "Southern Ocean", lat: -60, lng: 0 },
];

export type NavalAreaHit = { lat: number; lng: number; label: string };

/** 이름은 소문자로 견준다 — 러시아어처럼 대문자로 시작하는 표기를 그대로 넣어도 잡히게 */
const SEA_AREA_MATCHERS: ReadonlyArray<{ area: SeaArea; names: string[] }> = NAVAL_SEA_AREAS.map(
  (area) => ({ area, names: area.names.map((name) => name.toLowerCase()) }),
);

/** 글에 적힌 해역 이름을 찾아 대략 중심점을 돌려준다. 없으면 null */
export function locateNavalArea(parts: ReadonlyArray<string | null | undefined>): NavalAreaHit | null {
  const texts = parts.map((part) => (part ?? "").normalize("NFKC").toLowerCase());
  for (const { area, names } of SEA_AREA_MATCHERS) {
    for (const text of texts) {
      if (!text) continue;
      if (names.some((name) => text.includes(name))) {
        return { lat: area.lat, lng: area.lng, label: area.label };
      }
    }
  }
  return null;
}

/* ─────────────────────────── 국가 주체 ─────────────────────────── */

type CountryPattern = { country: NavalCountryCode; re: RegExp };

/**
 * 함정·해군·해안경비대를 가리키는 말만 국가로 옮긴다.
 * 나라 이름만 있는 경우("남중국해", "필리핀")는 주체가 아니므로 넣지 않는다.
 * 단, "필리핀 해군"처럼 나라 이름이 함정 주체와 붙어 나오면 그 나라 군으로 본다.
 */
const REPORT_COUNTRY_PATTERNS: readonly CountryPattern[] = [
  // — 북한
  {
    country: "KP",
    re: /조선인민군\s*해군|북한\s*해군|북\s*해군|korean\s+people'?s\s+army\s+navy|north\s+korean\s+navy|kpa\s+navy|조선인민군\s*해상\s*전력/i,
  },
  // — 한국
  {
    country: "KR",
    re: /대한민국\s*해군|한국\s*해군|우리\s*해군|국군\s*해군|해군\s*(?:본부|참모총장|작전사|1함대|2함대|3함대|기동함대|잠수함사|항공사)?\s*(?:순항훈련|훈련|기동|전개|실사격|사격|입항|출항|초계|구축함|호위함|잠수함|상륙함|항모)|rok\s+navy|republic\s+of\s+korea\s+navy|south\s+korean\s+(?:navy|warship|destroyer|frigate)|korean\s+navy|한미일\s*해군|합동참모본부|해군작전사령부|해군\s*기동함대/i,
  },
  // — 일본
  {
    country: "JP",
    re: /해상자위대|海上自衛隊|護衛艦|일본\s*해군|일본\s*해상보안청|jmsdf|japan\s+maritime\s+self-?defense\s+force|japanese\s+(?:navy|maritime|warship|destroyer)|japan\s+coast\s+guard|해상보안청|js\s+[a-z]{2,}/i,
  },
  // — 중국
  {
    country: "CN",
    re: /중국\s*해군|중\s*해군|中\s*해군|中\s*해경|인민해방군\s*해군|\bPLA\b|\bCCG\b|pla\s*navy|pla\s*\(n\)|people'?s\s+liberation\s+army\s+navy|중국\s*해경|중\s*해경|중국해경|china\s+coast\s+guard|chinese\s+(?:navy|coast\s+guard|warship|destroyer|aircraft\s+carrier)|中国海军|中国海軍|中國海軍|解放军海军|解放軍海軍|解放军|解放軍|共军|共軍|中国海警|中國海警|海警局|南部战区|东部战区|北部战区|中国军舰|中国舰艇|산둥함|푸젠함|랴오닝함|쓰촨함|辽宁舰|山东舰|福建舰|四川舰|南昌舰|遼寧艦|山東艦|福建艦|南昌艦|\bchinese\b|ВМС\s+Кита|Китайск\S*\s+(?:флот|ВМС|корабл)/i,
  },
  // PLAN은 대문자로만 쓴다 — "plan"(계획)과 구분해야 한다
  { country: "CN", re: /\bPLAN\b/ },
  // — 러시아
  {
    country: "RU",
    re: /러시아\s*해군|러\s*해군|러시아\s*(?:태평양|북방|발트|흑해)\s*함대|russian\s+(?:navy|fleet|warship|destroyer|submarine)|russian\s+(?:pacific|northern|baltic|black\s+sea)\s+fleet|russia'?s\s+(?:pacific|northern|baltic|black\s+sea)\s+fleet|\brussian\b|rfs\s+[a-z]|ВМФ|Российск\S*\s+(?:флот|ВМС)|ВМС\s+России|Военно-морск\S*\s+флот|(?:Черноморск|Северн|Балтийск|Тихоокеанск|Каспийск)[а-яё]*\s+флотили|(?:Черноморск|Северн|Балтийск|Тихоокеанск)[а-яё]*\s+флот|российск[а-яё]*\s+(?:флот|корабл|подлодк|фрегат|эсмин|корвет|авианос)|корабл\S*\s+(?:флота|ВМФ|России)|подлодк\S*\s+(?:флота|ВМФ|России)/i,
  },
  // — 미국
  {
    country: "US",
    re: /미\s*해군|미국\s*해군|미\s*5함대|미\s*7함대|u\.?s\.?\s+(?:navy|coast\s+guard|warship|destroyer)|u\.?s\.?\s+(?:pacific|atlantic|fifth|sixth|seventh)\s+fleet|united\s+states\s+navy|uss\s+[a-z]|carrier\s+strike\s+group|usni|미\s*항모|ВМС\s+США|американск\S*\s+(?:флот|ВМС)/i,
  },
  // — 영국
  {
    country: "GB",
    re: /영국\s*해군|영\s*해군|royal\s+navy|hms\s+[a-z]|british\s+(?:navy|warship|destroyer|frigate|carrier)|uk\s+navy/i,
  },
  // — 프랑스
  {
    country: "FR",
    re: /프랑스\s*해군|marine\s+nationale|french\s+(?:navy|warship|frigate|destroyer|carrier)|fs\s+[a-z]{2,}/i,
  },
  // — 독일
  { country: "DE", re: /독일\s*해군|deutsche\s+marine|german\s+(?:navy|frigate|warship)|fgs\s+[a-z]/i },
  // — 이탈리아
  {
    country: "IT",
    re: /이탈리아\s*해군|marina\s+militare|italian\s+(?:navy|frigate|destroyer|carrier)|its\s+[a-z]{2,}/i,
  },
  // — 스페인
  {
    country: "ES",
    re: /스페인\s*해군|armada\s+española|armada\s+espanola|spanish\s+(?:navy|frigate|warship)|esps\s+[a-z]/i,
  },
  // — 포르투갈
  { country: "PT", re: /포르투갈\s*해군|portuguese\s+navy/i },
  // — 네덜란드
  {
    country: "NL",
    re: /네덜란드\s*해군|royal\s+netherlands\s+navy|dutch\s+(?:navy|frigate|warship)/i,
  },
  // — 벨기에
  { country: "BE", re: /벨기에\s*해군|belgian\s+navy/i },
  // — 노르웨이
  {
    country: "NO",
    re: /노르웨이\s*해군|노르웨이\s*프리깃|royal\s+norwegian\s+navy|norwegian\s+(?:navy|frigate|warship|coast\s+guard)/i,
  },
  // — 스웨덴
  { country: "SE", re: /스웨덴\s*해군|swedish\s+(?:navy|submarine|warship)/i },
  // — 덴마크
  { country: "DK", re: /덴마크\s*해군|danish\s+(?:navy|frigate|warship)/i },
  // — 핀란드
  { country: "FI", re: /핀란드\s*해군|finnish\s+navy/i },
  // — 폴란드
  { country: "PL", re: /폴란드\s*해군|polish\s+(?:navy|frigate|warship)/i },
  // — 발트 3국
  { country: "LT", re: /리투아니아\s*해군|lithuanian\s+navy/i },
  { country: "LV", re: /라트비아\s*해군|latvian\s+navy/i },
  { country: "EE", re: /에스토니아\s*해군|estonian\s+navy/i },
  // — 루마니아·불가리아
  { country: "RO", re: /루마니아\s*해군|romanian\s+(?:navy|frigate)/i },
  { country: "BG", re: /불가리아\s*해군|bulgarian\s+navy/i },
  // — 그리스
  { country: "GR", re: /그리스\s*해군|hellenic\s+navy|greek\s+(?:navy|frigate|warship)/i },
  // — 튀르키예
  {
    country: "TR",
    re: /튀르키예\s*해군|터키\s*해군|turkish\s+(?:navy|frigate|warship|coast\s+guard)|tcg\s+[a-z]|deniz\s+kuvvetleri/i,
  },
  // — 우크라이나
  { country: "UA", re: /우크라이나\s*해군|ukrainian\s+(?:navy|naval|drone|sea\s+drone)/i },
  // — 이스라엘
  { country: "IL", re: /이스라엘\s*해군|israeli\s+(?:navy|naval|warship)|idf\s+navy/i },
  // — 이란
  {
    country: "IR",
    re: /이란\s*(?:해군|해경|혁명수비대)|\birgc\b|irgc\s+navy|irgcn|iranian\s+(?:navy|coast\s+guard|warship)|islamic\s+revolutionary\s+guard\s+navy/i,
  },
  // — 사우디
  { country: "SA", re: /사우디\s*해군|saudi\s+(?:navy|naval|warship)|royal\s+saudi\s+naval/i },
  // — 아랍에미리트·카타르·오만·쿠웨이트
  { country: "AE", re: /아랍에미리트\s*해군|emirati\s+navy|uae\s+navy/i },
  { country: "QA", re: /카타르\s*해군|qatari\s+navy/i },
  { country: "OM", re: /오만\s*해군|omani\s+navy|royal\s+navy\s+of\s+oman/i },
  { country: "KW", re: /쿠웨이트\s*해군|kuwaiti\s+navy/i },
  // — 예멘·후티
  { country: "YE", re: /후티|houthi|예멘\s*해군|yemeni\s+navy/i },
  // — 이집트
  { country: "EG", re: /이집트\s*해군|egyptian\s+(?:navy|warship|frigate)/i },
  // — 인도
  {
    country: "IN",
    re: /인도\s*해군|인도\s*해안경비대|indian\s+navy|indian\s+coast\s+guard|\bins\s+[a-z]{2,}|индийск\S*\s+(?:флот|ВМС)/i,
  },
  // — 파키스탄
  { country: "PK", re: /파키스탄\s*해군|pakistani\s+(?:navy|warship)|\bpns\s+[a-z]/i },
  // — 방글라데시
  { country: "BD", re: /방글라데시\s*해군|bangladeshi\s+(?:navy|coast\s+guard)/i },
  // — 말레이시아
  { country: "MY", re: /말레이시아\s*해군|malaysian\s+(?:navy|coast\s+guard)|royal\s+malaysian\s+navy/i },
  // — 싱가포르
  { country: "SG", re: /싱가포르\s*해군|singapore\s+(?:navy|coast\s+guard)/i },
  // — 태국
  { country: "TH", re: /태국\s*해군|thai\s+navy|royal\s+thai\s+navy/i },
  // — 인도네시아
  { country: "ID", re: /인도네시아\s*해군|indonesian\s+(?:navy|warship)|tni\s+al/i },
  // — 베트남
  { country: "VN", re: /베트남\s*해군|vietnamese\s+(?:navy|coast\s+guard)/i },
  // — 대만
  {
    country: "TW",
    re: /대만\s*(?:해군|해경|해안경비대|해순서|해순청)|taiwan(?:ese)?\s+(?:navy|naval|coast\s+guard|warship|frigate|destroyer|submarine)|taiwan'?s\s+(?:navy|coast\s+guard)|republic\s+of\s+china\s+(?:navy|coast\s+guard)|roc\s+navy|\brocn\b|\brocs\s+[a-z]|coast\s+guard\s+administration|中華民國海軍|中华民国海军|臺灣海軍|台灣海軍|台湾海军|我國海軍|國軍艦艇|海巡署|海巡艦|海洋委員會海巡署|國軍(?:海軍|艦艇|艦)|我海軍|海鯤|敦睦艦隊|巡防艦|康定級|成功級|基隆級|濟陽級|(?<!(?:美國|美軍|日本|俄羅斯|菲律賓|英國|法國|德國|澳洲|印度|韓國|南韓|北韓|越南|中國|中共|解放軍|共軍|北約|多國|各國))海軍(?=[^\n]*(?:台灣|臺灣|國軍|金門|馬祖|東沙|澎湖|太平島))|(?<=(?:台灣|臺灣|國軍|金門|馬祖|東沙|澎湖|太平島)[^\n]*)(?<!(?:美國|美軍|日本|俄羅斯|菲律賓|英國|法國|德國|澳洲|印度|韓國|南韓|北韓|越南|中國|中共|解放軍|共軍|北約|多國|各國))海軍/i,
  },
  // — 필리핀
  {
    country: "PH",
    re: /필리핀\s*(?:해군|해경|해안경비대)|필리핀\s*경비함|philippine\s+(?:navy|coast\s+guard|warship)|\bbrp\s+[a-z]/i,
  },
  // — 호주·뉴질랜드
  {
    country: "AU",
    re: /호주\s*해군|australian\s+(?:navy|warship|frigate|destroyer)|royal\s+australian\s+navy|hmas\s+[a-z]/i,
  },
  { country: "NZ", re: /뉴질랜드\s*해군|new\s+zealand\s+navy|royal\s+new\s+zealand\s+navy|hmnzs\s+[a-z]/i },
  // — 캐나다
  {
    country: "CA",
    re: /캐나다\s*해군|canadian\s+(?:navy|warship|frigate)|royal\s+canadian\s+navy|hmcs\s+[a-z]/i,
  },
  // — 멕시코·중남미
  { country: "MX", re: /멕시코\s*해군|mexican\s+(?:navy|marines)|semar/i },
  { country: "BR", re: /브라질\s*해군|brazilian\s+(?:navy|warship|frigate)|marinha\s+do\s+brasil/i },
  { country: "AR", re: /아르헨티나\s*해군|argentine\s+navy/i },
  { country: "CL", re: /칠레\s*해군|chilean\s+(?:navy|warship)/i },
  { country: "PE", re: /페루\s*해군|peruvian\s+navy/i },
  { country: "VE", re: /베네수엘라\s*해군|venezuelan\s+(?:navy|warship)/i },
  // — 아프리카
  { country: "ZA", re: /남아프리카\s*해군|south\s+african\s+navy/i },
  { country: "NG", re: /나이지리아\s*해군|nigerian\s+navy/i },
  // — NATO (기구 이름이 직접 나온 경우만 — 회원국 해군이 먼저 나오면 그 나라가 이긴다)
  {
    country: "NATO",
    re: /나토|\bnato\b|НАТО|snmg\s*\d?|snmcmg\s*\d?|standing\s+nato\s+maritime|allied\s+maritime\s+command|\bmarcom\b|baltic\s+sentry|\bbaltops\b|european\s+navy/i,
  },
];

/**
 * 글에서 가장 먼저 나오는 군사 주체의 나라.
 * 어느 나라 함정·부대인지 알 수 없으면 null — 지어내지 않는다.
 */
export function detectReportCountry(text: string): NavalCountryCode | null {
  const normalized = text.normalize("NFKC");
  let best: { index: number; country: NavalCountryCode } | null = null;
  for (const pattern of REPORT_COUNTRY_PATTERNS) {
    const match = pattern.re.exec(normalized);
    if (!match) continue;
    if (!best || match.index < best.index) best = { index: match.index, country: pattern.country };
  }
  return best?.country ?? null;
}

/* ─────────────────────────── 활동 여부·종류 ─────────────────────────── */

/** 함정·해군·해경을 가리키는 말 (제목에 있어야 한다) */
const NAVAL_SUBJECT_RE =
  /해군|함정|구축함|호위함|초계함|상륙함|항공모함|항모|잠수함|해경|해안경비대|해순서|해상자위대|함대|전단|소해함|기뢰함|군함|\bnavy\b|\bnaval\b|warships?|destroyer|frigate|corvette|aircraft\s+carrier|carrier\s+(?:strike\s+|battle\s+)?group\b|\bcarrier\s+USS\b|nuclear[- ]powered\s+carrier|submarine|amphibious|coast\s+guard|coastguard|(?:chinese|russian|taiwanese|japanese|philippine|korean|vietnamese|indonesian|malaysian|indian|american|u\.?s\.?|navy|coast\s+guard|patrol)\s+cutters?\b|(?:naval|navy|battle|surface|submarine|expeditionary|pacific|atlantic|baltic|black\s+sea|northern|russian|chinese|u\.?s\.?|indian|japanese|korean|taiwanese|philippine)[\s-]+fleet\b|\bfleet\s+of\s+(?:warships?|ships?|vessels?)\b|flotilla|minesweeper|\bSNMG\s*\d?\b|\bSNMCMG\s*\d?\b|standing\s+nato\s+maritime|\bmarcom\b|baltic\s+sentry|\bbaltops\b|(?:chinese|russian|taiwanese|japanese|philippine|korean|vietnamese|indonesian|malaysian|indian)\s+(?:ships?|vessels?|cutters?)|military\s+(?:ships?|vessels?)|\bSSBN\b|\bSSN\b|\bJMSDF\b|\bROKN\b|\bIRGC\b|海上自衛隊|護衛艦|海軍|海军|中国海軍|中国人民解放军|中國人民解放軍|中国海军|中國海軍|解放军海军|海警|海巡|中国海警|舰艇|艦艇|军舰|軍艦|戰艦|战舰|舰队|艦隊|航母|航空母舰|驱逐舰|驅逐艦|护卫舰|護衛艦|潜艇|潛艇|海警船|战区|戰區|巡防艦|潛艦|共艦|海鯤|敦睦艦隊|marine\s+nationale|armada|marina\s+militare|deutsche\s+marine|marinha|tni\s+al|deniz\s+kuvvetleri|ВМФ|флот|корабл|крейсер|фрегат|эсмин|корвет|подлодк|авианосец|АПЛ/i;

/** 해역만 적힌 자료(공식 발표·훈련)에서 함정이 없어도 인정하는 말 */
const SEA_CONTEXT_RE = /해역|해상|공해상|근해|연안|해양|waters|seas?\b|maritime|offshore|coast\b/i;

/** 활동을 뜻하는 동사·명사 */
const ACTIVITY_RE =
  /훈련|연습|실사격|사격|포술|시험\s*발사|시험발사|발사|전개|출항|입항|통과|초계|기동|나포|억류|검문|충돌|대치|봉쇄|추적|요격|호위|타격|공격|피격|침몰|어뢰|기뢰|작전|방문|순항|deploy\w*|sail\w*|sortie\w*|transit\w*|patrol\w*|exercis\w*|drill\w*|live[- ]fire\w*|fir(?:e|es|ed|ing)\b|launch\w*|test[- ]fir\w*|\btests?\b|\btesting\b|intercept\w*|shadow\w*|track\w*|blockad\w*|seiz\w+|detain\w*|collid\w*|collision|clash\w*|confront\w*|board\w*|escort\w*|maneuver\w*|manoeuvre\w*|mobiliz\w*|visit\w*|arriv\w*|loiter\w*|expel\w*|spar(?:s|ring)?\b|water[- ]cannon\w*|port\s+call|conduct\w*|operat\w*|activit\w*|활동|attack\w*|damag\w*|sink\w*|sank\b|mine\w*|torpedo\w*|missile\s+(?:test|launch)|strike\s+group|déploiement|déployé|exercice|manœuvre|patrouille|tir\s|despliegue|ejercicio|maniobra|patrulla|disparo|dispiegamento|esercitazione|manovra|pattuglia|desdobramento|exercício|patrulha|manöver|Übung|Einsatz|latihan|patroli|manuver|訓練|演習|哨戒|発射|巡航|演习|演練|演练|训练|軍演|军演|编队|巡查|巡逻|执法|护航|驱离|驅離|驱逐(?!舰)|驅逐(?!艦)|警告|拦截|攔截|拦阻|对峙|對峙|冲撞|衝撞|水炮|实弹|實彈|射击|射擊|炮击|航经|航經|穿越|通过|通過|出航|远航|遠航|抵近|监视|監視|警戒|部署|机动|機動|访问|訪問|抵达|抵達|导弹|導彈|操演|演訓|巡弋|巡邏|護航|編隊|跟監|監控|執法|海上測試|海試|試航|偵獲|заход|переход|поход|учени|стрельб|пуск|маневр|патрулир|эскортир|развертыван|сопровожден|прибыл|прибыть|вернул|вышел|вышл|направлен|направил|отправил|baltic\s+sentry|\bbaltops\b/i;

/** 활동이 아닌 기사 — 도입·수출·인사·행사·사고 구조·장비 소개 */
const NON_ACTIVITY_RE = new RegExp(
  [
    // 도입·건조·수출·예산
    "수출|판매|계약|도입|구매|건조|진수|취역|납품|인도\\s*식|현대화|개량|성능\\s*개선|예산|법안|방위비|증강\\s*계획|전력화\\s*계획|공동\\s*개발|사업\\s*수주|제안|공략|선보|교두보|입찰",
    "procure\\w*|export\\w*|arms\\s+sale|contract|purchase\\w*|acquir\\w*|build\\w*|construct\\w*|commissio\\w*|moderniz\\w*|upgrade\\w*|establish\\w*|\\bplans?\\b|\\bplanned\\b|readies\\b|to\\s+launch\\b|flight[- ]test|autonomous|unmanned\\s+(?:underwater|surface)|submersible|robot\\w*|drone\\s+unit|how\\s+\\d+\\s+outlets|frames?\\b|defen[cs]e\\s+bill|budget|deliver\\w*|unveil\\w*|debut|fleet\\s+expands?|plans?\\s+to\\s+build|\\badds?\\b|\\binduct\\w*",
    // 인사·의식·기념
    "입영|입대|모집|채용|악단|군악|의장대|기념|추모|박물관|전시관|훈장|취임|임명|전역|퇴역|지휘관\\s*취임|사령관\\s*취임|해군참모총장\\s*방문|상생|협약|업무협약|교육사|기초군사훈련|신병|입영식|병\\s*\\d+기",
    "suicid\\w*|자살|deaths?\\b|사망|\\bkilled\\b|\\bdied\\b|\\brecover\\w*\\b|obituar\\w*|memorial|museum|\\bband\\b|ceremon\\w*|anniversary|pavilion|parade|academy|graduation|takes?\\s+command|appoint\\w*|retire\\w*|nominat\\w*",
    // 사고 구조·인도적
    // 사고 구조·인도적 — "어선"·"fishing boat"는 넣지 않는다. 해경의 어선 나포·퇴거도
    // 실제 해상 대치라서, 어선 단어만으로 걸러 버리면 남중국해·센카쿠 대치 기사가 통째로 빠진다.
    "구조|구난|구출|이주민|밀입국|대피|소방|화재|의료|환자|rescue\\w*|fishermen|migrant\\w*|evacuat\\w*|(?<!live[- ])fire\\s*drill|firefighting|medical|hospital|wreckage|riverboat|cocaine|contraband|smuggl\\w*|drug\\s+(?:bust|seizure)|mine[- ]?(?:disposal|hunting)\\s+(?:system|vehicle)",
    // 분석·전망·장비 소개
    "분석|논평|사설|오피니언|전문가|평론|전망|회고|교훈|훈련법|교리|모의|시뮬레이션|제원|성능|에어쇼|방산전시회|공개\\s*행사|어떤\\s?(?:의미|신호|영향)|무슨\\s?(?:뜻|의미)|시사점|비결|역량",
    "analy[sz]\\w*|opinion|commentary|expert\\w*\\s+says|\\bwhy\\b|\\bhow\\b.*\\b(?:could|would)\\b|\\bwhat\\b[^.!?]{0,80}\\b(?:signals?|shows?|reveals?|means?|tells?|spells?)\\b|\\b(?:signals?|shows?|reveals?|means?)\\s+(?:for|about|what)\\b|\\btakeaways?\\b|\\bwhat\\s+to\\s+know\\b|\\bcould\\s+mean\\b|specification\\w*|airshow|defen[cs]e\\s+expo|exhibition|simulation|war\\s*games?\\s+theory",
    // 도입·건조·수출 — 중국어·러시아어
    "出口|采购|採購|订购|訂購|建造|下水|服役|入列|交付|预算|預算|合同|招标|航展|展览|展示",
    "контракт|поставк|строительств|закупк|экспорт|модернизац|перевооруж",
    // 사진 캡션
    "\\[image|\\[photo|in\\s+pictures|photos?\\s+of",
    // 공동 소방·구조 훈련
    "소방훈련|화재\\s*진압|search\\s+and\\s+rescue|\\bSAREX?\\b",
  ].join("|"),
  "i",
);

const MISSILE_ACTIVITY_RE =
  /(?:미사일|탄도|순항\s*미사일|극초음속|SLBM|ICBM)[^.!?]{0,40}(?:시험|시험발사|발사|사격|발사대)|시험\s*발사|(?:missile|ballistic|hypersonic|SLBM|ICBM)[^.!?]{0,40}(?:test|launch|fir)|(?:test|trial|fir\w*|launch\w*)[^.!?]{0,40}(?:missile|rocket|\bSSM\b|SLBM|ICBM)|test[- ]fir\w*|missile\s+test|(?:导弹|導彈|弹道|彈道|高超音速)[^。！？]{0,30}(?:试射|試射|发射|發射|测试|測試)|试射|試射|(?:ракет\w*)[^.!?]{0,30}(?:пуск|испытан|запуск)|пуск\w*[^.!?]{0,30}ракет/i;

const LIVE_FIRE_RE =
  /실사격|실탄\s*사격|포술|사격\s*훈련|gunnery|live[- ]fire|firing\s+(?:exercise|drill)|fired\s+(?:missiles?|torpedoes?)|实弹|實彈|射击|射擊|炮击|炮擊|(?:стрельб|огневой)/i;

const STANDOFF_RE =
  /충돌|대치|나포|억류|검문|물대포|봉쇄|피격|침몰|clash\w*|collision|collid\w*|seiz\w+|detain\w*|water[- ]cannon\w*|blockad\w*|standoff|confront\w*|struck\s+by|hit\s+by|damag\w*|sank\b|expel\w*|spar(?:s|ring)?\b|对峙|對峙|冲撞|衝撞|碰撞|水炮|驱离|驅離|拦阻|攔阻|拦截|攔截|扣押|驱赶|驅趕/i;

const SUBMARINE_RE = /잠수함|submarine|\bSSBN\b|\bSSN\b|潜艇|潛艇|подлодк|АПЛ/i;

const CARRIER_RE =
  /항공모함|항모|aircraft\s+carrier|carrier\s+strike\s+group|carrier\s+group|航母|航空母舰|航空母艦|авианосец/i;

const EXERCISE_RE =
  /훈련|연습|exercise|drill|maneuver|manoeuvre|war\s*games?|소해|countermeasure|워게임|訓練|演習|演习|演练|演練|训练|操演|演訓|軍演|军演|联合演习|聯合演習|exercice|ejercicio|esercitazione|exerc[ií]cio|Übung|übung|manöver|manobra|maniobra|latihan|учени|маневр|\bbaltops\b/i;

/**
 * 보도·공식 발표 한 건이 군사 해양활동인지, 어떤 종류인지 정한다.
 * `allowSeaOnly`는 "대만 주변 해역"처럼 함정 이름 없이 해역만 적은 공식 발표에 쓴다.
 */
export function classifyNavalReport(text: string, options?: { allowSeaOnly?: boolean }): NavalReportVerdict {
  const normalized = text.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (!normalized) return { naval: false };

  const hasSubject = NAVAL_SUBJECT_RE.test(normalized);
  const hasSeaOnly = options?.allowSeaOnly === true && SEA_CONTEXT_RE.test(normalized);
  if (!hasSubject && !hasSeaOnly) return { naval: false };
  if (!ACTIVITY_RE.test(normalized)) return { naval: false };
  if (NON_ACTIVITY_RE.test(normalized)) return { naval: false };

  // 종류는 더 구체적인 표지부터 — "잠수함 대잠 훈련"은 훈련이고,
  // "잠수함으로 미사일 시험 발사"는 미사일 시험이다.
  const kind: NavalActivityKind = MISSILE_ACTIVITY_RE.test(normalized)
    ? "missile-test"
    : LIVE_FIRE_RE.test(normalized)
      ? "live-firing"
      : STANDOFF_RE.test(normalized)
        ? "maritime-standoff"
        : CARRIER_RE.test(normalized)
          ? "carrier-deployment"
          : EXERCISE_RE.test(normalized)
            ? "naval-exercise"
            : SUBMARINE_RE.test(normalized)
              ? "submarine-ops"
              : "fleet-movement";

  return { naval: true, kind };
}

/* ─────── 항행경보 원문에 적힌 국가 (주체가 아니라 관할·지명) ─────── */

/**
 * NGA·JHOD 경보 머리말은 보통 `해역. 나라.` 순서다.
 * 여기서 나오는 나라는 **경보가 가리키는 곳**이지 훈련 주체가 아니다.
 * 그래서 이 값은 `attribution: "stated-country"`로만 쓰고, 화면에 그렇게 적는다.
 * 우리 레이어가 다루는 나라(미·중·러·한·북·일·NATO·인도)만 국가 코드로 옮기고,
 * 그 밖의 나라는 국가 미상으로 두되 이름을 관할 줄에 남긴다.
 */
/**
 * 항행경보 머리말에 적히는 국가·지명 이름 → 우리 국가 코드.
 *
 * NGA 경보는 `해역. 나라.` 순서로 적는다. 여기 이름은 **경보가 가리키는 곳**이지
 * 훈련 주체가 아니다. 그래서 화면은 이 값을 `stated-country`로 따로 표시한다.
 * 미국 주·영토와 프랑스 해외영토처럼 경보에 자주 나오는 지명도 넣는다.
 */
const STATED_COUNTRY_NAMES: ReadonlyArray<{ names: readonly string[]; country: NavalCountryCode }> = [
  { country: "US", names: [
    "UNITED STATES", "UNITED STATES OF AMERICA", "USA", "U.S.", "U.S.A.",
    "CALIFORNIA", "VIRGINIA", "FLORIDA", "HAWAII", "ALASKA", "GUAM", "PUERTO RICO",
    "US VIRGIN ISLANDS", "NORTHERN MARIANA ISLANDS", "AMERICAN SAMOA",
    "WASHINGTON", "OREGON", "TEXAS", "LOUISIANA", "GEORGIA", "SOUTH CAROLINA",
    "NORTH CAROLINA", "MARYLAND", "NEW JERSEY", "NEW YORK", "MASSACHUSETTS", "MAINE",
    "MISSISSIPPI", "ALABAMA",
  ] },
  { country: "CN", names: ["CHINA", "PRC", "PEOPLE'S REPUBLIC OF CHINA", "MAINLAND CHINA"] },
  { country: "RU", names: ["RUSSIA", "RUSSIAN FEDERATION"] },
  { country: "JP", names: ["JAPAN", "OKINAWA", "NANSEI", "NANPO", "RYUKYU"] },
  { country: "KR", names: ["SOUTH KOREA", "KOREA", "REPUBLIC OF KOREA"] },
  { country: "KP", names: ["NORTH KOREA", "DPRK"] },
  { country: "IN", names: ["INDIA"] },
  { country: "TW", names: ["TAIWAN", "REPUBLIC OF CHINA"] },
  { country: "GB", names: ["UNITED KINGDOM", "UK", "U.K.", "GREAT BRITAIN", "ENGLAND", "SCOTLAND", "WALES", "GIBRALTAR", "BERMUDA", "CAYMAN ISLANDS", "FALKLAND ISLANDS"] },
  { country: "FR", names: ["FRANCE", "FRENCH GUIANA", "REUNION", "MARTINIQUE", "GUADELOUPE", "NEW CALEDONIA", "FRENCH POLYNESIA", "MAYOTTE"] },
  { country: "DE", names: ["GERMANY"] },
  { country: "IT", names: ["ITALY"] },
  { country: "ES", names: ["SPAIN", "CANARY ISLANDS"] },
  { country: "PT", names: ["PORTUGAL", "AZORES", "MADEIRA"] },
  { country: "NL", names: ["NETHERLANDS", "ARUBA", "CURACAO"] },
  { country: "BE", names: ["BELGIUM"] },
  { country: "NO", names: ["NORWAY", "SVALBARD"] },
  { country: "SE", names: ["SWEDEN"] },
  { country: "DK", names: ["DENMARK", "GREENLAND", "FAROE ISLANDS"] },
  { country: "FI", names: ["FINLAND"] },
  { country: "PL", names: ["POLAND"] },
  { country: "LT", names: ["LITHUANIA"] },
  { country: "LV", names: ["LATVIA"] },
  { country: "EE", names: ["ESTONIA"] },
  { country: "RO", names: ["ROMANIA"] },
  { country: "BG", names: ["BULGARIA"] },
  { country: "GR", names: ["GREECE"] },
  { country: "TR", names: ["TURKEY", "TURKIYE", "TÜRKIYE"] },
  { country: "UA", names: ["UKRAINE"] },
  { country: "IL", names: ["ISRAEL"] },
  { country: "IR", names: ["IRAN"] },
  { country: "SA", names: ["SAUDI ARABIA"] },
  { country: "AE", names: ["UNITED ARAB EMIRATES", "UAE"] },
  { country: "QA", names: ["QATAR"] },
  { country: "OM", names: ["OMAN"] },
  { country: "KW", names: ["KUWAIT"] },
  { country: "YE", names: ["YEMEN"] },
  { country: "EG", names: ["EGYPT"] },
  { country: "PK", names: ["PAKISTAN"] },
  { country: "BD", names: ["BANGLADESH"] },
  { country: "MY", names: ["MALAYSIA"] },
  { country: "SG", names: ["SINGAPORE"] },
  { country: "TH", names: ["THAILAND"] },
  { country: "ID", names: ["INDONESIA"] },
  { country: "VN", names: ["VIETNAM"] },
  { country: "PH", names: ["PHILIPPINES"] },
  { country: "AU", names: ["AUSTRALIA"] },
  { country: "NZ", names: ["NEW ZEALAND"] },
  { country: "CA", names: ["CANADA"] },
  { country: "MX", names: ["MEXICO"] },
  { country: "BR", names: ["BRAZIL"] },
  { country: "AR", names: ["ARGENTINA"] },
  { country: "CL", names: ["CHILE"] },
  { country: "PE", names: ["PERU"] },
  { country: "VE", names: ["VENEZUELA"] },
  { country: "ZA", names: ["SOUTH AFRICA"] },
  { country: "NG", names: ["NIGERIA"] },
  { country: "NATO", names: ["NATO"] },
];

const STATED_NAME_TO_CODE = new Map<string, NavalCountryCode>(
  STATED_COUNTRY_NAMES.flatMap((entry) => entry.names.map((name) => [name, entry.country] as const)),
);

const SEA_AREA_NAMES = new Set(
  NAVAL_SEA_AREAS.flatMap((area) => [area.label.toLowerCase(), ...area.names.map((name) => name.toLowerCase())]),
);

/** 해역·수역을 가리키는 줄 — 경보 머리말에서 나라 자리를 차지한다 */
function looksLikeWater(line: string): boolean {
  const lower = line.toLowerCase();
  if (SEA_AREA_NAMES.has(lower)) return true;
  if (/\b(SEA|GULF|BAY|STRAIT|CHANNEL|OCEAN|PASSAGE|SOUND|RIVER|COAST|WATERS|BANK|RIDGE)\b/.test(line)) return true;
  return /^(NORTH|SOUTH|EAST|WEST|CENTRAL|EASTERN|WESTERN|NORTHERN|SOUTHERN)\s+(PACIFIC|ATLANTIC|INDIAN)/.test(line);
}

export type StatedCountry = {
  /** 국가 코드 — 원문 표기를 우리 목록의 나라로 옮긴 값 */
  country: NavalCountryCode | null;
  /** 원문에 적힌 이름 그대로 (목록 밖이면 이것만 남는다) */
  name: string | null;
};

export function detectStatedCountry(rawText: string): StatedCountry {
  const text = rawText.normalize("NFKC").toUpperCase();
  const header = text.split(/\b1\./)[0] ?? text;
  const lines = header
    .split(/[.\n]|,\s*(?=[A-Z]{4,})/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  // 해역 이름은 국가가 아니다 — 두 번째 줄부터가 보통 나라·지명이다
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (line.length < 3 || line.length > 40) continue;
    const code = STATED_NAME_TO_CODE.get(line);
    if (code) return { country: code, name: line };
    if (looksLikeWater(line)) continue;
    // 우리 목록 밖의 나라 — 이름만 남기고 코드는 주지 않는다
    if (/^[A-Z][A-Z' \-]{2,30}$/.test(line) && !/^(AREA|BOUND|WITHIN|MILES|IN\s|CANCEL|HAZARDOUS|MILITARY|NAVAL|GUNNERY|FIRING|SUBMARINE)/.test(line)) {
      return { country: null, name: line };
    }
  }
  return { country: null, name: null };
}
