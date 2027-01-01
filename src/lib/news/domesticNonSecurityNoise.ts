/**
 * 국내 정치·지역 사건처럼 안보와 상관없는 기사 걸러 내기.
 *
 * 지구본과 속보는 「지금 세계 어디가 긴장하는가」를 보여 주는 자리다. 그런데 2026-12-15 실서버
 * `?lang=en`의 `verified`에는 이스라엘·대만 매체의 지역 소식이 섞여 「확인된 속보」 자리에 앉아 있었다.
 *
 *   20  The wintry weather continues: local rain and thunderstorms on the way the forecast
 *   33  Taichung mayor-elect unveils some of her new staff
 *   44  The Knesset finally approved the repeal of the Ombudsman Law: 59 supported, 40 opposed
 *   69  SNU State of Affairs Declaration Led by Alumni and Outsiders
 *  113  Just Two Drinks Raise Gout Flare Risk 40%, Doctors Warn
 *  120  53 people were rescued from the fire in the tower in Jerusalem, 23 were evacuated for medical treatment
 *  145  Jerusalem man extradited from US over suspected sexual offenses after four-year legal battle
 *  176  New Balance Unveils $800 Made in Japan 991v1 'Lost Proto' for 25th Anniversary
 *  184  [North Korea Weather] Rain or snow in Pyongan, Yellow Sea, and Hamnam
 *  204  A 28-year-old cyclist was killed in a self-inflicted accident in Haifa
 *
 * 이스라엘 매체 피드(Times of Israel·JPost·Walla)는 전장 피드가 `unfiltered`라 정치면·지역면 기사가
 * 그대로 들어온다. 한국어 쪽은 더하다. 연합뉴스 북한·정치 피드 120건 중 스물몇 건이 대법원장 탄핵
 * 소추와 대학가 시국선언이었고, `[북한날씨]`는 하루에도 여러 건이 올라온다. 그 기사가 목록 위쪽에
 * 앉고 지구본에는 사건 핀이 됐다. 헌법재판소장 탄핵 시국선언, 성범죄자 송환, 빌딩 화재, 자전거 사고는
 * 이 서비스가 답할 질문이 아니다.
 *
 * 판정은 두 단계다.
 *  1. 작전·전략 표지가 하나라도 있으면 국내 소음이 아니다. 이 검사가 먼저다 — 소식을 놓치는 쪽이
 *     소음 하나 남기는 쪽보다 비싸다.
 *  2. 표지가 없을 때만 갈래를 본다. 갈래마다 「이 말이 있어야 그 갈래」인 신호를 좁게 잡았다.
 *     `fire`·`accident`·`court`·`municipal`은 신호 자체가 좁아(건물·차량·송환·시장) 군사 낱말과
 *     겹쳐도 보고, `weather`·`health`·`product`·`domestic-politics`는 군사 낱말이 함께 있으면 취소한다.
 *
 * 부르는 곳은 세 곳이다. `isFeedItemRelevant`는 이런 기사를 아예 받지 않고(번역·사진 보강 비용도
 * 아낀다), `buildNewsStream`은 목록에서 빼며, `translateNews`는 이미 캐시에 들어간 사본에서도 덜어 낸다.
 */
import type { NewsStreamPayload, NewsStreamItem } from "@/lib/news/types";
import { isNonStrategicCivilConstruction, isStrategicConstruction } from "@/lib/news/strategicConstruction";
import { isMajorCompanyNews, matchesAnySectorGenre } from "@/lib/news/economyGenres";
import { isStrategicInvestmentNews } from "@/lib/news/strategicInvestment";
import {
  hasHardConflictText,
  isSportsOrEntertainmentText,
  isSportsOutletName,
} from "@/lib/news/sportEntertainmentNoise";

export type DomesticNoiseKind =
  | "weather"
  | "health"
  | "product"
  | "fire"
  | "accident"
  | "court"
  | "municipal"
  | "sports-crowd"
  | "domestic-politics"
  | "review"
  | "local-tax"
  | "data-center"
  | "environment"
  | "lifestyle"
  | "corporate"
  | "history"
  | "notice"
  | "market"
  | "consumer"
  | "relocation";

/**
 * 작전·전략 표지 — 이것이 하나라도 있으면 어떤 갈래로도 국내 소음이라 하지 않는다.
 *
 * 무력 사용, 병력·편성, 해군·해협, 핵, 제재·수출통제, 동맹·억지, 정상회담·외교, 사이버·테러,
 * 민간인 피해, 그리고 국가 기반시설을 한 묶음으로 둔다.
 */
const HARD_SECURITY_RE = new RegExp(
  [
    // 무력 사용
    "airstrikes?|air[\\s-]?strikes?|air raids?|air campaign|airspace",
    "missiles?|ballistic|warheads?|nuclear|atomic|\\bicbm\\b|\\bslbm\\b|hypersonic|rocket (?:fire|attack|launch)",
    "shelling|artillery|mortar|bombardment|bombings?|bombed|car ?bomb|suicide (?:bomb|attack)",
    "\\bstrikes?\\b|\\bstruck\\b|\\bstrike\\b|repelled|retaliat\\w*",
    "drones?|\\buavs?\\b|loitering munition",
    "invasion|invaded|offensive|frontline|front[\\s-]?line|ceasefire|cease[\\s-]?fire|truce|armistice",
    "under fire|enemy fire|hostile fire|exchange of fire|open fire|live[\\s-]?fire|artillery fire|rocket fire|took fire",
    "enemy|hostile|combat|battlefield|battles? rage|fierce battle",
    // 병력·편성·해군
    "troops?|soldiers?|deploy\\w*|(?<!fire )\\bbrigades?\\b|battalions?|regiment|garrison|barracks|arms depot|ammunition",
    "warships?|destroyer|frigate|corvette|submarines?|carrier strike group|aircraft carrier|naval|navy|\\bfleet\\b",
    "fighter jets?|warplanes?|air force|interceptor|air defen[cs]e|patriot|thaad|s-400|iron dome",
    "weapons?|arms deal|arms sale|munitions|military aid|military (?:drill|exercise|maneuver)",
    // 핵·제재·해협·동맹
    "sanctions?|sanctioned|embargo|export controls?|blacklist|tariffs?",
    "blockade|hormuz|bab[\\s-]?el[\\s-]?mandeb|suez|malacca|taiwan strait|chokepoint|shipping lane|freedom of navigation",
    "maritime|sea lane",
    "(?<!\\b[56]g )alliance|\\bnato\\b|\\busfk\\b|\\bopcon\\b|deterrence|security cooperation|defen[cs]e cooperation|defen[cs]e (?:pact|deal|budget|policy)",
    // 외교
    "summits?|treaty|foreign ministers?|foreign ministry|embassy|ambassador|diplomat\\w*|state visit|bilateral talks?",
    "peace (?:deal|talks|plan|process|summit)|negotiat\\w*|mediation|mediators?",
    "\\bg7\\b|\\bg20\\b|\\bbrics\\b|\\bunsc\\b|security council|united nations|general assembly",
    // 비국가 무장·테러·사이버
    "terror\\w*|al[\\s-]?qaeda|\\bisis\\b|islamic state|hezbollah|hamas|houthis?|taliban|\\birgc\\b|\\bidf\\b|\\bpla\\b",
    "insurgen\\w*|militias?|rebels?|paramilitary|coup\\b|martial law|hostages?|refugees?|casualt\\w*",
    "cyber[\\s-]?attacks?|cyber[\\s-]?war\\w*|ransomware|hacking campaign|information warfare",
    // 민간인 피해·국가 기반시설
    "massacre|killings|civilian|war crimes?|international criminal court|\\bicc\\b|arrest warrant for",
    "gaza|west bank|settlers?|occupation|occupied|extremists?",
    "opposition leader|activist|dissident|journalist|human rights|political prisoner|protest\\w*",
    "forced labor|forced labour|comfort women|wartime labor",
    "refiner\\w*|pipeline|power plant|substation|power grid|nuclear plant|oil terminal",
    // 한국어
    "미사일|탄도|핵무기|핵실험|핵개발|핵잠|공습|폭격|포격|포성|무력도발|침공|휴전|정전협정",
    "전선|병력|사단|여단|함정|해군|항모|전투기|방공|방위|사드|천궁|아이언돔|군사훈련|합동훈련",
    "제재|수출통제|봉쇄|호르무즈|해협|항로|동맹|나토|주한미군|확장억제|억지력|억제력",
    "정상회담|외교|대사관|영사관|조약|수교|국교|사이버|테러|반군|민병|쿠데타|인질|난민|사상자",
    "민간인|전쟁범죄|국제형사재판소|기반시설|발전소|변전소|정유|송유관",
    "한반도|대북|남북|비핵화|인권|결의안|시위|집회|활동가|헤즈볼라|하마스|후티|탈레반|알카에다",
  ].join("|"),
  "i",
);

/** 갈래가 약한 쪽의 취소 조건 — 군사 낱말이 함께 있으면 그 갈래로 보지 않는다 */
const SOFT_SECURITY_RE =
  /\b(?:military|army|navy|defen[cs]e|security|forces|combat|wars?|attack\w*|strikes?|struck|killed|dead|died|wound\w*|battles?|clash\w*|police|armed|border)\b|군|병력|국방|안보|공격|타격|전쟁|사망|부상|경찰|무기|국경/i;

/** RSS 카테고리가 스스로 말하는 값 — 기사 칸 이름이 곧 표지다 */
const CATEGORY_KINDS: Array<[RegExp, DomesticNoiseKind]> = [
  [/^(?:weather|forecast|기상|날씨)$/i, "weather"],
  // RFA 「주간프로」 — 주간 생활·문화 방송 글(2026-12-23 7차 점검: 「크리스마스 빌리지에서 생긴 일」)
  [/^(?:주간프로|주간\s?프로그램)$/, "lifestyle"],
  [/^(?:health|wellness|fitness|nutrition|건강)$/i, "health"],
  // JPost 버거집 리뷰는 카테고리·발행처 칸이 `review`로 들어왔다(2026-12-20 점검)
  [/^(?:reviews?|restaurant reviews?|food reviews?|dining|recipes?|맛집|리뷰)$/i, "review"],
  [
    /^(?:lifestyle|food|travel|fashion|beauty|style|shopping|autos?|motoring|culture|art|music|books?|living|생활|문화)$/i,
    "product",
  ],
];

