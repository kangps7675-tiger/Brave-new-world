/**
 * 미 동맹국 핵 임계·핵확산 도미노 감시 — 정책 논의·시그널·임계점 데이터.
 *
 * 다루는 나라: 한국, 일본, 폴란드, 독일/EU, 사우디아라비아, 대만.
 * 확정된 "핵 추구"가 아니라 공개된 정책 논의·발언·제도·핵연료주기 단계를 적는다.
 * 모든 항목에는 2026-12-20에 직접 열어 확인한 공식 기관·의회·연구기관 원문 주소를 붙인다.
 * 확인하지 못한 추측 항목은 넣지 않는다. 원문 주소를 조합해 만들지 않는다.
 *
 * 이 파일은 순수 데이터와 순수 함수만 둔다(React·네트워크 없음).
 */

export type AlliedNuclearCountryId = "kr" | "jp" | "pl" | "de" | "sa" | "tw";

export type AlliedNuclearStage = "debate" | "signal" | "threshold";

export type AlliedNuclearSourceKind = "official" | "legislature" | "thinktank" | "research" | "news";

export type AlliedNuclearTopic =
  | "armament-debate"
  | "nuclear-hedging"
  | "fuel-cycle"
  | "reprocessing"
  | "enrichment"
  | "123-agreement"
  | "ncg"
  | "extended-deterrence"
  | "nuclear-sharing"
  | "nuclear-umbrella"
  | "french-deterrence"
  | "forward-deterrence"
  | "dual-capable-aircraft"
  | "three-non-nuclear-principles"
  | "plutonium"
  | "nuclear-latency"
  | "naval-propulsion"
  | "nuclear-powered-submarine"
  | "iran-trigger"
  | "civil-nuclear"
  | "nuclear-deterrence";

export type AlliedNuclearSource = {
  id: string;
  publisher: string;
  title: string;
  url: string;
  /** YYYY-MM-DD. 확인한 발행일·개정일이 없으면 null */
  publishedAt: string | null;
  kind: AlliedNuclearSourceKind;
  noteKo: string;
  noteEn: string;
};

export type AlliedNuclearItem = {
  id: string;
  countryId: AlliedNuclearCountryId;
  topics: readonly AlliedNuclearTopic[];
  stage: AlliedNuclearStage;
  titleKo: string;
  titleEn: string;
  summaryKo: string;
  summaryEn: string;
  sources: readonly AlliedNuclearSource[];
};

export type AlliedNuclearCountry = {
  id: AlliedNuclearCountryId;
  iso2: string;
  nameKo: string;
  nameEn: string;
  /** 대표 좌표(수도·국토 중앙부) — 지구본 이동용 */
  lat: number;
  lng: number;
  watchNoteKo: string;
  watchNoteEn: string;
  items: readonly AlliedNuclearItem[];
};

/** 원문을 직접 열어 확인한 날 */
export const ALLIED_NUCLEAR_VERIFIED_AT = "2026-12-20";

export const ALLIED_NUCLEAR_TITLE = {
  ko: "미 동맹국 핵 임계·핵확산 도미노 감시",
  en: "Allied nuclear threshold and proliferation-domino watch",
} as const;

export const ALLIED_NUCLEAR_CAVEAT = {
  ko: "정책 논의·시그널·임계점 단계를 모은 것입니다. 어느 나라도 핵무기 추구를 확정한 것으로 적지 않습니다. 확장억제 균열과 동맹국 핵 논의의 연동 가능성은 있으나 직접 인과는 미확인입니다.",
  en: "This tracks policy debate, signals and threshold steps. No country is described as having confirmed a nuclear-weapons pursuit. Strains in extended deterrence may be linked to allied nuclear debate, but no direct causal link is confirmed.",
} as const;

export const ALLIED_NUCLEAR_STAGE_LABEL: Record<AlliedNuclearStage, { ko: string; en: string }> = {
  debate: { ko: "논의", en: "Debate" },
  signal: { ko: "시그널", en: "Signal" },
  threshold: { ko: "임계점", en: "Threshold" },
};

export const ALLIED_NUCLEAR_TOPIC_LABEL: Record<AlliedNuclearTopic, { ko: string; en: string }> = {
  "armament-debate": { ko: "핵무장 논의", en: "Armament debate" },
  "nuclear-hedging": { ko: "핵 헤징", en: "Nuclear hedging" },
  "fuel-cycle": { ko: "핵연료주기", en: "Fuel cycle" },
  reprocessing: { ko: "재처리", en: "Reprocessing" },
  enrichment: { ko: "농축", en: "Enrichment" },
  "123-agreement": { ko: "123 협정", en: "123 Agreement" },
  ncg: { ko: "핵협의그룹", en: "NCG" },
  "extended-deterrence": { ko: "확장억제", en: "Extended deterrence" },
  "nuclear-sharing": { ko: "핵공유", en: "Nuclear sharing" },
  "nuclear-umbrella": { ko: "핵우산", en: "Nuclear umbrella" },
  "french-deterrence": { ko: "프랑스 억지력", en: "French deterrent" },
  "forward-deterrence": { ko: "전방 억지", en: "Forward deterrence" },
  "dual-capable-aircraft": { ko: "DCA", en: "Dual-capable aircraft" },
  "three-non-nuclear-principles": { ko: "비핵 3원칙", en: "Three non-nuclear principles" },
  plutonium: { ko: "플루토늄", en: "Plutonium" },
  "nuclear-latency": { ko: "핵 잠재력", en: "Nuclear latency" },
  "naval-propulsion": { ko: "원자력 추진", en: "Naval propulsion" },
  "nuclear-powered-submarine": { ko: "원자력 잠수함", en: "Nuclear-powered submarine" },
  "iran-trigger": { ko: "이란 핵 연동", en: "Iran trigger" },
  "civil-nuclear": { ko: "민간 원자력", en: "Civil nuclear" },
  "nuclear-deterrence": { ko: "핵억지", en: "Nuclear deterrence" },
};

/* ── 검증한 원문 ─────────────────────────────────────────────── */

