import type { CountryBriefProfile, CountryCode } from "./types";

/**
 * 나라별 프로파일 — 아홉 나라가 같은 무게로 나란히 선다.
 *
 * 각 나라의 갈래는 그 나라가 실제로 걸려 있는 곳에서 나온다. 동맹 조항, 좁은 바다, 들어오는 배,
 * 수출통제, 자기 땅에서 벌어지는 전쟁처럼 그 나라에서만 문제가 되는 것들이다.
 * 그래서 같은 속보더라도 나라마다 다른 갈래로 들어가고, 다른 문서가 붙는다.
 *
 * 판단 문장은 미리 적어 둔다. 오늘 들어온 기사로 새로 지어내면 근거 없는 추측이 되기 때문이다.
 * 숫자는 적지 않는다. 나라별 통계를 확인하지 않은 채 화면에 박으면 틀린 채로 굳는다.
 */

const KR: CountryBriefProfile = {
  code: "KR",
  name: { ko: "한국", en: "South Korea" },
  ownIssuer: "kr",
  selfWords: ["korea", "seoul", "한국", "서울", "한반도", "남한"],
  // 한국 몫의 엔진(buildKoreaBrief)이 이미 네 갈래와 근거 표를 갖고 있다. 같은 재료를 두 번 만들지 않고 그대로 부른다.
  axes: [],
  focus: { lat: 36.2, lng: 127.8, altitude: 0.9 },
  engine: "korea-brief",
  fullPage: "/korea",
};

const US: CountryBriefProfile = {
  code: "US",
  name: { ko: "미국", en: "United States" },
  ownIssuer: "us",
  selfWords: ["united states", "u.s.", "america", "washington", "pentagon", "white house", "미국", "워싱턴", "백악관", "펜타곤"],
  axes: [
    {
      id: "europe",
      title: { ko: "유럽 전선과 나토", en: "Europe and NATO" },
      why: { ko: "나토 5조가 걸린 전선입니다. 미국이 유럽 방어의 큰 몫을 댑니다.", en: "NATO's Article 5 runs through this front, and the US carries much of Europe's defence." },
      theaters: ["russia-ukraine", "atlantic"],
      words: ["nato", "ceasefire", "troops", "sanctions", "summit", "나토", "휴전", "파병", "제재", "정상회담"],
      doc: { issuers: ["us", "nato", "un"], words: ["ukraine", "ukrainian", "russia", "russian", "nato", "kremlin"] },
      watch: { ko: "국무부·재무부의 대러 제재 발표, 나토 국방장관 회의 결과", en: "State and Treasury sanctions on Russia, NATO defence ministers' meetings" },
      risk: { ko: "지원이 길어지면 무기 재고와 예산이 같이 줄어듭니다.", en: "The longer support runs, the thinner the weapons stock and the budget." },
    },
    {
      id: "middle-east",
      title: { ko: "홍해·호르무즈", en: "Red Sea and Hormuz" },
      why: { ko: "미 해군이 이 바다를 지키는 당사자입니다. 여기가 막히면 미국 물가가 먼저 오릅니다.", en: "The US Navy is the party keeping these waters open, so a closure hits US prices first." },
      theaters: ["middle-east"],
      words: ["hormuz", "red sea", "houthi", "yemen", "iran", "israel", "gaza", "carrier", "tanker", "oil", "호르무즈", "홍해", "후티", "예멘", "이란", "이스라엘", "가자", "유조선", "유가"],
      doc: { issuers: ["us", "il", "sa", "qa", "ir"], words: ["iran", "israel", "gaza", "hormuz", "houthi", "houthis", "yemen"] },
      watch: { ko: "중부사령부 작전 발표, 이란 핵 협상 보도, 휘발유 값", en: "CENTCOM operations, Iran nuclear talks, US pump prices" },
      risk: { ko: "함대를 오래 붙여 두면 다른 바다의 힘이 빠집니다.", en: "Keeping carriers here pulls strength away from other seas." },
    },
    {
      id: "indo-pacific",
      title: { ko: "대만해협과 수출통제", en: "Taiwan Strait and export controls" },
      why: { ko: "대만해협이 흔들리면 반도체 공급과 동맹 체계가 함께 흔들립니다.", en: "A shake in the Taiwan Strait moves chip supply and the alliance chain together." },
      theaters: ["china-taiwan", "japan"],
      words: ["taiwan", "taipei", "china", "beijing", "semiconductor", "chip", "export control", "south china sea", "philippines", "대만", "중국", "반도체", "수출통제", "남중국해", "필리핀"],
      doc: { issuers: ["us", "tw", "jp", "cn"], words: ["taiwan", "china", "chinese", "semiconductor", "semiconductors", "export control"] },
      watch: { ko: "상무부 수출통제 개정, 대만 무기 판매 공지", en: "Commerce rule changes, Taiwan arms sale notices" },
      risk: { ko: "통제를 조이면 동맹 기업의 중국 매출도 같이 줄어듭니다.", en: "Tighter controls cut allied firms' China sales too." },
    },
  ],
  focus: { lat: 39.8, lng: -98.6, altitude: 1.1 },
  engine: "profile",
};

