/**
 * 기획·해설·논평 기사 걸러 내기.
 *
 * `verified`는 지금까지 「지금에 가까운 순」으로만 줄을 세웠다. 그래서 방금 올라온 주말 특집이나
 * 인물 기획이 속보 맨 위에 앉았다. 2026-12-15 실서버 `?lang=en`의 `verified` 1번이
 * `The hunt for Russia’s shadow fleet`(The Star, 장문 특집)였고, 「속보」로 읽히는 자리였다.
 *
 * 판정은 세 갈래다.
 *  - 매체가 스스로 붙인 표지: RSS 카테고리(Opinion·Analysis·Features), 주소의 `/opinion/`·`/analysis/`
 *    같은 칸, 제목 앞의 `Opinion |`·`Analysis:`·`[사설]`. 이건 뜻이 하나라 그대로 기획 기사로 본다.
 *  - 제목의 생김새: `The hunt for …`, `Who is …`, `5 takeaways`, `…?`, `…누구?`, `…일까`. 설명하거나
 *    되짚는 글의 제목이다. 이건 확신이 덜하므로 목록에서 지우지 않고 아래로 내리기만 한다.
 *  - 그 밖에는 아무것도 하지 않는다. 속보를 놓치는 쪽이 기획 기사 하나 올리는 것보다 비싸다.
 *
 * 부르는 곳은 두 곳이다. `pickHero`는 기획 기사를 속보 후보에서 아예 빼고, `buildNewsStream`은
 * `verified`·`stateMedia`에서 뒤로 미룬다. 글 자체는 남기므로 근거 목록에서 사라지지 않는다.
 */

export type LongformNewsKind = "opinion" | "analysis" | "feature";

export type LongformNewsInput = {
  title: string;
  summary?: string | null;
  link?: string | null;
  category?: string | null;
};

/** RSS 카테고리가 스스로 말하는 값 — 다른 뜻으로 쓰이지 않는다 */
const CATEGORY_KINDS: Array<[RegExp, LongformNewsKind]> = [
  [/^(?:opinions?|op-?eds?|editorials?|commentary|comments?|columns?|voices?|perspectives?)$/i, "opinion"],
  [/^(?:analy(?:sis|ses)|explainers?|explained|in-?depth)$/i, "analysis"],
  [
    /^(?:features?|long-?form|long-?reads?|the big read|magazine|profiles?|essays?|interviews?|reviews?|obituar(?:y|ies))$/i,
    "feature",
  ],
];