const S = {
  sipriYearbook2025Ch8: {
    id: "sipri-yb25-ch8",
    publisher: "SIPRI",
    title: "SIPRI Yearbook 2025, ch. 8: Nuclear disarmament, arms control, non-proliferation and security",
    url: "https://www.sipri.org/yearbook/2025/08",
    publishedAt: "2025-06-16",
    kind: "research",
    noteKo: "한반도 긴장이 한국 내 핵무기 획득 논의를 부추겼다고 적음",
    noteEn: "Notes that Korean Peninsula tensions fuelled debate in South Korea on acquiring nuclear weapons",
  },
  sipriUmbrella2024: {
    id: "sipri-umbrella-2024",
    publisher: "SIPRI",
    title: "Reducing the role of nuclear weapons in military alliances",
    url: "https://www.sipri.org/sites/default/files/2024-06/2024_1_nuclear_weapons_in_military_alliances.pdf",
    publishedAt: "2024-06-01",
    kind: "research",
    noteKo: "핵우산 국가 33곳에 한국·일본이 포함되고 폴란드·한국이 비전략핵 배치 준비를 표명했다고 정리",
    noteEn: "Counts 33 umbrella states including South Korea and Japan; notes Poland and South Korea expressed readiness to host non-strategic nuclear weapons",
  },
  csisFriendlyProliferation: {
    id: "csis-friendly-proliferation",
    publisher: "CSIS",
    title: "Friendly Proliferation: Assessing U.S. Perceptions on Proliferation Among Allies and Partners",
    url: "https://www.csis.org/analysis/friendly-proliferation",
    publishedAt: "2026-06-09",
    kind: "thinktank",
    noteKo: "동맹국의 핵 잠재력·핵 헤징 모델과 대만 유사시가 확장억제 신뢰의 시험대가 될 수 있다고 분석",
    noteEn: "Analyses allied nuclear-latency and hedging models, and a Taiwan contingency as a stress test for confidence in extended deterrence",
  },
  euiCascade2026: {
    id: "eui-cascade-2026",
    publisher: "European University Institute · Robert Schuman Centre",
    title: "Policy Brief 2026/03: How Much Risk is There of a Nuclear Cascade in Northeast Asia?",
    url: "https://usiena-air.unisi.it/retrieve/fe682aae-a31d-4c66-b774-daf8db1ffa50/EUI_RSC_PB_2026_03.pdf",
    publishedAt: "2026-01-01",
    kind: "research",
    noteKo: "핵 확산 도미노를 즉각 반응이 아니라 단계적 문턱 하락으로 설명하고, 대만의 핵무장 가능성은 역사적 사안으로 봄",
    noteEn: "Frames a nuclear cascade as gradual lowering of thresholds rather than instant copycat decisions; treats Taiwan's weaponization as a historical prospect",
  },
  fasTwoPeer2025: {
    id: "fas-two-peer-2025",
    publisher: "Federation of American Scientists",
    title: "Understanding the Two Nuclear Peer Debate",
    url: "https://fas.org/publication/understanding-the-two-nuclear-peer-debate/",
    publishedAt: "2025-09-24",
    kind: "research",
    noteKo: "중국 핵전력 확장이 미국의 확장억제 공약과 동맹 계산에 주는 압력을 검토",
    noteEn: "Reviews how China's nuclear expansion presses U.S. extended-deterrence commitments and allied calculations",
  },
  csisKrAmbitions2025: {
    id: "csis-kr-ambitions-2025",
    publisher: "CSIS",
    title: "Will South Korea's Nuclear Ambitions Subside in the Next Five Years?",
    url: "https://www.csis.org/analysis/will-south-koreas-nuclear-ambitions-subside-next-five-years",
    publishedAt: "2025-04-07",
    kind: "thinktank",
    noteKo: "한국 내 핵무장 여론와 진보·보수 양쪽의 핵 헤징, 123 협정의 농축·재처리 제한, 원자력 추진 잠수함 계획을 정리",
    noteEn: "Describes South Korean nuclear-armament polling, hedging by both conservatives and progressives, 123 Agreement limits on enrichment and reprocessing, and nuclear-powered submarine plans",
  },
  hudsonAsiaReckoning2026: {
    id: "hudson-asia-reckoning-2026",
    publisher: "Hudson Institute",
    title: "Asia's Nuclear Reckoning and the Crisis of US Deterrence",
    url: "https://www.hudson.org/arms-control-nonproliferation/asias-nuclear-reckoning-crisis-us-deterrence-patrick-cronin",
    publishedAt: "2026-01-20",
    kind: "thinktank",
    noteKo: "한국·일본의 핵 잠재력 논의가 확장억제 신뢰 위기와 맞물려 있다고 주장",
    noteEn: "Argues that nuclear-latency debates in South Korea and Japan are tied to a credibility crisis in extended deterrence",
  },
  csisKr123_2015: {
    id: "csis-kr-123-2015",
    publisher: "CSIS",
    title: "U.S.–South Korean Peaceful Nuclear Cooperation Agreement",
    url: "https://www.csis.org/analysis/us-south-korean-peaceful-nuclear-cooperation-agreement",
    publishedAt: "2015-10-02",
    kind: "thinktank",
    noteKo: "123 협정이 농축·재처리 사전 동의로 가는 경로와 파이로프로세싱을 만들었고, 한국은 현재 농축·재처리를 하지 않는다고 설명",
    noteEn: "Explains that the 123 Agreement created pathways to advance consent for enrichment and reprocessing and pyroprocessing, while South Korea does not currently enrich or reprocess",
  },
  whiteHouseKrJoint2025: {
    id: "whitehouse-kr-joint-2025",
    publisher: "The White House",
    title: "Joint Fact Sheet on President Donald J. Trump's Meeting with President Lee Jae Myung",
    url: "https://www.whitehouse.gov/fact-sheets/2025/11/joint-fact-sheet-on-president-donald-j-trumps-meeting-with-president-lee-jae-myung/",
    publishedAt: "2025-11-13",
    kind: "official",
    noteKo: "123 협정과 미국 법 요건에 맞춰 한국의 평화적 민간 우라늄 농축·사용후핵연료 재처리 절차를 미국이 지지하고, 원자력 추진 공격 잠수함 건조를 승인했다고 적음",
    noteEn: "States U.S. support for a process leading to ROK civil uranium enrichment and spent-fuel reprocessing for peaceful uses consistent with the 123 Agreement, and approval for ROK nuclear-powered attack submarines",
  },
  mofaKrConsult2026: {
    id: "mofa-kr-consult-2026",
    publisher: "Ministry of Foreign Affairs, Republic of Korea",
    title: "Outcome of Follow-up Consultations on Nuclear Cooperation Held Pursuant to ROK-U.S. Summit Joint Fact Sheet",
    url: "https://www.mofa.go.kr/eng/brd/m_5676/view.do?company_cd=&company_nm=&multi_itm_seq=0&seq=323331&srchFr=&srchTo=&srchTp=&srchWord=",
    publishedAt: "2026-06-03",
    kind: "official",
    noteKo: "2026년 6월 서울에서 한미 원자력 협력 후속 협의를 시작하고 연내 진행 점검 일정을 잡기로 했다고 발표",
    noteEn: "Announces the launch of ROK–U.S. follow-up consultations on nuclear cooperation in Seoul in June 2026 and agreement to set progress milestones",
  },
  dowNcg7_2026: {
    id: "dow-ncg7-2026",
    publisher: "U.S. Department of War",
    title: "Joint Press Statement on the Seventh U.S.-ROK Nuclear Consultative Group Meeting",
    url: "https://www.war.gov/News/Releases/Release/Article/4672468/joint-press-statement-on-the-seventh-us-rok-nuclear-consultative-group-meeting/",
    publishedAt: "2026-12-09",
    kind: "official",
    noteKo: "2026년 12월 제7차 NCG에서 미국이 핵을 포함한 모든 능력으로 확장억제 공약을 재확인하고 한미 재래식-핵 통합(CNI)을 논의했다고 적음",
    noteEn: "States that at the seventh NCG in December 2026 the United States reaffirmed extended deterrence backed by the full range of capabilities including nuclear, and that the allies reviewed conventional-nuclear integration",
  },
  carnegieJpPrinciples2026: {
    id: "carnegie-jp-principles-2026",
    publisher: "Carnegie Endowment for International Peace",
    title: "Revisiting Japan's Non-Nuclear Principles: Between a Nuclear Allergy and Umbrella",
    url: "https://carnegieendowment.org/research/2026/03/revisiting-japans-non-nuclear-principles-between-a-nuclear-allergy-and-umbrella",
    publishedAt: "2026-03-16",
    kind: "thinktank",
    noteKo: "2025년 11월 다카이치 총리의 '현 단계 정책 지침' 발언과 2026년 안보 3문서 개정 논의, 핵공유 논쟁과 정부의 원칙 유지 입장을 정리",
    noteEn: "Recounts Prime Minister Takaichi's November 2025 remarks calling the principles 'a policy guideline at this stage', the 2026 security-document review, the nuclear-sharing debate and government reaffirmations",
  },
  ifriJpNuclear2026: {
    id: "ifri-jp-nuclear-2026",
    publisher: "IFRI",
    title: "Japan and Nuclear Weapons: Between Extended Deterrence and Normative Dilemmas",
    url: "https://www.ifri.org/sites/default/files/2026-08/ifri_albessard_japan_nuclear_weapons_july2026.pdf",
    publishedAt: "2026-07-01",
    kind: "research",
    noteKo: "비핵 3원칙 중 반입 금지 원칙 재검토, 공식적으로 거부되지만 관심이 커지는 핵공유, 원자력 추진 잠수함이라는 세 논점을 정리",
    noteEn: "Lays out three emerging debates: revising the non-introduction principle, nuclear sharing (officially rejected but drawing growing interest) and naval nuclear propulsion",
  },
  kanteiJpSub2026: {
    id: "kantei-jp-sub-2026",
    publisher: "Prime Minister's Office of Japan",
    title: "内閣官房長官談話",
    url: "https://www.kantei.go.jp/jp/tyokan/105/20261218danwa.html",
    publishedAt: "2026-12-18",
    kind: "official",
    noteKo: "안보 3문서 개정과 함께 원자력 추진 잠수함 도입을 검토해 2027회계연도 중 결론을 내리겠다고 발표",
    noteEn: "Announces that the revised security documents call for considering nuclear-powered submarines and reaching a conclusion by fiscal 2027",
  },
  aecJpPlutonium2026: {
    id: "aec-jp-plutonium-2026",
    publisher: "Cabinet Office, Government of Japan (Atomic Energy Commission)",
    title: "The Status Report on Plutonium Management in Japan —2025—",
    url: "https://www.aec.go.jp/bunya/04/plutonium/20260805_e.pdf",
    publishedAt: "2026-08-05",
    kind: "official",
    noteKo: "2025년 말 일본의 분리 플루토늄 총량 약 44.4톤(국내 9.9톤, 해외 34.5톤)과 IAEA 안전조치·평화 이용 원칙을 공표",
    noteEn: "Reports about 44.4 tonnes of separated plutonium under Japanese management at end-2025 (9.9 tonnes in Japan, 34.5 tonnes abroad) and cites IAEA safeguards and peaceful-use commitments",
  },
  papDuda2025: {
    id: "pap-duda-2025",
    publisher: "Polish Press Agency (PAP)",
    title: "Duda wants French nuclear shield and US nuclear weapons for Poland",
    url: "https://www.pap.pl/en/news/duda-wants-french-nuclear-shield-and-us-nuclear-weapons-poland",
    publishedAt: "2025-04-18",
    kind: "news",
    noteKo: "두다 대통령이 프랑스 핵 억지력 보호와 NATO 핵공유 참여를 모두 추구할 수 있다고 말했고, 투스크 총리가 핵우산 확대를 주장했다고 보도",
    noteEn: "Reports President Duda saying Poland can accept both French nuclear protection and U.S. nuclear sharing, and Prime Minister Tusk calling for the nuclear umbrella to cover Poland",
  },
  nfpPolandFrench2026: {
    id: "nfp-poland-french-2026",
    publisher: "Notes from Poland",
    title: "Polish president's office casts doubt on joining French nuclear deterrent programme",
    url: "https://notesfrompoland.com/2026/03/03/polish-presidents-office-casts-doubt-on-joining-french-nuclear-deterrent-programme/",
    publishedAt: "2026-03-03",
    kind: "news",
    noteKo: "투스크 총리가 프랑스와의 핵 억지 협의를 확인했지만 대통령실 외교 수석은 프랑스 억지력의 신뢰성을 의심하며 미국 핵공유를 우선해야 한다고 반박",
    noteEn: "Reports Tusk confirming talks with France on Macron's nuclear initiative while the president's foreign-policy aide questioned the French arsenal and said U.S. nuclear sharing should be the priority",
  },
  aerotimePolandDca2026: {
    id: "aerotime-poland-dca-2026",
    publisher: "AeroTime",
    title: "Polish deputy minister rules out nuclear warheads, draws official pushback",
    url: "https://www.aerotime.aero/articles/poland-nuclear-warheads-nato-dual-capable-aircraft",
    publishedAt: "2026-08-28",
    kind: "news",
    noteKo: "폴란드 국방부 차관이 자국 영토 내 핵탄두 배치는 원치 않는다면서도 NATO DCA 프로그램 참여 길이 열렸다고 밝혔고, 국방장관이 NATO 핵공유 관심을 재확인",
    noteEn: "Reports Poland's deputy defence minister ruling out warheads on Polish soil while saying Poland had gained an opening into NATO's DCA programme, and the defence minister reaffirming interest in nuclear sharing",
  },
  tvpPolandSharing2026: {
    id: "tvp-poland-sharing-2026",
    publisher: "TVP World",
    title: "Poland says it 'remains interested' in NATO nuclear sharing",
    url: "https://tvpworld.com/95075329/kosiniak-kamysz-poland-remains-interested-in-natos-nuclear-sharing",
    publishedAt: "2026-08-28",
    kind: "news",
    noteKo: "코시니악-카미시 부총리 겸 국방장관이 NATO 핵공유와 유럽 핵우산 논의에 계속 관심이 있다고 밝혔고, 핵탄두 배치를 둘러싼 정부 내 발언 차이를 보도",
    noteEn: "Reports Deputy Prime Minister and Defence Minister Kosiniak-Kamysz saying Poland remains interested in NATO nuclear sharing and talks on a European nuclear umbrella, amid conflicting statements on hosting warheads",
  },
  elyseeFrDe2026: {
    id: "elysee-frde-2026",
    publisher: "Élysée",
    title: "Joint declaration of President Macron and Chancellor Merz",
    url: "https://www.elysee.fr/en/emmanuel-macron/2026/03/02/joint-declaration-of-president-macron-and-chancellor-merz",
    publishedAt: "2026-03-02",
    kind: "official",
    noteKo: "프랑스·독일이 고위급 핵 조종 그룹을 만들고 독일 재래식 전력의 프랑스 핵 훈련 참여를 합의했으며, NATO 핵억제·핵공유를 대체가 아니라 보완한다고 명시",
    noteEn: "Announces a Franco-German high-ranking nuclear steering group, German conventional participation in French nuclear exercises, and says the cooperation adds to, not substitutes for, NATO nuclear deterrence and sharing",
  },
  eprsEuropeDeterrence2026: {
    id: "eprs-europe-deterrence-2026",
    publisher: "European Parliament Research Service",
    title: "Nuclear deterrence in Europe and the French 'forward deterrence' initiative",
    url: "https://research.europarl.europa.eu/EPRS_BRI(2026)791446",
    publishedAt: "2026-07-15",
    kind: "legislature",
    noteKo: "프랑스 '전방 억지' 구상이 동맹의 훈련 참여·임시 배치를 담았지만 핵 사용 결정권은 프랑스가 독점하며 공식 핵공유는 거부한다고 분석. 프랑스·영국 능력은 미국 핵우산을 대체하기보다 보완",
    noteEn: "Analyses France's 'forward deterrence' initiative — allied participation in exercises and temporary deployments, with France retaining exclusive control and rejecting formal nuclear sharing. French and UK forces complement rather than replace the U.S. umbrella",
  },
  oswGermanyDeterrence2026: {
    id: "osw-germany-deterrence-2026",
    publisher: "OSW Centre for Eastern Studies",
    title: "Germany and nuclear deterrence: dialogue with France while preserving US guarantees",
    url: "https://www.osw.waw.pl/en/publikacje/analyses/2026-03-02/germany-and-nuclear-deterrence-dialogue-france-while-preserving-us?page=1",
    publishedAt: "2026-03-02",
    kind: "thinktank",
    noteKo: "메르츠 총리가 독일 자체 핵무장을 반대했고, NPT·2+4 조약의 제약과 자체 핵무장 반대 여론 82%, 독일을 '임계 국가'로 보는 평가를 정리",
    noteEn: "Notes Chancellor Merz ruling out a German nuclear arsenal, NPT and Two Plus Four Treaty constraints, 82% public opposition, and assessments of Germany as a threshold state",
  },
  euissFranceInitiative2026: {
    id: "euiss-france-initiative-2026",
    publisher: "European Union Institute for Security Studies",
    title: "France's nuclear initiative: A step toward Europeanising deterrence",
    url: "https://www.iss.europa.eu/publications/commentary/frances-nuclear-initiative-step-toward-europeanising-deterrence",
    publishedAt: "2026-03-05",
    kind: "research",
    noteKo: "프랑스가 독일·폴란드 등 7개국과 핵 협의·훈련 참여·핵 탑재 항공기 임시 배치를 논의하지만 핵 사용 권한은 프랑스가 유지한다고 정리",
    noteEn: "Reports that France is discussing consultations, exercise participation and temporary deployments of nuclear-capable aircraft with Germany, Poland and others, while retaining sole authority over nuclear use",
  },
  acaSaudiFaq2026: {
    id: "aca-saudi-faq-2026",
    publisher: "Arms Control Association",
    title: "The U.S.-Saudi Agreement for Civil Nuclear Cooperation: Answers to Frequently Asked Questions",
    url: "https://www.armscontrol.org/blog/2026-09-01/us-saudi-agreement-civil-nuclear-cooperation-answers-frequently-asked-questions",
    publishedAt: "2026-09-01",
    kind: "research",
    noteKo: "빈 살만의 2018년 '이란이 핵폭탄을 만들면 우리도 따라갈 것' 발언, 123 협정의 최대 20% 농축 경로와 추가의정서 미요구, 사우디의 현재 핵물질 생산 능력 부재를 정리",
    noteEn: "Recounts MBS's 2018 statement that Saudi Arabia would follow if Iran built a bomb, details the 123 Agreement's pathway to 20% enrichment without an Additional Protocol requirement, and notes Saudi Arabia has no current fissile-material production capability",
  },
  acaSaudiAnnounce2025: {
    id: "aca-saudi-announce-2025",
    publisher: "Arms Control Association",
    title: "U.S., Saudi Arabia Announce Nuclear Cooperation",
    url: "https://www.armscontrol.org/act/2025-12/news/us-saudi-arabia-announce-nuclear-cooperation",
    publishedAt: "2025-12-01",
    kind: "research",
    noteKo: "2025년 11월 18일 백악관 발표와 빈 살만의 2023년 '이란이 핵무기를 얻으면 우리도 하나를 가져야 한다' 발언, 농축 허용 여부가 미확정이던 당시 상황을 보도",
    noteEn: "Covers the November 18, 2025 White House announcement, MBS's 2023 remark that Saudi Arabia would have to get a nuclear weapon if Iran acquires one, and the then-unclear enrichment terms",
  },
  whiteHouseSaudi2025: {
    id: "whitehouse-saudi-2025",
    publisher: "The White House",
    title: "Fact Sheet: President Donald J. Trump Solidifies Economic and Defense Partnership with the Kingdom of Saudi Arabia",
    url: "https://www.whitehouse.gov/fact-sheets/2025/11/fact-sheet-president-donald-j-trump-solidifies-economic-and-defense-partnership-with-the-kingdom-of-saudi-arabia/",
    publishedAt: "2025-11-18",
    kind: "official",
    noteKo: "미국과 사우디가 민간 원자력 협력 협상 완료를 위한 공동선언에 서명하고 '강한 비확산 기준'에 맞춰 협력한다고 밝혔다고 적음",
    noteEn: "States that the United States and Saudi Arabia signed a Joint Declaration on the Completion of Negotiations on Civil Nuclear Energy Cooperation, to be conducted consistent with strong nonproliferation standards",
  },
  mitSspTaiwanWhatIf2025: {
    id: "mit-ssp-taiwan-what-if-2025",
    publisher: "MIT Security Studies Program · Global Security Review",
    title: "Taiwan's Nuclear What-If: Implications for U.S. Strategy and Global Security",
    url: "https://ssp.mit.edu/publications/2025/taiwans-nuclear-what-if-implications-for-u-s-strategy-and-global-security",
    publishedAt: "2025-02-20",
    kind: "research",
    noteKo: "대만이 1988년 핵무기 프로그램을 중단하기 전 3~6개월 내 핵무장이 가능한 단계에 가까웠다고 평가하고, 확장억제에 대한 의구심이 중견국의 핵 선택 재검토로 이어질 수 있다고 논의",
    noteEn: "Assesses that before Taiwan halted its nuclear weapons programme in 1988 it was close to a three-to-six-month breakout capability, and discusses how doubts about extended deterrence can prompt middle powers to revisit the nuclear option",
  },
  csisTaiwanArmageddon2024: {
    id: "csis-taiwan-armageddon-2024",
    publisher: "CSIS",
    title: "Wargaming Nuclear Deterrence and Its Failures in a U.S.–China Conflict over Taiwan",
    url: "https://www.csis.org/analysis/confronting-armageddon",
    publishedAt: "2024-12-13",
    kind: "thinktank",
    noteKo: "대만 침공을 가정한 미·중 워게임 15회를 핵무기 포함으로 수행해, 중국의 침공 실패 위기 때 핵 사용 압력이 가장 커졌다고 정리",
    noteEn: "Runs 15 U.S.–China wargame iterations over a Taiwan invasion with nuclear weapons included, finding that pressure for nuclear use peaked when China's invasion risked defeat",
  },
  gtiTaiwanNuclearPolicy2026: {
    id: "gti-taiwan-nuclear-policy-2026",
    publisher: "Global Taiwan Institute",
    title: "From \"Nuclear-Free Homeland\" to Pragmatic Pivot: The DPP's Evolving Nuclear Policy",
    url: "https://globaltaiwan.org/2026/09/from-nuclear-free-homeland-to-pragmatic-pivot/",
    publishedAt: "2026-09-02",
    kind: "research",
    noteKo: "대만 여당의 변화는 원자력 발전 재개·SMR 등 민간 에너지 정책 논쟁이며, 핵무기 개발 논의와 구분해 읽어야 한다고 정리",
    noteEn: "Explains that the DPP's policy shift concerns civil nuclear power — reactor restarts and SMRs — and should be distinguished from a nuclear-weapons debate",
  },
} as const satisfies Record<string, AlliedNuclearSource>;