/** 날씨 — 대괄호 표지(`[북한날씨]`)이거나 예보꼴 문장 */
const WEATHER_PREFIX_RE =
  /^\s*[[(（［][^\])）］]{0,40}(?:북한\s?날씨|북날씨|날씨|기상|weather|forecast)[^\])）］]{0,24}[\])）］]/i;
const WEATHER_WORD_RE =
  /\b(?:weather|rain(?:s|fall)?|snow(?:fall|s)?|thunderstorms?|showers?|temperatures?|heat\s?wave|cold\s?wave|cold snap|typhoon|monsoon|hail|fog|frost|humidity|winds?|air quality)\b|날씨|기상|예보|기온|폭염|한파|장마|태풍|집중호우|강수|적설|황사|미세먼지|비\s?또는\s?눈|흐림|맑음|천둥번개|소나기/i;
const WEATHER_SHAPE_RE =
  /\b(?:continues?|on the way|outlook|advisory|warning|issued|in effect|expected|until|through|tonight|tomorrow|this week|highs?|lows?|forecast)\b|예보|전망|이어져|예상|당부/i;

/** 건강·생활 — 질환 낱말에 권고·연구 꼴이 붙어야 한다 */
const HEALTH_WORD_RE =
  /\b(?:gout|obesity|diabetes|cholesterol|blood pressure|diet|calories?|vitamins?|supplements?|hangover|insomnia|sleep|influenza|covid|allerg\w*|asthma|hair loss|skin care|aging|longevity|mental health|stress|exercise|workout|yoga|nutrition|protein)\b|건강|다이어트|비만|혈압|당뇨|콜레스테롤|숙취|불면|영양제|질환|통증|암\s?예방|통풍|고지혈|뇌졸중|심장병|치매|우울증|간경화/i;
const HEALTH_SHAPE_RE =
  /\b(?:doctors? warn|doctors? say|study finds|studies show|researchers? (?:say|find)|raise[sd]?[^.]{0,30}risk|risk (?:of|by|up)|\d+\s*(?:%|percent)[^.]{0,20}(?:risk|higher|increase)|health (?:tip|benefit|risk)|tips)\b|권고|경고|연구|높여|위험|늘어/i;

/** 제품 출시 — 동작(공개·출시)에 제품·전시회·기념판이 붙어야 한다 */
const PRODUCT_VERB_RE =
  /\b(?:unveils?|unveiled|debuts?|debuted|introduces?|launch(?:es|ed)?|rolls? out|releases?|showcases?|exports?|to export)\b|출시|공개|론칭|선봬|내놔|수출/i;
const PRODUCT_NOUN_RE =
  /\b(?:cars?|suv|sedan|pickup|trucks?|electric vehicle|phone|smartphone|tablet|laptop|smartwatch|sneakers?|shoes?|fragrance|perfume|cosmetic|eyewear|collection|lineup|line-?up|edition|console|headphones?|earbuds?|camera|humanoids?|robots?|wines?|whisk(?:e)?y|sake|liquor|spirits|beer|evs?|ev makers?|(?:\d+(?:st|nd|rd|th)|first|new) models?)\b|신차|스마트폰|한정판|컬렉션|에디션|자동차|기념판|출시작/i;
const HEAVY_EQUIPMENT_RE =
  /\btunnel[-\s]?boring machines?\b|\btbms?\b|\b(?:excavators?|bulldozers?|tower cranes?)\b|터널\s?굴착기|굴착기|굴진기/i;
const PRODUCT_EVENT_RE =
  /\b(?:bauma|auto ?show|motor show|autosalon|\bces\b|\bmwc\b|\bifa\b|expo|trade fair)\b|\b\d{1,3}(?:st|nd|rd|th)\s+anniversary\b|\banniversary edition\b|\blimited edition\b|모터쇼|박람회|바우마|오토살롱/i;

/** 화재 — 불이 난 자리에 사람이 갇히거나 구조된 꼴 */
const FIRE_WORD_RE = /\b(?:fire|blaze|inferno)\b|화재|불이\s?나|불이\s?났|불길|불에\s?타|불(?=[\s,.…·])|연기/i;
const FIRE_PLACE_RE =
  /\b(?:apartment|building|tower|high-?rise|house|home|residential|dormitor\w*|hotel|hospital|school|university|market|store|shop|warehouse|factory|restaurant|cafe|mall|church|mosque|temple)\b|아파트|빌라|빌딩|건물|주택|상가|공장|시장|호텔|병원|학교|창고|모텔|오피스텔|연립|고층|저층/i;
const FIRE_RESCUE_RE =
  /\b(?:rescued|trapped|evacuat\w*|injured|hospital|smoke|flames|burn\w*|death toll|killed)\b|구조|대피|진화|부상|사망|숨져|갇혀|갇힐|고립/i;

/** 사고 — 차량·자전거에 피해자가 붙은 꼴 */
const ACCIDENT_ACTOR_RE =
  /\b(?:cyclist|motorcyclist|pedestrian|driver|car|truck|lorry|van|bus|scooter|e-?scooter|tractor|taxi)\b|자전거|오토바이|승용차|화물차|버스|택시|보행자|운전자/i;
const ACCIDENT_EVENT_RE =
  /\b(?:crash(?:ed|es)?|collision|accident|hit-and-run|ran over|derail(?:ed|ment)?|overturn\w*|plunged)\b|교통사고|추돌|충돌|접촉사고|역주행|음주운전|전복|급발진|사고로/i;
const ACCIDENT_VICTIM_RE = /\b(?:killed|dead|dies|died|injured|wounded|hospital)\b|사망|숨져|부상|중상|경상/i;
/** 전기자전거·킥보드 — 충돌 낱말 없이 「rider seriously injured」로만 나오는 사고(라마트간, 2026-12-20) */
const PERSONAL_MOBILITY_RE =
  /\b(?:e-?bikes?|electric (?:bicycles?|bikes?|scooters?)|e-?scooters?|bicycles?)\b|전기\s?자전거|전동\s?킥보드|킥보드/i;

/** 맛집·음식 리뷰 — 가게·음식 낱말에 리뷰·추천 꼴이 붙어야 한다 */
const REVIEW_PLACE_RE =
  /\b(?:restaurants?|eatery|eateries|bistro|cafe|caf[eé]s|diner|burgers?|pizzas?|sushi|shawarma|falafel|hummus|bakery|bakeries|brunch|steakhouse|menu|chef|cuisine|dishes|cocktails?|wine bar)\b|맛집|식당|버거|피자|메뉴|셰프/i;
const REVIEW_SHAPE_RE =
  /\b(?:reviews?|reviewed|we tried|taste[sd]?|tasting|best|where to eat|worth (?:the|a) (?:visit|trip)|opens?|new spot|kosher|delicious|flavou?rs?)\b|리뷰|후기|추천|맛/i;

/** 지방세·주 세제 — 세금 낱말에 주·시·카운티 의회가 붙은 꼴(유타 데이터센터 세금, 2026-12-20) */
const LOCAL_TAX_RE =
  /\b(?:tax (?:breaks?|credits?|incentives?|exemptions?|hikes?|cuts?|abatements?|rebates?)|property tax(?:es)?|sales tax(?:es)?|state income tax|tax bill)\b|재산세|지방세|취득세/i;
const LOCAL_TAX_PLACE_RE =
  /\b(?:county|counties|city|cities|municipal|state (?:lawmakers|legislature|senate|house)|lawmakers|legislators?|legislature|governor|school district|utah|texas|ohio|arizona|nevada|idaho|georgia|virginia|indiana|iowa|oregon|wyoming|kansas|nebraska|oklahoma|data cent(?:er|re)s?)\b|시의회|도의회|군의회|지자체/i;

/**
 * 데이터센터 건설·투자 — 지역 개발·전력 수요 기사(토론토 2년 중단, 서턴 부지, 「midterms 뒤 업계 설득」, 2026-12-23 5차 점검).
 * 공격·제재·수출통제 낱말이 함께 있으면 앞의 작전·전략 표지가 먼저 잡아 빼지 않는다.
 */
const DATA_CENTER_RE = /\b(?:data ?cent(?:er|re)s?|hyperscale(?:r|rs)?|server farms?)\b|데이터\s?센터/i;

/**
 * 대기오염·환경 — 「Pollution knows no borders」(Times of India)는 cross-border의 border 때문에 약한 갈래로는 안 잡혔다.
 * 오염 낱말 자체가 좁아 강한 갈래로 두고, 전쟁 낱말이 있으면 따로 취소한다(유조선 피격 기름 유출 등).
 */
const ENVIRONMENT_RE =
  /\b(?:air pollution|pollution|air quality|\baqi\b|smog|pm\s?2\.5|particulate matter|stubble burning|emissions? (?:burden|levels?|targets?))\b|대기오염|미세먼지|초미세먼지/i;
const ENVIRONMENT_WAR_RE =
  /\b(?:military|army|navy|war|wars|attack\w*|strikes?|struck|shelling|missiles?|drones?|tankers?|oil spill|killed)\b|공격|피격|전쟁|군사/i;

/**
 * 생활·연예 — 연말 쇼핑 사기 주의보, 배우·가수 부고, 브랜드 광고 영상, 「올해의 한자」(2026-12-23 재점검).
 * 「CIA 국장 사망」처럼 직함만 겹치는 글은 배우·가수 낱말이 없어 걸리지 않는다.
 * 쇼핑 낱말은 좁아서 강한 갈래로 둔다. 쇼핑 사기 기사는 요약에 「cyber security experts」가 붙어 약한 갈래로는 안 잡혔다.
 */
const SHOPPING_RE =
  /\b(?:shoppers?|christmas (?:gifts?|shopping|presents?)|holiday (?:shopping|sales|deals)|festive (?:scams?|shopping|sales)|black friday|gift (?:cards?|guide))\b|연말\s?쇼핑|선물\s?사기/i;

/** 슈퍼문·유성우·오로라 같은 천문 볼거리. 낱말이 좁아 강한 갈래로 둔다 */
const SKYWATCH_RE =
  /\b(?:supermoon|full moon|(?:cold|blood|harvest|wolf|strawberry) moon|meteor shower|stargazers?|lunar eclipse|solar eclipse|northern lights|aurora borealis)\b|슈퍼문|보름달|유성우|월식|일식|오로라/i;

