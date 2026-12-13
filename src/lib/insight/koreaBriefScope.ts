/**
 * 「한국 시사점」에 실을 만한 기사·문서인가 — 전선(theater) 이름만으로는 걸러지지 않는 잡다한 것을 뺀다.
 *
 * 뉴스는 피드마다 전선이 붙는다. 그래서 월드·중동 피드에 섞인 미국 국내 기사가 중동 칸에,
 * 관광·소비재 기사가 한반도·일본 칸에 들어온다(2026-12-13 실서버 확인). 공식 문서 쪽도
 * 국영통신의 스포츠 단신이 성명·보도자료로 올라온다.
 *
 * 규칙은 두 겹이다.
 *  1) 주제가 지정학·안보·공급망 밖이면 뺀다 — 다만 같은 글에 안보·경제 단서(missile, sanction…)가
 *     함께 있으면 남긴다. "테헤란 시위"처럼 정치가 사건인 글을 놓치지 않기 위해서다.
 *  2) 다른 나라의 국내 사정만 다루는 글(미국 실업보험 해킹, 이민법원)은 뺀다 —
 *     대외·안보 단서가 하나도 없을 때만.
 * 이 판단은 화면·모바일·메일이 같이 쓰는 `buildKoreaBrief` 안에서만 한다. 지구본 목록의 전선 분류는 건드리지 않는다.
 */

export type BriefScopeItem = {
  title: string;
  titleKo?: string;
  summary?: string;
  bodyKo?: string;
  /** 발행처 — 요약 끝에 따라붙는 경우가 있어 전선 판단 전에 뗀다("The Japan Times") */
  source?: string;
};

/** 전선 이름과 무관하게 '이 칸은 지정학 이야기'라고 볼 수 있게 하는 단서 */
const SECURITY_ECONOMY_SIGNAL =
  /\b(missil\w*|nuclear|warhead|icbm|ballistic|hypersonic|military|troops?|soldiers?|warships?|nav(?:y|ies)|air ?force|submarines?|carrier strike|drone\w*|air ?strikes?|shelling|ceasefire|truce|offensive|front ?line|combat|casualt\w*|invasion|deploy\w*|exercises?|drills?|maneuvers?|sanction\w*|embargo|export controls?|tariff\w*|trade (?:deal|war|talks|agreement|ban)|travel ban|supply chain|semiconductors?|chips?\b|rare earths?|crude|oil|gas|energy|pipelines?|shipping|straits?|tankers?|cargo ships?|cyber(?:attack|security|war|espionage)|hack\w*|espionage|spy\w*|terror\w*|militias?|insurgent\w*|rebel\w*|coup|hostages?|refugees?|displaced|humanitarian|treat\w+|alliances?|summits?|diplomat\w*|foreign minister|embass\w+|borders?|sovereignty|annex\w*|referendum|disinformation|propaganda|arms|weapons?|houthi\w*|hezbollah|hamas|irgc|idf\b|red sea|hormuz|suez|bab[\s-]?el|black sea|south china sea|taiwan strait|blockade\w*|seiz\w+|attacks?)\b|(미사일|핵\b|군사|병력|전쟁|휴전|공습|포격|드론|함정|잠수함|제재|관세|수출통제|공급망|반도체|원유|유가|에너지|해협|선박|사이버|방첩|테러|민병대|반군|쿠데타|인질|난민|조약|동맹|정상회담|외교|대사관|국경|주권|무기|홍해|호르무즈|수에즈|흑해|봉쇄|공격)/i;

/** 날씨·교통·생활 정보 — 사건이 아니라 동네 소식 */
const WEATHER_LOCAL =
  /\b(weather|forecast|storms?|floods?|flooding|rain(?:fall)?|heat ?waves?|traffic|lanes?|highways?|road ?works?|commut\w*)\b|(일기예보|날씨|폭우|홍수|침수|태풍|미세먼지|교통|차선|개통|통행|도로 공사)/i;