/* ── 나라별 감시 항목 ────────────────────────────────────────── */

export const ALLIED_NUCLEAR_COUNTRIES: readonly AlliedNuclearCountry[] = [
  {
    id: "kr",
    iso2: "KR",
    nameKo: "한국",
    nameEn: "South Korea",
    lat: 36.5,
    lng: 127.8,
    watchNoteKo: "자체 핵무장론, 사용후핵연료 재처리·농축 권한(123 협정), 핵협의그룹(NCG)이 핵심 축입니다.",
    watchNoteEn: "Key threads: indigenous armament debate, spent-fuel reprocessing and enrichment rights under the 123 Agreement, and the Nuclear Consultative Group.",
    items: [
      {
        id: "kr-armament-debate",
        countryId: "kr",
        topics: ["armament-debate", "nuclear-hedging"],
        stage: "debate",
        titleKo: "자체 핵무장론과 핵 헤징 논의",
        titleEn: "Indigenous nuclear armament and nuclear hedging debate",
        summaryKo:
          "북한 핵 위협과 미국 확장억제에 대한 불확실성을 배경으로 한국 안에서 자체 핵무장 여론과 '핵 헤징' 논의가 이어집니다. 진보·보수 양쪽에서 핵연료주기 권한 등을 통해 핵 옵션을 남겨 두려는 시각이 나오지만, 확정된 정책이 아니라 여론과 정치권의 논의 단계입니다.",
        summaryEn:
          "North Korea's nuclear threat and uncertainty about U.S. extended deterrence keep South Korean public and political debate alive over indigenous nuclear armament and 'nuclear hedging'. Both conservatives and progressives have shown interest in keeping a nuclear option open through fuel-cycle capabilities, but this is debate, not settled policy.",
        sources: [S.csisKrAmbitions2025, S.sipriYearbook2025Ch8, S.hudsonAsiaReckoning2026],
      },
      {
        id: "kr-fuel-cycle-123",
        countryId: "kr",
        topics: ["fuel-cycle", "reprocessing", "enrichment", "123-agreement"],
        stage: "signal",
        titleKo: "사용후핵연료 재처리·우라늄 농축 권한과 한미 123 협정",
        titleEn: "Spent-fuel reprocessing, uranium enrichment and the U.S.–ROK 123 Agreement",
        summaryKo:
          "한미 원자력협정(123 협정)은 한국이 우라늄 농축과 사용후핵연료 재처리를 하려면 미국의 동의를 받도록 합니다. 2025년 11월 한미 정상 공동 팩트시트는 123 협정과 미국 법 요건에 맞는 평화적 민간 농축·재처리 절차를 미국이 지지하고 원자력 추진 공격 잠수함 건조를 승인했다고 적었고, 2026년 6월 후속 협의가 시작됐습니다. 핵무장이 아니라 핵연료주기 권한을 둘러싼 협상 단계입니다.",
        summaryEn:
          "The U.S.–ROK 123 Agreement requires U.S. consent for South Korean uranium enrichment and spent-fuel reprocessing. A November 2025 joint fact sheet said the United States supports a process leading to ROK civil enrichment and spent-fuel reprocessing for peaceful uses consistent with the 123 Agreement, and approved ROK nuclear-powered attack submarines; follow-up consultations began in June 2026. This is a fuel-cycle negotiation, not weaponization.",
        sources: [S.csisKr123_2015, S.whiteHouseKrJoint2025, S.mofaKrConsult2026],
      },
      {
        id: "kr-ncg-extended-deterrence",
        countryId: "kr",
        topics: ["ncg", "extended-deterrence"],
        stage: "signal",
        titleKo: "핵협의그룹(NCG)과 확장억제·재래식-핵 통합",
        titleEn: "Nuclear Consultative Group, extended deterrence and conventional-nuclear integration",
        summaryKo:
          "미국과 한국은 핵협의그룹(NCG)에서 확장억제 협의, 한국 재래식 전력의 핵 억제 기여(CNI), 정보 공유, 핵 위기 시 협의 절차를 다룹니다. 2026년 12월 제7차 회의에서도 미국은 핵을 포함한 모든 능력으로 확장억제 공약을 재확인했습니다. 한국에 미국 핵무기를 배치하거나 NATO식 핵공유로 전환했다는 뜻은 아닙니다.",
        summaryEn:
          "The U.S.–ROK Nuclear Consultative Group handles extended-deterrence consultation, ROK conventional contributions to nuclear deterrence (CNI), information sharing and crisis consultation. At the seventh meeting in December 2026 the United States reiterated its extended-deterrence commitment backed by the full range of capabilities including nuclear. It does not mean U.S. warheads are stationed in South Korea or that the alliance has adopted NATO-style nuclear sharing.",
        sources: [S.dowNcg7_2026, S.sipriUmbrella2024, S.csisFriendlyProliferation],
      },
    ],
  },
  {
    id: "jp",
    iso2: "JP",
    nameKo: "일본",
    nameEn: "Japan",
    lat: 36.2,
    lng: 138.25,
    watchNoteKo: "비핵 3원칙 재검토, 핵공유 논의, 원자력 추진 잠수함, 롯카쇼무라 플루토늄 비축이 핵심 축입니다.",
    watchNoteEn: "Key threads: review of the three non-nuclear principles, nuclear-sharing debate, nuclear-powered submarines, and the Rokkasho plutonium stockpile.",
    items: [
      {
        id: "jp-three-principles-sharing",
        countryId: "jp",
        topics: ["three-non-nuclear-principles", "nuclear-sharing"],
        stage: "debate",
        titleKo: "비핵 3원칙 재검토와 핵공유 논의",
        titleEn: "Review of the three non-nuclear principles and the nuclear-sharing debate",
        summaryKo:
          "일본 정부는 비핵 3원칙(보유·생산·반입 금지)을 유지한다고 밝히면서도, 2025년 11월 다카이치 총리가 안보 3문서 개정 논의에서 원칙을 '현 단계의 정책 지침'이라고 표현해 재검토 논쟁이 촉발됐습니다. 핵공유는 정부가 공식적으로 부정하지만 논의는 넓어지고 있고, 여당 내 연구모임은 핵무기 배치가 국익에 맞지 않고 위험을 키운다고 결론 내렸습니다.",
        summaryEn:
          "Japan's government says it upholds the three non-nuclear principles (not possessing, producing or allowing nuclear weapons into the country), but in November 2025 Prime Minister Takaichi called them 'a policy guideline at this stage' during the review of three security documents, triggering debate. Nuclear sharing remains officially rejected though discussion has widened; an LDP study group concluded that hosting nuclear weapons did not serve Japan's interests and would raise risks.",
        sources: [S.carnegieJpPrinciples2026, S.ifriJpNuclear2026],
      },
      {
        id: "jp-plutonium-rokkasho",
        countryId: "jp",
        topics: ["plutonium", "reprocessing", "nuclear-latency"],
        stage: "threshold",
        titleKo: "롯카쇼무라 재처리와 분리 플루토늄 44.4톤",
        titleEn: "Rokkasho reprocessing and 44.4 tonnes of separated plutonium",
        summaryKo:
          "일본 내각부 원자력정책 담당실은 2025년 말 기준 일본이 국내외에서 관리하는 분리 플루토늄을 약 44.4톤(국내 9.9톤, 해외 34.5톤)으로 공표했습니다. 일본은 원자력기본법과 NPT, IAEA 안전조치 아래 평화 이용만 한다고 밝히지만, 대규모 플루토늄 비축과 롯카쇼무라 재처리 능력은 핵 잠재력(임계 능력) 논의의 근거로 쓰입니다.",
        summaryEn:
          "Japan's Cabinet Office reported about 44.4 tonnes of separated plutonium under Japanese management at the end of 2025 (9.9 tonnes in Japan, 34.5 tonnes abroad). Japan says its nuclear activities are peaceful under the Atomic Energy Basic Act, the NPT and IAEA safeguards, but the large plutonium stockpile and Rokkasho reprocessing capability underpin discussions of Japan's nuclear latency.",
        sources: [S.aecJpPlutonium2026, S.ifriJpNuclear2026],
      },
      {
        id: "jp-nuclear-submarine",
        countryId: "jp",
        topics: ["naval-propulsion", "nuclear-powered-submarine"],
        stage: "signal",
        titleKo: "원자력 추진 잠수함 도입 검토",
        titleEn: "Consideration of nuclear-powered submarines",
        summaryKo:
          "일본 정부는 2026년 12월 18일 안보 3문서를 개정하며 원자력 추진 잠수함 도입을 검토해 2027회계연도 중 결론을 내리겠다고 밝혔습니다. 원자력기본법과의 정합성, 기술적 실현 가능성, 비용, 국제 약속과의 관계를 종합 검토한다는 입장입니다. 핵무장이 아니라 추진 기관 검토이지만, 핵 관련 문턱을 둘러싼 논의로 읽힙니다.",
        summaryEn:
          "On 18 December 2026 Japan's government revised its three security documents and said it would consider introducing nuclear-powered submarines, seeking a conclusion by fiscal 2027. It cites consistency with the Atomic Energy Basic Act, technical feasibility, cost and international commitments. This is a propulsion review, not weaponization, but it touches the nuclear-threshold debate.",
        sources: [S.kanteiJpSub2026, S.ifriJpNuclear2026],
      },
    ],
  },
  {
    id: "pl",
    iso2: "PL",
    nameKo: "폴란드",
    nameEn: "Poland",
    lat: 52.0,
    lng: 19.5,
    watchNoteKo: "NATO 핵공유 참여 요청과 DCA 진입, 프랑스·영국 핵우산 확대 논의가 핵심 축입니다.",
    watchNoteEn: "Key threads: Poland's request to join NATO nuclear sharing and its DCA opening, and debate over extending the French and British nuclear umbrella.",
    items: [
      {
        id: "pl-nuclear-sharing",
        countryId: "pl",
        topics: ["nuclear-sharing", "dual-capable-aircraft"],
        stage: "signal",
        titleKo: "NATO 핵공유 참여 요구와 DCA 진입",
        titleEn: "Poland's bid for NATO nuclear sharing and the DCA opening",
        summaryKo:
          "폴란드 대통령과 정부는 러시아의 위협과 벨라루스 내 러시아 전술핵 배치를 이유로 NATO 핵공유 참여를 요구해 왔습니다. 2026년 8월 국방부 차관은 폴란드가 핵 공중 투하 능력(DCA) 프로그램에 참여할 기회를 얻었다면서도 자국 영토 내 핵탄두 배치는 원치 않는다고 밝혔고, 부총리 겸 국방장관은 NATO 핵공유와 유럽 핵우산 협의에 계속 관심이 있다고 밝혔습니다.",
        summaryEn:
          "Poland's president and government have called for participation in NATO nuclear sharing, citing Russia's threat and Russian tactical nuclear weapons in Belarus. In August 2026 the deputy defence minister said Poland had gained an opening into the dual-capable aircraft (DCA) programme while ruling out warheads on Polish soil; the deputy prime minister and defence minister said Poland remained interested in NATO nuclear sharing and talks on a European nuclear umbrella.",
        sources: [S.papDuda2025, S.aerotimePolandDca2026, S.tvpPolandSharing2026],
      },
      {
        id: "pl-french-uk-umbrella",
        countryId: "pl",
        topics: ["nuclear-umbrella", "french-deterrence", "forward-deterrence"],
        stage: "debate",
        titleKo: "프랑스·영국 핵우산 확대 논의",
        titleEn: "Debate over extending the French and British nuclear umbrella",
        summaryKo:
          "폴란드 대통령은 미국 핵공유와 프랑스 억지력 보호가 양자택일이 아니라고 말했고, 총리는 프랑스 핵우산이 폴란드를 포함해야 한다고 주장했습니다. 2026년 3월 총리는 마크롱 대통령의 '전방 억지'(forward deterrence) 구상과의 협의를 확인했지만, 대통령실 외교 수석은 프랑스 억지력의 신뢰성을 의심하며 미국 핵공유를 우선해야 한다고 반박했습니다.",
        summaryEn:
          "Poland's president said U.S. nuclear sharing and French nuclear protection are not mutually exclusive, and the prime minister argued the French nuclear umbrella should cover Poland. In March 2026 the prime minister confirmed talks with Paris on Macron's 'forward deterrence' initiative, while the president's foreign-policy aide questioned whether the French arsenal can provide a protective umbrella and said U.S. nuclear sharing should come first.",
        sources: [S.papDuda2025, S.nfpPolandFrench2026, S.euissFranceInitiative2026, S.sipriUmbrella2024],
      },
    ],
  },
  {
    id: "de",
    iso2: "DE",
    nameKo: "독일 · EU",
    nameEn: "Germany · EU",
    lat: 51.16,
    lng: 10.45,
    watchNoteKo: "프랑스 억지력 공유와 '전방 억지', 유럽 독자 핵우산 논의, 독일 자체 핵무장 논쟁과 법적 제약이 핵심 축입니다.",
    watchNoteEn: "Key threads: sharing France's deterrent and 'forward deterrence', a European nuclear umbrella, and Germany's own-nuclear-weapons debate and legal limits.",
    items: [
      {
        id: "de-eu-french-deterrence",
        countryId: "de",
        topics: ["nuclear-umbrella", "french-deterrence", "forward-deterrence", "nuclear-sharing"],
        stage: "signal",
        titleKo: "독일·EU의 프랑스 억지력 공유와 '전방 억지'",
        titleEn: "Germany and EU debate sharing France's deterrent and 'forward deterrence'",
        summaryKo:
          "2026년 3월 프랑스와 독일은 고위급 핵 조종 그룹을 만들고 독일 재래식 전력의 프랑스 핵 훈련 참여, 전략 시설 공동 방문 등을 합의했습니다. 양국은 이 협력이 NATO 핵억제와 핵공유를 대체하지 않고 보완한다고 명시했습니다. 프랑스는 핵 사용에 대한 독점적 결정권을 유지하며 공식적인 핵공유는 거부하고, 유럽의회 연구보고서는 프랑스·영국의 능력이 미국 핵우산을 대체하기보다 보완한다고 평가합니다.",
        summaryEn:
          "In March 2026 France and Germany set up a high-ranking nuclear steering group and agreed on German conventional participation in French nuclear exercises and joint visits to strategic sites. Both stated the cooperation adds to, not substitutes for, NATO nuclear deterrence and sharing. France retains sole nuclear decision-making and rejects formal nuclear sharing; European Parliament research assesses French and British forces as complementing rather than replacing the U.S. nuclear umbrella.",
        sources: [S.elyseeFrDe2026, S.eprsEuropeDeterrence2026, S.euissFranceInitiative2026],
      },
      {
        id: "de-own-nuclear-debate",
        countryId: "de",
        topics: ["armament-debate", "nuclear-latency"],
        stage: "debate",
        titleKo: "독일 자체 핵무장 논쟁과 법적 제약",
        titleEn: "Germany's own-nuclear-weapons debate and legal limits",
        summaryKo:
          "미국 안보 공약에 대한 불확실성으로 독일에서도 핵억제 논쟁이 커졌지만, 메르츠 총리는 독일이 자체 핵무기를 개발해서는 안 된다고 선을 그었습니다. 독일은 NPT와 2+4 조약으로 핵무기 생산·보유·통제를 포기했고, 2025년 11월 설문에서 독일인의 82%가 자체 핵무장에 반대했습니다. 동시에 IISS는 독일을 몇 년 안에 독자 핵 능력을 갖출 기술 잠재력을 가진 '임계 국가'로 분류합니다.",
        summaryEn:
          "Uncertainty over U.S. security commitments has widened Germany's nuclear-deterrence debate, but Chancellor Merz ruled out Germany developing its own nuclear weapons. Germany renounced the production, possession and control of nuclear weapons under the NPT and the Two Plus Four Treaty, and 82% of Germans opposed a national nuclear arsenal in a November 2025 survey. The IISS nonetheless describes Germany as a 'threshold state' with the technological capacity to acquire nuclear weapons within a few years.",
        sources: [S.oswGermanyDeterrence2026, S.eprsEuropeDeterrence2026],
      },
    ],
  },
  {
    id: "sa",
    iso2: "SA",
    nameKo: "사우디아라비아",
    nameEn: "Saudi Arabia",
    lat: 24.0,
    lng: 45.0,
    watchNoteKo: "이란 핵 보유 시 핵무기 추구 발언과 미국과의 민간 원자력·농축 협상이 핵심 축입니다.",
    watchNoteEn: "Key threads: statements about acquiring nuclear weapons if Iran does, and civil nuclear and enrichment negotiations with the United States.",
    items: [
      {
        id: "sa-iran-trigger",
        countryId: "sa",
        topics: ["iran-trigger", "nuclear-deterrence"],
        stage: "signal",
        titleKo: "이란 핵 보유 시 핵무기 추구 발언",
        titleEn: "Statements on seeking nuclear weapons if Iran goes nuclear",
        summaryKo:
          "무함마드 빈 살만 사우디 왕세자는 2018년 CBS 인터뷰에서 '이란이 핵폭탄을 개발하면 우리도 가능한 한 빨리 따라갈 것'이라고 말했고, 2023년에는 이란이 핵무기를 얻으면 '우리도 하나를 가져야 한다'고 했습니다. 사우디는 NPT 당사국으로 핵무기 개발·획득을 금지당하고 있으며, 핵물질 생산 능력이나 NPT 위반 증거는 확인되지 않았습니다.",
        summaryEn:
          "Saudi Crown Prince Mohammed bin Salman told CBS in 2018 that if Iran developed a nuclear bomb, 'we will follow suit as soon as possible', and said in 2023 that if Iran acquires a nuclear weapon, 'we have to get one'. Saudi Arabia is an NPT party legally barred from developing or acquiring nuclear weapons; it has no confirmed fissile-material production capability and no evidence of an NPT violation has been found.",
        sources: [S.acaSaudiFaq2026, S.acaSaudiAnnounce2025],
      },
      {
        id: "sa-civil-nuclear-enrichment",
        countryId: "sa",
        topics: ["civil-nuclear", "enrichment", "123-agreement"],
        stage: "signal",
        titleKo: "미·사우디 민간 원자력 협력과 농축 경로",
        titleEn: "U.S.–Saudi civil nuclear cooperation and the enrichment pathway",
        summaryKo:
          "2025년 11월 18일 미국과 사우디는 민간 원자력 협력 협상 완료를 위한 공동선언을 발표했습니다. 2026년 8월 의회에 제출된 123 협정 문서에는 최대 20%까지 우라늄 농축을 허용할 수 있는 경로가 담겼지만, 사우디에 IAEA 추가의정서(Additional Protocol) 가입을 요구하지는 않습니다. 핵무기 개발이 아니라 원자력 발전·연료주기 협력이지만, 농축 기술은 무기급 핵물질로 전용될 수 있습니다.",
        summaryEn:
          "On 18 November 2025 the United States and Saudi Arabia announced a Joint Declaration on completing negotiations for civil nuclear cooperation. The 123 Agreement transmitted to Congress in August 2026 includes a pathway that could permit uranium enrichment up to 20 percent, but does not require Saudi Arabia to adopt the IAEA Additional Protocol. This is civil nuclear cooperation, not weapons development, though enrichment technology can be diverted to produce fissile material for weapons.",
        sources: [S.whiteHouseSaudi2025, S.acaSaudiFaq2026, S.acaSaudiAnnounce2025],
      },
    ],
  },
  {
    id: "tw",
    iso2: "TW",
    nameKo: "대만",
    nameEn: "Taiwan",
    lat: 23.7,
    lng: 121.0,
    watchNoteKo: "확장억제 공백 논의와 핵 잠재력, 대만 유사시 핵 억지 시나리오가 핵심 축입니다.",
    watchNoteEn: "Key threads: extended-deterrence gaps and nuclear latency, and nuclear-deterrence scenarios in a Taiwan contingency.",
    items: [
      {
        id: "tw-nuclear-latency-debate",
        countryId: "tw",
        topics: ["nuclear-latency", "extended-deterrence"],
        stage: "debate",
        titleKo: "확장억제 공백 논의와 핵 잠재력",
        titleEn: "Extended-deterrence gaps and Taiwan's nuclear latency debate",
        summaryKo:
          "대만해협 긴장과 우크라이나·중동 전쟁을 계기로 미국 확장억제의 신뢰성에 대한 논의가 다시 제기됐습니다. 2025년 글은 대만이 1988년 핵무기 프로그램을 중단하기 전 3~6개월 내 핵무장이 가능한 단계에 가까웠다고 평가하며, 확장억제에 대한 의구심이 커질 때 중견국이 핵 선택을 재검토할 수 있다고 봤습니다. 다만 다른 연구는 대만의 핵무장 가능성을 '역사적 사안'으로 보고, 현재 대만의 정책 논쟁은 원자력 발전 재개·SMR 등 민간 에너지에 집중된다고 구분합니다.",
        summaryEn:
          "Tensions in the Taiwan Strait and wars in Ukraine and the Middle East have revived debate about the credibility of U.S. extended deterrence. A 2025 analysis assesses that before Taiwan halted its nuclear weapons programme in 1988 it was close to a three-to-six-month breakout capability, and argues middle powers may reconsider the nuclear option when confidence in security guarantees erodes. Another study treats Taiwan's weaponization as a historical prospect, and Taiwan's current policy debate is focused on civil nuclear power, including reactor restarts and SMRs.",
        sources: [S.mitSspTaiwanWhatIf2025, S.csisFriendlyProliferation, S.euiCascade2026, S.gtiTaiwanNuclearPolicy2026],
      },
      {
        id: "tw-extended-deterrence-wargame",
        countryId: "tw",
        topics: ["extended-deterrence", "nuclear-deterrence"],
        stage: "debate",
        titleKo: "대만 유사시 핵 억지 시나리오",
        titleEn: "Nuclear deterrence scenarios in a Taiwan conflict",
        summaryKo:
          "CSIS와 MIT 연구진은 중국의 대만 침공을 가정한 워게임 15회를 핵무기까지 포함해 수행했습니다. 연구는 중국이 침공 실패로 정권이 위태로워질 때 핵 사용 압력이 가장 커졌고, 미국의 외교적 출구 제공이 핵 위협보다 중요했다고 정리했습니다. 대만에 대한 확장억제 공백과 미·중 핵 대치가 연결되는 지점을 보여 주는 연구이지, 대만의 핵 개발 논의가 아닙니다.",
        summaryEn:
          "CSIS and MIT researchers ran 15 iterations of a U.S.–China wargame over a Chinese invasion of Taiwan with nuclear weapons included. They found pressure for nuclear use peaked when China's invasion risked defeat that could threaten CCP rule, and that U.S. diplomacy and off-ramps mattered more than nuclear brinkmanship. The study shows where extended-deterrence gaps and U.S.–China nuclear dynamics meet; it is not evidence of a Taiwanese nuclear-weapons programme.",
        sources: [S.csisTaiwanArmageddon2024, S.csisFriendlyProliferation, S.fasTwoPeer2025],
      },
    ],
  },
];

