/**
 * 🇮🇳 인도 (글로벌 사우스) — 상황실 전용 탭의 심층 OSINT 단일 자료.
 *
 * 2026-12-21 「스윙 · BRICS+ 핵심국」 탭에서 인도를 따로 떼어 낸 전용 탭의 본문 자료다.
 * 지구본 「스윙 및 브릭스」 진영 폴리곤·호버 카드는 기존 swingBlocs.ts의 인도 항목을 그대로 쓴다.
 *
 * 지키는 것
 *  - 100% 팩트 기준. 모든 수치·날짜에 확인된 출처(공식·1차·신뢰 매체)를 붙인다.
 *  - 없는 값은 지어내지 않는다. 확인 시점(asOf)을 함께 적는다.
 *  - 연관 시장 심볼은 참고용이며 매수·매도 의견이 아니다(투자 권유 아님).
 *  - 출처 URL은 2026-12-21 기준 실제 접속(HTTP 200 또는 크롤러 정상 수신)을 확인한 주소만 싣는다.
 *  - 6대 축: ① 전략적 자율성 ② 에너지·제재 우회·결제 ③ 방산·핵·해군 ④ 전선·요충지
 *    ⑤ 공급망·반도체·핵심 광물 ⑥ 지구본 핵심 거점(원클릭 이동) + 연관 시장 참고 심볼.
 */

export type IndiaOsintBilingual = { ko: string; en: string };

export type IndiaOsintAxisId = "autonomy" | "energy" | "defense" | "frontline" | "supplyChain";

export type IndiaOsintAxis = {
  id: IndiaOsintAxisId;
  glyph: string;
  titleKo: string;
  titleEn: string;
  summaryKo: string;
  summaryEn: string;
  items: IndiaOsintBilingual[];
};

export type IndiaOsintHub = {
  id: string;
  nameKo: string;
  nameEn: string;
  kindKo: string;
  kindEn: string;
  lat: number;
  lng: number;
  /** 지구본 이동 고도(기본 0.6) */
  altitude?: number;
  noteKo: string;
  noteEn: string;
};

export type IndiaOsintFact = {
  labelKo: string;
  labelEn: string;
  valueKo: string;
  valueEn: string;
};

export type IndiaOsintSymbolKind = "etf" | "fx" | "index" | "future";

export type IndiaOsintSymbol = {
  /** 마켓 참고 심볼 (Yahoo Finance 표기) */
  symbol: string;
  kind: IndiaOsintSymbolKind;
  labelKo: string;
  labelEn: string;
};

export type IndiaOsintSourceKind = "official" | "primary" | "reliable";

export type IndiaOsintSource = {
  labelKo: string;
  labelEn: string;
  url: string;
  kind: IndiaOsintSourceKind;
};

export const INDIA_OSINT_AS_OF = "2026-12";

export const INDIA_OSINT_LABEL = {
  ko: "인도 (글로벌 사우스)",
  en: "India (Global South)",
} as const;

/** 인도 전용 탭 → 「말 vs 돈 이중 장부」 탭 연결 안내 (2026-12-21) */
export const INDIA_OSINT_LEDGER_NOTE = {
  ko: "인도의 유엔 표결·공식 발언과 러시아산 원유 수입·그림자 선단 하역·S-400을 한 화면에서 대조한 「말 vs 돈 이중 장부」가 상황실에 따로 있습니다.",
  en: "The Situation Room's 「Words vs Money · Double Ledger」 sets India's UN votes and official statements against Russian crude imports, shadow-fleet discharges and the S-400, side by side.",
} as const;

export const INDIA_OSINT_COUNTRY = {
  flag: "🇮🇳",
  iso: "IND",
  nameKo: "인도",
  nameEn: "India",
  hubKo: "뉴델리",
  hubEn: "New Delhi",
  lat: 28.6139,
  lng: 77.209,
  tagsKo: ["BRICS 창립 · 2026 의장국", "QUAD · iCET→TRUST", "SCO 정식 회원(2017)", "전략적 자율성"],
  tagsEn: ["BRICS founding · 2026 chair", "QUAD · iCET→TRUST", "SCO full member (2017)", "Strategic autonomy"],
} as const;

/** 화면에 항상 함께 놓는 안내 — 확정 사실 기준, 투자 권유 아님 */
export const INDIA_OSINT_DISCLAIMER = {
  ko: "확인된 공식·1차 자료와 주요 매체 보도만 실었습니다. 확인 시점은 2026-12이며, 미확인 사항은 적지 않았습니다. 연관 참고 심볼은 시장 참고용이며 매수·매도 의견이 아닙니다.",
  en: "Only confirmed official, primary and major-outlet reporting is included, as of December 2026; unconfirmed items are left out. Market symbols are reference-only and not buy/sell advice.",
} as const;

