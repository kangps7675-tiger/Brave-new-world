/**
 * 스포츠·연예 기사 걸러 내기.
 *
 * 속보 판정은 제목의 `clash`·`strike`·`battle`·`shot`을 현장의 무력 사용으로 읽는다. 그런데 그
 * 낱말들은 스포츠 기사에서 더 자주 쓰인다. 2026-12-13 실서버 `?lang=en`의 Live flashes 맨 위에
 * 크리켓 기사가 지정학 속보로 올라왔다.
 *
 *   IND vs SL: Virat Kohli's 53rd ODI ton lights up India-Sri Lanka clash…
 *   (The Economic Times · 판정 축 `Local engagement · Based on "clash" in the title or lead`)
 *
 * `clash`가 있고 `India`·`Sri Lanka`가 있어 남아시아 전선 후보로 뽑혔지만 `ODI`와 `ton`은 경기
 * 기록이다. 종목 이름이 없어도 `clash` 한 낱말이 계단을 `국지 교전`까지 올린 셈이다.
 *
 * 판정은 두 단계다.
 *  - 다른 뜻으로 쓰이지 않는 말이 있으면 스포츠 기사다 — 리그 이름, 경기 규격(ODI·T20),
 *    경기 기록(wicket·이닝), 유명 선수 이름, 한국어 종목·기록 낱말.
 *  - 축구·테니스처럼 일상어와 겹치는 종목 이름은 경기 형태(스코어·대진 `vs`·결과 동사·
 *    결승·우승)가 함께 있을 때만 스포츠로 본다. `key players in the talks` 같은 외교 기사를
 *    삼키지 않기 위해서다.
 *
 * 반대쪽 오탐도 막는다. 같은 글에 전장·사상 낱말(공습·미사일·사망·군 병력…)이 있으면 스포츠
 * 낱말이 섞여 있어도 지정학 기사로 남긴다. 경기장 피격 보도나 "선수단 대피" 보도가 사라지면 안 된다.
 */

export type SoftNewsKind = "sports" | "entertainment";

/** 전장·사상 낱말 — 이것이 있으면 스포츠 낱말이 섞여도 지정학 기사로 남긴다 */
const HARD_CONFLICT_RE =
  /\b(?:airstrikes?|air\s?strikes?|missiles?|ballistic|warheads?|nuclear|drones?|shelling|artillery|bombardment|bombings?|invasion|offensive|ceasefire|truce|troops?|soldiers?|battalions?|brigades?|military|militias?|insurgents?|rebels?|nav(?:y|ies)|warships?|blockade|casualties|killed|wounded|hostages?|refugees?|evacuat\w*|frontline|front\s?line|line\s?of\s?control)\b|공습|미사일|포격|폭격|침공|휴전|군사|병력|사단|여단|민병|반군|해군|함정|봉쇄|사상자|사망|부상|인질|난민|전선/i;

/** 리그·대회 이름 — 지정학 기사에 다른 뜻으로 나오지 않는다 */
const SPORT_LEAGUE_EN =
  /\b(?:world cup|FIFA|UEFA|CONMEBOL|Premier League|Champions League|Europa League|La Liga|Serie A|Bundesliga|Ligue 1|Eredivisie|Super Bowl|World Series|Wimbledon|Roland Garros|Australian Open|Grand Slam|Tour de France|Formula 1|MotoGP|NBA|NFL|MLB|NHL|WNBA|NCAA|e-?sports?|League of Legends|Valorant|Call of Duty|Overwatch|Dota|PUBG|Counter-?Strike|LCK|LCS)\b/i;

/** 경기 규격·경기 안에서만 쓰는 말 — 크리켓 규격과 기록 */
const SPORT_FORMAT_EN =
  /\b(?:ODI|T20I?|T10|IPL|BBL|PSL|CPL|SA20|ILT20|The Ashes|Ranji Trophy|Sheffield Shield|one[-\s]?day international|twenty20|test cricket|test match|test series|wickets?|bowling (?:concerns?|attack|unit|line-?up)|seal (?:the )?series|no[-\s]?ball|powerplay|googly|(?:leg[-\s]?|off[-\s]?|mystery\s)?spinners?|all[-\s]?rounders?)\b/i;

/** "53rd ton"·"12th century"처럼 서수와 붙은 타격 기록 */
const SPORT_RECORD_EN = /\b\d{1,3}(?:st|nd|rd|th)\s+(?:ton|century|half[-\s]?century|wicket)\b/i;

