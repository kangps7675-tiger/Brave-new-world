/**
 * ⚖️ 말 vs 돈 이중 장부 (공식 입장 vs 실제 거래·우회) & 동맹 내부 각자도생 — 상황실 전용 단일 자료.
 *
 * 스윙 · BRICS+ (인도·사우디·UAE·튀르키예·브라질), 서방 · 동맹권 (헝가리·독일·일본·한국),
 * CRINK 3국 (중국·러시아·이란)의 「말(공식 외교 입장·표결·성명)」과 「돈(실제 원유·가스·이중용도 교역,
 * 그림자 선단 기항, 양다리 방산, 결제·에너지 우회)」을 같은 행에서 나란히 대조한다.
 * 여기에 서방 · 동맹권 내부 각자도생 5개 묶음을 따로 붙인다.
 *
 * 지키는 것
 *  - 100% 팩트 기준. 모든 수치·날짜에 확인된 출처(공식·1차·신뢰 매체)를 붙인다.
 *  - 없는 값은 지어내지 않는다. 확인 시점(asOf)을 함께 적는다.
 *  - 출처 URL은 2026-12-21 기준 실제 HTTP 200(또는 크롤러 정상 수신)을 확인한 주소만 싣는다.
 *  - 매수·매도 의견이나 투자 권유 문구는 넣지 않는다.
 */

export type DoubleLedgerGroup = "swing" | "allied" | "crink";

export type DoubleLedgerSourceKind = "official" | "primary" | "reliable";

export type DoubleLedgerSource = {
  labelKo: string;
  labelEn: string;
  url: string;
  /** official=정부·국제기구·공공기관 / primary=1차 통계·보고서·의회 기록 / reliable=통신·주요 매체 */
  kind: DoubleLedgerSourceKind;
};

export type DoubleLedgerRow = {
  id: string;
  topicKo: string;
  topicEn: string;
  /** 말 — 공식 입장·표결·성명 */
  wordsKo: string;
  wordsEn: string;
  /** 돈 — 실제 거래·수입·결제·우회 */
  moneyKo: string;
  moneyEn: string;
  sources: DoubleLedgerSource[];
};

export type DoubleLedgerFact = {
  labelKo: string;
  labelEn: string;
  valueKo: string;
  valueEn: string;
};

export type DoubleLedgerCountry = {
  id: string;
  iso: string;
  flag: string;
  nameKo: string;
  nameEn: string;
  hubKo: string;
  hubEn: string;
  lat: number;
  lng: number;
  group: DoubleLedgerGroup;
  roleKo: string;
  roleEn: string;
  tagsKo: string[];
  tagsEn: string[];
  summaryKo: string;
  summaryEn: string;
  rows: DoubleLedgerRow[];
  facts: DoubleLedgerFact[];
  asOf: string;
};

export type AllianceSelfHelpPoint = {
  labelKo: string;
  labelEn: string;
  textKo: string;
  textEn: string;
  sources: DoubleLedgerSource[];
};

export type AllianceSelfHelpCard = {
  id: string;
  glyph: string;
  titleKo: string;
  titleEn: string;
  summaryKo: string;
  summaryEn: string;
  points: AllianceSelfHelpPoint[];
  asOf: string;
};

export const DOUBLE_LEDGER_AS_OF = "2026-12";

export const DOUBLE_LEDGER_LABEL = {
  ko: "말 vs 돈 이중 장부",
  en: "Words vs Money · Double Ledger",
} as const;

export const DOUBLE_LEDGER_DISCLAIMER = {
  ko: "확인된 공식·1차 자료와 주요 매체 보도만 실었습니다. 확인 시점은 2026-12이며 확인되지 않은 값은 적지 않았습니다. 여기의 수치·거래는 사실 대조용이며 매수·매도 의견이나 투자 권유가 아닙니다.",
  en: "Only confirmed official, primary and major-outlet reporting is included, as of December 2026; unconfirmed values are left out. The figures and flows shown are for factual comparison only and are not buy/sell advice or an investment recommendation.",
} as const;

export const DOUBLE_LEDGER_GROUPS: ReadonlyArray<{
  id: DoubleLedgerGroup;
  labelKo: string;
  labelEn: string;
  hintKo: string;
  hintEn: string;
}> = [
  {
    id: "swing",
    labelKo: "스윙 · BRICS+ (실리 줄타기)",
    labelEn: "Swing · BRICS+ (hedging)",
    hintKo: "어느 진영에도 붙지 않고 서방 제재·러시아 원유·중국·미국 사이를 오가는 5개국",
    hintEn: "Five states that refuse to pick a camp and switch between sanctions, Russian crude, China and the US",
  },
  {
    id: "allied",
    labelKo: "서방 · 동맹권 (보호우산 불확실성 속 각자도생)",
    labelEn: "West · Allies (self-help under an uncertain umbrella)",
    hintKo: "미국 보호우산과 관세 압박 아래에서 각자 재무장·에너지·중국 실리를 계산하는 4개국",
    hintEn: "Four allies weighing their own rearmament, energy and China exposure under US umbrella and tariff pressure",
  },
  {
    id: "crink",
    labelKo: "CRINK 3국 (중국·러시아·이란 — 연대 구호 vs 실제 거래)",
    labelEn: "CRINK three (China · Russia · Iran — solidarity rhetoric vs actual trade)",
    hintKo: "반서방 연대를 외치면서 원유·결제·무기 거래에서는 서로 조건을 쥐려는 3개국",
    hintEn: "Three states that proclaim solidarity while holding each other to the terms of oil, payments and arms deals",
  },
];

export const DOUBLE_LEDGER_SELF_HELP_TITLE = {
  ko: "서방 · 동맹권 내부 각자도생 — 미국 보호우산 불확실성 · 관세 압박 속 분화",
  en: "Self-help inside the West and its alliances — splitting under an uncertain US umbrella and tariff pressure",
} as const;