/** 모든 항목에 걸친 공통 배경 원문 — 도미노·확장억제 일반 */
export const ALLIED_NUCLEAR_CONTEXT_SOURCES: readonly AlliedNuclearSource[] = [
  S.euiCascade2026,
  S.csisFriendlyProliferation,
  S.sipriUmbrella2024,
];

/** 데이터에 실린 모든 원문(중복 제거) */
export const ALLIED_NUCLEAR_SOURCES: readonly AlliedNuclearSource[] = (() => {
  const seen = new Set<string>();
  const out: AlliedNuclearSource[] = [];
  for (const country of ALLIED_NUCLEAR_COUNTRIES) {
    for (const item of country.items) {
      for (const source of item.sources) {
        if (seen.has(source.url)) continue;
        seen.add(source.url);
        out.push(source);
      }
    }
  }
  for (const source of ALLIED_NUCLEAR_CONTEXT_SOURCES) {
    if (seen.has(source.url)) continue;
    seen.add(source.url);
    out.push(source);
  }
  return out;
})();

export function alliedNuclearCountryById(id: AlliedNuclearCountryId): AlliedNuclearCountry | null {
  return ALLIED_NUCLEAR_COUNTRIES.find((country) => country.id === id) ?? null;
}

export function alliedNuclearItemCount(): number {
  return ALLIED_NUCLEAR_COUNTRIES.reduce((count, country) => count + country.items.length, 0);
}