/** 이름만으로 종목이 정해지는 선수 — 동명이인이 정치면에 나올 일이 거의 없는 이름만 둔다 */
const SPORT_PERSON_EN =
  /\b(?:virat\s?kohli|kohli|rohit\s?sharma|rohit|jasprit\s?bumrah|bumrah|shubman\s?gill|jadeja|kuldeep|ms\s?dhoni|dhoni|sachin\s?tendulkar|tendulkar|gambhir|hardik\s?pandya|rishabh\s?pant|ishan\s?kishan|kl\s?rahul|babar\s?azam|shakib\s?al\s?hasan|kane\s?williamson|pat\s?cummins|axar\s?patel|varun\s?chakravarthy|suryakumar\s?yadav|lionel\s?messi|cristiano\s?ronaldo|kylian\s?mbapp\w*|erling\s?haaland|lebron\s?james|novak\s?djokovic|rafael\s?nadal|roger\s?federer|carlos\s?alcaraz|max\s?verstappen|shohei\s?ohtani|son\s?heung[-\s]?min)\b/i;

/**
 * 타격 기록을 만든 동작 — "slams a century", "smash centuries".
 * 기록 낱말만으로는 정치면의 "a century of …"와 겹치므로 동작이 붙은 꼴만 센다.
 */
const SPORT_RECORD_ACTION_EN =
  /\b(?:smash(?:es|ed)?|slam(?:s|med)?|power(?:s|ed)?|notch(?:es|ed)?|brings?\s+up|brought\s+up|completes?|completed|scores?|scored)\b[^.]{0,30}\b(?:centur(?:y|ies)|ton|fift(?:y|ies)|half[-\s]?century)\b/i;

/** 한국어 종목·기록 낱말 — 군사 기사에 섞이지 않는다 */
const SPORT_STRONG_KO =
  /(?:월드컵|올림픽|패럴림픽|아시안게임|프리미어리그|챔피언스리그|분데스리가|라리가|K리그|KBO|KBL|WKBL|V리그|프로야구|프로축구|프로농구|프로배구|국가대표팀|대표팀|홈런|타율|방어율|타점|득점|결승골|결승타|역전골|해트트릭|멀티골|세트스코어|4강\s?진출|8강\s?진출|16강\s?진출|우승|준우승|이닝|타석|투구|선발\s?등판|완투|세이브|타자|투수|크리켓|e스포츠|이스포츠|손흥민)/;

/** 종목 이름 — 일상어와 겹칠 수 있어 경기 형태를 함께 볼 때만 쓴다 */
const SPORT_NOUN_EN =
  /\b(?:sports?|football|soccer|basketball|baseball|cricket|tennis|golf|rugby|hockey|volleyball|athletics|badminton|olympi(?:c|cs|ad)|athletes?|tournament|fixtures?|matchday|playoffs?|semifinals?|quarterfinals?|innings|batting|batsman|batter|bowler|goalkeeper)\b/i;

const SPORT_NOUN_KO =
  /(?:축구|야구|농구|배구|골프|테니스|크리켓|복싱|배드민턴|야구단|축구단|배구단|농구단|구단|경기장|홈구장|리그)/;

/**
 * 경기 형태 — 대진(`IND vs SL`), 경기 안의 사건, 대회 단계, 결과 동사.
 * `series`·`final`은 회담 기사에도 나오므로 종목 이름과 함께일 때만 스포츠로 센다.
 */
const SPORT_EVENT_EN =
  /\b[A-Z]{2,4}\s+vs\.?\s+[A-Z]{2,4}\b|\bvs\.?\s+[A-Z][a-z]+|\b(?:hat[-\s]?trick|centur(?:y|ies)|half[-\s]?century|innings|match\s?point|penalty\s?shootout|extra\s?time|injury\s?time|offside|free\s?kick|corner\s?kick|touchdown|home\s?run|three[-\s]?pointer|slam\s?dunk|tiebreak|clean\s?sheet|own\s?goal|semi[-\s]?finals?|quarter[-\s]?finals?|finals?|playoffs?|league\s?table|transfer\s?(?:window|news|rumou?rs?)|title\s?race|match(?:es)?|series)\b|\b(?:beat|beats|beating|defeated|defeats|thrash(?:ed|es)?|outclass(?:ed|es)?|clinch(?:ed|es)?|wins?|won|loses?|lost|draw|drew)\b/i;

