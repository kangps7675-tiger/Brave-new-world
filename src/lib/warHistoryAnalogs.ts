/**
 * 인류 전쟁사 패턴 데이터와 현재 사안 매칭 엔진.
 *
 * 강필성 시안(2026-12-19): "과거 전쟁 발발 전후 패턴을 분석해서 현재 벌어지는 사태에
 * 인사이트를 준다. 화면 정중앙에 두괄식으로, 과거 이미지와 함께."
 *
 * 지키는 선:
 *  - 1970년대 이후 사례에만 실제 기록된 시장·원자재·해운 수치를 단다. 출처 URL 없이 수치를 쓰지 않는다.
 *  - 1970년 이전 사례는 시세를 지어내지 않고 구조적 패턴(동맹 연쇄·봉쇄·동원·반례)만 비교한다.
 *  - 모든 사례에 "지금과 다른 점 · 반례"를 붙인다. 과거가 지금의 결과를 보증하지 않는다.
 *  - 이미지는 Wikimedia Commons에서 라이선스가 Public domain으로 확인된 파일만 쓴다.
 */

export type Bilingual = { ko: string; en: string };

export type WarHistoryEra = "ancient" | "early-modern" | "world-war" | "cold-war" | "modern";

export type WarHistorySignalTag =
  | "chokepoint_blockade"
  | "troop_buildup"
  | "energy_shock"
  | "sanction_export_control"
  | "air_missile_strike"
  | "nuclear_brinkmanship"
  | "alliance_tripwire"
  | "gray_zone"
  | "surprise_offensive"
  | "expeditionary_supply";

export const WAR_HISTORY_SIGNAL_ORDER: WarHistorySignalTag[] = [
  "chokepoint_blockade",
  "troop_buildup",
  "energy_shock",
  "sanction_export_control",
  "air_missile_strike",
  "nuclear_brinkmanship",
  "alliance_tripwire",
  "gray_zone",
  "surprise_offensive",
  "expeditionary_supply",
];

/** 현재 사안 글에서 신호를 뽑는 말들. 한국어·영어 속보 제목을 함께 받는다. */
export const WAR_HISTORY_SIGNAL_DEFS: Record<
  WarHistorySignalTag,
  { label: Bilingual; hint: Bilingual; pattern: RegExp }
> = {
  chokepoint_blockade: {
    label: { ko: "해협 봉쇄", en: "Chokepoint blockade" },
    hint: { ko: "해협·운하 통항 차단, 우회 항로", en: "Strait or canal closure, rerouting" },
    pattern:
      /해협|봉쇄|운하|수에즈|호르무즈|홍해|바브엘만데브|파나마|말라카|통항|우회 항로|chokepoint|blockade|strait|canal|hormuz|suez|red sea|bab\s*el|panama|malacca|shipping lane|quarantine/i,
  },
  troop_buildup: {
    label: { ko: "병력 집결", en: "Troop buildup" },
    hint: { ko: "국경 집결, 동원·전개, 군사 훈련", en: "Border massing, mobilization, deployment" },
    pattern:
      /병력|집결|동원|전개|증원|군사력|대규모 훈련|국경|troop|buildup|mobiliz|deploy|massing|reinforce|border/i,
  },
  energy_shock: {
    label: { ko: "에너지 쇼크", en: "Energy shock" },
    hint: { ko: "유가·가스 급등, 에너지 금수", en: "Oil or gas spike, energy embargo" },
    pattern:
      /유가|원유|가스|에너지|석유|감산|금수|LNG|oil|energy|gas|crude|opec|embargo|brent|wti|ttf|lng/i,
  },
  sanction_export_control: {
    label: { ko: "제재·수출통제", en: "Sanctions & export controls" },
    hint: { ko: "제재, 수출 금지, 관세·자산 동결", en: "Sanctions, export bans, tariffs, asset freezes" },
    pattern:
      /제재|수출\s*통제|수출\s*금지|수출규제|금수|자산\s*동결|관세|블랙리스트|통상\s*금수|sanction|export control|embargo|tariff|asset freeze|blacklist/i,
  },
  air_missile_strike: {
    label: { ko: "공습·미사일 타격", en: "Airstrike & missile attacks" },
    hint: { ko: "공습, 미사일·드론 공격, 포격", en: "Airstrikes, missile or drone attacks, shelling" },
    pattern:
      /공습|미사일|드론|포격|타격|폭격|방공|airstrike|air strike|missile|drone|shelling|bombard|strike/i,
  },
  nuclear_brinkmanship: {
    label: { ko: "핵 위기", en: "Nuclear brinkmanship" },
    hint: { ko: "핵무기 배치, 핵실험, 농축", en: "Nuclear deployment, tests, enrichment" },
    pattern:
      /핵무기|핵실험|핵\s*탄두|핵\s*잠수함|핵\s*위협|농축|미사일\s*위기|nuclear|warhead|icbm|enrichment|atomic/i,
  },
  alliance_tripwire: {
    label: { ko: "동맹 연쇄", en: "Alliance tripwire" },
    hint: { ko: "상호방위 조항, 동맹 개입, 조약", en: "Mutual-defense clauses, alliance entry, treaties" },
    pattern:
      /동맹|조약|상호방위|집단방위|방위\s*조항|나토|NATO|alliance|treaty|article\s*5|mutual defense|coalition/i,
  },
  gray_zone: {
    label: { ko: "회색지대", en: "Gray zone" },
    hint: { ko: "소규모 침투, 사이버, 대리전, 기정사실화", en: "Small incursions, cyber, proxies, fait accompli" },
    pattern:
      /회색지대|하이브리드|기정사실|사이버|민병|용병|대리전|무장\s*세력|녹색\s*인간|소규모\s*침투|gray[- ]zone|hybrid|fait accompli|cyber|proxy|militia|little green/i,
  },
  surprise_offensive: {
    label: { ko: "기습 개전", en: "Surprise offensive" },
    hint: { ko: "기습·전격 침공, 선제 공격", en: "Surprise or blitz invasion, preemptive attack" },
    pattern:
      /기습|전격|선제|개전|침공|전면전|invasion|surprise|blitz|offensive|preemptive|incursion/i,
  },
  expeditionary_supply: {
    label: { ko: "원정·보급선", en: "Expeditionary supply" },
    hint: { ko: "장거리 원정, 보급로 차단, 병참", en: "Long-range expedition, supply line cut, logistics" },
    pattern:
      /원정|보급|보급선|병참|장거리|수송|봉쇄선|supply line|expeditionary|logistics|resupply|blockade run|remote/i,
  },
};

export type WarHistoryMarketFact = {
  label: Bilingual;
  value: Bilingual;
};

export type WarHistorySource = {
  name: string;
  url: string;
};

export type WarHistoryMarketReaction = {
  /** 수치가 가리키는 기간 */
  window: Bilingual;
  facts: WarHistoryMarketFact[];
  sources: WarHistorySource[];
};

export type WarHistoryImage = {
  url: string;
  pageUrl: string;
  alt: Bilingual;
  /** 사람 이름·작품·연도 순 */
  credit: string;
  license: "Public domain";
};

export type WarHistoryAnalog = {
  id: string;
  era: WarHistoryEra;
  eraLabel: Bilingual;
  title: Bilingual;
  years: Bilingual;
  /** 기원전은 음수. 정렬과 시세 수치 자격 기준(1970년)에 쓴다 */
  startedYear: number;
  region: Bilingual;
  tags: WarHistorySignalTag[];
  image: WarHistoryImage;
  /** 두괄식 한 줄 요약 */
  lesson: Bilingual;
  phases: {
    /** D-30: 개전 전조 */
    pre: Bilingual;
    /** D-Day: 발발 */
    onset: Bilingual;
    /** D+30: 확전·해소 국면 */
    after: Bilingual;
  };
  /** 지금과 닮은 전조 신호 — 사례 고유의 문장 */
  sharedSignals: Bilingual[];
  /** 지금과 다른 점 · 반례 */
  counterThesis: Bilingual;
  /** 1970년 이후 사례만. 이전 사례에는 절대 만들지 않는다 */
  marketReaction?: WarHistoryMarketReaction;
};

/** 시장·원자재 수치를 붙일 수 있는 최소 시작 연도 */
export const WAR_HISTORY_MARKET_DATA_FROM = 1970;

const ERAS: Record<WarHistoryEra, Bilingual> = {
  ancient: { ko: "고대", en: "Ancient" },
  "early-modern": { ko: "근세", en: "Early modern" },
  "world-war": { ko: "세계대전", en: "World wars" },
  "cold-war": { ko: "냉전", en: "Cold War" },
  modern: { ko: "탈냉전·현대", en: "Post–Cold War" },
};

export const WAR_HISTORY_ERAS = ERAS;