const JP: CountryBriefProfile = {
  code: "JP",
  name: { ko: "일본", en: "Japan" },
  ownIssuer: "jp",
  selfWords: ["japan", "tokyo", "okinawa", "일본", "도쿄", "오키나와"],
  axes: [
    {
      id: "northeast-asia",
      title: { ko: "북한 미사일과 미일 동맹", en: "North Korean missiles and the US alliance" },
      why: { ko: "북한 미사일이 가장 짧은 거리로 날아오는 나라입니다. 미일안보조약이 방어선입니다.", en: "North Korean missiles have the shortest flight here, and the US treaty is the shield." },
      theaters: ["korea", "japan"],
      words: ["north korea", "pyongyang", "missile", "kim jong", "us forces", "okinawa", "북한", "평양", "미사일", "주일미군", "오키나와"],
      doc: { issuers: ["jp", "kr", "us"], words: ["korea", "korean", "dprk", "japan", "japanese"] },
      watch: { ko: "방위성 발표, 미일 외교·국방 장관 회담, 북한 발사 통보", en: "Defence Ministry notices, US-Japan ministerials, North Korean launch warnings" },
      risk: { ko: "미사일이 늘면 방공과 피난 대비 비용이 먼저 늘어납니다.", en: "More launches mean more spent on air defence and shelters." },
    },
    {
      id: "east-china-sea",
      title: { ko: "대만해협·동중국해", en: "Taiwan Strait and East China Sea" },
      why: { ko: "대만해협과 동중국해가 이웃 바다입니다. 해상 수송로와 난바다 섬 방어가 여기 걸립니다.", en: "Both seas are next door, so shipping lanes and far-island defence hang on them." },
      theaters: ["china-taiwan"],
      words: ["taiwan", "east china sea", "senkaku", "okinawa", "coast guard", "pla", "대만", "동중국해", "센카쿠", "해상보안청", "중국군"],
      doc: { issuers: ["jp", "tw", "cn"], words: ["taiwan", "east china sea", "senkaku", "china", "chinese"] },
      watch: { ko: "방위성의 중국기 추적 발표, 해상보안청 나포 보도", en: "Defence scrambles against Chinese aircraft, coast guard seizures" },
      risk: { ko: "해경 배가 부딪히면 어업과 해운이 그날로 멈춥니다.", en: "One coast guard collision stops fishing and shipping that day." },
    },
    {
      id: "energy-lanes",
      title: { ko: "호르무즈 원유", en: "Hormuz oil" },
      why: { ko: "원유를 중동에서 배로 들여옵니다. 호르무즈가 막히면 전기와 공장이 먼저 위태롭습니다.", en: "Crude comes by sea from the Gulf, so a Hormuz closure hits power and factories first." },
      theaters: ["middle-east"],
      words: ["hormuz", "tanker", "oil", "lng", "red sea", "호르무즈", "유조선", "원유", "홍해", "에너지"],
      doc: { issuers: ["jp", "ir", "sa"], words: ["iran", "hormuz", "oil", "energy", "lng"] },
      watch: { ko: "경제산업성 비축유 발표, 탱커 운임, 전기요금", en: "METI reserve releases, tanker rates, electricity prices" },
      risk: { ko: "다른 원유를 사도 운임이 붙어 전기요금이 오릅니다.", en: "Replacement crude arrives with freight attached, so power bills rise." },
    },
  ],
  focus: { lat: 37.2, lng: 138.2, altitude: 0.9 },
  engine: "profile",
};