/* ── ①~⑤ 심층 축 ─────────────────────────────────────────────── */
export const INDIA_OSINT_AXES: readonly IndiaOsintAxis[] = [
  {
    id: "autonomy",
    glyph: "①",
    titleKo: "전략적 자율성 · 진영 줄타기",
    titleEn: "Strategic autonomy · hedging across camps",
    summaryKo:
      "BRICS 창립 회원이자 2026년 의장국이면서 QUAD 회원이고, SCO에도 2017년 정식 가입했다. 서방의 대러 제재에는 참여하지 않고 러시아와 전략 동반자 관계를 유지한다.",
    summaryEn:
      "A BRICS founding member and 2026 chair that is also a QUAD member and joined the SCO in 2017. It does not join Western sanctions on Russia and keeps its special strategic partnership with Moscow.",
    items: [
      {
        ko: "BRICS 창립 회원이자 2026년 의장국이다. 2026년 1월 1일 네 번째 의장국(2012·2016·2021년에 이어)을 맡아 9월 12~13일 뉴델리에서 18차 정상회담을 열었다. 확대 회원국은 브라질·러시아·인도·중국·남아공에 이집트·에티오피아·이란·UAE·인도네시아 등이 더해졌고, 인도 의장국 문서는 사우디아라비아를 포함해 11개국으로 집계한다(사우디 지위는 이견 있음).",
        en: "A BRICS founding member and 2026 chair. India took over its fourth chairship (after 2012, 2016 and 2021) on 1 January 2026 and hosted the 18th summit in New Delhi on 12–13 September. Egypt, Ethiopia, Iran, the UAE and Indonesia joined Brazil, Russia, India, China and South Africa; India's chairship counts 11 members including Saudi Arabia (whose status remains disputed).",
      },
      {
        ko: "동시에 QUAD(미국·일본·호주·인도) 회원으로, 2026년 11월 17일 마닐라에서 정상회의(아세안 정상회의 계기)를 열었다. QUAD는 상호방위 조약이 없는 대화체다. 2025년 2월 13일에는 미·인도 핵심·신흥기술 이니셔티브(iCET)가 TRUST(Transforming the Relationship Utilizing Strategic Technology)로 확대 개편돼 반도체·AI·핵심광물·방산까지 넓어졌다.",
        en: "At the same time a QUAD member (US, Japan, Australia, India), it took part in the leaders' meeting in Manila on 17 November 2026 on the sidelines of the ASEAN summit. The QUAD is a dialogue without a mutual-defence treaty. On 13 February 2025 the US–India iCET was upgraded into TRUST (Transforming the Relationship Utilizing Strategic Technology), widening it to semiconductors, AI, critical minerals and defence.",
      },
      {
        ko: "SCO에는 2005년 옵서버를 거쳐 2017년 파키스탄과 함께 정식 가입했다. 2026년 8월 31일~9월 1일 비슈케크 SCO 정상회의에 모디 총리가 참석했고, 8월 31일 푸틴과 별도 회담을 가졌다. BRICS·QUAD·SCO·I2U2·IBSA·IPEF·BIMSTEC 등 주요 다자 틀을 동시에 오가는 나라는 인도가 유일하다.",
        en: "An SCO observer from 2005, it became a full member alongside Pakistan in 2017. Prime Minister Modi attended the Bishkek SCO summit around 31 August–1 September 2026 and met Putin separately on 31 August. India is the only country active across so many major groupings at once: BRICS, QUAD, SCO, I2U2, IBSA, IPEF and BIMSTEC among them.",
      },
      {
        ko: "미국과는 무역 마찰의 법적 근거가 여러 차례 갈렸다. 2025년 8월 27일 상호관세 25%에 러시아산 원유 구매 명목의 25% 벌칙관세가 겹쳐 최고 50%까지 갔다. 2026년 2월 7일 러시아산 원유 벌칙관세가 철회됐고, 2월 20일 미국 연방대법원이 IEEPA 근거 관세를 무효화한 뒤 7월 24일부터 강제노동 조사에 따른 10% Section 301 관세가 적용됐다. 12월 14일에는 17% 관세와 1,850개 품목(약 160억 달러) 면제를 골자로 한 잠정 협정이 실질 타결됐다.",
        en: "Its trade friction with Washington kept changing legal footing. On 27 August 2025 a 25% reciprocal tariff plus a 25% penalty over Russian oil purchases brought duties to as high as 50%. The Russian-oil penalty ended on 7 February 2026; after the US Supreme Court struck down the IEEPA tariffs on 20 February, a 10% Section 301 forced-labour duty took effect on 24 July. On 14 December the two sides reached substantial conclusion of an interim deal: a 17% rate plus exemptions for more than 1,850 product categories (~USD 16 billion).",
      },
      {
        ko: "러시아와는 ‘특별하고 특혜적인 전략 동반자 관계’를 유지한다. 2026년 9월 11일 뉴델리에서 모디-푸틴 정상회담이 열렸고(올해 두 번째), 올해 첫 만남은 8월 31일 비슈케크 SCO 계기였다. 2025-26 회계연도 양국 교역액은 598억 6,000만 달러로 사상 최고였던 FY2024-25(687억 달러)보다 줄었지만, 인도 수입 553억 7,000만 달러·수출 48억 8,000만 달러로 무역적자가 500억 달러를 넘는다.",
        en: "With Russia it keeps a 'Special and Privileged Strategic Partnership'. Modi and Putin met in New Delhi on 11 September 2026 (their second meeting that year, after Bishkek on 31 August). Bilateral goods trade was USD 59.86 billion in FY2025-26, down from a record USD 68.7 billion in FY2024-25: imports from Russia were USD 55.37 billion and exports USD 4.88 billion, leaving a deficit above USD 50 billion.",
      },
    ],
  },
  {
    id: "energy",
    glyph: "②",
    titleKo: "에너지 · 제재 우회 · 결제 메커니즘",
    titleEn: "Energy · sanctions workarounds · payment mechanics",
    summaryKo:
      "원유의 88~90%를 수입에 기대는 인도는 러시아산 비중을 2026년 7월 51%까지 올렸다가 10월 36.9%로 다시 올렸다. 잠나가르(릴라이언스)·바디나르(나야라)·파라디프(IOC) 정유소가 축이고, 대금은 루피 계좌를 거쳐 디르함·위안으로 바꾸는 구조가 자리 잡았다.",
    summaryEn:
      "Importing 88–90% of its crude, India lifted Russia's share to 51% in July 2026 and back up to 36.9% in October. Jamnagar (Reliance), Vadinar (Nayara) and Paradip (IOC) are the hinge refineries, and payments run through rupee accounts converted into dirhams or yuan.",
    items: [
      {
        ko: "인도는 세계 3대 원유 소비국으로 원유 수요의 88~90%를 수입에 기댄다. 러시아산 비중은 FY2023-24 35.9%·FY2024-25 35.8%에서 FY2025-26 30.3%(GTRI)로 내려갔다가, 2026년 7월 51%→8월 44%→9월 33.3%→10월 36.9%로 다시 올랐다. 2026년 10월 러시아산 수입량은 881만 t(전월 대비 +26.2%, 전년 동월 대비 +23%)이고 수입액은 69억 달러(+94%)로 원유 수입액의 38.4%를 차지했다. 이 달 러시아산 단가는 t당 784.3달러로 전체 평균 753달러보다 비쌌다.",
        en: "India is the world's third-largest crude consumer and imports 88–90% of its needs. Russia's share fell from 35.9% in FY2023-24 and 35.8% in FY2024-25 to 30.3% in FY2025-26 (GTRI), then ran 51% in July 2026, 44% in August, 33.3% in September and 36.9% in October. October 2026 Russian imports were 8.81 million tonnes (+26.2% m/m, +23% y/y) worth USD 6.9 billion (+94%), 38.4% of the crude import bill. Russian barrels cost USD 784.3 per tonne that month against USD 753 overall — a premium.",
      },
      {
        ko: "물량은 2026년 6월 약 260만 배럴/일·7월 약 257만 배럴/일로 정점을 찍었다(추적 기관에 따라 7월 280만 배럴/일까지 집계). 이후 9월 약 182만 배럴/일로 줄었고 Kpler는 10월에도 180만~190만 배럴/일로 봤다. 2026년 4~10월 인도 전체 원유 수입량은 전년보다 12.2% 줄었지만 수입액은 20.2% 늘었다.",
        en: "Volumes peaked at about 2.6 million b/d in June 2026 and 2.57 million b/d in July (some trackers put July as high as 2.8 million). They eased to about 1.82 million b/d in September, and Kpler expected 1.8–1.9 million b/d in October. India's total crude imports in April–October 2026 fell 12.2% year on year while the bill rose 20.2%.",
      },
      {
        ko: "결제는 루피 계좌를 거쳐 제3통화로 바꾸는 구조다. 인도 준비은행(RBI)은 2022년 7월 11일 특별 루피 보스트로 계좌(SRVA)를 도입했다. 2026년 3월 기준으로 인도 정유사들은 러시아 판매자가 보유한 해외 특별계좌에 루피를 넣은 뒤 UAE 디르함이나 중국 위안으로 전환해 대금을 치렀고, 싱가포르달러·홍콩달러도 검토 대상이지만 은행별로 취급이 갈렸다.",
        en: "Settlement runs through rupee accounts converted into third currencies. The Reserve Bank of India introduced Special Rupee Vostro Accounts (SRVA) on 11 July 2022. As of March 2026 Indian refiners were depositing rupees into special overseas accounts held by Russian sellers and converting them into UAE dirhams or Chinese yuan; Singapore and Hong Kong dollars were also considered, depending on each bank's comfort.",
      },
      {
        ko: "루피 결제 규모는 2026년 3~5월 분기 수입의 7.1%(약 146억 달러, 루피 1조 3,800억)로 뛰었다. 직전 12~2월은 2.4%(루피 4,250억 6,000만)였다. 미국은 이란전 와중인 2026년 3월 러시아 제재 대상 원유 구매에 임시 면제를 내줬고, 면제는 4월 11일·5월 16일·6월 17일에 차례로 만료된 뒤 연장되지 않았다.",
        en: "Rupee-settled imports jumped to 7.1% of India's merchandise imports in March–May 2026 (about USD 14.6 billion, INR 1.38 lakh crore), from 2.4% (INR 42,506 crore) in the previous three months. Amid the Iran war, Washington issued temporary waivers in March 2026 for purchases of sanctioned Russian crude; they expired on 11 April, 16 May and 17 June and were not renewed.",
      },
      {
        ko: "정유는 잠나가르(릴라이언스)·바디나르(나야라)·파라디프(IOC)가 축이다. 바디나르는 연 2,000만 t 규모로 로스네프트가 49.13%를 보유하고 EU 제재 대상이며, 2026년 1~8월 원유를 100% 러시아산으로 돌렸다(2025년 81%). 잠나가르는 2026년 7~9월 원유의 32%를 러시아산에서 받았고, 2026년 1월에는 릴라이언스가 러시아산을 한 선도 들이지 않았다.",
        en: "Refining hinges on Jamnagar (Reliance), Vadinar (Nayara) and Paradip (IOC). Vadinar, a 20 million tonne a year plant 49.13% owned by Rosneft and under EU sanctions, ran 100% on Russian crude in January–August 2026 (81% in 2025). Jamnagar took 32% of its crude from Russia in July–September 2026, and in January 2026 Reliance bought no Russian crude at all.",
      },
      {
        ko: "제재 충격은 두 차례였다. 2025년 10월 22일 미국이 로스네프트·루코일을 제재하자(이전 러시아산 대인도 공급의 약 60%) 민간 정유사가 직격을 받았고, 2026년 3월 미국이 임시 면제를 내주며 막힌 물량이 다시 흘렀다. 2026년 9월 18일에는 러시아산 원유·가스 5대 구매국에 최대 100% 관세를 매길 수 있는 ‘린지 그레이엄 러시아·이란 제재법’이 서명돼 10월 18일 시행을 앞뒀으나, 10월 16일 트럼프 대통령이 전면 유예했다.",
        en: "There were two sanctions shocks. After the US sanctioned Rosneft and Lukoil on 22 October 2025 (about 60% of Russian supplies to India), private refiners took the hit; temporary US waivers from March 2026 reopened the flow. On 18 September 2026 the Lindsey O. Graham Sanctioning Russia and Iran Act was signed, enabling tariffs of up to 100% on the five largest buyers of Russian oil and gas from 18 October — but on 16 October President Trump waived it across the board.",
      },
    ],
  },
  {
    id: "defense",
    glyph: "③",
    titleKo: "방산 조달 · 핵 억지력 · 해군 확장",
    titleEn: "Defence procurement · nuclear deterrence · naval expansion",
    summaryKo:
      "러시아산 S-400·브라모스를 사면서 라팔·MQ-9B·GE 엔진을 같이 들인다. 국산화는 테자스·아그니 MIRV에서 더디게 진행 중이고, 아리한트급 SSBN 3척과 카르와르·비샤카파트남 해군 기지로 인도양 전력을 넓힌다.",
    summaryEn:
      "India buys Russian S-400s and BrahMos while also taking Rafales, MQ-9Bs and GE engines. Indigenisation through Tejas and Agni MIRV is slow; three Arihant-class SSBNs and the Karwar and Visakhapatnam bases widen its Indian Ocean reach.",
    items: [
      {
        ko: "S-400 ‘수다르샨 차크라’ 5개 대대를 2018년 54억 3,000만 달러(약 3조 5,000억 루피)에 계약해 4개 대대를 받았다. 4번째는 2026년 5~6월 도착해 아삼 인근 동부전선에 배치됐고, 5번째는 2026년 연말~2027년 1~2월 도착 예정으로 2027년 2월까지 잠무·카슈미르 서부전선에 실전 배치할 계획이다. 2026년 3월 국방획득위원회(DAC)는 추가 S-400 5개 대대와 미사일 280여 기 도입 필요성을 승인했고, 8월 러시아가 5,000억 루피 규모 견적을 냈다. 인도는 미국 CAATSA 제재를 받지 않았다.",
        en: "India signed for five S-400 'Sudarshan Chakra' squadrons in 2018 for USD 5.43 billion (about INR 35,000 crore) and has received four. The fourth arrived in May–June 2026 and was deployed near Assam on the eastern front; the fifth is due around end-2026 to January–February 2027 and is planned for the western front in Jammu & Kashmir by February 2027. In March 2026 the Defence Acquisition Council cleared a need for five more S-400 squadrons and about 280 missiles, and in August Russia submitted a quote of over INR 50,000 crore. India has not been sanctioned under US CAATSA.",
      },
      {
        ko: "브라모스는 인도 DRDO와 러시아 NPO 마시노스트로예니야의 합작 미사일로, 2025년 5월 작전 신두르에서 실전에 쓰였다. 첫 수출 계약은 필리핀(2022년 1월 28일, 3억 7,496만 달러·3개 포대)이고 인도는 2026년 안에 인도네시아(7월)·베트남(5월)과도 계약했다. 필리핀은 7억~8억 달러 규모(약 5개 체계·60발) 추가 도입을 협상 중이다. 브라모스-NG는 1.3t·마하 3.5·사거리 400㎞ 이상으로 개발되고 있다.",
        en: "BrahMos is a joint venture of India's DRDO and Russia's NPO Mashinostroyeniya and was used in combat during Operation Sindoor in May 2025. Its first export contract was the Philippines (28 January 2022, USD 374.96 million for three batteries), followed in 2026 by Indonesia (July) and Vietnam (May). Manila is negotiating a follow-up worth USD 700–800 million for about five systems and 60 missiles. The lighter BrahMos-NG (1.3 t, Mach 3.5, 400+ km) is under development.",
      },
      {
        ko: "서방 쪽은 라팔·MQ-9B·GE 엔진으로 보완한다. 2026년 2월 12일 DAC가 라팔 114대(약 400억 달러, 90대 국내 생산) 도입 필요성을 승인했고 계약은 아직 없다. 해군용 라팔-M 26대는 2025년 4월 28일 정부 간 협정으로 약 6조 3,000억 루피에 계약됐다. MQ-9B 31대(약 35억 달러)는 2024년 10월 계약으로 2029년 1월~2030년 9월 인도 예정이며, 공백을 메우려 2026년 8월 17일 무장하지 않은 씨가디언 2기를 30개월 임차했다. GE F414는 테자스 Mk2·AMCA 초기형용으로 공동생산 협상이 이어지고 있지만 상용 계약은 아직 없다.",
        en: "On the Western side India adds Rafales, MQ-9Bs and GE engines. On 12 February 2026 the DAC cleared a need for 114 Rafales (~USD 40 billion, 90 to be built in India); no contract is signed yet. Twenty-six Rafale-Ms for the Navy were contracted on 28 April 2025 for about INR 63,000 crore. Thirty-one MQ-9Bs (~USD 3.5 billion) were signed in October 2024 for delivery from January 2029 to September 2030, and on 17 August 2026 India leased two unarmed Sea Guardians for 30 months to bridge the gap. GE's F414 co-production for Tejas Mk2 and early AMCA batches is still under negotiation, with no commercial contract yet.",
      },
      {
        ko: "국산화는 더디다. 테자스 Mk1A는 180대(2021년 83대+2025년 9월 97대)를 주문했지만 엔진 인도 지연으로 2026년 3월까지 24대 납기 예정 중 5대만 인도됐고, 2021년 계약한 엔진 99기 가운데 2026년 초까지 6기만 도착했다. 2026년 2월 7일 테자스 Mk1 추락 사고 뒤 약 30대가 비행을 멈췄다. 아그니-5는 2024년 3월 ‘미션 디바야스트라’ 첫 MIRV 시험 뒤 2026년 5월 8일 두 번째 MIRV 비행시험에 성공했다.",
        en: "Indigenisation is slow. Of 180 Tejas Mk1As ordered (83 in 2021 and 97 in September 2025), only five of 24 due by March 2026 were delivered, and just six of 99 engines contracted in 2021 had arrived by early 2026. After a Tejas Mk1 crash on 7 February 2026 about 30 aircraft were grounded. The Agni-5, first tested with MIRV under 'Mission Divyastra' in March 2024, flew a second MIRV test on 8 May 2026.",
      },
      {
        ko: "핵 억지력은 2003년 독트린의 ‘선제 불사용(No First Use)’과 대규모 보복에 기초한다. SIPRI는 2026년 1월 인도의 핵탄두를 약 190발(파키스탄 170발·중국 620발)으로 추정한다. 2026년 4월 3일 비샤카파트남 조선소에서 3번째 SSBN ‘인스 아리단(INS Aridhaman)’이 취역해 아리한트·아리갓에 이어 3척 체제가 됐고, 8개 발사관에 사거리 3,500㎞ K-4 또는 750㎞ K-15를 싣는다. 4번째 ‘아리수단’은 2027년 취역 예정이다.",
        en: "Nuclear deterrence rests on the 2003 doctrine of No First Use and massive retaliation. SIPRI estimated India's stockpile at about 190 warheads in January 2026 (Pakistan 170, China 620). On 3 April 2026 the third SSBN, INS Aridhaman, was commissioned at Visakhapatnam, giving India three boats alongside Arihant and Arighaat; its eight tubes carry the 3,500 km K-4 or the 750 km K-15. The fourth boat, INS Arisudan, is due in 2027.",
      },
      {
        ko: "해군 기지: 서해안 카르와르(프로젝트 시버드)는 2A단계에서 이중용도 해군 항공기지·정비창·물류시설을 짓고 있고, 2026년 10월 8일 CDS가 2A단계 거주·기반 시설을 준공했다. 동해안 비샤카파트남은 동부해군사령부 본부로 라팔-M을 위한 INS 데가 개조와 항모 2척 동시 정박 부두(2032년 목표)를 추진 중이며, 인도 해군은 3번째 항공모함과 230척 안팎 함정·500기 이상 항공기 전력을 목표로 한다.",
        en: "Naval bases: on the west coast, Karwar (Project Seabird) Phase IIA is building a dual-use naval air station, a full dockyard and logistics facilities, with the CDS inaugurating Phase IIA residential and utility infrastructure on 8 October 2026. On the east coast, Visakhapatnam is the Eastern Naval Command headquarters and is preparing INS Dega for Rafale-Ms and a twin-carrier berth targeted for 2032; the Navy's roadmap aims at a third aircraft carrier and around 230 warships with more than 500 aircraft.",
      },
    ],
  },
  {
    id: "frontline",
    glyph: "④",
    titleKo: "전선 · 지정학 요충지 (LAC · 인도양 · 서남아)",
    titleEn: "Frontlines · geopolitical chokepoints (LAC · Indian Ocean · South Asia)",
    summaryKo:
      "히말라야 LAC에서는 라다크 완충지대와 아루나찰 대치가 이어지고, 안다만·니코바르는 말라카 서쪽 입구를 보는 3군 통합사령부다. 스리랑카·몰디브·방글라데시 정세와 차바하르·INSTC·IMEC 회랑이 인도양 주도의 축이다.",
    summaryEn:
      "Along the Himalayan LAC, Ladakh buffer zones and Arunachal face-offs persist; the Andaman and Nicobar Command is India's tri-service watch on the western mouth of Malacca. Sri Lanka, the Maldives and Bangladesh, plus the Chabahar–INSTC–IMEC corridors, anchor its Indian Ocean position.",
    items: [
      {
        ko: "라다크 LAC: 2020년 5월 충돌 뒤 2024년 10월 데프상·뎀초크에서 분리 이탈이 합의돼 11월부터 순찰이 재개됐다. 갈완·고그라·핫스프링스·판공초 북·남안 5개 지점에는 완충지대가 남아 있고, 인도는 2020년 5월 이전 진지 복귀를 요구한다. LAC 전체는 약 3,488㎞다.",
        en: "Ladakh LAC: after the May 2020 clashes, disengagement at Depsang and Demchok was agreed in October 2024 and patrolling resumed that November. Buffer zones remain at five other friction points — Galwan, Gogra, Hot Springs and the north and south banks of Pangong Tso — and India insists on a return to pre-May 2020 positions. The LAC runs about 3,488 km.",
      },
      {
        ko: "아루나찰 LAC: 2026년 9월 6~7일 와차-다마이(키비투)에서 첫 군단장급 회담이 열렸고, 11월 8일부터 약 10일간 두 번째 회담이 진행돼 대치 지점 수를 크게 줄이고 접촉 방지 표준작전절차(SOP)를 마련했다. 순찰 한계 등 일부 쟁점은 미해결이다. 8월 25일에는 베이징에서 도발-왕이 특별대표 25차 회담이 열렸다.",
        en: "Arunachal LAC: the first corps-commander-level talks were held at Wacha–Damai in the Kibithoo sector on 6–7 September 2026, and a second round ran for about ten days from 8 November, sharply reducing face-off points and setting standard operating procedures to prevent friction. Limits on patrolling at one point remain unresolved. On 25 August the 25th round of Special Representatives' talks (Doval–Wang Yi) took place in Beijing.",
      },
      {
        ko: "안다만·니코바르 사령부(ANC)는 2001년 창설된 인도 유일의 3군 통합사령부다. 인도양·남중국해를 잇는 말라카 해협 서쪽 입구를 내려다보며, 인도양을 지나는 선박 12만 척 중 약 7만 척이 말라카 및 인근 해로를 지난다. 최남단 그레이트니코바르(캠벨베이의 INS 바즈)는 말라카에서 약 74㎞다.",
        en: "The Andaman and Nicobar Command (ANC), set up in 2001, is India's only integrated tri-service command. It overlooks the western approach to the Strait of Malacca between the Indian Ocean and South China Sea; of about 120,000 ships transiting the Indian Ocean, nearly 70,000 pass Malacca and adjacent channels. Great Nicobar, with INS Baaz at Campbell Bay, lies about 74 km from Malacca.",
      },
      {
        ko: "2026년 2월 27일 인도 내각은 그레이트니코바르에 1,500억 루피(약 20억 달러) 규모 새 군사공항을 승인하고 기존 활주로 2곳도 연장하기로 했다. INS 바즈 활주로를 3,000피트에서 9,000~10,000피트로 늘리는 계획은 약 5년째 승인 대기 중이다. 인도 해군은 ANC에 30척 넘는 함정과 도르니에 초계기·헬기를 둔다.",
        en: "On 27 February 2026 India's Cabinet approved a new military airfield on Great Nicobar worth INR 15,000 crore (~USD 2 billion) and the extension of two existing runways. Expanding the INS Baaz runway from about 3,000 ft to 9,000–10,000 ft has been awaiting approval for roughly five years. The Navy keeps more than 30 vessels plus Dornier patrol aircraft and helicopters under the ANC.",
      },
      {
        ko: "스리랑카는 2025년 인도와 국방 MOU를 맺고 2026년 9월 9일 라즈나트 싱 국방장관 방문(1988년 이후 약 38년 만의 인도 국방장관 방문)을 받았다. 콜롬보는 2024년 1월부터 외국 연구선 입항을 멈췄고 2026년 3월 중국 연구선 스위옌 6(Shi Yan 6) 입항도 거부했다. 인도는 콜롬보 웨스트 국제터미널·칸케산투라이항 보수·트링코말리 개발에 관여한다.",
        en: "Sri Lanka signed a defence MoU with India in 2025 and hosted Defence Minister Rajnath Singh on 9 September 2026 — the first visit by an Indian defence minister in nearly four decades. Colombo has paused foreign research-vessel visits since January 2024 and in March 2026 refused entry to the Chinese vessel Shi Yan 6. India is involved in the Colombo West International Terminal, Kankesanthurai port refurbishment and Trincomalee development.",
      },
      {
        ko: "몰디브는 2023년 ‘인도 아웃’으로 당선된 무이주 대통령 아래에서도 경제난 뒤 인도와 관계를 복원했다. 2025년 7월 모디 방문 때 13개 MOU, 5억 6,500만 달러 신용한도, 7억 5,680만 달러 통화 스왑 협정이 나왔다. 방글라데시는 2026년 2월 12일 총선에서 BNP가 3분의 2 의석으로 승리해 타리크 라흐만이 총리가 됐고, 인도는 관계 재설정을 시도하고 있다.",
        en: "In the Maldives, President Muizzu — elected in 2023 on an 'India Out' platform — restored ties after economic pressure brought a reset: Modi's July 2025 visit produced 13 MoUs, a USD 565 million credit line and a USD 756.8 million currency swap. In Bangladesh, the BNP and allies won a two-thirds majority in the 12 February 2026 election and Tarique Rahman became prime minister, with India seeking to reset ties.",
      },
      {
        ko: "파키스탄: 2025년 4월 22일 파할감 테러(26명 사망) 뒤 5월 7일 작전 신두르로 인도가 파키스탄 내 9개 지점을 타격했고 5월 10일 휴전이 성립됐다. 1년 뒤인 2026년 5월에도 국경 폐쇄·교역 중단·영사 관계 단절이 이어지고 인더스강 수 이용 조약(IWT)도 효력이 정지돼 있다.",
        en: "Pakistan: after the Pahalgam attack on 22 April 2025 killed 26 civilians, India launched Operation Sindoor on 7 May, striking nine sites, and a ceasefire took effect on 10 May. Even in May 2026 the border remains shut, trade is suspended, diplomatic ties are downgraded and the Indus Waters Treaty remains in abeyance.",
      },
      {
        ko: "회랑: 차바하르항은 인도 포츠 글로벌(IPGL)이 2024년 5월 13일 10년 운영 계약을 맺고 1억 2,000만 달러 투입을 마쳤지만, 미국의 조건부 제재 면제가 2026년 4월 26일 만료됐고 2026-27 예산에 배정이 없다. 8월 보도에 따르면 인도는 제재가 풀린 뒤 통제권을 되찾는 조건으로 터미널 운영을 이란 측에 임시 이관하는 방안을 협의 중이었다. 12월 3~4일 테헤란 ECO 선언은 차바하르와 인도-유럽 7,200㎞ 국제남북수송회랑(INSTC)을 지지했고, 인도-중동-유럽 경제회랑(IMEC)은 2026년 2월 28일 시작된 이란전으로 호르무즈 통항이 차질을 빚으며 취약해졌다.",
        en: "Corridors: India's IPGL has operated Chabahar port under a 10-year contract signed on 13 May 2024 and completed its USD 120 million investment, but the US conditional sanctions waiver expired on 26 April 2026 and the 2026-27 budget carries no allocation. In August it was reported that India was finalising a temporary handover of terminal operations to Iran, with safeguards to regain control once sanctions lift. The Tehran ECO declaration of 3–4 December backed Chabahar and the 7,200 km INSTC to Europe, while the India–Middle East–Europe corridor (IMEC) is exposed by the strike on Hormuz traffic after the Iran war began on 28 February 2026.",
      },
    ],
  },
  {
    id: "supplyChain",
    glyph: "⑤",
    titleKo: "글로벌 공급망 · 반도체 · 핵심 광물",
    titleEn: "Global supply chains · semiconductors · critical minerals",
    summaryKo:
      "사난드의 마이크론 패키징 공장이 2026년 2월 가동을 시작했고 도레라의 타타-PSMC 팹은 2028년 예정이다. 전 세계 아이폰의 26~28%가 인도에서 조립되고, 희토류 자석·의약품 원료(API)는 여전히 중국 의존도가 90%·73.7% 수준이다.",
    summaryEn:
      "Micron's Sanand assembly plant started in February 2026 and Tata–PSMC's Dholera fab is due in 2028. India assembles 26–28% of the world's iPhones, while rare-earth magnets and pharma APIs remain about 90% and 73.7% China-dependent.",
    items: [
      {
        ko: "반도체: 2026년 2월 28일 구자라트 사난드의 마이크론 ATMP 공장(약 27억 5,000만 달러)이 가동을 시작해 델에 첫 인도산 메모리 모듈을 보냈다. 상업 생산 중인 곳은 마이크론·케이네스 세미콘·CG 세미 등 패키징·테스트 공장이고, 인도 유일의 실리콘 웨이퍼 팹인 타타-PSMC 도레라 공장(9조 1,000억 루피·월 5만 장)은 건설 중으로 2028년 가동 예정이다. 정부는 2026년 4월 16일 도레라 팹 전용 경제특구(66.166㏊)를 지정했다.",
        en: "Semiconductors: Micron's Sanand assembly, test, marking and packaging plant (~USD 2.75 billion) opened on 28 February 2026 and shipped the first made-in-India memory modules to Dell. Micron, Kaynes Semicon and CG Semi are among the packaging and test plants in commercial operation; Tata–PSMC's Dholera fab — India's only approved silicon wafer fab, INR 91,000 crore for 50,000 wafers a month — is under construction and due in 2028. On 16 April 2026 the government notified a dedicated 66.166-hectare SEZ for the Dholera fab.",
      },
      {
        ko: "애플·폭스콘: 2025년 전 세계 아이폰 조립의 23%를 인도가 맡았고 2026년에는 26~28%로 늘어날 전망이다(카운터포인트·Smart Analytics Global). FY2021-22~FY2025-26 5년간 인도에서 조립된 아이폰 생산액은 약 700억 달러로 수출 비중이 73.6%였고, 이 기간 수출액에서 타타 일렉트로닉스(263억 달러)가 폭스콘(256억 달러)을 앞섰다. 아이폰 18 프로 시리즈도 2026년 8월부터 인도에서 양산에 들어가 9월 출시에 맞춰 수출됐다.",
        en: "Apple and Foxconn: India assembled 23% of the world's iPhones in 2025, projected to reach 26–28% in 2026 (Counterpoint, Smart Analytics Global). Over the five PLI years FY2021-22 to FY2025-26, iPhone output in India was worth about USD 70 billion with exports at 73.6%; on exports Tata Electronics (USD 26.3 billion) edged past Foxconn (USD 25.6 billion). iPhone 18 Pro series production also began in India in August 2026 ahead of the September launch.",
      },
      {
        ko: "핵심 광물: 인도는 리튬·코발트·니켈·칼륨을 수입에 크게 기댄다. 정부는 2024-25~2030-31년 국립핵심광물미션(NCMM)에 1조 6,300억 루피를 배정해 국내 탐사 1,200건·해외 광산 50개 확보를 목표로 하고, 2026년 7월까지 핵심광물 광구 56개와 탐사허가 11개를 경매했다. 카빌(KABIL)은 아르헨티나 카타마르카주의 리튬 염수 5개 블록(1만 5,703㏊) 탐사·개발 계약을 맺었다.",
        en: "Critical minerals: India relies heavily on imports for lithium, cobalt, nickel and potash. The National Critical Mineral Mission (NCMM) has INR 16,300 crore for FY2024-25 to 2030-31, targeting 1,200 domestic exploration projects and 50 foreign mines; by July 2026 the government had auctioned 56 critical mineral blocks and 11 exploration licences. State-owned KABIL signed an exploration and development deal for five lithium brine blocks (15,703 hectares) in Catamarca, Argentina.",
      },
      {
        ko: "희토류: 2024-25년 인도는 희토류 영구자석 5만 3,000t 이상을 수입했고 90% 이상이 중국산이다. 2025년 4월 중국의 7개 중희토류 수출 허가제 뒤 인도 방산용 자석 재고는 2~3주분이 됐다. 2026년 12월 14일 하이데라바드의 미드웨스트 에너지 공장이 연 500t 규모로 가동을 시작했고, 정부는 연 6,000t까지 늘리는 보조금 제도(인센티브 6,450억 루피·자본보조 750억 루피)를 운영한다.",
        en: "Rare earths: in 2024-25 India imported more than 53,000 tonnes of rare-earth permanent magnets, over 90% from China. After China's April 2025 licensing rules on seven heavy rare earths, India's usable defence magnet stock fell to two to three weeks. On 14 December 2026 Midwest Energy's plant in Hyderabad opened as India's first integrated commercial sintered NdFeB magnet line at 500 tonnes a year; the government scheme supports up to 6,000 tonnes a year with INR 6,450 crore in incentives and INR 750 crore in capital subsidy.",
      },
      {
        ko: "의약품 원료(API): 인도는 주요 의약품 원료를 중국에 크게 의존한다. FY2024-25년 API·벌크의약품·중간체 200개 품목 수입액은 약 43억 5,000만 달러로 이 가운데 중국산이 73.7%였다. 10년간 중국 의존도는 67%→75%로 올랐고, 정부는 기존 6,940억 루피 벌크의약품 PLI 위에 7,000억 루피 규모의 새 API 지원안을 준비 중이다.",
        en: "Pharma APIs: India leans heavily on China for key active ingredients. In FY2024-25 it imported about 200 categories of APIs, bulk drugs and intermediates worth USD 4.35 billion, 73.7% of it from China. Dependence rose from 67% to 75% over ten years, and a new INR 7,000 crore API scheme is being prepared on top of the INR 6,940 crore bulk-drug PLI.",
      },
    ],
  },
];