/* ── 출처 레지스트리 — 2026-12-21 HTTP 200(또는 크롤러 정상 수신) 확인 ─────── */
const S = {
  /* 인도 */
  indiaHinduOilOct: {
    labelKo: "The Hindu — 인도 러시아산 원유 비중 36.9%·10월 수입 69억 달러 (2026-12-03)",
    labelEn: "The Hindu — Russian oil 36.9% of India's imports; USD 6.9bn in October (3 Dec 2026)",
    url: "https://www.thehindu.com/business/Economy/indias-russian-oil-imports-rose-again-in-october-coinciding-with-trump-pausing-100-tariff-plan/article71772555.ece",
    kind: "reliable",
  },
  indiaHinduBLRecord: {
    labelKo: "The Hindu BusinessLine — 10월 러시아산 원유 수입 사상 최대 64억 달러·CREA·Urals $101.7 vs 상한 $44.1 (2026-11-12)",
    labelEn: "The Hindu BusinessLine — October Russian crude bill a record USD 6.4bn, CREA; Urals USD 101.7 vs a USD 44.1 cap (12 Nov 2026)",
    url: "https://www.thehindubusinessline.com/economy/indias-pays-record-64-billion-to-import-russian-crude-oil-in-october/article71694493.ece",
    kind: "reliable",
  },
  indiaJaishankarKyiv: {
    labelKo: "The Indian Express — 키이우에서 자이샨카르, 러시아산 원유 구매 옹호 (2026-09-04)",
    labelEn: "The Indian Express — In Kyiv, Jaishankar defends Russian oil purchases (4 Sep 2026)",
    url: "https://indianexpress.com/article/india/not-buying-russia-oil-will-not-stop-war-jaishankar-10862383/",
    kind: "reliable",
  },
  indiaUNGA: {
    labelKo: "India Today — 인도, 유엔 우크라이나 즉각 휴전 결의 기권 (2026-02-25)",
    labelEn: "India Today — India abstains on UN resolution for an immediate Ukraine ceasefire (25 Feb 2026)",
    url: "https://www.indiatoday.in/world/story/russia-ukraine-war-india-abstains-on-un-draft-resolution-calling-for-unconditional-ceasefire-2873849-2026-02-25",
    kind: "reliable",
  },
  cnbcShadowFleetIndia: {
    labelKo: "CNBC — 그림자 선단 유조선 4척, 인도 항구에서 제재 원유 하역 (2026-02-03)",
    labelEn: "CNBC — Four shadow-fleet tankers unloading sanctioned oil at Indian ports (3 Feb 2026)",
    url: "https://www.cnbc.com/2026/02/03/russian-oil-sanctions-trump-us-india-trade-deal.html",
    kind: "reliable",
  },
  indiaHinduBLShadow: {
    labelKo: "The Hindu BusinessLine — 제재 유조선 인도항 전환·시카 하역 (2026-03-12)",
    labelEn: "The Hindu BusinessLine — Sanctioned tankers divert to India; discharge at Sikka (12 Mar 2026)",
    url: "https://www.thehindubusinessline.com/economy/logistics/russian-shadow-fleet-tankers-divert-to-india-after-us-waiver-on-crude-imports/article70734481.ece",
    kind: "reliable",
  },
  tradewindsSirius: {
    labelKo: "TradeWinds — 미국 제재 유조선 Sirius 1, 첸나이에 러시아 원유 하역 (2026-03-23)",
    labelEn: "TradeWinds — First US-sanctioned tanker discharges Russian oil in India (23 Mar 2026)",
    url: "https://www.tradewindsnews.com/tankers/first-us-sanctioned-tanker-discharges-russian-oil-cargo-in-india-under-waiver-scheme/2-1-1963852",
    kind: "reliable",
  },
  indiaCarnegie: {
    labelKo: "Carnegie Endowment — 미국 제재·관세와 인도의 러시아산 원유 수입 (2025-11-20)",
    labelEn: "Carnegie Endowment — US sanctions, tariffs and India's Russian oil imports (20 Nov 2025)",
    url: "https://carnegieendowment.org/india/posts/2025/11/the-impact-of-us-sanctions-and-tariffs-on-indias-russian-oil-imports",
    kind: "primary",
  },
  indiaRBI: {
    labelKo: "인도 준비은행(RBI) — 루피 무역 결제(SRVA) 고시 (2022-07-11)",
    labelEn: "Reserve Bank of India — International trade settlement in INR / SRVA circular (11 Jul 2022)",
    url: "https://rbi.org.in/Scripts/NotificationUser.aspx?Id=12358",
    kind: "official",
  },
  indiaLivemintDirham: {
    labelKo: "Livemint — 루피-루블 대신 디르함 결제 (2025-07-11)",
    labelEn: "Livemint — Rupee-rouble plan stalls; dirhams used instead (11 Jul 2025)",
    url: "https://www.livemint.com/industry/energy/india-russia-oil-imports-rupee-rouble-payment-dirham-uae-oil-prices-china-yuan-11752065196437.html",
    kind: "reliable",
  },
  indiaHinduS400Deliver: {
    labelKo: "The Hindu — S-400 4번째 대대 도착 (2026-06-03)",
    labelEn: "The Hindu — Fourth S-400 squadron delivered (3 Jun 2026)",
    url: "https://www.thehindu.com/news/national/russia-delivers-fourth-squadron-of-ai-enabled-s-400-air-defence-system/article71058282.ece",
    kind: "reliable",
  },
  indiaHinduS400Extra: {
    labelKo: "The Hindu — S-400 잔여 인도·288기 추가 필요성 승인 (2026-03-26)",
    labelEn: "The Hindu — Remaining S-400 deliveries; 288 extra missiles cleared (26 Mar 2026)",
    url: "https://www.thehindu.com/news/national/s-400-deliveries-accelerated-as-india-enhances-air-defence-capability/article70788576.ece",
    kind: "reliable",
  },
  indiaHinduMQ9B: {
    labelKo: "The Hindu — MQ-9B 31기 계약·2029~2030년 인도 (2024-10-17)",
    labelEn: "The Hindu — 31 MQ-9B contract, deliveries 2029–2030 (17 Oct 2024)",
    url: "https://www.thehindu.com/news/national/mq-9b-armed-uavs-to-be-delivered-by-2030/article68761650.ece",
    kind: "reliable",
  },

  /* 공통 — CREA·EU 제재 */
  creaOct: {
    labelKo: "CREA — 2026년 10월 러시아 화석연료 수출·구매국 월간 분석 (2026-11-12)",
    labelEn: "CREA — October 2026 monthly analysis of Russian fossil fuel exports and sanctions (12 Nov 2026)",
    url: "https://energyandcleanair.org/october-2026-monthly-analysis-of-russian-fossil-fuel-exports-and-sanctions/",
    kind: "primary",
  },
  consilium22: {
    labelKo: "EU 이사회 — 22차 대러 제재 패키지 (2026-12-17)",
    labelEn: "Council of the EU — 22nd package of sanctions against Russia (17 Dec 2026)",
    url: "https://www.consilium.europa.eu/en/press/press-releases/2026/12/17/22nd-package-of-sanctions-eu-extends-sanctions-for-three-more-years-and-cuts-off-russia-s-financial-networks-revenue-streams-and-access-to-the-eu/",
    kind: "official",
  },
  forbesMeEU22: {
    labelKo: "Forbes Middle East — EU 제재 2029년 연장·UAE 3개 기업 제한 (2026-12-17)",
    labelEn: "Forbes Middle East — EU extends Russia sanctions to 2029; three UAE entities curbed (17 Dec 2026)",
    url: "https://www.forbesmiddleeast.com/featured/politics-security/eu-extends-russia-sanctions-to-2029-tightens-export-curbs-on-3-uae-entities",
    kind: "reliable",
  },
  irishDete22: {
    labelKo: "아일랜드 기업부 — EU 대러 무역 제재: 22차 패키지 (2026-12-18)",
    labelEn: "Ireland DETE — EU trade sanctions on Russia: 22nd package (18 Dec 2026)",
    url: "https://enterprise.gov.ie/en/publications/eu-trade-sanctions-in-response-to-situation-in-ukraine-.html",
    kind: "official",
  },

  /* 사우디 */
  quincySaudi: {
    labelKo: "Quincy Institute — 카타르·사우디의 대미 의존 재검토 (2026-02-26)",
    labelEn: "Quincy Institute — Are Qatar and Saudi Arabia reassessing their reliance on the US? (26 Feb 2026)",
    url: "https://quincyinst.org/research/are-qatar-and-saudi-arabia-reassessing-their-reliance-on-the-us/",
    kind: "primary",
  },
  orfGulfDec: {
    labelKo: "ORF Middle East — 이란전 속 중국과 걸프: 투자·무기 (2026-12-18)",
    labelEn: "ORF Middle East — China and the Gulf amid the Iran war: investment and arms (18 Dec 2026)",
    url: "https://orfme.org/expert-speak/involvement-without-commitment-china-and-the-gulf-amidst-the-iran-war/",
    kind: "primary",
  },
  orfSaudiBrics: {
    labelKo: "ORF — 사우디의 BRICS·OPEC+ 다중 정렬 전략 (2026-01-21)",
    labelEn: "ORF — Saudi Arabia's multi-alignment through BRICS and OPEC+ (21 Jan 2026)",
    url: "https://www.orfonline.org/english/expert-speak/saudi-arabia-s-multi-alignment-strategy-through-brics-and-opec",
    kind: "primary",
  },
  uqnSaudiPakistan: {
    labelKo: "أم القرى (사우디 공식 관보) — 사우디·파키스탄 공동전략방위협약 공동성명 (2025-09-22)",
    labelEn: "Umm Al-Qura (Saudi official gazette) — Saudi–Pakistan joint strategic defence agreement (22 Sep 2025)",
    url: "https://uqn.gov.sa/details?p=27474",
    kind: "official",
  },
  bbcMakkah: {
    labelKo: "BBC — 사우디·튀르키예·파키스탄 메카 공동방위협약 (2026-08-07)",
    labelEn: "BBC — Saudi, Türkiye and Pakistan sign Makkah joint defence pact (7 Aug 2026)",
    url: "https://www.bbc.com/news/articles/c30418m4mj4o",
    kind: "reliable",
  },
  aaMakkah: {
    labelKo: "Anadolu Agency — 메카 공동방위협약 (2026-08-07)",
    labelEn: "Anadolu Agency — Türkiye, Saudi Arabia, Pakistan sign Mecca joint defence agreement (7 Aug 2026)",
    url: "https://www.aa.com.tr/en/world/turkiye-saudi-arabia-pakistan-sign-joint-defense-agreement-at-mecca-summit/4021069",
    kind: "reliable",
  },
  alMonitorSaudiOutput: {
    labelKo: "Al-Monitor / Reuters — 사우디 11월 생산 감소·OPEC+ 쿼터 연기 (2026-12-15)",
    labelEn: "Al-Monitor / Reuters — Saudi November output fall; OPEC+ quotas deferred (15 Dec 2026)",
    url: "https://www.al-monitor.com/originals/2026/12/saudi-arabia-says-opec-quotas-hold-until-export-threats-ease",
    kind: "reliable",
  },

  /* UAE */
  uaeWamBrics: {
    labelKo: "WAM (UAE 관영 통신) — UAE의 BRICS 가입 (2023-08-25)",
    labelEn: "WAM (UAE state news agency) — UAE joins BRICS (25 Aug 2023)",
    url: "https://www.wam.ae/en/article/hszrhrf9-united-arab-emirates-joins-brics-group",
    kind: "official",
  },
  uaeMofaBrics: {
    labelKo: "UAE 외교부 — BRICS 가입 공지 (2023-08-25)",
    labelEn: "UAE Ministry of Foreign Affairs — BRICS membership notice (25 Aug 2023)",
    url: "https://www.mofa.gov.ae/mediahub/news/2023/8/25/25-8-2023-uae-brics",
    kind: "official",
  },
  alhurraShadow: {
    labelKo: "Alhurra — UAE와 러시아 그림자 선단·후지아이라 (2026-02-10)",
    labelEn: "Alhurra — The UAE and Russia's shadow fleet (10 Feb 2026)",
    url: "https://alhurra.com/en/12576",
    kind: "reliable",
  },
  arcrimeaUaeTraders: {
    labelKo: "Crimea 재통합협회 — UAE 중개업체와 러시아 해상 원유 재편 (2026-12-01)",
    labelEn: "Association of Reintegration of Crimea — UAE-based traders and Russian seaborne oil (1 Dec 2026)",
    url: "https://arcrimea.org/en/investigations/2026/12/01/transformation-of-russian-seaborne-oil-supplies-uae-based-traders-and-climate-cover/",
    kind: "primary",
  },
  meiUaeOpec: {
    labelKo: "Middle East Institute — UAE의 OPEC 탈퇴가 OPEC+에 주는 의미 (2026-05-08)",
    labelEn: "Middle East Institute — What the UAE's departure means for OPEC+ (8 May 2026)",
    url: "https://mei.edu/publication/what-does-the-uaes-departure-mean-for-opec/",
    kind: "primary",
  },
  kplerUaeOpec: {
    labelKo: "Kpler — UAE의 OPEC 탈퇴 배경: 생산능력 대비 쿼터 (2026-04-29)",
    labelEn: "Kpler — Behind the UAE's exit from OPEC: capacity vs quota (29 Apr 2026)",
    url: "https://www.kpler.com/blog/whats-behind-the-uaes-exit-from-opec",
    kind: "primary",
  },

  /* 튀르키예 */
  intelliTurkGas: {
    labelKo: "IntelliNews — 튀르키예, 러시아 가스 2029년까지 잠금 (2026-11-28)",
    labelEn: "IntelliNews — Turkey locks in Russian gas through 2029 (28 Nov 2026)",
    url: "https://www.intellinews.com/turkey-locks-in-russian-gas-through-2029-as-eu-phases-out-imports-489144/",
    kind: "reliable",
  },
  euronewsTurkGas: {
    labelKo: "Euronews — 러시아, 튀르키예 가스 공급 3년 연장 (2026-11-30)",
    labelEn: "Euronews — Russia extends gas supply deal with Türkiye (30 Nov 2026)",
    url: "https://www.euronews.com/2026/11/30/russia-extends-gas-supply-deal-with-turkiye-as-eu-phases-out-russian-imports",
    kind: "reliable",
  },
  alMonitorTurkeyF35: {
    labelKo: "Al-Monitor — 튀르키예의 F-35 추진과 러시아 관계 (2026-12-20)",
    labelEn: "Al-Monitor — How Turkey's F-35 push is testing its ties with Russia (20 Dec 2026)",
    url: "https://www.al-monitor.com/originals/2026/12/how-turkeys-f-35-push-testing-its-ties-russia",
    kind: "reliable",
  },
  ekathTurkeyS400: {
    labelKo: "eKathimerini — 튀르키예, S-400 제3국 이전 위해 러시아 승인 협의 (2026-12-19)",
    labelEn: "eKathimerini — Turkey seeks Russian approval to transfer S-400s (19 Dec 2026)",
    url: "https://www.ekathimerini.com/politics/foreign-policy/1325071/turkey-seeks-russian-approval-to-transfer-s-400s-in-bid-to-rejoin-f-35-program/",
    kind: "reliable",
  },
  meiTurkeyFP: {
    labelKo: "Middle East Institute — 튀르키예 외교 (2026-04-23)",
    labelEn: "Middle East Institute — Turkish foreign policy (23 Apr 2026)",
    url: "https://www.mei.edu/backgrounder/turkish-foreign-policy",
    kind: "primary",
  },
  faTurkey: {
    labelKo: "Foreign Affairs — 튀르키예의 조용한 재정렬 (2026-06-10)",
    labelEn: "Foreign Affairs — Turkey's quiet realignment (10 Jun 2026)",
    url: "https://www.foreignaffairs.com/turkey/turkeys-quiet-realignment",
    kind: "reliable",
  },

  /* 브라질 */
  brasilPostosDiesel: {
    labelKo: "Brasil Postos — 11월 수입 디젤: 미국·러시아 93.7% (2026-12-10)",
    labelEn: "Brasil Postos — November imported diesel: US and Russia 93.7% (10 Dec 2026)",
    url: "https://www.brasilpostos.com.br/noticias/combustiveis/diesel-importado-russia-eua-novembro-2026/",
    kind: "reliable",
  },
  datamarDiesel: {
    labelKo: "DatamarNews — 러시아 디젤 유조선, 미국 해안 대기 뒤 브라질 파라나과로 (2026-12-17)",
    labelEn: "DatamarNews — Russian diesel tanker diverts to Brazil after three weeks off US coast (17 Dec 2026)",
    url: "https://datamarnews.com/noticias/russian-diesel-tanker-diverts-us-brazil-paranagua/",
    kind: "reliable",
  },
  dwDieselBrazil: {
    labelKo: "DW — 브라질 도움으로 러시아 디젤 수출 급증·일반면허 135호 (2026-12-15)",
    labelEn: "DW — Russian diesel exports surge with Brazil's help; General License 135 (15 Dec 2026)",
    url: "https://www.dw.com/pt-br/exporta%C3%A7%C3%B5es-de-diesel-russo-disparam-com-ajuda-do-brasil/a-80218933",
    kind: "reliable",
  },
  cebriTrade: {
    labelKo: "CEBRI — 브라질 무역수지 분석: 2026년 1분기 (2026-06-09)",
    labelEn: "CEBRI — Analysis of the Brazilian trade balance: Q1 2026 (9 Jun 2026)",
    url: "https://cebri.org/revista/en/artigo/259/analysis-of-the-brazilian-trade-balance",
    kind: "primary",
  },
  rioTimesBrazil: {
    labelKo: "Rio Times — 브라질 지정학: 미국 관세·러시아 디젤·BRICS (2026-10-06)",
    labelEn: "Rio Times — Brazil geopolitics explained: US tariffs, Russian diesel, BRICS (6 Oct 2026)",
    url: "https://www.riotimesonline.com/brazil-geopolitics-explained-2026/",
    kind: "reliable",
  },
  moneycontrolDiesel: {
    labelKo: "Moneycontrol — 트럼프 러시아 디젤 합의와 BRICS 구매국 (2026-10-12)",
    labelEn: "Moneycontrol — Trump's Russian diesel deal and BRICS buyers (12 Oct 2026)",
    url: "https://www.moneycontrol.com/news/business/economy/trump-s-russian-diesel-deal-could-intensify-competition-in-markets-where-brics-economies-are-major-buyers-14050203.html",
    kind: "reliable",
  },

  /* 헝가리 */
  politicoHungaryVeto: {
    labelKo: "POLITICO — 헝가리, 드루즈바 복구까지 EU 제재·대출 차단 (2026-02-24)",
    labelEn: "POLITICO — Hungary blocks EU sanctions and loan until Druzhba flows resume (24 Feb 2026)",
    url: "https://www.politico.eu/article/eu-ukraine-visit-hungary-blocks-russia-sanctions-funding-feud-viktor-orban/",
    kind: "reliable",
  },
  politicoDruzhbaLoan: {
    labelKo: "POLITICO — 드루즈바 원유 재개, 900억 유로 대출 길 열려 (2026-04-23)",
    labelEn: "POLITICO — Druzhba oil flows resume, clearing path for EUR 90bn Ukraine loan (23 Apr 2026)",
    url: "https://www.politico.eu/article/druzhba-oil-ukraine-loan-slovakia-hungary-viktor-orban/",
    kind: "reliable",
  },
  ekathHungaryFM: {
    labelKo: "eKathimerini — 헝가리 새 정부 외교장관 인터뷰: 제재 복귀·러시아 외교관 추방 (2026-12-06)",
    labelEn: "eKathimerini — Hungary's new foreign minister: back to EU sanctions, Russian diplomats expelled (6 Dec 2026)",
    url: "https://www.ekathimerini.com/in-depth/interviews-in-depth/1323130/hungary-is-turning-the-page-on-the-viktor-orban-era/",
    kind: "reliable",
  },
  fitchMol: {
    labelKo: "Fitch Ratings — MOL BBB-·러시아 원유 의존·미국 면제 연장 (2026-12-08)",
    labelEn: "Fitch Ratings — MOL BBB-; Russian crude reliance and US waiver extension (8 Dec 2026)",
    url: "https://www.fitchratings.com/research/corporate-finance/fitch-affirms-mol-at-bbb-outlook-stable-08-12-2026",
    kind: "primary",
  },
  fueloriginHungary: {
    labelKo: "Fuel Origin (Eurostat 기반) — 헝가리 원유 수입 원산지 비중, 2026-09까지 (2026-12-20 갱신)",
    labelEn: "Fuel Origin (Eurostat-based) — Hungary crude imports by origin to Sep 2026 (updated 20 Dec 2026)",
    url: "https://fuelorigin.org/country/hungary/oil-imports",
    kind: "primary",
  },
  tassHungaryOil: {
    labelKo: "TASS — 헝가리, 드루즈바·아드리아 두 경로로 원유 공급 (2026-12-03)",
    labelEn: "TASS — Hungary supplied with oil via Druzhba and Adria (3 Dec 2026)",
    url: "https://tass.com/economy/2229177",
    kind: "reliable",
  },
  catlDebrecen: {
    labelKo: "CATL — 데브레첸 공장 셀 시험 생산 개시 (2026-09-22)",
    labelEn: "CATL — Debrecen cell factory kicks off trial operations (22 Sep 2026)",
    url: "https://www.catl.com/en/news/7000.html",
    kind: "primary",
  },
  intelliBydHungary: {
    labelKo: "IntelliNews — 헝가리 새 정부, BYD 지원 내역 재검토 (2026-07-29)",
    labelEn: "IntelliNews — Hungary reviews BYD deal after revealing undisclosed state support (29 Jul 2026)",
    url: "https://www.intellinews.com/hungary-reviews-byd-deal-after-revealing-billions-in-undisclosed-state-support-457670/",
    kind: "reliable",
  },
  electriveHungaryBattery: {
    labelKo: "electrive — 헝가리, BYD·CATL 압박 강화 (2026-09-16)",
    labelEn: "electrive — Hungary increases pressure on BYD and CATL (16 Sep 2026)",
    url: "https://www.electrive.com/2026/09/16/hungary-increases-pressure-on-byd-and-catl/",
    kind: "reliable",
  },

  /* 독일·EU */
  eprsEuUsDefence: {
    labelKo: "유럽의회 연구서비스(EPRS) — EU-미국 방위 협력·NATO 3.0 (2026-10)",
    labelEn: "European Parliament Research Service (EPRS) — EU-US defence cooperation and NATO 3.0 (Oct 2026)",
    url: "https://www.europarl.europa.eu/RegData/etudes/BRIE/2026/796986/EPRS_BRI(2026)796986_EN.pdf",
    kind: "official",
  },
  natoGermanyDefence: {
    labelKo: "NATO — 뤼터 사무총장·메르츠 기자회견: 독일 안보·국방 1,080억 유로, 2029년 3.5% (2025-12-11)",
    labelEn: "NATO — Rutte and Merz press conference: Germany EUR 108bn+ in 2026, 3.5% by 2029 (11 Dec 2025)",
    url: "https://www.nato.int/en/news-and-events/events/transcripts/2025/12/11/joint-press-conference-by-nato-secretary-general-mark-rutte-with-german-federal-chancellor-friedrich-merz",
    kind: "official",
  },
  ecWhitePaperDefence: {
    labelKo: "유럽연합집행위원회 — 유럽 방위 백서·ReArm Europe 8,000억 유로 (2025-03-19)",
    labelEn: "European Commission — White paper for European defence; ReArm Europe EUR 800bn (19 Mar 2025)",
    url: "https://defence-industry-space.ec.europa.eu/eu-defence-industry/white-paper-european-defence-readiness-2030_en",
    kind: "official",
  },
  consiliumGasBan: {
    labelKo: "EU 이사회 — 러시아 가스 단계적 금지 규정 최종 승인 (2026-01-26)",
    labelEn: "Council of the EU — Russian gas imports: final green light to a stepwise ban (26 Jan 2026)",
    url: "https://www.consilium.europa.eu/en/press/press-releases/2026/01/26/russian-gas-imports-council-gives-final-greenlight-to-a-stepwise-ban/",
    kind: "official",
  },
  energyEcLng: {
    labelKo: "유럽연합집행위원회 — 액화천연가스(LNG)·러시아 LNG 금지 일정",
    labelEn: "European Commission — Liquefied natural gas: Russian LNG phase-out dates",
    url: "https://energy.ec.europa.eu/topics/carbon-management-and-fossil-fuels/liquefied-natural-gas_en",
    kind: "official",
  },
  intelliEuLngJump: {
    labelKo: "IntelliNews — EU, 1월 1일 장기계약 금지 전 러시아 LNG 수입 84% 급증 (2026-12-18)",
    labelEn: "IntelliNews — EU says buying Russian LNG before 1 Jan long-term ban is legal as imports jump 84% (18 Dec 2026)",
    url: "https://www.intellinews.com/eu-says-buying-russian-lng-ahead-of-jan-1-long-term-ban-is-legal-as-imports-jump-84/",
    kind: "reliable",
  },
  chinaBriefingGermany: {
    labelKo: "China Briefing — 메르츠 방중 이후 독일-중국 관계·2,518억 유로 교역 (2026-03-13)",
    labelEn: "China Briefing — Germany-China relations after Merz's Beijing visit; EUR 251.8bn trade (13 Mar 2026)",
    url: "https://www.china-briefing.com/news/germany-china-relations-under-merz-what-the-first-official-visit-to-beijing-means-for-business/",
    kind: "reliable",
  },
  dwGermanBudget: {
    labelKo: "DW — 독일 2026 예산: 국방 830억 유로·국방 5,000억 유로 특별기금 (2025-11-14)",
    labelEn: "DW — German government agrees on record debt for 2026; EUR 83bn defence and EUR 500bn special fund (14 Nov 2025)",
    url: "https://www.dw.com/en/german-government-agrees-on-record-debt-for-2026/a-74752542",
    kind: "reliable",
  },
  oswGermanBudget: {
    labelKo: "OSW — 독일 2026 예산과 부채 증가·국방 2.83% GDP (2025-12-05)",
    labelEn: "OSW — Germany: the 2026 budget and rising debt; defence 2.83% of GDP (5 Dec 2025)",
    url: "https://www.osw.waw.pl/en/publikacje/analyses/2025-12-05/germany-2026-budget-and-rising-debt",
    kind: "primary",
  },

  /* 일본 */
  nhkSakhalinWaiver: {
    labelKo: "NHK — 미국, 사할린-2 일본 LNG 수입 허가 2027-06-18까지 연장 (2026-12-16)",
    labelEn: "NHK — US extends Sakhalin-2 LNG import permission for Japan to 18 Jun 2027 (16 Dec 2026)",
    url: "https://www3.nhk.or.jp/nhkworld/news/20261216de92433/",
    kind: "reliable",
  },
  intelliJapanRussia: {
    labelKo: "IntelliNews — 일본, 11월 러시아 수입 30.6% 증가·러시아 LNG 36.5만 톤 (2026-12-16)",
    labelEn: "IntelliNews — Japan's imports from Russia jump 30.6% in November on dearer LNG (16 Dec 2026)",
    url: "https://www.intellinews.com/japans-imports-from-russia-jump-30-6-in-november-on-dearer-lng/",
    kind: "reliable",
  },
  crsJapan: {
    labelKo: "미국 의회조사국(CRS) — 일본: 방위·중국 관계·미일 무역 (2026-10-01)",
    labelEn: "US Congressional Research Service — Japan: defence, China relations, US-Japan trade (1 Oct 2026)",
    url: "https://www.congress.gov/crs_external_products/IF/HTML/IF10199.html",
    kind: "official",
  },
  brookingsJapan: {
    labelKo: "Brookings — 다카이치 워싱턴 방문: 5,500억 달러 투자·FY2026 방위비 580억 달러 (2026-03-17)",
    labelEn: "Brookings — Takaichi's Washington visit: USD 550bn investment and USD 58bn FY2026 defence budget (17 Mar 2026)",
    url: "https://www.brookings.edu/articles/late-breaking-shocks-and-shifting-goalposts-takaichis-highwire-washington-visit/",
    kind: "primary",
  },
  bbcJapanDefence: {
    labelKo: "BBC — 일본, 5개년 방위비 66.3조 엔·2031년 GDP 3% 목표 승인 (2026-12-19)",
    labelEn: "BBC — Japan approves record defence plan: JPY 66.3tn over five years, 3% of GDP by 2031 (19 Dec 2026)",
    url: "https://www.bbc.com/news/articles/c804w4evprzko",
    kind: "reliable",
  },
  kanteiJapanSummit: {
    labelKo: "일본 총리관저 — 미일 정상회담 뒤 다카이치 총리 회견 (2026-03-20)",
    labelEn: "Prime Minister's Office of Japan — Press conference by PM Takaichi on the Japan-US summit (20 Mar 2026)",
    url: "https://japan.kantei.go.jp/105/speech/202603/19kaiken.html",
    kind: "official",
  },

  /* 한국 */
  reutersKoreaSummit: {
    labelKo: "Reuters — 트럼프, 무역적자·주둔비 압박… 한국에 미군 철수 경고 (2026-12-18)",
    labelEn: "Reuters — Trump presses South Korea on trade gap and troop costs (18 Dec 2026)",
    url: "https://www.reuters.com/3fec1b0a85a0/world/asia-pacific/trump-threatens-pull-troops-south-korea-unless-seoul-pays-more-2026-12-18/",
    kind: "reliable",
  },
  koreaHeraldSummit: {
    labelKo: "The Korea Herald — 이재명, 핵추진 잠수함·농축 협의 가속 요청·관세 15%·3,500억 달러 투자 (2026-12-19)",
    labelEn: "The Korea Herald — Lee asks Trump to speed up nuclear submarine talks; 15% tariffs, USD 350bn pledge (19 Dec 2026)",
    url: "https://www.koreaherald.com/article/10974699",
    kind: "reliable",
  },
  kyivPostKoreaCoal: {
    labelKo: "Kyiv Post — 한국, 2026년 러시아산 석탄 수입 1,800만 톤(+34%) (2026-10-28)",
    labelEn: "Kyiv Post — South Korea boosts Russian coal purchases in 2026: 18 Mt, up 34% (28 Oct 2026)",
    url: "https://www.kyivpost.com/post/88470",
    kind: "reliable",
  },
  oilpriceKoreaCoal: {
    labelKo: "OilPrice — LNG 급등에 한국 석탄 발전 회귀·러시아산 석탄 2,160만 톤 (2026-12-15)",
    labelEn: "OilPrice — Soaring LNG prices force South Korea to rethink coal exit; 21.6 Mt Russian coal (15 Dec 2026)",
    url: "https://oilprice.com/Energy/Energy-General/Soaring-LNG-Prices-Are-Forcing-South-Korea-to-Rethink-Its-Coal-Exit.html",
    kind: "reliable",
  },
  defence24KoreaRussia: {
    labelKo: "Defence24 — 노르웨이의 한국산 미사일 도입과 한국의 러시아산 석탄 (2026-10-25)",
    labelEn: "Defence24 — Norway buys South Korean rockets while Seoul imports Russian coal (25 Oct 2026)",
    url: "https://defence24.com/defence-policy/norway-arms-itself-against-russia-south-korean-missiles-and-russian-coal",
    kind: "reliable",
  },
  keiaKorea: {
    labelKo: "KEIA — 2026년 한미 관계 핵심 이슈: 15% 관세·철강 50% (2026-02-02)",
    labelEn: "KEIA — US-South Korea relations in 2026: 15% tariff floor, 50% steel tariff (2 Feb 2026)",
    url: "https://keia.org/analysis/u-s-south-korea-relations-in-2026-key-issues-to-watch/",
    kind: "primary",
  },
  mtKoreaSub: {
    labelKo: "MoneyToday — 핵추진 잠수함 사업비 28.9조 원·MASGA (2026-12-20)",
    labelEn: "MoneyToday — Nuclear submarine project at KRW 28.9tn; MASGA cooperation (20 Dec 2026)",
    url: "https://www.mt.co.kr/en/industry/2026/12/20/2026122011155721550",
    kind: "reliable",
  },

  /* 중국 */
  usccChinaRussia: {
    labelKo: "USCC — 중국-러시아 관계 팩트시트: 할인 원유·위안화·이중용도 (2026-08-20)",
    labelEn: "USCC — China-Russia fact sheet: discounted oil, renminbi, dual-use goods (20 Aug 2026)",
    url: "https://www.uscc.gov/research/china-russia-fact-sheet-short-primer-relationship",
    kind: "official",
  },
  usccChinaIran: {
    labelKo: "USCC — 중국-이란 관계 팩트시트: 이란 원유 90%·$8~10 할인 (2026-03-16)",
    labelEn: "USCC — China-Iran fact sheet: 90% of Iranian crude, USD 8-10 discount (16 Mar 2026)",
    url: "https://www.uscc.gov/research/china-iran-fact-sheet-short-primer-relationship",
    kind: "official",
  },
  scmpChinaRussiaPayments: {
    labelKo: "SCMP — 중러 결제 병목과 탈달러의 한계 (2026-06-05)",
    labelEn: "SCMP — Do China-Russia payment frictions show limits of de-dollarisation? (5 Jun 2026)",
    url: "https://www.scmp.com/economy/global-economy/article/3356137/do-china-russia-trade-payment-frictions-show-limits-de-dollarisation",
    kind: "reliable",
  },
  gaidarTrade: {
    labelKo: "Gaidar Institute — 러시아 대외무역 2026년 1~7월(중국 비중·원유 할인율) (2026-10)",
    labelEn: "Gaidar Institute — Russia's foreign trade in January-July 2026; China share and oil discount (Oct 2026)",
    url: "https://www.iep.ru/ru/doc/44358/russia-s-foreign-trade-in-january-july-2026-23-228-october-2026.pdf",
    kind: "primary",
  },
  techtimesChinaYuan: {
    labelKo: "TechTimes — 중러 무역 사상 최대·달러 퇴출과 중국 국유은행 결제 중단 (2026-08-07)",
    labelEn: "TechTimes — Russia-China trade hits record as dollar exits; Chinese state banks pause yuan payments (7 Aug 2026)",
    url: "https://www.techtimes.com/articles/323523/20260807/russia-china-trade-hits-159b-record-dollar-exits-bilateral-payments.htm",
    kind: "reliable",
  },
  taxwellYuan: {
    labelKo: "TaxWell & Partners — 러시아 루블·위안화 결제 2026: ICBC·농협·건설은행 축소 (2026-03-01)",
    labelEn: "TaxWell & Partners — Yuan and RMB payments in Russia 2026: ICBC, ABC, CCB cut back (1 Mar 2026)",
    url: "https://taxwellpartners.com/insights/yuan-rmb-payments-russia-2026.html",
    kind: "primary",
  },
  united24Record: {
    labelKo: "UNITED24 Media / Reuters — 중국·인도, 러시아 원유 수출 80% 이상 매입 (2026-11-24)",
    labelEn: "UNITED24 Media / Reuters — China and India buy more than 80% of Russia's crude exports (24 Nov 2026)",
    url: "https://united24media.com/world/russia-sends-record-oil-volumes-to-china-and-india-but-demand-may-have-peaked-24681",
    kind: "reliable",
  },

  /* 러시아 */
  etIndiaPayments: {
    labelKo: "Economic Times / Reuters — 러시아, 인도 결제 문제 없다… 루블·루피 96% (2026-09-02)",
    labelEn: "Economic Times / Reuters — Russia says no more hurdles in payments with India; rouble-rupee 96% (2 Sep 2026)",
    url: "https://m.economictimes.com/news/economy/foreign-trade/roubles-and-rupees-russia-says-no-more-hurdles-in-payments-with-india/amp_articleshow/133715457.cms",
    kind: "reliable",
  },
  kyivPostIndiaRussia: {
    labelKo: "Kyiv Post — 인도-러시아: 바뀌는 관계·687억 달러 교역과 48.8억 달러 수출 (2026-09-01)",
    labelEn: "Kyiv Post — India-Russia: a changing equation; USD 68.7bn trade vs USD 4.88bn exports (1 Sep 2026)",
    url: "https://www.kyivpost.com/analysis/83171",
    kind: "reliable",
  },
  moneycontrolIndiaRupee: {
    labelKo: "Moneycontrol — 인도, 루피 적체 해소 위해 러시아 비관세 장벽 완화 요구 (2026-01-12)",
    labelEn: "Moneycontrol — India asks Russia to ease barriers and drain rupee pile-up (12 Jan 2026)",
    url: "https://www.moneycontrol.com/news/business/india-asks-russia-to-ease-language-rules-remove-dual-barriers-to-boost-exports-and-drain-rupee-pile-up-13768647.html",
    kind: "reliable",
  },
  orfRussiaIndia: {
    labelKo: "ORF — 러시아의 대인도 투자 매핑: 루피-루블 결제와 병목 (2026-03)",
    labelEn: "ORF — Mapping Russian investment in India: rupee-rouble settlement and bottlenecks (Mar 2026)",
    url: "https://www.orfonline.org/public/uploads/posts/pdf/20260323215145.pdf",
    kind: "primary",
  },

  /* 이란 */
  kremlinIranTreaty: {
    labelKo: "TASS — 러시아·이란 대통령, 포괄적 전략동반자 조약 서명 (2025-01-17)",
    labelEn: "TASS — Russian, Iranian presidents sign comprehensive strategic partnership treaty (17 Jan 2025)",
    url: "https://tass.com/politics/1900807",
    kind: "reliable",
  },
  carnegieIranTreaty: {
    labelKo: "Carnegie — 러시아-이란 새 조약이 드러낸 동반자 관계의 한계 (2025-01-21)",
    labelEn: "Carnegie — New Russia-Iran treaty reveals the limits of their partnership (21 Jan 2025)",
    url: "https://carnegieendowment.org/russia-eurasia/politika/2025/01/russia-iran-strategic-agreement",
    kind: "primary",
  },
  inssChinaIran: {
    labelKo: "INSS — 제재와 해상 봉쇄 속 중국-이란 경제 관계 (2026-12-01)",
    labelEn: "INSS — Between sanctions and a naval blockade: China-Iran economic ties (1 Dec 2026)",
    url: "https://www.inss.org.il/publication/china-iran-economy-2026/",
    kind: "primary",
  },
  jinsaIranRearm: {
    labelKo: "JINSA — 이란 재무장을 막으려면 러시아·중국을 압박해야: S-400 요청·Su-35·부품 (2026-11-16)",
    labelEn: "JINSA — To stop Iran's rearmament, confront Russia and China: S-400 request, Su-35s, components (16 Nov 2026)",
    url: "https://jinsa.org/jinsa_report/to-stop-irans-rearmament-trump-must-confront-russia-and-china/",
    kind: "primary",
  },
  stimsonIranWar: {
    labelKo: "Stimson Center — 이란전과 미중 전략 경쟁 (2026-12-08)",
    labelEn: "Stimson Center — The Iran war and US-China strategic competition (8 Dec 2026)",
    url: "https://www.stimson.org/2026/the-iran-war-and-us-china-strategic-competition/",
    kind: "primary",
  },
  kurdistan24Su35: {
    labelKo: "Kurdistan24 — 문서로 드러난 러시아의 이란용 Su-35 16대 생산 (2025-12-07)",
    labelEn: "Kurdistan24 — Documents show Russia building 16 Su-35 jets for Iran (7 Dec 2025)",
    url: "https://www.kurdistan24.net/en/story/879789/documents-show-russia-building-16-su-35-jets-for-iran-deliveries-expected-by-2027",
    kind: "reliable",
  },
  csmonitorIran: {
    labelKo: "Christian Science Monitor — 이스라엘과의 전쟁이 드러낸 이란의 중·러 관계 한계 (2025-06-26)",
    labelEn: "Christian Science Monitor — War with Israel shows Iran the limits of its China, Russia ties (26 Jun 2025)",
    url: "https://www.csmonitor.com/World/Middle-East/2025/0626/china-russia-iran-korea-axis-upheaval",
    kind: "reliable",
  },
} satisfies Record<string, DoubleLedgerSource>;