const CN: CountryBriefProfile = {
  code: "CN",
  name: { ko: "중국", en: "China" },
  ownIssuer: "cn",
  selfWords: ["china", "beijing", "chinese", "중국", "베이징", "대륙"],
  axes: [
    {
      id: "first-island-chain",
      title: { ko: "대만해협·남중국해", en: "Taiwan Strait and South China Sea" },
      why: { ko: "제1도련선 안쪽이 중국의 앞바다입니다. 이 바다 훈련이 곧 압박 카드입니다.", en: "The first island chain is China's front yard, and drills there are the pressure card." },
      theaters: ["china-taiwan", "southeast-asia"],
      words: ["taiwan", "south china sea", "philippines", "spratly", "coast guard", "adiz", "drill", "대만", "남중국해", "필리핀", "해경", "훈련"],
      doc: { issuers: ["cn", "tw", "us"], words: ["taiwan", "south china sea", "philippines", "spratly"] },
      watch: { ko: "국방부·외교부 성명, 동부전구 훈련 공고", en: "Defence and foreign ministry statements, Eastern Theatre drill notices" },
      risk: { ko: "훈련을 늘리면 주변국 배와 부딪힐 위험이 커집니다.", en: "More drills raise the chance of a collision with neighbours' ships." },
    },
    {
      id: "tech-controls",
      title: { ko: "반도체·희토류 통제", en: "Chips and rare earths" },
      why: { ko: "미국 수출통제가 첨단 산업을 겨눕니다. 맞대응 카드가 희토류와 핵심광물입니다.", en: "US export controls aim at advanced industry, and rare earths are the counter-card." },
      theaters: ["global", "china-taiwan"],
      words: ["semiconductor", "chip", "export control", "rare earth", "gallium", "tariff", "entity list", "반도체", "수출통제", "희토류", "관세", "제재"],
      doc: { issuers: ["cn", "us"], words: ["export control", "semiconductor", "semiconductors", "rare earth", "rare earths", "tariff", "tariffs"] },
      watch: { ko: "상무부 수출통제 명단 변경, 희토류 수출 허가 발표", en: "Commerce entity list changes, rare earth export licences" },
      risk: { ko: "통제를 맞받으면 자국 공장의 부품 조달도 같이 막힙니다.", en: "A tit-for-tat control also blocks parts for Chinese factories." },
    },
    {
      id: "oil-imports",
      title: { ko: "원유 수입로", en: "Oil import routes" },
      why: { ko: "원유가 말라카와 호르무즈를 지나 공장에 닿습니다. 이 길이 막히면 공장이 먼저 섭니다.", en: "Crude reaches Chinese factories through Malacca and Hormuz; a block stops the plants." },
      theaters: ["middle-east"],
      words: ["hormuz", "tanker", "malacca", "iran", "malacca strait", "호르무즈", "유조선", "말라카", "이란"],
      doc: { issuers: ["cn", "ir", "sa"], words: ["iran", "hormuz", "oil", "tanker", "tankers"] },
      watch: { ko: "해관총서 원유 수입 통계, 이란·사우디 계약 보도", en: "Customs crude import data, Iran and Saudi contract reports" },
      risk: { ko: "중동 의존을 줄이려면 러시아·중앙아 수입선이 늘어야 합니다.", en: "Cutting Gulf reliance means more barrels from Russia and Central Asia." },
    },
  ],
  focus: { lat: 35.8, lng: 104.2, altitude: 1.0 },
  engine: "profile",
};

