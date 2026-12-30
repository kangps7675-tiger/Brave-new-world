/**
 * 경제 뉴스 장르 (geo-trader Intel 시트 카테고리).
 * @see feedCatalog SHARED_ECONOMY · BottomIntelStack EconomyGenreChipBar
 */

import type { LabelLanguage } from "@/lib/layerPrefs";

export type EconomyNewsGenre =
  | "macro"
  | "infra"
  | "energy"
  | "shipping"
  | "chips"
  | "tech"
  | "auto"
  | "markets";

export type EconomyGenreFilter = EconomyNewsGenre | "all";

/** 칩 UI 순서 — 선물·매크로 투자자 페르소나 (energy/shipping/macro 앞) */
export const ECONOMY_GENRE_ORDER: EconomyNewsGenre[] = [
  "energy",
  "macro",
  "shipping",
  "markets",
  "infra",
  "chips",
  "auto",
  "tech",
];

const GENRE_LABELS: Record<LabelLanguage, Record<EconomyNewsGenre, string>> = {
  ko: {
    tech: "AI·빅테크",
    chips: "반도체",
    auto: "전기차·모빌리티",
    energy: "에너지·메이저",
    shipping: "물류·해운",
    infra: "인프라·광물",
    macro: "거시·정책",
    markets: "시장·와이어",
  },
  en: {
    tech: "AI · Big Tech",
    chips: "Semiconductors",
    auto: "EV · Mobility",
    energy: "Energy majors",
    shipping: "Shipping · Logistics",
    infra: "Infra · Minerals",
    macro: "Macro · Policy",
    markets: "Markets · Wires",
  },
};

const GENRE_HINTS: Record<LabelLanguage, Record<EconomyNewsGenre, string>> = {
  ko: {
    tech: "Apple · Microsoft · Google · Amazon · Meta · OpenAI",
    chips: "Nvidia · TSMC · ASML · Samsung · SK hynix · Intel",
    auto: "Tesla · BYD · Toyota · Hyundai · CATL · 배터리",
    energy: "Exxon · Shell · Aramco · OPEC · Brent · WTI · LNG · 가스",
    shipping: "Maersk · COSCO · 운임 · 호르무즈 · 수에즈 · 말라카 · 홍해",
    infra: "희토류 · 해저케이블 · 데이터센터 · FDI",
    macro: "연준 · ECB · 관세 · 제재 · IMF · 미중 · 지경학",
    markets: "Reuters · WSJ · CNBC · FT · 원자재·에너지 자산",
  },
  en: {
    tech: "Apple · Microsoft · Google · Amazon · Meta · OpenAI",
    chips: "Nvidia · TSMC · ASML · Samsung · SK hynix · Intel",
    auto: "Tesla · BYD · Toyota · Hyundai · CATL · batteries",
    energy: "Exxon · Shell · Aramco · OPEC · Brent · WTI · LNG · gas",
    shipping: "Maersk · COSCO · freight · Hormuz · Suez · Malacca · Red Sea",
    infra: "Rare earths · subsea cables · data centers · FDI · China industry",
    macro: "Fed · ECB · tariffs · sanctions · IMF · US–China · geoeconomics",
    markets: "Reuters · WSJ · CNBC · FT · commodity · energy assets",
  },
};

/**
 * 연예·스포츠 등 소프트 노이즈 — 경제 카테고리 목록에서 배제.
 * (속보 FLASH_SOFT_EXCLUDE_RE와 별도: 카테고리 피드용, 휴먼스토리까지는 넓히지 않음)
 */
export const ECONOMY_SOFT_NOISE_RE =
  /\b(?:sport(?:s)?|football|soccer|basketball|baseball|tennis|cricket|golf|rugby|hockey|athletics?|olympi(?:c|cs|ad)|fifa|uefa|premier\s?league|champions\s?league|super\s?bowl|\bnba\b|\bnfl\b|\bnhl\b|\bmlb\b|formula\s?1|\bf1\b|grand\s?prix|world\s?cup|match\s?(?:day|report)|stadium|athlete|coach|tournament|playoffs?|box\s?office|celebrity|grammy|oscar|\bemmy|eurovision|fashion\s?week|reality\s?tv|carols?|choirs?|orchestras?|symphon(?:y|ies)|opera|nudify|sex\s?(?:chatbots?|apps?)|porn\w*|food\s?banks?|foodbank\w*)\b|스포츠|축구|야구|농구|테니스|올림픽|월드컵|프리미어리그|연예|아이돌|예능|영화제|박스오피스/i;

/**
 * 회사 일상 공고·거래 — 주총·채권자 회의·창고 임대·클라우드 고객 보도자료, 중앙은행 목록·통계 페이지
 * (2026-12-23 12·13차 점검). 아래 대형·초대형 기업 이름이 붙으면 거르지 않는다(필성 님: 「그 기준에껀 빼지마셈」).
 */