const SPORT_EVENT_KO =
  /(?:승리|패배|무승부|역전승|완승|대승|석패|결승|준결승|8강|4강|16강|이닝|경기\s?종료|개막|우승|준우승|감독\s?선임|이적|방출|출전|선발|교체)/;

/** 스코어 `112-108` — 결과 동사와 함께일 때만 경기로 본다("10-15 killed"를 피한다) */
const SCORE_RE = /\b\d{1,3}\s*[-–]\s*\d{1,3}\b/;
const RESULT_VERB_RE =
  /\b(?:beat|beats|defeated|defeats|thrash(?:ed|es)?|outclass\w*|edge[sd]?\s+(?:past|out)|clinch\w*|wins?|won|loses?|lost|draw|drew)\b/i;

/** 연예 — 상 이름은 동명이인을 피해 상 이름과 붙은 꼴만 본다(`Oscar Arias` 대통령은 연예가 아니다) */
const ENTERTAINMENT_EN =
  /\b(?:celebrity|celebrities|bollywood|tollywood|kollywood|nollywood|k-?pop|idol group|girl group|boy band|red carpet|box office|grammys?|academy awards?|oscars?\s+(?:awards?|nominations?|winners?|ceremony|night)|emmys?|eurovision|reality (?:tv|show)|film festival|cannes|netflix series|web series|album release|music video|fan meeting|dating rumou?rs?)\b/i;

const ENTERTAINMENT_KO =
  /(?:연예|아이돌|예능|박스오피스|영화제|팬미팅|열애|컴백|음원|빌보드|걸그룹|보이그룹|트로트|시상식)/;

function hasHardConflict(text: string): boolean {
  return HARD_CONFLICT_RE.test(text);
}

/**
 * 이 글이 스포츠·연예 기사인가. 어느 쪽인지까지 돌려주고, 아니면 null.
 *
 * 판정 순서: 연예 → 스포츠 강한 말 → 종목 이름 + 경기 형태 → 스코어 + 결과 동사.
 * 전장·사상 낱말이 함께 있으면 스포츠 쪽 판정을 취소한다.
 */
export function classifySoftNews(text: string | null | undefined): SoftNewsKind | null {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return null;

  if (ENTERTAINMENT_EN.test(t) || ENTERTAINMENT_KO.test(t)) return "entertainment";

  const hard = hasHardConflict(t);

  if (
    SPORT_LEAGUE_EN.test(t) ||
    SPORT_FORMAT_EN.test(t) ||
    SPORT_RECORD_EN.test(t) ||
    SPORT_RECORD_ACTION_EN.test(t) ||
    SPORT_PERSON_EN.test(t) ||
    SPORT_STRONG_KO.test(t)
  ) {
    return hard ? null : "sports";
  }

  const scoreWithResult = SCORE_RE.test(t) && RESULT_VERB_RE.test(t);
  const sportNoun = SPORT_NOUN_EN.test(t) || SPORT_NOUN_KO.test(t);
  if (!sportNoun && !scoreWithResult) return null;
  if (hard) return null;

  if (sportNoun && (SPORT_EVENT_EN.test(t) || SPORT_EVENT_KO.test(t))) return "sports";
  return scoreWithResult ? "sports" : null;
}

/** 지정학 속보에서 빼야 하는 글인가 — 호출부가 읽기 쉽게 쓰는 이름 */
export function isSportsOrEntertainmentText(text: string | null | undefined): boolean {
  return classifySoftNews(text) !== null;
}

/**
 * 스포츠 전문 매체 이름인가 — 구글 뉴스 글은 발행처 칸으로만 매체를 안다.
 * 「NDTV Sports」 크리켓 데뷔 기사는 제목에 종목 이름이 없어 지정학 목록에 남았다(2026-12-23 5차 점검).
 */
const SPORTS_OUTLET_RE =
  /\bsports?\b|\b(?:espn\w*|cricbuzz|cricinfo|sportstar|sportskeeda|wisden|the athletic|goal\.com|marca|l'?equipe|gazzetta dello sport|bleacher report|sky sports|bbc sport|fox sports|cbs sports|yardbarker)\b|스포츠/i;

export function isSportsOutletName(name: string | null | undefined): boolean {
  const n = (name ?? "").trim();
  if (!n) return false;
  return SPORTS_OUTLET_RE.test(n);
}

/** 전장·사상 낱말이 있는가 — 스포츠 매체 글이라도 이게 있으면 지정학 기사로 남긴다 */
export function hasHardConflictText(text: string | null | undefined): boolean {
  return hasHardConflict((text ?? "").replace(/\s+/g, " "));
}