const RU: CountryBriefProfile = {
  code: "RU",
  name: { ko: "러시아", en: "Russia" },
  ownIssuer: "ru",
  selfWords: ["russia", "moscow", "kremlin", "putin", "러시아", "모스크바", "크렘린", "푸틴"],
  axes: [
    {
      id: "front",
      title: { ko: "우크라이나 전선", en: "The Ukraine front" },
      why: { ko: "전선이 자국 땅까지 들어왔습니다. 병력과 생산이 여기에 묶여 있습니다.", en: "The front has reached Russian soil, tying down troops and production." },
      theaters: ["russia-ukraine"],
      words: ["front", "donetsk", "kursk", "kharkiv", "drone", "missile", "ceasefire", "전선", "도네츠크", "쿠르스크", "드론", "미사일", "휴전"],
      doc: { issuers: ["ru", "ua", "us"], words: ["ukraine", "ukrainian", "russia", "russian", "kremlin"] },
      watch: { ko: "크렘린·국방부 발표, 휴전 협상 보도", en: "Kremlin and defence ministry statements, ceasefire talks" },
      risk: { ko: "전선이 길어지면 사람과 돈이 계속 빠져나갑니다.", en: "A longer front keeps draining people and money." },
    },
    {
      id: "black-baltic",
      title: { ko: "흑해·발트해 상선", en: "Black Sea and Baltic shipping" },
      why: { ko: "곡물과 원유가 흑해 항구에서 나갑니다. 발트해에는 제재를 피한 배가 지납니다.", en: "Grain and crude leave from Black Sea ports, while sanctioned tankers work the Baltic." },
      theaters: ["russia-ukraine", "atlantic"],
      words: ["black sea", "odesa", "baltic", "grain", "shadow fleet", "tanker", "흑해", "오데사", "발트", "곡물", "그림자 선단", "유조선"],
      doc: { issuers: ["ru", "ua", "tr", "nato"], words: ["black sea", "baltic", "grain", "shipping"] },
      watch: { ko: "흑해 곡물 수출 보도, 발트해 케이블 손상 발표", en: "Black Sea grain exports, Baltic cable damage reports" },
      risk: { ko: "항구가 막히면 곡물 수출이 그날로 끊깁니다.", en: "A blocked port cuts grain exports that day." },
    },
    {
      id: "sanctions",
      title: { ko: "제재와 원유 가격 상한", en: "Sanctions and the oil price cap" },
      why: { ko: "서방 제재가 은행과 유조선을 겨눕니다. 가격 상한이 원유 수입을 눌러 왔습니다.", en: "Western sanctions target banks and tankers, and the price cap has squeezed oil income." },
      theaters: ["global", "russia-ukraine"],
      words: ["sanctions", "price cap", "ofac", "eu sanctions", "oil revenue", "제재", "가격 상한", "유가"],
      doc: { issuers: ["us", "gb", "eu"], words: ["sanction", "sanctions", "price cap", "ofac"] },
      watch: { ko: "EU·미 재무부 제재 명단, 원유 수출 통계", en: "EU and US Treasury listings, crude export data" },
      risk: { ko: "제재가 조여지면 원유를 실을 배와 보험을 구하기 어려워집니다.", en: "Tighter sanctions make ships and insurance harder to find." },
    },
  ],
  focus: { lat: 58.0, lng: 62.0, altitude: 1.2 },
  engine: "profile",
};