const ECONOMY_CORPORATE_ROUTINE_RE =
  /\b(?:(?:extraordinary|annual)\s(?:gms|general\s(?:meeting|assembly)|shareholders'?\s?meeting)|egm|agm|meetings? of creditors|creditors'?\s?meetings?|contributories|(?:its|their) own landlord|warehouse (?:deal|purchase|lease))\b|주주총회|решения банка россии в отношении|обеспечение по операциям|^\s*инсайдерская информация|памятн[а-яё]* (?:и инвестиционн[а-яё]* )?монет|\bxbrl\b|pl_symbols|таксономи[а-яё]*|инвестиционн[а-яё]* монет|распространени[а-яё]* монет/i;

/**
 * 섹터별 대형·초대형 기업 — 필성 님이 트레이더 판에 넣은 8개 섹터의 대표 기업(2026-12-23:
 * 「그 기준 기업들 ㅇㅇ 대형 및 초대형, 빅테크 같은 곳들 넣어줘」). 이 이름이 붙은 기사는 그 섹터로 잡고,
 * 회사 일상 공고 규칙으로 거르지 않는다.
 */
export const MAJOR_COMPANIES: Record<Exclude<EconomyNewsGenre, "macro">, string[]> = {
  tech: [
    "apple", "microsoft", "alphabet", "google", "amazon", "meta platforms", "meta", "openai", "anthropic", "xai",
    "oracle", "salesforce", "adobe", "ibm", "netflix", "broadcom", "sap", "tencent", "alibaba", "baidu",
    "bytedance", "tiktok", "xiaomi", "huawei", "sony", "naver", "kakao", "softbank",
  ],
  chips: [
    "nvidia", "tsmc", "asml", "samsung electronics", "samsung", "sk hynix", "hynix", "intel", "amd", "qualcomm",
    "micron", "arm holdings", "applied materials", "lam research", "kla", "tokyo electron", "smic", "mediatek",
    "texas instruments", "infineon", "stmicroelectronics", "nxp",
  ],
  auto: [
    "tesla", "byd", "toyota", "hyundai", "kia", "volkswagen", "bmw", "mercedes-benz", "mercedes", "general motors",
    "ford", "stellantis", "honda", "nissan", "geely", "nio", "xpeng", "li auto", "rivian", "catl",
    "lg energy solution", "panasonic", "samsung sdi", "sk on",
  ],
  energy: [
    "exxon", "exxonmobil", "chevron", "shell", "bp", "totalenergies", "aramco", "adnoc", "equinor", "conocophillips",
    "petrobras", "gazprom", "rosneft", "lukoil", "novatek", "qatarenergy", "sinopec", "petrochina", "cnooc", "eni",
    "occidental", "kmg", "kazmunaygas",
  ],
  shipping: [
    "maersk", "cosco", "msc", "cma cgm", "hapag-lloyd", "evergreen", "yang ming", "ocean network express", "hmm",
    "zim", "fedex", "ups", "dhl", "dp world", "kuehne",
  ],
  infra: [
    "bhp", "rio tinto", "vale", "glencore", "anglo american", "freeport", "albemarle", "sqm", "lynas",
    "mp materials", "zijin", "northern rare earth", "posco", "nippon steel",
  ],
  markets: [
    "jpmorgan", "goldman sachs", "morgan stanley", "blackrock", "berkshire", "citigroup", "citibank", "citi", "bank of america",
    "standard chartered",
    "hsbc", "ubs", "nomura",
  ],
};

function companyRe(names: string[]): RegExp {
  const parts = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "[\\s-]?"));
  return new RegExp(`\\b(?:${parts.join("|")})\\b`, "i");
}
const MAJOR_COMPANY_RE_BY_GENRE = Object.fromEntries(
  Object.entries(MAJOR_COMPANIES).map(([g, names]) => [g, companyRe(names)]),
) as Record<Exclude<EconomyNewsGenre, "macro">, RegExp>;
const MAJOR_COMPANY_RE = companyRe(Object.values(MAJOR_COMPANIES).flat());

/** 시장·와이어를 뺀 7개 섹터 가운데 하나라도 맞는가 */
export function matchesAnySectorGenre(text: string): boolean {
  return ECONOMY_GENRE_ORDER.some((g) => g !== "markets" && economyGenreContentMatches(text, g));
}

/** 대형·초대형 기업 이름이 붙은 기사인가 */
export function isMajorCompanyNews(text: string): boolean {
  return MAJOR_COMPANY_RE.test(text);
}

/**
 * 홍보성 보도자료·낚시 기사·회사 소개 페이지 — 대형 기업 이름이 붙어도 뺀다(필성 님 2026-12-23 14차 점검: 「ㅇㅇ 그것도 빼」).
 * 대형사 실적·투자 기사는 이 꼴이 아니라 남는다.
 */