/* ── 문장에서 읽는 트리거 ────────────────────────────────────── */

const COUNTRY_PATTERNS: Record<AlliedNuclearCountryId, RegExp> = {
  kr: /\b(?:south korea|republic of korea|rok|seoul)\b|한국|대한민국|서울/i,
  jp: /\b(?:japan|japanese|tokyo|takaichi|kantei)\b|일본|도쿄|다카이치/i,
  pl: /\b(?:poland|polish|warsaw|tusk|nawrocki|duda|kosiniak-kamysz)\b|폴란드|바르샤바/i,
  de: /\b(?:germany|german|berlin|merz|eu|european union|europe)\b|독일|베를린|유럽연합|유럽/i,
  sa: /\b(?:saudi arabia|saudi|riyadh|mohammed bin salman|mbs)\b|사우디|리야드/i,
  tw: /\b(?:taiwan|taiwanese|taipei|lai ching-te)\b|대만|타이베이/i,
};

const ALLIED_NUCLEAR_TERMS =
  /\b(?:nuclear weapons?|nuclear armament|nuclear sharing|nuclear umbrella|nuclear deterrence|extended deterrence|nuclear latency|nuclear cascade|nuclear option|nuclear hedging|nuclear-powered submarine|nuclear submarine|three non-nuclear principles|non-nuclear principles|123 agreement|nuclear consultative group|ncg|forward deterrence|dual-capable aircraft|dca|enrichment|reprocessing|plutonium|rokkasho|separated plutonium|warheads?)\b|핵무장|핵무기|핵공유|핵우산|확장억제|핵잠재력|핵 옵션|핵헤징|원자력\s*잠수함|원자력\s*추진|비핵\s*3원칙|비핵삼원칙|핵협의그룹|핵협의체|123\s*협정|전방\s*억지|핵 공중|농축|재처리|플루토늄|롯카쇼|핵탄두/i;