/* ── ⑥ 지구본 핵심 거점 (원클릭 이동) ─────────────────────────── */
export const INDIA_OSINT_HUBS: readonly IndiaOsintHub[] = [
  {
    id: "new-delhi",
    nameKo: "뉴델리",
    nameEn: "New Delhi",
    kindKo: "수도",
    kindEn: "Capital",
    lat: 28.6139,
    lng: 77.209,
    noteKo: "18차 BRICS 정상회담(2026-09-12~13) 개최지. 모디-푸틴 정상회담도 9월 11일 열렸다.",
    noteEn: "Host of the 18th BRICS summit (12–13 Sep 2026); Modi met Putin here on 11 September.",
  },
  {
    id: "jamnagar",
    nameKo: "잠나가르 정유단지",
    nameEn: "Jamnagar refinery complex",
    kindKo: "정유",
    kindEn: "Refinery",
    lat: 22.35,
    lng: 69.87,
    noteKo: "릴라이언스 잠나가르. 2026년 7~9월 원유의 32%를 러시아산에서 받았다.",
    noteEn: "Reliance's Jamnagar complex took 32% of its crude from Russia in July–September 2026.",
  },
  {
    id: "vadinar",
    nameKo: "바디나르 정유소",
    nameEn: "Vadinar refinery",
    kindKo: "정유",
    kindEn: "Refinery",
    lat: 22.32,
    lng: 69.8,
    noteKo: "나야라(연 2,000만 t, 로스네프트 49.13%). 2026년 1~8월 원유 100%가 러시아산이었다.",
    noteEn: "Nayara (20 Mt/yr, Rosneft 49.13%); 100% Russian crude in January–August 2026.",
  },
  {
    id: "paradip",
    nameKo: "파라디프 정유소",
    nameEn: "Paradip refinery",
    kindKo: "정유",
    kindEn: "Refinery",
    lat: 20.27,
    lng: 86.62,
    noteKo: "IOC 파라디프. 러시아산 원유 주요 수입 정유소 가운데 한 곳이다.",
    noteEn: "IOC's Paradip plant, one of the main Russian-crude importing refineries.",
  },
  {
    id: "leh",
    nameKo: "레 (라다크)",
    nameEn: "Leh, Ladakh",
    kindKo: "LAC 전선",
    kindEn: "LAC front",
    lat: 34.1526,
    lng: 77.5771,
    noteKo: "동부 라다크 LAC. 데프상·뎀초크 순찰은 2024년 11월 재개됐다.",
    noteEn: "Eastern Ladakh LAC; patrolling at Depsang and Demchok resumed in November 2024.",
  },
  {
    id: "tawang",
    nameKo: "다왕 (아루나찰)",
    nameEn: "Tawang, Arunachal",
    kindKo: "LAC 전선",
    kindEn: "LAC front",
    lat: 27.586,
    lng: 91.859,
    noteKo: "아루나찰 LAC 구역. 2026년 9·11월 인도-중국 군단장급 회담이 열렸다.",
    noteEn: "Arunachal LAC sector; India–China corps-commander talks were held in Sep and Nov 2026.",
  },
  {
    id: "port-blair",
    nameKo: "포트블레어",
    nameEn: "Port Blair",
    kindKo: "3군 사령부",
    kindEn: "Tri-service HQ",
    lat: 11.6234,
    lng: 92.7265,
    noteKo: "안다만·니코바르 사령부(ANC, 2001) 본부. 인도 유일의 3군 통합사령부다.",
    noteEn: "Headquarters of the Andaman and Nicobar Command (2001), India's only tri-service command.",
  },
  {
    id: "campbell-bay",
    nameKo: "캠벨베이 (INS 바즈)",
    nameEn: "Campbell Bay, INS Baaz",
    kindKo: "공군기지",
    kindEn: "Air station",
    lat: 7.002,
    lng: 93.89,
    noteKo: "그레이트니코바르 최남단 군 비행장. 말라카 해협에서 약 74㎞다.",
    noteEn: "India's southernmost military airfield on Great Nicobar, about 74 km from Malacca.",
  },
  {
    id: "visakhapatnam",
    nameKo: "비샤카파트남",
    nameEn: "Visakhapatnam",
    kindKo: "해군기지",
    kindEn: "Naval base",
    lat: 17.6868,
    lng: 83.2185,
    noteKo: "동부해군사령부 본부. 2026년 4월 3일 3번째 SSBN 인스 아리단이 취역했다.",
    noteEn: "Eastern Naval Command HQ; the third SSBN INS Aridhaman was commissioned here on 3 April 2026.",
  },
  {
    id: "karwar",
    nameKo: "카르와르 (INS 카담바)",
    nameEn: "Karwar, INS Kadamba",
    kindKo: "해군기지",
    kindEn: "Naval base",
    lat: 14.813,
    lng: 74.128,
    noteKo: "프로젝트 시버드. 2026년 10월 8일 2A단계 시설이 준공됐다.",
    noteEn: "Project Seabird; Phase IIA infrastructure was inaugurated on 8 October 2026.",
  },
  {
    id: "sriperumbudur",
    nameKo: "스리페룸부두르 (첸나이)",
    nameEn: "Sriperumbudur, Chennai",
    kindKo: "제조 허브",
    kindEn: "Manufacturing hub",
    lat: 12.9667,
    lng: 79.9333,
    noteKo: "아이폰 조립 허브. 폭스콘·타타 일렉트로닉스가 인도산 아이폰을 만든다.",
    noteEn: "iPhone assembly hub where Foxconn and Tata Electronics build India-made iPhones.",
  },
  {
    id: "sanand",
    nameKo: "사난드",
    nameEn: "Sanand",
    kindKo: "반도체",
    kindEn: "Semiconductor",
    lat: 22.99,
    lng: 72.38,
    noteKo: "마이크론 ATMP 공장(2026-02-28 가동). 인도 첫 상업 반도체 생산 거점이다.",
    noteEn: "Micron's ATMP plant opened on 28 February 2026 — India's first commercial chip output site.",
  },
  {
    id: "dholera",
    nameKo: "도레라",
    nameEn: "Dholera",
    kindKo: "반도체",
    kindEn: "Semiconductor",
    lat: 22.28,
    lng: 72.2,
    noteKo: "타타-PSMC 실리콘 팹. 인도 유일의 승인 웨이퍼 팹으로 2028년 가동 예정이다.",
    noteEn: "Tata–PSMC silicon fab, India's only approved wafer fab, due to start in 2028.",
  },
  {
    id: "chabahar",
    nameKo: "차바하르항",
    nameEn: "Chabahar Port",
    kindKo: "항만",
    kindEn: "Port",
    lat: 25.289,
    lng: 60.643,
    noteKo: "인도 IPGL이 운영해 온 이란 항만. 2026-04-26 미국 제재 면제 만료로 운영이 멈춰 있다.",
    noteEn: "Iranian port long run by India's IPGL; operations stalled after the US waiver expired on 26 April 2026.",
  },
];