/** 등록된 모든 출처 — 중복 URL이 없고 모두 실제 접속(HTTP 200 또는 크롤러 정상 수신) 확인된 주소다 */
export const DOUBLE_LEDGER_ALL_SOURCES: readonly DoubleLedgerSource[] = Object.values(S);

export const DOUBLE_LEDGER_COUNTRIES: readonly DoubleLedgerCountry[] = [
  /* ── ① 스윙 · BRICS+ ─────────────────────────────────────────── */
  {
    id: "ind",
    iso: "IND",
    flag: "🇮🇳",
    nameKo: "인도",
    nameEn: "India",
    hubKo: "뉴델리",
    hubEn: "New Delhi",
    lat: 28.6139,
    lng: 77.209,
    group: "swing",
    roleKo: "스윙 · BRICS+ · QUAD",
    roleEn: "Swing · BRICS+ · QUAD",
    tagsKo: ["BRICS 창립 · 2026 의장국", "QUAD", "전략적 자율성", "러시아 원유 · S-400"],
    tagsEn: ["BRICS founding · 2026 chair", "QUAD", "Strategic autonomy", "Russian crude · S-400"],
    summaryKo:
      "BRICS 창립 회원이자 2026년 의장국이고 QUAD 회원이다. 서방 대러 제재에 동참하지 않으면서 러시아산 원유·S-400과 미국산 무기·관세 협상을 동시에 굴린다.",
    summaryEn:
      "A BRICS founding member and 2026 chair that is also a QUAD member. It refuses Western sanctions on Russia while running Russian crude and S-400s alongside US arms and tariff talks.",
    rows: [
      {
        id: "india-un-oil",
        topicKo: "우크라이나 표결 · 공식 입장 vs 러시아산 원유 수입",
        topicEn: "Ukraine votes and official stance vs Russian crude imports",
        wordsKo:
          "2026년 2월 24일 유엔총회의 우크라이나 즉각·완전·무조건 휴전 결의(‘Support for lasting peace in Ukraine’) 표결에서 인도는 기권했다. 찬성 107·반대 12·기권 51이었고 미국·중국·브라질·남아공·UAE도 함께 기권했다. 2026년 9월 3일 키이우를 방문한 자이샨카르 외교장관은 ‘누가 석유를 사고 안 사고로 이 분쟁이 해소되지 않는다’며 러시아산 원유 구매를 옹호하고 대화·외교를 강조했다.",
        wordsEn:
          "On 24 February 2026 India abstained on the UN General Assembly resolution calling for an immediate, full and unconditional ceasefire in Ukraine (‘Support for lasting peace in Ukraine’). The vote was 107 in favour, 12 against and 51 abstentions, with the US, China, Brazil, South Africa and the UAE also abstaining. In Kyiv on 3 September 2026 Foreign Minister Jaishankar defended Russian oil purchases, saying the conflict ‘will not dissolve because somebody is buying or not buying oil’, and called for dialogue and diplomacy.",
        moneyKo:
          "2026년 10월 인도는 러시아산 원유 약 88만 1,000톤을 수입해 전월보다 26.2% 늘렸고, 전체 원유 수입의 36.9%를 차지했다(9월 33.3%). 러시아산 평균 단가는 톤당 784.3달러로 전체 평균 753달러보다 31달러 비쌌고, 10월 러시아산 원유 수입액은 69억 달러로 전년 동월보다 94% 늘었다. CREA는 10월 인도의 러시아산 화석연료 수입을 64억 유로로 집계해 2022년 1월 이후 최대라고 밝혔다(원유 58억 유로, 91%).",
        moneyEn:
          "In October 2026 India imported about 881,000 tonnes of Russian crude, up 26.2% month on month and 36.9% of its total crude imports (33.3% in September). Russian crude averaged USD 784.3 a tonne against USD 753 for all imports, and India's Russian crude bill reached USD 6.9 billion, up 94% year on year. CREA put India's October imports of Russian fossil fuels at EUR 6.4 billion, the highest since January 2022, with crude at EUR 5.8 billion (91%).",
        sources: [S.indiaHinduOilOct, S.indiaHinduBLRecord, S.indiaJaishankarKyiv, S.indiaUNGA, S.creaOct],
      },
      {
        id: "india-shadow-fleet",
        topicKo: "제재 불참 · 가격 상한 밖 구매 vs 그림자 선단 · 제재 유조선 하역",
        topicEn: "No sanctions and purchases outside the price cap vs shadow-fleet and sanctioned tankers",
        wordsKo:
          "인도는 서방의 대러 제재와 G7 원유 가격 상한에 참여하지 않고 가격 상한 밖에서 러시아산 원유를 사들인다. 미국은 2025년 8월 인도산 제품에 25% 상호관세와 러시아산 원유 구매 명목의 25% 관세를 합쳐 50%를 매겼고, 2026년 9월 서명된 그레이엄법은 러시아산 원유 구매국에 최대 100% 관세를 허용했다. 트럼프는 2026년 10월 16일 인도에 대한 이 관세 부과를 ‘국익’을 이유로 보류했다.",
        wordsEn:
          "India does not join Western sanctions on Russia or the G7 crude price cap and buys Russian crude outside the cap. In August 2025 the US stacked a 25% reciprocal tariff and a 25% penalty for Russian oil purchases to 50% on Indian goods; the Graham Act signed in September 2026 enables tariffs of up to 100% on buyers of Russian oil. On 16 October 2026 Trump paused the tariff on India in the ‘national interest’.",
        moneyKo:
          "2026년 2월 3일 Kpler 선박 추적에서 그림자 선단 연계 유조선 4척(Giannis·Nyxora·Tiburon·Seasons I)이 인도 항구에서 제재 대상 원유를 하역 중이었다. 2026년 3월 미국의 30일 면제 뒤 EU·영국 제재 유조선 Indri가 구자라트 시카항에 원유를 하역했고, 3월 23일에는 미국 제재 유조선 Sirius 1이 첸나이에 러시아 원유 78만 배럴을 하역했다. CREA는 2026년 10월 러시아 해상 원유의 60%가 제재 그림자 유조선으로 실렸다고 집계했다.",
        moneyEn:
          "On 3 February 2026 Kpler tracking showed four shadow-fleet-linked tankers (Giannis, Nyxora, Tiburon and Seasons I) unloading sanctioned crude at Indian ports. After a 30-day US waiver in March 2026, the EU- and UK-sanctioned tanker Indri discharged Russian crude at Sikka in Gujarat, and on 23 March the US-sanctioned tanker Sirius 1 discharged 780,000 barrels at Chennai. CREA counted 60% of Russia's seaborne crude in October 2026 as carried by sanctioned shadow tankers.",
        sources: [S.indiaCarnegie, S.indiaHinduOilOct, S.cnbcShadowFleetIndia, S.indiaHinduBLShadow, S.tradewindsSirius, S.creaOct],
      },
      {
        id: "india-arms-payment",
        topicKo: "미국 무기 · QUAD 안보 협력 vs 러시아 무기 · 디르함 결제 · EU 제재 명단",
        topicEn: "US arms and QUAD security vs Russian arms, dirham settlement and EU listings",
        wordsKo:
          "인도는 QUAD 회원이자 미국의 방위 조달 상대다. 2024년 10월 MQ-9B 31기(약 35억 달러)를 계약했고, 2026년 10월에는 미국의 그레이엄법 관세 적용도 보류됐다. 동시에 공식 외교는 어느 진영에도 붙지 않는 ‘전략적 자율성’을 내세운다.",
        wordsEn:
          "India is a QUAD member and a US defence buyer: in October 2024 it signed for 31 MQ-9Bs (about USD 3.5 billion), and in October 2026 Washington held off applying the Graham Act tariff to India. At the same time its official diplomacy stresses ‘strategic autonomy’ without joining either camp.",
        moneyKo:
          "인도는 2018년 러시아와 S-400 5개 대대(54억 3,000만 달러)를 계약했고 4번째 대대가 2026년 5월 도착했으며, 2026년 2월 국방획득위원회는 S-400 미사일 288기 추가 도입 필요성을 승인했다. 결제는 2022년 7월 개설된 RBI 특별 루피 보스트로 계좌(SRVA)보다 UAE 디르함이 실제 원유 거래의 중심이다. EU는 2026년 12월 17일 22차 제재 패키지에서 인도 기업 1곳을 이중용도 수출 제한 명단에 추가했다.",
        moneyEn:
          "India signed with Russia for five S-400 squadrons (USD 5.43 billion) in 2018, received the fourth in May 2026, and in February 2026 its Defence Acquisition Council cleared a need for 288 more S-400 missiles. Settlement runs mainly through UAE dirhams rather than the RBI's Special Rupee Vostro Accounts (SRVA) opened in July 2022. On 17 December 2026 the EU's 22nd sanctions package added one Indian entity to its dual-use export restrictions list.",
        sources: [S.indiaHinduMQ9B, S.indiaHinduS400Deliver, S.indiaHinduS400Extra, S.indiaRBI, S.indiaLivemintDirham, S.consilium22, S.forbesMeEU22],
      },
    ],
    facts: [
      { labelKo: "러시아산 원유 비중", labelEn: "Russian crude share", valueKo: "2026-10 36.9% (9월 33.3%)", valueEn: "36.9% in Oct 2026 (33.3% in Sep)" },
      { labelKo: "러시아산 원유 수입량", labelEn: "Russian crude volume", valueKo: "2026-10 약 88.1만 톤 (전월 +26.2%)", valueEn: "~881,000 t in Oct 2026 (+26.2% m/m)" },
      { labelKo: "러시아산 원유 수입액", labelEn: "Russian crude bill", valueKo: "2026-10 $69억 (전년 동월 +94%)", valueEn: "USD 6.9bn in Oct 2026 (+94% y/y)" },
      { labelKo: "러시아산 화석연료", labelEn: "Russian fossil fuels", valueKo: "2026-10 €64억 (2022-01 이후 최대, CREA)", valueEn: "EUR 6.4bn in Oct 2026 (highest since Jan 2022, CREA)" },
      { labelKo: "유엔 휴전 결의", labelEn: "UN ceasefire vote", valueKo: "2026-02-24 기권 (찬성 107·반대 12·기권 51)", valueEn: "Abstained 24 Feb 2026 (107-12-51)" },
      { labelKo: "그림자 선단 하역", labelEn: "Shadow-fleet discharges", valueKo: "2026-02~03 인도 항구 다수 (Kpler·Lloyd's List)", valueEn: "Multiple Indian ports Feb–Mar 2026 (Kpler, Lloyd's List)" },
      { labelKo: "EU 22차 이중용도 명단", labelEn: "EU 22nd dual-use list", valueKo: "2026-12-17 인도 기업 1곳 포함", valueEn: "One Indian entity listed 17 Dec 2026" },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },

  {
    id: "sau",
    iso: "SAU",
    flag: "🇸🇦",
    nameKo: "사우디아라비아",
    nameEn: "Saudi Arabia",
    hubKo: "리야드",
    hubEn: "Riyadh",
    lat: 24.7136,
    lng: 46.6753,
    group: "swing",
    roleKo: "스윙 · OPEC+ · 미국 안보 파트너",
    roleEn: "Swing · OPEC+ · US security partner",
    tagsKo: ["OPEC+ 러시아 공조", "BRICS 초청국(미확정)", "미국 안보 파트너", "중국 최대 원유 고객"],
    tagsEn: ["OPEC+ with Russia", "BRICS invited (not joined)", "US security partner", "Top oil customer of China"],
    summaryKo:
      "미국 안보 파트너이자 OPEC+의 러시아 공조국. 중국의 최대 원유 공급국이면서 러시아산 석유제품을 사들이고, BRICS 정식 가입은 확정하지 않았다.",
    summaryEn:
      "A US security partner and Russia's OPEC+ partner. It is a top oil supplier to China, buys Russian oil products, and has not finalised BRICS membership.",
    rows: [
      {
        id: "saudi-brics-oil",
        topicKo: "미국 안보 파트너 · BRICS 미확정 vs 중국 · 러시아 실리 사업",
        topicEn: "US security partner, BRICS unresolved vs business with China and Russia",
        wordsKo:
          "사우디는 미국의 주된 안보 파트너이자 미군 주둔국이고 서방의 대러 제재에 동참하지 않는다. 2023년 요하네스버그 정상회담에서 BRICS 가입 초청을 받았지만 정식 가입 여부를 확정하지 않았고, 스스로를 ‘초청국’으로 표현해 왔다.",
        wordsEn:
          "Saudi Arabia is a principal US security partner hosting US forces and does not join Western sanctions on Russia. It was invited to join BRICS at the 2023 Johannesburg summit but has not finalised membership, describing itself as an ‘invited country’.",
        moneyKo:
          "중국은 사우디 원유의 14~25%를 사들이는 최대 고객이다. CREA 집계로 2026년 10월 사우디는 러시아 석유제품 수출의 8%를 사들여 튀르키예(26%)·중국(13%)·브라질(11%)에 이어 4번째 구매국이었다. OPEC+에서는 러시아와 감산·증산을 함께 결정한다.",
        moneyEn:
          "China is Saudi Arabia's biggest oil customer, buying 14–25% of Saudi crude. CREA counted Saudi Arabia as the fourth-largest buyer of Russian oil products in October 2026 at 8%, after Türkiye (26%), China (13%) and Brazil (11%). Inside OPEC+ Riyadh coordinates output cuts and increases with Moscow.",
        sources: [S.quincySaudi, S.orfSaudiBrics, S.creaOct, S.dwDieselBrazil],
      },
      {
        id: "saudi-defence-pacts",
        topicKo: "안보 다각화 · 메카 협약 vs 중국산 무기 · 미국 탄약 의존",
        topicEn: "Security diversification and the Makkah pact vs Chinese arms and US ammunition reliance",
        wordsKo:
          "사우디는 2025년 9월 17일 파키스탄과 공동전략방위협약(한쪽에 대한 공격은 양쪽에 대한 공격)을 맺었고, 2026년 8월 7일 사우디·튀르키예·파키스탄은 메카 공동방위협약(3국 중 한쪽 공격은 전체 공격)을 체결했다. 사우디 정부는 협약이 어떤 나라도 겨냥하지 않는다고 설명했다.",
        wordsEn:
          "On 17 September 2025 Saudi Arabia signed a joint strategic defence agreement with Pakistan (an attack on one is an attack on both), and on 7 August 2026 Saudi Arabia, Türkiye and Pakistan signed the Makkah Joint Defence Agreement (an attack on any one is an attack on all three). Riyadh said the pact targets no country.",
        moneyKo:
          "안보 보험을 늘리면서도 미국 무기와 주둔에 계속 기대고, 동시에 중국 무기도 들여온다. 중국은 사우디와 UAE에 Wing Loong 무인기를 공급했다. 이란전 중 미국의 탄약 공급이 빠듯해진 뒤 걸프 국가들은 드론·탄도미사일·방공 등 비대칭 전력의 공급처를 다변화하고 있다.",
        moneyEn:
          "While layering insurance, Riyadh still relies on US arms and basing and also buys Chinese kit: China has supplied Wing Loong UAVs to Saudi Arabia and the UAE. After US ammunition supplies came under strain during the Iran war, Gulf states have been diversifying suppliers for asymmetric capabilities such as drones, ballistic missiles and air defence.",
        sources: [S.uqnSaudiPakistan, S.bbcMakkah, S.aaMakkah, S.orfGulfDec],
      },
      {
        id: "saudi-opec-output",
        topicKo: "OPEC+ 공조 · 원유 최대 수출국 vs 생산 10% 감소 · 쿼터 결정 연기",
        topicEn: "OPEC+ alignment and top exporter status vs a 10% output cut and deferred quotas",
        wordsKo:
          "사우디는 OPEC+에서 러시아와 공급 정책을 조율하는 산유국이다. 2026년 11월 사우디는 10월 1,056만 배럴/일에서 930만 배럴/일로 생산을 10% 넘게 줄였고, OPEC+는 수출 위협이 풀릴 때까지 쿼터 결정을 2027년 6월 회의로 넘겼다.",
        wordsEn:
          "Saudi Arabia coordinates supply policy with Russia inside OPEC+. In November 2026 its output fell more than 10% from 10.56 mb/d in October to 9.30 mb/d, and OPEC+ deferred quota decisions to its June 2027 meeting until export threats ease.",
        moneyKo:
          "사우디의 원유 생산은 2025년 930만 배럴/일로 세계 2위, 유효 생산능력은 1,160만 배럴/일이다. 동서 송유관은 700만 배럴/일을 홍해 얀부로 보낼 수 있고 이 가운데 500만 배럴/일이 수출용이라 호르무즈 밖 우회 능력이 크다. 그러나 2026년 7월 이후 홍해 공격이 커지면서 우회로까지 위협받는다.",
        moneyEn:
          "Saudi Arabia produced 9.3 mb/d in 2025, second only to the US, with 11.6 mb/d of effective capacity. Its 7 mb/d East-West pipeline reaches Yanbu on the Red Sea with 5 mb/d available for exports, giving it a large bypass around Hormuz. But attacks in the Red Sea have grown since July 2026, threatening that bypass too.",
        sources: [S.alMonitorSaudiOutput, S.orfSaudiBrics],
      },
    ],
    facts: [
      { labelKo: "원유 생산", labelEn: "Crude output", valueKo: "2026-11 930만 b/d (10월 1,056만 b/d, −10%↑) · 유효 능력 1,160만 b/d", valueEn: "9.30 mb/d in Nov 2026 (from 10.56 mb/d, −10%+) · 11.6 mb/d capacity" },
      { labelKo: "러시아 석유제품 수입", labelEn: "Russian oil-product imports", valueKo: "2026-10 세계 4위 8% (CREA)", valueEn: "4th largest, 8% in Oct 2026 (CREA)" },
      { labelKo: "중국 원유 판매", labelEn: "Crude sales to China", valueKo: "사우디 원유의 14~25% (Quincy, 2026-02)", valueEn: "14–25% of Saudi crude (Quincy, Feb 2026)" },
      { labelKo: "메카 3국 방위협약", labelEn: "Makkah defence pact", valueKo: "2026-08-07 사우디·튀르키예·파키스탄", valueEn: "7 Aug 2026: Saudi Arabia, Türkiye, Pakistan" },
      { labelKo: "사우디-파키스탄 협약", labelEn: "Saudi–Pakistan pact", valueKo: "2025-09-17 공동전략방위협약", valueEn: "17 Sep 2025 joint strategic defence agreement" },
      { labelKo: "BRICS", labelEn: "BRICS", valueKo: "2023 초청 · 정식 가입 미확정", valueEn: "Invited 2023 · membership not finalised" },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },

  {
    id: "are",
    iso: "ARE",
    flag: "🇦🇪",
    nameKo: "아랍에미리트",
    nameEn: "United Arab Emirates",
    hubKo: "아부다비",
    hubEn: "Abu Dhabi",
    lat: 24.4539,
    lng: 54.3773,
    group: "swing",
    roleKo: "스윙 · BRICS · OPEC 탈퇴(2026-05)",
    roleEn: "Swing · BRICS · left OPEC (May 2026)",
    tagsKo: ["BRICS 회원(2024-01)", "미국 안보 파트너", "OPEC 탈퇴(2026-05)", "두바이 · 후지아이라 중개 허브"],
    tagsEn: ["BRICS member (Jan 2024)", "US security partner", "Left OPEC (May 2026)", "Dubai · Fujairah trading hub"],
    summaryKo:
      "BRICS 회원이면서 미국 안보 파트너. 두바이·후지아이라가 러시아 자금·원유 중개 허브로 지목되고 EU 22차 제재에 UAE 기업 3곳이 올랐다. 2026년 4월 OPEC을 일방 탈퇴했다.",
    summaryEn:
      "A BRICS member that remains a US security partner. Dubai and Fujairah are named as a hub for Russian money and oil intermediation, and three UAE entities were listed in the EU's 22nd package. It quit OPEC unilaterally in April 2026.",
    rows: [
      {
        id: "uae-base-hub",
        topicKo: "미국 안보 파트너 · BRICS 회원 vs 두바이 · 후지아이라 러시아 우회 허브",
        topicEn: "US security partner and BRICS member vs Dubai and Fujairah as a Russia workaround hub",
        wordsKo:
          "UAE는 2024년 1월 BRICS 정식 회원(신개발은행은 2021년 10월 가입)이면서 미국의 안보 파트너다. 미군은 알다프라 공군기지 등에 주둔하고, UAE는 서방의 대러 제재에 참여하지 않았다.",
        wordsEn:
          "The UAE became a full BRICS member in January 2024 (and joined its New Development Bank in October 2021) while keeping its US security partnership. US forces are based at Al Dhafra and elsewhere, and the UAE did not join Western sanctions on Russia.",
        moneyKo:
          "미국 재무부는 두바이를 대러 제재 우회의 핵심 허브로 분류해 왔고, 후지아이라 해안에서 그림자 선단 유조선이 활동했다. 2026년 12월 17일 EU 22차 제재는 이중용도 수출 제한 명단 19개 중 UAE 기업 3곳을 추가하고, 그림자 선단 조력자 12곳(러시아·코모로·칠레·UAE)의 자산을 동결했으며 제재 선박을 735척으로 늘렸다.",
        moneyEn:
          "The US Treasury has classified Dubai as a key hub for circumventing sanctions on Russia, and shadow-fleet tankers operate off Fujairah. On 17 December 2026 the EU's 22nd package added three UAE entities among 19 on its dual-use list, froze the assets of 12 shadow-fleet enablers (in Russia, Comoros, Chile and the UAE) and raised the number of listed vessels to 735.",
        sources: [S.uaeWamBrics, S.uaeMofaBrics, S.alhurraShadow, S.forbesMeEU22, S.consilium22, S.irishDete22],
      },
      {
        id: "uae-traders",
        topicKo: "공식 중립 · 제재 불참 vs UAE 등록 중개업체의 러시아 원유 재판매",
        topicEn: "Official neutrality and no sanctions vs UAE-registered traders reselling Russian crude",
        wordsKo:
          "UAE는 서방 제재에 동참하지 않고 두바이·아부다비를 국제 금융·물류 허브로 유지한다. UAE 측은 후지아이라가 글로벌 벙커링 기지(2024년 750만 톤)이자 저장 허브이며, 특정 유조선의 거래를 항구가 책임지는 것은 아니라고 말한다.",
        wordsEn:
          "The UAE does not join Western sanctions and keeps Dubai and Abu Dhabi as global finance and logistics hubs. UAE officials say Fujairah is a global bunkering (7.5 million tonnes in 2024) and storage hub, and that the port is not responsible for the operations of particular tankers.",
        moneyKo:
          "Crimea 재통합협회 분석에서 UAE 등록 중개업체 Grewale Hub FZE는 2025년 2월~2026년 1월 Urals 원유 594만 배럴을 재판매했고, Gulf Coast Commodities DMCC·Alghaf Marine DMCC·Tyndale Solutions FZE·Vistula Delta Global FZE 등도 러시아 원유 중개에 등장했다.",
        moneyEn:
          "An analysis by the Association of Reintegration of Crimea found the UAE-registered intermediary Grewale Hub FZE resold 5.94 million barrels of Urals crude between February 2025 and January 2026, with Gulf Coast Commodities DMCC, Alghaf Marine DMCC, Tyndale Solutions FZE and Vistula Delta Global FZE also appearing as intermediaries for Russian crude.",
        sources: [S.alhurraShadow, S.arcrimeaUaeTraders],
      },
      {
        id: "uae-opec-china",
        topicKo: "OPEC 공조 vs 쿼터 밖 생산능력 · 일방 탈퇴 · 중국과 24개 협약",
        topicEn: "OPEC alignment vs unconstrained capacity, exit, and 24 deals with China",
        wordsKo:
          "UAE는 OPEC 회원으로 쿼터를 따랐다. 2026년 4월 28일 OPEC 탈퇴를 전격 발표해 5월 1일 발효했고, 호르무즈 봉쇄 때 국가 이익을 우선하겠다는 이유였다. 생산능력(약 485만 배럴/일)이 쿼터(약 350만 배럴/일)보다 훨씬 큰 구조가 오래 불만이었다.",
        wordsEn:
          "The UAE was an OPEC member under quota. On 28 April 2026 it abruptly announced it would leave OPEC, effective 1 May, citing national interest amid the Hormuz disruption. Its capacity (~4.85 mb/d) far exceeding its quota (~3.5 mb/d) was a long-standing grievance.",
        moneyKo:
          "탈퇴 뒤 쿼터 없이 생산능력을 쓴다. 2026년 3~5월 호르무즈 봉쇄로 UAE 원유·콘덴세이트 생산은 초기 400만 배럴/일에서 평균 240만 배럴/일로 떨어졌고, 후지아이라 우회로(ADCOP 180만 배럴/일)가 전체 수출을 다 받지 못했다. 같은 해 4월 아부다비 왕세자는 중국을 방문해 청정에너지 중심 24개 무역·투자 협약을 맺었고, 중국은 UAE에 Wing Loong 무인기와 L-15 항공기를 공급했다.",
        moneyEn:
          "Since leaving OPEC it can produce without a quota. During the Hormuz closure in March–May 2026 UAE crude and condensate output fell from 4.0 mb/d to an average of 2.4 mb/d, showing the Fujairah bypass (ADCOP, 1.8 mb/d) could not carry all exports. In April 2026 the Abu Dhabi Crown Prince visited China and signed 24 trade and investment deals focused on clean energy, and China has supplied the UAE with Wing Loong UAVs and L-15 aircraft.",
        sources: [S.meiUaeOpec, S.kplerUaeOpec, S.orfGulfDec],
      },
    ],
    facts: [
      { labelKo: "BRICS", labelEn: "BRICS", valueKo: "2024-01-01 정식 가입 · NDB 2021-10", valueEn: "Full member 1 Jan 2024 · NDB Oct 2021" },
      { labelKo: "OPEC 탈퇴", labelEn: "OPEC exit", valueKo: "2026-04-28 발표 · 05-01 발효", valueEn: "Announced 28 Apr 2026 · effective 1 May" },
      { labelKo: "생산능력 · 쿼터", labelEn: "Capacity vs quota", valueKo: "약 485만 b/d vs 약 350만 b/d", valueEn: "~4.85 mb/d vs ~3.5 mb/d" },
      { labelKo: "호르무즈 봉쇄 타격", labelEn: "Hormuz closure hit", valueKo: "2026-03~05 원유+콘덴세이트 평균 240만 b/d (초기 400만)", valueEn: "Mar–May 2026 crude+condensate avg 2.4 mb/d (from 4.0)" },
      { labelKo: "EU 22차 제재", labelEn: "EU 22nd package", valueKo: "UAE 기업 3곳 · 조력자 자산동결 · 선박 735척", valueEn: "3 UAE entities · enabler freezes · 735 vessels listed" },
      { labelKo: "후지아이라 벙커링", labelEn: "Fujairah bunkering", valueKo: "2024년 750만 톤", valueEn: "7.5 million tonnes in 2024" },
      { labelKo: "대중 협약", labelEn: "Deals with China", valueKo: "2026-04 아부다비 왕세자 방중 24건", valueEn: "24 deals during April 2026 Abu Dhabi visit" },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },

  {
    id: "tur",
    iso: "TUR",
    flag: "🇹🇷",
    nameKo: "튀르키예",
    nameEn: "Türkiye",
    hubKo: "앙카라",
    hubEn: "Ankara",
    lat: 39.9334,
    lng: 32.8597,
    group: "swing",
    roleKo: "스윙 · NATO 회원(1952)",
    roleEn: "Swing · NATO member (1952)",
    tagsKo: ["NATO 회원(1952)", "몽트뢰 해협 통제", "대러 제재 미참여", "러시아 가스 2029년까지"],
    tagsEn: ["NATO member (1952)", "Montreux straits control", "No Russia sanctions", "Russian gas locked to 2029"],
    summaryKo:
      "NATO 회원이면서 대러 제재에 동참하지 않고 러시아 가스를 2029년까지 잠갔다. S-400 때문에 F-35에서 밀려난 뒤 복귀를 위해 S-400 제3국 이전을 러시아와 협의한다.",
    summaryEn:
      "A NATO member that refuses sanctions on Russia and has locked in Russian gas to 2029. Expelled from the F-35 programme over the S-400, it is now negotiating with Moscow to transfer the S-400 to a third country.",
    rows: [
      {
        id: "turkey-nato-gas",
        topicKo: "NATO 회원 · 우크라이나 무인기 지원 vs 러시아 가스 2029년까지 연장",
        topicEn: "NATO membership and drones for Ukraine vs Russian gas extended to 2029",
        wordsKo:
          "튀르키예는 1952년부터 NATO 회원국이다. 2022년 러시아의 우크라이나 침공 뒤 우크라이나에 무인기를 지원하면서도 서방의 대러 제재에는 동참하지 않고 러시아와 교역을 늘렸다.",
        wordsEn:
          "Türkiye has been a NATO member since 1952. After Russia's 2022 invasion it armed Ukraine with drones yet refused Western sanctions on Russia and expanded trade with Moscow.",
        moneyKo:
          "2026년 11월 27일 Gazprom과 BOTAŞ는 러시아 가스 공급 계약을 3년 연장해 연 217억 5,000만 ㎥(약 21.75 bcm), 3년간 약 650억 ㎥를 2029년까지 공급받기로 했다. 2025년 러시아는 튀르키예에 파이프라인 가스 211억 6,000만 ㎥를 보내 EU 전체보다 많았고, 2027년 1월 1일부터 Novatek의 LNG도 들어온다. 다만 러시아산 비중은 2026년 8월 26.1%로 내려갔다(EMRA).",
        moneyEn:
          "On 27 November 2026 Gazprom and BOTAŞ extended their gas contracts by three years — about 21.75 bcm a year, or some 65 bcm through 2029. In 2025 Russia piped 21.16 bcm to Türkiye, more than to all of the EU, and Novatek LNG deliveries start on 1 January 2027. Still, Russia's share of Turkish gas imports fell to 26.1% in August 2026 (EMRA).",
        sources: [S.intelliTurkGas, S.euronewsTurkGas, S.meiTurkeyFP, S.faTurkey],
      },
      {
        id: "turkey-s400-f35",
        topicKo: "S-400 · CAATSA · F-35 제외 vs F-35 복귀 위한 S-400 제3국 이전 협의",
        topicEn: "S-400, CAATSA and F-35 expulsion vs negotiating a third-country S-400 transfer to return",
        wordsKo:
          "튀르키예는 2017년 러시아 S-400을 계약해 2019년 인도받았고, 2019년 F-35 프로그램에서 제외되고 2020년 미국 CAATSA 제재를 받았다. 2026년 12월 G20 마이애미 회의 뒤 트럼프는 S-400 문제가 해결됐다고 말했고, 에르도안은 인도네시아를 후보로 제3국 판매를 위해 러시아와 협의 중이라고 확인했다.",
        wordsEn:
          "Türkiye bought Russia's S-400 in 2017 and received it in 2019, prompting its 2019 expulsion from the F-35 programme and US CAATSA sanctions in 2020. After the G20 meeting in Miami in December 2026 Trump said the S-400 dispute was resolved, and Erdoğan confirmed talks with Russia on a third-country sale, naming Indonesia as a possible buyer.",
        moneyKo:
          "방산은 양다리다. 튀르키예는 F-35와 F-16 40대 도입을 추진하면서 영국과 유로파이터 20대(107억 달러)를 계약했고, 바이카르 드론을 우크라이나에 팔면서 방산 수출을 늘렸다. 동시에 EU 22차 제재(2026-12-17)는 이중용도 수출 제한 명단 19개 중 튀르키예 기업 8곳을 추가했다. CREA 집계로 2026년 10월 튀르키예는 러시아 석유제품 수출의 26%를 사들여 최대 구매국이었다.",
        moneyEn:
          "Defence is a two-way business. Türkiye seeks F-35s and 40 F-16s while contracting 20 Eurofighters from the UK (USD 10.7 billion) and selling Baykar drones to Ukraine. At the same time the EU's 22nd package (17 December 2026) added eight Turkish entities among 19 on its dual-use list. CREA counted Türkiye as the largest buyer of Russian oil products in October 2026 at 26%.",
        sources: [S.alMonitorTurkeyF35, S.ekathTurkeyS400, S.forbesMeEU22, S.consilium22, S.creaOct],
      },
      {
        id: "turkey-brics-montreux",
        topicKo: "BRICS 신청 · EU 가입 정체 vs NATO 밖 별도 동맹 · 몽트뢰 해협 지렛대",
        topicEn: "BRICS application and stalled EU bid vs a separate pact and the Montreux lever",
        wordsKo:
          "튀르키예는 2024년 BRICS 가입을 신청해 카잔 정상회담에 손님으로 참석했고 파트너 지위를 제안받았지만 공식 BRICS 파트너 10개국 명단에는 없다. EU 가입 협상은 오래 멈춰 있다. 2026년 8월 7일에는 사우디·파키스탄과 메카 공동방위협약을 맺어 NATO 밖에 별도 안보 묶음을 만들었다.",
        wordsEn:
          "Türkiye applied to join BRICS in 2024 and attended the Kazan summit as a guest; it was offered partner status but is not on the official list of ten BRICS partner countries. Its EU accession talks have long been frozen. On 7 August 2026 it joined Saudi Arabia and Pakistan in the Makkah Joint Defence Agreement, adding a security grouping outside NATO.",
        moneyKo:
          "몽트뢰 협약(1936)으로 보스포루스·다르다넬스 통항을 규제해 흑해 전함 통항을 막고, 터키 해협을 지나는 석유는 2025년 상반기 370만 배럴/일(세계 해상 석유의 약 5%)이다. 러시아 가스·S-400·아쿠유 원전은 에너지·외교 지렛대이고 우크라이나에는 무인기를 파는 양다리 구조다.",
        moneyEn:
          "The 1936 Montreux Convention lets Türkiye regulate transit through the Bosporus and Dardanelles, and 3.7 mb/d of oil passed the Turkish Straits in 1H25 (about 5% of seaborne oil). Russian gas, the S-400 and the Rosatom-built Akkuyu plant are energy and diplomatic levers, while drones go to Ukraine — a two-way structure.",
        sources: [S.aaMakkah, S.bbcMakkah, S.meiTurkeyFP, S.ekathTurkeyS400],
      },
    ],
    facts: [
      { labelKo: "러시아 가스 계약", labelEn: "Russian gas contract", valueKo: "2026-11-27 3년 연장 · 연 21.75 bcm · 2029년까지", valueEn: "3-year extension on 27 Nov 2026 · 21.75 bcm/yr · to 2029" },
      { labelKo: "2025 러시아 파이프 가스", labelEn: "Russian pipeline gas 2025", valueKo: "21.16 bcm (EU 전체보다 많음)", valueEn: "21.16 bcm (more than the whole EU)" },
      { labelKo: "러시아산 가스 비중", labelEn: "Russian gas share", valueKo: "2026-08 26.1% (EMRA)", valueEn: "26.1% in Aug 2026 (EMRA)" },
      { labelKo: "러시아 석유제품 구매", labelEn: "Russian oil-product buyer", valueKo: "2026-10 세계 1위 26% (CREA)", valueEn: "World's largest, 26% in Oct 2026 (CREA)" },
      { labelKo: "EU 22차 이중용도 명단", labelEn: "EU 22nd dual-use list", valueKo: "2026-12-17 튀르키예 기업 8곳", valueEn: "Eight Turkish entities listed 17 Dec 2026" },
      { labelKo: "S-400 · F-35", labelEn: "S-400 · F-35", valueKo: "2017 계약 · 2019 인도 · F-35 제외 · 2020 CAATSA · 2026-12 제3국 협의", valueEn: "2017 deal · 2019 delivery · F-35 expulsion · 2020 CAATSA · Dec 2026 transfer talks" },
      { labelKo: "메카 3국 방위협약", labelEn: "Makkah pact", valueKo: "2026-08-07 사우디·튀르키예·파키스탄", valueEn: "7 Aug 2026: Saudi Arabia, Türkiye, Pakistan" },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },

  {
    id: "bra",
    iso: "BRA",
    flag: "🇧🇷",
    nameKo: "브라질",
    nameEn: "Brazil",
    hubKo: "브라질리아",
    hubEn: "Brasília",
    lat: -15.7939,
    lng: -47.8828,
    group: "swing",
    roleKo: "스윙 · BRICS 창립 · 2025 의장국",
    roleEn: "Swing · BRICS founding · 2025 chair",
    tagsKo: ["BRICS 창립 · 2025 의장국", "대러 제재 미참여", "미국 301조 25% 관세", "러시아 디젤 의존"],
    tagsEn: ["BRICS founding · 2025 chair", "No Russia sanctions", "US Section 301 25% tariff", "Russian diesel reliance"],
    summaryKo:
      "BRICS 창립 회원이자 2025년 의장국. 서방 제재에 동참하지 않고 우크라이나 휴전 결의에 기권했으며, 미국이 면제한 러시아 디젤을 사들이고 중국·미국 사이에서 교역을 재편한다.",
    summaryEn:
      "A BRICS founding member and 2025 chair. It refuses Western sanctions, abstained on the Ukraine ceasefire resolution, buys Russian diesel under a US waiver, and reshuffles trade between China and the US.",
    rows: [
      {
        id: "brazil-un-diesel",
        topicKo: "휴전 결의 기권 · 평화 중재 vs 미국 면제 러시아 디젤 입항",
        topicEn: "Ceasefire abstention and peace broker role vs Russian diesel arriving under a US waiver",
        wordsKo:
          "2026년 2월 24일 유엔총회 우크라이나 즉각 휴전 결의 표결에서 브라질은 인도·중국·남아공·UAE·미국과 함께 기권했다. 브라질은 서방의 대러 제재에 동참하지 않고 ‘평화 중재자’를 자처한다.",
        wordsEn:
          "On 24 February 2026 Brazil abstained on the UN General Assembly vote for an immediate Ukraine ceasefire, alongside India, China, South Africa, the UAE and the US. Brazil refuses Western sanctions on Russia and casts itself as a peace broker.",
        moneyKo:
          "2026년 11월 브라질은 러시아산 디젤 23만 1,800㎥를 수입해 10월(10만 600㎥)보다 130% 늘렸다. 11월 디젤 수입의 14.7%였고, 미국과 러시아를 합치면 전체의 93.7%다. 2026년 12월 미국 해안에서 3주 동안 대기하던 러시아 디젤 유조선 Agioi Fanendes가 파라나과항 하역을 예정했고, DW는 11월 러시아 디젤 수입액을 3억 3,100만 달러(전년 동월 +135%)로 집계했다.",
        moneyEn:
          "In November 2026 Brazil imported 231,800 m³ of Russian diesel, up 130% from 100,600 m³ in October — 14.7% of November diesel imports, with the US and Russia together at 93.7%. In December 2026 the tanker Agioi Fanendes, carrying Russian diesel after three weeks off the US coast, was due to discharge at Paranaguá. DW put November Russian diesel imports at USD 331 million (+135% y/y).",
        sources: [S.indiaUNGA, S.brasilPostosDiesel, S.datamarDiesel, S.dwDieselBrazil, S.moneycontrolDiesel],
      },
      {
        id: "brazil-tariff-china",
        topicKo: "미국 관세 압박 vs 중국 최대 교역국 · 러시아 비료 의존",
        topicEn: "US tariff pressure vs China as top trade partner and reliance on Russian fertiliser",
        wordsKo:
          "브라질은 미국과 무역 갈등을 겪었다. 2025년 미국이 최대 50% 관세를 매겼고, 2026년 2월 연방대법원이 40% 관세를 무효화했으며, 2026년 7월 22일부터 무역대표부(USTR) 301조에 따른 25% 관세가 시행됐다(소고기·오렌지주스·항공기·에너지는 제외).",
        wordsEn:
          "Brazil's trade ties with the US worsened: Washington imposed tariffs of up to 50% in 2025, the Supreme Court struck down a 40% tariff in February 2026, and a 25% Section 301 tariff took effect on 22 July 2026 (beef, orange juice, aircraft and energy excluded).",
        moneyKo:
          "대신 중국 쪽 거래가 커졌다. 2026년 1분기 중국이 브라질 교역의 28%(+8%)를 차지했고 브라질의 중국 수출은 21% 늘었다(석유 +123%). 비료는 러시아 33%(7억 달러)와 캐나다 62%(3억 8,000만 달러)에 기대고, UAE산 디젤 수입은 2025년 7,400만 달러에서 2026년 2억 9,900만 달러로 305% 늘었다.",
        moneyEn:
          "Trade with China expanded instead: in Q1 2026 China took 28% of Brazil's trade (+8%) and Brazil's exports to China rose 21% (oil +123%). Fertiliser imports rely on Russia at 33% (USD 700 million) and Canada at 62% (USD 380 million), while diesel imports from the UAE jumped 305% from USD 74 million in 2025 to USD 299 million in 2026.",
        sources: [S.rioTimesBrazil, S.cebriTrade],
      },
      {
        id: "brazil-diesel-dependence",
        topicKo: "BRICS 창립 · OPEC+ 협력헌장 vs 러시아 디젤 의존",
        topicEn: "BRICS founding and OPEC+ charter vs dependence on Russian diesel",
        wordsKo:
          "브라질은 BRICS 창립 회원이자 2025년 의장국이고, OPEC+에는 쿼터 없는 협력헌장(CoC)으로만 참여한다. 2026년 의장국은 인도다.",
        wordsEn:
          "Brazil is a BRICS founding member and chaired the group in 2025, and joins OPEC+ only through its quota-free Charter of Cooperation. India chairs BRICS in 2026.",
        moneyKo:
          "러시아 디젤은 브라질 디젤 수입의 절반을 넘는다(2024년 53.4%). 2026년 7월 이란전으로 호르무즈가 막히자 미국이 디젤 공급 면제(일반면허 135호, 2026-10-09)를 내줬고, 브라질은 제재 밖에서 러시아 디젤을 계속 들여온다.",
        moneyEn:
          "Russian diesel accounts for more than half of Brazil's diesel imports (53.4% in 2024). After the Iran war closed Hormuz in July 2026, Washington issued a diesel supply waiver (General License 135, 9 October 2026), and Brazil keeps importing Russian diesel outside sanctions.",
        sources: [S.moneycontrolDiesel, S.dwDieselBrazil, S.brasilPostosDiesel],
      },
    ],
    facts: [
      { labelKo: "유엔 휴전 결의", labelEn: "UN ceasefire vote", valueKo: "2026-02-24 기권 (미국·중국·인도 등과 함께)", valueEn: "Abstained 24 Feb 2026 (with the US, China, India and others)" },
      { labelKo: "러시아산 디젤", labelEn: "Russian diesel", valueKo: "2026-11 23만 1,800㎥ (전월 +130%, 14.7%) · $3.31억 (+135%)", valueEn: "231,800 m³ in Nov 2026 (+130% m/m, 14.7%) · USD 331m (+135%)" },
      { labelKo: "디젤 수입 집중도", labelEn: "Diesel import concentration", valueKo: "2026-11 미국+러시아 93.7%", valueEn: "US + Russia 93.7% in Nov 2026" },
      { labelKo: "미국 관세", labelEn: "US tariffs", valueKo: "2025 최대 50% → 2026-02 40% 무효 → 2026-07-22 301조 25%", valueEn: "Up to 50% in 2025 → 40% struck down Feb 2026 → 25% Section 301 from 22 Jul 2026" },
      { labelKo: "중국 교역 비중", labelEn: "China trade share", valueKo: "2026 1분기 28% (+8%) · 대중 수출 +21%", valueEn: "28% of trade in Q1 2026 (+8%) · exports to China +21%" },
      { labelKo: "비료 의존", labelEn: "Fertiliser reliance", valueKo: "2026 1분기 러시아 33% ($7억) · 캐나다 62%", valueEn: "Q1 2026: Russia 33% (USD 700m) · Canada 62%" },
      { labelKo: "BRICS", labelEn: "BRICS", valueKo: "창립 회원 · 2025 의장국 · 2026 의장국 인도", valueEn: "Founding member · 2025 chair · 2026 chair India" },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },

  /* ── ② 서방 · 동맹권 ─────────────────────────────────────────── */
  {
    id: "hun",
    iso: "HUN",
    flag: "🇭🇺",
    nameKo: "헝가리",
    nameEn: "Hungary",
    hubKo: "부다페스트",
    hubEn: "Budapest",
    lat: 47.4979,
    lng: 19.0402,
    group: "allied",
    roleKo: "서방 · 동맹권 · EU·NATO",
    roleEn: "West · Allies · EU and NATO",
    tagsKo: ["EU·NATO 회원", "드루즈바 원유 예외", "2026-04 정권 교체", "중국 배터리·전기차 공장"],
    tagsEn: ["EU and NATO member", "Druzhba oil exemption", "Government change Apr 2026", "Chinese battery and EV plants"],
    summaryKo:
      "EU·NATO 회원국이면서 드루즈바 파이프라인으로 러시아 원유를 계속 들여온다. 2026년 4월 정권 교체 뒤 새 정부는 EU 대러 제재에 복귀했지만 에너지 계약과 중국 배터리·전기차 공장은 남아 있다.",
    summaryEn:
      "An EU and NATO member that keeps taking Russian crude through the Druzhba pipeline. After the April 2026 government change the new cabinet returned to EU sanctions on Russia, but the energy contracts and Chinese battery and EV plants remain.",
    rows: [
      {
        id: "hungary-veto-druzhba",
        topicKo: "오르반 정부의 EU 제재 · 대출 거부권 vs 드루즈바 원유 복구 조건",
        topicEn: "The Orbán government's veto on EU sanctions and the loan vs conditioning on Druzhba crude",
        wordsKo:
          "2026년 2월 22일 헝가리 외교장관은 우크라이나가 드루즈바 송유관을 복구하지 않는다며 EU 20차 대러 제재를 막겠다고 했고, 헝가리는 2월 23일 외교장관 회의에서 제재안을 좌초시켰다. 오르반 총리는 드루즈바 원유가 도착할 때까지 우크라이나 지원용 900억 유로 대출 거부권도 유지했다.",
        wordsEn:
          "On 22 February 2026 Hungary's foreign minister said Budapest would block the EU's 20th sanctions package until Ukraine restored the Druzhba pipeline, and the package failed at the 23 February foreign ministers' meeting. Orbán also kept his veto on the EUR 90 billion loan for Ukraine until Druzhba oil arrived.",
        moneyKo:
          "드루즈바는 헝가리와 슬로바키아 정유소에 러시아 원유를 공급하는 파이프라인이고, 두 나라는 EU의 정제석유 수입 제재 예외를 받는다. 2025년 기준 러시아산이 헝가리 에너지 수입의 92%였다. 2026년 4월 23일 송유관이 재개되자 헝가리는 대출 거부권을 풀었다.",
        moneyEn:
          "Druzhba supplies Russian crude to refineries in Hungary and Slovakia, both of which hold exemptions from EU sanctions on refined oil imports; Russian oil made up 92% of Hungary's energy imports in 2025. When flows resumed on 23 April 2026, Hungary lifted its veto on the loan.",
        sources: [S.politicoHungaryVeto, S.politicoDruzhbaLoan],
      },
      {
        id: "hungary-new-govt-oil",
        topicKo: "2026년 4월 정권 교체 뒤 제재 복귀 vs 러시아 원유 의존 지속",
        topicEn: "Returning to sanctions after the April 2026 change vs continued Russian crude reliance",
        wordsKo:
          "2026년 4월 선거로 출범한 페터 머저르 정부의 아니터 오르반 외교장관은 20·21차 대러 제재에 동참했고, 이전 정부가 막았던 유럽평화기금 거부권을 해제해 66억 유로를 풀었으며 러시아 외교관 10명을 추방했다. 헝가리는 2026년 12월 17일 22차 제재도 지지했다.",
        wordsEn:
          "The foreign minister of Péter Magyar's government, which took office after the April 2026 election, joined the 20th and 21st sanctions packages, lifted the previous government's veto on the European Peace Facility (releasing EUR 6.6 billion) and expelled 10 Russian diplomats. Hungary also backed the 22nd package on 17 December 2026.",
        moneyKo:
          "그러나 드루즈바 원유는 계속 흐른다. 2026년 12월 3일 헝가리 경제·에너지 장관은 드루즈바와 크로아티아 아드리아 파이프라인 두 경로로 원유를 공급받는다고 말했다. Fitch는 MOL이 러시아 원유 의존도가 높고 2027년 이후 드루즈바 제한을 예상한다고 적었다. Eurostat 기반 집계로 2026년 1~9월 헝가리 원유 수입의 74.6%가 러시아산(2024년 86.7%, 2025년 89.5%)이고, MOL의 미국 제재 면제는 2026년 11월 17일 2027년 3월 19일까지 연장됐다.",
        moneyEn:
          "Yet Druzhba crude keeps flowing. On 3 December 2026 Hungary's economy and energy minister said the country is supplied via both Druzhba and Croatia's Adria pipeline. Fitch notes MOL's high reliance on Russian crude and expects Druzhba limits after 2027. Eurostat-based data show 74.6% of Hungary's crude imports were Russian in January–September 2026 (86.7% in 2024, 89.5% in 2025), and MOL's US sanctions waiver was extended on 17 November 2026 to 19 March 2027.",
        sources: [S.ekathHungaryFM, S.tassHungaryOil, S.fitchMol, S.fueloriginHungary, S.consilium22],
      },
      {
        id: "hungary-china-plants",
        topicKo: "새 정부의 대중 규제 강화 vs CATL · BYD 공장 가동",
        topicEn: "The new government tightens China rules vs CATL and BYD plants running",
        wordsKo:
          "새 정부는 중국 배터리·전기차 공장의 환경·노동 기준을 강화하고 오르반 시절의 지원 계약을 재검토하겠다고 밝혔다. 이전 정부는 중국 전기차에 대한 EU 관세를 피하려는 BYD의 헝가리 공장에 공개되지 않은 지원을 약속했다.",
        wordsEn:
          "The new government says it will tighten environmental and labour standards for Chinese battery and EV plants and review support contracts from the Orbán era. The previous government promised undisclosed support to BYD's Hungarian plant, which China's automaker chose to escape EU tariffs on Chinese EVs.",
        moneyKo:
          "CATL은 데브레첸에 73억 4,000만 유로 규모의 배터리 공장을 지어 2026년 9월 22일 첫 2개 라인 시험 생산을 시작했고, 최종 100 GWh 규모로 중국 밖 최대 생산기지가 될 예정이다. BYD는 세게드에 약 50억 유로 규모의 첫 유럽 승용차 공장을 두고 2026년 1월 시험 생산에 들어갔으며 양산은 2026년 4분기로 1년 미뤄졌다.",
        moneyEn:
          "CATL's EUR 7.34 billion Debrecen battery plant began trial cell production on two lines on 22 September 2026 and is planned to reach 100 GWh, its largest base outside China. BYD's roughly EUR 5 billion Szeged plant — its first European passenger-car factory — began trial production in January 2026, with series output pushed back a year to Q4 2026.",
        sources: [S.intelliBydHungary, S.catlDebrecen, S.electriveHungaryBattery],
      },
    ],
    facts: [
      { labelKo: "러시아산 원유 비중", labelEn: "Russian crude share", valueKo: "2026 1~9월 74.6% (2025 89.5%, 2024 86.7%)", valueEn: "74.6% Jan–Sep 2026 (89.5% in 2025, 86.7% in 2024)" },
      { labelKo: "드루즈바 중단", labelEn: "Druzhba outage", valueKo: "2026-01-27~04-23", valueEn: "27 Jan – 23 Apr 2026" },
      { labelKo: "EU 제재 거부권", labelEn: "EU sanctions veto", valueKo: "2026-02 20차 패키지 · €90B 대출 차단 → 2026-04-23 해제", valueEn: "Feb 2026 blocked 20th package and EUR 90bn loan → lifted 23 Apr 2026" },
      { labelKo: "새 정부 조치", labelEn: "New government steps", valueKo: "20·21차 제재 동참 · EPF 거부권 해제(€66억) · 러시아 외교관 10명 추방", valueEn: "Joined 20th/21st packages · lifted EPF veto (EUR 6.6bn) · expelled 10 Russian diplomats" },
      { labelKo: "MOL 미국 면제", labelEn: "MOL US waiver", valueKo: "2027-03-19까지 연장 (2026-11-17)", valueEn: "Extended 17 Nov 2026 to 19 Mar 2027" },
      { labelKo: "CATL 데브레첸", labelEn: "CATL Debrecen", valueKo: "€7.34B · 2026-09-22 셀 시험 생산 · 최대 100 GWh", valueEn: "EUR 7.34bn · trial cell output 22 Sep 2026 · up to 100 GWh" },
      { labelKo: "BYD 세게드", labelEn: "BYD Szeged", valueKo: "약 €5B · 2026-01 시험 생산 · 양산 2026-Q4 예정", valueEn: "~EUR 5bn · trial production Jan 2026 · series output due Q4 2026" },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },

  {
    id: "deu",
    iso: "DEU",
    flag: "🇩🇪",
    nameKo: "독일",
    nameEn: "Germany",
    hubKo: "베를린",
    hubEn: "Berlin",
    lat: 52.52,
    lng: 13.405,
    group: "allied",
    roleKo: "서방 · 동맹권 · EU·NATO",
    roleEn: "West · Allies · EU and NATO",
    tagsKo: ["NATO 재무장 선봉", "미군 주둔 3.87만 명", "EU 러시아 LNG 시장", "중국 최대 교역국"],
    tagsEn: ["NATO rearmament leader", "38,700 US troops", "EU market for Russian LNG", "Top trading partner China"],
    summaryKo:
      "우크라이나 지원과 NATO 재무장의 중심이면서, EU의 러시아 LNG 시장이자 중국의 최대 교역국이다. 미국의 미군 철수·토마호크 취소 뒤 재무장 속도를 높였다.",
    summaryEn:
      "At the centre of Ukraine support and NATO rearmament, while hosting the EU market for Russian LNG and trading heavily with China. After the US troop cut and Tomahawk cancellation it sped up rearmament.",
    rows: [
      {
        id: "germany-sanctions-lng",
        topicKo: "러시아 제재 · 우크라이나 지원 vs EU의 러시아 LNG 유입 확대",
        topicEn: "Sanctions on Russia and support for Ukraine vs rising Russian LNG into the EU",
        wordsKo:
          "독일은 NATO 회원국이자 우크라이나 지원국이다. 2026년 독일은 안보·국방에 1,080억 유로 이상을 배정했고, 2029년까지 핵심 국방비를 GDP의 3.5%로 올리겠다고 약속했다. EU는 2026년 1월 러시아 가스의 단계적 금지 규정을 채택했다.",
        wordsEn:
          "Germany is a NATO member and a backer of Ukraine. It earmarked more than EUR 108 billion for security and defence in 2026 and pledged to reach 3.5% of GDP for core defence by 2029. The EU adopted a regulation phasing out Russian gas in January 2026.",
        moneyKo:
          "그러나 EU 시장은 2026년 1~10월 러시아 LNG 수입을 6.7% 늘려 174억 3,000만 ㎥를 들여왔고, 러시아 LNG 수출의 47%를 샀다. 2026년 11월 EU 항구에는 야말 LNG 18척(130만 톤)이 하역돼 전월보다 84% 늘었고 프랑스(+47%)와 스페인(2배 이상)이 늘었다. EU 집행위는 2027년 1월 1일 장기계약 금지 전까지 구매가 합법이라고 확인했다.",
        moneyEn:
          "Yet the EU market imported 17.43 bcm of Russian LNG in January–October 2026, up 6.7% year on year, and took 47% of Russia's LNG exports. In November 2026 EU ports unloaded 18 Yamal LNG cargoes (1.3 million tonnes), 84% more than in October, with French imports up 47% and Spain's more than doubling. The Commission confirmed purchases remain legal until the long-term contract ban starts on 1 January 2027.",
        sources: [S.natoGermanyDefence, S.consiliumGasBan, S.energyEcLng, S.intelliEuLngJump, S.intelliTurkGas, S.creaOct],
      },
      {
        id: "germany-us-troops",
        topicKo: "미국 보호우산 · NATO 3.0 vs 미군 감축 · 독자 재무장",
        topicEn: "The US umbrella and NATO 3.0 vs US troop cuts and independent rearmament",
        wordsKo:
          "미국은 유럽에 8만 명 이상의 군인을 두고 있고 이 중 약 3만 8,700명이 독일에 있다. 2026년 6월 헤그세스 미 국방장관은 유럽 주둔 미군·기지·영공 접근을 6개월간 재검토하는 ‘포스처 리뷰’를 시작했고, 미국의 2026 국방전략은 유럽 동맹이 재래식 방어의 1차 책임을 지고 미국 지원은 ‘중요하지만 더 제한적’이라고 적었다.",
        wordsEn:
          "The US keeps more than 80,000 troops in Europe, about 38,700 of them in Germany. In June 2026 US Defense Secretary Hegseth launched a six-month force-posture review of troops, bases and airspace access in Europe, and the 2026 US National Defense Strategy says European allies should take primary responsibility for conventional defence with ‘critical but more limited’ US support.",
        moneyKo:
          "2026년 5월 트럼프는 독일에서 미군 5,000명을 빼고 토마호크 배치를 취소했다. EU는 2025년 3월 ReArm Europe/Readiness 2030으로 2029년까지 8,000억 유로를 방위에 끌어올리는 계획을 내놨고, SAFE 대출 1,500억 유로와 안정성장협약 탈출조항(추가 1.5%p)이 핵심이다. 독일은 2026년 연방 예산의 국방 항목 약 830억 유로와 별도로 국방·인프라 특별기금 각 5,000억 유로를 만들었다.",
        moneyEn:
          "In May 2026 Trump announced the withdrawal of 5,000 US troops from Germany and cancelled planned Tomahawk deployments. The EU's March 2025 ReArm Europe/Readiness 2030 plan aims to mobilise EUR 800 billion for defence by 2029, including EUR 150 billion in SAFE loans and a national escape clause worth an extra 1.5% of GDP. Germany set about EUR 83 billion for defence in its 2026 federal budget and created EUR 500 billion special funds each for defence and infrastructure.",
        sources: [S.eprsEuUsDefence, S.ecWhitePaperDefence, S.dwGermanBudget, S.oswGermanBudget],
      },
      {
        id: "germany-china-trade",
        topicKo: "대중 ‘경쟁자’ 규정 vs 중국 최대 교역국 · 사상 최대 적자",
        topicEn: "Defining China as a competitor vs China as top trade partner and a record deficit",
        wordsKo:
          "메르츠 정부는 대중 경제안보 조치를 예고하면서도 2026년 2월 베이징에서 전략 파트너십과 정례 협의를 재확인했다. 독일은 중국을 협력자이자 경쟁자로 규정하고 공급망·투자 심사 강화를 꺼내 들었다.",
        wordsEn:
          "Chancellor Merz's government has signalled tougher economic-security measures toward China while reaffirming in Beijing in February 2026 a strategic partnership and structured consultations. Berlin calls China a partner and a competitor and is weighing tighter supply-chain and investment screening.",
        moneyKo:
          "그러나 중국은 2025년 2,518억 유로로 독일의 최대 교역국 자리를 되찾았고 독일의 대중 무역적자는 약 900억 유로로 사상 최대다. 이는 EU 전체의 대중 무역적자 대부분을 독일이 차지한다는 뜻이고, 독일 자동차 수출은 2025년 전년보다 약 1/3 줄었다.",
        moneyEn:
          "Yet China returned as Germany's top trading partner in 2025 with EUR 251.8 billion in two-way trade, and Germany's trade deficit with China reached a record of about EUR 90 billion. German car exports to China fell by roughly a third in 2025.",
        sources: [S.chinaBriefingGermany],
      },
    ],
    facts: [
      { labelKo: "미군 유럽 주둔", labelEn: "US troops in Europe", valueKo: "80,000명 이상 · 독일 약 38,700명", valueEn: "80,000+ · ~38,700 in Germany" },
      { labelKo: "미군 감축 발표", labelEn: "US withdrawal announced", valueKo: "2026-05 독일 5,000명 · 토마호크 배치 취소", valueEn: "May 2026: 5,000 from Germany; Tomahawks cancelled" },
      { labelKo: "NATO 목표", labelEn: "NATO target", valueKo: "2035년 GDP 5% (핵심 3.5% + 1.5%)", valueEn: "5% of GDP by 2035 (3.5% core + 1.5%)" },
      { labelKo: "독일 안보·국방 예산", labelEn: "German security and defence budget", valueKo: "2026년 €1,080억 이상 · 2029년 3.5% (국방 항목 약 €830억)", valueEn: "EUR 108bn+ in 2026 · 3.5% by 2029 (~EUR 83bn defence line)" },
      { labelKo: "EU ReArm", labelEn: "EU ReArm", valueKo: "2029년까지 €8,000억 · SAFE €1,500억", valueEn: "EUR 800bn by 2029 · SAFE EUR 150bn" },
      { labelKo: "EU 러시아 LNG", labelEn: "EU Russian LNG", valueKo: "2026 1~10월 174.3억 ㎥ (+6.7%) · 2026-11 +84% (130만 톤)", valueEn: "17.43 bcm Jan–Oct 2026 (+6.7%) · Nov 2026 +84% (1.3 Mt)" },
      { labelKo: "러시아 LNG 장기계약 금지", labelEn: "Russian LNG long-term ban", valueKo: "2027-01-01 (파이프 가스 2027-09-30)", valueEn: "1 Jan 2027 (pipeline gas 30 Sep 2027)" },
      { labelKo: "중국-독일 교역", labelEn: "China-Germany trade", valueKo: "2025년 €2,518억 · 독일 적자 약 €900억", valueEn: "EUR 251.8bn in 2025 · deficit ~EUR 90bn" },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },

  {
    id: "jpn",
    iso: "JPN",
    flag: "🇯🇵",
    nameKo: "일본",
    nameEn: "Japan",
    hubKo: "도쿄",
    hubEn: "Tokyo",
    lat: 35.6762,
    lng: 139.6503,
    group: "allied",
    roleKo: "서방 · 동맹권 · G7·미일동맹",
    roleEn: "West · Allies · G7 and US alliance",
    tagsKo: ["G7 · 러시아 제재", "사할린-2 LNG 유지", "미국 관세 15% · $5,500억 투자", "방위비 3% GDP 목표"],
    tagsEn: ["G7 · Russia sanctions", "Sakhalin-2 LNG kept", "15% US tariff · USD 550bn investment", "Defence 3% of GDP target"],
    summaryKo:
      "G7·미일동맹의 한 축으로 러시아 제재와 중국 견제에 앞장서면서, 사할린-2 LNG는 미국 면제를 받아 계속 들여오고 방위비는 3% GDP까지 올린다. 미국에는 5,500억 달러 투자와 15% 관세를 안고 있다.",
    summaryEn:
      "A G7 and US-alliance anchor leading Russia sanctions and China deterrence while keeping Sakhalin-2 LNG under a US waiver and lifting defence spending to 3% of GDP. It carries a 15% US tariff and a USD 550 billion investment pledge.",
    rows: [
      {
        id: "japan-sanctions-lng",
        topicKo: "대러 제재 · 중국 견제 vs 사할린-2 LNG 수입 지속",
        topicEn: "Sanctions on Russia and China deterrence vs continued Sakhalin-2 LNG imports",
        wordsKo:
          "일본은 G7 회원으로 러시아 제재에 동참한다. 다카이치 총리는 2025년 11월 대만 유사시가 일본의 ‘생존 위협 상황’이 될 수 있다고 발언해 중일 관계가 10년 만에 최악이 됐고, 중국은 일본 해산물 수입 금지와 핵심광물·이중용도 수출 제한으로 맞섰다.",
        wordsEn:
          "Japan joins Russia sanctions as a G7 member. PM Takaichi's November 2025 remark that a Taiwan contingency could be a ‘survival-threatening situation’ for Japan pushed China-Japan ties to their tensest in a decade, and China responded with a seafood import ban and critical-mineral and dual-use export curbs.",
        moneyKo:
          "미국 재무부는 2026년 12월 14일 사할린-2 관련 일본 거래 허가를 2027년 6월 18일까지 연장했다. 미쓰이 12.5%·미쓰비시 10% 지분이 있고, 2025년 일본 LNG 수입의 8.9%가 러시아산이다. 2026년 11월 일본은 러시아산 LNG 36만 5,000톤(전년 동월 −18.2%)을 3억 1,300만 달러에 수입해 전체 LNG의 7.4%를 채웠고 중동산(36만 3,000톤)보다 많았다. CREA는 러시아 LNG 수출의 18%를 일본이 샀다고 집계했다.",
        moneyEn:
          "On 14 December 2026 the US Treasury extended the exemption for Japan's Sakhalin-2 transactions, including LNG imports, to 18 June 2027. Mitsui holds 12.5% and Mitsubishi 10%; Russian LNG made up 8.9% of Japan's LNG imports in 2025. In November 2026 Japan imported 365,000 tonnes of Russian LNG (−18.2% y/y) for USD 313 million — 7.4% of its LNG imports, more than the 363,000 tonnes from the Middle East. CREA counted Japan as taking 18% of Russia's LNG exports.",
        sources: [S.crsJapan, S.nhkSakhalinWaiver, S.intelliJapanRussia, S.creaOct],
      },
      {
        id: "japan-tariff-investment",
        topicKo: "미일 동맹 · 방위비 증액 vs 미국 관세 15% · 5,500억 달러 투자",
        topicEn: "The US alliance and higher defence spending vs a 15% tariff and USD 550bn investment",
        wordsKo:
          "2026년 3월 19일 미일 정상회담에서 양국은 미사일 공동개발·생산을 포함한 안보 협력을 확인했고, 트럼프는 일본의 방위비 증액을 요구했다. 다카이치 정부는 방위비 2% GDP 목표를 2년 앞당겼다.",
        wordsEn:
          "At their 19 March 2026 summit the US and Japan confirmed security cooperation including co-development and co-production of missiles, and Trump pressed Tokyo to spend more on defence. The Takaichi government moved its 2% of GDP defence target forward by two years.",
        moneyKo:
          "2025년 7월 합의로 미국은 일본산 대부분에 15% 관세를 매겼고, 일본은 2029년까지 5,500억 달러를 미국 전략 산업에 투자하기로 했다. 2026년 2월 17일 1차 사업 360억 달러(오하이오 가스발전·텍사스 원유 수출터미널·조지아 합성 다이아몬드)가 공개됐고, 3월에는 약 1,000억 달러 규모 2차 사업이 예고됐다. 2026년 2월 대법원이 IEEPA 관세를 무효화한 뒤에도 자동차·철강 232조 관세는 남았다.",
        moneyEn:
          "Under the July 2025 deal the US imposed a 15% tariff on most Japanese goods and Japan pledged USD 550 billion of investment in US strategic sectors by 2029. The first USD 36 billion tranche — a gas-fired power plant in Ohio, a deepwater oil export terminal in Texas and a synthetic diamond plant in Georgia — was unveiled on 17 February 2026, with a further ~USD 100 billion expected in March. Even after the Supreme Court struck down IEEPA tariffs in February 2026, Section 232 auto and steel tariffs stayed.",
        sources: [S.kanteiJapanSummit, S.crsJapan, S.brookingsJapan],
      },
      {
        id: "japan-defence-build",
        topicKo: "자주 국방 · 반격 능력 vs 3% GDP · 국내 제조 75% 목표",
        topicEn: "Self-reliant defence and counterstrike capability vs 3% of GDP and 75% domestic production",
        wordsKo:
          "다카이치 총리는 2026년 12월 18일 새 5개년 방위계획을 승인하며 ‘강한 위기의식’을 말했고, 현행 전략이 ‘빠르게 변하는 세계에서 더는 일본의 국익을 지키지 못한다’고 했다. 계획은 중국을 ‘가장 큰 전략적 도전’으로 규정했다.",
        wordsEn:
          "On 18 December 2026 PM Takaichi approved a new five-year defence plan, citing a ‘strong sense of crisis’ and saying current strategies ‘no longer safeguard Japan's national interests in a rapidly changing world’. The plan labels China Japan's ‘greatest strategic challenge’.",
        moneyKo:
          "5개년 계획은 66조 3,000억 엔으로 2022년 계획보다 54% 늘었고, 2031년까지 안보비를 GDP의 3%로 올리며 무기의 75%를 국내 생산하고 드론·AI를 우선한다. 핵추진 잠수함 도입도 논의하되 비핵 3원칙은 유지한다고 밝혔다. 2026 회계연도 방위비는 사상 최대 580억 달러다.",
        moneyEn:
          "The five-year plan totals JPY 66.3 trillion, 54% more than the 2022 plan; it lifts security spending to 3% of GDP by 2031, targets 75% domestic production of weapons and prioritises drones and AI. It opens talks on nuclear-powered submarines while keeping the three non-nuclear principles. The FY2026 defence budget is a record USD 58 billion.",
        sources: [S.bbcJapanDefence, S.brookingsJapan, S.crsJapan],
      },
    ],
    facts: [
      { labelKo: "러시아산 LNG 비중", labelEn: "Russian LNG share", valueKo: "2025년 LNG 수입의 8.9%", valueEn: "8.9% of LNG imports in 2025" },
      { labelKo: "2026-11 러시아산 LNG", labelEn: "Russian LNG Nov 2026", valueKo: "36.5만 톤 (7.4%) · $3.13억", valueEn: "365,000 t (7.4%) · USD 313m" },
      { labelKo: "사할린-2 미국 면제", labelEn: "Sakhalin-2 US waiver", valueKo: "2027-06-18까지 · 미쓰이 12.5% · 미쓰비시 10%", valueEn: "To 18 Jun 2027 · Mitsui 12.5% · Mitsubishi 10%" },
      { labelKo: "미국 관세", labelEn: "US tariff", valueKo: "15% (2025-07 합의)", valueEn: "15% (July 2025 deal)" },
      { labelKo: "대미 투자", labelEn: "Investment in the US", valueKo: "$5,500억 (2029년까지) · 1차 $360억", valueEn: "USD 550bn by 2029 · first tranche USD 36bn" },
      { labelKo: "FY2026 방위비", labelEn: "FY2026 defence budget", valueKo: "$580억 (사상 최대)", valueEn: "USD 58bn (record)" },
      { labelKo: "방위비 계획", labelEn: "Defence plan", valueKo: "5년 66.3조 엔 (+54%) · 2031년 3% GDP · 국내 제조 75%", valueEn: "JPY 66.3tn over 5 years (+54%) · 3% of GDP by 2031 · 75% domestic" },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },

  {
    id: "kor",
    iso: "KOR",
    flag: "🇰🇷",
    nameKo: "한국",
    nameEn: "South Korea",
    hubKo: "서울",
    hubEn: "Seoul",
    lat: 37.5665,
    lng: 126.978,
    group: "allied",
    roleKo: "서방 · 동맹권 · 미한동맹",
    roleEn: "West · Allies · US alliance",
    tagsKo: ["미한동맹 · 대러 제재", "NATO에 K2·K9·천무 수출", "러시아산 석탄 · LNG 확대", "관세 15% · 방위비 압박"],
    tagsEn: ["US alliance · Russia sanctions", "K2, K9 and Chunmoo exports to NATO", "More Russian coal and LNG", "15% tariff · cost-sharing pressure"],
    summaryKo:
      "미한동맹·대러 제재 동맹국이면서 폴란드 등 NATO에 무기를 팔고, 동시에 러시아산 석탄·LNG 수입을 늘렸다. 미국은 관세·3,500억 달러 투자·주둔비 증액과 철수 경고로 압박하고, 한국은 핵추진 잠수함 협의를 서두른다.",
    summaryEn:
      "A US ally and sanctions partner that sells arms to Poland and other NATO members while importing more Russian coal and LNG. Washington presses on tariffs, a USD 350bn investment pledge and troop costs, even warning of withdrawal, while Seoul pushes nuclear submarine talks.",
    rows: [
      {
        id: "korea-sanctions-coal",
        topicKo: "대러 제재 동참 · NATO에 무기 수출 vs 러시아산 석탄 · LNG 수입 확대",
        topicEn: "Joining Russia sanctions and arming NATO vs importing more Russian coal and LNG",
        wordsKo:
          "한국은 미한동맹국으로 대러 제재에 동참하고, 폴란드(누적 약 270억 달러)·노르웨이·핀란드·크로아티아·에스토니아 등 NATO 회원국에 K2·K9·천무를 판다. 2026년 4월 핀란드는 K9 112문을 추가 주문했다.",
        wordsEn:
          "South Korea joins Russia sanctions as a US ally and sells K2 tanks, K9 howitzers and Chunmoo rockets to NATO members including Poland (about USD 27 billion cumulative), Norway, Finland, Croatia and Estonia; in April 2026 Finland ordered another 112 K9s.",
        moneyKo:
          "한국은 러시아산 화석연료 수입 금지를 도입하지 않았다. CREA 집계로 2026년 1~8월 러시아산 석탄 수입은 1,800만 톤(전년 동기 +34%, 2021년 대비 +19%)으로 인도네시아를 제치고 2위 공급국(22%)이 됐다. 2026년 10월 러시아산 화석연료 수입은 4억 8,800만 유로로 세계 5위였고 LNG가 54%를 차지했다. 2026년 1~11월 러시아산 석탄은 2,160만 톤(+20%), 금액은 26억 달러(+43%)다.",
        moneyEn:
          "South Korea has imposed no ban on Russian fossil fuels. CREA counted 18 million tonnes of Russian coal in January–August 2026 (+34% y/y, +19% vs 2021), making Russia its second-largest supplier at 22% ahead of Indonesia. In October 2026 Korea bought EUR 488 million of Russian fossil fuels, fifth globally, with LNG at 54%. In January–November 2026 Russian coal reached 21.6 million tonnes (+20%) worth USD 2.6 billion (+43%).",
        sources: [S.defence24KoreaRussia, S.kyivPostKoreaCoal, S.creaOct, S.oilpriceKoreaCoal],
      },
      {
        id: "korea-alliance-bill",
        topicKo: "한미동맹 · 핵추진 잠수함 vs 관세 15% · 3,500억 달러 투자 · 주둔비 압박",
        topicEn: "The US alliance and nuclear submarines vs a 15% tariff, USD 350bn investment and troop costs",
        wordsKo:
          "2026년 12월 18일 미 플로리다 정상회담에서 트럼프 대통령은 무역적자와 주둔 미군 비용을 들어 ‘합의하지 못하면 떠나야 할 것’이라고 경고했고, 연 30억 달러 규모 방위비 분담 협정 복원을 요구했다. 이재명 대통령은 핵추진 공격잠수함과 민간 우라늄 농축·사용후핵연료 재처리 협의 가속을 요청했다.",
        wordsEn:
          "At the 18 December 2026 summit in Florida Trump warned that ‘if we can't [work something out], we'll have to leave’, citing the trade deficit and the cost of US troops, and called for reviving a USD 3 billion-a-year defence cost-sharing deal. President Lee asked him to accelerate talks on nuclear-powered attack submarines and civilian uranium enrichment and reprocessing.",
        moneyKo:
          "2025년 11월 한미 사실표에는 미국 관세 인하, 한국의 3,500억 달러 대미 전략투자, 안보 협력이 담겼다. 대부분 품목에 15% 관세가 적용되고 철강은 50% 관세다. 핵추진 잠수함 사업비는 추정 28조 9,000억 원(약 197억 달러)이고, 미국은 건조를 승인했지만 연료 확보 방식은 열려 있어 2026년 6월 1차 협의 뒤 후속 협의가 지연됐다.",
        moneyEn:
          "The November 2025 US-Korea joint fact sheet covers tariff cuts, Korea's USD 350 billion strategic investment in the US and security cooperation. Most goods face a 15% tariff and steel 50%. The nuclear submarine project is estimated at KRW 28.9 trillion (about USD 19.7 billion); Washington approved construction but left the fuel supply open, and follow-up talks stalled after the first round in June 2026.",
        sources: [S.reutersKoreaSummit, S.koreaHeraldSummit, S.keiaKorea, S.mtKoreaSub],
      },
      {
        id: "korea-self-reliance",
        topicKo: "자주 국방 · 해군력 vs 미국 기술 · 핵연료 승인 의존",
        topicEn: "Self-reliant defence and naval power vs reliance on US technology and fuel approvals",
        wordsKo:
          "한국은 핵추진 잠수함을 국내 건조하고 MASGA(미국 조선업 협력)로 해군 함정과 조선 협력을 넓히겠다고 밝혔다.",
        wordsEn:
          "South Korea says it will build nuclear-powered submarines at home and widen naval shipbuilding cooperation through MASGA (Make American Shipbuilding Great Again).",
        moneyKo:
          "그러나 핵연료 농축·재처리와 잠수함 기술은 미국의 승인과 정보 공유에 묶여 있다. Defence24는 한국이 NATO에 무기를 팔아 돈을 벌면서 러시아산 에너지 수입으로 러시아에 돈을 보내는 구조가 생겼다고 짚었다. 2026년 4~9월 한국의 가스 발전은 전년보다 9% 줄고 석탄 발전은 4.5% 늘어 원전 이용률 하락을 석탄이 메웠다.",
        moneyEn:
          "Yet enrichment, reprocessing and submarine technology remain tied to US approvals and information sharing. Defence24 noted the paradox that Seoul earns from selling weapons to NATO while paying Russia for energy. Between April and September 2026 gas-fired generation fell 9% year on year while coal-fired output rose 4.5%, with coal filling the gap left by lower nuclear output.",
        sources: [S.mtKoreaSub, S.defence24KoreaRussia, S.oilpriceKoreaCoal, S.koreaHeraldSummit],
      },
    ],
    facts: [
      { labelKo: "러시아산 석탄", labelEn: "Russian coal", valueKo: "2026 1~8월 1,800만 톤 (+34%, 22%) · 1~11월 2,160만 톤 (+20%, $26억)", valueEn: "18 Mt Jan–Aug 2026 (+34%, 22%) · 21.6 Mt Jan–Nov (+20%, USD 2.6bn)" },
      { labelKo: "러시아산 화석연료", labelEn: "Russian fossil fuels", valueKo: "2026-10 €4.88억 (세계 5위, LNG 54%)", valueEn: "EUR 488m in Oct 2026 (5th globally, LNG 54%)" },
      { labelKo: "미국 관세", labelEn: "US tariffs", valueKo: "15% · 철강 50%", valueEn: "15% · steel 50%" },
      { labelKo: "대미 투자", labelEn: "Investment in the US", valueKo: "$3,500억", valueEn: "USD 350bn" },
      { labelKo: "방위비 분담", labelEn: "Defence cost-sharing", valueKo: "미 측 연 $30억 요구 (현재의 2.5배 이상)", valueEn: "US seeks USD 3bn/yr (2.5× current)" },
      { labelKo: "핵추진 잠수함", labelEn: "Nuclear submarine", valueKo: "사업비 약 ₩28.9조 (약 $197억)", valueEn: "~KRW 28.9tn (~USD 19.7bn)" },
      { labelKo: "NATO 방산 수출", labelEn: "Defence exports to NATO", valueKo: "폴란드 누적 약 $270억 · 핀란드 K9 112문 추가(2026-04)", valueEn: "Poland ~USD 27bn cumulative · Finland +112 K9s (Apr 2026)" },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },

  /* ── ③ CRINK 3국 ─────────────────────────────────────────────── */
  {
    id: "chn",
    iso: "CHN",
    flag: "🇨🇳",
    nameKo: "중국",
    nameEn: "China",
    hubKo: "베이징",
    hubEn: "Beijing",
    lat: 39.9042,
    lng: 116.4074,
    group: "crink",
    roleKo: "CRINK · 러시아·이란 최대 구매국",
    roleEn: "CRINK · top buyer of Russian and Iranian oil",
    tagsKo: ["일방 제재 반대 · 가격 상한 불참", "러시아·이란 원유 최대 구매국", "국유은행 결제 축소", "위안화 99.8%"],
    tagsEn: ["Opposes unilateral sanctions, rejects price cap", "Top buyer of Russian and Iranian crude", "State banks cut payments", "Renminbi 99.8%"],
    summaryKo:
      "러시아·이란의 최대 원유 구매국이자 제재 우회 통로다. 정부는 일방 제재와 가격 상한에 반대하지만, 대형 국유은행은 2차 제재를 피해 러시아 결제를 줄이고 러시아 원유는 할인가에 산다.",
    summaryEn:
      "China is the top buyer of Russian and Iranian crude and a sanctions-workaround channel. The state opposes unilateral sanctions and the price cap, but big state banks cut Russian payments to dodge secondary sanctions and China buys Russian oil at a discount.",
    rows: [
      {
        id: "china-russia-oil",
        topicKo: "일방 제재 반대 · 대러 전략 협력 vs 러시아산 원유 · 가스 사상 최대 매입",
        topicEn: "Opposing unilateral sanctions and strategic ties with Russia vs record Russian oil and gas imports",
        wordsKo:
          "중국은 서방의 대러 일방 제재를 반대하며 G7 원유 가격 상한에 참여하지 않는다. 중국은 미국의 2차 제재 위협에는 민감하게 반응한다. USCC는 중국이 형식적 동맹 의무를 피하면서 러시아의 의존을 군사·기술·경제 이익으로 바꾸고 있다고 평가했다.",
        wordsEn:
          "China rejects Western unilateral sanctions on Russia and does not take part in the G7 oil price cap, while staying sensitive to US secondary-sanctions threats. USCC assesses that Beijing is converting Moscow's dependence into military, technological and economic leverage while avoiding formal alliance obligations.",
        moneyKo:
          "2026년 1~8월 중국의 러시아산 원유 수입은 7,770만 톤(+18.1%), 447억 달러(+33.1%)다. 러시아산 비중은 금액 22.8%·물량 24.2%다. 2026년 1~10월에는 234만 배럴/일(24%, 사상 최대)로 596억 달러어치를 들여왔다. CREA는 2026년 10월 중국이 러시아 화석연료 수출 수익의 51%(107억 유로)를 사들여 2022년 1월 이후 최대를 기록했다고 밝혔다. 중국향 러시아 원유 할인율은 2025년 12월 14.0%, 2026년 3월 0.4%, 7월 15.6%, 8월 5.2%로 오르내렸고 평균 수입가는 계속 EU 상한을 웃돌았다.",
        moneyEn:
          "In January–August 2026 China imported 77.7 million tonnes of Russian crude (+18.1%), worth USD 44.7 billion (+33.1%) — 22.8% by value and 24.2% by volume. In January–October it took 2.34 mb/d (24%, a record) worth USD 59.6 billion. CREA counted China taking 51% (EUR 10.7 billion) of Russia's fossil-fuel export revenue in October 2026, the most since January 2022. The discount on Russian oil in China swung from 14.0% in December 2025 to 0.4% in March 2026, 15.6% in July and 5.2% in August, with the average import price staying above the EU cap.",
        sources: [S.usccChinaRussia, S.gaidarTrade, S.united24Record, S.creaOct],
      },
      {
        id: "china-banks-yuan",
        topicKo: "위안화 결제 확대 · 탈달러 vs 대형 국유은행 결제 거부 · 중개 우회",
        topicEn: "Expanding renminbi settlement and de-dollarisation vs big state banks refusing payments and routing",
        wordsKo:
          "중국과 러시아는 양자 교역에서 달러를 대부분 걷어내고 자국 통화 결제와 위안화 결제 인프라를 늘려 왔다. 러시아 고위 은행인은 대부분 거래가 자국 통화로 결제되지만 중국 은행들이 미국 제재 노출을 조심해 국경 간 병목은 남는다고 말했다.",
        wordsEn:
          "China and Russia have largely moved away from the US dollar in bilateral trade, expanding settlement in domestic currencies and renminbi infrastructure. A senior Russian banker said most transactions are now in local currencies, but payment bottlenecks persist as Chinese banks manage their exposure to US sanctions.",
        moneyKo:
          "2023년 12월 미국의 2차 제재 위협 뒤 ICBC·농업은행·건설은행 등 대형 국유은행이 러시아 거래 상대방에 대한 위안화 결제를 크게 줄이거나 중단했고, 러시아 수입업체는 UAE·튀르키예 중개업체로 우회했다. 2025년 10월에는 중국 국유기업이 2차 제재 우려로 러시아 해상 원유 구매를 중단했으나 그해 러시아산 원유 수입 감소는 약 8%에 그쳤다. 2024년 6월 모스크바거래소 제재 뒤 위안화는 러시아 외환 거래의 99.8%를 차지했다.",
        moneyEn:
          "After the US secondary-sanctions threat in December 2023, major Chinese state banks — ICBC, the Agricultural Bank of China and China Construction Bank — sharply cut or suspended yuan payments to Russian counterparties, and Russian importers routed through intermediaries in the UAE and Türkiye. In October 2025 Chinese state-owned firms paused seaborne Russian oil purchases over secondary-sanctions fears, yet Russia's crude imports by volume ended the year only about 8% lower. After Treasury sanctioned the Moscow Exchange in June 2024, the renminbi reached 99.8% of foreign-currency trading there.",
        sources: [S.scmpChinaRussiaPayments, S.usccChinaRussia, S.techtimesChinaYuan, S.taxwellYuan],
      },
      {
        id: "china-iran-oil",
        topicKo: "이란·러시아와 전략 동맹 구호 vs 이란산 원유 싼값 독점 뒤 해상 봉쇄로 급감",
        topicEn: "Strategic partnership rhetoric with Iran and Russia vs a cheap-oil monopoly that collapsed after the blockade",
        wordsKo:
          "중국은 이란·러시아와 전략 동반자 관계를 내세우며 이란산 원유를 사들인다. 중국은 2021년 이란과 25년 전략 협력 협정을 맺었고, 이란산 원유는 중국 원유 수입의 약 12%를 차지한다.",
        wordsEn:
          "China invokes strategic partnerships with Iran and Russia and buys Iranian crude. It signed a 25-year strategic cooperation accord with Iran in 2021, and Iranian oil makes up about 12% of China's crude imports.",
        moneyKo:
          "2025년 중국은 이란산 원유 140만 배럴/일을 배럴당 8~10달러 할인에 사들였다. 이란 원유 수출의 약 90%, 이란 정부 예산의 약 45%가 여기서 나왔다. 2026년 1분기 164만 배럴/일이던 중국의 이란산 수입은 7월 미국의 해상 봉쇄 뒤 7~9월 약 30만 배럴/일로 급감했고 9월 이후 사실상 멈췄다. 10월 이란산 원유의 유일한 구매자는 중국이었다(Kpler).",
        moneyEn:
          "In 2025 China imported about 1.4 mb/d of Iranian oil at an USD 8–10 per barrel discount; roughly 90% of Iran's oil exports and about 45% of Tehran's government budget came from it. From 1.64 mb/d in Q1 2026, China's Iranian imports fell to about 300,000 b/d in July–September after the US naval blockade in July and effectively stopped from September. In October China was the only buyer of Iranian crude (Kpler).",
        sources: [S.usccChinaIran, S.inssChinaIran, S.jinsaIranRearm, S.csmonitorIran],
      },
    ],
    facts: [
      { labelKo: "러시아산 원유", labelEn: "Russian crude", valueKo: "2026 1~8월 7,770만 톤 (+18.1%) · $447억 (+33.1%)", valueEn: "77.7 Mt Jan–Aug 2026 (+18.1%) · USD 44.7bn (+33.1%)" },
      { labelKo: "러시아산 비중", labelEn: "Russian share", valueKo: "2026 1~8월 물량 24.2% · 금액 22.8%", valueEn: "24.2% by volume, 22.8% by value Jan–Aug 2026" },
      { labelKo: "2026 1~10월 원유", labelEn: "Crude Jan–Oct 2026", valueKo: "234만 b/d (24%, 사상 최대) · $596억", valueEn: "2.34 mb/d (24%, record) · USD 59.6bn" },
      { labelKo: "러시아 화석연료 수익 중 비중", labelEn: "Share of Russian fossil-fuel revenue", valueKo: "2026-10 51% (€107억, 2022-01 이후 최대)", valueEn: "51% in Oct 2026 (EUR 10.7bn, highest since Jan 2022)" },
      { labelKo: "러시아산 할인율", labelEn: "Discount on Russian oil", valueKo: "2025-12 14.0% → 2026-03 0.4% → 2026-07 15.6% → 2026-08 5.2%", valueEn: "14.0% Dec 2025 → 0.4% Mar 2026 → 15.6% Jul → 5.2% Aug" },
      { labelKo: "위안화 비중", labelEn: "Renminbi share", valueKo: "러시아 외환 거래의 99.8% (2024-06 이후)", valueEn: "99.8% of Russian FX trading (after Jun 2024)" },
      { labelKo: "국유은행 결제 제한", labelEn: "State-bank payment curbs", valueKo: "ICBC · 농업은행 · 건설은행 (2023-12 이후)", valueEn: "ICBC · ABC · CCB (since Dec 2023)" },
      { labelKo: "이란산 원유", labelEn: "Iranian crude", valueKo: "2025년 140만 b/d · 할인 $8~10 · 이란 수출 90% · 예산 45%", valueEn: "1.4 mb/d in 2025 · USD 8–10 discount · 90% of Iran's exports · 45% of budget" },
      { labelKo: "해상 봉쇄 뒤 이란산", labelEn: "Iranian oil after blockade", valueKo: "2026 7~9월 약 30만 b/d (9월 이후 사실상 중단)", valueEn: "~300k b/d Jul–Sep 2026 (effectively halted from Sep)" },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },

  {
    id: "rus",
    iso: "RUS",
    flag: "🇷🇺",
    nameKo: "러시아",
    nameEn: "Russia",
    hubKo: "모스크바",
    hubEn: "Moscow",
    lat: 55.7558,
    lng: 37.6173,
    group: "crink",
    roleKo: "CRINK · BRICS+ · 제재 대상국",
    roleEn: "CRINK · BRICS+ · sanctioned state",
    tagsKo: ["BRICS+ · SCO 반서방 연대", "중국 수출 30% · 수입 40%", "인도 루피 적체", "아시아 원유 할인 압박"],
    tagsEn: ["BRICS+ and SCO anti-West bloc", "China 30% of exports, 40% of imports", "Rupee pile-up in India", "Discount pressure in Asia"],
    summaryKo:
      "BRICS+·반서방 연대를 내세우면서 실제 수출입은 중국에 깊이 묶였다. 원유는 중국·인도에 집중돼 할인을 받아야 하고, 인도 루피 결제는 양은 있지만 쓸 곳이 마땅찮다.",
    summaryEn:
      "Russia proclaims BRICS+ and anti-Western solidarity while its trade is tied to China. Crude exports are concentrated in China and India, forcing discounts, and rupee settlement in India leaves piles of rupees with nowhere to go.",
    rows: [
      {
        id: "russia-brics-china",
        topicKo: "BRICS+ 연대 · 달러 밖 결제 구호 vs 중국 의존: 수출 30% · 수입 40% · 위안화 99.8%",
        topicEn: "BRICS+ solidarity and de-dollarisation rhetoric vs reliance on China: 30% of exports, 40% of imports, 99.8% renminbi",
        wordsKo:
          "러시아는 BRICS와 상하이협력기구(SCO)에서 서방 제재에 맞선 다극 질서와 비달러 결제를 내세우며 중국과의 전략적 협력을 강조한다. 동시에 미국과는 대화 채널을 유지한다.",
        wordsEn:
          "Russia champions a multipolar order and non-dollar settlement against Western sanctions inside BRICS and the Shanghai Cooperation Organisation, stressing strategic cooperation with China, while keeping a dialogue channel with Washington.",
        moneyKo:
          "실제로는 중국이 러시아 수출의 약 30%, 수입의 40%를 차지한다(2026년 1~7월). 2026년 1~8월 중국의 러시아 수출은 820억 달러(+26.7%)다. 2024년 6월 모스크바거래소 제재 이후 위안화가 러시아 외환 거래의 99.8%를 차지한다. 중국의 러시아산 원유 수입이 늘면서도 할인율은 2026년 7월 15.6%에서 8월 5.2%로 좁혀졌다.",
        moneyEn:
          "In practice China takes about 30% of Russia's exports and supplies 40% of its imports (January–July 2026). Chinese shipments to Russia reached USD 82.0 billion in January–August 2026 (+26.7%). After the June 2024 sanctions on the Moscow Exchange, the renminbi accounted for 99.8% of Russian FX trading. Even as China's Russian crude imports grew, the discount narrowed from 15.6% in July 2026 to 5.2% in August.",
        sources: [S.usccChinaRussia, S.gaidarTrade, S.creaOct],
      },
      {
        id: "russia-india-rupee",
        topicKo: "인도와 특별 전략 동반자 · 루블-루피 결제 vs 루피 적체 · 결제 마찰",
        topicEn: "Special strategic partnership and rouble-rupee settlement vs the rupee surplus and payment friction",
        wordsKo:
          "러시아는 인도와 특별한 전략 동반자 관계를 강조하며 루블-루피 결제를 내세운다. 2026년 9월 2일 스베르방크 인도 책임자는 루블·루피가 양국 교역의 96%를 차지하고 결제 문제가 없다고 말했다.",
        wordsEn:
          "Russia stresses a special strategic partnership with India and touts rouble-rupee settlement. On 2 September 2026 Sberbank's India head said roubles and rupees account for 96% of bilateral trade and that there are no settlement problems.",
        moneyKo:
          "그러나 인도-러시아 교역은 2024-25년 약 687억 달러인데 인도 수출은 48억 8,000만 달러에 그쳐 러시아에 루피가 쌓인다. 2026년 1월 인도 정부는 은행 참여 제한과 제재 리스크로 직접 루블-루피 결제가 어렵다고 밝혔고, RBI는 2026년 3월 루피 활용 방안을 강구 중이라고 했다. 달러가 여전히 루블-루피 결제의 기준환율로 쓰이고 루피 환전·환율 변동 제약도 남는다.",
        moneyEn:
          "Yet India-Russia trade was about USD 68.7 billion in 2024–25 while Indian exports were only USD 4.88 billion, leaving Russia with a rupee surplus. In January 2026 New Delhi said direct rouble-rupee settlement remains difficult given limited bank participation and sanctions risk, and the RBI said in March 2026 it was working on ways to use the rupees. The dollar still serves as the benchmark cross-rate, and repatriation limits and FX volatility remain.",
        sources: [S.etIndiaPayments, S.kyivPostIndiaRussia, S.moneycontrolIndiaRupee, S.orfRussiaIndia],
      },
      {
        id: "russia-asia-oil",
        topicKo: "아시아 원유 시장 주축 vs 이란 · 사우디와 경쟁 · 할인 압박",
        topicEn: "Anchoring Asian crude flows vs competing with Iran and Saudi Arabia and absorbing discounts",
        wordsKo:
          "러시아는 서방 제재에도 원유 수출을 이어가며 중국·인도에 공급을 집중했다. 2026년 10월까지 러시아 원유 수출의 50%를 중국이, 37%를 인도가 샀다. 석유제품은 튀르키예가 26%로 최대 구매국이다.",
        wordsEn:
          "Russia kept exporting crude despite Western sanctions, focusing supply on China and India: through October 2026 China bought 50% of Russia's crude exports and India 37%. Türkiye is the largest buyer of Russian oil products at 26%.",
        moneyKo:
          "그러나 할인 압박은 계속된다. 2026년 10월 Urals 평균 가격은 배럴당 101.7달러로 EU·영국 상한 44.1달러의 두 배가 넘었음에도 브렌트 대비 23달러 할인됐다. 2026년 7월 미국의 대이란 해상 봉쇄 뒤 중국의 이란산 원유 수입이 30만 배럴/일로 줄자 사우디·러시아산이 그 자리를 메웠고, 사우디는 호르무즈 항로 안정 뒤 점유율을 되찾았다. 2026년 10월 9일 미국과의 디젤 합의(일반면허 135호)로 러시아 디젤 수출이 허용됐지만, 10월 미국 항구에는 러시아 디젤 하역이 0척이었고 6척 중 4척이 브라질로 갔다.",
        moneyEn:
          "Discount pressure continues: in October 2026 Urals averaged USD 101.7 a barrel — more than double the EU and UK cap of USD 44.1 — yet still traded USD 23 below Brent. After the US naval blockade of Iran in July 2026 cut China's Iranian crude imports to 300,000 b/d, Saudi and Russian barrels filled the gap, and Saudi Arabia regained share once Hormuz lanes stabilised. A US diesel deal on 9 October 2026 (General License 135) allowed Russian diesel exports, yet no Russian diesel was unloaded at US ports in October and four of six tankers heading for the US went to Brazil.",
        sources: [S.creaOct, S.indiaHinduBLRecord, S.inssChinaIran, S.dwDieselBrazil],
      },
    ],
    facts: [
      { labelKo: "중국 비중", labelEn: "China share", valueKo: "러시아 수출 30% · 수입 40% (2026 1~7월)", valueEn: "30% of exports · 40% of imports (Jan–Jul 2026)" },
      { labelKo: "위안화 외환 거래", labelEn: "Renminbi FX trading", valueKo: "99.8% (2024-06 이후)", valueEn: "99.8% (after Jun 2024)" },
      { labelKo: "원유 수출처", labelEn: "Crude export buyers", valueKo: "중국 50% · 인도 37% · 튀르키예 5% · EU 5%", valueEn: "China 50% · India 37% · Türkiye 5% · EU 5%" },
      { labelKo: "석유제품 수출처", labelEn: "Oil-product buyers", valueKo: "2026-10 튀르키예 26% · 중국 13% · 브라질 11% · 사우디 8%", valueEn: "Oct 2026: Türkiye 26% · China 13% · Brazil 11% · Saudi 8%" },
      { labelKo: "중국향 할인율", labelEn: "Discount to China", valueKo: "2025-12 14.0% → 2026-03 0.4% → 2026-07 15.6% → 2026-08 5.2%", valueEn: "14.0% Dec 2025 → 0.4% Mar 2026 → 15.6% Jul → 5.2% Aug" },
      { labelKo: "Urals 가격", labelEn: "Urals price", valueKo: "2026-10 $101.7/bbl vs EU·영국 상한 $44.1 · 할인 $23", valueEn: "USD 101.7/bbl in Oct 2026 vs a USD 44.1 cap · USD 23 discount" },
      { labelKo: "인도 교역", labelEn: "India trade", valueKo: "2024-25 $687억 vs 인도 수출 $48.8억", valueEn: "USD 68.7bn in 2024–25 vs USD 4.88bn Indian exports" },
      { labelKo: "미국 디젤 합의", labelEn: "US diesel deal", valueKo: "일반면허 135호 (2026-10-09, 2027-04-07까지) · 10월 미국 항구 하역 0척", valueEn: "General License 135 (9 Oct 2026, to 7 Apr 2027) · zero US port discharges in Oct" },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },

  {
    id: "irn",
    iso: "IRN",
    flag: "🇮🇷",
    nameKo: "이란",
    nameEn: "Iran",
    hubKo: "테헤란",
    hubEn: "Tehran",
    lat: 35.6892,
    lng: 51.389,
    group: "crink",
    roleKo: "CRINK · BRICS·SCO 회원 · 제재 대상국",
    roleEn: "CRINK · BRICS and SCO member · sanctioned state",
    tagsKo: ["러·중 전략동맹 구호(2021·2025)", "중국이 원유 90% 독점", "해상 봉쇄 뒤 수출 정지", "S-400·Su-35 요청"],
    tagsEn: ["Russia and China partnerships (2021, 2025)", "China takes 90% of its oil", "Exports halted after blockade", "S-400 and Su-35 requests"],
    summaryKo:
      "중국·러시아와 전략 동맹을 강조하지만 이란산 원유는 중국이 싼값에 독점해 왔고 미국의 해상 봉쇄 뒤 수출이 사실상 멈췄다. 러시아는 드론·정보는 주지만 S-400·Su-35 인도는 늦어진다.",
    summaryEn:
      "Iran touts strategic partnerships with China and Russia, but China monopolised its crude at a discount and US naval blockade effectively halted its exports. Russia gives drones and intelligence while S-400 and Su-35 deliveries lag.",
    rows: [
      {
        id: "iran-oil-china",
        topicKo: "러·중 전략 동맹 구호 vs 중국의 이란산 원유 독점 · 저가 매입",
        topicEn: "Strategic-partnership rhetoric with Russia and China vs China's cut-price monopoly on Iranian crude",
        wordsKo:
          "이란은 2021년 중국과 25년 전략 협력 협정, 2025년 1월 17일 러시아와 20년 포괄적 전략동반자 조약을 맺고 서방 제재에 맞선다. 두 조약 모두 상호방위 조항은 없고, Carnegie는 양국이 군사동맹을 맺을 뜻이 없다고 해석했다.",
        wordsEn:
          "Iran signed a 25-year strategic cooperation accord with China in 2021 and a 20-year Comprehensive Strategic Partnership Treaty with Russia on 17 January 2025 against Western sanctions. Neither has a mutual-defence clause, and Carnegie reads the Russian treaty as confirming no military alliance.",
        moneyKo:
          "중국은 이란산 원유 수출의 약 90%를 사들이며 할인 폭은 배럴당 8~10달러다. 2025년 중국은 이란산 원유 140만 배럴/일을 수입했고 이는 중국 원유 수입의 약 12%, 이란에 약 312억 달러의 수익(이란 정부 예산의 약 45%)을 안겼다. 2026년 7월 미국의 해상 봉쇄 뒤 중국의 이란산 수입은 7~9월 약 30만 배럴/일로 급감했고, 10월 이란산 원유의 유일한 구매자는 중국이었다.",
        moneyEn:
          "China buys about 90% of Iran's crude exports at a discount of USD 8–10 a barrel. In 2025 it imported about 1.4 mb/d of Iranian oil — around 12% of China's crude imports — providing Tehran with roughly USD 31.2 billion, about 45% of its government budget. After the US naval blockade in July 2026 China's Iranian imports collapsed to about 300,000 b/d in July–September, and in October China was the only buyer of Iranian crude.",
        sources: [S.kremlinIranTreaty, S.carnegieIranTreaty, S.usccChinaIran, S.inssChinaIran, S.jinsaIranRearm],
      },
      {
        id: "iran-russia-arms",
        topicKo: "러시아와 군사 협력 강화 vs S-400 · Su-35 인도 지연 · 전쟁 때문에 제한",
        topicEn: "Closer military cooperation with Russia vs delayed S-400 and Su-35 deliveries and war limits",
        wordsKo:
          "2026년 11월 5일 이란 최고국가안보위원회 모흐센 레자이 비서는 최고지도자 모즈타바 하메네이 명의 서한으로 러시아에 S-400 방공체계를 요청했다. 테헤란은 러시아 Su-35 전투기도 추진 중이며 종전 뒤 인도될 예정이라고 보도됐다.",
        wordsEn:
          "On 5 November 2026 Mohsen Rezaei, secretary of Iran's Supreme National Security Council, sent a letter from Supreme Leader Mojtaba Khamenei requesting Russian S-400 air-defence systems. Tehran is also pursuing Russian Su-35 fighters, reportedly to be delivered after the war ends.",
        moneyKo:
          "러시아는 2026년 3월 이후 이란에 업그레이드된 Geran-2 공격 드론·폭약·위성영상·표적 정보를 제공하고 순항미사일 개발을 돕는 것으로 보도됐다. 그러나 우크라이나 전쟁 때문에 제공 여력은 제한적이다. 2025년 12월 유출 문서에서는 러시아가 이란용 Su-35 16대를 생산 중이며 인도 시점은 2025~2027년이고, 연간 생산 능력은 4~6대에 그친다.",
        moneyEn:
          "Since March 2026 Russia has reportedly supplied upgraded Geran-2 attack drones, explosives, satellite imagery and targeting intelligence and helped Iran develop advanced cruise missiles — but its capacity is limited by the war in Ukraine. Leaked documents in December 2025 showed Russia building 16 Su-35s for Iran for delivery in 2025–2027, with output limited to four to six jets a year.",
        sources: [S.jinsaIranRearm, S.kurdistan24Su35, S.carnegieIranTreaty],
      },
      {
        id: "iran-junior-partner",
        topicKo: "중·러와 함께 미 제재에 맞설 것 vs 재건 자금 · 부품은 중국 의존 · 거래적 관계",
        topicEn: "Facing US sanctions together with China and Russia vs relying on China for money and parts in a transactional tie",
        wordsKo:
          "이란은 중국·러시아와의 전략 조정으로 미국의 압박을 견디겠다는 입장이다. 유엔 안보리에서 중국의 지지는 주로 계속된 원유 구매와 러시아와 함께하는 드론 부품 등 이중용도 물자·위성 정보의 조용한 공급이었다.",
        wordsEn:
          "Iran says it will withstand US pressure through strategic coordination with China and Russia. At the UN Security Council Beijing's support consisted mostly of continued oil purchases and — together with Russia — the quiet supply of dual-use materials such as drone parts and satellite intelligence.",
        moneyKo:
          "중국 기업은 이란에 미사일 추진제 원료 과염소산나트륨과 드론 이중용도 부품을 공급한 것으로 보고됐고, 중국의 직접 무기 제공 범위는 확인되지 않았다. 미국의 해상 봉쇄가 이란 원유 수출을 멈추자 이란은 예산 위기에 빠질 수 있고, 중국은 사우디·러시아산으로 수입을 대체할 수 있다. 이란은 중국·러시아가 실제로는 각자 실리를 우선하는 거래적 관계의 약자 쪽이다.",
        moneyEn:
          "Chinese firms have reportedly supplied Iran with sodium perchlorate, a missile-propellant precursor, and dual-use drone components; the extent of direct Chinese weapons transfers is unconfirmed. With the US naval blockade halting Iranian oil exports, Tehran faces a budget crisis, while China can replace the barrels with Saudi and Russian oil. Iran is the junior partner in transactional ties where China and Russia put their own interests first.",
        sources: [S.stimsonIranWar, S.jinsaIranRearm, S.inssChinaIran, S.csmonitorIran],
      },
    ],
    facts: [
      { labelKo: "중국 비중", labelEn: "China share", valueKo: "이란 원유 수출의 약 90% · 중국 원유 수입의 약 12% (2025)", valueEn: "~90% of Iran's oil exports · ~12% of China's crude imports (2025)" },
      { labelKo: "할인", labelEn: "Discount", valueKo: "배럴당 $8~10", valueEn: "USD 8–10 a barrel" },
      { labelKo: "2025년 중국 수입", labelEn: "China imports in 2025", valueKo: "140만 b/d · 이란 수익 약 $312억 (예산 ~45%)", valueEn: "1.4 mb/d · ~USD 31.2bn for Iran (~45% of budget)" },
      { labelKo: "2026년 분기별 중국 수입", labelEn: "China imports by quarter 2026", valueKo: "1Q 164만 b/d → 2Q 120만 b/d → 7~9월 약 30만 b/d", valueEn: "Q1 1.64 mb/d → Q2 1.2 mb/d → Jul–Sep ~0.3 mb/d" },
      { labelKo: "10월 구매자", labelEn: "October buyers", valueKo: "중국 단독 (Kpler)", valueEn: "China only (Kpler)" },
      { labelKo: "러·이 조약", labelEn: "Russia-Iran treaty", valueKo: "2025-01-17 · 20년 · 상호방위 조항 없음", valueEn: "17 Jan 2025 · 20 years · no mutual-defence clause" },
      { labelKo: "S-400 요청", labelEn: "S-400 request", valueKo: "2026-11-05 최고지도자 명의 서한", valueEn: "5 Nov 2026 letter in the Supreme Leader's name" },
      { labelKo: "Su-35", labelEn: "Su-35", valueKo: "16대 생산 중 · 인도 2025~2027 (연 4~6대)", valueEn: "16 jets being built · delivery 2025–2027 (4–6 a year)" },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },
];

/** 서방 · 동맹권 내부 각자도생 — 핵심 팩트 묶음 5개 */
export const DOUBLE_LEDGER_SELF_HELP: readonly AllianceSelfHelpCard[] = [
  {
    id: "eu-troops",
    glyph: "①",
    titleKo: "유럽 — 미국 보호우산의 조건부화",
    titleEn: "Europe — the US umbrella becomes conditional",
    summaryKo:
      "미국은 유럽에 8만 명 이상을 두고 있지만 ‘NATO 3.0’과 6개월 포스처 리뷰로 재래식 방어의 1차 책임을 유럽에 넘기고 있다. 유럽은 재무장으로 응답하는 동시에 미국이 남아 있을 때 정보·핵 억제·기지 접근을 다시 계산해야 한다.",
    summaryEn:
      "The US keeps more than 80,000 troops in Europe, but ‘NATO 3.0’ and a six-month force-posture review hand primary responsibility for conventional defence to Europe. Europe answers with rearmament while recalculating intelligence, nuclear deterrence and base access.",
    points: [
      {
        labelKo: "미군 재검토",
        labelEn: "US posture review",
        textKo:
          "2026년 6월 헤그세스 미 국방장관은 유럽 주둔 미군·기지·영공 접근을 6개월간 재검토하겠다고 발표했다. 미국의 2026 국방전략은 유럽 동맹이 재래식 방어의 1차 책임을 지고 미국 지원은 ‘중요하지만 더 제한적’이라고 적었다.",
        textEn:
          "In June 2026 US Defense Secretary Hegseth launched a six-month review of US troop levels, bases and airspace access in Europe. The 2026 US National Defense Strategy says European allies should take primary responsibility for conventional defence, with ‘critical but more limited’ US support.",
        sources: [S.eprsEuUsDefence],
      },
      {
        labelKo: "독일 미군 감축",
        labelEn: "US cuts in Germany",
        textKo:
          "2026년 5월 트럼프는 독일에서 미군 5,000명을 빼고 토마호크 배치를 취소했다. 유럽 주둔 미군은 8만 명 이상, 그중 약 3만 8,700명이 독일이다.",
        textEn:
          "In May 2026 Trump announced the withdrawal of 5,000 US troops from Germany and cancelled planned Tomahawk deployments. More than 80,000 US troops are in Europe, about 38,700 of them in Germany.",
        sources: [S.eprsEuUsDefence],
      },
      {
        labelKo: "폴란드 증원 예외",
        labelEn: "Poland's exception",
        textKo:
          "폴란드는 추가 미군 배치를 자청했다. 2026년 9월 미국과 폴란드는 약 1만 명 규모의 영구 주둔을 협상 중이라고 보도됐고, 현재 폴란드 주둔 미군은 약 7,000명이다.",
        textEn:
          "Poland offered locations and funding for more US troops. In September 2026 Politico reported the US and Poland were negotiating basing for around 10,000 troops, up from the current 7,000-strong presence.",
        sources: [S.eprsEuUsDefence],
      },
      {
        labelKo: "유럽 재무장",
        labelEn: "European rearmament",
        textKo:
          "EU는 2025년 3월 ReArm Europe/Readiness 2030으로 2029년까지 8,000억 유로를 방위에 쓰는 계획을 발표했다. SAFE 대출 1,500억 유로와 안정성장협약 탈출조항(GDP 1.5%p 추가)이 핵심이다. NATO는 2035년 GDP 5%(핵심 3.5% + 1.5%) 목표를 세웠다.",
        textEn:
          "In March 2025 the EU presented ReArm Europe/Readiness 2030, aiming to mobilise EUR 800 billion for defence by 2029, built on EUR 150 billion in SAFE loans and a national escape clause worth an extra 1.5% of GDP. NATO set a target of 5% of GDP by 2035 (3.5% core plus 1.5%).",
        sources: [S.ecWhitePaperDefence, S.natoGermanyDefence],
      },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },
  {
    id: "eu-energy",
    glyph: "②",
    titleKo: "유럽 에너지 — 러시아 가스 금지 문턱의 이중장부",
    titleEn: "Europe energy — the double ledger at the door of the Russian gas ban",
    summaryKo:
      "EU는 러시아 LNG를 2027년 1월 1일, 파이프라인 가스를 2027년 9월 30일에 금지한다. 그런데 금지를 앞둔 2026년 11월 EU의 러시아 LNG 수입은 전월보다 84% 늘었다. 헝가리·슬로바키아는 드루즈바 예외로 러시아 원유를 계속 들인다.",
    summaryEn:
      "The EU bans Russian LNG from 1 January 2027 and pipeline gas from 30 September 2027. Yet in November 2026, just before the ban, EU imports of Russian LNG jumped 84% month on month. Hungary and Slovakia keep taking Russian crude under the Druzhba exemption.",
    points: [
      {
        labelKo: "금지 일정",
        labelEn: "Ban timetable",
        textKo:
          "EU는 2026년 1월 26일 러시아 가스 단계적 금지 규정을 채택했다. 단기계약 LNG 금지는 2026년 4월 25일, 장기계약 LNG 금지는 2027년 1월 1일, 파이프라인 가스는 2027년 9월 30일 발효다.",
        textEn:
          "The EU adopted its stepwise Russian gas ban on 26 January 2026: short-term LNG contracts from 25 April 2026, long-term LNG contracts from 1 January 2027, and pipeline gas from 30 September 2027.",
        sources: [S.consiliumGasBan, S.energyEcLng],
      },
      {
        labelKo: "금지 전 급증",
        labelEn: "Surge before the ban",
        textKo:
          "2026년 11월 EU 항구에는 러시아 야말 LNG 18척·130만 톤이 하역돼 10월보다 84% 늘었고 6월 이후 최대다. 프랑스 수입은 47% 늘고 스페인은 2배 이상 늘었다. EU 집행위는 2027년 1월 1일 전까지 장기계약 구매가 합법이라고 확인했다.",
        textEn:
          "In November 2026 EU ports unloaded 18 Yamal LNG cargoes (1.3 million tonnes), 84% more than in October and the most since June. French imports rose 47% and Spain's more than doubled. The Commission confirmed long-term contract purchases remain legal until 1 January 2027.",
        sources: [S.intelliEuLngJump],
      },
      {
        labelKo: "1~10월 반등",
        labelEn: "Jan–Oct rebound",
        textKo:
          "2026년 1~10월 EU의 러시아 LNG 수입은 전년보다 6.7% 늘어 174억 3,000만 ㎥였고, 러시아 LNG 수출의 47%가 EU로 갔다. 파이프라인 가스는 EU 수요의 약 8%를 채운다.",
        textEn:
          "In January–October 2026 EU imports of Russian LNG rose 6.7% year on year to 17.43 bcm, and the EU took 47% of Russia's LNG exports. Pipeline gas covers about 8% of EU demand.",
        sources: [S.intelliTurkGas, S.creaOct],
      },
      {
        labelKo: "드루즈바 예외",
        labelEn: "Druzhba exemption",
        textKo:
          "헝가리·슬로바키아 정유소는 드루즈바 파이프라인 러시아 원유를 계속 받는다. 2026년 1~9월 헝가리 원유 수입의 74.6%가 러시아산이었다.",
        textEn:
          "Refineries in Hungary and Slovakia keep receiving Russian crude through Druzhba. In January–September 2026, 74.6% of Hungary's crude imports were Russian.",
        sources: [S.fitchMol, S.fueloriginHungary],
      },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },
  {
    id: "pacific-burden",
    glyph: "③",
    titleKo: "한국·일본 — 동맹의 청구서: 관세·투자·주둔비",
    titleEn: "Korea and Japan — the alliance bill: tariffs, investment, basing",
    summaryKo:
      "미국은 안보 동맹을 관세와 투자·주둔비로 청구한다. 일본은 15% 관세와 5,500억 달러 투자를 안고 방위비를 3% GDP까지 올렸고, 한국은 15% 관세·3,500억 달러 투자·주둔비 2.5배 인상 압박과 철수 경고를 받았다.",
    summaryEn:
      "Washington bills its security alliances in tariffs, investment and basing costs. Japan carries a 15% tariff and USD 550 billion investment pledge while lifting defence spending to 3% of GDP; Korea faces a 15% tariff, USD 350 billion investment, a 2.5x cost-sharing demand and a withdrawal warning.",
    points: [
      {
        labelKo: "일본 — 관세·투자",
        labelEn: "Japan — tariff and investment",
        textKo:
          "2025년 7월 미일 합의로 미국은 일본산 대부분에 15% 관세를 부과하고 일본은 2029년까지 5,500억 달러를 미국 전략 산업에 투자한다. 2026년 2월 17일 1차 360억 달러 사업이 공개됐다.",
        textEn:
          "Under the July 2025 deal the US imposed a 15% tariff on most Japanese goods and Japan pledged USD 550 billion of investment in US strategic sectors by 2029. The first USD 36 billion tranche was unveiled on 17 February 2026.",
        sources: [S.crsJapan, S.brookingsJapan],
      },
      {
        labelKo: "일본 — 방위비",
        labelEn: "Japan — defence spending",
        textKo:
          "2026년 12월 18일 일본 정부는 5개년 방위비 66조 3,000억 엔(2022년 계획 대비 +54%)을 승인해 2031년까지 GDP의 3%로 올린다. 무기 75% 국내 생산 목표다.",
        textEn:
          "On 18 December 2026 Japan approved a five-year defence plan of JPY 66.3 trillion (54% above the 2022 plan), lifting security spending to 3% of GDP by 2031 and targeting 75% domestic production.",
        sources: [S.bbcJapanDefence],
      },
      {
        labelKo: "한국 — 관세·투자·주둔비",
        labelEn: "Korea — tariffs, investment, basing",
        textKo:
          "한미 합의로 대부분 품목 15% 관세(철강 50%)와 3,500억 달러 대미 전략투자가 적용된다. 2026년 12월 18일 트럼프는 무역적자와 주둔비를 이유로 미군 철수를 경고했고 방위비 분담금 연 30억 달러(현재의 2.5배 이상)를 요구했다. 한국은 핵추진 잠수함(사업비 약 28조 9,000억 원) 승인과 협의 가속을 요청했다.",
        textEn:
          "Under the US-Korea deal most goods face a 15% tariff (steel 50%) and Korea pledges USD 350 billion of strategic investment. On 18 December 2026 Trump warned of troop withdrawal over the trade deficit and basing costs and sought USD 3 billion a year in cost-sharing (over 2.5 times the current level). Korea asked for faster talks on nuclear-powered submarines (about KRW 28.9 trillion).",
        sources: [S.reutersKoreaSummit, S.koreaHeraldSummit, S.keiaKorea, S.mtKoreaSub],
      },
      {
        labelKo: "동맹의 에너지 이중장부",
        labelEn: "Alliance energy double ledger",
        textKo:
          "일본은 사할린-2로 러시아 LNG 수입의 8.9%(2025년)를 유지하고 미국 면제를 2027년 6월까지 연장받았다. 한국은 2026년 1~8월 러시아산 석탄을 34% 더 들여와 러시아가 2위 공급국이 됐다.",
        textEn:
          "Japan keeps 8.9% of its LNG imports from Russia via Sakhalin-2 (2025) and won a US waiver extension to June 2027. Korea imported 34% more Russian coal in January–August 2026, making Russia its second-largest supplier.",
        sources: [S.nhkSakhalinWaiver, S.intelliJapanRussia, S.kyivPostKoreaCoal],
      },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },
  {
    id: "gulf-hedge",
    glyph: "④",
    titleKo: "걸프 — 미국 주둔을 남기고 안보 보험을 추가",
    titleEn: "Gulf — keep US bases, add more security insurance",
    summaryKo:
      "사우디와 UAE는 미군 주둔과 미국 무기를 유지하면서 파키스탄·튀르키예와 방위협약을 맺고 중국 무기·투자로 보험을 늘렸다. UAE는 OPEC까지 탈퇴해 쿼터 밖 생산능력을 쓰려 한다.",
    summaryEn:
      "Saudi Arabia and the UAE keep US basing and arms while adding defence pacts with Pakistan and Türkiye and insurance from Chinese arms and investment. The UAE even left OPEC to use capacity outside a quota.",
    points: [
      {
        labelKo: "메카 3국 협약",
        labelEn: "Makkah pact",
        textKo:
          "2025년 9월 17일 사우디·파키스탄 공동전략방위협약에 이어 2026년 8월 7일 사우디·튀르키예·파키스탄이 메카 공동방위협약(한쪽 공격은 전체 공격)을 맺었다.",
        textEn:
          "After the Saudi–Pakistan joint strategic defence agreement of 17 September 2025, Saudi Arabia, Türkiye and Pakistan signed the Makkah Joint Defence Agreement on 7 August 2026 (an attack on one is an attack on all).",
        sources: [S.uqnSaudiPakistan, S.bbcMakkah, S.aaMakkah],
      },
      {
        labelKo: "중국 무기·투자",
        labelEn: "Chinese arms and investment",
        textKo:
          "중국은 사우디·UAE에 Wing Loong 무인기를, UAE에 L-15 항공기를 공급했다. 2026년 4월 아부다비 왕세자는 베이징에서 청정에너지 중심 24개 무역·투자 협약을 맺었다. 중국은 사우디 원유의 14~25%를 산다.",
        textEn:
          "China has supplied Wing Loong UAVs to Saudi Arabia and the UAE and L-15 aircraft to the UAE. In April 2026 the Abu Dhabi Crown Prince signed 24 trade and investment deals in Beijing focused on clean energy. China buys 14–25% of Saudi crude.",
        sources: [S.orfGulfDec, S.quincySaudi],
      },
      {
        labelKo: "UAE OPEC 탈퇴",
        labelEn: "UAE leaves OPEC",
        textKo:
          "UAE는 2026년 4월 28일 OPEC 탈퇴를 발표해 5월 1일 효력을 냈다. 생산능력 485만 배럴/일이 쿼터 약 350만 배럴/일보다 훨씬 크다.",
        textEn:
          "The UAE announced its OPEC exit on 28 April 2026, effective 1 May. Its capacity of 4.85 mb/d far exceeds its quota of about 3.5 mb/d.",
        sources: [S.meiUaeOpec, S.kplerUaeOpec],
      },
      {
        labelKo: "미국은 여전히 중심",
        labelEn: "The US remains central",
        textKo:
          "미군은 알다프라 공군기지 등에 주둔한다. ORF는 걸프국이 중국에 안보 보장을 기대하지 않으며 미국 의존이 단기간에 바뀌지는 않는다고 평가했다.",
        textEn:
          "US forces remain based at Al Dhafra and elsewhere. ORF assesses that Gulf states have no illusion about China's security role and that their reliance on the US will not change soon.",
        sources: [S.orfGulfDec, S.alhurraShadow],
      },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },
  {
    id: "crink-fracture",
    glyph: "⑤",
    titleKo: "CRINK 내부 — 연대 구호와 거래 조건의 어긋남",
    titleEn: "Inside CRINK — solidarity rhetoric vs the terms of trade",
    summaryKo:
      "중국·러시아·이란은 제재에 맞선다며 한목소리를 내지만 원유 거래에서는 중국이 할인가와 결제 조건을 쥔다. 2026년 7월 미국의 대이란 해상 봉쇄 뒤 중국의 이란산 원유 수입이 30만 배럴/일로 주저앉았고 러시아·사우디가 그 자리를 메웠다.",
    summaryEn:
      "China, Russia and Iran speak as one against sanctions, but in oil trade China sets the discount and payment terms. After the US naval blockade of Iran in July 2026, China's Iranian crude imports collapsed to 300,000 b/d and Russian and Saudi barrels filled the gap.",
    points: [
      {
        labelKo: "중국이 쥔 가격",
        labelEn: "China sets the price",
        textKo:
          "중국은 러시아 원유를 할인가에 사고(2026년 7월 할인 15.6% → 8월 5.2%) 이란산 원유 수입의 약 90%를 배럴당 8~10달러 할인에 들여온다. 이란 정부 예산의 약 45%가 중국으로 가는 원유에서 나온다.",
        textEn:
          "China buys Russian crude at a discount (15.6% in July 2026, narrowing to 5.2% in August) and takes about 90% of Iran's crude exports at USD 8–10 a barrel off. About 45% of Iran's government budget comes from oil sold to China.",
        sources: [S.gaidarTrade, S.usccChinaIran],
      },
      {
        labelKo: "결제 병목",
        labelEn: "Payment bottlenecks",
        textKo:
          "중국 대형 국유은행은 2차 제재를 피해 러시아 결제를 줄였고, 러시아 수입업체는 UAE·튀르키예 중개업체로 우회한다. 러시아는 인도와 2024-25년 687억 달러를 거래했지만 인도 수출은 48.8억 달러에 그쳐 루피가 쌓이기만 한다.",
        textEn:
          "Major Chinese state banks cut Russian payments to dodge secondary sanctions, and Russian importers route through the UAE and Türkiye. Russia traded USD 68.7 billion with India in 2024–25, but Indian exports were only USD 4.88 billion, leaving rupees piling up.",
        sources: [S.scmpChinaRussiaPayments, S.usccChinaRussia, S.kyivPostIndiaRussia],
      },
      {
        labelKo: "봉쇄 뒤 줄바꿈",
        labelEn: "Rewiring after the blockade",
        textKo:
          "2026년 7월 미국의 해상 봉쇄 뒤 이란의 원유 수출은 사실상 멈췄고 중국의 이란산 수입은 7~9월 약 30만 배럴/일로 떨어졌다. 사우디·러시아산이 중국의 빈자리를 채웠다.",
        textEn:
          "After the July 2026 US naval blockade Iran's oil exports effectively stopped and China's Iranian imports fell to about 300,000 b/d in July–September. Saudi and Russian barrels filled the gap in China.",
        sources: [S.inssChinaIran, S.jinsaIranRearm],
      },
      {
        labelKo: "무기와 정보는 늦게",
        labelEn: "Arms and intelligence arrive late",
        textKo:
          "러시아는 이란에 드론·위성정보·표적정보를 제공했지만 S-400 요청(2026-11-05)과 Su-35 16대 인도는 종전 뒤로 미뤄지고 있다. 유출 문서 기준 Su-35는 연 4~6대 생산 능력이 한계다.",
        textEn:
          "Russia provided drones, satellite imagery and targeting intelligence, but Iran's S-400 request of 5 November 2026 and the 16 Su-35s are pushed back until after the war; leaked documents put Su-35 output at four to six jets a year.",
        sources: [S.jinsaIranRearm, S.kurdistan24Su35],
      },
    ],
    asOf: DOUBLE_LEDGER_AS_OF,
  },
];

export const DOUBLE_LEDGER_COUNTRY_BY_ID: Readonly<Record<string, DoubleLedgerCountry>> = Object.fromEntries(
  DOUBLE_LEDGER_COUNTRIES.map((c) => [c.id, c]),
);

export const DOUBLE_LEDGER_COUNTRY_BY_ISO: Readonly<Record<string, DoubleLedgerCountry>> = Object.fromEntries(
  DOUBLE_LEDGER_COUNTRIES.map((c) => [c.iso, c]),
);

export function doubleLedgerCountryById(id: string | null | undefined): DoubleLedgerCountry | null {
  if (!id) return null;
  return DOUBLE_LEDGER_COUNTRY_BY_ID[id] ?? null;
}

export function doubleLedgerCountryByIso(iso: string | null | undefined): DoubleLedgerCountry | null {
  if (!iso) return null;
  return DOUBLE_LEDGER_COUNTRY_BY_ISO[iso.toUpperCase()] ?? null;
}

export function doubleLedgerCountriesByGroup(group: DoubleLedgerGroup): DoubleLedgerCountry[] {
  return DOUBLE_LEDGER_COUNTRIES.filter((c) => c.group === group);
}

/** 나라 카드의 행별 출처를 URL 기준으로 중복 없이 모은다 */
export function doubleLedgerCountrySources(country: DoubleLedgerCountry): DoubleLedgerSource[] {
  const seen = new Set<string>();
  const out: DoubleLedgerSource[] = [];
  for (const row of country.rows) {
    for (const source of row.sources) {
      if (seen.has(source.url)) continue;
      seen.add(source.url);
      out.push(source);
    }
  }
  return out;
}

/** 각자도생 묶음 카드의 포인트별 출처를 URL 기준으로 중복 없이 모은다 */
export function selfHelpCardSources(card: AllianceSelfHelpCard): DoubleLedgerSource[] {
  const seen = new Set<string>();
  const out: DoubleLedgerSource[] = [];
  for (const point of card.points) {
    for (const source of point.sources) {
      if (seen.has(source.url)) continue;
      seen.add(source.url);
      out.push(source);
    }
  }
  return out;
}

/** 전체 화면에 적는 확인된 출처 총수(중복 URL 제외) */
export const DOUBLE_LEDGER_SOURCE_COUNT: number = (() => {
  const urls = new Set<string>();
  for (const country of DOUBLE_LEDGER_COUNTRIES) {
    for (const source of doubleLedgerCountrySources(country)) urls.add(source.url);
  }
  for (const card of DOUBLE_LEDGER_SELF_HELP) {
    for (const source of selfHelpCardSources(card)) urls.add(source.url);
  }
  return urls.size;
})();

/** 전체 행 수 */
export const DOUBLE_LEDGER_ROW_COUNT: number = DOUBLE_LEDGER_COUNTRIES.reduce((n, c) => n + c.rows.length, 0);