export const WAR_HISTORY_ANALOGS: WarHistoryAnalog[] = [
  {
    id: "peloponnesian-431bc",
    era: "ancient",
    eraLabel: ERAS.ancient,
    title: { ko: "펠로폰네소스 전쟁", en: "Peloponnesian War" },
    years: { ko: "기원전 431–404년", en: "431–404 BC" },
    startedYear: -431,
    region: { ko: "그리스 · 에게해", en: "Greece · Aegean" },
    tags: ["alliance_tripwire", "sanction_export_control", "troop_buildup"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Map_to_illustrate_Peloponnesian_War_-_Pg-27.jpg/960px-Map_to_illustrate_Peloponnesian_War_-_Pg-27.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Map_to_illustrate_Peloponnesian_War_-_Pg-27.jpg",
      alt: {
        ko: "펠로폰네소스 전쟁의 동맹 권역을 그린 1906년 흑백 지도",
        en: "1906 black-and-white map illustrating the alliances of the Peloponnesian War",
      },
      credit: "Fred T. Jane, Heresies of Sea Power (1906)",
      license: "Public domain",
    },
    lesson: {
      ko: "아테네와 스파르타는 각자의 동맹을 이끌고 27년을 싸웠고, 발단은 코린트와 케르키라의 지방 분쟁에 두 패권국이 각각 끼어든 데서였다.",
      en: "Athens and Sparta fought for 27 years at the head of rival alliances, and it began when each great power took a separate side in a local quarrel between Corinth and Corcyra.",
    },
    phases: {
      pre: {
        ko: "D-30 · 케르키라와 포티다이아 분쟁에 양쪽 동맹이 개입하고, 기원전 432년 아테네의 메가라 무역 금수로 최후통첩이 이어진다.",
        en: "D-30 · Both alliances intervened in the Corcyra and Potidaea disputes, and Athens's trade ban on Megara (432 BC) piled up ultimatums.",
      },
      onset: {
        ko: "D-Day · 기원전 431년 스파르타 동맹이 아티카를 침공하며 전쟁이 시작된다.",
        en: "D-Day · In 431 BC the Spartan alliance invaded Attica and the war began.",
      },
      after: {
        ko: "D+30 · 전염병과 장기전 끝에 아테네는 기원전 415~413년 시칠리아 원정에서 무너지고 기원전 404년 항복한다.",
        en: "D+30 · After plague and a long war, Athens collapsed in the Sicilian expedition of 415–413 BC and surrendered in 404 BC.",
      },
    },
    sharedSignals: [
      {
        ko: "동맹 조항이 지방 분쟁을 패권국끼리의 싸움으로 키운다",
        en: "Alliance clauses turn a local dispute into a fight between great powers",
      },
      {
        ko: "무역 금수와 최후통첩이 개전 직전의 압력으로 쌓인다",
        en: "Trade bans and ultimatums stack up as pre-war pressure",
      },
    ],
    counterThesis: {
      ko: "고대에는 핵 억제도 전 세계적 공급망도 없었고, 전쟁은 27년을 끌었다. 지금은 상호 의존과 핵무기가 확전 비용을 크게 올리지만, 동맹 연쇄의 구조 자체는 남아 있다.",
      en: "There was no nuclear deterrence and no global supply chain in antiquity, and the war dragged on for 27 years. Interdependence and nuclear weapons now raise the cost of escalation, yet the alliance-chain structure remains.",
    },
  },
  {
    id: "punic-wars-264bc",
    era: "ancient",
    eraLabel: ERAS.ancient,
    title: { ko: "포에니 전쟁", en: "Punic Wars" },
    years: { ko: "기원전 264–146년", en: "264–146 BC" },
    startedYear: -264,
    region: { ko: "지중해 · 시칠리아 · 북아프리카", en: "Mediterranean · Sicily · North Africa" },
    tags: ["chokepoint_blockade", "expeditionary_supply", "surprise_offensive"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/7/74/Maps_to_Illustrate_the_Punic_Wars.png",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Maps_to_Illustrate_the_Punic_Wars.png",
      alt: {
        ko: "한니발의 진군로와 로마·카르타고의 세력을 그린 포에니 전쟁 지도",
        en: "Map of the Punic Wars showing Hannibal's march and the holdings of Rome and Carthage",
      },
      credit: "Russell & Struthers Engravers, New York",
      license: "Public domain",
    },
    lesson: {
      ko: "로마와 카르타고는 해상 보급로와 동맹을 지키는 싸움에서 세 번 맞붙었고, 한니발이 알프스를 넘은 기습도 본토 보급선이 끊기자 결말을 바꾸지 못했다.",
      en: "Rome and Carthage fought three wars over sea lanes and allies, and even Hannibal's surprise march over the Alps failed once his supply line to home was cut.",
    },
    phases: {
      pre: {
        ko: "D-30 · 시칠리아 해협의 통상로와 메시나 통제권을 두고 양쪽 동맹 도시들이 충돌한다.",
        en: "D-30 · Allied cities clash over the trade routes and control of the Strait of Messina.",
      },
      onset: {
        ko: "D-Day · 기원전 264년 로마가 메시나에 군대를 보내 제1차 전쟁이 시작되고, 기원전 218년 한니발이 알프스를 넘어 이탈리아를 침공한다.",
        en: "D-Day · Rome sent troops to Messina in 264 BC, starting the First War; in 218 BC Hannibal crossed the Alps into Italy.",
      },
      after: {
        ko: "D+30 · 기원전 241년 에가디 제도 해전에서 카르타고 해군이 무너지고, 기원전 202년 자마 전투 뒤 해상 패권이 로마로 넘어간다.",
        en: "D+30 · Carthage's navy broke at the Aegates Islands in 241 BC, and after Zama in 202 BC naval primacy passed to Rome.",
      },
    },
    sharedSignals: [
      {
        ko: "해협과 해상 통상로가 전쟁의 목표가 된다",
        en: "Straits and sea lanes become the object of the war",
      },
      {
        ko: "원정군이 본토 보급선에서 멀어질수록 동맹 이탈이 시작된다",
        en: "As an expeditionary army stretches from its supply line, allies begin to defect",
      },
    ],
    counterThesis: {
      ko: "고대 해군은 계절풍과 노 젓는 인력에 묶여 항해 반경이 짧았고, 한 전투로 해상 패권이 통째로 넘어갔다. 지금 상업 해운은 다국적 선사와 보험, 위성 추적으로 움직여서 그렇게 단번에 무너지지 않는다.",
      en: "Ancient fleets were bound by sailing seasons and rowers, so one battle could hand over naval primacy outright. Commercial shipping now runs on multinational carriers, insurers, and satellite tracking, and does not collapse in a single battle.",
    },
  },
  {
    id: "napoleon-russia-1812",
    era: "early-modern",
    eraLabel: ERAS["early-modern"],
    title: { ko: "나폴레옹의 대륙봉쇄와 러시아 원정", en: "Napoleon's Continental System and Russian Campaign" },
    years: { ko: "1806–1812", en: "1806–1812" },
    startedYear: 1806,
    region: { ko: "유럽 · 러시아", en: "Europe · Russia" },
    tags: ["sanction_export_control", "expeditionary_supply", "troop_buildup"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/29/Minard.png/960px-Minard.png",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Minard.png",
      alt: {
        ko: "나폴레옹의 1812년 러시아 원정 병력 감소를 그린 미냐르의 1869년 도표",
        en: "Minard's 1869 chart of the shrinking French army in the 1812 Russian campaign",
      },
      credit: "Charles Joseph Minard (1869)",
      license: "Public domain",
    },
    lesson: {
      ko: "영국을 굶기려던 대륙봉쇄는 동맹을 지치게 했고, 봉쇄를 거부한 러시아를 치러 간 원정군은 모스크바를 점령하고도 보급과 겨울을 버티지 못했다.",
      en: "The Continental System meant to starve Britain exhausted his allies instead, and the army sent to punish Russia for leaving it took Moscow but could not survive its own supply lines and the winter.",
    },
    phases: {
      pre: {
        ko: "D-30 · 1806년 베를린 칙령으로 영국과의 무역을 막고, 1810년 무렵 러시아가 봉쇄를 이탈한다.",
        en: "D-30 · The 1806 Berlin Decree barred trade with Britain, and by 1810 Russia was leaving the system.",
      },
      onset: {
        ko: "D-Day · 1812년 6월 나폴레옹이 니에멘강을 건너 러시아를 침공한다. 미냐르 도표 기준 출발 병력은 약 42만 명이다.",
        en: "D-Day · In June 1812 Napoleon crossed the Niemen into Russia. Minard's chart puts the starting force at about 422,000.",
      },
      after: {
        ko: "D+30 · 9월 모스크바에 들어갔지만 보급이 끊기고 퇴각길에 무너져, 도표 기준으로 돌아온 병력은 약 1만 명이다.",
        en: "D+30 · He entered Moscow in September, but supply failed and the retreat destroyed the army; the chart shows about 10,000 returning.",
      },
    },
    sharedSignals: [
      {
        ko: "수출 통제와 봉쇄로 상대를 압박한다",
        en: "Export controls and embargoes are used to squeeze a rival",
      },
      {
        ko: "장거리 원정의 보급선이 정치적 목표보다 먼저 무너진다",
        en: "On a long expedition, the supply line breaks before the political aim is reached",
      },
    ],
    counterThesis: {
      ko: "당시에는 위성도 실시간 물류도 없어 지휘부가 보급 붕괴를 늦게 알았다. 지금은 대규모 이동이 거의 실시간으로 드러나서, 기습과 정치적 기만의 여지가 훨씬 좁다.",
      en: "With no satellites and no real-time logistics, commanders learned of the supply collapse late. Large movements are now visible almost in real time, leaving far less room for surprise and deception.",
    },
  },
  {
    id: "july-crisis-1914",
    era: "world-war",
    eraLabel: ERAS["world-war"],
    title: { ko: "1차 세계대전 7월 위기", en: "July Crisis of 1914" },
    years: { ko: "1914", en: "1914" },
    startedYear: 1914,
    region: { ko: "유럽", en: "Europe" },
    tags: ["alliance_tripwire", "troop_buildup", "surprise_offensive"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/3/38/Archduke_Franz_Ferdinand_in_Sarajevo%2C_June_1914_Q91848.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Archduke_Franz_Ferdinand_in_Sarajevo,_June_1914_Q91848.jpg",
      alt: {
        ko: "1914년 6월 사라예보에서 차에 오르는 프란츠 페르디난트 대공 부부",
        en: "Archduke Franz Ferdinand and his wife getting into a car in Sarajevo, June 1914",
      },
      credit: "Unknown photographer (1914)",
      license: "Public domain",
    },
    lesson: {
      ko: "사라예보 암살 하나가 동맹 조항과 총동원령을 차례로 당기면서, 한 달 만에 유럽 전역이 전쟁에 들어갔다.",
      en: "One assassination in Sarajevo pulled the alliance clauses and general mobilization orders one after another, and within a month all of Europe was at war.",
    },
    phases: {
      pre: {
        ko: "D-30 · 1914년 6월 28일 사라예보 암살 뒤 7월 23일 오스트리아의 최후통첩이 나오고, 러시아가 세르비아를 지원한다.",
        en: "D-30 · After the June 28 assassination, Austria's ultimatum went out on July 23, and Russia backed Serbia.",
      },
      onset: {
        ko: "D-Day · 7월 28일 오스트리아가 세르비아에 선전포고하고, 7월 30일 러시아 총동원, 8월 4일 영국 참전까지 일주일 만에 주요국이 모두 들어온다.",
        en: "D-Day · Austria declared war on Serbia on July 28; Russian general mobilization on July 30 and Britain's entry on August 4 brought all the major powers in within a week.",
      },
      after: {
        ko: "D+30 · 서부전선이 참호전으로 굳고, 전쟁은 1918년까지 4년 넘게 이어진다.",
        en: "D+30 · The Western Front froze into trench warfare, and the war ran more than four years until 1918.",
      },
    },
    sharedSignals: [
      {
        ko: "동맹 조항과 군 동원 절차가 자동으로 확전을 부른다",
        en: "Alliance clauses and mobilization schedules pull escalation along automatically",
      },
      {
        ko: "지역 분쟁에 강대국이 각각 보증을 서면서 빠져나갈 문이 좁아진다",
        en: "Great powers guarantee opposite sides of a local quarrel, and the exit narrows",
      },
    ],
    counterThesis: {
      ko: "그때는 비밀 동맹과 부분 동원이 서로의 의도를 오판하게 했다. 지금은 위성과 공개 출처 정보로 집결이 곧 드러나고 핵 억제가 있어, 같은 방식의 자동 확전은 오히려 비용이 커졌다.",
      en: "Secret alliances and partial mobilization made each side misread the other. Satellite and open-source intelligence now expose buildups quickly, and nuclear deterrence makes automatic escalation far costlier.",
    },
  },
  {
    id: "poland-1939",
    era: "world-war",
    eraLabel: ERAS["world-war"],
    title: { ko: "2차 세계대전 직전 · 폴란드 침공", en: "Eve of WWII: Invasion of Poland" },
    years: { ko: "1938–1939", en: "1938–1939" },
    startedYear: 1939,
    region: { ko: "중부 유럽", en: "Central Europe" },
    tags: ["surprise_offensive", "alliance_tripwire", "gray_zone"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/04/1939_set_of_maps_illustrating_the_German_invasion_of_Poland_in_World_War_II.jpg/960px-1939_set_of_maps_illustrating_the_German_invasion_of_Poland_in_World_War_II.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:1939_set_of_maps_illustrating_the_German_invasion_of_Poland_in_World_War_II.jpg",
      alt: {
        ko: "1939년 폴란드 침공의 주별 전선 변화를 그린 지도 모음",
        en: "Set of 1939 maps showing week-by-week the German advance across Poland",
      },
      credit: "Fortune Magazine, 1939",
      license: "Public domain",
    },
    lesson: {
      ko: "뮌헨 협정으로 수데텐을 넘겨받은 쪽은 다음 요구를 더 크게 걸었고, 소련과의 밀약 뒤 전격전으로 폴란드가 5주 만에 무너지자 영국과 프랑스는 뒤늦게 선전포고했다.",
      en: "After the Munich Agreement handed over the Sudetenland, the next demand grew larger; once a secret pact with the Soviets cleared the way and blitzkrieg broke Poland in five weeks, Britain and France declared war too late.",
    },
    phases: {
      pre: {
        ko: "D-30 · 1938년 9월 뮌헨 협정으로 수데텐을 넘기고, 1939년 3월 체코슬로바키아 전역을 점령한다. 8월 23일 독일과 소련이 상호불가침 조약을 맺는다.",
        en: "D-30 · The September 1938 Munich Agreement ceded the Sudetenland, and in March 1939 Germany took the rest of Czechoslovakia. On August 23 Germany and the Soviet Union signed a non-aggression pact.",
      },
      onset: {
        ko: "D-Day · 1939년 9월 1일 독일이 폴란드를 침공하고, 9월 3일 영국과 프랑스가 선전포고한다.",
        en: "D-Day · Germany invaded Poland on September 1, 1939, and Britain and France declared war on September 3.",
      },
      after: {
        ko: "D+30 · 9월 17일 소련도 폴란드 동부를 침공해 10월 6일 폴란드가 항복한다. 서부전선은 1940년 5월까지 큰 전투가 없다.",
        en: "D+30 · The Soviet Union invaded eastern Poland on September 17, and Poland surrendered on October 6. The Western Front saw no major battle until May 1940.",
      },
    },
    sharedSignals: [
      {
        ko: "제한적 요구를 받아줬을 때 다음 요구가 더 커진다",
        en: "When a limited demand is granted, the next one grows larger",
      },
      {
        ko: "밀약과 기습으로 국제 사회의 대응 시간을 줄인다",
        en: "A secret pact and a surprise attack cut the time the international community has to respond",
      },
    ],
    counterThesis: {
      ko: "유화가 침략을 키웠다는 해석은 사후적이며, 당시에도 재무장과 동맹 체계가 약속을 깨면 바로 군비 경쟁으로 이어졌다. 지금은 침공이 시작되기 전에 제재와 무기 지원이 먼저 움직인다.",
      en: "The story that appeasement invited invasion is told in hindsight, and broken promises already drove rearmament then. Today sanctions and weapons deliveries move before an invasion begins.",
    },
  },
  {
    id: "suez-1956",
    era: "cold-war",
    eraLabel: ERAS["cold-war"],
    title: { ko: "수에즈 위기", en: "Suez Crisis" },
    years: { ko: "1956–1957", en: "1956–1957" },
    startedYear: 1956,
    region: { ko: "이집트 · 수에즈 운하", en: "Egypt · Suez Canal" },
    tags: ["chokepoint_blockade", "air_missile_strike", "sanction_export_control", "energy_shock"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d0/Port_Said_from_air.jpg/960px-Port_Said_from_air.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Port_Said_from_air.jpg",
      alt: {
        ko: "1956년 11월 5일 수에즈 운하 옆 유조 시설에서 연기가 올라가는 포트사이드 공중 촬영",
        en: "Aerial photo of smoke rising from oil tanks beside the Suez Canal at Port Said, November 5, 1956",
      },
      credit: "Fleet Air Arm official photographer (1956)",
      license: "Public domain",
    },
    lesson: {
      ko: "운하 국유화에 맞선 영국과 프랑스의 공습은 운하를 6개월 가까이 막았고, 미국의 금융 압박과 파운드화 위기가 군사 작전을 정치적 후퇴로 바꿨다.",
      en: "The British and French strikes over the canal's nationalization closed it for nearly six months, and US financial pressure plus a run on the pound turned the military operation into a political retreat.",
    },
    phases: {
      pre: {
        ko: "D-30 · 1956년 7월 26일 나세르가 수에즈 운하회사를 국유화한다. 영국과 프랑스, 이스라엘이 세브르에서 비밀리에 공동 작전을 짠다.",
        en: "D-30 · Nasser nationalized the Suez Canal Company on July 26, 1956. Britain, France, and Israel secretly planned a joint operation at Sèvres.",
      },
      onset: {
        ko: "D-Day · 10월 29일 이스라엘이 시나이를 침공하고 10월 31일 영국과 프랑스가 공습에 나선다. 이집트가 배 47척을 가라앉혀 운하가 닫힌다.",
        en: "D-Day · Israel invaded Sinai on October 29 and Britain and France began air strikes on October 31. Egypt scuttled 47 vessels, closing the canal.",
      },
      after: {
        ko: "D+30 · 미국의 금융 압박과 국제사회 비난 속에 파운드화가 밀리고 영국과 프랑스가 철수한다. 운하는 1957년 4월 24일 다시 열린다.",
        en: "D+30 · Under US financial pressure and international condemnation, sterling slid and Britain and France withdrew. The canal reopened on April 24, 1957.",
      },
    },
    sharedSignals: [
      {
        ko: "해협과 운하의 통제권이 군사 행동의 직접 목표가 된다",
        en: "Control of a strait or canal becomes the direct aim of military action",
      },
      {
        ko: "강대국의 결제와 금융 압박이 군사 작전을 멈추게 한다",
        en: "Financial and currency pressure from a great power stops a military operation",
      },
    ],
    counterThesis: {
      ko: "당시 영국과 프랑스는 운하 곁의 군사 점유를 노렸고 핵 억제도 지금 같지 않았다. 지금 운하는 이집트 주권 아래 있고, 달러 결제망과 보험 시장이 훨씬 빠른 압박 수단으로 작동한다.",
      en: "Britain and France then sought physical occupation beside the canal, and nuclear deterrence was not what it is now. The canal sits under Egyptian sovereignty today, and dollar clearing and insurance markets apply pressure far faster.",
    },
  },
  {
    id: "cuban-missile-1962",
    era: "cold-war",
    eraLabel: ERAS["cold-war"],
    title: { ko: "쿠바 미사일 위기", en: "Cuban Missile Crisis" },
    years: { ko: "1962", en: "1962" },
    startedYear: 1962,
    region: { ko: "쿠바 · 카리브해", en: "Cuba · Caribbean" },
    tags: ["nuclear_brinkmanship", "chokepoint_blockade", "alliance_tripwire"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Cubacrisis_17_Oct_1962.jpg/960px-Cubacrisis_17_Oct_1962.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Cubacrisis_17_Oct_1962.jpg",
      alt: {
        ko: "1962년 10월 17일 미국 공군이 찍은 쿠바 사과라그란데 중거리 미사일 발사대 정찰 사진",
        en: "US Air Force reconnaissance photo of a medium-range missile launch site at Sagua la Grande, Cuba, October 17, 1962",
      },
      credit: "U.S. Air Force (1962)",
      license: "Public domain",
    },
    lesson: {
      ko: "핵 미사일 배치를 둘러싼 13일 동안 양국은 해상 검역과 공개 최후통첩으로 맞섰고, 비밀 채널에서 터키 미사일 철수와 맞바꾸는 출구를 만들어 피했다.",
      en: "For thirteen days over the missile deployment the two sides faced off with a naval quarantine and public ultimatums, then found an exit through a secret channel trading away US missiles in Turkey.",
    },
    phases: {
      pre: {
        ko: "D-30 · 1962년 여름 소련이 쿠바에 미사일 배치를 시작하고, 10월 14일 정찰기가 중거리 미사일 발사대를 찍는다.",
        en: "D-30 · Soviet missile deployment to Cuba began in the summer of 1962, and on October 14 a U-2 photographed medium-range launch sites.",
      },
      onset: {
        ko: "D-Day · 10월 22일 케네디가 해상 검역을 선언하고, 10월 24일 소련 선박이 검역선 앞에서 멈춘다.",
        en: "D-Day · Kennedy announced the naval quarantine on October 22, and on October 24 Soviet ships stopped at the quarantine line.",
      },
      after: {
        ko: "D+30 · 10월 28일 흐루시초프가 미사일 철수를 발표한다. 비공개 합의로 터키의 주피터 미사일도 철수하고, 양국 사이에 직통 핫라인이 생긴다.",
        en: "D+30 · Khrushchev announced the missiles would be removed on October 28. A secret understanding also removed Jupiter missiles from Turkey, and a direct hotline followed.",
      },
    },
    sharedSignals: [
      {
        ko: "핵무기 배치와 봉쇄가 동시에 압박 카드로 쓰인다",
        en: "Nuclear deployment and a blockade are used together as pressure",
      },
      {
        ko: "양쪽 모두 얼굴을 세우는 비공개 출구가 필요해진다",
        en: "Both sides need a private exit that lets each save face",
      },
    ],
    counterThesis: {
      ko: "당시에는 두 지도자가 비밀 서신으로 빨리 거래를 마무리했고 시장과 공급망 충격은 거의 없었다. 지금은 다국적 제재와 실시간 예측시장이 즉시 가격에 반영돼, 오판의 여지보다 경제 비용이 먼저 드러난다.",
      en: "The two leaders closed the deal quickly by secret letters, and markets and supply chains barely moved. Multinational sanctions and live prediction markets now price the risk at once, so the economic cost shows before the room for miscalculation does.",
    },
  },
  {
    id: "yom-kippur-1973",
    era: "cold-war",
    eraLabel: ERAS["cold-war"],
    title: { ko: "욤키푸르 전쟁과 석유 금수", en: "Yom Kippur War and Oil Embargo" },
    years: { ko: "1973–1974", en: "1973–1974" },
    startedYear: 1973,
    region: { ko: "중동 · 시나이 · 골란", en: "Middle East · Sinai · Golan" },
    tags: ["energy_shock", "surprise_offensive", "sanction_export_control", "air_missile_strike"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/4/42/Captured_Tanks_-_Flickr_-_The_Central_Intelligence_Agency.jpg/960px-Captured_Tanks_-_Flickr_-_The_Central_Intelligence_Agency.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Captured_Tanks_-_Flickr_-_The_Central_Intelligence_Agency.jpg",
      alt: {
        ko: "1973년 전쟁 중 포획한 전차를 살펴보는 장면을 담은 미 중앙정보국 간행물 사진",
        en: "CIA booklet photo of captured tanks being examined during the 1973 war",
      },
      credit: "Central Intelligence Agency (1973)",
      license: "Public domain",
    },
    lesson: {
      ko: "이집트와 시리아의 기습 개전에 미국이 이스라엘을 지원하자 아랍 산유국들이 석유 금수로 맞불을 놓았고, 원유 가격은 넉 달 만에 네 배 가까이 뛰었다.",
      en: "After Egypt and Syria's surprise attack, US support for Israel brought an Arab oil embargo, and crude nearly quadrupled in four months.",
    },
    phases: {
      pre: {
        ko: "D-30 · 1973년 가을 이집트와 시리아가 동시 공격을 준비하고, 이스라엘은 10월 6일 전까지 대규모 징집을 미룬다.",
        en: "D-30 · Egypt and Syria prepared a coordinated attack in autumn 1973, and Israel held off full mobilization until October 6.",
      },
      onset: {
        ko: "D-Day · 10월 6일 이집트와 시리아가 기습 개전한다. 10월 19일 미국의 지원 발표 뒤 OAPEC이 미국과 네덜란드에 석유 금수를 시작한다.",
        en: "D-Day · Egypt and Syria attacked on October 6. After the US aid announcement on October 19, OAPEC began an oil embargo on the United States and the Netherlands.",
      },
      after: {
        ko: "D+30 · 10월 25일 휴전. 금수는 1974년 3월까지 이어졌고, 원유 게시가격은 1973년 2.90달러에서 1974년 1월 11.65달러로 올랐다.",
        en: "D+30 · A ceasefire came on October 25. The embargo lasted until March 1974, and the posted crude price went from $2.90 in 1973 to $11.65 in January 1974.",
      },
    },
    sharedSignals: [
      {
        ko: "에너지 금수가 전장의 확전과 함께 나온다",
        en: "An energy embargo arrives alongside escalation on the battlefield",
      },
      {
        ko: "기습 개전이 초기 전과를 만들지만 보급과 국제 압박이 반격을 부른다",
        en: "A surprise attack wins early gains, but supply and international pressure bring a counterattack",
      },
    ],
    counterThesis: {
      ko: "1973년에는 세계 원유 공급이 OPEC 산유국 손에 집중돼 있었고 미국에도 대체 공급처가 없었다. 지금은 셰일 원유와 전략비축유, LNG 계약으로 대체 속도가 훨씬 빨라 비슷한 금수의 가격 효과가 더 짧게 끝날 수 있다.",
      en: "In 1973 world oil supply sat largely in OPEC hands and the US had no substitute. Shale oil, strategic reserves, and LNG contracts now replace lost barrels much faster, so a similar embargo could fade sooner.",
    },
    marketReaction: {
      window: { ko: "1973년 10월 ~ 1974년 1월", en: "Oct 1973 – Jan 1974" },
      facts: [
        {
          label: { ko: "원유 게시가격", en: "Posted crude price" },
          value: {
            ko: "배럴당 $2.90 → $11.65 (넉 달 만에 약 4배)",
            en: "$2.90 → $11.65 per barrel (nearly 4× in four months)",
          },
        },
        {
          label: { ko: "석유 금수", en: "Oil embargo" },
          value: {
            ko: "OAPEC이 1973년 10월 19일 시작해 1974년 3월 해제",
            en: "OAPEC began October 19, 1973; lifted in March 1974",
          },
        },
      ],
      sources: [
        {
          name: "Federal Reserve History — Oil Shock of 1973–74",
          url: "https://www.federalreservehistory.org/essays/oil-shock-of-1973-74",
        },
      ],
    },
  },
  {
    id: "falklands-1982",
    era: "cold-war",
    eraLabel: ERAS["cold-war"],
    title: { ko: "포클랜드 전쟁", en: "Falklands War" },
    years: { ko: "1982", en: "1982" },
    startedYear: 1982,
    region: { ko: "남대서양", en: "South Atlantic" },
    tags: ["expeditionary_supply", "surprise_offensive", "chokepoint_blockade"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/e/ef/A_105_mm_light_gun_of_29_Commando_Regiment%2C_Royal_Artillery_sited_under_camouflage_netting_between_Fitzroy_and_Bluff_Cove_in_the_Falkland_Islands%2C_June_1982._FKD170.jpg",
      pageUrl:
        "https://commons.wikimedia.org/wiki/File:A_105_mm_light_gun_of_29_Commando_Regiment,_Royal_Artillery_sited_under_camouflage_netting_between_Fitzroy_and_Bluff_Cove_in_the_Falkland_Islands,_June_1982._FKD170.jpg",
      alt: {
        ko: "1982년 6월 포클랜드 제도에서 위장막 아래에 자리한 영국 해병대 105mm 곡사포",
        en: "A British 105 mm light gun under camouflage netting in the Falklands, June 1982",
      },
      credit: "Royal Marines official photographer (1982)",
      license: "Public domain",
    },
    lesson: {
      ko: "아르헨티나의 기습 상륙 뒤 영국은 약 1만 3천 킬로미터를 건너온 원정 함대의 보급선을 지켜내며 섬을 되찾았고, 부에노스아이레스는 국제 여론과 경제 제재에서 밀렸다.",
      en: "After Argentina's surprise landing, Britain held its supply line across 13,000 km and retook the islands, while Buenos Aires lost on international opinion and economic sanctions.",
    },
    phases: {
      pre: {
        ko: "D-30 · 1982년 3월 아르헨티나 군정이 경제난을 외부로 돌리려 포클랜드 영유권 압박을 키운다. 영국은 함대가 멀어 대응이 늦을 것으로 본다.",
        en: "D-30 · In March 1982 Argentina's junta raised pressure over the Falklands to divert attention from its economy. Britain seemed slow to respond because its fleet was far away.",
      },
      onset: {
        ko: "D-Day · 4월 2일 아르헨티나군이 상륙하고, 4월 5일 영국 원정 함대가 출항한다.",
        en: "D-Day · Argentine troops landed on April 2, and the British task force sailed on April 5.",
      },
      after: {
        ko: "D+30 · 5월 2일 아르헨티나 순양함 벨그라노호가 침몰하고 6월 14일 포트스탠리가 함락된다. 아르헨티나 군정은 무너진다.",
        en: "D+30 · The Argentine cruiser Belgrano sank on May 2, Port Stanley fell on June 14, and the junta collapsed.",
      },
    },
    sharedSignals: [
      {
        ko: "원정군의 보급선이 해상 차단에 취약하다",
        en: "An expeditionary force's supply line is vulnerable to interdiction at sea",
      },
      {
        ko: "국내 정치 위기를 외부 분쟁으로 돌리려는 정권이 기습 상륙을 택한다",
        en: "A regime under domestic pressure chooses a surprise landing to rally support",
      },
    ],
    counterThesis: {
      ko: "포클랜드의 파급은 당사국 금융시장에 머물렀고 영국 주가는 곧 제자리를 찾았다. 지금은 해상 차단이 곧바로 글로벌 해운과 보험, 에너지 가격에 연결된다.",
      en: "The Falklands shock stayed inside the belligerents' markets and British shares recovered quickly. Sea interdiction now feeds straight into global freight, insurance, and energy prices.",
    },
    marketReaction: {
      window: { ko: "1982년 4월 초", en: "Early April 1982" },
      facts: [
        {
          label: { ko: "파운드화", en: "Pound sterling" },
          value: {
            ko: "4월 5일 $1.7680으로 1977년 10월 이후 최저. 영란은행은 발발 뒤 두 영업일간 실효환율 1% 넘게 하락했다고 기록했다",
            en: "$1.7680 on April 5, lowest since October 1977. The Bank of England recorded a fall of more than 1% in effective terms in the first two working days.",
          },
        },
        {
          label: { ko: "금값", en: "Gold" },
          value: {
            ko: "4월 6일 취리히 개장 $344.50(전일 종가 $337.50), 4월 중순 $350 부근까지 상승",
            en: "Zurich opening $344.50 on April 6 (previous close $337.50), rising toward $350 by mid-April",
          },
        },
        {
          label: { ko: "영국 길트 채권", en: "UK gilts" },
          value: {
            ko: "발발 직후 이틀간 장기물이 특히 크게 밀렸다(단기물 낙폭의 2배 규모)",
            en: "Long-dated gilts fell especially sharply in the first two days, twice the drop of short-dated stocks",
          },
        },
      ],
      sources: [
        {
          name: "Bank of England Quarterly Bulletin, 1982 Q2",
          url: "https://www.bankofengland.co.uk/-/media/boe/files/quarterly-bulletin/1982/operation-of-monetary-policy-qb-1982-q2.pdf",
        },
        {
          name: "UPI Archives, 1982-04-06",
          url: "https://www.upi.com/Archives/1982/04/06/Pound-loses-to-dollar-in-Falkland-crisis/8169386917200/",
        },
      ],
    },
  },
  {
    id: "gulf-war-1991",
    era: "modern",
    eraLabel: ERAS.modern,
    title: { ko: "걸프전", en: "Gulf War" },
    years: { ko: "1990–1991", en: "1990–1991" },
    startedYear: 1990,
    region: { ko: "쿠웨이트 · 페르시아만", en: "Kuwait · Persian Gulf" },
    tags: ["troop_buildup", "chokepoint_blockade", "energy_shock", "sanction_export_control", "air_missile_strike"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/f/fd/2-142nd_Field_Artillery_Convoy_duirng_Operation_Desert_Storm.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:2-142nd_Field_Artillery_Convoy_duirng_Operation_Desert_Storm.jpg",
      alt: {
        ko: "사막의 폭풍 작전 중 노을을 등지고 이동하는 미군 자주포 행렬",
        en: "US self-propelled howitzer convoy moving at sunset during Operation Desert Storm",
      },
      credit: "1SG Tony Rice, U.S. Army (1991)",
      license: "Public domain",
    },
    lesson: {
      ko: "이라크의 쿠웨이트 침공 뒤 6개월 동안 유엔 결의와 병력 집결이 이어졌고, 유가는 두 배로 뛰었다가 공습이 시작된 날 30% 가까이 꺾였다.",
      en: "After Iraq invaded Kuwait, UN resolutions and a troop buildup ran for six months; oil doubled and then fell nearly 30% on the day the air campaign began.",
    },
    phases: {
      pre: {
        ko: "D-30 · 1990년 8월 2일 이라크가 쿠웨이트를 침공한다. 유엔 안보리 결의 660과 661이 나오고 다국적군이 사우디아라비아에 모이기 시작한다.",
        en: "D-30 · Iraq invaded Kuwait on August 2, 1990. UN Security Council Resolutions 660 and 661 followed, and coalition forces began massing in Saudi Arabia.",
      },
      onset: {
        ko: "D-Day · 11월 29일 결의 678이 무력 사용을 승인하고, 1991년 1월 17일 공습이 시작된다.",
        en: "D-Day · Resolution 678 authorized force on November 29, and the air campaign began on January 17, 1991.",
      },
      after: {
        ko: "D+30 · 2월 28일 정전. 쿠웨이트 점령은 끝났지만 후세인 정권은 남았고, 이라크 제재는 2003년까지 이어졌다.",
        en: "D+30 · A ceasefire on February 28 ended the occupation of Kuwait but left Saddam Hussein in power; sanctions on Iraq ran until 2003.",
      },
    },
    sharedSignals: [
      {
        ko: "병력 집결과 유엔 결의가 몇 달에 걸쳐 단계적으로 쌓인다",
        en: "Troop buildup and UN resolutions stack up in stages over months",
      },
      {
        ko: "원유 공급 우려가 가격을 밀어 올렸다가 전쟁 개시와 함께 꺾인다",
        en: "Supply fear lifts prices and the start of fighting deflates them",
      },
    ],
    counterThesis: {
      ko: "1990년에는 사우디의 잉여 생산 능력이 컸고 전쟁이 짧게 끝나 유가가 빨리 돌아왔다. 지금은 잉여 생산과 우회 파이프라인 사정이 달라, 집결이 길어질수록 가격의 전쟁 프리미엄이 더 오래 남을 수 있다.",
      en: "Saudi spare capacity was large in 1990 and the war ended quickly, so oil came back fast. Spare capacity and bypass pipelines differ now, so a long buildup could leave a war premium in prices for longer.",
    },
    marketReaction: {
      window: { ko: "1990년 7월 ~ 1991년 1월", en: "July 1990 – January 1991" },
      facts: [
        {
          label: { ko: "브렌트유 월평균", en: "Brent monthly average" },
          value: {
            ko: "7월 $17.17 → 10월 $36.02 (두 배 이상)",
            en: "$17.17 in July → $36.02 in October (more than double)",
          },
        },
        {
          label: { ko: "WTI 현물", en: "WTI spot" },
          value: {
            ko: "1990년 8월 1일 $21.59 → 10월 최고 $41.07",
            en: "$21.59 on August 1, 1990 → peak $41.07 in October",
          },
        },
        {
          label: { ko: "공습 개시 당일", en: "Day the air war began" },
          value: {
            ko: "브렌트유 현물 1991년 1월 16일 $30.28 → 1월 17일 $21.10 (약 30% 하락)",
            en: "Brent spot $30.28 on January 16, 1991 → $21.10 on January 17 (about −30%)",
          },
        },
      ],
      sources: [
        {
          name: "U.S. EIA — Europe Brent Spot Price FOB",
          url: "https://www.eia.gov/dnav/pet/hist/rbrteD.htm",
        },
        {
          name: "EIA — Petroleum Prices and Profits in the 90 Days Following the Invasion of Kuwait (1990)",
          url: "https://digital.library.unt.edu/ark:/67531/metadc1104998/m2/1/high_res_d/6186543.pdf",
        },
        {
          name: "FRB Dallas — Southwest Economy, March/April 1991",
          url: "https://www.dallasfed.org/~/media/documents/research/swe/1991/swe9102a.pdf",
        },
      ],
    },
  },
  {
    id: "kosovo-1999",
    era: "modern",
    eraLabel: ERAS.modern,
    title: { ko: "코소보 전쟁", en: "Kosovo War" },
    years: { ko: "1999", en: "1999" },
    startedYear: 1999,
    region: { ko: "발칸반도", en: "Balkans" },
    tags: ["air_missile_strike", "alliance_tripwire", "sanction_export_control"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/Defense.gov_News_Photo_990513-F-5920L-001.jpg/960px-Defense.gov_News_Photo_990513-F-5920L-001.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Defense.gov_News_Photo_990513-F-5920L-001.jpg",
      alt: {
        ko: "1999년 5월 알바니아 피에르 난민캠프에서 미 해군 수송 헬기에서 구호 물자를 내리는 모습을 지켜보는 어린이들",
        en: "Two refugee children watch relief supplies unload from a US Navy helicopter at Camp Hope near Fier, Albania, May 1999",
      },
      credit: "Senior Airman Michelle Leonard, U.S. Air Force (1999)",
      license: "Public domain",
    },
    lesson: {
      ko: "나토는 78일간의 공습으로 세르비아군을 코소보에서 물러나게 했고, 지상전 없이 끝난 이 전쟁은 공중 압박과 난민 유출이 함께 움직인 사례로 남았다.",
      en: "NATO's 78-day air campaign pushed Serbian forces out of Kosovo; the war ended without a ground invasion, with air pressure and refugee flows moving together.",
    },
    phases: {
      pre: {
        ko: "D-30 · 1999년 2~3월 프랑스 랑부예에서 평화 협상이 결렬되고, 나토가 공습 준비를 마친다.",
        en: "D-30 · Peace talks at Rambouillet, France broke down in February–March 1999, and NATO completed preparations for air strikes.",
      },
      onset: {
        ko: "D-Day · 3월 24일 나토가 공습을 시작한다. 세르비아군이 코소보에서 대규모 추방을 벌인다.",
        en: "D-Day · NATO began air strikes on March 24, and Serbian forces carried out mass expulsions in Kosovo.",
      },
      after: {
        ko: "D+30 · 6월 10일 쿠마노보 협정과 유엔 안보리 결의 1244로 세르비아군이 철수하고 국제 평화군이 들어온다.",
        en: "D+30 · The Kumanovo Agreement and UN Security Council Resolution 1244 on June 10 brought Serbian withdrawal and an international peace force.",
      },
    },
    sharedSignals: [
      {
        ko: "공중전력만으로 지상군을 굴복시키려면 시간이 더 걸린다",
        en: "Air power alone takes longer to force a ground force to yield",
      },
      {
        ko: "동맹의 공습이 난민과 국제 여론을 함께 움직인다",
        en: "Alliance strikes move refugee flows and world opinion together",
      },
    ],
    counterThesis: {
      ko: "코소보는 나토가 주도했고 러시아와 중국의 반대는 있었지만 유엔 안보리 결의로 마무리됐다. 지금은 안보리 거부권이 곧바로 걸려서 같은 방식의 국제 승인이 훨씬 어렵다.",
      en: "NATO led Kosovo; Russia and China objected but a Security Council resolution still closed it. A Council veto now blocks that kind of approval almost at once.",
    },
    marketReaction: {
      window: { ko: "1999년 3월 넷째 주", en: "Fourth week of March 1999" },
      facts: [
        {
          label: { ko: "유가", en: "Crude oil" },
          value: {
            ko: "브렌트유 주간 4.8% 상승해 $14.10. OPEC 감산 기대가 공습보다 크게 작용했다",
            en: "Brent rose 4.8% on the week to $14.10; expected OPEC cuts mattered more than the air war",
          },
        },
        {
          label: { ko: "달러·유로", en: "Dollar vs euro" },
          value: {
            ko: "달러가 엔 대비 120.26엔으로 2.13엔 올랐고, 유로화는 달러 대비 $1.077까지 밀렸다(전날 $1.083)",
            en: "The dollar rose 2.13 yen to 120.26 yen, and the euro slid to $1.077 (from $1.083 the day before)",
          },
        },
        {
          label: { ko: "영국 주식", en: "UK stocks" },
          value: {
            ko: "FTSE 100 주간 0.4% 하락해 6,139.2",
            en: "FTSE 100 fell 0.4% on the week to 6,139.2",
          },
        },
      ],
      sources: [
        {
          name: "Los Angeles Times, 1999-03-27 — Dollar Soars on Kosovo Fears",
          url: "https://www.latimes.com/archives/la-xpm-1999-mar-27-fi-21398-story.html",
        },
        {
          name: "The Independent, 1999-03-28 — London Market: Nato onslaught depresses UK stocks",
          url: "https://www.independent.co.uk/news/business/london-market-nato-onslaught-depresses-uk-stocks-1083484.html",
        },
      ],
    },
  },
  {
    id: "georgia-2008",
    era: "modern",
    eraLabel: ERAS.modern,
    title: { ko: "러시아-조지아 전쟁", en: "Russo-Georgian War" },
    years: { ko: "2008", en: "2008" },
    startedYear: 2008,
    region: { ko: "남코카서스", en: "South Caucasus" },
    tags: ["gray_zone", "surprise_offensive", "energy_shock", "air_missile_strike"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/c/cf/Refugees_from_south_ossetia-alagir.jpg/960px-Refugees_from_south_ossetia-alagir.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Refugees_from_south_ossetia-alagir.jpg",
      alt: {
        ko: "2008년 8월 남오세티아를 떠나 알라기르 난민캠프에 모인 사람들",
        en: "Refugees from South Ossetia at a camp in Alagir, North Ossetia, August 2008",
      },
      credit: "Evstafiev (2008)",
      license: "Public domain",
    },
    lesson: {
      ko: "남오세티아를 둘러싼 5일 전쟁은 러시아가 에너지 통로 국가를 빠르게 제압할 수 있음을 보여줬고, 서방의 대응은 중재와 제재로 그쳤다.",
      en: "The five-day war over South Ossetia showed Russia could seize an energy-transit country quickly, and the Western response stopped at mediation and sanctions talk.",
    },
    phases: {
      pre: {
        ko: "D-30 · 2008년 봄부터 남오세티아와 압하지야에서 충돌이 늘고, 8월 7일 조지아가 남오세티아 수도를 공격한다.",
        en: "D-30 · Clashes rose in South Ossetia and Abkhazia from spring 2008, and on August 7 Georgia struck the South Ossetian capital.",
      },
      onset: {
        ko: "D-Day · 8월 8일 러시아군이 남오세티아에 들어가고 압하지야로도 진격한다.",
        en: "D-Day · Russian troops entered South Ossetia on August 8 and advanced into Abkhazia.",
      },
      after: {
        ko: "D+30 · 8월 12일 러시아가 종전을 선언하고 프랑스 중재로 6개항 합의가 나온다. 8월 26일 러시아가 두 지역 독립을 승인한다.",
        en: "D+30 · Russia declared an end to operations on August 12 and a French-brokered six-point plan followed. On August 26 Russia recognized both regions' independence.",
      },
    },
    sharedSignals: [
      {
        ko: "소규모 국지전이 며칠 만에 기정사실로 굳는다",
        en: "A small local war hardens into a fait accompli within days",
      },
      {
        ko: "에너지 파이프라인이 지나가는 나라가 표적이 된다",
        en: "The country carrying an energy pipeline becomes the target",
      },
    ],
    counterThesis: {
      ko: "당시 원유 시장은 금융위기 직전의 수요 둔화에 더 크게 반응해 전쟁 중에도 유가가 내렸다. 지금은 에너지 인프라 타격이 가격에 더 바로 반영된다.",
      en: "Oil markets then were reacting to pre-crisis demand weakness and fell during the war. Energy-infrastructure strikes now pass into prices more directly.",
    },
    marketReaction: {
      window: { ko: "2008년 8월 11~13일", en: "August 11–13, 2008" },
      facts: [
        {
          label: { ko: "유가", en: "Crude oil" },
          value: {
            ko: "WTI $114.45, 브렌트 $112.67로 하락 마감. 7월 최고 $147.27에서 내려오던 중이었다",
            en: "WTI closed at $114.45 and Brent at $112.67, down from the July record of $147.27",
          },
        },
        {
          label: { ko: "파이프라인", en: "Pipelines" },
          value: {
            ko: "BP가 BTC 송유관(하루 120만 배럴)과 조지아 서부 노선(하루 9만 배럴) 가동을 멈췄다",
            en: "BP shut the 1.2 million b/d Baku–Tbilisi–Ceyhan line and the 90,000 b/d Western Route through Georgia",
          },
        },
        {
          label: { ko: "달러", en: "US dollar" },
          value: {
            ko: "달러가 유로 대비 5개월 반 만의 최고 수준에 가까워졌다",
            en: "The dollar approached a 5½-month high against the euro",
          },
        },
      ],
      sources: [
        {
          name: "BBC News, 2008-08-11 — Oil prices ease despite fighting",
          url: "http://news.bbc.co.uk/2/hi/business/7553461.stm",
        },
        {
          name: "Oil & Gas Journal, 2008-08-12 — Market watch: Oil prices fall despite conflict in Georgia",
          url: "https://www.ogj.com/general-interest/article/17267544/market-watch-oil-prices-fall-despite-conflict-in-georgia",
        },
        {
          name: "City AM, 2008-08-13 — BP closes second pipeline in Georgia as conflict subsides",
          url: "https://www.cityam.com/bp-closes-second-pipeline-in-georgia-as-conflict-subsides/",
        },
      ],
    },
  },
  {
    id: "crimea-2014",
    era: "modern",
    eraLabel: ERAS.modern,
    title: { ko: "크림반도 합병", en: "Annexation of Crimea" },
    years: { ko: "2014", en: "2014" },
    startedYear: 2014,
    region: { ko: "흑해 · 크림반도", en: "Black Sea · Crimea" },
    tags: ["gray_zone", "sanction_export_control", "troop_buildup"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/9/94/2014_Crimean_referendum_ballot.png/960px-2014_Crimean_referendum_ballot.png",
      pageUrl: "https://commons.wikimedia.org/wiki/File:2014_Crimean_referendum_ballot.png",
      alt: {
        ko: "2014년 3월 16일 크림반도 주민투표에 쓰인 투표용지 견본",
        en: "Sample ballot paper for the March 16, 2014 Crimean referendum",
      },
      credit: "Supreme Council of Crimea (2014)",
      license: "Public domain",
    },
    lesson: {
      ko: "표식 없는 군복의 무장 세력이 의회를 장악한 뒤 3주 만에 주민투표와 합병 조약까지 밀어붙였고, 서방은 제재로 답했지만 영토는 돌아오지 않았다.",
      en: "Unmarked armed men took the parliament and within three weeks pushed through a referendum and an annexation treaty; the West answered with sanctions, and the territory did not return.",
    },
    phases: {
      pre: {
        ko: "D-30 · 2014년 2월 키이우에서 야누코비치가 실각하고, 크림반도에서 친러 시위와 무장 세력의 움직임이 시작된다.",
        en: "D-30 · Yanukovych fell in Kyiv in February 2014, and pro-Russian rallies and armed movements began in Crimea.",
      },
      onset: {
        ko: "D-Day · 2월 27일 무장 세력이 크림 의회를 점거한다. 3월 16일 주민투표(공식 발표 찬성 97%)를 거쳐 3월 18일 합병 조약이 맺어진다.",
        en: "D-Day · Armed men seized the Crimean parliament on February 27. After a March 16 referendum (97% for annexation as officially announced), the annexation treaty was signed on March 18.",
      },
      after: {
        ko: "D+30 · 4월부터 돈바스에서 전투가 시작되고, 7월 말레이시아항공 MH17 격추로 제재가 확대된다.",
        en: "D+30 · Fighting began in the Donbas in April, and the downing of Malaysia Airlines flight MH17 in July widened sanctions.",
      },
    },
    sharedSignals: [
      {
        ko: "국경을 넘지 않은 소규모 무장 세력이 짧은 시간에 기정사실을 만든다",
        en: "Small armed groups, without a declared invasion, create a fait accompli in days",
      },
      {
        ko: "주민투표와 법적 절차로 합병을 포장한다",
        en: "A referendum and legal paperwork dress up the annexation",
      },
    ],
    counterThesis: {
      ko: "크림반도는 흑해 함대가 있는 러시아의 핵심 기지였고 반도 전체가 육로로 이어져 지상 통제가 쉬웠다. 다른 회색지대에서는 보급과 주민 구성이 달라 같은 속도로 굳지 않는다.",
      en: "Crimea hosted Russia's Black Sea Fleet and was tied to the mainland by land, making control easy. Elsewhere supplies and local populations differ, so a gray-zone grab does not harden at the same speed.",
    },
    marketReaction: {
      window: { ko: "2014년 3월 초", en: "Early March 2014" },
      facts: [
        {
          label: { ko: "러시아 주식", en: "Russian stocks" },
          value: {
            ko: "3월 3일 모스크바 증시에서 약 340억 파운드어치가 사라지고 주요 지수가 하루 약 11% 하락했다",
            en: "About £34bn was wiped off Moscow-listed shares on March 3, with the main index down roughly 11% in a day",
          },
        },
        {
          label: { ko: "루블화·금리", en: "Ruble and rates" },
          value: {
            ko: "루블화가 달러 대비 사상 최저로 밀리고 러시아 중앙은행이 기준금리를 5.5%에서 7.0%로 올렸다",
            en: "The ruble hit an all-time low against the dollar, and the Bank of Russia raised its key rate from 5.5% to 7.0%",
          },
        },
        {
          label: { ko: "자본 유출", en: "Capital outflow" },
          value: {
            ko: "2014년 1~2월 러시아 자본 유출 350억 달러",
            en: "$35 billion of capital left Russia in January–February 2014",
          },
        },
      ],
      sources: [
        {
          name: "The Guardian, 2014-03-03 — Ukraine crisis sends Russian stock market tumbling",
          url: "https://www.theguardian.com/world/2014/mar/03/ukraine-crisis-russian-stock-market-falls",
        },
        {
          name: "RFE/RL, 2014-03-22 — Crimea Annexation Threatens Already Weakened Russian Economy",
          url: "https://www.rferl.org/a/russia-crimea-annexation-economy-weak/25306162.html",
        },
        {
          name: "The Washington Post, 2014-03-03 — Conflict in Ukraine stirs unrest on markets",
          url: "https://www.washingtonpost.com/business/economy/conflict-in-ukraine-stirs-unrest-on-markets-drives-up-price-of-oil-gold-food/2014/03/03/935a9916-a302-11e3-8466-d34c451760b9_story.html",
        },
      ],
    },
  },
  {
    id: "ukraine-2022",
    era: "modern",
    eraLabel: ERAS.modern,
    title: { ko: "러시아-우크라이나 전쟁", en: "Russia–Ukraine War" },
    years: { ko: "2022–", en: "2022–" },
    startedYear: 2022,
    region: { ko: "우크라이나 · 흑해", en: "Ukraine · Black Sea" },
    tags: [
      "troop_buildup",
      "energy_shock",
      "sanction_export_control",
      "surprise_offensive",
      "alliance_tripwire",
      "air_missile_strike",
      "nuclear_brinkmanship",
    ],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/26/Ukrainian_soldiers_in_mariupol.jpg/960px-Ukrainian_soldiers_in_mariupol.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Ukrainian_soldiers_in_mariupol.jpg",
      alt: {
        ko: "2022년 3월 마리우폴에서 파괴된 차량 옆을 지나는 우크라이나 군인들",
        en: "Ukrainian soldiers walking past wrecked vehicles in Mariupol, March 2022",
      },
      credit: "Mariupol City Council (2022)",
      license: "Public domain",
    },
    lesson: {
      ko: "국경에 수만 명이 모이는 게 몇 달 전부터 보였는데도 침공은 기습처럼 시작됐고, 서방 제재와 에너지 가격 충격이 1년 넘게 이어졌다.",
      en: "The buildup was visible for weeks, yet the invasion landed like a surprise, and Western sanctions and the energy shock lasted more than a year.",
    },
    phases: {
      pre: {
        ko: "D-30 · 2021년 가을부터 국경 양쪽에 러시아군이 대규모로 집결하고, 미국과 영국이 침공 경고를 반복한다.",
        en: "D-30 · From autumn 2021 Russian forces massed in large numbers near the border, and the US and Britain repeated invasion warnings.",
      },
      onset: {
        ko: "D-Day · 2022년 2월 24일 러시아가 북부와 동부, 남부에서 동시에 침공하고 키이우를 노린다.",
        en: "D-Day · On February 24, 2022 Russia attacked from the north, east, and south at once and drove on Kyiv.",
      },
      after: {
        ko: "D+30 · 키이우 공세가 실패하고 전선은 동부와 남부로 굳는다. 서방은 SWIFT 일부 차단과 자산 동결에 나서고, 브렌트유는 3월 8일 $127.98까지 올랐다.",
        en: "D+30 · The Kyiv offensive failed and the front froze in the east and south. The West cut part of SWIFT access and froze assets, while Brent rose to $127.98 on March 8.",
      },
    },
    sharedSignals: [
      {
        ko: "병력 집결이 몇 달간 보이는데도 개전 시점은 예측하기 어렵다",
        en: "A buildup can be visible for months and still leave the timing of attack unclear",
      },
      {
        ko: "에너지와 금융 제재가 전쟁과 동시에 글로벌 가격을 흔든다",
        en: "Energy and financial sanctions shake global prices at the same time as the fighting",
      },
    ],
    counterThesis: {
      ko: "2022년에는 넓은 평원이라 기계화 부대가 빨리 밀고 들어갈 수 있었지만 키이우 공세는 보급선 과부하로 실패했다. 같은 병력 집결이 있어도 지형과 방어 준비에 따라 결과가 갈린다.",
      en: "Open plains let mechanized columns drive deep in 2022, yet the Kyiv push failed as its supply lines overloaded. Even with a similar buildup, terrain and defensive preparation decide the outcome.",
    },
    marketReaction: {
      window: { ko: "2022년 2월 ~ 12월", en: "February – December 2022" },
      facts: [
        {
          label: { ko: "브렌트유(ICE 선물)", en: "Brent crude (ICE futures)" },
          value: {
            ko: "2월 23일 $96.84 → 3월 8일 $127.98 (+32%)",
            en: "$96.84 on February 23 → $127.98 on March 8 (+32%)",
          },
        },
        {
          label: { ko: "유럽 천연가스(TTF)", en: "European gas (TTF)" },
          value: {
            ko: "8월 26일 €339.20/MWh까지 상승해 역대 최고",
            en: "Peaked at €339.20/MWh on August 26, an all-time high",
          },
        },
        {
          label: { ko: "브렌트유(EIA 현물)", en: "Brent crude (EIA spot)" },
          value: {
            ko: "3월 8일 $133.18 → 12월 30일 $82.82로 되돌림",
            en: "$133.18 on March 8 → back to $82.82 by December 30",
          },
        },
      ],
      sources: [
        {
          name: "U.S. EIA — Europe Brent Spot Price FOB",
          url: "https://www.eia.gov/dnav/pet/hist/rbrteD.htm",
        },
        {
          name: "AP via CityNews, 2022-03-08 — Oil climbs, stocks yo-yo as US bans Russian crude imports",
          url: "https://ottawa.citynews.ca/2022/03/08/oil-climbs-stocks-yo-yo-as-us-bans-russian-crude-imports-5136324/",
        },
        {
          name: "Boerenbusiness, 2022-08-31 — European gas price falls, calm does not return",
          url: "https://en.boerenbusiness.nl/artikel/10900368/europese-gasprijs-daalt-rust-keert-niet-terug",
        },
      ],
    },
  },
  {
    id: "red-sea-2023",
    era: "modern",
    eraLabel: ERAS.modern,
    title: { ko: "홍해 위기", en: "Red Sea Crisis" },
    years: { ko: "2023–2024", en: "2023–2024" },
    startedYear: 2023,
    region: { ko: "홍해 · 바브엘만데브 해협", en: "Red Sea · Bab el-Mandeb" },
    tags: ["chokepoint_blockade", "air_missile_strike", "gray_zone", "expeditionary_supply"],
    image: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/USS_Carney_engages_Houthi_missiles.jpg/960px-USS_Carney_engages_Houthi_missiles.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:USS_Carney_engages_Houthi_missiles.jpg",
      alt: {
        ko: "2023년 10월 19일 홍해에서 후티 미사일과 무인기를 요격하는 미 해군 구축함 카니호",
        en: "The US Navy destroyer USS Carney defeating Houthi missiles and drones in the Red Sea, October 19, 2023",
      },
      credit: "MC2 Aaron Lau, U.S. Navy (2023)",
      license: "Public domain",
    },
    lesson: {
      ko: "후티 반군의 드론과 미사일 공격이 상선을 멈추자 컨테이너선들이 수에즈 대신 희망봉으로 돌았고, 미·영의 공습 뒤에도 통항은 바로 돌아오지 않았다.",
      en: "Houthi drone and missile attacks halted merchant ships, container lines rounded the Cape instead of Suez, and traffic did not return even after US and British strikes.",
    },
    phases: {
      pre: {
        ko: "D-30 · 2023년 11월 19일 후티가 차량운반선 갤럭시 리더호를 나포하고, 바브엘만데브 해협에서 상선 공격이 이어진다.",
        en: "D-30 · Houthi forces seized the car carrier Galaxy Leader on November 19, 2023, and attacks on merchant ships in the Bab el-Mandeb followed.",
      },
      onset: {
        ko: "D-Day · 2023년 12월 주요 선사들이 수에즈와 홍해 항로를 멈추고, 12월 18일 미국 주도 '번영의 수호자' 작전이 시작된다.",
        en: "D-Day · Major carriers suspended Suez and Red Sea transits in December 2023, and the US-led Operation Prosperity Guardian began on December 18.",
      },
      after: {
        ko: "D+30 · 2024년 1월 11일 미·영이 후티 거점을 공습했지만 우회는 이어졌다. 2월 수에즈 컨테이너 물동량은 82% 줄었고, 글로벌 운임은 약 120% 올랐다.",
        en: "D+30 · US and British strikes on Houthi targets began January 11, 2024, yet rerouting continued. By February Suez container tonnage was down 82% and global freight rates were up about 120%.",
      },
    },
    sharedSignals: [
      {
        ko: "비대칭 세력이 좁은 해협에서 상선을 겨냥해 통항을 멈춘다",
        en: "An asymmetric force stops traffic by targeting merchant ships in a narrow strait",
      },
      {
        ko: "보험료와 우회 운임이 공급망으로 번진다",
        en: "War-risk premiums and rerouting costs spill into supply chains",
      },
    ],
    counterThesis: {
      ko: "후티는 국가가 아닌 무장 세력이라 항복 선언이나 수도 함락처럼 전쟁을 끝낼 지점이 없다. 그래서 봉쇄가 풀려도 소규모 공격이 이어질 수 있어, 운하가 다시 열리면 끝난 1956년 수에즈와 다르다.",
      en: "The Houthis are an armed group, not a state, so there is no surrender or capital to capture that ends the threat. Small attacks can persist after the blockade eases, unlike Suez in 1956 when reopening the canal closed the episode.",
    },
    marketReaction: {
      window: { ko: "2023년 11월 ~ 2024년 2월", en: "November 2023 – February 2024" },
      facts: [
        {
          label: { ko: "수에즈 통항", en: "Suez transits" },
          value: {
            ko: "2월 첫째 주 컨테이너 톤수 82% 감소, 통항 수 기준 피크 대비 40% 이상 감소",
            en: "Container tonnage through the canal fell 82% by early February; transit counts were down more than 40% from the peak",
          },
        },
        {
          label: { ko: "희망봉 우회", en: "Cape rerouting" },
          value: {
            ko: "2월 18일까지 컨테이너선 621척이 우회. 항해 거리 약 3,500해리, 시간 14일 이상 추가",
            en: "621 container ships rerouted by February 18; about 3,500 nautical miles and 14+ days added",
          },
        },
        {
          label: { ko: "해상 운임", en: "Shipping costs" },
          value: {
            ko: "수에즈 권역 운임 180%, 글로벌 운임 약 120% 상승 (2024년 1월 26일 정점)",
            en: "Shipping costs rose about 180% in the Suez region and 120% globally (peak January 26, 2024)",
          },
        },
      ],
      sources: [
        {
          name: "UNCTAD — Navigating troubled waters (2024-02)",
          url: "https://unctad.org/system/files/official-document/osginf2024d2_en.pdf",
        },
        {
          name: "Federal Reserve Bank of St. Louis — Global Trade Implications of Red Sea Shipping Disruptions (2024-02-15)",
          url: "https://www.stlouisfed.org/on-the-economy/2024/feb/shipping-disruptions-red-sea-ripples-globe",
        },
      ],
    },
  },
];