/* ── 핵심 수치 ─────────────────────────────────────────────────── */
export const INDIA_OSINT_FACTS: readonly IndiaOsintFact[] = [
  {
    labelKo: "원유 수입 의존도",
    labelEn: "Crude import dependence",
    valueKo: "약 88~90% · 세계 3대 소비국",
    valueEn: "~88–90% · world's 3rd-largest consumer",
  },
  {
    labelKo: "러시아산 비중",
    labelEn: "Russian share of crude",
    valueKo: "FY24-25 35.8% → 2026-07 51% → 09 33.3% → 10 36.9%",
    valueEn: "FY24-25 35.8% → Jul 2026 51% → Sep 33.3% → Oct 36.9%",
  },
  {
    labelKo: "러시아산 원유 2026-10",
    labelEn: "Russian crude · Oct 2026",
    valueKo: "881만 t(+26.2%) · 수입액 69억 달러(+94%) · 원유 수입액의 38.4%",
    valueEn: "8.81 Mt (+26.2%) · USD 6.9bn (+94%) · 38.4% of the crude bill",
  },
  {
    labelKo: "미국 관세",
    labelEn: "US tariffs",
    valueKo: "2025-08 50% → 2026-02-07 벌칙관세 철회 → 2026-07-24 Section 301 10% → 2026-12-14 잠정 17% 합의",
    valueEn: "50% Aug 2025 → penalty lifted 7 Feb 2026 → 10% Section 301 from 24 Jul 2026 → interim 17% deal 14 Dec 2026",
  },
  {
    labelKo: "인도-러시아 교역",
    labelEn: "India–Russia trade",
    valueKo: "FY2025-26 598억 6,000만 달러 (수입 553억 7,000만 · 수출 48억 8,000만)",
    valueEn: "USD 59.86bn in FY2025-26 (imports USD 55.37bn · exports USD 4.88bn)",
  },
  {
    labelKo: "S-400",
    labelEn: "S-400",
    valueKo: "54억 3,000만 달러(2018) · 5개 대대 중 4개 인도 · 5번째 2027-02 배치 예정 · 추가 5개 대대 승인(2026-03)",
    valueEn: "USD 5.43bn (2018) · 4 of 5 delivered · 5th due for deployment by Feb 2027 · 5 more squadrons cleared (Mar 2026)",
  },
  {
    labelKo: "핵탄두 · SSBN",
    labelEn: "Warheads · SSBN",
    valueKo: "SIPRI 2026-01 약 190발 · 인스 아리단 취역 2026-04-03 (3번째 SSBN)",
    valueEn: "~190 warheads per SIPRI (Jan 2026) · INS Aridhaman commissioned 3 Apr 2026 (3rd SSBN)",
  },
  {
    labelKo: "방산 수출",
    labelEn: "Defence exports",
    valueKo: "FY2025-26 3조 8,424억 루피(약 41억 1,000만 달러, +62.7%)",
    valueEn: "INR 38,424 crore in FY2025-26 (~USD 4.11bn, +62.7%)",
  },
  {
    labelKo: "LAC",
    labelEn: "LAC",
    valueKo: "약 3,488㎞ · 데프상·뎀초크 순찰 재개(2024-11) · 아루나찰 군단장급 회담 2차(2026-11)",
    valueEn: "~3,488 km · patrolling resumed at Depsang–Demchok (Nov 2024) · 2nd corps-commander round in Arunachal (Nov 2026)",
  },
  {
    labelKo: "안다만·니코바르",
    labelEn: "Andaman & Nicobar",
    valueKo: "ANC 2001 창설 · 그레이트니코바르 신공항 1조 5,000억 루피 승인(2026-02-27) · 말라카 약 74㎞",
    valueEn: "ANC since 2001 · new Great Nicobar airfield INR 15,000 crore cleared (27 Feb 2026) · ~74 km from Malacca",
  },
  {
    labelKo: "반도체",
    labelEn: "Semiconductors",
    valueKo: "마이크론 사난드 가동(2026-02-28) · 타타-PSMC 도레라 2028년 가동 예정",
    valueEn: "Micron Sanand operating (28 Feb 2026) · Tata–PSMC Dholera due 2028",
  },
  {
    labelKo: "아이폰 생산",
    labelEn: "iPhone output",
    valueKo: "2025년 세계 생산의 23% → 2026년 26~28% 전망",
    valueEn: "23% of global output in 2025 → 26–28% forecast for 2026",
  },
  {
    labelKo: "희토류 자석",
    labelEn: "Rare-earth magnets",
    valueKo: "2024-25 수입 5만 3,000t 이상 · 90% 이상 중국산 · 국내 첫 공장 500t(2026-12-14)",
    valueEn: ">53,000 t imported in 2024-25 · >90% from China · first domestic plant 500 t (14 Dec 2026)",
  },
  {
    labelKo: "의약품 원료(API)",
    labelEn: "Pharma APIs",
    valueKo: "FY2024-25 43억 5,000만 달러 · 중국산 73.7%",
    valueEn: "USD 4.35bn in FY2024-25 · 73.7% from China",
  },
];