const CRINK_ACTORS =
  /\b(?:north korea|dprk|kim jong|pyongyang|china|chinese|russia|russian|iran|iranian|crink)\b|북한|평양|중국|러시아|이란/i;

const NUCLEAR_MISSILE_PROVOCATION =
  /\b(?:nuclear test|nuclear weapon|icbm|intercontinental ballistic missile|ballistic missile|missile (?:test|launch|firing|fired)|warhead|nuclear program|enrichment|uranium)\b|핵실험|핵무기|대륙간탄도미사일|탄도미사일|미사일\s*(?:시험|발사)|핵탄두|핵개발|핵시설|우라늄\s*농축/i;

const EXTENDED_DETERRENCE_TERMS =
  /\b(?:extended deterrence|nuclear umbrella|nuclear sharing|nuclear consultation|nuclear consultative group|ncg|nuclear guarantee|nuclear assurance|burden[- ]sharing|usfk|troop withdrawal)\b|확장억제|핵우산|핵공유|핵협의|핵보장|주한미군|미군\s*철수|동맹\s*균열/i;

export type AlliedNuclearMatch = {
  matched: boolean;
  /** 사건 글이 가리키는 동맹국. 특정 나라가 없으면 빈 배열(전체 감시 대상 문맥으로 본다) */
  countries: AlliedNuclearCountryId[];
  triggers: {
    /** CRINK(북·중·러·이란) 핵·미사일 도발 */
    crink: boolean;
    /** 미국 확장억제·핵우산·핵공유 논의 또는 동요 */
    extendedDeterrence: boolean;
    /** 동맹국 자체의 핵 논의 */
    allied: boolean;
  };
};

