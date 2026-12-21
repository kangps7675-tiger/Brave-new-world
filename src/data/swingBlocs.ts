/**
 * 스윙 · BRICS+ 핵심국 — 지구본 「스윙 및 브릭스」 진영 모드와 상황실 「스윙 · BRICS+」 탭의 단일 자료.
 *
 * 이 묶음은 서방 / 반서방처럼 **대항 구도**가 아니다. 어느 한쪽 편에 붙지 않고 실리·줄타기로
 * 제재 참여/우회, 결제 통화, 해협·원자재, 양다리 방산 거래에서 캐스팅보트를 쥔 비동맹·BRICS+
 * 핵심국을 한 묶음으로 놓는다.
 *
 * 지키는 것
 *  - 100% 팩트 기준. 모든 수치·날짜에 확인된 출처(공식·1차·신뢰 매체)를 붙인다.
 *  - 없는 값은 지어내지 않는다. 확인 시점(asOf)을 함께 적는다.
 *  - 연관 시장 심볼은 참고용이며 매수·매도 의견이 아니다(투자 권유 아님).
 *  - 출처 URL은 2026-12-21 기준 실제 HTTP 200(또는 크롤러 정상 수신)을 확인한 주소만 싣는다.
 */

export type SwingBlocId = "ind" | "sau" | "are" | "tur" | "bra" | "idn" | "zaf" | "egy";

export type SwingBlocBilingual = { ko: string; en: string };

export type SwingBlocSourceKind = "official" | "primary" | "reliable";

export type SwingBlocSource = {
  labelKo: string;
  labelEn: string;
  url: string;
  /** official=정부·국제기구·공공기관 / primary=1차 통계·보고서·법원·의회 기록 / reliable=통신·주요 매체 */
  kind: SwingBlocSourceKind;
};

export type SwingBlocFact = {
  labelKo: string;
  labelEn: string;
  valueKo: string;
  valueEn: string;
};

export type SwingBlocSymbol = {
  /** 마켓 참고 심볼 (Yahoo Finance 표기) */
  symbol: string;
  kind: "etf" | "fx" | "future";
  labelKo: string;
  labelEn: string;
};

export type SwingBlocDeep = {
  /** 정체성·공식 입장 */
  stance: SwingBlocBilingual[];
  /** 제재 참여/우회·결제 통화·이중용도 수출 통제 */
  sanctions: SwingBlocBilingual[];
  /** 양다리 방산·안보 교차 거래 */
  defense: SwingBlocBilingual[];
  /** 원자재·해협·공급망 지렛대 */
  leverage: SwingBlocBilingual[];
};

export type SwingBlocCountry = {
  id: SwingBlocId;
  iso: string;
  flag: string;
  nameKo: string;
  nameEn: string;
  /** 지구본 포커스·상황실 이동에 쓰는 거점(수도) */
  hubKo: string;
  hubEn: string;
  lat: number;
  lng: number;
  tagsKo: string[];
  tagsEn: string[];
  deep: SwingBlocDeep;
  facts: SwingBlocFact[];
  symbols: SwingBlocSymbol[];
  sources: SwingBlocSource[];
  /** 자료 확인 기준 시점 */
  asOf: string;
};

export const SWING_BLOC_AS_OF = "2026-12";

/** 화면에 항상 함께 놓는 안내 — 진영 대항 구도와 다른 성격, 투자 권유 아님 */
export const SWING_BLOC_DISCLAIMER = {
  ko: "서방 / 반서방의 대항 구도와 다른 축입니다. 어느 진영에도 붙지 않고 실리·줄타기로 캐스팅보트를 쥔 비동맹·BRICS+ 핵심국을 한 묶음으로 정리합니다. 연관 참고 심볼은 시장 참고용이며 매수·매도 의견이 아닙니다.",
  en: "A separate axis from the adversarial West / Anti-West blocs: non-aligned and BRICS+ swing states that hedge across camps and hold casting votes through sanctions workarounds, payment currencies, chokepoints and resources. Market symbols are reference-only and not buy/sell advice.",
} as const;

export const SWING_BLOC_MODE_LABEL = {
  ko: "스윙 및 브릭스",
  en: "Swing · BRICS+",
} as const;