const DE: CountryBriefProfile = {
  code: "DE",
  name: { ko: "독일", en: "Germany" },
  ownIssuer: "de",
  selfWords: ["germany", "berlin", "bundeswehr", "독일", "베를린"],
  axes: [
    {
      id: "europe-defence",
      title: { ko: "우크라이나와 유럽 방공", en: "Ukraine and European air defence" },
      why: { ko: "우크라이나 바로 옆이고 나토 5조 아래에 있습니다. 방공 장비와 예산을 크게 댑니다.", en: "Next door to Ukraine and under Article 5, Germany carries much of the air defence bill." },
      theaters: ["russia-ukraine", "atlantic"],
      words: ["nato", "air defense", "patriot", "bundeswehr", "ceasefire", "나토", "방공", "독일군", "휴전"],
      doc: { issuers: ["de", "nato", "eu"], words: ["ukraine", "russia", "nato", "air defense", "bundeswehr"] },
      watch: { ko: "독일 정부·국방부 발표, 나토 동부 방어 계획", en: "German government and defence ministry notices, NATO eastern defence plans" },
      risk: { ko: "방공을 늘리면 다른 예산이 밀려납니다.", en: "More air defence pushes other spending aside." },
    },
    {
      id: "black-sea-energy",
      title: { ko: "흑해 곡물과 에너지", en: "Black Sea grain and energy" },
      why: { ko: "곡물과 가스를 가까운 바다에서 들여옵니다. 흑해가 막히면 값이 먼저 오릅니다.", en: "Grain and gas come from nearby waters, so a Black Sea block lifts German prices first." },
      theaters: ["russia-ukraine"],
      words: ["black sea", "grain", "gas", "lng", "nord stream", "energy price", "흑해", "곡물", "가스", "에너지"],
      doc: { issuers: ["de", "eu", "ua"], words: ["energy", "gas", "grain", "black sea"] },
      watch: { ko: "연방망청 전력·가스 지표, 곡물 수입 통계", en: "Grid regulator power and gas data, grain imports" },
      risk: { ko: "에너지 값을 맞추려면 보조금이 계속 들어갑니다.", en: "Holding energy prices down keeps costing subsidies." },
    },
    {
      id: "china-supply",
      title: { ko: "중국 수출통제와 공급망", en: "China controls and supply chains" },
      why: { ko: "자동차와 기계를 중국에 많이 팝니다. 미국 수출통제가 유럽 기업에도 번집니다.", en: "Cars and machines sell heavily to China, and US controls spread to European firms." },
      theaters: ["china-taiwan", "global"],
      words: ["china", "export control", "semiconductor", "supply chain", "tariff", "rare earth", "중국", "수출통제", "반도체", "공급망", "관세", "희토류"],
      doc: { issuers: ["de", "cn", "eu"], words: ["china", "chinese", "export control", "supply chain", "tariff", "tariffs"] },
      watch: { ko: "EU 집행위 통상 발표, 독일 자동차·기계 실적", en: "EU trade announcements, German car and machinery results" },
      risk: { ko: "통제가 겹치면 자동차 부품 조달이 늦어집니다.", en: "Stacked controls slow car part deliveries." },
    },
  ],
  focus: { lat: 51.2, lng: 10.4, altitude: 0.8 },
  engine: "profile",
};

const GB: CountryBriefProfile = {
  code: "GB",
  name: { ko: "영국", en: "United Kingdom" },
  ownIssuer: "gb",
  selfWords: ["britain", "british", "uk", "london", "영국", "런던"],
  axes: [
    {
      id: "europe-security",
      title: { ko: "나토와 유럽 안보", en: "NATO and European security" },
      why: { ko: "유럽 안보의 큰 축입니다. 우크라이나 지원을 먼저 시작한 나라입니다.", en: "A main pillar of European security and an early backer of Ukraine." },
      theaters: ["russia-ukraine", "atlantic"],
      words: ["nato", "troops", "sanctions", "ceasefire", "나토", "파병", "제재", "휴전"],
      doc: { issuers: ["gb", "nato", "un"], words: ["ukraine", "russia", "nato"] },
      watch: { ko: "GOV.UK 외교·국방 발표, 의회 성명", en: "GOV.UK foreign and defence notices, parliamentary statements" },
      risk: { ko: "지원을 늘리면 국방 예산이 빠듯해집니다.", en: "More support tightens the defence budget." },
    },
    {
      id: "sea-lanes",
      title: { ko: "흑해·홍해 수송로", en: "Black Sea and Red Sea lanes" },
      why: { ko: "해상 보험과 해운이 큰 산업입니다. 수송로가 막히면 보험 시장이 먼저 흔들립니다.", en: "Marine insurance is a major industry, so blocked lanes shake the market first." },
      theaters: ["middle-east", "russia-ukraine"],
      words: ["red sea", "hormuz", "black sea", "shipping", "tanker", "royal navy", "houthi", "홍해", "호르무즈", "흑해", "해운", "유조선", "후티"],
      doc: { issuers: ["gb", "imo", "un"], words: ["shipping", "red sea", "maritime", "black sea"] },
      watch: { ko: "영국 해사청 항행 경보, 로이즈 보험 시장 보도", en: "UK maritime warnings, Lloyd's market reports" },
      risk: { ko: "보험료가 오르면 영국 항만으로 오는 배가 줄어듭니다.", en: "Higher premiums mean fewer ships call at UK ports." },
    },
    {
      id: "controls-china",
      title: { ko: "수출통제와 중국", en: "Export controls and China" },
      why: { ko: "미국과 같은 수출통제를 쓰는 나라입니다. 중국과의 관계가 여기에 걸립니다.", en: "Britain applies controls alongside the US, which puts its China ties on the line." },
      theaters: ["china-taiwan", "global"],
      words: ["china", "export control", "semiconductor", "taiwan", "sanctions", "중국", "수출통제", "반도체", "대만", "제재"],
      doc: { issuers: ["gb", "cn", "us"], words: ["china", "chinese", "export control", "sanction", "sanctions", "taiwan"] },
      watch: { ko: "GOV.UK 수출통제 목록 변경, 외무부 중국 관련 성명", en: "GOV.UK export control list changes, FCDO statements on China" },
      risk: { ko: "통제를 넓히면 금융과 학교 교류도 같이 줄 수 있습니다.", en: "Wider controls can shrink finance and university ties too." },
    },
  ],
  focus: { lat: 54.0, lng: -2.5, altitude: 0.8 },
  engine: "profile",
};