/** 매체가 기사를 넣어 둔 칸 — 주소 한 칸이 그대로 표지가 된다 */
const LINK_KINDS: Array<[RegExp, LongformNewsKind]> = [
  [/\/(?:opinions?|op-?eds?|editorials?|commentary|columns?|voices?|perspectives?)\//i, "opinion"],
  [/\/(?:analy(?:sis|ses)|explainers?|in-?depth|explained)\//i, "analysis"],
  [
    /\/(?:features?|long-?form|long-?reads?|the-big-read|magazine|profiles?|essays?|interviews?|reviews?|obituar(?:y|ies)|weekend)\//i,
    "feature",
  ],
];

/**
 * 제목 앞에 붙은 표지 — `Opinion | …`, `Analysis: …`, `[Analysis] …`.
 * 낱말 뒤에 구분자(`|`·`:`·`—`·`-`)가 와야 표지로 본다. `Analysis of the …`는 표지가 아니다.
 */
const LABEL_PREFIX_RE =
  /^\s*[\[(（［]?\s*(?:opinion|op-?ed|editorial|commentary|analysis|analyses|explainer|explained|in[\s-]?depth|feature|long[\s-]?read|the big read|big read|review|book review|interview|q\s?&\s?a|obituary|column|perspective|voices?)\s*[\])）］]?\s*(?:\||｜|:|—|–|-{1,2})\s*(?=\S)/i;

/**
 * 한국어 표지 — `[사설]`, `［분석］`, `기획:`. 대괄호나 구분자 중 하나는 있어야 한다.
 * 없으면 `기획재정부`처럼 다른 낱말의 앞부분만 걸린다.
 */
const LABEL_PREFIX_KO_RE =
  /^\s*(?:[\[(（［]\s*(?:사설|논설|칼럼|기고|시론|오피니언|만평|분석|기획|심층|특집|인터뷰|좌담|일문일답|르포|재조명|포커스|q\s?&\s?a|(?:(?:19|20)\d{2}\s*)?(?:전망|결산|연말결산|신년기획|신년특집|송년기획|회고))\s*[\])）］]|(?:사설|논설|칼럼|기고|시론|오피니언|만평|분석|기획|심층|특집|인터뷰|좌담|일문일답|르포|재조명|포커스)\s*(?:\||｜|:|—|–)\s*\S)/i;

/** 제목이 설명·되짚기 꼴인가 — 확신이 덜한 신호라 내리기만 한다 */
const SHAPE_KINDS: Array<[RegExp, LongformNewsKind]> = [
  [/\bthe hunt for\b/i, "feature"],
  [/^\s*(?:the (?:rise|fall|making) of|inside (?:the|putin|kim|iran|china))\b/i, "feature"],
  [
    /^\s*(?:who (?:is|was|are|were)|what to know about|what we know about|everything you need to know|what'?s next for|what next for|a look at|tracing|unravell?ing|decoding|understanding)\b/i,
    "analysis",
  ],
  [/\b(?:what to know|what we know|everything you need to know|explained|an explainer)\s*$/i, "analysis"],
  [/\btakeaways?\b/i, "analysis"],
  // 「What X means for Y」·「2027 outlook」·「year in review」 — 앞날·한 해를 짚는 글 (2026-12-23 점검: SCMP 북핵 기사)
  [/^\s*what\b[^?]{0,90}\bmeans? for\b/i, "analysis"],
  [/\b(?:year in review|year ahead|(?:19|20)\d{2}\s+(?:outlook|preview|predictions?|in review|forecast))\b/i, "analysis"],
  [/^\s*(?:\d{1,2}|three|four|five|six|seven|eight|nine|ten)\s+(?:things|lessons|ways|questions)\b/i, "analysis"],
  [/^\s*(?:why|how)\b/i, "analysis"],
  // 따옴표 밖에서 끝난 물음표 — `“Why not today?”`처럼 인용으로 끝난 제목은 뺀다
  [/[^"'”’]\?\s*$/, "analysis"],
  // 한국어: 인물 기획(`…는 누구?`), 되짚기(`…일까`), 설명(`…해부`·`…총정리`)
  [/(?:누구인가|누구였나|누구일까|누구\?|누구…)/, "feature"],
  [/^\s*(?:왜|어떻게)\s/, "analysis"],
  [/(?:해부|들여다보|총정리|한눈에|재조명|일까\s*\??$|조명한다|분석한다|짚어봤다)/, "analysis"],
];

function kindFromCategory(category: string | null | undefined): LongformNewsKind | null {
  const value = (category ?? "").trim();
  if (!value) return null;
  for (const [re, kind] of CATEGORY_KINDS) if (re.test(value)) return kind;
  return null;
}

function kindFromLink(link: string | null | undefined): LongformNewsKind | null {
  const value = (link ?? "").trim();
  if (!/^https?:\/\//i.test(value)) return null;
  for (const [re, kind] of LINK_KINDS) if (re.test(value)) return kind;
  return null;
}

/**
 * 사건 동사가 없는 명사구 제목 — 「The Costly Fleets of Retired Nuclear Submarines Clogging Up Docks」(WSJ, 2026-12-23).
 * 오래 이어진 상태를 다루는 기획 기사였는데 nuclear 한 낱말 때문에 A등급 속보 hero로 떴다.
 * 관사로 시작하는 영어 제목에 말하다·공격하다·발표하다 같은 사건 동사가 하나도 없으면 기획으로 본다.
 * 동사 목록은 사례로 잡은 시작값이라, 목록 밖 동사를 쓴 속보는 이 판정에 걸릴 수 있다(내리기만 하고 지우지 않는다).
 */
const ARTICLE_START_RE = /^\s*(?:the|a|an)\s+[A-Za-z]/i;
const HARD_NEWS_VERB_RE = new RegExp(
  "\\b(?:" +
    [
      "says?|said|tells?|told|warns?|warned|vows?|vowed|claims?|claimed|denies|denied|confirms?|confirmed",
      "reports?|reported|announces?|announced|urges?|urged|calls?|called|accuses?|accused|admits?|admitted",
      "kills?|killed|dies|died|dead|wounds?|wounded|injures?|injured|strikes?|struck|attacks?|attacked",
      "hits?|launch(?:es|ed)?|fires?|fired|shoots?|shot|downs?|downed|intercepts?|intercepted|bombs?|bombed",
      "shells?|shelled|invades?|invaded|seizes?|seized|sinks?|sank|sunk|captures?|captured|clash(?:es|ed)",
      "deploys?|deployed|sends?|sent|orders?|ordered|sanctions?|sanctioned|bans?|banned|blocks?|blocked",
      "halts?|halted|suspends?|suspended|resigns?|resigned|arrests?|arrested|detains?|detained|expels?|expelled",
      "signs?|signed|agrees?|agreed|approves?|approved|rejects?|rejected|condemns?|condemned|threatens?|threatened",
      "meets?|met|backs?|backed|opens?|opened|closes?|closed|reopens?|reopened|evacuates?|evacuated",
      "retaliates?|retaliated|escalates?|escalated|begins?|began|ends?|ended|starts?|started|returns?|returned",
      "holds?|held|conducts?|conducted|stages?|staged|mounts?|mounted|commences?|commenced|kicks?\\s+off|kicked\\s+off",
      "wins?|won|loses?|lost|tests?|tested|test-fires?|unveils?|unveiled|raises?|raised|cuts?|plans?|planned",
      "surges?|plunges?|soars?|jumps?|falls?|fell|rises?|rose|is|are|was|were|has|have|had|will|won't|can't",
    ].join("|") +
    ")\\b",
  "i",
);

function isEventlessHeadline(title: string): boolean {
  if (!ARTICLE_START_RE.test(title)) return false;
  if (/[가-힣\u0590-\u05ff\u0600-\u06ff\u0400-\u04ff]/.test(title)) return false;
  if (title.split(/\s+/).length < 5) return false;
  // 따옴표 속 발언이나 콜론 뒤 사건 설명이 있으면 기사 제목이다
  if (/[:"“”‘]/.test(title)) return false;
  return !HARD_NEWS_VERB_RE.test(title);
}

function kindFromTitle(title: string): LongformNewsKind | null {
  if (!title) return null;
  const label = LABEL_PREFIX_RE.exec(title) ?? LABEL_PREFIX_KO_RE.exec(title);
  if (label) {
    const word = label[0].toLowerCase();
    if (/opinion|op-?ed|editorial|commentary|column|perspective|voice|사설|논설|칼럼|기고|시론|오피니언|만평/.test(word)) {
      return "opinion";
    }
    if (/feature|long[\s-]?read|big read|magazine|르포|기획|특집|심층/.test(word)) return "feature";
    return "analysis";
  }
  for (const [re, kind] of SHAPE_KINDS) if (re.test(title)) return kind;
  if (isEventlessHeadline(title)) return "feature";
  return null;
}

/**
 * 이 기사가 기획·해설·논평인가. 어느 갈래인지까지 돌려주고, 속보면 null.
 *
 * 표지(카테고리 → 주소 → 제목 앞)를 먼저 보고, 없으면 제목 생김새를 본다.
 */
export function classifyLongformNews(input: LongformNewsInput): LongformNewsKind | null {
  return (
    kindFromCategory(input.category) ??
    kindFromLink(input.link) ??
    kindFromTitle((input.title ?? "").replace(/\s+/g, " ").trim())
  );
}

/** 부르는 곳이 읽기 쉽게 쓰는 이름 */
export function isLongformNews(input: LongformNewsInput): boolean {
  return classifyLongformNews(input) !== null;
}

/**
 * 기획·해설 기사를 목록 뒤로 미룬다. 지우지 않는다.
 * 들어온 순서(최신순)는 두 묶음 안에서 그대로 지킨다.
 */
export function demoteLongformNews<T extends LongformNewsInput>(items: T[]): T[] {
  const breaking: T[] = [];
  const longform: T[] = [];
  for (const item of items) (isLongformNews(item) ? longform : breaking).push(item);
  return longform.length > 0 ? [...breaking, ...longform] : items;
}