/**
 * 글 하나가 동맹국 핵 임계·핵확산 도미노 문맥에 닿는지 본다.
 * 확장억제·핵공유·핵연료주기·CRINK 핵·미사일 도발이 함께 나올 때만 맞춘다.
 */
export function alliedNuclearMatch(text: string | null | undefined): AlliedNuclearMatch {
  const blob = (text ?? "").trim();
  const empty: AlliedNuclearMatch = {
    matched: false,
    countries: [],
    triggers: { crink: false, extendedDeterrence: false, allied: false },
  };
  if (!blob) return empty;

  const countries = (Object.keys(COUNTRY_PATTERNS) as AlliedNuclearCountryId[]).filter((id) =>
    COUNTRY_PATTERNS[id].test(blob),
  );
  const nuclearTerm = ALLIED_NUCLEAR_TERMS.test(blob);
  const crink = CRINK_ACTORS.test(blob) && NUCLEAR_MISSILE_PROVOCATION.test(blob);
  const extendedDeterrence = EXTENDED_DETERRENCE_TERMS.test(blob);
  const allied = countries.length > 0 && nuclearTerm;
  const matched = crink || extendedDeterrence || allied;
  if (!matched) return empty;
  return {
    matched: true,
    countries,
    triggers: { crink, extendedDeterrence, allied },
  };
}

/** 이 사건에 특히 닿는 동맹국 — 특정 나라가 없으면 전체 6개국 */
export function alliedNuclearCountriesForMatch(match: AlliedNuclearMatch): readonly AlliedNuclearCountryId[] {
  if (!match.matched) return [];
  if (match.countries.length > 0) return match.countries;
  return ALLIED_NUCLEAR_COUNTRIES.map((country) => country.id);
}

export function alliedNuclearTriggerLabel(match: AlliedNuclearMatch, en: boolean): string {
  const parts: string[] = [];
  if (match.triggers.crink) parts.push(en ? "CRINK nuclear/missile provocation" : "CRINK 핵·미사일 도발");
  if (match.triggers.extendedDeterrence) parts.push(en ? "extended-deterrence strain" : "확장억제 동요");
  if (match.triggers.allied) parts.push(en ? "allied nuclear debate" : "동맹국 핵 논의");
  return parts.join(en ? " · " : " · ");
}

/* ── 사건·보고서에 붙일 원문 고르기 ─────────────────────────── */