export const SWING_BLOC_COUNTRIES: readonly SwingBlocCountry[] = [
  /* ── 인도 ─────────────────────────────────────────────────────── */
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
    tagsKo: ["QUAD", "BRICS 창립", "SCO", "전략적 자율성"],
    tagsEn: ["QUAD", "BRICS founding", "SCO", "Strategic autonomy"],
    deep: {
      stance: [
        {
          ko: "BRICS 창립 회원이자 QUAD(미·일·호·인) 회원으로, 어느 한쪽 동맹에 묶이지 않고 '전략적 자율성'을 내세운다. 서방의 대러 제재에는 동참하지 않았고, 러시아산 원유를 G7 가격 상한(배럴당 60달러) 밖에서 사들였다.",
          en: "A BRICS founding member and a QUAD (US–Japan–Australia–India) member that keeps 'strategic autonomy' rather than joining either camp. It did not join Western sanctions on Russia and kept buying Russian crude outside the G7 USD 60/bbl price cap.",
        },
        {
          ko: "미국은 2025년 8월 인도산 제품에 25% 상호관세와 러시아산 원유 구매 명목의 25% 추가관세를 합쳐 50%를 매겼고, 2026년 9월 18일 서명된 '린지 그레이엄 러시아·이란 제재법'(Graham Act)은 러시아산 원유 구매국에 최대 100% 관세를 걸 수 있게 했다. 미국은 2026년 10월 17일 인도에 대한 이 관세 부과를 잠시 보류했다.",
          en: "In August 2025 the US stacked a 25% reciprocal tariff and a 25% penalty for Russian oil purchases to 50% on Indian goods. The Lindsey O. Graham Sanctioning Russia and Iran Act, signed on 18 September 2026, enables tariffs of up to 100% on buyers of Russian oil; Washington held off applying it to India on 17 October 2026.",
        },
      ],
      sanctions: [
        {
          ko: "인도는 서방의 대러 제재와 가격 상한에 참여하지 않는다. 러시아산 원유 비중은 FY2022-23 21.6% → FY2023-24 35.9% → FY2024-25 35.8%로 뛰었고, 2026년에는 7월 51%까지 올랐다가 8월 44%로 내렸다. 2026년 10월 러시아산 수입은 약 180만 배럴/일로 7월 정점(약 270만 배럴/일)보다 줄었다.",
          en: "India does not take part in Western sanctions or the price cap. Russia's share of Indian crude imports jumped from 21.6% in FY2022-23 to 35.9% in FY2023-24 and 35.8% in FY2024-25, rose to 51% in July 2026 and eased to 44% in August 2026. In October 2026 Russian crude imports ran at about 1.8 million b/d, down from a July peak near 2.7 million b/d.",
        },
        {
          ko: "결제는 루피-루블이 아니라 디르함 쪽이다. 인도 준비은행(RBI)이 2022년 7월 특별 루피 보스트로 계좌(SRVA) 제도를 열었지만, 국영 정유사는 주로 UAE 기반 트레이더를 거쳐 UAE 디르함(AED)으로 결제해 왔고 루피-루블 직거래 메커니즘은 정착하지 않았다. FY2024-25 러시아산 수입은 638억 4,000만 달러로 수입의 78%가 원유였다.",
          en: "Settlement runs through the dirham rather than rupee–rouble. The Reserve Bank of India opened Special Rupee Vostro Accounts (SRVA) in July 2022, but state refiners have mostly bought via UAE-based traders and paid in UAE dirhams; a direct rupee–rouble mechanism has not taken hold. In FY2024-25 imports from Russia were USD 63.84 billion, 78% of it crude.",
        },
        {
          ko: "2025년 10월 22일 미국이 로스네프트와 루코일(러시아산 수입의 약 60%)을 제재하자 민간 정유사(릴라이언스·나야라)가 직격을 받았고, 인도는 미국·서아프리카·남미산으로 물량을 갈아타며 원유 수입액이 2026년 9월 한 달에만 31.6% 늘었다(154억 달러, 인도 바스켓 116.09달러/배럴).",
          en: "When the US sanctioned Rosneft and Lukoil on 22 October 2025 (about 60% of Russian supplies to India), private refiners Reliance and Nayara took the direct hit. India shifted to US, West African and South American barrels; its crude import bill jumped 31.6% in September 2026 alone to USD 15.4 billion, on an Indian basket of USD 116.09/bbl.",
        },
      ],
      defense: [
        {
          ko: "러시아 S-400 '수다르샨 차크라' 5개 대대를 2018년 54억 3,000만 달러에 계약했다. 4번째 대대가 2026년 5월 도착했고 5번째는 2027년 예정이다. 2026년 2월 국방획득위원회(DAC)는 S-400 미사일 288기(1,000억 루피) 추가 도입 필요성을 승인했다. 미국의 CAATSA 제재 대상이 되지 않았다.",
          en: "India signed a USD 5.43 billion deal in 2018 for five S-400 'Sudarshan Chakra' squadrons. The fourth arrived in May 2026 and the fifth is due in 2027. In February 2026 the Defence Acquisition Council cleared a need for 288 more S-400 missiles (INR 10,000 crore). India has not been sanctioned under US CAATSA.",
        },
        {
          ko: "반대편에서는 미국 무기도 같이 산다. 2024년 10월 31기 MQ-9B(해군 씨가디언 15기, 육·공군 스카이가디언 16기)를 약 35억 달러에 계약했고 인도는 2029년 1월~2030년 9월 순차 인도 예정이다. 그 공백을 메우려 2026년 8월 무장하지 않은 씨가디언 2기를 30개월(약 19억 4,300만 루피) 임차했다.",
          en: "On the other side, India also buys US arms: in October 2024 it signed a roughly USD 3.5 billion deal for 31 MQ-9Bs (15 Navy Sea Guardians and 16 Sky Guardians for the Army and Air Force), with deliveries from January 2029 to September 2030. To bridge the gap it leased two unarmed Sea Guardians for 30 months in August 2026 (about INR 1.943 billion).",
        },
      ],
      leverage: [
        {
          ko: "세계 3대 원유 소비국이고 원유 수요의 약 89%를 수입에 기댄다. 원유 수입 물량의 절반 이상이 호르무즈·말라카 해협을 지나므로, 미국·사우디·UAE·러시아 사이에서 구매처를 바꾸는 것 자체가 가격 협상 지렛대다.",
          en: "India is the world's third-largest crude consumer and imports about 89% of its needs. More than half of its crude passes the Strait of Hormuz and the Strait of Malacca, so switching between US, Saudi, UAE and Russian barrels is itself pricing leverage.",
        },
        {
          ko: "정유 능력은 러시아산 원유를 정제해 유럽·아시아로 파는 정제 마진 지렛대가 된다. 미국 제재 이후에는 미국산 원유 수입 비중이 2025년 10월 10.7%까지 오르며 '러시아 대신 미국' 카드를 쓰고 있다.",
          en: "Refining capacity lets India buy discounted Russian crude and sell refined products into Europe and Asia. After US sanctions, US crude rose to 10.7% of Indian imports in October 2025 — a 'US instead of Russia' card.",
        },
      ],
    },
    facts: [
      { labelKo: "원유 수입 의존도", labelEn: "Crude import dependence", valueKo: "약 89% · 세계 3대 소비국", valueEn: "~89% · world's 3rd-largest consumer" },
      { labelKo: "러시아산 비중", labelEn: "Russian share of imports", valueKo: "FY24-25 35.8% → 2026-07 51% → 2026-08 44%", valueEn: "FY24-25 35.8% → Jul 2026 51% → Aug 2026 44%" },
      { labelKo: "러시아산 원유 물량", labelEn: "Russian crude volume", valueKo: "2026-10 약 180만 b/d (7월 정점 약 270만 b/d)", valueEn: "~1.8 mb/d in Oct 2026 (July peak ~2.7 mb/d)" },
      { labelKo: "미국 관세", labelEn: "US tariffs", valueKo: "2025-08 50% (25%+25%) · 2026-09-18 Graham Act (최대 100%) · 2026-10-17 인도 보류", valueEn: "50% in Aug 2025 (25%+25%) · Graham Act signed 18 Sep 2026 (up to 100%) · India held off 17 Oct 2026" },
      { labelKo: "S-400", labelEn: "S-400", valueKo: "2018년 $5.43B · 5개 대대 중 4번째 2026-05 도착 · 5번째 2027년", valueEn: "USD 5.43B in 2018 · 4th of 5 squadrons arrived May 2026 · 5th due 2027" },
      { labelKo: "MQ-9B", labelEn: "MQ-9B", valueKo: "31기 약 $3.5B · 인도 2029-01~2030-09 · 2026-08 2기 추가 임차", valueEn: "31 aircraft ~USD 3.5B · deliveries Jan 2029–Sep 2030 · 2 more leased Aug 2026" },
      { labelKo: "결제 통화", labelEn: "Payment currency", valueKo: "RBI SRVA(2022-07) · 실제 원유 대금은 주로 UAE 디르함(AED)", valueEn: "RBI SRVA (Jul 2022) · crude mostly settled in UAE dirhams (AED)" },
    ],
    symbols: [
      { symbol: "INDA", kind: "etf", labelKo: "iShares MSCI 인도 ETF", labelEn: "iShares MSCI India ETF" },
      { symbol: "SMIN", kind: "etf", labelKo: "iShares MSCI 인도 스몰캡 ETF", labelEn: "iShares MSCI India Small-Cap ETF" },
      { symbol: "USDINR=X", kind: "fx", labelKo: "미국 달러·인도 루피", labelEn: "USD / INR" },
      { symbol: "BZ=F", kind: "future", labelKo: "브렌트유 선물", labelEn: "Brent Crude futures" },
    ],
    sources: [
      { labelKo: "Carnegie Endowment — 미국 제재·관세가 인도의 러시아산 원유 수입에 미친 영향 (2025-11-20)", labelEn: "Carnegie Endowment — US sanctions, tariffs and India's Russian oil imports (20 Nov 2025)", url: "https://carnegieendowment.org/india/posts/2025/11/the-impact-of-us-sanctions-and-tariffs-on-indias-russian-oil-imports", kind: "primary" },
      { labelKo: "Hindustan Times — 인도 정유사 선제 대응과 그레이엄법 유예 (2026-10-17)", labelEn: "Hindustan Times — Indian refiners de-risked; Graham Act waiver (17 Oct 2026)", url: "https://www.hindustantimes.com/india-news/indian-refiners-de-risked-in-advance-trumps-russia-sanctions-waiver-a-temporary-relief-experts-101792229670063.html", kind: "reliable" },
      { labelKo: "Reserve Bank of India — 인도 루피 무역 결제(SRVA) 고시 (2022-07-11)", labelEn: "Reserve Bank of India — International Trade Settlement in INR / SRVA circular (11 Jul 2022)", url: "https://rbi.org.in/Scripts/NotificationUser.aspx?Id=12358", kind: "official" },
      { labelKo: "Livemint — 루피-루블 대신 디르함 결제 (2025-07-11)", labelEn: "Livemint — rupee–rouble plan stalls; dirhams used instead (11 Jul 2025)", url: "https://www.livemint.com/industry/energy/india-russia-oil-imports-rupee-rouble-payment-dirham-uae-oil-prices-china-yuan-11752065196437.html", kind: "reliable" },
      { labelKo: "The Hindu — S-400 4번째 대대 도착 (2026-06-03)", labelEn: "The Hindu — fourth S-400 squadron delivered (3 Jun 2026)", url: "https://www.thehindu.com/news/national/russia-delivers-fourth-squadron-of-ai-enabled-s-400-air-defence-system/article71058282.ece", kind: "reliable" },
      { labelKo: "The Hindu — S-400 잔여 인도·288기 추가 필요성 승인 (2026-03-26)", labelEn: "The Hindu — S-400 remaining deliveries; 288 extra missiles cleared (26 Mar 2026)", url: "https://www.thehindu.com/news/national/s-400-deliveries-accelerated-as-india-enhances-air-defence-capability/article70788576.ece", kind: "reliable" },
      { labelKo: "The Hindu — MQ-9B 31기 계약·2029~2030년 인도 (2024-10-17)", labelEn: "The Hindu — 31 MQ-9B contract, deliveries 2029–2030 (17 Oct 2024)", url: "https://www.thehindu.com/news/national/mq-9b-armed-uavs-to-be-delivered-by-2030/article68761650.ece", kind: "reliable" },
      { labelKo: "Petroleum Planning & Analysis Cell (인도 석유기획분석국) — 원유 수입·수출 통계", labelEn: "Petroleum Planning & Analysis Cell (India) — crude import/export statistics", url: "https://ppac.gov.in/import-export", kind: "official" },
    ],
    asOf: SWING_BLOC_AS_OF,
  },

  /* ── 사우디아라비아 ───────────────────────────────────────────── */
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
    tagsKo: ["OPEC+ 8", "BRICS 초청국(지위 논쟁)", "미국 안보 파트너", "중국·러시아 병행"],
    tagsEn: ["OPEC+ eight", "BRICS invited (status disputed)", "US security partner", "China–Russia hedging"],
    deep: {
      stance: [
        {
          ko: "미국과는 주된 안보 파트너지만 중국·러시아와도 병행한다. 2023년 3월 중국 중재로 이란과 외교 관계를 복원했고, OPEC+ 안에서는 러시아와 함께 감산·증산을 조율한다. 서방의 대러 제재에는 동참하지 않는다.",
          en: "Saudi Arabia is the US's principal security partner yet hedges with China and Russia: it restored ties with Iran in March 2023 under Chinese mediation and coordinates OPEC+ supply moves with Russia. It does not join Western sanctions on Russia.",
        },
        {
          ko: "BRICS 지위는 애매하다. 2023년 요하네스버그 정상회담에서 2024년 1월 1일자 가입 초청을 받았고, 2026년 BRICS 의장국(인도)은 사우디를 포함한 11개 회원국으로 적는다. 그러나 사우디 정부는 여러 회의에서 스스로를 '초청국'으로 표현해 왔고, 로이터는 2026년 9월 12일 사우디가 아직 가입하지 않았다고 보도했다.",
          en: "Saudi Arabia's BRICS status is ambiguous. It was invited at the 2023 Johannesburg summit to join from 1 January 2024, and the 2026 BRICS chair (India) counts it among 11 full members. Yet Saudi statements at several meetings have called it an 'invited country', and Reuters reported on 12 September 2026 that Riyadh had yet to join.",
        },
        {
          ko: "안보는 다각화 중이다. 2025년 9월 17일 파키스탄과 공동전략방위협약(한쪽에 대한 공격은 양쪽에 대한 공격)을 맺었고, 2026년 8월 7일 사우디·튀르키예·파키스탄 3국은 메카 공동방위협약(3국 중 한쪽에 대한 무력 공격은 전체에 대한 공격)을 체결했다.",
          en: "Security is diversifying. On 17 September 2025 Saudi Arabia and Pakistan signed a joint strategic defence agreement (an attack on one is an attack on both); on 7 August 2026 Saudi Arabia, Türkiye and Pakistan signed the Makkah Joint Defence Agreement (an armed attack on any one is an attack on all three).",
        },
      ],
      sanctions: [
        {
          ko: "대러 제재 미참여. OPEC+에서 러시아와 짝을 이뤄 감산·증산을 결정해 왔고, 2025년 OPEC+ 산유량은 세계 원유 생산의 약 46%(UAE 제외 시 약 42%)를 차지했다. 서방이 러시아산 원유를 제재해도 사우디의 감산·증산 결정이 유가를 다시 잡는 구조다.",
          en: "No Western sanctions on Russia. Saudi Arabia pairs with Russia inside OPEC+; OPEC+ produced about 46% of world crude oil in 2025 (about 42% without the UAE). Even as Western sanctions target Russian oil, OPEC+ supply decisions reset prices.",
        },
        {
          ko: "결제 통화는 달러 고정(리얄)이 기본이고, 원유 수출 대금은 달러·유로 위주다. BRICS 가입 여부를 확정하지 않은 것과 맞물려, 달러 밖 결제 전환보다는 OPEC+ 가격 결정권으로 지렛대를 잡는다.",
          en: "Settlement stays overwhelmingly in dollars (the riyal is pegged), and oil revenue is mostly in dollars and euros. Together with its unresolved BRICS status, Riyadh leans on OPEC+ pricing power rather than a dollar-free payment switch.",
        },
      ],
      defense: [
        {
          ko: "미국이 주된 무기 공급국이자 안보 파트너다. 다만 미국의 안보 공약에 대한 신뢰가 흔들린 뒤 2025~2026년에 파키스탄·튀르키예와 잇따라 상호방위 협약을 맺어 안보 보험을 다변화했다.",
          en: "The United States remains the main arms supplier and security partner. But as trust in US guarantees wavered, Riyadh layered insurance by signing mutual-defence pacts with Pakistan (2025) and with Türkiye and Pakistan (2026).",
        },
        {
          ko: "중국과는 2023년 이란 화해 중재 이후 경제·기술(에너지·AI·리뉴어블) 쪽 협력이 커졌지만, 중국은 사우디에 안보 보장을 주지 않는다. 러시아와는 에너지(OPEC+) 협력이 중심이다.",
          en: "With China, economic and tech ties (energy, AI, renewables) expanded after mediation that restored Saudi–Iran ties in 2023, but Beijing gives no security guarantee. With Russia, cooperation is focused on energy inside OPEC+.",
        },
      ],
      leverage: [
        {
          ko: "세계 최대 원유 수출국이다. 2025년 생산은 930만 배럴/일(세계 2위), 유효 생산능력은 1,160만 배럴/일이다. 2026년 11월에는 10월 1,056만 배럴/일에서 930만 배럴/일로 10% 넘게 줄였고, OPEC+는 수출 위협이 풀릴 때까지 쿼터 결정을 미뤄 2027년 6월 회의로 넘겼다.",
          en: "The world's largest oil exporter. In 2025 Saudi Arabia produced 9.3 mb/d (second only to the US) with 11.6 mb/d of effective capacity. Output fell more than 10% from 10.56 mb/d in October 2026 to 9.30 mb/d in November, and OPEC+ deferred quota decisions until its June 2027 meeting.",
        },
        {
          ko: "호르무즈 우회 능력이 상대적으로 크다. 동서 송유관은 700만 배럴/일을 홍해 얀부로 보낼 수 있고 이 가운데 500만 배럴/일이 수출용이다. 2026년 2월 28일 시작된 대이란 전쟁과 호르무즈 사실상 봉쇄 뒤 사우디와 UAE만 호르무즈 밖으로 원유를 우회할 수 있었다.",
          en: "Saudi Arabia can reroute relatively large volumes around Hormuz: its 7 mb/d East–West pipeline reaches Yanbu on the Red Sea, with 5 mb/d available for exports. After the war with Iran began on 28 February 2026 and Hormuz was effectively closed, only Saudi Arabia and the UAE in the region could reroute crude outside the strait.",
        },
        {
          ko: "홍해 위협은 새 약점이다. 2026년 7월 이후 예멘 후티의 홍해 선박·에너지 공격이 커졌고, 11월 말에는 아람코 지잔 정유소가 표적이 됐다. 호르무즈 봉쇄에 편승해 우회로마저 위협받는 상황이다.",
          en: "Red Sea threats are a new weak point: Houthi attacks on shipping and energy infrastructure have grown since July 2026, and Aramco's Jazan refinery was targeted in late November. The Hormuz closure has been compounded by threats to the bypass itself.",
        },
      ],
    },
    facts: [
      { labelKo: "원유 생산", labelEn: "Crude production", valueKo: "2025년 930만 b/d (세계 2위) · 유효 능력 1,160만 b/d", valueEn: "9.3 mb/d in 2025 (2nd globally) · 11.6 mb/d effective capacity" },
      { labelKo: "2026년 11월 생산", labelEn: "November 2026 output", valueKo: "930만 b/d (10월 1,056만 b/d에서 10%+ 감소)", valueEn: "9.30 mb/d (down >10% from 10.56 mb/d in October)" },
      { labelKo: "OPEC·OPEC+ 비중", labelEn: "OPEC / OPEC+ share", valueKo: "OPEC 35% · OPEC+ 46% (2025, UAE 포함)", valueEn: "OPEC 35% · OPEC+ 46% of world crude in 2025 (incl. UAE)" },
      { labelKo: "동서 송유관", labelEn: "East–West pipeline", valueKo: "700만 b/d 용량 · 수출용 500만 b/d (억부)", valueEn: "7 mb/d capacity · 5 mb/d for exports (Yanbu)" },
      { labelKo: "BRICS", labelEn: "BRICS", valueKo: "2023년 초청 · 2026 의장국 문서엔 회원 11개국 · 사우디는 '초청국' 표현 병용(2026-09 로이터: 아직 미가입)", valueEn: "Invited 2023 · 2026 chair lists 11 members · Saudi also uses 'invited country'; Reuters (12 Sep 2026) says not yet joined" },
      { labelKo: "방위 협약", labelEn: "Defence pacts", valueKo: "사우디-파키스탄 (2025-09-17) · 사우디·튀르키예·파키스탄 메카 협약 (2026-08-07)", valueEn: "Saudi–Pakistan (17 Sep 2025) · Saudi–Türkiye–Pakistan Makkah pact (7 Aug 2026)" },
    ],
    symbols: [
      { symbol: "KSA", kind: "etf", labelKo: "iShares MSCI 사우디아라비아 ETF", labelEn: "iShares MSCI Saudi Arabia ETF" },
      { symbol: "SAR=X", kind: "fx", labelKo: "미국 달러·사우디 리얄", labelEn: "USD / SAR" },
      { symbol: "BZ=F", kind: "future", labelKo: "브렌트유 선물", labelEn: "Brent Crude futures" },
    ],
    sources: [
      { labelKo: "U.S. EIA — UAE의 OPEC+ 탈퇴로 줄어든 OPEC·OPEC+ 비중 (2026-06-23)", labelEn: "U.S. EIA — UAE's exit from OPEC+ and the group's share (23 Jun 2026)", url: "https://www.eia.gov/todayinenergy/detail.php?id=67804", kind: "official" },
      { labelKo: "U.S. EIA — World Oil Transit Chokepoints (2026-03-03)", labelEn: "U.S. EIA — World Oil Transit Chokepoints (3 Mar 2026)", url: "https://www.eia.gov/international/analysis/special-topics/World_Oil_Transit_Chokepoints", kind: "official" },
      { labelKo: "Al-Monitor / Reuters — 사우디 11월 생산 감소·OPEC+ 쿼터 연기 (2026-12-15)", labelEn: "Al-Monitor / Reuters — Saudi November output fall; OPEC+ quotas deferred (15 Dec 2026)", url: "https://www.al-monitor.com/originals/2026/12/saudi-arabia-says-opec-quotas-hold-until-export-threats-ease", kind: "reliable" },
      { labelKo: "Baird Maritime / Reuters — OPEC+ 수출 차질 종료까지 쿼터 유보 (2026-12-15)", labelEn: "Baird Maritime / Reuters — OPEC+ holds quotas until export disruptions ease (15 Dec 2026)", url: "https://www.bairdmaritime.com/offshore/drilling-production/opec-will-not-set-quotas-until-export-disruptions-end-saudi-says", kind: "reliable" },
      { labelKo: "أم القرى (사우디 공식 관보) — 사우디·파키스탄 공동전략방위협약 공동성명 (2025-09-22)", labelEn: "Umm Al-Qura (Saudi official gazette) — Saudi–Pakistan joint strategic defence agreement (22 Sep 2025)", url: "https://uqn.gov.sa/details?p=27474", kind: "official" },
      { labelKo: "BBC — 사우디·튀르키예·파키스탄 메카 공동방위협약 (2026-08-07)", labelEn: "BBC — Saudi, Türkiye, Pakistan sign Makkah joint defence pact (7 Aug 2026)", url: "https://www.bbc.com/news/articles/c30418m4mj4o", kind: "reliable" },
      { labelKo: "Anadolu Agency — 메카 공동방위협약 (2026-08-07)", labelEn: "Anadolu Agency — Mecca joint defence agreement (7 Aug 2026)", url: "https://www.aa.com.tr/en/world/turkiye-saudi-arabia-pakistan-sign-joint-defense-agreement-at-mecca-summit/4021069", kind: "reliable" },
      { labelKo: "ORF — 사우디의 BRICS·OPEC+ 다중 정렬 전략 (2026-01-21)", labelEn: "ORF — Saudi Arabia's multi-alignment through BRICS and OPEC+ (21 Jan 2026)", url: "https://www.orfonline.org/english/expert-speak/saudi-arabia-s-multi-alignment-strategy-through-brics-and-opec", kind: "primary" },
      { labelKo: "Wikipedia — Member states of BRICS: 사우디 지위 경과 (2026-12-14 갱신)", labelEn: "Wikipedia — Member states of BRICS: Saudi status timeline (updated 14 Dec 2026)", url: "https://en.wikipedia.org/wiki/Member_states_of_BRICS", kind: "reliable" },
    ],
    asOf: SWING_BLOC_AS_OF,
  },

  /* ── 아랍에미리트 ────────────────────────────────────────────── */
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
    tagsKo: ["BRICS 회원", "OPEC 탈퇴(2026-05)", "미국·중국 병행", "디르함 달러 페그"],
    tagsEn: ["BRICS member", "Left OPEC (May 2026)", "US–China hedging", "USD-pegged dirham"],
    deep: {
      stance: [
        {
          ko: "2024년 1월 BRICS 정식 가입(신개발은행엔 2021년 10월 가입)과 미국 안보 파트너 관계를 동시에 유지한다. 서방의 대러 제재에는 동참하지 않았고, 두바이를 러시아 자금·환적·그림자 선단의 허브로 열어 둔 대가로 미국·EU의 압박을 받아 왔다.",
          en: "The UAE joined BRICS from January 2024 (and its New Development Bank in October 2021) while keeping its US security partnership. It did not join Western sanctions on Russia, and Dubai's role as a hub for Russian money, re-exports and the shadow fleet has drawn US and EU pressure.",
        },
        {
          ko: "2026년 4월 28일 OPEC 탈퇴를 전격 발표해 5월 1일 발효됐다. 쿼터(약 350만 배럴/일)보다 생산능력(약 485만 배럴/일)이 훨씬 큰 구조가 오래 불만이었고, 호르무즈 봉쇄에 국가 이익을 우선하겠다는 이유였다.",
          en: "On 28 April 2026 the UAE abruptly announced it would leave OPEC, effective 1 May. Its capacity (~4.85 mb/d) far exceeded its quota (~3.5 mb/d), a grievance dating to 2021; officials cited national interest amid the Hormuz disruption.",
        },
      ],
      sanctions: [
        {
          ko: "제재 우회의 대표 통로다. 2021~2024년 러시아와의 교역액이 약 11억 달러에서 약 100억 달러로 늘었고, 2024년에는 UAE에 등록한 러시아 기업이 약 4,000개로 불었다. 디르함은 러시아 수출입 결제에서 루블·위안 다음으로 많이 쓰이는 통화이며, 인도가 러시아산 원유 대금을 디르함으로 치른 비중은 때에 따라 60%를 넘었다.",
          en: "A key sanctions-workaround channel. UAE–Russia trade grew from about USD 1.1 billion in 2021 to around USD 10 billion by 2024, and roughly 4,000 Russian companies were registered in the UAE in 2024. The dirham is third after the ruble and yuan in Russian trade settlement, and its share of India's payments for Russian crude at times exceeded 60%.",
        },
        {
          ko: "KSE 인스티튜트가 거래별로 추적한 러시아의 '전장품' 수입 가운데 UAE에서 선적된 비중은 2023년 4.2%로 2021년 0.4%의 10배가 넘었다(중국 56.3%, 홍콩 19.3%, 튀르키예 5.7%). 미국·EU와 협의 뒤 UAE는 분쟁 지역으로의 이중용도 수출·환적을 제한했지만, 경유 경로로는 계속 지목된다.",
          en: "In KSE Institute's transaction-level tracking of Russia's 'battlefield goods' imports, UAE-shipped goods were 4.2% in 2023, more than ten times 0.4% in 2021 (China 56.3%, Hong Kong 19.3%, Türkiye 5.7%). After talks with the US and EU the UAE restricted dual-use exports and re-exports to conflict zones, yet it keeps being named as a transit route.",
        },
      ],
      defense: [
        {
          ko: "미국과는 안보·방산 협력이 기본이지만 중국과도 군사 거래를 병행한다. 2021년 미국의 F-35 판매 협상이 멈춘 뒤에도 미군은 알다프라 공군기지 등에 주둔한다.",
          en: "The US is the baseline security and defence partner, but the UAE also buys Chinese military equipment. Even after US F-35 talks stalled in 2021, US forces stay based at Al Dhafra and elsewhere.",
        },
      ],
      leverage: [
        {
          ko: "OPEC을 떠난 뒤에는 쿼터 없이 생산능력을 쓴다. ADNOC은 자체 생산능력을 485만 배럴/일로 발표하고 2027년 500만 배럴/일 목표를 앞당겼다. 2025년 유효 생산능력은 420만 배럴/일이었다.",
          en: "Since leaving OPEC it can produce without a quota: ADNOC reports 4.85 mb/d of capacity and moved its 5 mb/d target forward to 2027. The EIA put effective capacity at 4.2 mb/d in 2025.",
        },
        {
          ko: "호르무즈 밖 우회로를 가진 몇 안 되는 산유국이다. 아부다비 원유 파이프라인(ADCOP)은 180만 배럴/일을 호르무즈 밖 후지아이라항으로 보내고, 2027년까지 2배 확장과 두 번째 150만 배럴/일 파이프라인 가동을 계획 중이다. 후지아이라에는 4,200만 배럴 지하 저장소도 있다.",
          en: "One of the few Gulf producers with a route around Hormuz: the Abu Dhabi Crude Oil Pipeline (ADCOP) carries 1.8 mb/d to Fujairah outside the strait, with plans to double capacity by 2027 and add a second 1.5 mb/d line. Fujairah also holds 42 million barrels of underground crude storage.",
        },
        {
          ko: "그러나 2026년 3~5월 호르무즈 봉쇄로 원유·콘덴세이트 생산이 초기 400만 배럴/일에서 평균 240만 배럴/일로 떨어졌다. 우회로 용량이 전체 수출을 다 받지 못한다는 사실을 보여 줬다.",
          en: "Still, during the Hormuz closure in March–May 2026 UAE crude and condensate output fell from 4.0 mb/d to an average of 2.4 mb/d — showing the bypass capacity cannot carry all exports.",
        },
      ],
    },
    facts: [
      { labelKo: "원유 생산(2025)", labelEn: "Crude output (2025)", valueKo: "340만 b/d (EIA) · 원유+콘덴세이트 380만 b/d", valueEn: "3.4 mb/d (EIA) · 3.8 mb/d crude + condensate" },
      { labelKo: "생산능력", labelEn: "Production capacity", valueKo: "유효 420만 b/d (EIA) · ADNOC 485만 b/d · 2027년 목표 500만 b/d", valueEn: "4.2 mb/d effective (EIA) · ADNOC 4.85 mb/d · 5 mb/d target by 2027" },
      { labelKo: "OPEC 탈퇴", labelEn: "OPEC exit", valueKo: "2026-04-28 발표 · 05-01 발효 (OPEC 2025년 세계 생산 비중 35%→31%)", valueEn: "Announced 28 Apr 2026 · effective 1 May (OPEC 2025 share 35% → 31%)" },
      { labelKo: "호르무즈 봉쇄 타격", labelEn: "Hormuz closure hit", valueKo: "2026-03~05 원유+콘덴세이트 평균 240만 b/d (초기 400만 b/d)", valueEn: "Mar–May 2026 crude+condensate avg 2.4 mb/d (from 4.0 mb/d)" },
      { labelKo: "ADCOP", labelEn: "ADCOP", valueKo: "180만 b/d (후지아이라) · 2027년 2배 확장 + 150만 b/d 신설 예정", valueEn: "1.8 mb/d to Fujairah · doubling by 2027 + new 1.5 mb/d line" },
      { labelKo: "BRICS", labelEn: "BRICS", valueKo: "2024-01-01 정식 가입 · NDB 2021-10 가입", valueEn: "Full member from 1 Jan 2024 · NDB member since Oct 2021" },
      { labelKo: "대러 무역", labelEn: "UAE–Russia trade", valueKo: "약 $11억(2021) → 약 $100억(2024) · UAE 등록 러시아 기업 약 4,000개", valueEn: "~USD 1.1bn (2021) → ~USD 10bn (2024) · ~4,000 Russian companies registered" },
    ],
    symbols: [
      { symbol: "UAE", kind: "etf", labelKo: "iShares MSCI UAE ETF", labelEn: "iShares MSCI UAE ETF" },
      { symbol: "AED=X", kind: "fx", labelKo: "미국 달러·UAE 디르함", labelEn: "USD / AED" },
      { symbol: "BZ=F", kind: "future", labelKo: "브렌트유 선물", labelEn: "Brent Crude futures" },
    ],
    sources: [
      { labelKo: "U.S. EIA — UAE Country Analysis (2026-07-28)", labelEn: "U.S. EIA — UAE Country Analysis (28 Jul 2026)", url: "https://www.eia.gov/international/content/analysis/countries_long/United_Arab_Emirates/", kind: "official" },
      { labelKo: "U.S. EIA — UAE의 OPEC+ 탈퇴 (2026-06-23)", labelEn: "U.S. EIA — UAE's exit from OPEC+ (23 Jun 2026)", url: "https://www.eia.gov/todayinenergy/detail.php?id=67804", kind: "official" },
      { labelKo: "Middle East Institute — UAE의 OPEC 탈퇴가 OPEC+에 주는 의미 (2026-05-08)", labelEn: "Middle East Institute — What the UAE's departure means for OPEC+ (8 May 2026)", url: "https://mei.edu/publication/what-does-the-uaes-departure-mean-for-opec/", kind: "primary" },
      { labelKo: "Kpler — UAE의 OPEC 탈퇴 배경: 생산능력 대비 쿼터 (2026-04-29)", labelEn: "Kpler — Behind the UAE's exit from OPEC: capacity vs quota (29 Apr 2026)", url: "https://www.kpler.com/blog/whats-behind-the-uaes-exit-from-opec", kind: "primary" },
      { labelKo: "WAM (UAE 관영 통신) — UAE의 BRICS 가입 (2023-08-25)", labelEn: "WAM (UAE state news agency) — UAE joins BRICS (25 Aug 2023)", url: "https://www.wam.ae/en/article/hszrhrf9-united-arab-emirates-joins-brics-group", kind: "official" },
      { labelKo: "UAE 외교부 — BRICS 가입 공지 (2023-08-25)", labelEn: "UAE Ministry of Foreign Affairs — BRICS membership notice (25 Aug 2023)", url: "https://www.mofa.gov.ae/mediahub/news/2023/8/25/25-8-2023-uae-brics", kind: "official" },
      { labelKo: "Wolff et al. — 제재 집행과 금융 시스템(2024-11) · 러시아 전장품 수입의 선적국 비중", labelEn: "Wolff et al. — Sanction enforcement and the financial system (Nov 2024) · shipment shares of Russian battlefield goods", url: "https://www-static.guntramwolff.net/wp-content/uploads/2024/11/SanctionEnforcement2024GlobalPolicy.pdf", kind: "primary" },
      { labelKo: "Free Russia Foundation — 미국·러시아 제재 체계의 진화 (2025-08-23)", labelEn: "Free Russia Foundation — The evolution of the US–Russia sanctions regime (23 Aug 2025)", url: "https://thinktank.4freerussia.org/sanctions/the-evolution-of-the-us-russia-sanctions-regime/", kind: "primary" },
      { labelKo: "U.S. EIA — World Oil Transit Chokepoints (2026-03-03)", labelEn: "U.S. EIA — World Oil Transit Chokepoints (3 Mar 2026)", url: "https://www.eia.gov/international/analysis/special-topics/World_Oil_Transit_Chokepoints", kind: "official" },
    ],
    asOf: SWING_BLOC_AS_OF,
  },

  /* ── 튀르키예 ────────────────────────────────────────────────── */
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
    tagsKo: ["NATO 회원(1952)", "몽트뢰 해협 통제", "대러 제재 미참여", "BRICS 신청·파트너 제안"],
    tagsEn: ["NATO member (1952)", "Montreux straits control", "No Russia sanctions", "BRICS applicant, partner offer"],
    deep: {
      stance: [
        {
          ko: "1952년부터 NATO 회원국이지만, 2022년 러시아 침공 뒤 우크라이나에 무인기를 지원하면서도 서방의 대러 제재에는 동참하지 않고 러시아와의 교역을 늘렸다. EU 가입 협상은 오래 얼어붙어 있고, 2024년 BRICS 가입을 신청해 카잔 정상회담에 손님으로 참석했다. 파트너 지위를 제안받았지만 공식 BRICS 파트너 10개국 명단에는 없다.",
          en: "A NATO member since 1952, Türkiye armed Ukraine after the 2022 invasion yet refused Western sanctions on Russia and expanded trade with Moscow. Its EU accession talks have long been frozen; it applied to join BRICS in 2024 and attended the Kazan summit as a guest. It was offered partner status but is not on the official list of ten BRICS partner countries.",
        },
        {
          ko: "2026년 8월 7일에는 사우디·파키스탄과 메카 공동방위협약을 맺어(3국 중 한쪽 공격은 전체 공격) NATO 밖에서도 별도의 안보 묶음을 만들었다. 튀르키예 정부는 '어떤 나라도 겨냥하지 않는다'고 설명했다.",
          en: "On 7 August 2026 Türkiye joined Saudi Arabia and Pakistan in the Makkah Joint Defence Agreement (an attack on one is an attack on all three), adding a security grouping outside NATO. Ankara said the pact targets no country.",
        },
      ],
      sanctions: [
        {
          ko: "대러 제재 미참여. 2022년 러시아와의 무역은 두 배 가까이 늘어 600억 달러를 넘었고, 튀르키예는 러시아 화석연료 3대 수입국이 됐다. 2023~2024년 러시아산 원유 수입은 2021년의 두 배 이상이었다. KSE 추적에서는 2023년 러시아 전장품 선적의 5.7%가 튀르키예발이었다(2021년 0.2%).",
          en: "No sanctions on Russia. Bilateral trade nearly doubled in 2022 to over USD 60 billion and Türkiye became the third-largest importer of Russian fossil fuels; Russian oil imports in 2023–24 were more than double 2021 levels. KSE tracking put Türkiye-origin shipments at 5.7% of Russia's battlefield goods in 2023 (0.2% in 2021).",
        },
        {
          ko: "2024년 들어 은행들이 러시아 기업 계좌를 닫고 결제를 끊기 시작했고, 2025년 9월 워싱턴에서 트럼프가 러시아 에너지 축소를 요청하자 대형 정유사들이 이라크·카자흐스탄산으로 갈아타 2025년 10월 러시아산 원유 수출이 60% 넘게 줄었다.",
          en: "In 2024 Turkish banks began closing Russian corporate accounts and halting payments. After President Trump pressed Erdoğan in Washington in September 2025 to cut Russian energy, major refiners switched to Iraqi and Kazakh crude and Russian oil exports to Türkiye fell by more than 60% in October 2025.",
        },
        {
          ko: "가스는 여전히 러시아 비중이 크다. 러시아산 가스 비중은 2018년 50%를 넘었다가 2025년 말에는 40% 아래로 내려왔다. 터키스트림은 2020년 가동 이후 러시아 가스를 남동유럽·튀르키예로 보내는 통로이고, 2025년 수송량은 180억㎥로 기록을 세웠다. 미국과는 15년 약 1,500개 LNG 화물 계약을 맺었고, 러시아가 제안한 '터키 가스 허브'는 사실상 보류됐다.",
          en: "Gas still leans on Russia: Russia's share fell from above 50% in 2018 to below 40% by end-2025. TurkStream has carried Russian gas to Türkiye and southeast Europe since 2020 and set a record of 18 bcm in 2025. Türkiye agreed a 15-year deal for about 1,500 US LNG cargoes, and the Russian-proposed 'gas hub' in Türkiye was quietly shelved.",
        },
      ],
      defense: [
        {
          ko: "2017년 러시아 S-400을 사들여 2019년 인도받았고, 이 때문에 2019년 F-35 프로그램에서 제외되고 2020년 미국 CAATSA 제재를 받았다. 2026년 12월 G20 마이애미 회의 뒤 트럼프는 S-400 문제가 해결됐다고 말했지만, 튀르키예는 S-400을 제3국에 넘기기 위해 러시아의 승인을 받으려 협의 중이다(인도네시아가 후보로 거론).",
          en: "Türkiye bought Russia's S-400 in 2017 and received it in 2019, prompting its 2019 expulsion from the F-35 programme and US CAATSA sanctions in 2020. After the G20 meeting in Miami in December 2026 President Trump said the S-400 dispute was resolved, but Ankara is seeking Russia's approval to transfer the system to a third country (Indonesia is mentioned as a possible buyer).",
        },
        {
          ko: "차선책으로는 F-16 40대 신형 도입과 F-35 복귀를 추진하면서, 2025년 10월 27일 영국과 유로파이터 타이푼 20대(107억 달러)를 계약했다. 바이카르는 2025년 22억 달러 수출에 37개국과 계약(나토 회원 6개국 포함)을 맺었고, 튀르키예 방산·항공우주 수출은 11개월간 74억 달러로 30% 늘었다.",
          en: "As fallback it seeks 40 new F-16s and a return to the F-35, and on 27 October 2025 signed a USD 10.7 billion deal for 20 Eurofighter Typhoons from the UK. Baykar exported USD 2.2 billion in 2025 with agreements in 37 countries (including six NATO allies), and Turkish defence and aerospace exports reached USD 7.4 billion over eleven months, up 30%.",
        },
      ],
      leverage: [
        {
          ko: "몽트뢰 협약(1936)이 최대 지렛대다. 튀르키예는 보스포루스·다르다넬스 해협 통항을 규제하며, 2022년 2월 27~28일 러시아-우크라이나를 '전쟁'으로 규정하고 제19조를 들어 흑해 당사국 전함의 통항을 제한했다. 제2차 세계대전 이후 처음이다. 러시아 흑해 함대와 우크라이나 해군 모두 보강이 막혔다.",
          en: "The 1936 Montreux Convention is its biggest lever: Türkiye regulates transit through the Bosphorus and Dardanelles. On 27–28 February 2022 it called Russia's war on Ukraine a war and invoked Article 19 to restrict belligerent Black Sea warships — the first such closure since World War II — blocking both Russia's Black Sea Fleet and Ukraine's navy from reinforcing.",
        },
        {
          ko: "해협은 에너지 통로이기도 하다. EIA 집계로 터키 해협을 지난 석유는 2025년 상반기 370만 배럴/일로, 세계 해상 석유의 약 5%다. 카스피산 원유와 러시아산 원유가 지중해로 나가는 길목이다.",
          en: "The straits are an energy corridor too: EIA counts 3.7 mb/d of oil through the Turkish Straits in 1H25, about 5% of seaborne oil — the outlet for Caspian and Russian crude to the Mediterranean.",
        },
        {
          ko: "현재는 S-400을 사고 러시아 가스·원자력(아쿠유 원전)을 들이면서 우크라이나에는 무인기를 파는 '양다리' 구조다. 그래서 서방에는 안보를, 러시아에는 에너지·결제·외교 채널을 각각 요구할 카드가 있다.",
          en: "It currently buys S-400s, Russian gas and Rosatom-built nuclear (Akkuyu) while selling drones to Ukraine — a two-way structure that gives Ankara cards to ask the West for security and Russia for energy, payments and a diplomatic channel.",
        },
      ],
    },
    facts: [
      { labelKo: "몽트뢰 협약", labelEn: "Montreux Convention", valueKo: "1936년 · 2022-02-27~28 제19조 적용(전함 통항 제한) · 2차대전 후 처음", valueEn: "1936 · Article 19 invoked 27–28 Feb 2022 (belligerent warships restricted) · first since WWII" },
      { labelKo: "터키 해협 석유 통항", labelEn: "Turkish Straits oil flow", valueKo: "2025년 상반기 370만 b/d (세계 해상 석유의 약 5%)", valueEn: "3.7 mb/d in 1H25 (~5% of seaborne oil)" },
      { labelKo: "대러 무역", labelEn: "Trade with Russia", valueKo: "2022년 두 배 가까이 늘어 $600억 초과 · 러시아 화석연료 3대 수입국", valueEn: "Nearly doubled in 2022 to >USD 60bn · 3rd-largest importer of Russian fossil fuels" },
      { labelKo: "S-400", labelEn: "S-400", valueKo: "2017년 계약·2019년 인도 · 2019 F-35 제외 · 2020 CAATSA · 2026-12 제3국 이전 협의", valueEn: "Bought 2017, delivered 2019 · F-35 expulsion 2019 · CAATSA 2020 · Dec 2026 third-country transfer talks" },
      { labelKo: "전투기", labelEn: "Fighters", valueKo: "유로파이터 20대 $10.7B (2025-10-27) · F-16 40대 + F-35 복귀 추진", valueEn: "20 Eurofighters USD 10.7bn (27 Oct 2025) · 40 F-16s + F-35 return sought" },
      { labelKo: "터키스트림", labelEn: "TurkStream", valueKo: "2020년 가동 · 2025년 180억㎥ 기록 · 러시아 가스 비중 2018년 50%+ → 2025년 말 40% 미만", valueEn: "Online 2020 · record 18 bcm in 2025 · Russian gas share >50% (2018) → <40% (end-2025)" },
      { labelKo: "방산 수출", labelEn: "Defence exports", valueKo: "Baykar 2025년 $2.2B·37개국 · 튀르키예 방산·항공우주 11개월 $7.4B (+30%)", valueEn: "Baykar USD 2.2bn in 2025 across 37 countries · Turkish defence/aerospace USD 7.4bn over 11 months (+30%)" },
    ],
    symbols: [
      { symbol: "TUR", kind: "etf", labelKo: "iShares MSCI 튀르키예 ETF", labelEn: "iShares MSCI Turkey ETF" },
      { symbol: "USDTRY=X", kind: "fx", labelKo: "미국 달러·튀르키예 리라", labelEn: "USD / TRY" },
      { symbol: "BZ=F", kind: "future", labelKo: "브렌트유 선물", labelEn: "Brent Crude futures" },
    ],
    sources: [
      { labelKo: "T.C. Dışişleri Bakanlığı (튀르키예 외교부) — 보스포루스·다르다넬스 해협과 몽트뢰 협약", labelEn: "Republic of Türkiye Ministry of Foreign Affairs — The Bosporus and Dardanelles Straits and the Montreux Convention", url: "https://www.mfa.gov.tr/the-bosporus-and-dardanelles-straits-and-the-montreux-convention.en.mfa", kind: "official" },
      { labelKo: "Naval News — 튀르키예, 전함에 해협 봉쇄 (2022-02-28)", labelEn: "Naval News — Turkey closes the Dardanelles and Bosphorus to warships (28 Feb 2022)", url: "https://www.navalnews.com/naval-news/2022/02/turkey-closes-the-dardanelles-and-bosphorus-to-warships/", kind: "reliable" },
      { labelKo: "NUS Centre for International Law — 몽트뢰 제19조 해석 (2022-02-28)", labelEn: "NUS Centre for International Law — Article 19 of the Montreux Convention (28 Feb 2022)", url: "https://cil.nus.edu.sg/to-close-or-not-to-close-the-turkish-straits-under-article-19-of-the-1936-montreux-convention-regarding-the-regime-of-the-straits/", kind: "primary" },
      { labelKo: "Foreign Affairs — 튀르키예의 조용한 재정렬 (2026-06-10)", labelEn: "Foreign Affairs — Turkey's quiet realignment (10 Jun 2026)", url: "https://www.foreignaffairs.com/turkey/turkeys-quiet-realignment", kind: "reliable" },
      { labelKo: "Middle East Institute — Turkish Foreign Policy (2026-04-23)", labelEn: "Middle East Institute — Turkish foreign policy (23 Apr 2026)", url: "https://www.mei.edu/backgrounder/turkish-foreign-policy", kind: "primary" },
      { labelKo: "Al-Monitor — 튀르키예의 F-35 재도전과 러시아 관계 (2026-12-20)", labelEn: "Al-Monitor — How Turkey's F-35 push is testing its ties with Russia (20 Dec 2026)", url: "https://www.al-monitor.com/originals/2026/12/how-turkeys-f-35-push-testing-its-ties-russia", kind: "reliable" },
      { labelKo: "eKathimerini — 튀르키예, S-400 제3국 이전 위해 러시아 승인 협의 (2026-12-19)", labelEn: "eKathimerini — Turkey seeks Russian approval to transfer S-400s (19 Dec 2026)", url: "https://www.ekathimerini.com/politics/foreign-policy/1325071/turkey-seeks-russian-approval-to-transfer-s-400s-in-bid-to-rejoin-f-35-program/", kind: "reliable" },
      { labelKo: "Anadolu Agency — 튀르키예·사우디·파키스탄 메카 공동방위협약 (2026-08-07)", labelEn: "Anadolu Agency — Türkiye, Saudi Arabia, Pakistan sign Mecca joint defence agreement (7 Aug 2026)", url: "https://www.aa.com.tr/en/world/turkiye-saudi-arabia-pakistan-sign-joint-defense-agreement-at-mecca-summit/4021069", kind: "reliable" },
      { labelKo: "Institut des Sciences Stratégiques — 나토와 러시아 사이의 튀르키예 (2026-06-05)", labelEn: "Institut des Sciences Stratégiques — Türkiye between NATO and Russia (5 Jun 2026)", url: "https://www.institut-sciences-strategiques.org/etats/turquie/la-turquie-dans-l-otan-et-l-equilibre-est-ouest/", kind: "primary" },
      { labelKo: "U.S. EIA — World Oil Transit Chokepoints (2026-03-03)", labelEn: "U.S. EIA — World Oil Transit Chokepoints (3 Mar 2026)", url: "https://www.eia.gov/international/analysis/special-topics/World_Oil_Transit_Chokepoints", kind: "official" },
      { labelKo: "Wikipedia — Member states of BRICS: 튀르키예 파트너 지위 (2026-12-14 갱신)", labelEn: "Wikipedia — Member states of BRICS: Türkiye partner status (updated 14 Dec 2026)", url: "https://en.wikipedia.org/wiki/Member_states_of_BRICS", kind: "reliable" },
    ],
    asOf: SWING_BLOC_AS_OF,
  },

  /* ── 브라질 ─────────────────────────────────────────────────── */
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
    tagsKo: ["BRICS 창립", "2025 BRICS 의장국", "OPEC+ 협력헌장(쿼터 없음)", "2024 G20 의장국"],
    tagsEn: ["BRICS founding", "2025 BRICS chair", "OPEC+ Charter (no quota)", "2024 G20 chair"],
    deep: {
      stance: [
        {
          ko: "BRICS 창립 회원이자 라틴아메리카 최대 경제국으로, 서방의 대러 제재에 동참하지 않고 '평화 중재자'를 자처한다. 룰라는 2025년 5월 모스크바 승전기념일 행사에 가서 푸틴을 직접 비판하지 않았다. 2025년 BRICS 의장국으로 7월 6~7일 리우 정상회담을 열었고, 2026년에는 인도가 의장국이다.",
          en: "A BRICS founding member and Latin America's largest economy, Brazil did not join Western sanctions on Russia and casts itself as a peace broker. Lula attended Moscow's Victory Day events in May 2025 without directly criticising Putin. Brazil chaired BRICS in 2025 and hosted the Rio summit on 6–7 July; India chairs in 2026.",
        },
        {
          ko: "미국과는 갈등이 커졌다. 2025년 미국이 브라질산에 최대 50% 관세를 매겼다가 2026년 2월 연방대법원이 40% 관세를 무효화했고, 2026년 7월 22일부터는 무역대표부(USTR) 301조 조사에 따른 25% 관세가 시행됐다(소고기·오렌지주스·항공기·에너지는 제외).",
          en: "Ties with Washington worsened: the US put tariffs of up to 50% on Brazilian goods in 2025; the Supreme Court struck down a 40% tariff in February 2026, and a 25% Section 301 tariff took effect on 22 July 2026 (beef, orange juice, aircraft and energy excluded).",
        },
      ],
      sanctions: [
        {
          ko: "서방 제재 미참여. 러시아산 디젤이 브라질 디젤 수입의 절반을 넘는다(2024년 수입액 기준 53.4%, 59억 7,000만 달러). 2025년 1~7월에는 58.9%까지 올랐다. 브라질은 러시아 요소·비료와 함께 디젤을 제재 밖에서 들여와 트럭과 농업을 돌린다.",
          en: "No Western sanctions. Russian diesel accounts for more than half of Brazil's diesel imports (53.4% by value in 2024, USD 5.97 billion of USD 11.2 billion) and reached 58.9% in January–July 2025. Brazil keeps trucks and farms running with Russian diesel and fertiliser bought outside sanctions.",
        },
        {
          ko: "미국의 제재 예외도 변수다. 2026년 10월 9일 미국과 러시아가 디젤 공급 합의(일반면허 135호)를 맺은 뒤에도 브라질은 제재 밖에서 러시아산 디젤을 계속 들여오고 있다. 브라질은 러시아 디젤의 주요 구매국 중 하나다.",
          en: "US licensing is another variable: after Washington and Moscow agreed a diesel supply deal (General License 135) on 9 October 2026, Brazil kept importing Russian diesel outside sanctions. Brazil remains one of the major buyers of Russian diesel.",
        },
      ],
      defense: [
        {
          ko: "미국의 주요 비나토 동맹국(MNNA)이지만 러시아·중국과도 거리를 두지 않는다. 2024년 G20 의장국을 맡았고, 브릭스 신개발은행(NDB)은 상하이에 본부를 두고 딜마 호우세프 전 대통령이 총재를 맡는다.",
          en: "A US major non-NATO ally that keeps Russia and China close too. Brazil chaired the G20 in 2024, and former president Dilma Rousseff heads the Shanghai-based BRICS New Development Bank.",
        },
      ],
      leverage: [
        {
          ko: "원유 생산이 빠르게 늘고 있다. 2025년 평균 377만 배럴/일로 사상 최대(+12.3%)를 찍었고 12월에는 401.5만 배럴/일을 넘었다. IEA는 2030년 이후 530만 배럴/일까지 늘 전망이다. OPEC+에는 쿼터 없는 협력헌장(CoC)으로만 참여한다.",
          en: "Oil output is growing fast: an all-time high of 3.77 mb/d in 2025 (+12.3%), topping 4.015 mb/d in December. The IEA projects up to 5.3 mb/d after 2030. Brazil is in OPEC+ only via the cooperation charter, with no quota.",
        },
        {
          ko: "중국의 대체 불가능한 식량 공급국이다. 2025년 중국 대두 수입 1억 1,180만 t 가운데 73.6%(8,230만 t)가 브라질산이다. 2026년 1~9월 중국이 브라질 원유 수출의 54%를 가져갔고, 2026년 상반기 브라질의 대중 수출은 22% 늘어 583억 달러를 찍었다.",
          en: "An irreplaceable food supplier to China: 73.6% (82.3 million tonnes) of China's record 111.8 million tonnes of soybean imports in 2025 came from Brazil. China took 54% of Brazil's crude exports in January–September 2026, and Brazil's exports to China rose 22% in H1 2026 to USD 58.3 billion.",
        },
        {
          ko: "호르무즈 봉쇄 국면에서 브라질은 중동 원유의 대체 공급자로 부상했다. 2026년 상반기 대중 원유 수출은 151억 달러로 사상 최대를 기록했다.",
          en: "Amid the Hormuz closure Brazil emerged as an alternative to Middle East oil, with crude exports to China hitting a record USD 15.1 billion in H1 2026.",
        },
      ],
    },
    facts: [
      { labelKo: "원유 생산", labelEn: "Crude production", valueKo: "2025년 377만 b/d (사상 최대, +12.3%) · 2025-12 401.5만 b/d", valueEn: "3.77 mb/d in 2025 (record, +12.3%) · 4.015 mb/d in Dec 2025" },
      { labelKo: "OPEC+", labelEn: "OPEC+", valueKo: "협력헌장(CoC) 가입 — 생산 쿼터 없음", valueEn: "Charter of Cooperation member — no production quota" },
      { labelKo: "중국 대두", labelEn: "Soybeans to China", valueKo: "2025년 중국 수입 1억 1,180만 t 중 73.6% (8,230만 t)", valueEn: "73.6% (82.3 Mt) of China's record 111.8 Mt imports in 2025" },
      { labelKo: "중국 원유", labelEn: "Crude to China", valueKo: "2026년 1~9월 브라질 원유 수출의 54% · 상반기 대중 수출 $15.1B", valueEn: "54% of Brazil's crude exports Jan–Sep 2026 · USD 15.1bn to China in H1" },
      { labelKo: "러시아산 디젤", labelEn: "Russian diesel", valueKo: "2024년 브라질 디젤 수입의 53.4% ($5.97B) · 2025년 1~7월 58.9%", valueEn: "53.4% of diesel imports in 2024 (USD 5.97bn) · 58.9% Jan–Jul 2025" },
      { labelKo: "미국 관세", labelEn: "US tariffs", valueKo: "2025년 최대 50% · 2026-02 40% 관세 무효 · 2026-07-22 301조 25% 시행", valueEn: "Up to 50% in 2025 · 40% tariff struck down Feb 2026 · 25% Section 301 from 22 Jul 2026" },
      { labelKo: "BRICS", labelEn: "BRICS", valueKo: "창립 회원 · 2025 의장국 (리우 정상회담 7/6~7) · 2026 의장국 인도", valueEn: "Founding member · 2025 chair (Rio summit 6–7 Jul) · 2026 chair India" },
    ],
    symbols: [
      { symbol: "EWZ", kind: "etf", labelKo: "iShares MSCI 브라질 ETF", labelEn: "iShares MSCI Brazil ETF" },
      { symbol: "USDBRL=X", kind: "fx", labelKo: "미국 달러·브라질 헤알", labelEn: "USD / BRL" },
      { symbol: "BZ=F", kind: "future", labelKo: "브렌트유 선물", labelEn: "Brent Crude futures" },
    ],
    sources: [
      { labelKo: "U.S. EIA — World Oil Transit Chokepoints (2026-03-03)", labelEn: "U.S. EIA — World Oil Transit Chokepoints (3 Mar 2026)", url: "https://www.eia.gov/international/analysis/special-topics/World_Oil_Transit_Chokepoints", kind: "official" },
      { labelKo: "IEA — Brazil 2025 Energy Policy Review", labelEn: "IEA — Brazil 2025 Energy Policy Review", url: "https://iea.blob.core.windows.net/assets/278a4cdf-c8e0-40a3-a738-66604f878498/Brazil2025-EnergyPolicyReview.pdf", kind: "primary" },
      { labelKo: "Rio Times — 2025년 브라질 원유 생산 기록 보고서 (ANP 데이터, 2026-02)", labelEn: "Rio Times — Brazil oil production record report (ANP data, Feb 2026)", url: "https://www.riotimesonline.com/wp-content/uploads/2026/02/Brazil_Oil_Record_Report.pdf", kind: "reliable" },
      { labelKo: "Rio Times — 브라질 지정학 설명: 미국 관세·러시아 디젤·BRICS (2026-10-06)", labelEn: "Rio Times — Brazil geopolitics explained: US tariffs, Russian diesel, BRICS (6 Oct 2026)", url: "https://www.riotimesonline.com/brazil-geopolitics-explained-2026/", kind: "reliable" },
      { labelKo: "The Next Brazil — 브라질·중국 무역: 대두·원유·철광석 (2026-12-07)", labelEn: "The Next Brazil — Brazil–China trade: soybeans, crude, iron ore (7 Dec 2026)", url: "https://www.thenextbrazil.com/insights/brazil-china-relations-results-outlook", kind: "reliable" },
      { labelKo: "Caixin Global — 브라질·중국 교역 사상 최대, 원유 흐름 전환 (2026-07-20)", labelEn: "Caixin Global — China–Brazil trade hits record on shifting oil flows (20 Jul 2026)", url: "https://www.caixinglobal.com/2026-07-20/china-brazil-trade-hits-record-high-on-ev-surge-and-shifting-oil-flows-102466114.html", kind: "reliable" },
      { labelKo: "Moneycontrol — 트럼프·푸틴 디젤 합의와 BRICS 구매국 (2026-10-12)", labelEn: "Moneycontrol — Trump's Russian diesel deal and BRICS buyers (12 Oct 2026)", url: "https://www.moneycontrol.com/news/business/economy/trump-s-russian-diesel-deal-could-intensify-competition-in-markets-where-brics-economies-are-major-buyers-14050203.html", kind: "reliable" },
      { labelKo: "Agência Brasil — 브라질, 2025년 BRICS 의장국 취임 (2025-01-02)", labelEn: "Agência Brasil — Brazil assumes 2025 BRICS presidency (2 Jan 2025)", url: "https://agenciabrasil.ebc.com.br/en/internacional/noticia/2025-01/brazil-assumes-brics-presidency-bloc-expands", kind: "official" },
      { labelKo: "Wikipedia — Member states of BRICS (2026-12-14 갱신)", labelEn: "Wikipedia — Member states of BRICS (updated 14 Dec 2026)", url: "https://en.wikipedia.org/wiki/Member_states_of_BRICS", kind: "reliable" },
    ],
    asOf: SWING_BLOC_AS_OF,
  },

  /* ── 인도네시아 ─────────────────────────────────────────────── */
  {
    id: "idn",
    iso: "IDN",
    flag: "🇮🇩",
    nameKo: "인도네시아",
    nameEn: "Indonesia",
    hubKo: "자카르타",
    hubEn: "Jakarta",
    lat: -6.2088,
    lng: 106.8456,
    tagsKo: ["BRICS 회원(2025-01)", "ASEAN·비동맹", "니켈·석탄·팜유 1위권", "말라카·순다·롬복 해협"],
    tagsEn: ["BRICS member (Jan 2025)", "ASEAN · non-aligned", "Top nickel/coal/palm oil", "Malacca · Sunda · Lombok"],
    deep: {
      stance: [
        {
          ko: "1955년 반둥회의와 비동맹 노선을 이은 '자유롭고 능동적인'(bebas aktif) 외교를 내세운다. 군사동맹에 가입하지 않고 외국 기지를 두지 않으며 ASEAN 창립 회원이다. 2025년 1월 6일 브라질 의장국 발표로 BRICS 정식 회원이 됐다.",
          en: "Indonesia follows a 'free and active' foreign policy rooted in the 1955 Bandung conference and non-alignment. It joins no military alliance, hosts no foreign bases and is an ASEAN founder. Brazil, as 2025 chair, announced Indonesia's full BRICS membership on 6 January 2025.",
        },
        {
          ko: "미국·중국·러시아 사이에서 동시에 거래한다. 2026년 4월 13일 프라보워 대통령은 워싱턴과 국방 파트너십을 발표한 같은 날 모스크바에서 푸틴을 만나 러시아산 원유 1억 5,000만 배럴 공급에 합의했고, 2월에는 미국과의 관세 협상에서 미국산 원유 45억 달러·LPG 35억 달러 수입을 약속했다.",
          en: "It deals with Washington, Beijing and Moscow at once. On 13 April 2026 President Prabowo announced a defence partnership with the US and, the same day, met Putin in Moscow to secure up to 150 million barrels of Russian oil. In a February 2026 tariff deal it pledged to buy USD 4.5 billion of US crude and USD 3.5 billion of US LPG.",
        },
      ],
      sanctions: [
        {
          ko: "서방의 대러 제재에는 동참하지 않는다. 원유 수요는 160만 배럴/일인데 국내 생산은 약 60만 배럴/일이라 하루 약 100만 배럴을 수입으로 메운다. 2026년 4월 러시아와 1억 5,000만 배럴(우선 1억 배럴, 필요 시 5,000만 배럴 추가) 특별가 공급에 합의하고 2026년 말까지 분할 도입하기로 했다.",
          en: "No Western sanctions on Russia. Oil demand is 1.6 mb/d against about 0.6 mb/d of domestic output, leaving a 1 mb/d import gap. In April 2026 Indonesia secured up to 150 million barrels of Russian oil at a special price (100 million first, 50 million more if needed), to be imported in phases through end-2026.",
        },
        {
          ko: "미국과의 약속도 유지한다. 인도네시아는 '자유롭고 능동적인 정책은 경제에도 적용된다'며 미국산 원유·LPG 수입을 계속하고 러시아산은 에너지 안보 다변화라고 설명했다. 2026년 2월 28일 이후 호르무즈 봉쇄로 인도네시아 유조선 2척이 약 두 달 묶여 있기도 했다.",
          en: "It keeps US commitments too: Jakarta says its free-and-active policy applies to economics, continues US crude and LPG purchases and frames Russian barrels as diversification. After the Hormuz closure on 28 February 2026, two Indonesian tankers were trapped for roughly two months.",
        },
      ],
      defense: [
        {
          ko: "여러 나라에서 동시에 무기를 산다. 프랑스 라팔 42대를 계약해 2026년 1월 첫 3대가 도착했고, 2025년 7월에는 튀르키예 KAAN 48대를 계약했다. 보잉은 약 2년 막혀 있던 F-15EX 24대 판매를 2026년 포기했다. 한국 KF-21 공동개발에 참여하고, 프랑스 스코르펜 잠수함 2척을 수라바야에서 건조 중이다.",
          en: "It buys from many suppliers: 42 French Rafales ordered, with the first three arriving in January 2026; in July 2025 it signed for 48 Turkish KAAN fighters. Boeing abandoned its long-stalled sale of 24 F-15EXs in 2026. Indonesia is a partner in South Korea's KF-21 and is building two French-designed Scorpène submarines in Surabaya.",
        },
        {
          ko: "2025년 국방비는 150억 달러(SIPRI, GDP의 약 1%)이고 2026년 국방 예산은 37% 늘었다. 2026년 2월 호주와 안보조약을 맺었지만 상호 방위 의무는 없다. 2026년 4월 미국과 국방 파트너십을 발표했다.",
          en: "Defence spending was USD 15.0 billion in 2025 (SIPRI, about 1% of GDP) and the 2026 defence budget rose 37%. In February 2026 it signed a security treaty with Australia without a mutual-defence obligation, and in April 2026 announced a defence partnership with the US.",
        },
      ],
      leverage: [
        {
          ko: "니켈의 절대 지배자다. 2025년 세계 채굴량 390만 t 가운데 260만 t(66.7%)을 캤고 매장량은 6,200만 t이다. 2020년 1월부터 원광 니켈 수출을 금지해 국내 제련으로 끌어들였고, 가공 니켈 제품 수출은 2025년 400억 달러를 넘었다. 중국 기업이 정련 능력의 약 75%를 쥐고 있다.",
          en: "It dominates nickel: 2.6 million of the world's 3.9 million tonnes mined in 2025 (66.7%), with 62 million tonnes of reserves. A raw nickel ore export ban in force since January 2020 forced smelting onshore; processed nickel exports topped USD 40 billion in 2025, with Chinese firms holding about 75% of refining capacity.",
        },
        {
          ko: "석탄과 팜유도 1위권이다. 2025년 석탄 7억 9,000만 t(세계 생산의 8.7%)을 캐 수출량은 5억 2,000만 t을 넘어 세계 최대 수출국이다. 팜유는 2023년 세계 생산의 59.2%, 2024년 수출액의 48.2%를 차지한다.",
          en: "Coal and palm oil are top-tier too: 790 million tonnes of coal mined in 2025 (8.7% of world output) and over 520 million tonnes shipped, the world's largest exporter. Palm oil was 59.2% of world production in 2023 and 48.2% of export value in 2024.",
        },
        {
          ko: "세계 최대 석유 통항로 말라카 해협을 끼고 있다. 2025년 상반기 말라카 해협 통항 석유는 2,320만 배럴/일로 세계 해상 석유 흐름의 29%다. 순다·롬복 해협이 병행로지만 통항 용량은 말라카에 못 미친다.",
          en: "It flanks the world's largest oil chokepoint: 23.2 mb/d passed through the Strait of Malacca in 1H25, 29% of global seaborne oil flows. The Sunda and Lombok straits are alternatives but have less capacity.",
        },
      ],
    },
    facts: [
      { labelKo: "니켈", labelEn: "Nickel", valueKo: "2025년 260만 t = 세계 390만 t의 66.7% · 매장량 6,200만 t", valueEn: "2.6 Mt in 2025 = 66.7% of 3.9 Mt world · 62 Mt reserves" },
      { labelKo: "원광 수출 금지", labelEn: "Ore export ban", valueKo: "2020년 1월 시행 · 가공 니켈 수출 $40B+ (2025) · 중국 정련 점유 약 75%", valueEn: "In force since Jan 2020 · processed nickel exports >USD 40bn (2025) · China ~75% of refining" },
      { labelKo: "석탄", labelEn: "Coal", valueKo: "2025년 7억 9,000만 t (세계 8.7%) · 수출 5억 2,000만 t+ 세계 최대 수출국", valueEn: "790 Mt in 2025 (8.7% of world) · >520 Mt exported, world's largest exporter" },
      { labelKo: "팜유", labelEn: "Palm oil", valueKo: "2023년 세계 생산의 59.2% · 2024년 수출액의 48.2%", valueEn: "59.2% of world output in 2023 · 48.2% of export value in 2024" },
      { labelKo: "말라카 해협", labelEn: "Strait of Malacca", valueKo: "2025년 상반기 2,320만 b/d = 세계 해상 석유의 29%", valueEn: "23.2 mb/d in 1H25 = 29% of seaborne oil flows" },
      { labelKo: "원유 수급", labelEn: "Oil balance", valueKo: "수요 160만 b/d · 생산 약 60만 b/d · 러시아와 1억 5,000만 배럴 합의(2026-04)", valueEn: "Demand 1.6 mb/d · output ~0.6 mb/d · 150 million barrels agreed with Russia (Apr 2026)" },
      { labelKo: "BRICS", labelEn: "BRICS", valueKo: "2025-01-06 정식 회원 (브라질 의장국 발표)", valueEn: "Full member on 6 Jan 2025 (announced by Brazil as chair)" },
      { labelKo: "방산", labelEn: "Defence buys", valueKo: "라팔 42대(첫 3대 2026-01) · KAAN 48대(2025-07) · F-15EX 24대 포기 · KF-21 참여", valueEn: "42 Rafales (first 3 Jan 2026) · 48 KAAN (Jul 2025) · F-15EX dropped · KF-21 partner" },
    ],
    symbols: [
      { symbol: "EIDO", kind: "etf", labelKo: "iShares MSCI 인도네시아 ETF", labelEn: "iShares MSCI Indonesia ETF" },
      { symbol: "USDIDR=X", kind: "fx", labelKo: "미국 달러·인도네시아 루피아", labelEn: "USD / IDR" },
    ],
    sources: [
      { labelKo: "USGS — Mineral Commodity Summaries 2026: Nickel", labelEn: "USGS — Mineral Commodity Summaries 2026: Nickel", url: "https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-nickel.pdf", kind: "official" },
      { labelKo: "U.S. EIA — World Oil Transit Chokepoints (2026-03-03)", labelEn: "U.S. EIA — World Oil Transit Chokepoints (3 Mar 2026)", url: "https://www.eia.gov/international/analysis/special-topics/World_Oil_Transit_Chokepoints", kind: "official" },
      { labelKo: "Commodity Origins — 인도네시아 팜유·니켈·석탄·주석 수치 (2026-09-22)", labelEn: "Commodity Origins — Indonesia palm oil, nickel, coal and tin in numbers (22 Sep 2026)", url: "https://commodityorigins.com/blog/indonesia-palm-oil-coal-and-tin/", kind: "primary" },
      { labelKo: "ANTARA (인도네시아 국영통신) — 러시아산 원유 1억 5,000만 배럴 합의 (2026-04-23)", labelEn: "ANTARA (Indonesia's state news agency) — 150 million barrels of Russian oil (23 Apr 2026)", url: "https://en.antaranews.com/news/413399/indonesia-secures-150-million-barrels-of-russian-oil-at-special-price", kind: "official" },
      { labelKo: "ANTARA — 2026년 말까지 단계적 도입·원유 수급 (2026-04-24)", labelEn: "ANTARA — phased imports through end-2026 and oil balance (24 Apr 2026)", url: "https://en.antaranews.com/news/413477/indonesia-to-import-150m-barrels-of-russian-oil-in-phases-until-2026", kind: "official" },
      { labelKo: "Jakarta Globe — 인도네시아, 러시아 원유 계약이 미국과 악화되지 않을 것 (2026-04-16)", labelEn: "Jakarta Globe — Indonesia upbeat Russian oil deal won't anger US (16 Apr 2026)", url: "https://jakartaglobe.id/news/indonesia-upbeat-russian-oil-deal-wont-anger-us", kind: "reliable" },
      { labelKo: "Agência Brasil — 브라질, BRICS 의장국 취임과 확장 (2025-01-02)", labelEn: "Agência Brasil — Brazil assumes BRICS presidency as bloc expands (2 Jan 2025)", url: "https://agenciabrasil.ebc.com.br/en/internacional/noticia/2025-01/brazil-assumes-brics-presidency-bloc-expands", kind: "official" },
      { labelKo: "Xinhua — 브라질, 인도네시아의 BRICS 가입 발표 (2025-01-07)", labelEn: "Xinhua — Brazil announces Indonesia's accession to BRICS (7 Jan 2025)", url: "https://english.news.cn/20250107/3dbed4aa2435407e898cfaa3b2e8e78d/c.html", kind: "reliable" },
      { labelKo: "Learn Orbis — 인도네시아 2026: 니켈·방산·대외관계 (2026-09-30)", labelEn: "Learn Orbis — Indonesia 2026: nickel, defence and diplomacy (30 Sep 2026)", url: "https://learnorbis.com/world/countries/indonesia", kind: "reliable" },
      { labelKo: "LAB 45 — 인도네시아의 미국 무역협정과 F-15EX 포기 (2026-03)", labelEn: "LAB 45 — Indonesia's US trade deal and the F-15EX cancellation (Mar 2026)", url: "https://static.lab45.id/2026/03/02/445/6855informal-empire-and-the-u-s-indonesia-trade-deal.pdf", kind: "primary" },
      { labelKo: "Defense Matrix Lab — 인도네시아 군사·동맹 (2026-10-01)", labelEn: "Defense Matrix Lab — Indonesia military and alliances (1 Oct 2026)", url: "https://www.defensematrixlab.com/en/countries/indonesia", kind: "reliable" },
    ],
    asOf: SWING_BLOC_AS_OF,
  },

  /* ── 남아프리카공화국 ────────────────────────────────────────── */
  {
    id: "zaf",
    iso: "ZAF",
    flag: "🇿🇦",
    nameKo: "남아프리카공화국",
    nameEn: "South Africa",
    hubKo: "프리토리아",
    hubEn: "Pretoria",
    lat: -25.7479,
    lng: 28.2293,
    tagsKo: ["BRICS 가입(2010)", "G20 회원", "PGM·크로뮴·망간 1위", "미국 30% 관세"],
    tagsEn: ["BRICS member (2010)", "G20 member", "No.1 PGM/chromium/manganese", "US 30% tariff"],
    deep: {
      stance: [
        {
          ko: "2010년 BRICS에 합류한 회원국으로, 서방의 대러 제재에 동참하지 않고 유엔 우크라이나 결의에도 기권했다. 2023년 국제형사재판소(ICC)의 푸틴 체포영장을 두고 라마포사 대통령은 체포가 '러시아와의 선전포고'가 될 것이라며 ICC에 면제를 요청했다.",
          en: "A BRICS member since 2010, South Africa did not join Western sanctions on Russia and abstained on UN resolutions on Ukraine. In 2023 President Ramaphosa sought an ICC exemption over Putin's arrest warrant, saying arresting a sitting president would be 'a declaration of war'.",
        },
        {
          ko: "미국과는 관계가 나빠졌다. 2025년 남아공산에 30% 관세가 부과됐고, 2026년 11월 미국은 아프리카 성장기회법(AGOA) 혜택을 2027년 1월 1일부터 빼겠다고 발표했다. 반면 중국은 2026년 남아공산 수입 관세를 철폐했다. 남아공은 2026년 중국·이란과 베이징 주도 해군 훈련을 함께 했다.",
          en: "Ties with the US worsened: a 30% tariff was imposed on South African goods in 2025, and in November 2026 Washington announced South Africa would lose AGOA trade preferences from 1 January 2027. China, by contrast, scrapped import duties on South African goods in 2026, and South Africa joined China and Iran in a Beijing-led naval drill that year.",
        },
      ],
      sanctions: [
        {
          ko: "대러 제재 미참여·우크라이나 결의 기권으로 러시아와의 거리를 지켰다. 2026년 12월에는 남아공 주미대사가 크롬·망간·바나듐·백금족을 미국에 우선 공급하고 20년간 최대 310억 달러 미국산 LNG를 사겠다는 제안을 냈지만 정부는 '위임받지 않은 제안'이라며 부인했다. 자원을 안보 카드로 쓰되 미국에 넘겨주지는 않겠다는 선이다.",
          en: "It did not join sanctions on Russia and abstained on Ukraine resolutions. In December 2026 South Africa's ambassador to Washington floated a proposal for right of first offer to the US on chrome, manganese, vanadium and PGMs plus up to USD 31 billion of US LNG over 20 years — the government disavowed it as unauthorised, signalling it will use resources as a card without handing the US preferential access.",
        },
      ],
      defense: [
        {
          ko: "어느 진영에도 붙지 않으면서 방산은 국내 조달 위주다. 2025~2026년에는 미국의 경고에도 중국·이란과 해군 합동훈련을 여는 등 BRICS 안에서 안보 협력을 드러냈다.",
          en: "It joins neither camp and mostly buys defence domestically. In 2025–2026 it held joint naval drills with China and Iran despite US warnings, signalling security cooperation inside BRICS.",
        },
      ],
      leverage: [
        {
          ko: "백금족(PGM)의 세계 최대 생산국이다. 2025년 백금 채굴 12만 kg은 세계 17만 kg의 70.6%, 팔라듐 7만 kg은 세계 19만 kg의 36.8%(2위)다. 2025년 남아공 PGM 생산은 전력 공급 차질과 심부 광산 비용으로 9% 줄었다.",
          en: "The world's leading PGM producer: 120,000 kg of mined platinum in 2025 was 70.6% of the 170,000 kg world total, and 70,000 kg of palladium was 36.8% (second). South African PGM output fell 9% in 2025 on electricity disruptions and deep-mine costs.",
        },
        {
          ko: "크로뮴과 망간도 1위다. 2025년 크로뮴 2,300만 t은 세계 5,100만 t의 45.1%이고, 미국 크로마이트 수입의 96%가 남아공산이다. 망간 760만 t은 세계 2,000만 t의 38.0%이며 세계 망간 자원의 약 70%가 남아공에 있다.",
          en: "Also No.1 in chromium and manganese: 23 million tonnes of chromium in 2025 was 45.1% of 51 million tonnes worldwide, and 96% of US chromite imports come from South Africa. Manganese was 7.6 million of 20 million tonnes (38.0%), with about 70% of world manganese resources.",
        },
        {
          ko: "미국 핵심광물 50개 가운데 12개를 공급하고, 백금·로듐·크로뮴·군용 바나듐은 미국의 최대 공급국이다. 희망봉 항로는 수에즈·홍해가 막힐 때의 우회로로 2025년 상반기 하루 910만 배럴이 지나갔다.",
          en: "South Africa supplies 12 of the 50 US critical minerals and is the largest US supplier of platinum, rhodium, chromium and military-grade vanadium. The Cape of Good Hope route carried 9.1 mb/d in 1H25 as the bypass when Suez and the Red Sea were disrupted.",
        },
      ],
    },
    facts: [
      { labelKo: "백금(PGM)", labelEn: "Platinum (PGM)", valueKo: "2025년 12만 kg = 세계 17만 kg의 70.6% (1위) · PGM 생산 2025년 −9%", valueEn: "120,000 kg in 2025 = 70.6% of 170,000 kg world (No.1) · PGM output −9% in 2025" },
      { labelKo: "팔라듐", labelEn: "Palladium", valueKo: "2025년 7만 kg = 세계 19만 kg의 36.8% (2위)", valueEn: "70,000 kg in 2025 = 36.8% of 190,000 kg world (No.2)" },
      { labelKo: "크로뮴", labelEn: "Chromium", valueKo: "2025년 2,300만 t = 세계 5,100만 t의 45.1% (1위) · 미국 크로마이트 수입의 96%", valueEn: "23 Mt in 2025 = 45.1% of 51 Mt world (No.1) · 96% of US chromite imports" },
      { labelKo: "망간", labelEn: "Manganese", valueKo: "2025년 760만 t = 세계 2,000만 t의 38.0% (1위) · 세계 자원의 약 70%", valueEn: "7.6 Mt in 2025 = 38.0% of 20 Mt world (No.1) · ~70% of world resources" },
      { labelKo: "미국 관세·AGOA", labelEn: "US tariffs · AGOA", valueKo: "2025년 30% 관세 · 2026-11 AGOA 혜택 제외 발표(2027-01-01 발효)", valueEn: "30% tariff in 2025 · AGOA removal announced Nov 2026 (effective 1 Jan 2027)" },
      { labelKo: "미국 핵심광물", labelEn: "US critical minerals", valueKo: "미국 핵심광물 50개 중 12개 공급 · 백금·로듐·크로뮴·군용 바나듐 최대 공급국", valueEn: "Supplies 12 of 50 US critical minerals · top US supplier of platinum, rhodium, chromium, military-grade vanadium" },
      { labelKo: "우크라이나 결의", labelEn: "UN votes on Ukraine", valueKo: "대러 제재 미참여 · 유엔 결의 기권 · ICC 푸틴 체포영장엔 '선전포고'라며 면제 요청", valueEn: "No sanctions · abstained on UN resolutions · sought ICC exemption, calling arrest 'a declaration of war'" },
      { labelKo: "희망봉 항로", labelEn: "Cape of Good Hope", valueKo: "2025년 상반기 910만 b/d (수에즈·홍해 우회로)", valueEn: "9.1 mb/d in 1H25 (bypass when Suez/Red Sea disrupted)" },
    ],
    symbols: [
      { symbol: "EZA", kind: "etf", labelKo: "iShares MSCI 남아프리카공화국 ETF", labelEn: "iShares MSCI South Africa ETF" },
      { symbol: "USDZAR=X", kind: "fx", labelKo: "미국 달러·남아공 란드", labelEn: "USD / ZAR" },
    ],
    sources: [
      { labelKo: "USGS — Mineral Commodity Summaries 2026: Platinum-Group Metals", labelEn: "USGS — Mineral Commodity Summaries 2026: Platinum-Group Metals", url: "https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-platinum-group.pdf", kind: "official" },
      { labelKo: "USGS — Mineral Commodity Summaries 2026: Chromium", labelEn: "USGS — Mineral Commodity Summaries 2026: Chromium", url: "https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-chromium.pdf", kind: "official" },
      { labelKo: "USGS — Mineral Commodity Summaries 2026: Manganese", labelEn: "USGS — Mineral Commodity Summaries 2026: Manganese", url: "https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-manganese.pdf", kind: "official" },
      { labelKo: "CSIS — 핵심광물·에너지로 미·남아공 관계 재건 (2026-03-18)", labelEn: "CSIS — Using minerals and energy to rebuild the US–South Africa relationship (18 Mar 2026)", url: "https://www.csis.org/analysis/using-minerals-and-energy-rebuild-us-south-africa-relationship", kind: "primary" },
      { labelKo: "Semafor — 남아공, 백금으로 미국과 중국 양쪽에 접근 (2026-09-21)", labelEn: "Semafor — South Africa woos US and China with platinum (21 Sep 2026)", url: "https://www.semafor.com/article/09/21/2026/south-africa-woos-us-and-china-with-platinum", kind: "reliable" },
      { labelKo: "Miningmx — 남아공, 미승인 핵심광물 제안 부인 (2026-12-17)", labelEn: "Miningmx — South Africa rejects unauthorised critical minerals offer to US (17 Dec 2026)", url: "https://www.miningmx.com/news/2026-12-17-sa-rules-out-critical-minerals-proposal-in-us-trade-talks/", kind: "reliable" },
      { labelKo: "VOA Africa / Reuters — 남아공, ICC에 푸틴 체포 면제 요청 (2023-07-18)", labelEn: "VOA Africa / Reuters — South Africa asks ICC for Putin arrest exemption (18 Jul 2023)", url: "https://www.voaafrica.com/a/south-africa-asks-for-putin-arrest-exemption/7185964.html", kind: "reliable" },
      { labelKo: "U.S. EIA — World Oil Transit Chokepoints (2026-03-03)", labelEn: "U.S. EIA — World Oil Transit Chokepoints (3 Mar 2026)", url: "https://www.eia.gov/international/analysis/special-topics/World_Oil_Transit_Chokepoints", kind: "official" },
      { labelKo: "Wikipedia — Member states of BRICS (2026-12-14 갱신)", labelEn: "Wikipedia — Member states of BRICS (updated 14 Dec 2026)", url: "https://en.wikipedia.org/wiki/Member_states_of_BRICS", kind: "reliable" },
    ],
    asOf: SWING_BLOC_AS_OF,
  },

  /* ── 이집트 ──────────────────────────────────────────────────── */
  {
    id: "egy",
    iso: "EGY",
    flag: "🇪🇬",
    nameKo: "이집트",
    nameEn: "Egypt",
    hubKo: "카이로",
    hubEn: "Cairo",
    lat: 30.0444,
    lng: 31.2357,
    tagsKo: ["BRICS 회원(2024-01)", "수에즈 운하", "미국 군사원조 $13.75억", "중국·러시아·걸프 병행"],
    tagsEn: ["BRICS member (Jan 2024)", "Suez Canal", "USD 1.375bn US military aid", "China–Russia–Gulf hedging"],
    deep: {
      stance: [
        {
          ko: "2024년 1월 러시아·중국·이란·UAE 등과 함께 BRICS에 가입했다. 미국의 주요 비나토 동맹국이자 연 13억 7,500만 달러 군사원조 수령국이면서, 중국·러시아·프랑스·걸프 자금을 동시에 끌어들이는 '전략적 동반자이되 전략적 정렬은 아닌' 이중 외교를 쓴다.",
          en: "Egypt joined BRICS in January 2024 with Russia, China, Iran and the UAE. A US major non-NATO ally receiving USD 1.375 billion a year in military aid, it runs a hedging diplomacy — 'strategic partnership without strategic alignment' — pulling in Chinese, Russian, French and Gulf money at once.",
        },
        {
          ko: "2026년 9월 시진핑 중국 국가주석이 이집트를 방문했고, 2026년 10월 미국은 이집트 군사원조 3억 2,000만 달러의 인권 조건을 면제했다. 2026년 7월부터는 미국의 12.5% 관세가 이집트산에 부과되고 있다.",
          en: "Chinese President Xi Jinping visited Egypt in September 2026, and in October 2026 the US waived human-rights conditions on USD 320 million of its military aid. A 12.5% US tariff has applied to Egyptian goods since July 2026.",
        },
      ],
      sanctions: [
        {
          ko: "서방의 대러 제재에는 동참하지 않는다. 세계 최대 밀 수입국(2025/26 약 1,300만 t)으로 러시아가 최대 공급국이다. 2025년에는 LNG 수입도 사상 최대인 900만 t을 기록했고 대부분 미국산이었다. BRICS 가입은 식량·에너지 안보 다변화와 서방 금융 의존 축소를 노린 것이다.",
          en: "Egypt does not join Western sanctions on Russia. As the world's largest wheat importer (~13 million tonnes in 2025/26), it relies on Russia as its main supplier. In 2025 it also imported a record 9 million tonnes of LNG, mostly US-origin. BRICS membership aims to diversify food and energy security and reduce reliance on Western finance.",
        },
      ],
      defense: [
        {
          ko: "무기 공급국을 빠르게 다변화했다. 2013~2023년 미국산 무기 비중은 75%에서 23%로 줄었고, 같은 기간 러시아 무기 수입은 44% 넘게 늘어 세계 3대 수입국이자 아프리카 최대 중국 무기 구매국이 됐다. 프랑스 라팔은 54대를 주문했다.",
          en: "Arms suppliers diversified fast: the US share of Egyptian arms imports fell from 75% to 23% in 2013–2023, while Russian purchases rose more than 44%, making Egypt the world's third-largest Russian arms importer and Africa's top buyer of Chinese arms. France has 54 Rafales on order.",
        },
        {
          ko: "미국과는 2025년 7월 NASAMS 46억 7,000만 달러, 2026년 10월 재블린 8억 3,200만 달러를 승인받았다. 러시아 Su-35는 미국의 제재 위협으로 도입을 포기했다. 2026년에는 중국 HQ-9B 장거리 방공체계를 배치하고 11월 말 시나이로 일부를 옮긴 것으로 보도됐다.",
          en: "From the US it won approval for USD 4.67 billion of NASAMS in July 2025 and USD 832 million of Javelins in October 2026. It dropped Russia's Su-35 after US sanctions threats. In 2026 it deployed China's HQ-9B long-range air-defence system, with batteries reported moving into Sinai in late November.",
        },
        {
          ko: "러시아와는 원자력도 묶여 있다. 로사톰이 엘다바 4.8GW 원전을 짓고 있으며 러시아 대출 250억 달러가 사업비의 약 75%를 댄다.",
          en: "Nuclear ties bind it to Russia too: Rosatom is building the 4.8 GW El Dabaa plant, with a USD 25 billion Russian loan covering about 75% of the cost.",
        },
      ],
      leverage: [
        {
          ko: "수에즈 운하는 최대 지렛대다. 2023년 수입 102억 5,000만 달러에서 홍해 공격으로 2024년 약 40억 달러까지 떨어졌다가, 2025/26 회계연도에는 46억 7,000만 달러(+23%)로 반등했다. 2026년 11월 통항은 33.6% 늘고 수입은 7억 8,000만 달러(전년 동월 대비 +105%)를 기록했다. EIA 집계로 수에즈 운하·SUMED 송유관 통항 석유는 2025년 상반기 490만 배럴/일이다.",
          en: "The Suez Canal is its biggest lever: revenue fell from USD 10.25 billion in 2023 to about USD 4 billion in 2024 under Red Sea attacks, then rebounded to USD 4.67 billion in FY2025/26 (+23%). In November 2026 transits rose 33.6% and revenue hit USD 780 million (+105% year on year). EIA counts 4.9 mb/d of oil through Suez and the SUMED pipeline in 1H25.",
        },
        {
          ko: "걸프 자금이 재정을 받친다. 2024년 UAE의 라스엘헤크마 개발에 350억 달러, 2025년 카타르의 알람엘룸 프로젝트에 297억 달러가 들어왔다. 2024년 회계연도 외국인직접투자(FDI)는 461억 달러로 뛰었고, 2025/26 회계연도 해외 근로자 송금은 473억 달러로 운하 수입의 약 10배다.",
          en: "Gulf money props up the budget: the UAE's USD 35 billion Ras El-Hekma deal in 2024 and Qatar's USD 29.7 billion Alam El Roum project in 2025. FDI reached USD 46.1 billion in FY2023/24, and remittances from Egyptians abroad were USD 47.3 billion in FY2025/26 — about ten times canal revenue.",
        },
        {
          ko: "에너지·식량 취약성도 협상 카드다. LNG 최대 수입국이면서 가스전 생산이 줄어 수입이 늘었고, 밀은 수입의 대부분을 러시아·우크라이나 등 흑해권에 기댄다. IMF 확대신용(EFF) 4차 리뷰에서 12억 달러를 받았고(2025-03), 2024년 3월 변동환율제로 전환했다.",
          en: "Energy and food vulnerability are bargaining chips too: as LNG imports hit records and domestic gas declines, wheat comes mostly from the Black Sea. Egypt drew USD 1.2 billion under the fourth IMF EFF review (March 2025) and moved to a flexible exchange rate in March 2024.",
        },
      ],
    },
    facts: [
      { labelKo: "BRICS", labelEn: "BRICS", valueKo: "2024-01 가입 (러시아·중국·이란·UAE와 동시)", valueEn: "Joined Jan 2024 (with Russia, China, Iran, UAE)" },
      { labelKo: "수에즈 운하", labelEn: "Suez Canal", valueKo: "FY2025/26 $4.67B (+23%) · 2023년 $10.25B → 2024년 약 $4B · 2026-11 $780M (+105%)", valueEn: "FY2025/26 USD 4.67bn (+23%) · USD 10.25bn (2023) → ~USD 4bn (2024) · Nov 2026 USD 780m (+105%)" },
      { labelKo: "수에즈·SUMED 석유", labelEn: "Suez–SUMED oil", valueKo: "2025년 상반기 490만 b/d", valueEn: "4.9 mb/d in 1H25" },
      { labelKo: "밀·LNG", labelEn: "Wheat · LNG", valueKo: "세계 최대 밀 수입국(2025/26 약 1,300만 t, 러시아 최대 공급) · LNG 수입 900만 t(2025, 대부분 미국산)", valueEn: "World's largest wheat importer (~13 Mt 2025/26, Russia top supplier) · 9 Mt LNG imports (2025, mostly US)" },
      { labelKo: "미국 군사원조", labelEn: "US military aid", valueKo: "연 $13.75억 · 2026-10 $3.2억 인권조건 면제 · NASAMS $4.67B(2025-07) · 재블린 $832M(2026-10)", valueEn: "USD 1.375bn/yr · USD 320m HR waiver Oct 2026 · NASAMS USD 4.67bn (Jul 2025) · Javelin USD 832m (Oct 2026)" },
      { labelKo: "무기 다변화", labelEn: "Arms diversification", valueKo: "미국산 비중 75%→23% (2013~23) · 러시아 3대 수입국 · 라팔 54대 · 중국 HQ-9B 배치 보도", valueEn: "US share 75% → 23% (2013–23) · 3rd-largest Russian arms buyer · 54 Rafales · Chinese HQ-9B reported" },
      { labelKo: "걸프 투자", labelEn: "Gulf investment", valueKo: "UAE 라스엘헤크마 $35B(2024) · 카타르 알람엘룸 $29.7B(2025)", valueEn: "UAE Ras El-Hekma USD 35bn (2024) · Qatar Alam El Roum USD 29.7bn (2025)" },
      { labelKo: "송금", labelEn: "Remittances", valueKo: "FY2025/26 $47.3B (운하 수입의 약 10배)", valueEn: "USD 47.3bn in FY2025/26 (~10× canal revenue)" },
    ],
    symbols: [
      { symbol: "EGPT", kind: "etf", labelKo: "VanEck 이집트 ETF", labelEn: "VanEck Egypt ETF" },
      { symbol: "USDEGP=X", kind: "fx", labelKo: "미국 달러·이집트 파운드", labelEn: "USD / EGP" },
      { symbol: "BZ=F", kind: "future", labelKo: "브렌트유 선물", labelEn: "Brent Crude futures" },
    ],
    sources: [
      { labelKo: "Belfer Center — 중견국 이집트: 단기 효능과 장기 취약성 (2026-06-08)", labelEn: "Belfer Center — Egypt as a middle power (8 Jun 2026)", url: "https://www.belfercenter.org/research-analysis/egypt-middle-power-short-term-efficacy-vs-long-term-fragility", kind: "primary" },
      { labelKo: "Al Majalla — 이집트의 다극 균형 외교 (2025-11-26)", labelEn: "Al Majalla — Egypt's multipolar balancing act is paying off (26 Nov 2025)", url: "https://en.majalla.com/node/328492/politics/egypts-multipolar-balancing-act-paying", kind: "reliable" },
      { labelKo: "Capmad — 수에즈 운하 FY2025/26 수입 46.7억 달러 (2026-08-06)", labelEn: "Capmad — Suez Canal revenue rebounds to USD 4.67bn in FY2025/26 (6 Aug 2026)", url: "https://www.capmad.com/post/egypts-suez-canal-authority-posts-revenue-rebound-in-q2-2026", kind: "reliable" },
      { labelKo: "AdriaPorts — 수에즈 운하 11월 통항 +33.6%, 수입 7.8억 달러 (2026-12-05)", labelEn: "AdriaPorts — Suez Canal transits up 33.6% in November; revenue USD 780m (5 Dec 2026)", url: "https://www.adriaports.com/en/news-en/suez-canal-transits-up-33-6-in-november/", kind: "reliable" },
      { labelKo: "Learn Orbis — 이집트 2026: 무역·원조·수에즈·방산 (2026-09-30)", labelEn: "Learn Orbis — Egypt 2026: trade, aid, Suez and defence (30 Sep 2026)", url: "https://learnorbis.com/world/countries/egypt", kind: "reliable" },
      { labelKo: "Modern Diplomacy — 중국·미국·걸프가 카이로를 두고 경쟁 (2026-12-17)", labelEn: "Modern Diplomacy — China, the US and Gulf powers compete for Cairo (17 Dec 2026)", url: "https://moderndiplomacy.eu/2026/12/17/egypt-china-us-gulf-strategic-balancing-cairo/", kind: "reliable" },
      { labelKo: "U.S. EIA — World Oil Transit Chokepoints (2026-03-03)", labelEn: "U.S. EIA — World Oil Transit Chokepoints (3 Mar 2026)", url: "https://www.eia.gov/international/analysis/special-topics/World_Oil_Transit_Chokepoints", kind: "official" },
    ],
    asOf: SWING_BLOC_AS_OF,
  },
];