const ECONOMY_PROMO_RE =
  /\bmoderniz\w*\b[^.]{0,80}\bwith (?:google cloud|gemini enterprise|aws|amazon web services|microsoft azure|oracle cloud)\b|\b(?:embassy|university|college|chamber of commerce)\b[^.]{0,100}\b(?:strategic partnership|partnership to advance|modernizes?)\b|\bpresents?\b[^.]{0,80}\bat (?:the )?[\w\s-]{0,30}\b(?:day|summit|expo|conference|forum|show|week)\b|\bgrowing alongside\b|\bbreaks? through the [\w\s-]{1,30}\bwall\b|\bdo you own\b|\bcheck returns\b|\bmultibagger\b|\bpenny stocks?\b|\bhere['’]s (?:where|why|what) i think\b|\ba strong (?:buy|sell)\b|\bshould you (?:buy|sell)\b|\bbetter (?:stock|buy) to\b|\bhere['’]s how (?:one|an?|this|the) (?:strategist|analyst|investor|trader|fund manager|hedge fund)\b|\bhow (?:one|an?) (?:strategist|analyst|investor|trader) is playing\b|^\s*prediction:\s|\ba \$[\d,]+ investment in\b|\bwill be worth this much\b|\bbuy [\w.&-]+ at \$\d|\btranche plan\b|\bis doing something for only the\b|\bsignals? a big move in\b/i;
/** 「Petrobras — Energy company」 같은 회사 소개 페이지 */
const COMPANY_PROFILE_RE =
  /^\s*[\p{L}\d&.'-]+(?:\s[\p{L}\d&.'-]+){0,3}\s+[—–-]\s+(?:an?\s)?(?:energy|oil|gas|mining|shipping|logistics|technology|tech|chip|semiconductor|automotive|auto|bank|financial)\s(?:company|firm|group|corporation)\s*$/iu;
/** 지역 부동산 개발사 파산 — 중국 부동산 위기는 거시라 남긴다(14차 점검: 시드니 Bathla) */
const LOCAL_PROPERTY_FAIL_RE =
  /\bfailed developer\b|\b(?:property|real[- ]estate) developer\b[^.]{0,60}\b(?:insolven\w*|administrat\w*|liquidat\w*|collaps\w*)\b/i;
const CHINA_PROPERTY_RE = /\bchin(?:a|ese)\b|evergrande|country garden|vanke|sunac/i;

function isEconomyPromoNoise(text: string): boolean {
  if (ECONOMY_PROMO_RE.test(text) || COMPANY_PROFILE_RE.test(text)) return true;
  return LOCAL_PROPERTY_FAIL_RE.test(text) && !CHINA_PROPERTY_RE.test(text);
}

/** 장르별 본문 관련성 — 피드 태그만으로 통과시키지 않음 */
export const ECON_GENRE_CONTENT_RE: Record<EconomyNewsGenre, RegExp> = {
  infra:
    /critical\s?mineral|rare\s?earth|lithium|cobalt|nickel|graphite|manganese|mining|mine\b|minerals?|subsea|undersea\s?cable|submarine\s?cable|data\s?cent(?:er|re)|datacenter|belt\s?and\s?road|\bbri\b|\baiib\b|foreign\s?direct|fdi\b|infrastructure|industrial\s?policy|made\s?in\s?china|new\s?productive|advanced\s?manufactur|shipbuilding|power\s?grid|high[\s-]?speed\s?rail|photovoltaic|solar\s?(?:panel|power|export)|wind\s?power|green\s?hydrogen|factory|gigafactory|capacity\s?expansion|port\s?investment|rail\s?corridor|희토류|광물|리튬|코발트|니켈|해저\s?케이블|데이터\s?센터|일대일로|인프라|산업정책|조선|전력망/i,
  energy:
    /\boil\b|crude|brent|wti\b|lng\b|natural\s?gas|nat\s?gas|\bgas\b|opec|petroleum|pipeline|refinery|exxon|chevron|shell|bp\b|totalenergies|equinor|conocophillips|aramco|adnoc|qatarenergy|gazprom|rosneft|petronas|henry\s?hub|\bttf\b|\bjkm\b|strategic\s?petroleum|\bspr\b|원유|유가|천연가스|석유|파이프라인|정유/i,
  shipping:
    /maersk|\bcosco\b|hapag|evergreen|hmm\b|freight|container|shipping|tanker|vlcc|dry\s?bulk|baltic\s?(?:dry|index|exchange|freight|sea|ports?)|bdi\b|logistics|warehouse|fedex|\bups\b|\bdhl\b|hormuz|suez|malacca|red\s?sea|panama\s?canal|bab[\s-]?el|bosporus|taiwan\s?strait|reroute|운임|해운|물류|컨테이너|유조선|호르무즈|수에즈|말라카|홍해/i,
  chips:
    /semiconductor|chip(?:s|maker|making)?|\bgpu\b|nvidia|tsmc|asml|samsung|hynix|intel|\bamd\b|broadcom|qualcomm|smic|foundry|\beuv\b|wafer|chips?\s?act|fab\b|foundries|반도체|엔비디아|대만적체|하이닉스|웨이퍼|파운드리/i,
  tech:
    /apple|microsoft|google|alphabet|amazon|\bmeta\b|openai|anthropic|deepmind|chatgpt|generative\s?ai|\bai\b|cloud|aws|azure|oracle|netflix|huawei|alibaba|tencent|bytedance|xiaomi|antitrust|빅테크|인공지능|클라우드/i,
  auto:
    /tesla|\bbyd\b|toyota|hyundai|catl|\bnio\b|xpeng|li\s?auto|electric\s?vehicle|\bev\b|battery|gigafactory|mobility|autonomous|전기차|배터리|모빌리티|자동차/i,
  macro:
    /\bfed\b|fomc|\becb\b|bank\s?of\s?japan|federal\s?reserve|\bpboc\b|people'?s\s?bank|rate\s?(?:hike|cut|hold|decision)|inflation|gdp\b|stimulus|tariff|sanction|trade\s?war|export\s?control|entity\s?list|section\s?301|wto\b|imf\b|oecd|yuan|renminbi|de[\s-]?risk|decoupl|friendshoring|geoeconom|sovereign\s?debt|fiscal|local\s?government\s?debt|property\s?crisis|연준|금리|물가|관세|제재|무역전쟁|위안|지경학|수출규제/i,
  markets:
    /market|stock|equity|bond|yield|dollar|commodit|etf\b|futures?|earnings|ipo\b|rally|plunge|traders?|investors?|index|nasdaq|s&p|dow\b|vix\b|gold|copper|silver|wheat|soybean|시황|증시|주식|채권|선물|원자재|투자/i,
};