/** 관광·여행 */
const TOURISM =
  /\b(touris\w*|tourist\w*|travel\w*|holidays?|vacations?|charter(?:ed)? flights?|resorts?|hotels?|cruises?)\b|(관광|여행|전세기|리조트|호텔|숙박|크루즈)/i;

/** 스포츠·문화·연예 단신 */
const SPORTS_CULTURE =
  /\b(weightlift\w*|football|soccer|basketball|baseball|volleyball|golf|tennis|cricket|olympic\w*|world cup|tournaments?|athletes?|players?|coach|champions?\w*|celebrity|celebrities|films?|movies?|dramas?|actors?|actresses|singers?|bands?|concerts?|festivals?|exhibitions?|museums?|novels?|poets?)\b|(역도|축구|야구|농구|배구|골프|테니스|올림픽|월드컵|선수|감독|우승|결승|영화|드라마|가수|아이돌|연예|콘서트|전시회|미술|문학|축제)/i;

/** 소비재·유통·자동차 시장 — 공급망·관세 이야기가 아닌 이상 */
const CONSUMER_MARKET =
  /\b(fsd|full[-\s]?self[-\s]?driving|test[-\s]?drive|dealership\w*|waiting lists?|waitlist|price cuts?|discounts?|smartphones?|iphones?|launch events?|product launches?|cars? (?:wait|waiting)|car sales|vehicle sales|retail sales|shoppers?|recipe)\b|(자동차 판매|차량 판매|전기차 판매|출시|가격 인하|할인 판매|매장)/i;

/** 지방 정치·시민 단체 — 대외·안보와 무관한 국내 정치 */
const DOMESTIC_POLITICS =
  /\b(one[-\s]?person protests?|city councils?|mayor\w*|school boards?|county (?:boards?|commissions?)|local elections?|by-?elections?|impeachment (?:petition|motion))\b|(1인\s?시위|시의회|구의회|도의회|시장\s?탄핵|탄핵\s?반대|지방선거|재보선|구청장)/i;

/** 사람 사는 이야기·생활 — 사건의 파장이 아니라 배경. 병원·건강처럼 전쟁 보도에도 흔한 말은 넣지 않는다 */
const HUMAN_INTEREST =
  /\b(students?|graduates?|universit(?:y|ies)|schools?|exams?|jobs?|careers?)\b|(구직|취업|대학|입시|학생)/i;

/** 다른 나라(주로 미국)의 국내 행정·사법 — 대외 단서가 없으면 이 브리핑의 재료가 아니다 */
const US_DOMESTIC =
  /\b(unemployment insurance|medicaid|medicare|social security|immigration (?:judges?|courts?|crackdowns?|raids?|enforcement|agents?|policy)|mass deportations?|deportation (?:policy|campaign)|dhs\b|ice\b|doj\b|justice department|attorney general|state (?:courts?|legislatures?|senates?|assemblies)|governors?|city hall|school districts?|sheriffs?|county (?:jail|clerk)|federal judges?|supreme court|white house press|gop\b|democrats?|republicans?)\b|\b(?:(?:at least|more than|nearly)\s+)?\d{1,2}\s+states\b/i;

/** 대외·안보 단서 — 이게 있으면 국내 기사라도 대외 파장이 있는 글로 본다 */
const FOREIGN_POLICY =
  /\b(iran|israel|gaza|palestin\w*|lebanon|hezbollah|syria|iraq|yemen|houthi\w*|saudi|emirates?|qatar|egypt|jordan|ukrain\w*|russia|china|chinese|taiwan|north korea|dprk|japan|nato|european union|united nations|sanction\w*|tariff\w*|export controls?|foreign|diplomat\w*|embass\w+|treat\w+|alliances?|missil\w*|nuclear|military|troops?)\b|(이란|이스라엘|가자|레바논|시리아|이라크|예멘|사우디|카타르|우크라이나|러시아|중국|대만|북한|일본|나토|유럽연합|유엔|제재|관세|외교|대사관|조약|동맹|미사일|핵\b|군사|병력)/i;