const ANALOG_BY_ID = new Map(WAR_HISTORY_ANALOGS.map((a) => [a.id, a]));

export function findWarHistoryAnalog(id: string): WarHistoryAnalog | null {
  return ANALOG_BY_ID.get(id) ?? null;
}

/** 매칭 결과가 비었을 때 보여 줄 기본 3건 — 봉쇄·핵 위기·집결을 고루 담는다 */
export const WAR_HISTORY_BROWSE_DEFAULT_IDS = ["cuban-missile-1962", "gulf-war-1991", "red-sea-2023"] as const;

/** 지금 사안 글에서 신호 태그를 뽑는다. 발견 순서는 WAR_HISTORY_SIGNAL_ORDER */
export function extractWarHistorySignalTags(text: string | null | undefined): WarHistorySignalTag[] {
  const source = (text ?? "").trim();
  if (!source) return [];
  return WAR_HISTORY_SIGNAL_ORDER.filter((tag) => WAR_HISTORY_SIGNAL_DEFS[tag].pattern.test(source));
}

export type WarHistoryMatchInput =
  | string
  | null
  | undefined
  | {
      text?: string | null;
      /** 화면의 프리셋 칩처럼 글 대신 바로 고른 태그 */
      tags?: WarHistorySignalTag[] | null;
    };