export function economyGenreLabel(genre: EconomyNewsGenre, lang: LabelLanguage): string {
  return GENRE_LABELS[lang][genre];
}

export function economyGenreHint(genre: EconomyNewsGenre, lang: LabelLanguage): string {
  return GENRE_HINTS[lang][genre];
}

/**
 * 지역 농산물 시세 한 줄 — 「Potato Prices Steady in Pakistan Trade, 23 Dec 2026」(15차 점검). 선물 시장 품목(밀·옥수수·대두·설탕 선물)은 남긴다.
 * 감염병 종식 선언처럼 시장 낱말 없는 보건 소식 — 「Kenya Declares Itself Ebola-Free」(블룸버그 마켓 피드).
 */
const LOCAL_PRODUCE_PRICE_RE =
  /\b(?:potato|onion|tomato|vegetable|fruit|egg|chicken|mutton|ginger|garlic|chilli|chili)\w*\s+(?:prices?|rates?)\b(?![^.]{0,30}\bfutures\b)/i;
const HEALTH_ONLY_RE =
  /\b(?:ebola|cholera|measles|mpox|dengue|polio)[\w-]*\b[^.]{0,60}\b(?:free|outbreak|cases?|infections?|vaccin\w*)\b/i;
const HEALTH_MARKET_RE = /\b(?:shares?|stocks?|markets?|vaccine maker|pharma\w*|drugmakers?|futures|commodit\w*|exports?|supply)\b/i;

/**
 * 여행·생활 소비 기사와 동네 기름값 — 「5 Warm Weather Hotels Where You Can Escape the Cold」(NYT 비즈니스),
 * 「Europe’s Booze Makers Can Keep the Good Times Going」, 「Pet owners given more information on vet costs」,
 * 「Gas Price Survey Shows Wide Range Locally」(2026-12-23 18차 점검: 트레이더 판 잡기사). 8개 섹터와 맞지 않는다.
 * 관세·제재·수출 규제가 걸린 주류 기사(중국의 유럽 브랜디 관세)는 무역 기사라 남긴다.
 */
const TRAVEL_LIFESTYLE_RE =
  /\b(?:warm[- ]weather|winter (?:escape|getaway)s?|beach (?:getaway|escape)s?)\b[^.]{0,40}\b(?:hotels?|resorts?|retreats?)\b|\b\d+\s+(?:best\s+|new\s+|warm(?:-weather)?\s+|cozy\s+|luxury\s+)*(?:hotels?|resorts?|getaways?)\s+(?:where|to|for)\b|\bpet owners?\b|\bvet(?:erinary)? (?:costs?|bills?|fees?|prices?)\b|\bgas price survey\b|\b(?:gas|petrol|fuel) prices?\b[^.]{0,40}\blocally\b/i;
/**
 * 19차 점검 트레이더 판 잡기사 — J&J 혈액암 신약(제약은 8개 섹터 밖), Apollo 첼시 대출(축구 구단),
 * Antler CEO 「버킨백」 인터뷰, ICICI 생명 ESG 상. 시장·거래 낱말이 붙은 제약 기사(주가·관세·인수)는 남긴다.
 */
const PHARMA_RE =
  /\b(?:cancer|myeloma|leukemia|lymphoma|tumou?rs?|alzheimer\w*|clinical trials?|late-stage (?:trial|development)|trispecific|bispecific|antibod\w*|blood cancer|new class of drugs)\b|혈액암|임상/i;
