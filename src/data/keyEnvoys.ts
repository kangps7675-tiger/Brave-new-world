/**
 * 비공식 특사 · 핵심 협상 창구(Key Envoys & Backchannels) 공개 검증 시드.
 *
 * 공식 직급표가 아니라, 정상과 맞닿아 협상을 움직이는 특사·협상 대표의 동선과 발언을 모아 보여 준다.
 * 규칙
 *  - 모든 항목에 `공식 직함`과 `실제 협상 역할(공개 보도 기준)`을 나눠 적는다.
 *  - `asOf`(기준일)와 출처 URL(매체명·보도일·원문 링크)을 반드시 붙인다.
 *  - 미확인 소문·음모론·인물 가치판단("친러"·"매파"·"영웅" 같은 말)은 쓰지 않는다.
 *  - 최근 보도는 지어내지 않는다. 매칭이 0건이면 화면이 "최근 수신된 공개 보도 없음"으로 비운다.
 *
 * 이 파일은 사람이 손으로 채운다. 날짜·직함·역할이 바뀌면 asOf와 출처를 함께 고친다.
 */

export type KeyEnvoySide = "us" | "ua" | "ru" | "eu" | "qa" | "tr";

export type KeyEnvoyKind = "unofficial" | "official";

export type KeyEnvoyFront = "ukraine-russia" | "middle-east" | "iran";

export type KeyEnvoySource = {
  /** 출처 귀속에 그대로 적는 매체·기관 이름 */
  outlet: string;
  /** 보도일 또는 기관 페이지 확인일(YYYY-MM-DD) */
  date: string;
  /** 원문 제목(매체가 붙인 제목 그대로) */
  title: string;
  url: string;
};

export type KeyEnvoy = {
  id: string;
  /** 어느 쪽 협상 창구인가 */
  side: KeyEnvoySide;
  /** 비공식 특사인가, 공식 협상 대표인가 */
  kind: KeyEnvoyKind;
  nameKo: string;
  nameEn: string;
  /** 공식 직함. 공식 직함이 없으면 그렇다고 적는다 */
  officialTitleKo: string;
  officialTitleEn: string;
  /** 실제 협상 역할. 공개 보도가 말한 범위만 적는다 */
  negotiationRoleKo: string;
  negotiationRoleEn: string;
  /** 맡은 전선·협상 */
  fronts: readonly KeyEnvoyFront[];
  /** 보도 제목에서 이 사람을 찾는 영·한 이름과 별칭 */
  aliases: readonly string[];
  /** 자료를 확인한 날(YYYY-MM-DD) */
  asOf: string;
  /** 출처 귀속: 매체명·날짜·원문 링크 */
  sources: readonly KeyEnvoySource[];
  /** 공식 직함과 협상 역할이 다른 부분을 독자가 오해하지 않게 남기는 한계 메모 */
  noteKo?: string;
  noteEn?: string;
  /** 조직도(`LEADERS`)에 같은 사람 카드가 있으면 그 id */
  leaderId?: string;
};

export const KEY_ENVOYS_AS_OF = "2026-12-22";

export const KEY_ENVOY_SIDE_LABEL: Record<KeyEnvoySide, { ko: string; en: string }> = {
  us: { ko: "미국", en: "United States" },
  ua: { ko: "우크라이나", en: "Ukraine" },
  ru: { ko: "러시아", en: "Russia" },
  eu: { ko: "유럽·NATO", en: "Europe / NATO" },
  qa: { ko: "카타르", en: "Qatar" },
  tr: { ko: "튀르키예", en: "Türkiye" },
};

export const KEY_ENVOY_KIND_LABEL: Record<KeyEnvoyKind, { ko: string; en: string }> = {
  unofficial: { ko: "비공식 특사", en: "Unofficial envoy" },
  official: { ko: "공식 협상 대표", en: "Official negotiator" },
};

export const KEY_ENVOY_FRONT_LABEL: Record<KeyEnvoyFront, { ko: string; en: string }> = {
  "ukraine-russia": { ko: "우크라이나·러시아", en: "Ukraine-Russia" },
  "middle-east": { ko: "중동·가자", en: "Middle East / Gaza" },
  iran: { ko: "이란", en: "Iran" },
};