/**
 * 상황실 「스윙 · BRICS+ 핵심국」 탭 전용 목록(7개국) — 인도는 2026-12-21 전용 탭
 * 「🇮🇳 인도 (글로벌 사우스)」로 분리됐다. 지구본 폴리곤·호버 카드·상세 카드는 계속
 * SWING_BLOC_COUNTRIES(8개국)를 쓴다.
 */
export const SWING_BLOC_TAB_COUNTRIES: readonly SwingBlocCountry[] = SWING_BLOC_COUNTRIES.filter(
  (c) => c.id !== "ind",
);

/** 「스윙 · BRICS+」 탭 상단의 인도 분리 안내 — 원클릭 이동 버튼과 함께 놓는다 */
export const SWING_BLOC_INDIA_SPLIT_NOTE = {
  ko: "인도는 전용 탭으로 분리됨 — 「🇮🇳 인도 (글로벌 사우스)」 탭에서 6대 축 심층 OSINT를 봅니다.",
  en: "India has moved to its own tab — open 「🇮🇳 India (Global South)」 for the 6-axis deep OSINT.",
} as const;

/** 스윙 · BRICS+ 탭 → 「말 vs 돈 이중 장부」 탭 연결 안내 (2026-12-21) */
export const SWING_BLOC_LEDGER_NOTE = {
  ko: "같은 나라의 공식 입장·표결과 실제 러시아 원유·결제·방산 거래를 한 행에서 나란히 대조한 「말 vs 돈 이중 장부」가 상황실에 따로 있습니다.",
  en: "The Situation Room's 「Words vs Money · Double Ledger」 sets each country's official stance and votes against its actual Russian oil, payments and defence trade, row by row.",
} as const;