/** 생활·연예의 나머지 꼴 — 약한 갈래 */
const LIFESTYLE_RES: RegExp[] = [
  /\b(?:actor|actress|filmmaker|film director|singer|rapper|oscar[- ]winning|grammy[- ]winning|hollywood (?:star|legend|icon))\b[^.]{0,80}\b(?:dies|died|dead at|passed away|death)\b|(?:배우|가수|영화감독|오스카)[^.]{0,40}(?:세상을\s?떠났|별세|숨져|사망)/i,
  // 히브리어 원문 부고 — 번역이 빠진 빌드에서는 제목이 원문 그대로라 한국어 꼴로는 안 잡힌다(Walla 클린트 이스트우드)
  /(?:השחקן|השחקנית|הזמר|הזמרת|הבמאי|הבמאית)[^.]{0,80}(?:הלך לעולמו|הלכה לעולמה|נפטר|נפטרה)/,
  /\bbrand (?:campaign|film|ambassador)s?\b|\bcampaign film\b|\bad campaign\b|브랜드\s?캠페인/i,
  // 「올해의 ○○」 선포·기념의 해 — 「President Sheikh Mohamed declares 2027 the Year of Resilience」(2026-12-23 12차 점검)
  /\bdeclares?\b[^.]{0,30}\b(?:the )?year of\b|\b(?:the )?year of [a-z]+\b[^.]{0,20}\bday of\b|의\s?해로\s?(?:선포|지정)/i,
  /\b(?:characters?|words?)\b[^.]{0,30}\b(?:of|for) (?:the )?year\b|올해의\s?(?:단어|한자|사자성어)/i,
];

/**
 * 기업 제휴·설비 투자·경제단체 방문 — 약한 갈래(2026-12-23 재점검: SK텔레콤·싱텔 6G 동맹 연장,
 * 무역보험공사의 두산에너빌리티 AI 공장 지원, 일본 경제단체 방중). 방산·안보 낱말이 있으면 앞에서 빠지고,
 * 경제 피드에서는 다루는 주제라 빼지 않는다.
 */
const CORPORATE_SUBJECT_RE =
  /\b(?:[56]g|telecoms?|ai factory|smart factory|factory upgrade|business (?:group|lobby|federation|delegation)|keidanren|chamber of commerce|k-sure)\b|무역보험공사|경제단체|6G|5G/i;
const CORPORATE_ACTION_RE =
  /\b(?:alliance|partnership|extends?|extended|backs?|financing|upgrade|trials?|visit|deal|mou|invest\w*|says)\b|제휴|동맹|지원|방문|투자/i;

/** 지난 일을 되짚는 기록·기밀 해제 기사 — 약한 갈래(교도 「…1995 trip: archive」) */
const HISTORY_RE =
  /:\s*archives?\s*$|\b(?:archives? (?:show|reveal)s?|declassified (?:documents?|files?|papers?) (?:show|reveal)s?|on this day)\b|외교문서\s?공개/i;

/**
 * 38차 점검: Military Times의 쿠바 미사일 위기 역사 기사가 A급 속보로 맨 위에 올랐다.
 * 이름난 과거 사건 + 회고 표지(몇 년 전·기념·되돌아보기·교훈·19xx년)가 함께 있으면 기록 기사다.
 * 「…쿠바 미사일 위기 같은 대치」처럼 지금 일을 빗댄 기사는 회고 표지가 없어 걸리지 않는다.
 */
const HISTORIC_EVENT_RE =
  /\b(?:cuban missile crisis|bay of pigs|pearl harbor|d-day|normandy landings?|battle of (?:midway|the bulge|stalingrad|inchon|chosin|dien bien phu)|tet offensive|gulf of tonkin|berlin airlift|able archer|yom kippur war|six[- ]day war|falklands war|iran hostage crisis|world war (?:i|ii|one|two)|ww(?:i|ii|1|2))\b|쿠바\s?미사일\s?위기|피그스\s?만|진주만|노르망디\s?상륙|인천\s?상륙|장진호|6\.25\s?전쟁|한국전쟁|베트남\s?전쟁|2차\s?(?:세계)?대전/i;
const RETROSPECTIVE_CUE_RE =
  /\b(?:\d{2,3}\s+years?\s+(?:ago|later|on|after)|anniversary|remember(?:ing|ed|s)?|looking back|look back|recalls?|recalled|historian|lessons?\s+(?:from|of)|untold|the day (?:the|we)|declassified|how\b[^.]{0,80}\b(?:nearly|almost|averted|ended)|(?:in|of)\s+(?:\w+\s+)?19[0-8]\d)\b|주년|년\s?전|회고|되돌아|돌아본|교훈|비화/i;

/**
 * 낱말 풀이 기사 — 「Meaning of 'aazm', the Arabic word behind UAE's Year of Resilience」(The National 문화면, 18차 점검).
 * 요약에 「미국-이란 전쟁」이 붙어 군사 낱말 검사보다 먼저 본다.
 */
const WORD_EXPLAINER_RE =
  /^\s*(?:the\s+)?meaning of\b|\b(?:arabic|hebrew|persian|farsi|chinese|japanese|korean|russian|ukrainian|turkish) (?:word|phrase|term) (?:behind|for|that)\b|^\s*what does\b[^?]{0,60}\bmean\b/i;
/**
 * 수십 년 전 사건에 대한 사과·배상 — 「Brazil finally says sorry to 9 Chinese citizens jailed and tortured in 1964 coup」(18차 점검).
 * 1990년 이전 해만 본다. 최근 사건 사과(어제 공습 사과)는 걸리지 않는다.
 */
const HISTORIC_APOLOGY_RE =
  /\b(?:apologi[sz]\w*|says sorry|said sorry|formal apology)\b[^.]{0,100}\b(?:1[89]\d\d)\b(?<!\b199\d\b)|\b(?:19[0-8]\d|18\d\d)\b[^.]{0,60}\b(?:apologi[sz]\w*|says sorry)\b/i;

/** 동물 구조 — 「Tiny owl rescued from cold rain after New York car strike」(19차 점검) */
const ANIMAL_RESCUE_RE =
  /\b(?:owls?|owlets?|dogs?|puppies|puppy|cats?|kittens?|birds?|deer|bears?|whales?|dolphins?|seals?|turtles?|horses?|foxes|fox|koalas?|penguins?)\b[^.]{0,60}\b(?:rescued|rescue|adopted|reunited|nursed back|ready to fly|released back)\b|부엉이|올빼미|구조된\s?(?:강아지|고양이|새)/i;
/** 화석·고생물·고고학 볼거리 — 「Fossil found on UK beach believed to belong to largest mammoth species」(19차 점검) */
const FOSSIL_RE = /\b(?:fossils?|mammoths?|dinosaurs?|ice age|palaeontolog\w*|paleontolog\w*|jurassic)\b|화석|매머드|공룡|빙하기/i;
/** 전선(케이블) 회사 이름 */
const CABLE_MAKER_RE = /(LS|대한|가온|다산|일진|대원|KBI|넥상스)전선/g;
/** 기업 수상 — 「ICICI Life Insurance wins ESG Company of the Year award at India ESG Summit」(19차 점검, summit이 외교 낱말에 걸렸다) */
const CORPORATE_AWARD_RE = /\b(?:company|brand|insurer|bank|employer|ceo) of the year\b|\besg (?:award|awards)\b|올해의\s?(?:기업|브랜드)상/i;
/** 회사 실적 기사 */
const EARNINGS_RE =
  /\b(?:quarterly|q[1-4]|first-half|full-year|annual) (?:results|earnings|profits?|revenue|sales)\b|\b(?:net|operating) (?:profit|income|loss)\b|영업이익|순이익|매출액|당기순|실적\s?(?:발표|공시|개선|부진|호조)|사상\s?최대\s?실적/i;
/** 히브리어 교통사고·의심 차량 — 「תאונת דרכים」「נדרס」「רכב חשוד בכביש 1」 */
const HEBREW_LOCAL_ROAD_RE =
  /תאונ(?:ת|ות) (?:דרכים|עבודה)|תאונה ב|בתאונ(?:ה|ת)|מפגיעת רכב|קריסת (?:מוט )?מנוף|באתר בנייה|נפל מגובה|נדרס(?:ה|ו)?|נפגע(?:ה)? מרכב|פעוט(?:ה)? נפגע|תינוק(?:ת)? נפגע|רכב חשוד|חפץ חשוד/;