export const KEY_ENVOYS: readonly KeyEnvoy[] = [
  {
    id: "witkoff",
    side: "us",
    kind: "official",
    nameKo: "스티브 위트코프",
    nameEn: "Steve Witkoff",
    officialTitleKo: "미국 평화 임무 특사(Special Envoy for Peace Missions)",
    officialTitleEn: "U.S. Special Envoy for Peace Missions",
    negotiationRoleKo:
      "트럼프 대통령을 대신해 우크라이나·러시아 종전 협상을 중재한다. 2026년 11월 아부다비 3자 회담과 12월 벨라루스 접경 포로 교환 현장에 미국 대표로 참석했다.",
    negotiationRoleEn:
      "Mediates Ukraine-Russia ceasefire talks on behalf of President Trump. Attended the November 2026 Abu Dhabi trilateral round and the December 2026 prisoner exchange on the Belarus border as the U.S. representative.",
    fronts: ["ukraine-russia", "middle-east", "iran"],
    aliases: ["위트코프", "스티브 위트코프", "Witkoff", "Steve Witkoff"],
    asOf: "2026-12-16",
    sources: [
      {
        outlet: "BBC News",
        date: "2026-12-16",
        title: "US envoys Kushner and Witkoff attend largest Ukraine-Russia prisoner swap",
        url: "https://www.bbc.co.uk/news/articles/cwdr18prkzj2o",
      },
      {
        outlet: "Reuters",
        date: "2026-09-04",
        title: "Witkoff, Kushner heading abroad to discuss Ukraine peace, Trump says",
        url: "https://www.reuters.com/5f374b32b07b/world/europe/trump-says-witkoff-kushner-heading-russia-ukraine-present-peace-proposal-2026-09-04/",
      },
      {
        outlet: "CNBC",
        date: "2026-01-21",
        title: "U.S. Special Envoy for Peace Missions Steve Witkoff speaks with CNBC's Sara Eisen in Davos",
        url: "https://www.cnbc.com/2026/01/21/cnbc-transcript-us-special-envoy-for-peace-missions-steve-witkoff-speaks-with-cnbcs-sara-eisen-in-davos-switzerland-today.html",
      },
    ],
  },
  {
    id: "kushner",
    side: "us",
    kind: "unofficial",
    nameKo: "재러드 쿠슈너",
    nameEn: "Jared Kushner",
    officialTitleKo: "공식 정부 직함 없음(민간인, 트럼프 대통령의 사위)",
    officialTitleEn: "No official government title (private citizen; son-in-law of President Trump)",
    negotiationRoleKo:
      "트럼프 대통령이 2026년 2월 '평화 특사(envoy of peace)'로 부른 뒤 위트코프와 함께 우크라이나·러시아와 가자·이란 협상을 중재한다. 공식 정부 직함은 없다.",
    negotiationRoleEn:
      "Works with Witkoff on Ukraine-Russia, Gaza and Iran talks after President Trump called him an 'envoy of peace' in February 2026. He holds no official government title.",
    fronts: ["ukraine-russia", "middle-east", "iran"],
    aliases: ["쿠슈너", "재러드 쿠슈너", "Kushner", "Jared Kushner"],
    asOf: "2026-12-16",
    sources: [
      {
        outlet: "BBC News",
        date: "2026-12-16",
        title: "US envoys Kushner and Witkoff attend largest Ukraine-Russia prisoner swap",
        url: "https://www.bbc.co.uk/news/articles/cwdr18prkzj2o",
      },
      {
        outlet: "CNN Politics",
        date: "2026-02-18",
        title: "Analysis: Inside the world of Trump's unorthodox diplomatic duo",
        url: "https://www.cnn.com/2026/02/18/politics/witkoff-kushner-iran-ukraine-geneva-analysis",
      },
      {
        outlet: "Just The News",
        date: "2026-02-19",
        title: "Trump names Kushner as 'envoy of peace'",
        url: "https://justthenews.com/politics-policy/trump-names-kushner-envoy-peace",
      },
      {
        outlet: "AP News",
        date: "2026-12-02",
        title: "Kushner strikes an upbeat tone on Russia-Ukraine talks after rare Senate briefing",
        url: "https://apnews.com/article/kushner-witkoff-russia-ukraine-war-talks-aa7684a961364bdc64522beede7dcbb6",
      },
    ],
    noteKo: "2026년 2월 19일 트럼프 대통령이 '평화 특사'로 지목했고, CNN은 그에게 공식 정부 역할이 없다고 보도했다.",
    noteEn: "On 19 February 2026 President Trump called Kushner an 'envoy of peace'; CNN reported that he has no official government role.",
  },
  {
    id: "umerov",
    side: "ua",
    kind: "official",
    nameKo: "루스템 우메로프",
    nameEn: "Rustem Umerov",
    officialTitleKo: "우크라이나 대외정보국(SZRU) 국장 · 우크라이나 협상 대표단 단장",
    officialTitleEn: "Head of the Foreign Intelligence Service of Ukraine; Head of Ukraine's delegation for negotiations",
    negotiationRoleKo:
      "우크라이나 협상 대표단을 이끌며 미국·러시아 3자 회담과 우크라이나·미국·E8 협의를 주재한다. 2026년 11월 아부다비 3자 회담과 12월 영상회의를 이끌었다.",
    negotiationRoleEn:
      "Leads Ukraine's delegation in the U.S.-mediated trilateral talks with Russia and in the Ukraine-US-E8 coordination calls. Led the delegation at the November 2026 Abu Dhabi round and the December video conference.",
    fronts: ["ukraine-russia"],
    aliases: ["우메로프", "우메로우", "루스템 우메로프", "루스템 우메로우", "Umerov", "Umierov", "Rustem Umerov", "Rustem Umierov"],
    asOf: "2026-12-09",
    sources: [
      {
        outlet: "Kyiv Post",
        date: "2026-12-09",
        title: "Ukraine, US, EU Partners Settle Joint Position for Peace Talks",
        url: "https://www.kyivpost.com/post/92521",
      },
      {
        outlet: "Ukrainska Pravda",
        date: "2026-12-09",
        title: "Ukraine's foreign intelligence head: Ukraine aligns negotiating positions with European partners",
        url: "https://www.pravda.com.ua/eng/news/2026/12/09/8066964/",
      },
      {
        outlet: "우크라이나 대외정보국(SZRU)",
        date: "2026-12-22",
        title: "Leadership of the Foreign Intelligence Service of Ukraine",
        url: "https://fisu.gov.ua/en/about/the-%20leadership-of-the-foreign-intelligence-service-of-ukraine",
      },
    ],
  },
  {
    id: "budanov",
    side: "ua",
    kind: "official",
    nameKo: "키릴로 부다노프",
    nameEn: "Kyrylo Budanov",
    officialTitleKo: "우크라이나 대통령실 비서실장",
    officialTitleEn: "Head of the Office of the President of Ukraine",
    negotiationRoleKo:
      "우크라이나 협상 대표단의 일원으로 2026년 11월 아부다비 3자 회담과 12월 16일 벨라루스 접경 회담에 참석했다. 회담 뒤 포로 교환과 휴전 위반 대응 메커니즘을 설명했다.",
    negotiationRoleEn:
      "Member of Ukraine's negotiating team. Attended the November 2026 Abu Dhabi trilateral round and the 16 December 2026 talks on the Belarus border, and later described the prisoner exchange and ceasefire-violation response mechanism.",
    fronts: ["ukraine-russia"],
    aliases: ["부다노프", "부다노우", "키릴로 부다노프", "키릴로 부다노우", "Budanov", "Kyrylo Budanov"],
    asOf: "2026-12-16",
    sources: [
      {
        outlet: "Ukrinform",
        date: "2026-12-16",
        title: "Делегації України, США і Росії обговорили механізми реагування на порушення перемир'я - Буданов",
        url: "https://www.ukrinform.ua/rubric-polytics/4196038-delegacii-ukraini-ssa-i-rosii-obgovorili-mehanizmi-reaguvanna-na-porusenna-peremira-budanov.html",
      },
      {
        outlet: "Ukrainska Pravda",
        date: "2026-01-22",
        title: "Zelenskyy names Ukrainian delegates for Ukraine-US-Russia meeting in UAE",
        url: "https://www.pravda.com.ua/eng/news/2026/01/22/8017416/",
      },
      {
        outlet: "BBC News",
        date: "2026-12-16",
        title: "US envoys Kushner and Witkoff attend largest Ukraine-Russia prisoner swap",
        url: "https://www.bbc.co.uk/news/articles/cwdr18prkzj2o",
      },
    ],
  },
  {
    id: "kyslytsia",
    side: "ua",
    kind: "official",
    nameKo: "세르히 키슬리차",
    nameEn: "Serhii Kyslytsia",
    officialTitleKo: "우크라이나 대통령실 제1부비서실장",
    officialTitleEn: "First Deputy Head of the Office of the President of Ukraine",
    negotiationRoleKo:
      "우크라이나 협상 대표단의 일원으로 2026년 1월·11월 아부다비 회담과 12월 16일 벨라루스 접경 회담에 참석했다.",
    negotiationRoleEn:
      "Member of Ukraine's negotiating team. Attended the January and November 2026 Abu Dhabi rounds and the 16 December 2026 talks on the Belarus border.",
    fronts: ["ukraine-russia"],
    aliases: ["키슬리차", "키슬리치아", "세르히 키슬리차", "세르게이 키슬리차", "Kyslytsia", "Kyslytsya", "Serhii Kyslytsia", "Serhiy Kyslytsia"],
    asOf: "2026-12-16",
    sources: [
      {
        outlet: "Ukrinform",
        date: "2026-12-16",
        title: "Делегації України, США і Росії обговорили механізми реагування на порушення перемир'я - Буданов",
        url: "https://www.ukrinform.ua/rubric-polytics/4196038-delegacii-ukraini-ssa-i-rosii-obgovorili-mehanizmi-reaguvanna-na-porusenna-peremira-budanov.html",
      },
      {
        outlet: "Ukrainska Pravda",
        date: "2026-01-22",
        title: "Zelenskyy names Ukrainian delegates for Ukraine-US-Russia meeting in UAE",
        url: "https://www.pravda.com.ua/eng/news/2026/01/22/8017416/",
      },
      {
        outlet: "Censor.NET",
        date: "2026-12-18",
        title: "Zelenskyy proposes continuing trilateral talks after the holidays",
        url: "https://censor.net/en/news/4039442/ukraine-proposes-to-hold-new-round-of-trilateral-talks-in-abu-dhabi-after-holidays-zelenskyy",
      },
    ],
  },
  {
    id: "arakhamia",
    side: "ua",
    kind: "official",
    nameKo: "다비드 아라하미아",
    nameEn: "Davyd Arakhamia",
    officialTitleKo: "우크라이나 최고라다 인민의원 · '인민의 종' 교섭단체 대표",
    officialTitleEn: "People's Deputy of Ukraine; head of the Servant of the People faction in the Verkhovna Rada",
    negotiationRoleKo:
      "우크라이나 협상 대표단의 일원으로 2022년 회담부터 참여했고, 2026년 11월 아부다비 3자 회담과 12월 16일 벨라루스 접경 회담에 참석했다. 회담 뒤 12월 말까지 약 700명 추가 교환에 예비 합의했다고 밝혔다.",
    negotiationRoleEn:
      "Member of Ukraine's negotiating team since the 2022 talks. Attended the November 2026 Abu Dhabi round and the 16 December 2026 Belarus border talks, and said about 700 more people were preliminarily agreed to be exchanged by the end of December.",
    fronts: ["ukraine-russia"],
    aliases: ["아라하미아", "아라하미야", "다비드 아라하미아", "다비드 아라하미야", "Arakhamia", "Arakhamiia", "Arahamia", "Davyd Arakhamia", "David Arakhamia"],
    asOf: "2026-12-16",
    sources: [
      {
        outlet: "BBC News",
        date: "2026-12-16",
        title: "US envoys Kushner and Witkoff attend largest Ukraine-Russia prisoner swap",
        url: "https://www.bbc.co.uk/news/articles/cwdr18prkzj2o",
      },
      {
        outlet: "Kyiv Independent",
        date: "2026-11-06",
        title: "Umerov to lead Ukraine delegation in Abu Dhabi peace talks despite media confusion, top official confirms",
        url: "https://kyivindependent.com/umerov-to-lead-ukraine-delegation-in-abu-dhabi-peace-talks-despite-media-confusion-top-official-confirms/",
      },
      {
        outlet: "Censor.NET",
        date: "2026-12-18",
        title: "Zelenskyy proposes continuing trilateral talks after the holidays",
        url: "https://censor.net/en/news/4039442/ukraine-proposes-to-hold-new-round-of-trilateral-talks-in-abu-dhabi-after-holidays-zelenskyy",
      },
    ],
  },
  {
    id: "medinsky",
    side: "ru",
    kind: "official",
    nameKo: "블라디미르 메딘스키",
    nameEn: "Vladimir Medinsky",
    officialTitleKo: "러시아 대통령 보좌관",
    officialTitleEn: "Aide to the President of the Russian Federation",
    negotiationRoleKo:
      "러시아 협상 대표단을 이끌며 2026년 11월 아부다비 미국·우크라이나·러시아 3자 회담에 참석했다. 2022년부터 러시아 협상단을 이끌었다고 보도됐다.",
    negotiationRoleEn:
      "Heads the Russian delegation. Led it at the November 2026 U.S.-Ukraine-Russia trilateral round in Abu Dhabi and has headed Russian negotiators since 2022, according to reporting.",
    fronts: ["ukraine-russia"],
    aliases: ["메딘스키", "블라디미르 메딘스키", "Medinsky", "Vladimir Medinsky"],
    asOf: "2026-12-21",
    sources: [
      {
        outlet: "Meduza",
        date: "2026-11-11",
        title: "Who represented Russia at the Abu Dhabi peace talks?",
        url: "https://meduza.io/en/feature/2026/11/11/who-represented-russia-at-the-abu-dhabi-peace-talks-meet-the-fsb-officers-military-officials-and-diplomats-in-moscow-s-delegation",
      },
      {
        outlet: "TASS",
        date: "2026-12-21",
        title: "Still no date or venue set for new round of trilateral talks on Ukraine - diplomat",
        url: "https://tass.com/politics/2238751",
      },
      {
        outlet: "Interfax-Ukraine",
        date: "2026-11-03",
        title: "Russia to send Medinsky to trilateral talks in Abu Dhabi",
        url: "https://en.interfax.com.ua/news/general/1230478.html",
      },
    ],
  },
  {
    id: "dmitriev",
    side: "ru",
    kind: "official",
    nameKo: "키릴 드미트리예프",
    nameEn: "Kirill Dmitriev",
    officialTitleKo: "러시아 대통령 특별대표(투자·경제협력) · 러시아직접투자펀드(RDIF) 대표",
    officialTitleEn:
      "Russian Presidential Special Representative for Investment and Economic Cooperation with Foreign Countries; CEO of the Russian Direct Investment Fund (RDIF)",
    negotiationRoleKo:
      "미국 측 위트코프·쿠슈너와 상시 연락하며 우크라이나 종전 협상과 경제 협력을 논의한다. 2026년 9월 뉴욕 회동은 CNN이 소식통을 인용해 보도했고, 12월 18일에도 상시 연락 중이라고 말했다.",
    negotiationRoleEn:
      "In regular contact with U.S. envoys Witkoff and Kushner on Ukraine settlement talks and economic cooperation. CNN reported, citing sources, a New York meeting in September 2026; on 18 December 2026 he said contacts were continuing.",
    fronts: ["ukraine-russia"],
    aliases: ["드미트리예프", "키릴 드미트리예프", "Dmitriev", "Kirill Dmitriev"],
    asOf: "2026-12-18",
    sources: [
      {
        outlet: "Interfax",
        date: "2026-12-18",
        title: "Дмитриев заявил о постоянных контактах Москвы с Уиткоффом и Кушнером",
        url: "https://www.interfax.ru/russia/1137495",
      },
      {
        outlet: "TASS",
        date: "2026-10-27",
        title: "Russian envoy says US increasingly recognizes importance of cooperation with Moscow",
        url: "https://tass.com/politics/2208421",
      },
      {
        outlet: "Reuters (Investing.com)",
        date: "2026-09-23",
        title: "Russian envoy Dmitriev is heading to US for talks with Trump administration, sources say",
        url: "https://www.investing.com/news/world-news/russian-envoy-dmitriev-is-heading-to-us-for-talks-with-trump-administration-sources-say-4913881",
      },
      {
        outlet: "Kyiv Post",
        date: "2026-09-25",
        title: "Witkoff, Kushner Meet Putin Envoy Dmitriev in New York",
        url: "https://www.kyivpost.com/post/85432",
      },
    ],
    noteKo:
      "공식 직함은 투자·경제협력 특별대표다. 우크라이나 종전 협상의 러시아 측 접촉 창구라는 설명과 2026년 9월 뉴욕 회동은 공개 보도 기준이며, 회동은 CNN이 소식통을 인용해 보도하고 양측의 공식 확인은 없었다.",
    noteEn:
      "His official title covers investment and economic cooperation. His role as Russia's contact channel on Ukraine settlement talks and the September 2026 New York meeting rest on public reporting; CNN cited sources for the meeting and neither side officially confirmed it.",
  },
  {
    id: "van-leeuwen",
    side: "eu",
    kind: "official",
    nameKo: "제프리 판레이우언",
    nameEn: "Geoffrey van Leeuwen",
    officialTitleKo: "NATO 사무총장실 실장",
    officialTitleEn: "Chief of Staff and Director of the Office of the NATO Secretary General",
    negotiationRoleKo:
      "2026년 11월 아부다비 3자 회담에 NATO 대표로 참석했다. NATO는 공식 협상 당사자가 아니며, 동맹 관련 쟁점을 듣고 보고하는 역할이라고 보도됐다.",
    negotiationRoleEn:
      "Represented NATO at the November 2026 Abu Dhabi trilateral round. NATO is not a formal party to the talks; reporting described his role as observing and reporting back on alliance-related issues.",
    fronts: ["ukraine-russia"],
    aliases: ["판레이우언", "판 레이우언", "제프리 판레이우언", "헤오프레이 판레이우언", "van Leeuwen", "Leeuwen", "Geoffrey van Leeuwen"],
    asOf: "2026-11-09",
    sources: [
      {
        outlet: "Politico Europe",
        date: "2026-11-09",
        title: "Who's who for Europe at the Ukraine talks in Abu Dhabi",
        url: "https://www.politico.eu/article/whos-who-europe-ukraine-talks-abu-dhabi-russia-war/",
      },
      {
        outlet: "Interfax-Ukraine",
        date: "2026-11-09",
        title: "NATO's van Leeuwen to attend Abu Dhabi talks - sources",
        url: "https://en.interfax.com.ua/news/general/1233456.html",
      },
      {
        outlet: "NATO",
        date: "2026-12-22",
        title: "Chief of Staff and Director - Office of the Secretary General | NATO Biography",
        url: "https://www.nato.int/en/about-us/organization/who-we-are/international-staff/chief-of-staff-and-director-office-of-the-secretary-general",
      },
    ],
  },
  {
    id: "al-thani",
    side: "qa",
    kind: "official",
    nameKo: "무함마드 빈 압둘라흐만 알타니",
    nameEn: "Mohammed bin Abdulrahman Al Thani",
    officialTitleKo: "카타르 총리 · 외교장관",
    officialTitleEn: "Prime Minister and Minister of Foreign Affairs of Qatar",
    negotiationRoleKo:
      "가자 휴전 중재와 미국·이란 사이의 중재를 맡는다. 2026년 6월 카타르 외교부는 이집트 외교장관과의 회담에서 미국·이란 중재 노력과 가자 정세를 논의했다고 밝혔고, 같은 달 카이로 회담에서는 가자 휴전 2단계 이행 방안을 다뤘다.",
    negotiationRoleEn:
      "Qatar's mediator on the Gaza ceasefire and between the United States and Iran. In June 2026 Qatar's Foreign Ministry said talks with Egypt's foreign minister covered mediation between the U.S. and Iran and Gaza, and Cairo talks the same month addressed implementing phase two of the Gaza ceasefire.",
    fronts: ["middle-east", "iran"],
    aliases: ["무함마드 빈 압둘라흐만", "무함마드 알타니", "알타니 총리", "카타르 총리", "Mohammed bin Abdulrahman", "Sheikh Mohammed bin Abdulrahman", "Mohammed bin Abdulrahman Al Thani"],
    asOf: "2026-06-08",
    sources: [
      {
        outlet: "카타르 외교부",
        date: "2026-06-07",
        title: "Prime Minister and Minister of Foreign Affairs Meets Egypt's Foreign Minister",
        url: "https://mofa.gov.qa/en/qatar/latest-articles/latest-news/details/2026/06/07/prime-minister-and-minister-of-foreign-affairs-meets-egypt's-foreign-minister",
      },
      {
        outlet: "Anadolu Agency",
        date: "2026-06-08",
        title: "Turkish intelligence chief attends Gaza ceasefire talks in Cairo",
        url: "https://www.aa.com.tr/en/turkiye/turkish-intelligence-chief-attends-gaza-ceasefire-talks-in-cairo/3960728",
      },
      {
        outlet: "카타르 외교부",
        date: "2026-04-18",
        title: "Prime Minister and Minister of Foreign Affairs Participates in Ministerial Committee Meeting on Gaza",
        url: "https://mofa.gov.qa/en/qatar/latest-articles/latest-news/details/2026/04/18/prime-minister-and-minister-of-foreign-affairs-participates-in-ministerial-committee-meeting-on-gaza",
      },
    ],
  },
  {
    id: "fidan",
    side: "tr",
    kind: "official",
    nameKo: "하칸 피단",
    nameEn: "Hakan Fidan",
    officialTitleKo: "튀르키예 외교장관",
    officialTitleEn: "Minister of Foreign Affairs of Türkiye",
    negotiationRoleKo:
      "가자 휴전 협상의 중재국인 튀르키예를 대표하며 가자 '평화위원회(Board of Peace)' 집행이사회 위원을 맡았다. 2026년 8월 이집트 정보수장과의 회담에서 가자 휴전 이행과 미국·이란 긴장 완화를 다룰 예정이라고 보도됐다.",
    negotiationRoleEn:
      "Represents Türkiye, one of the Gaza ceasefire mediators, and sits on the executive board of the Gaza Board of Peace. In August 2026 he met Egypt's intelligence chief; Daily Sabah reported the agenda included Gaza ceasefire implementation and de-escalation between the United States and Iran.",
    fronts: ["middle-east", "iran"],
    aliases: ["피단", "하칸 피단", "Fidan", "Hakan Fidan"],
    asOf: "2026-08-13",
    sources: [
      {
        outlet: "The Hill",
        date: "2026-01-16",
        title: "Gaza 'Board of Peace' announced: Witkoff, Kushner among members",
        url: "https://thehill.com/policy/international/5693615-gaza-board-of-peace-members/",
      },
      {
        outlet: "Anadolu Agency",
        date: "2026-02-19",
        title: "US peace envoy praises Türkiye, Qatar, Egypt as key mediators in Gaza peace push",
        url: "https://www.aa.com.tr/en/world/us-peace-envoy-praises-turkiye-qatar-egypt-as-key-mediators-in-gaza-peace-push/3835064",
      },
      {
        outlet: "Daily Sabah",
        date: "2026-08-13",
        title: "FM Fidan meets Arab League chief, Egypt intel head in el-Alamein",
        url: "https://www.dailysabah.com/politics/diplomacy/fm-fidan-meets-arab-league-chief-egypt-intel-head-in-el-alamein",
      },
    ],
    leaderId: "fidan",
  },
];

/** id로 찾는다. 없으면 null */
export function keyEnvoyById(id: string): KeyEnvoy | null {
  return KEY_ENVOYS.find((row) => row.id === id) ?? null;
}

export function keyEnvoyName(envoy: KeyEnvoy, lang: "ko" | "en"): string {
  return lang === "ko" ? envoy.nameKo : envoy.nameEn;
}