function pushUnique(out: AlliedNuclearSource[], seen: Set<string>, source: AlliedNuclearSource): void {
  if (seen.has(source.url)) return;
  seen.add(source.url);
  out.push(source);
}

/**
 * 문장에 맞는 검증 원문을 고른다. 특정 동맹국이 잡히면 그 나라 항목의 원문을 먼저 세운다.
 * 문맥에 맞지 않으면 빈 배열 — 근거를 억지로 붙이지 않는다.
 */
export function alliedNuclearSourcesForText(
  text: string | null | undefined,
  limit = 6,
): AlliedNuclearSource[] {
  const match = alliedNuclearMatch(text);
  if (!match.matched || limit <= 0) return [];
  const out: AlliedNuclearSource[] = [];
  const seen = new Set<string>();
  const countries = alliedNuclearCountriesForMatch(match);
  for (const id of countries) {
    const country = alliedNuclearCountryById(id);
    if (!country) continue;
    for (const item of country.items) {
      for (const source of item.sources) pushUnique(out, seen, source);
    }
  }
  for (const source of ALLIED_NUCLEAR_CONTEXT_SOURCES) pushUnique(out, seen, source);
  return out.slice(0, limit);
}

/** DossierCrossVerify 축에 붙일 링크 — 해당 동맹국 항목의 검증 원문을 모두 먼저 세운다 */
export function alliedNuclearAxisLinks(
  match: AlliedNuclearMatch,
): Array<{ label: string; url: string }> {
  if (!match.matched) return [];
  const out: Array<{ label: string; url: string }> = [];
  const seen = new Set<string>();
  const push = (label: string, source: AlliedNuclearSource) => {
    if (seen.has(source.url)) return;
    seen.add(source.url);
    out.push({ label: `${label} · ${source.publisher}`, url: source.url });
  };
  const countries = alliedNuclearCountriesForMatch(match);
  for (const id of countries) {
    const country = alliedNuclearCountryById(id);
    if (!country) continue;
    for (const item of country.items) {
      for (const source of item.sources) push(country.nameEn, source);
    }
  }
  for (const source of ALLIED_NUCLEAR_CONTEXT_SOURCES) push("Context", source);
  return out.slice(0, 10);
}

/** 사건 파일 「연관 근거」의 싱크탱크·연구 묶음에 넣을 행 */
export function alliedNuclearEvidenceRows(
  text: string | null | undefined,
  en: boolean,
  limit = 6,
): Array<{
  id: string;
  title: string;
  issuer: string;
  date: string;
  href: string;
  kindLabel: string;
  note: string | null;
  summaryExcerpt: string | null;
  supports: string | null;
}> {
  return alliedNuclearSourcesForText(text, limit).map((source) => ({
    id: `allied-nuclear:${source.id}`,
    title: source.title,
    issuer: source.publisher,
    date: source.publishedAt ?? "",
    href: source.url,
    kindLabel: en ? "Allied nuclear · verified source" : "동맹국 핵 · 검증 원문",
    note: en ? source.noteEn : source.noteKo,
    summaryExcerpt: null,
    supports: en ? ALLIED_NUCLEAR_TITLE.en : ALLIED_NUCLEAR_TITLE.ko,
  }));
}

/** 심층 보고서 `researchItems` 모양으로 바꾼다(원문 링크 포함) */
export function alliedNuclearResearchItemsForText(
  text: string | null | undefined,
  en: boolean,
  limit = 4,
): Array<{
  org: string;
  title: string;
  date: string;
  url: string;
  quote: null;
  summary: string | null;
  bodySeen: false;
}> {
  return alliedNuclearSourcesForText(text, limit).map((source) => ({
    org: source.publisher,
    title: source.title,
    date: source.publishedAt ?? "",
    url: source.url,
    quote: null,
    summary: en ? source.noteEn : source.noteKo,
    bodySeen: false as const,
  }));
}

/** 심층 보고서 `officialDocs` 모양 — 공식 정부·의회·국제기구 원문만 */
export function alliedNuclearOfficialDocsForText(
  text: string | null | undefined,
  en: boolean,
  limit = 3,
): Array<{
  org: string;
  title: string;
  date: string;
  url: string;
  summary: string | null;
}> {
  const official = alliedNuclearSourcesForText(text, 12).filter(
    (source) => source.kind === "official" || source.kind === "legislature",
  );
  return official.slice(0, limit).map((source) => ({
    org: source.publisher,
    title: source.title,
    date: source.publishedAt ?? "",
    url: source.url,
    summary: en ? source.noteEn : source.noteKo,
  }));
}

/** 심층 보고서 장기 사안(`allied-nuclear`)의 근거 출처 — 모두 검증 링크 */
export function alliedNuclearIssueBasis(): Array<{ label: string; url: string; noteKo: string; noteEn: string }> {
  return [
    {
      label: "SIPRI Yearbook 2025, ch. 8",
      url: S.sipriYearbook2025Ch8.url,
      noteKo: "한국 내 핵무기 획득 논의와 핵군축·비확산 동향",
      noteEn: "South Korea's nuclear armament debate and disarmament/non-proliferation trends",
    },
    {
      label: "SIPRI Insights 2024/01",
      url: S.sipriUmbrella2024.url,
      noteKo: "핵우산 33개국의 확장억제와 폴란드·한국의 비전략핵 배치 준비 표명",
      noteEn: "Extended deterrence across 33 umbrella states and Poland/South Korea's readiness to host non-strategic weapons",
    },
    {
      label: "CSIS Friendly Proliferation (2026)",
      url: S.csisFriendlyProliferation.url,
      noteKo: "동맹국 핵 잠재력·핵 헤징과 대만 유사시 확장억제 신뢰 시험",
      noteEn: "Allied nuclear latency and hedging, and a Taiwan contingency as a test of extended-deterrence confidence",
    },
    {
      label: "EUI Robert Schuman Centre Policy Brief 2026/03",
      url: S.euiCascade2026.url,
      noteKo: "동북아 핵 확산 도미노를 단계적 문턱 하락으로 설명",
      noteEn: "Frames a Northeast Asian nuclear cascade as gradual threshold erosion",
    },
    {
      label: "Arms Control Association — U.S.–Saudi 123 FAQ (2026)",
      url: S.acaSaudiFaq2026.url,
      noteKo: "이란 핵 연동 발언과 사우디 123 협정의 농축 경로",
      noteEn: "Saudi statements tied to Iran's nuclear status and the enrichment pathway in the U.S.–Saudi 123 Agreement",
    },
    {
      label: "Japan Atomic Energy Commission — Plutonium Management 2025",
      url: S.aecJpPlutonium2026.url,
      noteKo: "2025년 말 일본 분리 플루토늄 44.4톤",
      noteEn: "44.4 tonnes of separated plutonium under Japanese management at end-2025",
    },
  ];
}

/** 피드·뉴스 목록에서 동맹국 핵 논의 기사만 고른다 */
export function alliedNuclearNewsMatch(text: string | null | undefined): boolean {
  const blob = (text ?? "").trim();
  if (!blob) return false;
  const match = alliedNuclearMatch(blob);
  if (match.matched) return true;
  // 제목에 특정 동맹국과 핵 관련 낱말이 함께 오면 잡는다
  const countries = (Object.keys(COUNTRY_PATTERNS) as AlliedNuclearCountryId[]).some((id) =>
    COUNTRY_PATTERNS[id].test(blob),
  );
  return countries && ALLIED_NUCLEAR_TERMS.test(blob);
}

export function alliedNuclearDoubtsExtendedDeterrence(text: string | null | undefined): boolean {
  const blob = (text ?? "").trim();
  if (!blob) return false;
  return EXTENDED_DETERRENCE_TERMS.test(blob) || (CRINK_ACTORS.test(blob) && NUCLEAR_MISSILE_PROVOCATION.test(blob));
}

/** 뉴스 흐름에서 최근 동맹국 핵 관련 보도를 최신순으로 고른다 */
export function pickAlliedNuclearNews<T extends { title?: string | null; titleKo?: string | null; summary?: string | null; pubDate?: string | null }>(
  items: readonly T[],
  limit = 4,
): T[] {
  const out: T[] = [];
  for (const item of items) {
    const text = [item.title, item.titleKo, item.summary].filter(Boolean).join(" ");
    if (!alliedNuclearNewsMatch(text)) continue;
    out.push(item);
    if (out.length >= limit * 4) break;
  }
  return out
    .sort((a, b) => (Date.parse(b.pubDate ?? "") || 0) - (Date.parse(a.pubDate ?? "") || 0))
    .slice(0, limit);
}