export type WarHistoryMatch = {
  analog: WarHistoryAnalog;
  score: number;
  matchedTags: WarHistorySignalTag[];
};

export type WarHistoryMatchResult = {
  /** "matched": 글·태그로 뽑음, "browse": 입력이 없어 기본 3건 */
  mode: "matched" | "browse";
  matchedTags: WarHistorySignalTag[];
  top: WarHistoryMatch[];
  /** 두괄식 결론 두 문장 — 화면 맨 위 배너에 쓴다 */
  insight: Bilingual;
};

function uniqueTags(tags: WarHistorySignalTag[]): WarHistorySignalTag[] {
  const set = new Set(tags);
  return WAR_HISTORY_SIGNAL_ORDER.filter((t) => set.has(t));
}

export function matchWarHistoryAnalogs(input?: WarHistoryMatchInput, limit = 3): WarHistoryMatchResult {
  const text = typeof input === "string" ? input : input?.text ?? "";
  const manualTags = typeof input === "object" && input?.tags ? input.tags : [];
  const matchedTags = uniqueTags([...manualTags, ...extractWarHistorySignalTags(text)]);

  const ranked: WarHistoryMatch[] = WAR_HISTORY_ANALOGS.map((analog) => {
    const hits = analog.tags.filter((t) => matchedTags.includes(t));
    return { analog, score: hits.length, matchedTags: hits };
  })
    .filter((m) => m.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      // 같은 점수면 사례의 대표 신호(첫 태그)가 겹치는 쪽을 앞에 둔다
      const aLead = matchedTags.includes(a.analog.tags[0]) ? 1 : 0;
      const bLead = matchedTags.includes(b.analog.tags[0]) ? 1 : 0;
      if (bLead !== aLead) return bLead - aLead;
      // 그래도 같으면 최근 사례 — 지금과 제도·시장 구조가 더 가깝다
      if (b.analog.startedYear !== a.analog.startedYear) return b.analog.startedYear - a.analog.startedYear;
      return a.analog.id.localeCompare(b.analog.id);
    });

  // 신호가 겹치는 사례가 모자라면(예: 핵 위기는 쿠바 한 건) 기본 3건과 최근 순으로 채워 카드 3장을 맞춘다
  const hadHits = ranked.length > 0;
  if (ranked.length < limit) {
    const picked = new Set(ranked.map((m) => m.analog.id));
    const pad: WarHistoryMatch[] = [];
    const push = (id: string) => {
      if (pad.length >= limit - ranked.length || picked.has(id)) return;
      const analog = findWarHistoryAnalog(id);
      if (!analog) return;
      picked.add(id);
      pad.push({ analog, score: 0, matchedTags: [] });
    };
    for (const id of WAR_HISTORY_BROWSE_DEFAULT_IDS) push(id);
    const rest = [...WAR_HISTORY_ANALOGS].sort((a, b) => b.startedYear - a.startedYear);
    for (const analog of rest) push(analog.id);
    ranked.push(...pad);
  }

  const top = ranked.slice(0, limit);

  const mode: WarHistoryMatchResult["mode"] = matchedTags.length > 0 && hadHits ? "matched" : "browse";
  const insight = buildInsight(matchedTags, top, mode);
  return { mode, matchedTags, top, insight };
}