const OFF_TOPIC = [WEATHER_LOCAL, TOURISM, SPORTS_CULTURE, CONSUMER_MARKET, DOMESTIC_POLITICS, HUMAN_INTEREST];

/**
 * 전선마다 '이 칸에 실릴 만한' 나라·행위자 이름. 피드가 전선을 잘못 붙인 경우
 * (일본 신문의 우크라이나 기사가 한반도·일본 칸에 오는 식)를 글로 한 번 더 본다.
 * 한반도·일본 칸만 본다 — 다른 칸은 지명·행위자가 영어로만 나오지 않아(히브리어·약칭)
 * 이 규칙으로 거르면 진짜 뉴스가 먼저 빠진다.
 */
const KOREA_JAPAN_MENTION = /korea|korean|japan|japanese|pyongyang|seoul|dprk|kim\s?jong|북한|한국|남한|평양|서울|김정은|한반도|일본|도쿄/i;
const OTHER_CONFLICT = /ukrain\w*|russia\w*|putin|zelensk\w*|kremlin|gaza|israel\w*|iran\w*|hezbollah|houthi|hormuz|우크라이나|러시아|푸틴|젤렌스키|가자|이스라엘|이란/i;

/** 한반도·일본 칸에 실렸지만 글이 다른 전쟁(우크라이나·가자·이란)만 다루는가 */
export function belongsToOtherTheater(theater: string, text: string): boolean {
  if (theater !== "korea" && theater !== "japan") return false;
  return OTHER_CONFLICT.test(text) && !KOREA_JAPAN_MENTION.test(text);
}

function textOf(item: BriefScopeItem): string {
  const raw = [item.title, item.titleKo ?? "", item.summary ?? "", item.bodyKo ?? ""].filter(Boolean).join(" ");
  if (!item.source?.trim()) return raw;
  const escaped = item.source.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return raw.replace(new RegExp(escaped, "gi"), " ");
}

/** 주제가 브리핑 밖이고, 같은 글에 안보·경제 단서도 없을 때만 뺀다 */
export function isOffTopicStory(text: string): boolean {
  if (SECURITY_ECONOMY_SIGNAL.test(text)) return false;
  return OFF_TOPIC.some((re) => re.test(text));
}

/** 다른 나라의 국내 사정만 다루는 글 — 대외 단서가 하나도 없을 때만 */
export function isForeignDomesticOnly(text: string): boolean {
  if (!US_DOMESTIC.test(text)) return false;
  return !FOREIGN_POLICY.test(text);
}

/**
 * 뉴스 한 건이 이 브리핑에 실릴 만한가.
 * 전선은 이미 정해져 있다(피드 기준). 여기서는 그 전선 안에서 잡다한 것만 걸러 낸다.
 */
export function keepsInBrief(item: BriefScopeItem, theater?: string): boolean {
  const text = textOf(item);
  if (theater && belongsToOtherTheater(theater, text)) return false;
  if (isForeignDomesticOnly(text)) return false;
  return !isOffTopicStory(text);
}

/** 공식 문서 — 스포츠·문화·관광·소비재 단신은 성명·보도자료로 올라와도 싣지 않는다 */
export function isBriefWorthyDoc(doc: { title: string; titleKo?: string | null; summary?: string | null; summaryKo?: string | null }): boolean {
  const text = [doc.title, doc.titleKo ?? "", doc.summary ?? "", doc.summaryKo ?? ""].filter(Boolean).join(" ");
  // 문서는 '공식 발표'라서 생활·사람 이야기 낱말이 섞여도 정책 문서일 수 있다 — 스포츠·문화·관광·소비재만 뺀다
  return ![SPORTS_CULTURE, TOURISM, CONSUMER_MARKET].some((re) => re.test(text));
}