const PHARMA_MARKET_RE = /\b(?:shares?|stocks?|tariffs?|prices?|earnings|revenue|sales|acquir\w*|merger|takeover|buyout|\$[\d.,]+\s*(?:bn|billion|b)\b|billion)\b|주가|관세|인수/i;
const CLUB_RE = /\b(?:fc|football club|soccer club)\b|\b(?:chelsea|arsenal|liverpool|tottenham|manchester (?:united|city)|real madrid|barcelona|juventus|psg|bayern)\b/i;
const FLUFF_RE =
  /\bbirkin\b|\b(?:company|brand|insurer|bank|employer) of the year\b|\besg (?:award|awards|summit)\b|\b(?:wins?|won|bags?|bagged)\b[^.]{0,60}\bawards?\b|\b(?:\d+ )?(?:dividend )?stocks? to (?:buy|own|hold)\b|\bpassive income\b|\bmillionaire\b|\bretire (?:early|rich|on)\b|\bmy (?:top|favou?rite) (?:stock|pick)s?\b/i;
/**
 * 20차 점검 트레이더 판 잡기사 — 담배 회사 인수, 미국 주정부 주택 에너지 환급, 「CEO 50명 AI 활용법」, 칼 아이칸 순자산,
 * 베트남 공사현장 전력 안전, 「Bad News For Tesla Stock Investors」 낚시 제목, WSJ 「Market Talk」 묶음.
 */
const TOBACCO_RE = /\b(?:tobacco|cigarettes?|altria|philip morris|british american tobacco|imperial brands|japan tobacco|vap(?:e|es|ing))\b|담배/i;
const LISTICLE_FLUFF_RE =
  /\bhome energy rebates?\b|\benergy (?:efficiency )?rebates?\b[^.]{0,40}\b(?:homeowners?|households?|residents)\b|\b\d+\s+(?:c\.?e\.?o\.?s|executives|founders|business leaders)\b|\bresults:? date,? time\b|\bdividend news\b|\bresults (?:date|preview)\b|\bhow (?:top )?(?:ceos|executives|founders) (?:are )?us(?:e|ing)\b|\bnet worth\b|\bconstruction sites?\b[^.]{0,60}\b(?:safety|accidents?|electrocut\w*)\b|\b(?:safety|accidents?|electrocut\w*)\b[^.]{0,40}\bconstruction sites?\b|\b(?:bad|good|great|terrible|worrying) news for\b[^.]{0,40}\b(?:investors?|shareholders?|stock)\b|\bmarket talk\b|\broundup:\s/i;
const CLICKBAIT_ANALYSIS_RE =
  /\bfor swing traders\b|\(video\)\s*$|\bmy (?:christmas|holiday|weekly|daily|monthly) [^.]{0,40}\banalysis\b|^\s*forget [^.]{1,30}[.!]\s*(?:this|these|buy)\b|\bthis (?:stock|company) could (?:surprise|soar|double|triple)\b/i;
/** 23차 점검: 예금 상품 소개(CNBC Select 「Earn 4% with this CD」), 「3 Natural Gas Stocks for 2027」 종목 목록 */
const SAVINGS_PROMO_RE =
  /\bearn (?:up to )?\d+(?:\.\d+)?%[^.]{0,30}\b(?:with|on)\b|\b(?:cd|certificate of deposit|high[- ]yield savings|savings account|money market account)\b[^.]{0,40}\b(?:rates?|apy|earn|best)\b|\b(?:best|top) (?:cd|savings) rates?\b|^\s*\d+\s+[^.]{0,40}\bstocks (?:for|to watch in) (?:20\d\d|the new year|next year)\b/i;
/** 24차 점검: 크리스마스 선물바구니 적금, 「6 stats」 홍보글, 옵션 거래법, 「Stock Could Hit $1,000」, 예금 갈아타기, 지역 기름값 */
const CONSUMER_FLUFF_RE =
  /\bhampers?\b|\bchristmas (?:savings|club|hamper) schemes?\b|^\s*\d+\s+(?:stats|statistics|facts|numbers|charts|things)\b|\b\d+\s+stats\b[^.]{0,40}\b(?:about|behind|from|show)\b|\bhow to (?:trade|play|use)\b[^.]{0,40}\boptions?\b|\boptions? (?:trade|trading strategy|play) (?:for|on|ahead of|around)\b|\bstock (?:could|will|may|might) (?:hit|reach|soar to|climb to|top)\b|\bcash[- ]?maxx\w*\b|\bswitch(?:ing)? (?:your )?(?:savings|bank|checking)(?: accounts?)?\b|\bgas prices?\b[^.]{0,50}\b(?:mississippi|alabama|louisiana|georgia|tennessee|kentucky|arkansas|oklahoma|missouri|iowa|kansas|ohio|indiana|michigan|wisconsin|minnesota|carolina|virginia|florida|texas|arizona|nevada|utah|oregon|colorado|county|statewide|in town|near you|california|riverside|san bernardino|orange county)\b|\b(?:mississippi|alabama|louisiana|tennessee|kentucky|arkansas|oklahoma|missouri|iowa|kansas|indiana|michigan|wisconsin|minnesota|carolina|virginia|county|statewide|rivco|riverside|california|san bernardino|orange county|inland empire)\b[^.]{0,40}\b(?:gas|gasoline) prices?\b|\brivco\b[^.]{0,40}\b(?:gas|fuel|gasoline)\b|\baverage (?:gas|gasoline) price\b[^.]{0,40}\b(?:county|city|area|metro)\b/i;