/** 「말 vs 돈 이중 장부」와 이어지는 스윙 · BRICS+ 5개국 id (diplomacyDoubleLedger.ts와 정렬) */
export const SWING_BLOC_LEDGER_IDS = ["ind", "sau", "are", "tur", "bra"] as const;

export const SWING_BLOC_COUNTRY_BY_ISO: Readonly<Record<string, SwingBlocCountry>> = Object.fromEntries(
  SWING_BLOC_COUNTRIES.map((c) => [c.iso, c]),
);

export const SWING_BLOC_COUNTRY_BY_ID: Readonly<Record<SwingBlocId, SwingBlocCountry>> = Object.fromEntries(
  SWING_BLOC_COUNTRIES.map((c) => [c.id, c]),
) as Record<SwingBlocId, SwingBlocCountry>;

/** 지도 ISO(대문자 3자리)로 스윙 국가를 찾는다. 없으면 null */
export function swingBlocCountryByIso(iso: string | null | undefined): SwingBlocCountry | null {
  if (!iso) return null;
  return SWING_BLOC_COUNTRY_BY_ISO[iso.toUpperCase()] ?? null;
}

export function swingBlocCountryById(id: string | null | undefined): SwingBlocCountry | null {
  if (!id) return null;
  return (SWING_BLOC_COUNTRY_BY_ID as Record<string, SwingBlocCountry>)[id] ?? null;
}

export const SWING_BLOC_ISOS: readonly string[] = SWING_BLOC_COUNTRIES.map((c) => c.iso);