const HEBREW_BOMB_RE = /מטען|פיצוץ|חבלה(?! ראש)|(?:^|\s)ירי(?:\s|$)/;
const HEBREW_ROAD_TERROR_RE = /פיגוע|טרור|מחבל(?!ת ראש)|ביטחוני|לאומני|חמאס|חיזבאללה|טיל|רקט|יירוט|צה"ל|לחימה|דריסה מכוונת|פיגוע דריסה/;
const FESTIVITY_GUIDE_RE =
  /\bnew year(?:['’]s)?(?: eve)? (?:fireworks|celebrations?|countdown|events?)\b|\bfireworks\b[^.]{0,50}\b(?:where to|how to|watch|displays?|shows?|guide)\b|새해\s?불꽃놀이|불꽃놀이\s?(?:명소|안내|일정)/i;
/** 26·28차 점검 안보 판 잡기사 — 부고, 호텔 개발, 가수·배우 인터뷰, 스포츠 브랜드 행사, TV 편성표, 밀항, ATV 사고, 코끼리 구조, 식품 공장 */
const OBITUARY_RE = /\bobituar(?:y|ies)\b|\bdies at \d{2,3}\b|\bdied (?:at (?:the age of )?|aged )\d{2,3}\b|\bpasses away\b|\bpassed away at\b|נפטר(?:ה)? (?:בגיל|היום)|הלך לעולמו|별세|타계/i;
const NOTABLE_DIES_RE =
  /\b(?:scholar|professor|historian|archaeologist|author|novelist|actor|actress|singer|musician|composer|artist|painter|poet|rabbi|philanthropist|architect|chef|comedian|broadcaster)\b[^.]{0,60}\b(?:dies|died|dead at)\b/i;
const KNESSET_COMMITTEE_CHAIR_RE =
  /יו["״']?ר ועדת (?:ה)?(?:בריאות|חינוך|כלכלה|כספים|הפנים|העבודה|הרווחה|המדע|התרבות|הספורט|פניות הציבור|הכנסת|החוקה|קידום מעמד האישה)|\b(?:knesset|parliament(?:ary)?)\b[^.]{0,40}\b(?:health|education|economy|economic affairs|finance|interior|labor|welfare|culture|sports|house|constitution)\s+committee\b[^.]{0,40}\b(?:chair\w*|head|appoint\w*|named|elected)\b/i;
const KNESSET_SECURITY_COMMITTEE_RE = /חוץ וביטחון|\bforeign affairs and defen[cs]e\b|\bsecurity\b|\bintelligence\b/i;
const OBITUARY_SECURITY_RE = /\b(?:killed|soldier|commander|general|officer|minister|president|leader|director|chief|spy|spymaster|intelligence|cia|mossad|kgb|fsb|ambassador|diplomat|admiral|army|navy|defen[cs]e|assassinat\w*|hostage|captive|militant|terror\w*|strike|attack)\b|נהרג|חייל|מפקד/i;
const HOTEL_DEV_RE = /\bhotel\b[^.]{0,50}\b(?:develop\w*|project|tower|construction|opening|opens|plans?)\b|\b(?:develop\w*|construction)\b[^.]{0,40}\bhotel\b|מלון/i;
const CELEB_INTERVIEW_RE = /\b(?:singer|actor|actress|rapper|comedian|band|pop star|tv host|presenter)\b[^.]{0,50}\b(?:interview|talks|opens up|reveals|new album|concert)\b|\binterview\b[^.]{0,40}\b(?:singer|actor|actress|rapper)\b|זמר(?:ת)?|שחקן|שחקנית/i;
const BRAND_EVENT_RE = /\b(?:nike|adidas|puma|new balance|lego|starbucks)\b[^.]{0,50}\b(?:event|pop-?up|launch|store|campaign|festival|run)\b/i;
const TV_LISTING_RE = /\btv (?:schedule|listings?|guide)\b|\bwhat to watch\b|\bharry potter\b|\bstreaming (?:guide|picks)\b/i;
const STOWAWAY_RE = /\bstowaways?\b|\b(?:teens?|teenagers?|boys?|girls?)\b[^.]{0,30}\b(?:sneak\w*|snuck|hid)\b[^.]{0,30}\b(?:plane|flight|aircraft)\b/i;
const HEBREW_ATV_RE = /טרקטורון|רכב שטח|התהפך|התהפכות|תאונת ATV/;
const WILDLIFE_RESCUE_RE = /\b(?:elephants?|whales?|dolphins?|turtles?|seals?|deer|dogs?|cats?|horses?)\b[^.]{0,40}\b(?:rescu\w*|saved|freed|stranded)\b|\b(?:rescu\w*|saved|freed)\b[^.]{0,40}\b(?:elephants?|whales?|dolphins?|turtles?|seals?)\b/i;
const FOOD_FACTORY_RE = /\b(?:samyang|nongshim|ottogi|lotte|cj cheiljedang|ramen|noodles?|snacks?|confectionery)\b[^.]{0,40}\b(?:factory|plant|facility)\b|삼양식품|농심|오뚜기[^.]{0,20}공장/i;
/** 24차 점검: 문학상, 제한속도 안내, 문화유산 복원 */
const BOOK_PRIZE_RE = /\bbook prize\b|\bliterary (?:prize|award|festival)\b|\bbook (?:awards?|fair)\b/i;
const SPEED_LIMIT_RE = /\bspeed limits?\b|\bspeed cameras?\b|\btraffic fines?\b/i;
const HERITAGE_RESTORE_RE =
  /\brestor(?:ation|ed|es|e|ing)\b[^.]{0,50}\b(?:tower|cathedral|church|monument|palace|museum|mosque|fresco|statue|landmark|heritage)\b|\b(?:tower|cathedral|church|monument|palace|museum|mosque|landmark)\b[^.]{0,40}\brestor(?:ation|ed)\b/i;
const HERITAGE_WAR_RE = /\b(?:shell\w*|strike|struck|bomb\w*|destroy\w*|damaged by|drone|missile|war damage)\b/i;
/** 23차 점검: 히브리어 광견병(자칼) 지역 소식, 음반·합창 문화 기사, 해군·해경의 지역 구조, 군사 낱말 없는 데이터센터 기사 */
const HEBREW_RABIES_RE = /כלבת|תנים?\b|תן נגוע/;
const MUSIC_RELEASE_RE =
  /\b(?:releases?|released|unveils?) (?:a )?new (?:recording|album|single|song|version)\b|\b(?:choir|orchestra|carol|symphony|concert)\b[^.]{0,40}\b(?:records?|recording|performs?|performance|premiere)\b/i;
const LOCAL_RESCUE_RE =
  /\b(?:navy|coast ?guard|marine police)\b[^.]{0,20}\brescues?\b[^.]{0,80}\b(?:traffick\w*|fishermen|stranded|boat capsized|trawler|migrants)\b/i;
const DATA_CENTER_MILITARY_RE =
  /\b(?:military|defen[cs]e|army|navy|air force|pentagon|attack\w*|strikes?|drones?|sabotage|missiles?|export controls?|sanctions?|bound for|tax(?:es)?|tax breaks?|outage|offline)\b/i;
/** 22차 점검: 통치자·인사의 가벼운 수술 소식, 사이버보안 업체 인수 */
const MINOR_SURGERY_RE = /\b(?:minor|routine|successful|successfully)\s+(?:\w+\s+){0,2}surgery\b|\bundergoes?\s+(?:a\s+)?(?:minor|routine|successful)\b/i;
const SECURITY_VENDOR_DEAL_RE =
  /\b(?:acquires|to acquire|acquisition of|buys|snaps up)\b[^.]{0,60}\b(?:security|cyber\w*)\b|\b(?:security|cyber\w*)\b[^.]{0,40}\b(?:acquires|acquisition)\b/i;
const CYBER_INCIDENT_RE = /\b(?:hack\w*|breach\w*|ransomware|attack\w*|espionage|apt\d*|state-sponsored|sanction\w*|military|defen[cs]e (?:ministry|department|contract))\b/i;
const DISEASE_EXPLAINER_RE =
  /\b(?:mers|sars|nipah|h5n1|bird flu|mpox|measles|dengue|ebola|cholera|covid(?:-19)?)\b[^.]{0,80}\b(?:what is|symptoms|explained|explainer|how (?:it )?spreads|causes|everything you need to know|all you need to know|how one)\b|\bcamel covid\b|\bmers patients?\b|^\s*(?:what is|explained:?)\s[^.]{0,40}\b(?:mers|sars|nipah|h5n1|mpox)\b|(?:메르스|사스|니파|조류독감)[^.]{0,40}(?:란|증상|해설|무엇)/i;

/** 중앙은행·규제기관의 제도 안내문 — 약한 갈래(러시아 중앙은행 「Условия предоставления кредитов…」) */
const NOTICE_TITLE_RE =
  /^\s*(?:условия|порядок|положение|указание|перечень|о внесении изменений|информация (?:о|об)|решения банка россии в отношении|обеспечение по операциям|инсайдерская информация|conditions for (?:providing|granting)|procedure for)(?=[\s:,.]|$)/i;

/**
 * 시세 한 줄 — 금·은·유가·주가지수가 오르내렸다는 글. 약한 갈래이고 안보 피드에서만 뺀다
 * (2026-12-23 6차 점검: 남아시아 안보 피드에 ET Retail 「Gold holds ground ahead of US inflation data」).
 */
const MARKET_ASSET_RE =
  /\b(?:gold|silver|bullion|platinum|copper|crude|brent|oil prices?|rupee|sensex|nifty|kospi|nikkei|stocks?|shares|equities|bitcoin)\b|금값|금\s?시세|유가|코스피|환율/i;
const MARKET_MOVE_RE =
  /\b(?:holds? (?:ground|steady)|steady|steadies|edges? (?:up|down|higher|lower)|rises?|rose|falls?|fell|slips?|slipped|gains?|dips?|dipped|climbs?|jumps?|eases?|rall(?:y|ies|ied)|surges?|tumbles?|hits? (?:a )?(?:record|high|low)|ahead of (?:us |fed )?(?:inflation|cpi|jobs|payrolls|fed)\b)|강보합|약보합|상승|하락|보합/i;

/**
 * 나라 살림 — 예산·국채·세수 기사. 시세 갈래(`market`)로 안보 피드에서만 뺀다. 국방 예산은 작전 표지(defense budget)가 먼저 잡아 남긴다
 * (2026-12-23 9차 점검: 「Japan unveils record 151.7 trillion yen budget for fiscal 2027」).
 */
const FISCAL_RE =
  /\b(?:record|annual|national|draft|state|government)\b.{0,40}\bbudget\b|\bbudget for (?:fiscal|fy) ?\d{2,4}\b|\bgovernment debt\b|\b(?:new )?bond issuance\b|\btax revenue\b|예산안|국채\s?발행|세수/i;

/**
 * 산업·투자 정책 — 전력망 건설·민간 투자 유치. 안보 피드에서만 뺀다
 * (2026-12-23 10차 점검: 「CN NEA Deploys New-Type Power Grid Construction」「China unveils plan to boost private participation in major national projects」).
 */
const ECON_POLICY_WAR_RE =
  /\b(?:strikes?|struck|attacks?|missiles?|drones?|shelling|sabotage|blackouts?|outages?|military|army|war|cyber)\b|공습|공격|미사일|드론|정전|군/i;
const ECON_POLICY_RE =
  /\b(?:power grid|grid (?:firms|companies|construction|investment)|private (?:participation|investment|capital) in|infrastructure investment)\b|전력망\s?(?:건설|투자)|민간\s?투자/i;

/**
 * 기업 투자 유치 — 「HOCCO raises Rs 460 crore from Sofina」(2026-12-23 13차 점검). 안보 피드에서만 뺀다.
 * 방산·드론 기업의 투자 유치는 작전 표지가 먼저 잡아 남긴다.
 */
const FUNDING_RE =
  /\braise[sd]?\b.{0,20}\b(?:rs\.?|inr|usd|eur|\$|€|£)\s?[\d.,]+\s?(?:crores?|lakhs?|million|mn|m|billion|bn|b)?\b|\b(?:series [a-e] (?:round|funding)|seed (?:round|funding)|funding round|pre-ipo round)\b|투자\s?유치/i;

/**
 * 문화재 반환 — 「After Nearly a Century in Seoul, Two Stone Lions Return to China」(2026-12-23 13차 점검)
 */
const REPATRIATION_RE =
  /\b(?:artifacts?|artefacts?|relics?|statues?|(?:stone )?lions?|antiquities|cultural (?:property|heritage|relics?))\b.{0,60}\b(?:returns?|returned|repatriat\w*|handed back)\b|\b(?:repatriat\w*|return of)\b.{0,40}\b(?:artifacts?|relics?|statues?|antiquities)\b|문화재\s?(?:반환|환수)/i;

/**
 * 지역 공금 유용 사건 — 「Wil Castro named in CNMI case over alleged misuse of US funds」(2026-12-23 15차 점검).
 * 원조·IMF·군 예산 유용은 나라 사이 문제라 남긴다
 */
const LOCAL_GRAFT_RE =
  /\bmisuse of (?:[\w.-]+ ){0,2}funds\b|\bmisappropriat\w*|\bembezzl\w*|공금\s?(?:유용|횡령)/i;
const LOCAL_GRAFT_STATE_RE =
  /\b(?:aid|imf|world bank|military|defen[cs]e|weapons?|arms|sanctions?|ministry of defen[cs]e)\b|원조|군\s?예산|국방/i;

/**
 * 포상·훈장 수여식 — 「백낙청 교수 등 49명·5개 단체 '민간통일운동 유공' 정부포상」(2026-12-23 15차 점검: 속보 띠에 B급으로 올랐다).
 * 군 낱말이 있으면 약한 갈래라 앞에서 남는다
 */
const AWARD_RE =
  /정부\s?포상|유공\s?(?:포상|표창|자)|훈장\s?(?:수여|수훈|추서)|표창(?:장)?\s?(?:수여|받)|\b(?:award(?:s|ed)? ceremony|honou?rs list|receives? (?:an? )?(?:award|medal|honorary)|honou?red with (?:an? )?(?:award|medal|prize))\b|\b(?:wins?|won|bags?|bagged|clinch\w*)\b[^.]{0,80}\b(?:award|awards)\b|\b(?:company|brand|insurer|bank|employer) of the year\b|\besg (?:award|summit|awards)\b|수상|올해의\s?(?:기업|브랜드)상/i;

/**
 * 은행 지점·인가 — 「Citi receives approval to open full-service banking branch in Saudi Arabia」(15차 점검: 안보 판에 남았다).
 * 기업 갈래로 안보 판에서 빼고, 대형 금융사면 트레이더 판으로 넘긴다(필성 님 「ㅇㅇ그러자」: 트레이더 판 아래쪽에 둔다)
 */
const BANK_BRANCH_RE =
  /\b(?:open|opens|opening|launch\w*|set up|sets up)\b[^.]{0,40}\b(?:bank(?:ing)? branch|branch(?:es)?|regional (?:headquarters|hq)|representative office)\b|\bbanking licen[cs]e\b|\breceives? approval to open\b/i;
/** 지역 농산물 시세 — 「Potato Prices Steady in Pakistan Trade」(15차 점검) */
const PRODUCE_PRICE_RE = /\b(?:potato|onion|tomato|vegetable|fruit|egg|chicken|ginger|garlic|chilli|chili)\w*\s+(?:prices?|rates?)\b/i;

/** 식품 안전 단속·통계 — 약한 갈래이고 안보 피드에서만 뺀다(ET Retail 「Over 1 lakh analysed food samples found non-compliant…」) */
const CONSUMER_RE =
  /\bfood (?:samples?|safety|adulteration|inspections?|recalls?)\b|\badulterat\w*|\bnon-compliant with (?:food|safety)\b|식품\s?(?:안전|위생|검사)/i;

/**
 * 절도·사기로 징역을 받은 개인 사건 — 강한 갈래(「Two men jailed in UK over £2.6m car theft network」).
 * 금액에 점(£2.6m)이 들어 문장 끝 기준 대신 글자 수만 본다.
 */
const PETTY_CRIME_RE =
  /\b(?:jailed|sentenced|convicted|imprisoned)\b.{0,60}\b(?:theft|thefts|thieves|stolen|stole|burglar\w*|shoplift\w*|fraud\w*|scam\w*)\b|\b(?:theft|thieves|burglar\w*|fraudsters?)\b.{0,60}\b(?:jailed|sentenced|convicted)\b/i;

/** 재판·범죄 — 개인이 법정에 선 꼴. 국가 간 소송(강제징용 배상 등)은 여기서 걸러지지 않는다 */
const COURT_PERSON_RE =
  /\b(?:extradit\w*|indicted|arraign\w*|sentenced|sentencing|convicted|acquitted|plea deal|pleaded|pleads|manslaughter|sexual (?:offense|offence|assault|abuse|harassment)|indecent (?:acts?|assault)|rape|molest\w*|embezzle\w*|smuggl\w*|drug (?:bust|trafficking|ring)|money laundering|murder trial|deported|deportation)\b|송환|기소|선고|유죄|무죄|징역|실형|구속|성범죄|성폭행|추행|음란\s?행위|성희롱|마약|밀수|횡령|음주운전/;
const COURT_ORGAN_RE = /\b(?:court|judge|trial|prosecutors?|police|magistrate)\b|법원|검찰|재판|경찰/;
const COURT_ACCUSED_RE = /\b(?:suspect\w*|accused|charged|alleged|defendant)\b|혐의|용의자|피의자|피고인/;

const BUS_VIOLENCE_RE =
  /\b(?:bus(?:es|ses)?|egged|bus drivers?)\b[^.]{0,60}\b(?:assault\w*|attack\w*|violence|beat(?:en)?)\b|\b(?:assault\w*|attack\w*)\b[^.]{0,30}\b(?:bus )?drivers?\b/i;
const HEBREW_DOMESTIC_CRIME_RE =
  /(?:נדקר|דקר|דקירה|נפצע|הותקף|הותקפה|תקיפת|הוכה|הכה|נרצח|נרצחה|רצח)[^.]{0,60}(?:קטטה|סכסוך|ויכוח|אשתו|בעלה|בת זוגו|בן זוגה|שכנ|בני משפחה|אחיו|אביו|אמו|נהג(?:ת)? (?:ה)?אוטובוס|במסיבה|בבר|במועדון|בחניה|על רקע)|(?:קטטה|סכסוך|ויכוח|אלימות במשפחה|נהג(?:ת)? (?:ה)?אוטובוס)[^.]{0,60}(?:נדקר|דקר|נפצע|הותקף|הותקפה|הוכה|נרצח)/;
const FAMILY_MURDER_RE =
  /\bmurder-suicide\b|\b(?:kill(?:s|ed|ing)?|murder(?:s|ed|ing)?|shot|shooting|stabbed|stabbing)\s+(?:his|her|their)\s+(?:wife|husband|family|children|kids|parents|mother|father|son|daughter|girlfriend|boyfriend)\b|\bfamily (?:of (?:three|four|five|six|\d) )?(?:found )?(?:dead|slain|murdered|killed)\b|\bfamily (?:murders?|killings?|massacre)\b/i;
const HEBREW_LONE_CASUALTY_RE =
  /^(?:צעיר|גבר|אישה|נער|נערה|בחור|צעירה|ילד|ילדה|תינוק|תינוקת|פעוט|פעוטה)\s+(?:כ)?בן?\s*\d{1,2}\s+(?:נדקר|נדקרה|נפצע|נפצעה|נורה|נורתה)(?:\s+(?:למוות|קשה|באורח קשה|בינוני|באורח בינוני))?/;
const HEBREW_CASUALTY_SECURITY_RE = /מחבל|פיגוע|לאומני|ביטחוני|צה"ל|חייל|שוטר|כוחות הביטחון|רקע (?:לאומני|ביטחוני)|נוטרל/;
const ANTI_DRUG_EVENT_RE =
  /\banti-?drug\s+(?:pledge|oath|campaign|rally|march|awareness|drive|walk|run)\b|\bdrug[- ](?:awareness|free)\s+(?:campaign|drive|rally|march|walk|week|programme|program)\b|\bnasha\s+mukt\b|\bsay no to drugs\b/i;
const ANTI_DRUG_SECURITY_RE = /\b(?:cartel|smuggl\w*|trafficking|seiz\w*|border|narco-?terror\w*|bsf|drone[- ]dropped|cross-border|pakistan)\b/i;
const ARAB_SECTOR_CRIME_RE =
  /\b(?:separate\s+)?shootings?\s+in\s+(?:a\s+|the\s+)?(?:small\s+)?(?:negev\s+)?(?:bedouin|arab)\s+(?:town|city|village|community)\b|\b(?:arab|bedouin)\s+(?:community|sector|town)\s+(?:crime|violence|shootings?|murders?|killings?)\b|\bcrime wave\b[^.]{0,30}\b(?:arab|bedouin)\b|בחברה הערבית|ביישוב הבדואי/i;
const PEPPER_SPRAY_RE = /\bpepper[- ]spray(?:ed)?\b|גז פלפל|ספריי פלפל/i;
const AIRPORT_LOUNGE_RE = /\b(?:airline|airport|alliance|business[- ]class|vip)\b[^.]{0,40}\bl(?:o|a)unges?\b|\bl(?:o|a)unges?\b[^.]{0,40}\b(?:airport|terminal|star alliance|oneworld|skyteam)\b/i;
const RELIGION_STATS_RE = /\blosing religion\b|\bmore religious than\b|\breligious (?:makeup|composition|affiliation) of\b/i;
const ANIMAL_SAVE_RE =
  /\b(?:saves?|saved|rescues?|rescued)\s+(?:an?\s+|the\s+)?(?:baby\s+)?(?:elephants?|whales?|dolphins?|turtles?|dogs?|cats?|deer|birds?|cows?|horses?|calf|calves)\b/i;
const POLITICAL_WAR_ON_RE =
  /\b(?:declares?|wages?|launches?)\s+(?:all-out\s+|total\s+)?war\s+on\s+(?:trump|biden|harris|vance|the gop|republicans|democrats|maga|the democrats|congress)\b/i;
const ACCESSIBLE_CARE_RE = /\bbarrier-?free\b[^.]{0,60}\b(?:health\w*|medical|care|clinics?|hospitals?)\b|\b(?:health\w*|medical) care through\b[^.]{0,40}\bproject\b/i;
const STOCK_ANALYSIS_RE =
  /\((?:NYSE|NASDAQ|Nasdaq|AMEX|TSX|LSE)\s*:\s*[A-Z.]{1,6}\)|\bstock trades (?:below|above|at)\b|\b(?:cash pile|price target|buy rating|undervalued stock)\b/;
const FAMILY_MURDER_SECURITY_RE = /\b(?:terror\w*|hate crime|antisemit\w*|jihad\w*|militants?|hamas|hezbollah|iran\w*|idf|soldiers?|hostages?|rocket|missile|airstrike)\b/i;
const ARCHITECTURE_FEATURE_RE = /\barchitect(?:ure|ural|s)?\b|אדריכל(?:ות|ים|ית)?|건축 양식/i;
const ARCHITECTURE_SECURITY_RE =
  /\b(?:nuclear|missile|military|strike|airstrike|bomb\w*|regime|protest\w*|sanction\w*|irgc|attack\w*|war|bunker|tunnel|security|defen[cs]e|reconstruction|rebuild\w*)\b|גרעין|טיל|צבא|תקיפה|מלחמה|ביטחון/i;
const BUS_TERROR_RE = /\b(?:terror\w*|ramming|stabbing|shooting|gunman|militants?|hamas|nationalist)\b/i;
const HEBREW_LOCAL_CRIME_RE =
  /נעצר(?:ו|ה)? בחשד ל(?:תקיפת|גניבת|הצתת|שוד|הונאה|התעללות|מעשים מגונים|מעשה מגונה|ביצוע מעשים מגונים|עבירות מין|הטרדה מינית|אינוס)|מעשים מגונים|הותקפ(?:ו|ה)? (?:נהג|נהגת|נהגים)|הונאת ארנונה|ארנונה|גננת|גן ילדים|אשפוז פסיכיאטרי|מבנה חדש (?:ל|ב)|בית החולים|בתי החולים/;
/** 히브리어 총격 체포 — 「חמישה נעצרו בחשד למעורבות בירי במזרח ירושלים」(17차 점검). 사상자·테러 낱말이 없으면 지역 사건이다 */
const HEBREW_SHOOTING_ARREST_RE = /נעצר(?:ו|ה)? בחשד למעורבות בירי|נעצרו? .{0,40}בעקבות דיווח על ירי/;
const HEBREW_TERROR_CORE_RE = /פיגוע|טרור|מחבל|ביטחוני|לאומני|חמאס|חיזבאללה|טיל|רקט|יירוט|נפצע|הרוג|נהרג|צה"ל|לחימה/;
/** 책 판매 중단·출판사 소식 — 「Издательство АСТ сняло с продажи биографию Чайковского」(17차 점검) */
const BOOK_RE =
  /сн(?:ял[оаи]?|имает)\s+с\s+продажи|\bиздательств\w*|\bpublisher\b[^.]{0,40}\b(?:pulls?|pulled|withdr[ae]w\w*)\b|\b(?:biography|novel|memoir|book)\b[^.]{0,40}\b(?:pulled|withdrawn|removed) from (?:sale|shelves)\b|판매(?:를)? 철회|출판사/i;
const HEBREW_TERROR_RE = /פיגוע|טרור|מחבל|ביטחוני|לאומני|חמאס|חיזבאללה|טיל|רקט|יירוט|(?:^|\s)ירי(?:\s|$)|יריות|נפצע|הרוג|צה"ל|לחימה/;

/** 경기장 소동 — 관중·응원석에 다툼이 붙은 꼴 (경기 기록은 `sportEntertainmentNoise`가 따로 본다) */
const SPORTS_CROWD_RE =
  /\b(?:fans?|supporters?|ultras|hooligans|spectators?|crowd)\b[^.]{0,40}\b(?:clash\w*|fight\w*|brawl\w*|riot\w*|violence|arrested|storm(?:ed)?)\b|\b(?:stadium|arena|terraces?)\b[^.]{0,40}\b(?:clash\w*|riot\w*|brawl|fans?)\b|관중|응원석|경기장[^.]{0,20}(?:충돌|난투|소동|난동)|(?:팬들|팬들이|서포터|응원단)[^.]{0,30}(?:충돌|난투|소동|난동|다툼)/i;

/**
 * 공공기관·중앙은행 지방 이전 — 안보 목록에서는 빼고 경제 피드에서는 남긴다(2026-12-23 7·8차 점검: 「South Korea to move central bank out of Seoul despite protests」,
 * 「Bank of Korea staff vow ‘all-out war’ as government confirms relocation plan」). 작전 표지보다 먼저 본다 —
 * 「protest」·「all-out war」가 비유로 붙어 작전 기사로 읽혔다.
 */
const RELOCATION_RE =
  /\b(?:relocat\w*|move|moving)\b.{0,60}\b(?:out of|from)\s+(?:seoul|the capital)\b|\b(?:central bank|bank of korea|bok|public (?:institutions?|agenc(?:y|ies))|state[- ]run (?:firms|companies|institutions))\b.{0,60}\brelocat\w*|\brelocat\w*.{0,60}\b(?:central bank|bank of korea|bok|public institutions?)\b|(?:공공기관|본사|본점|한국은행|한은)[^.]{0,20}(?:지방\s?)?이전/i;
const RELOCATION_WAR_RE =
  /\b(?:missiles?|troops?|soldiers?|airstrikes?|drones?|shelling|artillery|military|army|bomb\w*|killed)\b|미사일|병력|공습|폭격|군사/i;

/** 공공기관 이전 기사인가 — 편집 데스크가 속보 칸에서 뺄 때도 쓴다(경제 피드의 「all-out war」 비유가 속보 A로 올랐다) */
export function isRelocationNews(text: string | null | undefined): boolean {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return RELOCATION_RE.test(t) && !RELOCATION_WAR_RE.test(t);
}

/** 지방 정치 — 시장·의회·구청 */
const MUNICIPAL_RE =
  /\b(?:mayor(?:-elect)?|city council|town council|municipal|borough|district office|prefecture|provincial council|county council|city hall)\b|구청장|시장직|시장\s?당선|시청|도의원|도의회|시의원|시의회|구의원|구의회|군의회|기초단체장|지방의회|지방선거/i;
const MUNICIPAL_ACTION_RE =
  /\b(?:elect\w*|unveils?|appoints?|names?|sworn in|takes office|resign\w*|staff|budget|ordinance|zoning)\b|선출|임명|취임|퇴임|사퇴|인선|예산|조례|선거|개막|출마|후보/i;

/** 국내 정치 — 탄핵·시국선언·국회 표결·여야 다툼 */
const DOMESTIC_POLITICS_RES: RegExp[] = [
  /\bimpeach(?:ment|ed|ing)?\b|탄핵/i,
  /\bstate of affairs declaration\b|시국\s?선언/i,
  /\b(?:students?|alumni|professors?|civic groups?)\b[^.]{0,40}\bdeclaration\b/i,
  /\b(?:knesset|parliament|national assembly|diet|congress|senate|house of representatives|city council)\b[^.]{0,40}\b\d{1,3}\s*(?:-|–|to)\s*\d{1,3}\b/i,
  /\b\d{1,3}\s+(?:supported|opposed|in favor|voted)\b[^.]{0,20}\b\d{1,3}\b/i,
  /\d{1,3}\s*(?:명|인)?\s*(?:이|가|은|는)?\s*찬성[^.]{0,24}\d{1,3}\s*(?:명|인)?\s*(?:이|가|은|는)?\s*반대/,
  /(?:크네세트|옴부즈만|의회|국회)[^.]{0,40}(?:승인|폐지|가결|부결|표결)/,
  /\b(?:ombudsman|judicial reform|chief justice)\b/i,
  /(?:국회|여야|원내대표|당대표|전당대회|공천|법사위|상임위|본회의)[^.]{0,30}(?:표결|통과|처리|의결|합의|충돌|파행)/,
  /\b(?:ruling|opposition) party\b[^.]{0,40}\b(?:row|feud|split|revolt|resign\w*|quit|slam\w*|clash\w*)\b/i,
  // 공공기관 지방 이전(2026-12-23 6차 점검: 「Korea to Unveil Financial Institutions for Relocation From Seoul」).
  // 같은 날 「…central bank out of Seoul despite protests」는 시위 낱말 때문에 남는다
  /\b(?:relocat\w*|move|moving)\b[^.]{0,60}\b(?:out of|from)\s+(?:seoul|the capital)\b|(?:공공기관|본사|본점)[^.]{0,20}지방\s?이전/i,
  /\b(?:names?|appoints?|taps?|likely next)\b[^.]{0,40}\b(?:chief|director|spokesperson|spokesman|envoy|aide|secretary)\b[^.]{0,40}\b(?:gov'?t|government|coalition|party|ministry)\b/i,
];

function hasHardSecuritySignal(text: string): boolean {
  return HARD_SECURITY_RE.test(text);
}

function hasSoftSecuritySignal(text: string): boolean {
  return SOFT_SECURITY_RE.test(text);
}

function kindFromCategory(category: string | null | undefined): DomesticNoiseKind | null {
  const value = (category ?? "").trim();
  if (!value) return null;
  for (const [re, kind] of CATEGORY_KINDS) if (re.test(value)) return kind;
  return null;
}

/** 군사 낱말이 섞여도 갈래가 유지되는 신호 — 자체로 좁다 */
function strongKind(text: string): DomesticNoiseKind | null {
  if (FIRE_WORD_RE.test(text) && FIRE_PLACE_RE.test(text)) return "fire";
  // 건물 이름 없이 사람이 갇히거나 다친 꼴 — `The fire in Jerusalem: a 70-year-old woman is in serious condition`
  if (FIRE_WORD_RE.test(text) && FIRE_RESCUE_RE.test(text)) return "fire";
  if (ACCIDENT_ACTOR_RE.test(text) && ACCIDENT_EVENT_RE.test(text) && ACCIDENT_VICTIM_RE.test(text)) {
    return "accident";
  }
  if (PERSONAL_MOBILITY_RE.test(text) && ACCIDENT_VICTIM_RE.test(text)) return "accident";
  if (COURT_PERSON_RE.test(text) && (COURT_ORGAN_RE.test(text) || COURT_ACCUSED_RE.test(text))) {
    return "court";
  }
  if (PETTY_CRIME_RE.test(text)) return "court";
  if (LOCAL_GRAFT_RE.test(text) && !LOCAL_GRAFT_STATE_RE.test(text)) return "court";
  // 히브리어 원문 지역 폭행·체포 — 「שניים נעצרו בחשד לתקיפת נהגים… בחיפה」(2026-12-23 13차 점검). 테러·민족 동기 낱말이 있으면 남긴다
  if (HEBREW_LOCAL_CRIME_RE.test(text) && !HEBREW_TERROR_RE.test(text)) return "court";
  if (HEBREW_SHOOTING_ARREST_RE.test(text) && !HEBREW_TERROR_CORE_RE.test(text)) return "court";
  if (MUNICIPAL_RE.test(text) && MUNICIPAL_ACTION_RE.test(text)) return "municipal";
  if (SPORTS_CROWD_RE.test(text)) return "sports-crowd";
  if (ENVIRONMENT_RE.test(text) && !ENVIRONMENT_WAR_RE.test(text)) return "environment";
  if (SHOPPING_RE.test(text)) return "lifestyle";
  // 천문 볼거리 — 「Cold Moon to light up UAE's skies」(2026-12-23 10차 점검: 한국어 판 목록 맨 위)
  if (SKYWATCH_RE.test(text)) return "lifestyle";

  // 기록·안내문은 제목 꼴이 분명해 「war」 같은 약한 군사 낱말이 있어도 뺀다
  if (HISTORY_RE.test(text)) return "history";
  if (NOTICE_TITLE_RE.test(text)) return "notice";
  return null;
}

/** 군사 낱말이 없을 때만 보는 신호 */
function weakKind(text: string): DomesticNoiseKind | null {
  if (WEATHER_PREFIX_RE.test(text)) return "weather";
  if (WEATHER_WORD_RE.test(text) && WEATHER_SHAPE_RE.test(text)) return "weather";
  if (HEALTH_WORD_RE.test(text) && HEALTH_SHAPE_RE.test(text)) return "health";
  if (PRODUCT_VERB_RE.test(text) && (PRODUCT_NOUN_RE.test(text) || PRODUCT_EVENT_RE.test(text))) {
    return "product";
  }
  // 건설 장비 — 동작 낱말 없이도 제품 기사다(2026-12-23 7차 점검: 중국 터널 굴착기 기사가 안보 목록에 남았다)
  if (HEAVY_EQUIPMENT_RE.test(text)) return "product";
  if (DOMESTIC_POLITICS_RES.some((re) => re.test(text))) return "domestic-politics";
  if (REVIEW_PLACE_RE.test(text) && REVIEW_SHAPE_RE.test(text)) return "review";
  if (LOCAL_TAX_RE.test(text) && LOCAL_TAX_PLACE_RE.test(text)) return "local-tax";
  // 국가·국부펀드·외국 자본이 데이터센터에 돈을 넣는 기사는 「전략 투자 속보」라 남긴다(strategicInvestment.ts)
  if (DATA_CENTER_RE.test(text) && !isStrategicInvestmentNews(text)) return "data-center";
  if (LIFESTYLE_RES.some((re) => re.test(text))) return "lifestyle";
  if (CORPORATE_SUBJECT_RE.test(text) && CORPORATE_ACTION_RE.test(text)) return "corporate";
  if (MARKET_ASSET_RE.test(text) && MARKET_MOVE_RE.test(text)) return "market";
  if (FISCAL_RE.test(text)) return "market";
  // 회사 실적(영업이익·순이익) — 안보 판 글이 아니다. 섹터에 맞으면 판 넘기기가 트레이더 판으로 보낸다(19차 점검: 다산전선 실적)
  if (EARNINGS_RE.test(text)) return "market";
  // 정부·국부펀드·국책기관이 넣는 돈은 전략 투자라 남긴다(필성 님: 「인도 투자 유치(국책투자)… 중요」)
  if (FUNDING_RE.test(text) && !isStrategicInvestmentNews(text) && !isMajorCompanyNews(text)) return "market";
  if (REPATRIATION_RE.test(text)) return "lifestyle";
  if (AWARD_RE.test(text)) return "lifestyle";
  if (BOOK_RE.test(text)) return "lifestyle";
  if (BANK_BRANCH_RE.test(text)) return "corporate";
  if (PRODUCE_PRICE_RE.test(text)) return "consumer";
  if (CONSUMER_RE.test(text)) return "consumer";
  return null;
}

/**
 * 이 글이 안보와 상관없는 국내 정치·지역 소식인가. 어느 갈래인지까지 돌려주고, 아니면 null.
 *
 * 첫 검사는 작전·전략 표지다. 그것이 있으면 아래 갈래는 아예 보지 않는다.
 */
export function classifyDomesticNonSecurityNoise(
  text: string | null | undefined,
  category?: string | null,
): DomesticNoiseKind | null {
  // 「다산전선」「LS전선」 같은 전선(케이블) 회사 이름의 「전선」은 전쟁 전선이 아니다(19차 점검: 다산전선 실적이 안보 판에 남았다)
  const t = (text ?? "").replace(/\s+/g, " ").replace(CABLE_MAKER_RE, "$1케이블").trim();
  if (!t) return null;
  // 분쟁 지점의 국가 주도 건설(금문도 다리·국경 도로·인공섬)은 지정학 신호다 — 아래 어느 갈래로도 빼지 않는다
  if (isStrategicConstruction(t)) return null;
  if (isNonStrategicCivilConstruction(t)) return "market";
  // 버스 기사 폭행 — 「Egged halts busses in Haifa's Bat Galim after teens assault driver」(14차 점검). 테러 낱말이 있으면 남긴다
  if (BUS_VIOLENCE_RE.test(t) && !BUS_TERROR_RE.test(t)) return "court";
  // 29차 점검: Walla 국내 흉기·폭행(다툼·가족·버스기사), 미국 가족 살해, 이란 건축 소개
  if (HEBREW_DOMESTIC_CRIME_RE.test(t) && !HEBREW_ROAD_TERROR_RE.test(t)) return "court";
  if (FAMILY_MURDER_RE.test(t) && !FAMILY_MURDER_SECURITY_RE.test(t)) return "court";
  // 30차 점검: Walla 「일롯에서 20세 흉기 사망」「베르셰바 근처 27세 중상」 — 테러·안보 낱말 없는 개별 흉기·부상 속보는 지역 범죄다
  if (HEBREW_LONE_CASUALTY_RE.test(t) && !HEBREW_ROAD_TERROR_RE.test(t) && !HEBREW_BOMB_RE.test(t) && !HEBREW_CASUALTY_SECURITY_RE.test(t)) return "court";
  // 30차 점검: 펀자브 농대 마약 반대 서약 — 계도 행사다(마약 밀수·카르텔·국경은 남긴다)
  if (ANTI_DRUG_EVENT_RE.test(t) && !ANTI_DRUG_SECURITY_RE.test(t)) return "lifestyle";
  // 31차 점검: 아랍·베두인 마을 총격, 통곡의 벽 랍비 최루액 폭행, 항공 라운지, 의회 종교 통계, 코끼리 구조, 국내 정치 「war on」, 장애인 의료 사업, 안보판의 종목 분석
  if (ARAB_SECTOR_CRIME_RE.test(t) && !HEBREW_CASUALTY_SECURITY_RE.test(t) && !/\b(?:terror\w*|nationalist|idf|soldiers?|militants?)\b/i.test(t)) return "court";
  if (PEPPER_SPRAY_RE.test(t) && !/\b(?:terror\w*|nationalist|hamas|palestinian)\b|מחבל|פיגוע|לאומני/i.test(t)) return "court";
  if (AIRPORT_LOUNGE_RE.test(t)) return "lifestyle";
  if (RELIGION_STATS_RE.test(t)) return "domestic-politics";
  if (ANIMAL_SAVE_RE.test(t)) return "lifestyle";
  if (POLITICAL_WAR_ON_RE.test(t)) return "domestic-politics";
  if (ACCESSIBLE_CARE_RE.test(t) && !/\b(?:wounded|veterans?|soldiers?|frontline|front-line|shelling)\b/i.test(t)) return "health";
  if (STOCK_ANALYSIS_RE.test(t)) return "market";
  if (ARCHITECTURE_FEATURE_RE.test(t) && !ARCHITECTURE_SECURITY_RE.test(t)) return "lifestyle";
  // 낱말 풀이·옛 사건 사과 — 요약에 「전쟁」「쿠데타」가 붙어도 지금 일어난 안보 사건이 아니다(18차 점검)
  if (WORD_EXPLAINER_RE.test(t)) return "lifestyle";
  if (HISTORIC_APOLOGY_RE.test(t)) return "history";
  // 38차 점검: 「nuclear war」 같은 군사 낱말이 붙은 과거 사건 회고 — 군사 낱말 검사보다 먼저 본다
  if (HISTORIC_EVENT_RE.test(t) && RETROSPECTIVE_CUE_RE.test(t)) return "history";
  // 동물 구조·화석 발굴 — 「Tiny owl rescued … after New York car strike」의 strike, 「Jurassic Park」 같은 낱말이 군사 검사에 걸리기 전에 본다(19차 점검)
  if (ANIMAL_RESCUE_RE.test(t) || FOSSIL_RE.test(t)) return "lifestyle";
  if (CORPORATE_AWARD_RE.test(t)) return "lifestyle";
  // 히브리어 교통사고·의심 차량 신고 — 테러·폭발 낱말이 없으면 지역 사건이다(19차 점검: 네게브 아기 교통사고, 1번 도로 의심 차량)
  // 부상 낱말(נפצע)은 교통사고에도 나오므로 테러 핵심 낱말만 본다(20차 점검: 「נפצע」 때문에 네게브 아기 교통사고가 남았다)
  if (HEBREW_LOCAL_ROAD_RE.test(t) && !HEBREW_ROAD_TERROR_RE.test(t) && !HEBREW_BOMB_RE.test(t)) return "accident";
  if (MINOR_SURGERY_RE.test(t)) return "health";
  if (HEBREW_RABIES_RE.test(t) && !HEBREW_ROAD_TERROR_RE.test(t)) return "health";
  if (MUSIC_RELEASE_RE.test(t)) return "lifestyle";
  if (BOOK_PRIZE_RE.test(t)) return "lifestyle";
  if (OBITUARY_RE.test(t) && !OBITUARY_SECURITY_RE.test(t)) return "lifestyle";
  // 29차 대비: 나이 없는 학자·예술인 부고(JPost 사해문서 학자), 크네세트 보건·교육 등 비안보 위원장 임명
  if (NOTABLE_DIES_RE.test(t) && !OBITUARY_SECURITY_RE.test(t)) return "lifestyle";
  if (KNESSET_COMMITTEE_CHAIR_RE.test(t) && !KNESSET_SECURITY_COMMITTEE_RE.test(t)) return "domestic-politics";
  if (HOTEL_DEV_RE.test(t) && !DATA_CENTER_MILITARY_RE.test(t)) return "market";
  if (CELEB_INTERVIEW_RE.test(t) && !OBITUARY_SECURITY_RE.test(t)) return "lifestyle";
  if (BRAND_EVENT_RE.test(t)) return "lifestyle";
  if (TV_LISTING_RE.test(t)) return "lifestyle";
  if (STOWAWAY_RE.test(t) && !OBITUARY_SECURITY_RE.test(t)) return "accident";
  if (HEBREW_ATV_RE.test(t) && !HEBREW_ROAD_TERROR_RE.test(t)) return "accident";
  if (WILDLIFE_RESCUE_RE.test(t)) return "lifestyle";
  if (FOOD_FACTORY_RE.test(t) && !DATA_CENTER_MILITARY_RE.test(t)) return "market";
  if (SPEED_LIMIT_RE.test(t) && !DATA_CENTER_MILITARY_RE.test(t)) return "municipal";
  if (HERITAGE_RESTORE_RE.test(t) && !HERITAGE_WAR_RE.test(t)) return "history";
  if (LOCAL_RESCUE_RE.test(t)) return "accident";
  // 데이터센터 요금·인허가 — 「nuclear-powered」·「tariffs」가 붙어도 산업 기사다(23차 점검). 군사 낱말이 있으면 남긴다
  if (DATA_CENTER_RE.test(t) && !DATA_CENTER_MILITARY_RE.test(t) && !isStrategicInvestmentNews(t)) return "data-center";
  if (SECURITY_VENDOR_DEAL_RE.test(t) && !CYBER_INCIDENT_RE.test(t)) return "market";
  // 새해 불꽃놀이 안내·감염병 해설 — 「UAE New Year's Eve fireworks: where to watch」, 「What is MERS…」(20차 점검)
  if (FESTIVITY_GUIDE_RE.test(t)) return "lifestyle";
  if (DISEASE_EXPLAINER_RE.test(t)) return "health";
  // 공공기관 서울 밖 이전 — 「시위」가 붙어도 국내 정책이다. 군사 낱말이 있을 때만 남긴다
  if (RELOCATION_RE.test(t) && !RELOCATION_WAR_RE.test(t)) return "relocation";
  // 전력망·민간 투자 정책 — 「Deploys」(배치·도입)가 붙어도 산업 기사다. 공격·정전 같은 낱말이 있을 때만 남긴다
  if (ECON_POLICY_RE.test(t) && !ECON_POLICY_WAR_RE.test(t)) return "market";
  if (hasHardSecuritySignal(t)) return null;

  const fromCategory = kindFromCategory(category);
  if (fromCategory) return fromCategory;

  const strong = strongKind(t);
  if (strong) return strong;
  if (hasSoftSecuritySignal(t)) return null;
  return weakKind(t);
}

/** 호출부가 읽기 쉽게 쓰는 이름 */
export function isDomesticNonSecurityNoise(
  text: string | null | undefined,
  category?: string | null,
  topic?: string | null,
): boolean {
  const kind = classifyDomesticNonSecurityNoise(text, category);
  if (kind === null) return false;
  // 시세·식품 단속은 안보 피드에 실렸을 때만 뺀다. 피드를 모르는 호출(경제 글이 섞인 속보 후보 판정)과 경제 피드에서는 남긴다
  if ((kind === "market" || kind === "consumer") && (!topic || topic === "economy")) return false;
  // 데이터센터 건설·기업 투자는 지정학 기사가 아니지만 경제 칸(「인프라·광물」·「AI·빅테크」)에서는 다루는 주제다.
  // 경제 피드 글은 이 갈래로 빼지 않는다(2026-12-23 필성 지적). 연말 쇼핑·소비도 경제 칸에서는 소비 지표다.
  if (
    (kind === "data-center" || kind === "lifestyle" || kind === "corporate" || kind === "notice" || kind === "relocation") &&
    topic === "economy"
  ) {
    return false;
  }
  // 신제품·신모델 — 트레이더 판 섹터(전기차·반도체 등)에 맞거나 대형 기업이면 경제 피드에서 남긴다(판 넘기기, `boardHandoff.ts`)
  if (kind === "product" && topic === "economy" && (isMajorCompanyNews(text ?? "") || matchesAnySectorGenre(text ?? ""))) {
    return false;
  }
  return true;
}

/** 제목 + 요약 — 화면에 싣는 두 칸을 함께 본다. 번역본(titleKo·bodyKo)도 같은 기준으로 읽는다 */
export function newsNoiseBlob(item: {
  title?: string | null;
  titleKo?: string | null;
  summary?: string | null;
  bodyKo?: string | null;
}): string {
  return [item.title, item.titleKo, (item.summary ?? "").slice(0, 300), (item.bodyKo ?? "").slice(0, 300)]
    .filter((part) => typeof part === "string" && part.trim())
    .join(" ");
}

/**
 * 판정에 쓸 카테고리 — RSS 카테고리가 없고 발행처 칸이 `review` 같은 기사 칸 이름이면 그것을 쓴다.
 * JPost 버거집 리뷰는 발행처가 `review`로 찍혀 「검증됨」에 앉았다(2026-12-20).
 */
export function noiseCategoryOf(item: { category?: string | null; publisher?: string | null }): string | null {
  const category = (item.category ?? "").trim();
  if (category) return category;
  const publisher = (item.publisher ?? "").trim();
  return kindFromCategory(publisher) ? publisher : null;
}

/**
 * 지정학 목록에 올리지 않을 기사인가 — 국내 소음, 또는 스포츠·연예.
 * 스포츠·연예 판정은 예전에 속보(hero) 후보에만 걸려, 인도 크리켓 기사가 「검증됨」 목록에 남았다(2026-12-20).
 */
const SOFT_SECTION_URL_RE =
  /^https?:\/\/(?:www\.)?(?:jpost\.com|timesofisrael\.com|haaretz\.com|ynetnews\.com|israelnationalnews\.com)\/(?:diaspora|history|travel|food|lifestyle|culture|books|arts|health-and-wellness|judaism|american-politics|blogs?)\//i;

export function isOffTopicNewsItem(item: {
  title?: string | null;
  titleKo?: string | null;
  summary?: string | null;
  bodyKo?: string | null;
  category?: string | null;
  publisher?: string | null;
  source?: string | null;
  feedTopic?: string | null;
  link?: string | null;
}): boolean {
  if (isDomesticNonSecurityNoise(newsNoiseBlob(item), noiseCategoryOf(item), item.feedTopic)) return true;
  // 32차 점검: JPost /diaspora/·/history/·/travel/ 같은 생활·역사 섹션 글(나치 피신 인물기, 시인 재조명, 호텔 서평)은 안보판 기사가 아니다
  if (item.feedTopic !== "economy" && SOFT_SECTION_URL_RE.test(item.link ?? "") && !hasHardConflictText(`${item.title ?? ""} ${item.summary ?? ""}`)) return true;
  const text = `${item.title ?? ""} ${item.summary ?? ""}`;
  // 스포츠 전문 매체(NDTV Sports 등)의 글은 종목 이름이 제목에 없어도 스포츠다(2026-12-23: 크리켓 선수 데뷔 기록 기사)
  if (isSportsOutletName(item.publisher) || isSportsOutletName(item.source)) {
    if (!hasHardConflictText(text)) return true;
  }
  return isSportsOrEntertainmentText(text);
}

/**
 * 목록에서 국내 소음을 덜어 낸다. 지우지 않고 빼는 자리는 부르는 쪽이 정한다.
 * 캐시 사본에 이미 들어간 기사도 여기서 걸러지므로, 배포 직후 옛 사본이 남아 있어도 화면은 깨끗하다.
 */
export function dropDomesticNonSecurityNoise<
  T extends {
    title?: string | null;
    titleKo?: string | null;
    summary?: string | null;
    bodyKo?: string | null;
    category?: string | null;
    publisher?: string | null;
  },
>(items: T[]): T[] {
  const kept = items.filter((item) => !isOffTopicNewsItem(item));
  return kept.length === items.length ? items : kept;
}

/** 덜어 낸 기사만큼 통계를 되돌린다 — 목록 길이와 합계가 어긋나지 않게 */
export function statsAfterDrop(
  stats: NewsStreamPayload["stats"],
  dropped: NewsStreamItem[],
): NewsStreamPayload["stats"] {
  if (dropped.length === 0) return stats;
  const theaters = { ...stats.theaters };
  const genres = stats.genres ? { ...stats.genres } : undefined;
  let tier1 = stats.tier1;
  let tier2 = stats.tier2;
  let tier3 = stats.tier3;
  let economy = stats.economy ?? 0;
  for (const item of dropped) {
    if (item.trustTier === 1) tier1 -= 1;
    else if (item.trustTier === 2) tier2 -= 1;
    else tier3 -= 1;
    if (item.feedTopic === "economy") economy -= 1;
    if (theaters[item.theater] > 0) theaters[item.theater] -= 1;
    if (genres) {
      const genre = item.econGenre ?? (item.feedTopic === "economy" ? "markets" : null);
      if (genre && genres[genre]) genres[genre] = Math.max(0, (genres[genre] ?? 0) - 1);
    }
  }
  return {
    ...stats,
    total: Math.max(0, stats.total - dropped.length),
    tier1: Math.max(0, tier1),
    tier2: Math.max(0, tier2),
    tier3: Math.max(0, tier3),
    economy: Math.max(0, economy),
    theaters,
    genres,
  };
}

/**
 * 페이로드에서 국내 소음을 덜어 낸다 — 지구본 사건 핀은 `hero`·`verified`·`stateMedia`에서 만들어진다.
 * 뺄 것이 없으면 받은 객체를 그대로 돌려준다(캐시 사본을 새 것으로 오인하지 않게).
 */
export function dropDomesticNoiseFromPayload(payload: NewsStreamPayload): NewsStreamPayload {
  const isNoise = (item: NewsStreamItem) => isOffTopicNewsItem(item);

  const verified = payload.verified.filter((item) => !isNoise(item));
  const stateMedia = payload.stateMedia.filter((item) => !isNoise(item));
  const flashHeroes = payload.flashHeroes?.filter((item) => !isNoise(item));
  const heroBad = payload.hero ? isNoise(payload.hero) : false;
  const hero = heroBad ? (flashHeroes?.[0] ?? null) : payload.hero;

  const dropped = new Map<string, NewsStreamItem>();
  const collect = (items: NewsStreamItem[]) => {
    for (const item of items) if (isNoise(item)) dropped.set(item.id, item);
  };
  collect(payload.verified);
  collect(payload.stateMedia);
  collect(payload.flashHeroes ?? []);
  if (payload.hero && heroBad) dropped.set(payload.hero.id, payload.hero);

  const unchanged =
    !heroBad &&
    verified.length === payload.verified.length &&
    stateMedia.length === payload.stateMedia.length &&
    (flashHeroes?.length ?? 0) === (payload.flashHeroes?.length ?? 0);
  if (unchanged) return payload;

  return {
    ...payload,
    hero,
    flashHeroes,
    verified,
    stateMedia,
    stats: statsAfterDrop(payload.stats, [...dropped.values()]),
  };
}