function namesOf(top: WarHistoryMatch[], lang: "ko" | "en"): string {
  return top.map((m) => m.analog.title[lang]).join(lang === "ko" ? ", " : ", ");
}

/** 마지막 글자에 받침이 있으면 「이다」, 없으면 「다」 */
function koreanCopula(phrase: string): string {
  const code = phrase.trim().slice(-1).charCodeAt(0);
  const hasFinal = code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0;
  return hasFinal ? "이다." : "다.";
}

function buildInsight(tags: WarHistorySignalTag[], top: WarHistoryMatch[], mode: "matched" | "browse"): Bilingual {
  const koNames = namesOf(top, "ko");
  const enNames = namesOf(top, "en");
  if (mode === "browse" || tags.length === 0) {
    return {
      ko: `인류 전쟁사에서 자주 되풀이된 전조는 해협 봉쇄, 병력 집결, 에너지 금수, 회색지대 침투다. 그중 지금과 가장 닮은 사례는 ${koNames}${koreanCopula(koNames)}`,
      en: `The warning signs that recur most in war history are chokepoint blockades, troop buildups, energy embargoes and gray-zone grabs. The closest cases to today are ${enNames}.`,
    };
  }
  const primary = tags[0];
  // 앞 문장은 역사에서 반복된 규칙, 뒤 문장은 가장 닮은 사례
  const koLead: Record<WarHistorySignalTag, string> = {
    chokepoint_blockade:
      "해협 봉쇄는 우회 항로와 운임·보험료가 새 수준을 찾을 때까지 길어지고, 통항이 재개돼도 물류비는 몇 달 남는 경우가 많다.",
    troop_buildup:
      "병력 집결은 개전 신호이면서 협상 카드여서, 집결이 철수로 끝나는지, 첫 타격으로 이어지는지가 갈림길이었다.",
    energy_shock:
      "에너지 쇼크는 실물 공급이 얼마나 빨리 대체되는지가 가격을 정했고, 우회로와 재고가 드러나면 꺾이는 경우가 많았다.",
    sanction_export_control:
      "수출 통제는 상대를 굶기려다 우회로와 제3국 중계를 키웠고, 봉쇄망이 촘촘해질수록 협상 문은 좁아졌다.",
    air_missile_strike:
      "공중 타격은 짧고 분명했지만, 지상에서 결론이 나기 전에는 협상이 끝나지 않았다.",
    nuclear_brinkmanship:
      "핵 위기는 우발 발사 여부보다 서로 물러날 출구를 만들었는지가 결과를 갈랐다.",
    alliance_tripwire:
      "동맹 조항은 방어 약속이지만, 위기 때는 확전을 자동으로 부르는 발화선이 되기도 했다.",
    gray_zone:
      "회색지대 침투는 선전포고 없이 기정사실을 쌓아, 반격의 명분과 시점을 상대가 고르게 만들었다.",
    surprise_offensive:
      "기습 개전은 초기 전과보다 보급선과 동맹을 지키는 쪽이 결국 오래 버텼다.",
    expeditionary_supply:
      "원정 작전은 상륙보다 보급선을 지키는 데서 승부가 났다.",
  };
  const enLead: Record<WarHistorySignalTag, string> = {
    chokepoint_blockade:
      "A chokepoint blockade drags on until alternative routes, freight and insurance settle at a new level, and logistics costs stay high for months after traffic resumes.",
    troop_buildup:
      "A troop buildup is both an attack signal and a bargaining chip, and the fork is whether the massing ends in withdrawal or a first strike.",
    energy_shock:
      "An energy shock is settled by how fast replacement supply arrives, and prices often break once bypass routes and inventories are visible.",
    sanction_export_control:
      "Export controls meant to starve a rival breed bypass routes and third-country relays, and a tighter embargo narrows the room to negotiate.",
    air_missile_strike:
      "Air strikes are short and visible, but talks do not end until something is decided on the ground.",
    nuclear_brinkmanship:
      "A nuclear crisis turns less on accidental launch than on whether both sides leave each other a way to step back.",
    alliance_tripwire:
      "An alliance clause is a promise to defend, and in a crisis it can also become a tripwire that pulls escalation along by itself.",
    gray_zone:
      "A gray-zone grab stacks up facts on the ground without a declaration of war, leaving the defender to choose when and on what grounds to respond.",
    surprise_offensive:
      "In a surprise offensive, the side that holds its supply lines and alliances together outlasts the early gains.",
    expeditionary_supply:
      "An expedition is decided less by the landing than by holding the supply line.",
  };
  return {
    ko: `${koLead[primary]} 가장 닮은 사례는 ${koNames}${koreanCopula(koNames)}`,
    en: `${enLead[primary]} The closest cases are ${enNames}.`,
  };
}

/** 1970년 이전 사례에는 시세 수치가 없어야 한다 — 테스트와 화면 문구가 같이 쓴다 */
export function allowsMarketReaction(analog: WarHistoryAnalog): boolean {
  return analog.startedYear >= WAR_HISTORY_MARKET_DATA_FROM && Boolean(analog.marketReaction);
}