/** 26~27차 점검 트레이더 판 잡기사 — 시장조사 보도자료(휴대용 고데기 시장 전망), 쇼핑 할인, 독자 편지, 크리스마스 영업시간,
 * 다세대 주택, 박싱데이 세일, 도로 사고, 직원 연봉, 배당주 칼럼, 배송 환불, 선물 되팔기, 무알코올 와인, 요트, 「AI 추모」 */
const TRADER_MISC_NOISE_RE =
  /\bcagr\b|\bmarket (?:size|share) (?:report|analysis|forecast|outlook)\b|\bmarket (?:to|will|is expected to) (?:reach|hit|surpass|grow to|be worth)\b[^.]{0,40}\bby 20\d\d\b|\b(?:portable|cordless|electric) (?:hair|beard|curling|straightener)\w*|\bhair straighteners?\b|\b\d+% off\b|\b(?:amazon|best buy|walmart|target)\b[^.]{0,40}\b(?:deal|discount|sale|price (?:drop|cut))\b|\bletters? to the editor\b|\breaders?['’]? letters?\b|^\s*letters?:|\byour letters\b|\bchristmas (?:day |eve )?(?:hours|opening)\b|\bopen on christmas\b|\b(?:stores?|stations?|restaurants?)\b[^.]{0,30}\bopen\b[^.]{0,20}\bchristmas\b|\bmulti-?family\b|\bboxing day\b|\bhow much\b[^.]{0,40}\b(?:employees|engineers|workers|staff)\b[^.]{0,20}\b(?:make|earn|paid)\b|\b(?:salar(?:y|ies)|pay)\b[^.]{0,30}\b(?:revealed|leaked|data shows)\b|\bdividend (?:stocks?|kings?|aristocrats?)\b[^.]{0,40}\b(?:buy|own|hold|forever|retire|income)\b|\b(?:buy|own|hold) (?:and hold )?forever\b|\brefunds?\b[^.]{0,60}\b(?:wedding|customers?|packages?|deliver\w*)\b|\b(?:wedding|package|parcel)\b[^.]{0,40}\brefunds?\b|\bresell(?:ing)? (?:your )?(?:unwanted )?(?:christmas )?(?:gifts?|presents?)\b|\bunwanted (?:christmas )?(?:gifts?|presents?)\b|\b(?:gifts?|presents?)\b[^.]{0,30}\bresell\w*|\b(?:non-?alcoholic|alcohol-?free|zero-?alcohol)\b|\b(?:super)?yachts?\b(?![^.]{0,40}\b(?:sanction\w*|seiz\w*|oligarch\w*|frozen))|\bgrief ?bots?\b|\b(?:ai|digital) (?:memorial|afterlife|resurrection)\b|\bdead (?:relatives?|loved ones?)\b|\bhow to trade (?:it|this|them|the stock)\b|\bmomentum shift\b[^.]{0,40}\btrade\b/i;
/** 29차: 시장·경제 낱말 없는 자연재해(에콰도르 산사태) — 송유관·광산·항만·작황이 걸리면 남긴다 */
const DISASTER_ONLY_RE =
  /\b(?:landslides?|mudslides?|avalanches?|earthquake|quake|flash floods?|deadly floods?|flooding(?! (?:the|of the) market)|wildfires?|sinkhole|volcan\w*|tornado(?:es)?)\b|산사태|지진|홍수|산불/i;
const DISASTER_MARKET_RE =
  /\b(?:oil|crude|pipeline|refiner\w*|mines?|mining|copper|port|shipping|crops?|harvest|wheat|coffee|cocoa|supply|supplies|output|production|prices?|insur\w*|reinsur\w*|commodit\w*|markets?|stocks?|shares|bonds?|gdp|economy|economic|damages? (?:of|worth)|\$\d)\b|송유관|원유|광산|공급|가격|보험/i;
/** 29차: FT 연말 휴식 칼럼, 지역 관세·통관 사기 선고 */
const SEASONAL_COLUMN_RE =
  /\b(?:switch(?:ing)? off|unplug(?:ging)?|digital detox|recharge)\b[^.]{0,50}\b(?:christmas|holidays?|festive|year[- ]end|new year)\b|\b(?:christmas|holiday|festive|year[- ]end)\b[^.]{0,30}\b(?:reading list|books? of the year|best books|lunch with|quiz)\b/i;
const LOCAL_FRAUD_SENTENCE_RE =
  /\b(?:man|woman|resident|couple|businessman|businesswoman|owner|importer|executive)\b[^.]{0,60}\b(?:tariff|customs|duty|import)\s+fraud\b|\b(?:tariff|customs|duty)\s+fraud\b[^.]{0,60}\b(?:sentenc\w*|admit\w*|pleads?|pleaded|guilty|convicted|charged)\b|\b(?:sentenc\w*|admit\w*|pleads?|pleaded|guilty)\b[^.]{0,60}\b(?:tariff|customs|duty)\s+fraud\b|\b(?:sentenced|jailed|pleads? guilty|pleaded guilty|convicted|prison)\b[^.]{0,100}\b(?:evad\w*|dodg\w*|avoid\w*|underpa\w*|misdeclar\w*|mislabel\w*|defraud\w*)\b[^.]{0,40}\b(?:tariffs?|duties|customs)\b|\b(?:tariffs?|duties|customs)\b[^.]{0,30}\b(?:scheme|scam|evasion)\b[^.]{0,80}\b(?:sentenced|jailed|prison|pleads? guilty)\b|\b(?:sentenced|jailed|pleads? guilty|convicted)\b[^.]{0,80}\b(?:tariff|customs|duty|duties|import)\s(?:fraud|evasion|scheme)\b|\b(?:tariff|customs|duty)\s(?:fraud|evasion)\b[^.]{0,80}\b(?:sentenced|jailed|prison)\b/i;
/** 29차: 퇴역군인 AI 안경 지역 미담, 수에즈 참전 토라 교사 인물기(수에즈 낱말로 물류 칸에 들어감) */
const LOCAL_FEATURE_RE =
  /^\s*watch\b[^.]{0,140}\s[-–—]\s(?:the\s)?[\w' ]{2,40}\bshow\s*$|\b(?:\d+|three|five|seven|nine|ten|twelve|fifteen|twenty)\s+ranked\s+(?:firms|companies|contractors|suppliers|players)\b|\b20\d\d\s+raised the (?:temp|temperature|stakes)\b|\byear in review\b|\b(?:smart|ai(?:-powered)?|ai-enabled) glasses\b[^.]{0,60}\b(?:veterans?|blind|visually impaired|students?|seniors?|patients?)\b|\b(?:veterans?|blind|visually impaired)\b[^.]{0,60}\b(?:smart|ai(?:-powered)?|ai-enabled) glasses\b|\b(?:veteran|fought|served)\b[^.]{0,30}\b(?:suez|sinai|six-day|yom kippur|1956|1967|1973)\s+(?:campaign|war|crisis)\b|\b(?:suez|sinai|six-day|yom kippur)\s+(?:campaign|war)\s+veteran\b|\b(?:torah|talmud|yeshiva|bible)\s+(?:teacher|teaching|scholar|educator|study)\b|\blife of (?:torah|prayer|faith|service)\b|\bfrom (?:combat|battle|war|the battlefield)\b[^.]{0,40}\bto (?:a )?(?:life|career)\b/i;
/** 30차: 몇 해 지난 전망 글(「What to expect in the oil and gas market in 2020」), 마케팅 백서 */
const STALE_OUTLOOK_RE =
  /\b(?:what to expect|outlook|forecast|predictions?|trends?|prospects?|look ahead)\b[^.]{0,60}\b(?:in|for|of)\s+(20\d\d)\b|\b(20\d\d)\s+(?:outlook|forecast|predictions?|preview)\b/i;
const MARKETING_FLUFF_RE =
  /\bwhite ?paper\b[^.]{0,60}\bmarketing\b|\bmarketing\b[^.]{0,40}\b(?:output|funnel|playbook|tips|hacks|strategy guide|white ?paper)\b|\b(?:content|social media|email) marketing\b/i;
function isStaleOutlook(text: string): boolean {
  const m = STALE_OUTLOOK_RE.exec(text);
  if (!m) return false;
  const year = Number(m[1] ?? m[2]);
  return Number.isFinite(year) && year < new Date().getUTCFullYear() - 1;
}
const ROAD_CRASH_RE = /\b(?:crash|collision|wreck|pileup)\b[^.]{0,40}\b(?:highway|interstate|i-\d+|parkway|road)\b/i;
const ROAD_CRASH_MARKET_RE = /\b(?:tesla|waymo|robotaxi|autopilot|self-driving|autonomous|tankers?|trains?|rail|pipeline|hazmat|chemical|refinery)\b/i;
const PRICE_TARGET_RE = /\bprice targets?\b|\btarget price\b|목표\s?주가/i;
const SMALL_EARNINGS_RE =
  /\b(?:quarterly|q[1-4]|first[- ]half|first (?:three|nine) (?:quarters|months)|full[- ]year|annual) (?:results|earnings|profits?|revenue|sales|net)\b|\bfirst (?:three|nine) (?:quarters|months)\b|\b(?:net|operating) (?:profit|income|loss)\b|영업이익|순이익|매출액|분기\s?실적/i;
const SECTOR_GENRES = ["energy", "shipping", "chips", "tech", "auto", "infra"] as const;
const BOOZE_RE = /\bbooze\b|\b(?:drinks|spirits|liquor|beer|wine) (?:makers?|groups?|companies)\b/i;
const TRADE_POLICY_RE = /\b(?:tariffs?|sanctions?|anti-?dumping|export (?:ban|controls?)|duties|retaliat\w*|trade war)\b|관세|제재|보복/i;

export function isEconomySoftNoise(text: string): boolean {
  if (ECONOMY_SOFT_NOISE_RE.test(text) || isEconomyPromoNoise(text)) return true;
  if (TRAVEL_LIFESTYLE_RE.test(text)) return true;
  if (BOOZE_RE.test(text) && !TRADE_POLICY_RE.test(text)) return true;
  if (FLUFF_RE.test(text) || CLUB_RE.test(text)) return true;
  if (LISTICLE_FLUFF_RE.test(text)) return true;
  // 22차 점검: 금값 영상 분석·「Forget Nvidia. This Stock…」 낚시 제목, 8개 섹터 밖 회사 목표주가(디즈니)
  if (CLICKBAIT_ANALYSIS_RE.test(text)) return true;
  if (SAVINGS_PROMO_RE.test(text)) return true;
  if (CONSUMER_FLUFF_RE.test(text)) return true;
  if (TRADER_MISC_NOISE_RE.test(text)) return true;
  if (ROAD_CRASH_RE.test(text) && !ROAD_CRASH_MARKET_RE.test(text) && !isMajorCompanyNews(text)) return true;
  if (DISASTER_ONLY_RE.test(text) && !DISASTER_MARKET_RE.test(text) && !isMajorCompanyNews(text)) return true;
  if (SEASONAL_COLUMN_RE.test(text)) return true;
  if (LOCAL_FEATURE_RE.test(text)) return true;
  if (isStaleOutlook(text) || MARKETING_FLUFF_RE.test(text)) return true;
  if (LOCAL_FRAUD_SENTENCE_RE.test(text) && !isMajorCompanyNews(text)) return true;
  if (PRICE_TARGET_RE.test(text) && !SECTOR_GENRES.some((g) => ECON_GENRE_CONTENT_RE[g].test(text)) && !/\b(?:nvidia|apple|microsoft|alphabet|google|amazon|meta|tesla|tsmc|samsung|broadcom|amd|intel|exxon|chevron|shell|bp|aramco)\b/i.test(text)) return true;
  // 대형 기업이 아니고 8개 섹터 낱말도 없는 회사 실적 — 대만 내수 전선회사, 네슬레 실적 일정(21차 점검)
  if (SMALL_EARNINGS_RE.test(text) && !isMajorCompanyNews(text) && !SECTOR_GENRES.some((g) => ECON_GENRE_CONTENT_RE[g].test(text))) return true;
  if (TOBACCO_RE.test(text) && !TRADE_POLICY_RE.test(text)) return true;
  if (PHARMA_RE.test(text) && !PHARMA_MARKET_RE.test(text)) return true;
  if (LOCAL_PRODUCE_PRICE_RE.test(text)) return true;
  if (HEALTH_ONLY_RE.test(text) && !HEALTH_MARKET_RE.test(text)) return true;
  return ECONOMY_CORPORATE_ROUTINE_RE.test(text) && !isMajorCompanyNews(text);
}

const CRYPTO_GAS_RE = /\b(?:ethereum|ether|eth|crypto\w*|blockchain|bitcoin|solana|layer[- ]?2|gwei|on-?chain|defi|stablecoins?|tokens?)\b|이더리움|암호화폐|가상자산/i;
const ENERGY_STRICT_RE =
  /\boil\b|crude|brent|wti\b|lng\b|natural\s?gas|nat\s?gas|opec|petroleum|pipeline|refinery|henry\s?hub|\bttf\b|원유|유가|천연가스|석유/i;

/** 제목·카테고리·요약이 해당 장르 키워드와 맞는지 */
export function economyGenreContentMatches(
  text: string,
  genre: EconomyNewsGenre,
): boolean {
  // 29차: 이더리움 「gas fee」가 에너지 칸에 들어감 — 암호화폐 수수료 gas는 에너지가 아니다
  if (genre === "energy" && CRYPTO_GAS_RE.test(text) && !ENERGY_STRICT_RE.test(text)) return false;
  if (ECON_GENRE_CONTENT_RE[genre].test(text)) return true;
  return genre !== "macro" && MAJOR_COMPANY_RE_BY_GENRE[genre].test(text);
}

export function matchesEconomyGenreFilter(
  genre: EconomyNewsGenre | undefined,
  filter: EconomyGenreFilter,
): boolean {
  if (filter === "all") return true;
  return (genre ?? "markets") === filter;
}

/**
 * 개별 카테고리 뷰: 피드 태그 + 본문 관련성 + 소프트 노이즈 배제.
 * `all`에서는 태그 필터만 건너뛰고, 스포츠·연예는 여전히 숨긴다.
 */
export function matchesEconomyGenreItem(
  item: {
    econGenre?: EconomyNewsGenre;
    title: string;
    category?: string | null;
    summary?: string | null;
  },
  filter: EconomyGenreFilter,
): boolean {
  const blob = `${item.title} ${item.category ?? ""} ${item.summary ?? ""}`;
  if (isEconomySoftNoise(blob)) return false;
  if (filter === "all") return true;
  const genre = item.econGenre ?? "markets";
  if (genre !== filter) return false;
  // 시장·와이어는 폭넓은 비즈니스 헤드라인을 허용 — 소프트 노이즈만 걸러냄
  if (filter === "markets") return true;
  return economyGenreContentMatches(blob, filter);
}