const TW: CountryBriefProfile = {
  code: "TW",
  name: { ko: "대만", en: "Taiwan" },
  ownIssuer: "tw",
  selfWords: ["taiwan", "taipei", "대만", "타이베이"],
  axes: [
    {
      id: "adiz",
      title: { ko: "제1도련선과 방공식별구역", en: "First island chain and ADIZ" },
      why: { ko: "중국 군기가 매일 가까이 옵니다. 방공식별구역 침범이 곧 압박입니다.", en: "Chinese aircraft come close daily, and ADIZ incursions are the pressure." },
      theaters: ["china-taiwan"],
      words: ["adiz", "median line", "pla", "incursion", "drill", "coast guard", "kinmen", "방공식별구역", "중국군", "훈련", "해경", "진먼"],
      doc: { issuers: ["tw", "cn", "us"], words: ["taiwan", "pla", "adiz"] },
      watch: { ko: "국방부의 중국군 동향 발표, 총통부 성명", en: "Defence ministry PLA tracking, presidential office statements" },
      risk: { ko: "훈련이 훈련으로 끝나지 않을 수 있습니다.", en: "A drill may not stay a drill." },
    },
    {
      id: "cables-chips",
      title: { ko: "해저케이블과 반도체", en: "Undersea cables and chips" },
      why: { ko: "세계 반도체의 큰 몫을 만드는 섬입니다. 해저 케이블이 끊기면 통신부터 멈춥니다.", en: "The island makes a large share of the world's chips, and cut cables stop communications first." },
      theaters: ["china-taiwan", "global"],
      words: ["undersea cable", "tsmc", "semiconductor", "chip", "cable cut", "해저케이블", "반도체", "케이블"],
      doc: { issuers: ["tw", "us", "jp"], words: ["cable", "cables", "semiconductor", "tsmc"] },
      watch: { ko: "해양위원회 케이블 보도, TSMC 월 매출", en: "Ocean Affairs cable reports, TSMC monthly revenue" },
      risk: { ko: "케이블이 끊기면 송금과 방송이 같이 멈춥니다.", en: "Cut cables stop payments and broadcasts together." },
    },
    {
      id: "support",
      title: { ko: "국제 지원과 무기 판매", en: "Foreign support and arms sales" },
      why: { ko: "미국과 일본의 지원이 바깥 벽입니다. 발표만으로는 부족하고 배가 들어와야 합니다.", en: "US and Japanese backing is the outer wall, and deliveries matter more than statements." },
      theaters: ["china-taiwan", "japan", "korea"],
      words: ["arms sale", "visit", "delegation", "support", "무기 판매", "방문", "대표단", "지원"],
      doc: { issuers: ["tw", "us", "jp"], words: ["arms", "visit", "visits", "delegation"] },
      watch: { ko: "미 국방부 대만 무기 판매 공지, 일본·대만 교류 보도", en: "Pentagon arms sale notices, Japan-Taiwan exchanges" },
      risk: { ko: "발표만 있고 인도가 늦으면 힘이 빠집니다.", en: "Announcements without deliveries lose their weight." },
    },
  ],
  focus: { lat: 23.7, lng: 121.0, altitude: 0.6 },
  engine: "profile",
};