/* ── 연관 시장 참고 심볼 (매수·매도 의견 아님) ──────────────────── */
export const INDIA_OSINT_SYMBOLS: readonly IndiaOsintSymbol[] = [
  { symbol: "INDA", kind: "etf", labelKo: "iShares MSCI 인도 ETF", labelEn: "iShares MSCI India ETF" },
  { symbol: "INR=X", kind: "fx", labelKo: "미국 달러·인도 루피", labelEn: "USD / INR" },
  { symbol: "^NSEI", kind: "index", labelKo: "NIFTY 50 지수", labelEn: "NIFTY 50 index" },
  { symbol: "BZ=F", kind: "future", labelKo: "브렌트유 선물", labelEn: "Brent Crude futures" },
];

/* ── 확인된 출처 (전부 2026-12-21 접속 확인) ───────────────────── */
export const INDIA_OSINT_SOURCES: readonly IndiaOsintSource[] = [
  {
    labelKo: "PM India — 18차 BRICS 정상회의 계기 모디-푸틴 회담 (2026-09-11)",
    labelEn: "PM India — PM meets the President of Russia on the sidelines of the BRICS summit (11 Sep 2026)",
    url: "https://www.pmindia.gov.in/en/news_updates/pm-meets-with-the-president-of-the-russian-federation-on-the-sidelines-of-brics-summit/",
    kind: "official",
  },
  {
    labelKo: "주베이징 인도 대사관 — 인도-SCO 협력 (2026-10 갱신)",
    labelEn: "Embassy of India, Beijing — India–SCO cooperation (updated Oct 2026)",
    url: "https://www.eoibeijing.gov.in/page/india-sco-cooperation/",
    kind: "official",
  },
  {
    labelKo: "인도 총리실 과학고문실 — 미-인도 TRUST 이니셔티브(옛 iCET)",
    labelEn: "Principal Scientific Adviser, India — US–India TRUST initiative (formerly iCET)",
    url: "https://www.psa.gov.in/trust",
    kind: "official",
  },
  {
    labelKo: "Reserve Bank of India — 루피 무역 결제(SRVA) 고시 (2022-07-11)",
    labelEn: "Reserve Bank of India — International trade settlement in INR / SRVA circular (11 Jul 2022)",
    url: "https://rbi.org.in/Scripts/NotificationUser.aspx?Id=12358",
    kind: "official",
  },
  {
    labelKo: "PIB — 인도의 API 수입 의존도 (2026-02-03)",
    labelEn: "PIB — India's dependence on imported APIs (3 Feb 2026)",
    url: "https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2222528&lang=2&reg=3",
    kind: "official",
  },
  {
    labelKo: "PIB — 도레라 첫 반도체 팹 전용 SEZ 지정 (2026-04-16)",
    labelEn: "PIB — India's first chip fabrication plant notified at SEZ Dholera (16 Apr 2026)",
    url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2252649&lang=1&reg=1",
    kind: "official",
  },
  {
    labelKo: "로크사바(외교부) — 차바하르항 현황 답변 (2026-07-31)",
    labelEn: "Lok Sabha (MEA) — Status of the Chabahar Port project, unstarred Q 2080 (31 Jul 2026)",
    url: "https://sansad.in/getFile/lsapps/loksabhaquestions/annex/188/AU2080_0HOHCk.pdf",
    kind: "official",
  },
  {
    labelKo: "로크사바(광물부) — 국립핵심광물미션 답변 (2026-07-22)",
    labelEn: "Lok Sabha (Ministry of Mines) — National Critical Mineral Mission, unstarred Q 473 (22 Jul 2026)",
    url: "https://sansad.in/getFile/lsapps/loksabhaquestions/annex/188/AU473_b9WRVZ.pdf",
    kind: "official",
  },
  {
    labelKo: "인도 해군 — 카르와르 프로젝트 시버드 2A단계 시설 준공 (2026-10-08)",
    labelEn: "Indian Navy — Project Seabird Phase IIA infrastructure inaugurated at Karwar (8 Oct 2026)",
    url: "https://indiannavy.gov.in/content/inauguration-project-seabird-infrastructure-general-n-s-raja-subramani-cds-and-secretary",
    kind: "official",
  },
  {
    labelKo: "Micron — 사난드 조립·테스트 공장 개소 (2026-02-28)",
    labelEn: "Micron — India's first semiconductor assembly and test facility opens in Sanand (28 Feb 2026)",
    url: "https://investors.micron.com/news/press-release/2026/Micron-Celebrates-Opening-of-Indias-First-Semiconductor-Assembly-and-Test-Facility-02-28-2026/default.aspx",
    kind: "official",
  },
  {
    labelKo: "주상트페테르부르크 인도 총영사관 — 인도-러시아 관계 브리핑 (2026-06-19)",
    labelEn: "Consulate General of India, St Petersburg — India–Russia bilateral brief (19 Jun 2026)",
    url: "https://cgispburg.gov.in/bilateral-brief.php",
    kind: "official",
  },
  {
    labelKo: "U.S. EIA — World Oil Transit Chokepoints (2026-03-03)",
    labelEn: "U.S. EIA — World Oil Transit Chokepoints (3 Mar 2026)",
    url: "https://www.eia.gov/international/analysis/special-topics/World_Oil_Transit_Chokepoints",
    kind: "official",
  },
  {
    labelKo: "ORF — 자유로운 선택: BRICS와 인도의 전략적 자율성 (2026-09-11)",
    labelEn: "ORF — Freedom of choice: BRICS and India's idea of strategic autonomy (11 Sep 2026)",
    url: "https://www.orfonline.org/english/research/freedom-of-choice-brics-and-india-s-idea-of-strategic-autonomy",
    kind: "primary",
  },
  {
    labelKo: "Carnegie — 인도 핵 3축의 성숙 (2026-04-24)",
    labelEn: "Carnegie Endowment — The coming of age of India's nuclear triad (24 Apr 2026)",
    url: "https://carnegieendowment.org/india/posts/2026/04/the-coming-of-age-of-indias-nuclear-triad",
    kind: "primary",
  },
  {
    labelKo: "SIPRI — Yearbook 2026 제8장 세계 핵전력",
    labelEn: "SIPRI — Yearbook 2026, chapter 8: World nuclear forces",
    url: "https://www.sipri.org/yearbook/2026/08",
    kind: "primary",
  },
  {
    labelKo: "CSIS — 러시아산 원유와 인도 (2026-03-06)",
    labelEn: "CSIS — Russian crude and India: here to stay amid Middle East tensions? (6 Mar 2026)",
    url: "https://www.csis.org/analysis/russian-crude-and-india-here-stay-amid-middle-east-tensions",
    kind: "primary",
  },
  {
    labelKo: "MP-IDSA — 인도, MIRV 아그니-5 시험 (2026-05-11)",
    labelEn: "MP-IDSA — India tests Agni-5 with MIRV capability (11 May 2026)",
    url: "https://idsa.in/publisher/comments/india-tests-agni-5-with-mirv-capability",
    kind: "primary",
  },
  {
    labelKo: "ORF — 인도의 희토류 취약성과 전략 비축 (2026-09-23)",
    labelEn: "ORF — India's rare-earth vulnerability: building a strategic defence reserve (23 Sep 2026)",
    url: "https://www.orfonline.org/english/expert-speak/india-s-rare-earth-vulnerability-building-a-strategic-defence-reserve",
    kind: "primary",
  },
  {
    labelKo: "Carnegie — 스리랑카의 경제·지정학적 균형 (2026-10-06)",
    labelEn: "Carnegie Endowment — Sri Lanka's economic and geopolitical balancing act (6 Oct 2026)",
    url: "https://carnegieendowment.org/research/2026/10/sri-lankas-economic-and-geopolitical-balancing-act",
    kind: "primary",
  },
  {
    labelKo: "NUPI — 인도와 남아시아: 다극 세계의 지역 패권 (2026)",
    labelEn: "NUPI — India in South Asia: quest for regional dominance in a multipolar world (2026)",
    url: "https://www.nupi.no/content/pdf_preview/31345/file/NUPI_Report_1_2026_BarthwalRio.pdf",
    kind: "primary",
  },
  {
    labelKo: "The Hindu — 러시아산 원유 수입 10월 재증가 (2026-12-03)",
    labelEn: "The Hindu — India's Russian oil imports rose again in October (3 Dec 2026)",
    url: "https://www.thehindu.com/business/Economy/indias-russian-oil-imports-rose-again-in-october-coinciding-with-trump-pausing-100-tariff-plan/article71772555.ece",
    kind: "reliable",
  },
  {
    labelKo: "Indian Express — 트럼프, 러시아산 원유 관세 유예 (2026-10-17)",
    labelEn: "The Indian Express — Trump blinks on Russian oil tariffs (17 Oct 2026)",
    url: "https://indianexpress.com/article/explained/explained-economics/russian-oil-tariff-waiver-india-energy-security-trump-10925795/",
    kind: "reliable",
  },
  {
    labelKo: "Business Standard — 제재 면제로 로스네프트·루코일 원유 재개 (2026-03-08)",
    labelEn: "Business Standard — US waiver unlocks Rosneft, Lukoil crude for India (8 Mar 2026)",
    url: "https://www.business-standard.com/economy/news/us-waiver-russian-oil-covers-rosneft-lukoil-india-seeks-lng-lpg-routes-126030800659_1.html",
    kind: "reliable",
  },
  {
    labelKo: "Business Standard / Bloomberg — 정유사, 원유 대금 달러 대체 결제 (2026-03-25)",
    labelEn: "Business Standard / Bloomberg — Indian refiners seek alternatives to the dollar for Russian oil (25 Mar 2026)",
    url: "https://www.business-standard.com/economy/news/indian-refiners-seek-alternatives-to-us-dollar-for-russian-oil-payments-126032500859_1.html",
    kind: "reliable",
  },
  {
    labelKo: "Indian Express — 3~5월 루피 결제 수입 146억 달러 (2026-07-24)",
    labelEn: "The Indian Express — Why India paid for USD 15 billion of imports in rupees (24 Jul 2026)",
    url: "https://indianexpress.com/article/explained/explained-economics/india-rupee-trade-russia-oil-imports-explained-10801161/",
    kind: "reliable",
  },
  {
    labelKo: "The Hindu — 중동 원유 대금 현지 통화 결제 실험 (2026-03-26)",
    labelEn: "The Hindu — India eyes local-currency payments for West Asian oil (26 Mar 2026)",
    url: "https://www.thehindu.com/business/Economy/india-eyes-local-currency-for-west-asian-oil-amid-price-surge-as-price-rise-rupee-fall-hurts-finances/article70788323.ece",
    kind: "reliable",
  },
  {
    labelKo: "India Today — 모디-푸틴 회담: S-400 인도·브라모스-NG (2026-09-09)",
    labelEn: "India Today — Modi–Putin talks: S-400 delivery and BrahMos-NG upgrade (9 Sep 2026)",
    url: "https://www.indiatoday.in/india/story/modi-putin-meeting-s400-delivery-brahmos-ng-upgrade-delhi-2991092-2026-09-09",
    kind: "reliable",
  },
  {
    labelKo: "India Today — 5번째 S-400 연말 도착·2027년 2월 배치 (2026-11-28)",
    labelEn: "India Today — Fifth S-400 due by year-end, deployment by February 2027 (28 Nov 2026)",
    url: "https://www.indiatoday.in/india/story/india-fifth-s-400-system-arrival-deployment-february-2027-3048777-2026-11-28",
    kind: "reliable",
  },
  {
    labelKo: "Business Standard / Reuters — 필리핀 브라모스 추가 도입 협상 (2026-11-05)",
    labelEn: "Business Standard / Reuters — India in final-stage talks to expand BrahMos sale to the Philippines (5 Nov 2026)",
    url: "https://www.business-standard.com/external-affairs-defence-security/news/india-in-final-stage-talks-to-expand-brahmos-missile-sale-to-philippines-126110501022_1.html",
    kind: "reliable",
  },
  {
    labelKo: "Frontline — 라팔 확대와 테자스 차질 (2026-02-27)",
    labelEn: "Frontline — Rafale expansion vs the Tejas setback (27 Feb 2026)",
    url: "https://frontline.thehindu.com/the-nation/india-air-force-crisis-tejas-grounding-rafale-gap/article70683496.ece",
    kind: "reliable",
  },
  {
    labelKo: "The Hindu — 동부해군사령관, 3번째 항공모함 공개 촉구 (2026-12-03)",
    labelEn: "The Hindu — Eastern Naval Command chief pitches for a third aircraft carrier (3 Dec 2026)",
    url: "https://www.thehindu.com/news/cities/Visakhapatnam/enc-chief-pitches-for-third-aircraft-carrier-to-ensure-round-the-clock-readiness-on-both-coasts/article71773100.ece",
    kind: "reliable",
  },
  {
    labelKo: "The Hindu — 아루나찰 LAC 10일 군사 회담 (2026-11-22)",
    labelEn: "The Hindu — India, China hold 10-day talks to ease LAC tensions in Arunachal Pradesh (22 Nov 2026)",
    url: "https://www.thehindu.com/news/national/india-china-hold-10-day-talks-to-ease-loac-tensions-in-arunachal-pradesh/article71731819.ece",
    kind: "reliable",
  },
  {
    labelKo: "Outlook — 베이징 특별대표 회담·완충지대 논쟁 (2026-08-25)",
    labelEn: "Outlook — Beijing talks: India pushes for pre-2020 LAC status as buffer-zone debate continues (25 Aug 2026)",
    url: "https://www.outlookindia.com/national/beijing-talks-india-pushes-for-pre-2020-lac-status-as-buffer-zone-debate-continues",
    kind: "reliable",
  },
  {
    labelKo: "India Today — 그레이트니코바르, 중국 해양 진출에 맞서는 전략 거점 (2026-05-12)",
    labelEn: "India Today — How Great Nicobar is emerging as India's strategic answer to China's maritime reach (12 May 2026)",
    url: "https://www.indiatoday.in/india-today-insight/story/how-great-nicobar-is-emerging-as-indias-strategic-answer-to-chinas-maritime-reach-2910697-2026-05-12",
    kind: "reliable",
  },
  {
    labelKo: "The Straits Times — 그레이트니코바르 군사공항 건설 승인 (2026-02-27)",
    labelEn: "The Straits Times — India builds military airfield in the Indian Ocean to counter China (27 Feb 2026)",
    url: "https://www.straitstimes.com/asia/south-asia/india-builds-military-airfield-in-indian-ocean-to-counter-china",
    kind: "reliable",
  },
  {
    labelKo: "The Tribune — INS 바즈 활주로 확장 승인 대기 (2026-05-06)",
    labelEn: "The Tribune — INS Baaz expansion in Great Nicobar awaits approval (6 May 2026)",
    url: "https://www.tribuneindia.com/news/india/ins-baaz-expansion-in-great-nicobar-awaits-approval/",
    kind: "reliable",
  },
  {
    labelKo: "The Week — 테헤란 선언, 차바하르·INSTC 지지 (2026-12-05)",
    labelEn: "The Week — Chabahar is on; Tehran Declaration is good news for India (5 Dec 2026)",
    url: "https://www.theweek.in/news/middle-east/2026/12/05/chabahar-is-on-tehran-declaration-is-good-news-for-india.html",
    kind: "reliable",
  },
  {
    labelKo: "Firstpost — 차바하르·INSTC·IMEC와 TRIPP (2026-12-17)",
    labelEn: "Firstpost — What TRIPP means for India: Chabahar, INSTC and IMEC (17 Dec 2026)",
    url: "https://www.firstpost.com/explainers/trump-tripp-corridor-explained-impact-on-india-chabahar-imec-14067342.html",
    kind: "reliable",
  },
  {
    labelKo: "The New Indian Express — 스리랑카 대통령, 라즈나트 싱에게 '인도 적대 행위 불허' (2026-09-09)",
    labelEn: "The New Indian Express — Sri Lanka will not let its soil be used against India, president tells Rajnath Singh (9 Sep 2026)",
    url: "https://www.newindianexpress.com/india/2026/Sep/09/wont-let-our-soil-be-used-against-india-sri-lankan-president-tells-rajnath-singh",
    kind: "reliable",
  },
  {
    labelKo: "BBC — 방글라데시 총선, BNP 압승과 인도 관계 재설정 (2026-02-15)",
    labelEn: "BBC — Bangladesh election: can India reset ties with a BNP-led government? (15 Feb 2026)",
    url: "https://www.bbc.com/news/articles/cd6z007wgg6o",
    kind: "reliable",
  },
  {
    labelKo: "BBC — 인도-파키스탄 충돌 1년: 휴전은 유지, 나머지는 멈춤 (2026-05-07)",
    labelEn: "BBC — India–Pakistan: one year after the conflict, the ceasefire holds but little else does (7 May 2026)",
    url: "https://www.bbc.co.uk/news/articles/c4g4093dy39o",
    kind: "reliable",
  },
  {
    labelKo: "Moneycontrol — 2026년 세계 아이폰의 28%를 인도가 조립 (2026-05-15)",
    labelEn: "Moneycontrol — India to assemble 28% of global iPhones in 2026 (15 May 2026)",
    url: "https://www.moneycontrol.com/news/business/india-to-assemble-28-of-global-iphones-in-2026-as-apple-deepens-supply-chain-shift-beyond-china-13920170.html",
    kind: "reliable",
  },
  {
    labelKo: "Moneycontrol — 인도에서 아이폰 18 프로 시리즈 양산 개시 (2026-08-13)",
    labelEn: "Moneycontrol — Apple kicks off iPhone 18 Pro series production in India (13 Aug 2026)",
    url: "https://www.moneycontrol.com/technology/apple-kicks-off-iphone-18-pro-series-production-in-india-for-us-europe-foxconn-retains-lion-s-share-article-14004415.html",
    kind: "reliable",
  },
  {
    labelKo: "Business Standard — 타타 일렉트로닉스, 아이폰 수출에서 폭스콘 추월 (2026-07-02)",
    labelEn: "Business Standard — Tata Electronics pips Foxconn in iPhone exports at USD 26.3bn (2 Jul 2026)",
    url: "https://www.business-standard.com/technology/tech-news/tata-electronics-pips-foxconn-in-india-iphone-exports-worth-26-3-billion-126070201178_1.html",
    kind: "reliable",
  },
  {
    labelKo: "Indian Express — 인도 희토류 영구자석 첫 공장 가동 (2026-12-15)",
    labelEn: "The Indian Express — As India begins manufacturing rare-earth permanent magnets (15 Dec 2026)",
    url: "https://indianexpress.com/article/explained/explained-economics/india-rare-earth-permanent-magnets-china-dependence-11005923/",
    kind: "reliable",
  },
  {
    labelKo: "ET Pharma — 중국 의존 줄일 7,000억 루피 API 지원안 (2026-12-16)",
    labelEn: "ET Pharma — India plans INR 7,000 crore API scheme to reduce dependence on China (16 Dec 2026)",
    url: "https://pharma.economictimes.indiatimes.com/news/pharma-industry/beyond-production-incentives-breaking-the-api-dependence-on-china/136757783",
    kind: "reliable",
  },
  {
    labelKo: "Business Standard — 미국 대인도 관세 연표: 50%에서 잠정 17%까지 (2026-12-15)",
    labelEn: "Business Standard — From penalties to a proposed 17% rate: a timeline of US tariffs on India (15 Dec 2026)",
    url: "https://www.business-standard.com/economy/news/from-penalties-to-proposed-17-rate-a-timeline-of-us-tariffs-on-india-126121500208_1.html",
    kind: "reliable",
  },
  {
    labelKo: "The Hindu BusinessLine — 인도-러시아 500억 달러 무역적자 (2026-08-25)",
    labelEn: "The Hindu BusinessLine — Jaishankar urges steps to address the USD 50bn India–Russia trade deficit (25 Aug 2026)",
    url: "https://www.thehindubusinessline.com/economy/jaishankar-calls-for-urgent-steps-to-address-50-billion-india-russia-trade-deficit/article71387315.ece",
    kind: "reliable",
  },
];

export const INDIA_OSINT_HUB_BY_ID: Readonly<Record<string, IndiaOsintHub>> = Object.fromEntries(
  INDIA_OSINT_HUBS.map((h) => [h.id, h]),
);