const IN: CountryBriefProfile = {
  code: "IN",
  name: { ko: "인도", en: "India" },
  ownIssuer: "in",
  selfWords: ["india", "delhi", "인도", "델리"],
  axes: [
    {
      id: "lac",
      title: { ko: "중국 국경", en: "The China border" },
      why: { ko: "히말라야 국경에서 군이 마주 보고 있습니다. 국경 충돌이 곧 국내 정치가 됩니다.", en: "Troops face each other in the Himalayas, and a clash turns into domestic politics." },
      theaters: ["south-asia", "china-taiwan"],
      words: ["lac", "ladakh", "border", "himalaya", "china", "국경", "라다크", "중국", "국경선"],
      doc: { issuers: ["in", "cn"], words: ["border", "ladakh", "lac", "china"] },
      watch: { ko: "외교부·PIB 성명, 국경 회담 결과", en: "MEA and PIB statements, border talks" },
      risk: { ko: "긴장이 길어지면 고지대 병력 유지비가 늘어납니다.", en: "Long tension raises the cost of holding high-altitude troops." },
    },
    {
      id: "gulf-energy",
      title: { ko: "호르무즈 원유와 해운", en: "Hormuz oil and shipping" },
      why: { ko: "원유를 중동에서 배로 들여옵니다. 호르무즈와 아라비아해가 생명선입니다.", en: "Crude arrives by sea from the Gulf, making Hormuz and the Arabian Sea a lifeline." },
      theaters: ["middle-east"],
      words: ["hormuz", "oil", "tanker", "chabahar", "iran", "shipping", "호르무즈", "원유", "유조선", "이란", "해운"],
      doc: { issuers: ["in", "ir", "sa"], words: ["iran", "hormuz", "oil", "chabahar", "tanker"] },
      watch: { ko: "석유부 원유 수입 통계, 인도 해군 호송 발표", en: "Petroleum ministry import data, navy escort notices" },
      risk: { ko: "유가가 오르면 보조금과 물가가 같이 오릅니다.", en: "Higher crude lifts subsidies and prices together." },
    },
    {
      id: "indus",
      title: { ko: "인더스 물과 파키스탄", en: "Indus water and Pakistan" },
      why: { ko: "인더스 물 협약이 걸려 있습니다. 물과 국경이 한 묶음으로 움직입니다.", en: "The Indus water treaty sits here, and water moves with the border." },
      theaters: ["south-asia"],
      words: ["indus", "water", "pakistan", "kashmir", "treaty", "인더스", "파키스탄", "카슈미르", "협약"],
      doc: { issuers: ["in", "pk"], words: ["indus", "pakistan", "water"] },
      watch: { ko: "물자원부 발표, 파키스탄 외교부 성명", en: "Jal Shakti ministry notices, Pakistani foreign ministry statements" },
      risk: { ko: "협약이 흔들리면 농사와 전기가 같이 영향을 받습니다.", en: "A shaky treaty hits farming and power at once." },
    },
  ],
  focus: { lat: 22.5, lng: 79.0, altitude: 1.0 },
  engine: "profile",
};

/** 아홉 나라 — 순서는 화면 칩 순서다 */
export const COUNTRY_BRIEF_PROFILES: readonly CountryBriefProfile[] = [KR, US, JP, CN, RU, DE, GB, TW, IN];

export const COUNTRY_PROFILE_BY_CODE: Readonly<Record<CountryCode, CountryBriefProfile>> = {
  KR,
  US,
  JP,
  CN,
  RU,
  DE,
  GB,
  TW,
  IN,
};
