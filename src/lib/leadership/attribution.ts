import type { CountryId, Leader, LeaderMention, LeadershipFeedItem } from "./types";
import { aliasAllowed } from "./disambiguate";
import { normalizeText } from "./trends";
import { isChinaSeniorWatchActivity } from "./chinaSeniorWatch";

/**
 * 인물 정밀 보고서에 넣을 기록을 가린다.
 *
 * 기사 제목에 이름이 적혀 있다는 것만으로는 그 사람이 한 말도, 한 일도 아니다.
 * 여기서는 제목에서 그 사람이 「주어」로 나온 것만 골라 세 갈래로 나눈다.
 *  - 발언: 그 사람이 실제로 말한 것(따옴표 인용, "~가 말했다·밝혔다", 연설·기자회견)
 *  - 동향: 그 사람이 한 행동(방문·참석·회담·통화·서명·임명 같은 보도)
 *  - 문서: 그 사람이 낸 공식 문서. 그 사람 나라 정부가 직접 낸 것만 받는다.
 *    서명자까지 확인되는 곳(미국 대통령 행정명령 등)은 그대로 받고, 나머지 나라는
 *    주무부처가 낸 후속 팩트시트·성명·보도자료로 대신하며 「부처 발표」로 따로 표시한다.
 * 이름이 남의 발언 속에 나오거나(목적어), 직책만 나온 기사는 어느 갈래에도 넣지 않는다.
 */

export type RecordKind = "statement" | "activity" | "document";

export type PersonRecord = {
  id: string;
  kind: RecordKind;
  at: string;
  source: string;
  title: string;
  url: string;
  /** 기사·문서의 발췌. 출처가 준 것만 싣고, 없으면 비운다 */
  summary?: string;
  /** 화면 언어로 옮긴 제목·발췌. 옮기지 못했으면 비어 있고 화면은 원문을 보여준다 */
  translatedTitle?: string;
  translatedSummary?: string;
  /** 위 번역의 언어 */
  translatedLang?: "ko" | "en";
  /** 문서가 이 사람 이름이 아니라 소속 부처 이름으로 잡혔을 때 true */
  byMinistry?: boolean;
};

/** 문서 발행처 id → 조직도 나라 id. 나라 정부가 직접 낸 문서만 그 나라 인물의 문서가 된다 */
const ISSUER_COUNTRY: Record<string, CountryId> = {
  us: "us",
  gb: "uk",
  kr: "kr",
  jp: "jp",
  cn: "cn",
  ru: "ru",
  ir: "ir",
  il: "il",
  de: "de",
  fr: "fr",
  in: "in",
  tr: "tr",
  sa: "sa",
  ae: "ae",
  nato: "nato",
  un: "un",
  iaea: "iaea",
  eu: "eu",
  opec: "opec",
  imf: "imf",
  imo: "imo",
};

/** 말한 기록: "~가 말했다/밝혔다", 영어 says/warned 같은 동사 */
const SPEECH_VERB =
  /(말했|말한|밝혔|밝힌|강조했|강조한|주장했|경고했|경고한|언급했|촉구했|비판했|반박했|부인했|약속했|다짐했|선언했|공언했|질타했|역설했|시사했|발표했|발표한|공개했|공개한|제안했|제안한|요구했|요구한|지적했|지적한|설명했|설명한|규탄했|호소했|항의했|\b(says?|said|warns?|warned|claims?|claimed|states?|stated|vows?|vowed|urges?|urged|insists?|insisted|tells?|told|denies|denied|declares?|declared|pledges?|pledged|slams?|slammed|rejects?|rejected|threatens?|threatened|responds?|responded|speech|remarks|addresses|addressed|announces?|announced|unveils?|unveiled|reaffirm(s|ed)?|reiterat(e|es|ed)|underscor(e|es|ed)|stress(es|ed)?|signals?|signaled|denounces?|denounced|condemns?|condemned|accuses?|accused|demands?|demanded|calls? (for|on)|called (for|on)|confirms?|confirmed|acknowledg(e|es|ed)|admits?|admitted|concedes?|conceded|maintains?|maintained|argues?|argued|criticiz(e|es|ed)|blames?|blamed|hails?|hailed|praises?|praised|defends?|defended|dismiss(es|ed)?|backs?|backed|opposes?|opposed|writes|wrote|posts?|posted|tweets?|tweeted|delivers?|delivered|touts?|touted)\b|연설|기자회견|인터뷰)/;

/**
 * 직접 인용을 여는 부호. ASCII 작은따옴표와 ’는 소유격에도 쓰여 뺀다.
 * 이름 앞에 이미 따옴표가 열려 있으면 이름 뒤의 따옴표는 닫는 부호다. 그때는 그 사람 말이 아니다.
 * ("[G20정상회의 D-3]「日다카이치, 미중회담 전 트럼프와 접촉 모색」"은 트럼프가 한 말이 아니다)
 */
const QUOTE = /["“”「『‘’」』]/;
/** 이름 뒤 이 글자 수 안에 인용부호가 열려야 그 사람 말로 본다 */
const QUOTE_GAP = 40;

/** 영문 축약·소유격의 ’(won’t, Trump’s)는 인용부호가 아니다. 글자 사이의 ’는 지운 뒤 센다 */
function quoteMarks(text: string): string {
  return text.replace(/([A-Za-z])[’']/g, "$1");
}

function insideQuote(text: string): boolean {
  const found = quoteMarks(text).match(new RegExp(QUOTE.source, "g"));
  return found !== null && found.length % 2 === 1;
}

/** 한 일: 방문·회담·서명 같은 행동 */
const ACTIVITY_VERB =
  /(방문|참석|회담|만났|만나|면담|통화|서명|도착|출국|귀국|순방|회동|주재|시찰|참관|임명|해임|사임|퇴진|접견|협상|체결|소집|개최|취임|선출|환담|만찬|공동기자회견|\b(visits?|visited|meets?|met|meeting|signs?|signed|attends?|attended|arrives?|arrived|hosts?|hosted|holds?|held|chairs?|chaired|travels?|traveled|travelled|departs?|inspects?|appoints?|appointed|sacks?|sacked|resigns?|resigned|receives?|received|welcomes?|welcomed|talks|call|dials?|lands?|landed|tours?|toured|awards?|awarded|greets?|greeted|inaugurat\w+|ratif\w+|launches?|launched|oversees|convenes?)\b)/;

/** 상대가 있는 행동은 이름이 동사 뒤에 와도 둘 다 한 일로 본다("시진핑, 푸틴과 회담") */
const BILATERAL_VERB = /(회담|만났|만나|면담|통화|회동|접견|협상|\b(meets?|met|meeting|talks|call|dials?|receives?|received|welcomes?|welcomed|hosts?|hosted)\b)/;

/** 이름과 동사가 이만큼 이내로 붙어 있어야 같은 주어 문장으로 본다 */
const NEAR = 60;

/**
 * 이름 앞쪽에 다른 사람이 말하는 동사가 붙은 제목. 이때 이름은 그 사람의 말 속 목적어다.
 *  - "Harry Enten Reveals How Donald Trump Just ‘Made History’ In The Worst Possible Way"
 *  - "What did Marco Rubio say about a potential 2028 presidential run?"
 *  - "Ana Navarro Flames Marco Rubio Over Disturbing New Look"
 * 제목 앞쪽이라는 조건은 붙이지 않는다. 말하는 동사 바로 뒤에 이름이 오면 그 이름이 주어일 수 없다.
 */
const SPEAKER_BEFORE_NAME =
  /\b(says?|said|asks?|asked|tells?|told|reveals?|revealed|explains?|explained|shows?|showed|weighs? in|weighed in|reacts?|reacted|responds?|responded|mocks?|mocked|blasts?|blasted|slams?|slammed|prais\w+|congratulat\w+|accus\w+|blam\w+|quot\w+|cit\w+|fact-?checks?|flames?|flamed|questions?|questioned)\b[^.!?]{0,45}$/i;

/** 다른 사람이 이 사람을 두고 쓴 해설·질문형 제목. 화면에 넣으면 그 사람의 기록으로 잘못 읽힌다 */
const COMMENTARY_BEFORE = /\b(what|why|how|when|where|who|whether)\s+(did|does|do|is|are|was|were|has|have|will|can|should)\b[^?]{0,45}$/i;
/** 해설·팩트체크·패러디 표시가 붙은 제목은 그 사람의 발언·동향이 아니다 */
const COMMENTARY_TITLE = /\b(fact ?check|fake (video|tweet|post)|parody|satire|opinion|analysis|explainer|commentary|takeaways?)\b|(사설|칼럼|논평)/i;

/**
 * 「트럼프와 회담」처럼 이름 뒤에 「와/과」가 붙으면 그 이름은 만남의 상대다. 회담의 주어는 다른 사람이다.
 * 두 사람이 함께 한 일을 놓칠 수 있지만, 남의 일을 이 사람 동향으로 싣는 쪽이 더 나쁘다.
 */
const OBJECT_MEETING = /^(와|과)\s*(의\s*)?[^,.;]{0,8}?(회담|만남|정상회담|통화|접견|협상|대화|면담)/;

const HANGUL = /[가-힣]/;

/**
 * 모든 나라 인물의 발언·동향에서 뺄 국내 정치 소식. 이름을 검색하면 지지율·수사·공천 같은 정치 기사가 같이 나오는데,
 * 그 사람이 한 말이나 일이 아니라 그 사람을 두고 벌어지는 정치 공방이다.
 */
const KR_POLITICS_NOISE =
  /(지지율|여론조사|공천|경선|당권|당대표|전당대회|탄핵|내란|특검|수사|기소|재판|영장|구속|압수수색|의혹|논란|폭로|고발|고소|비리|뇌물|스캔들|총선|지방선거|보궐선거|출마|불출마|선거운동|후원금|\b(approval rating|poll(s|ing)?|impeach\w*|indict\w*|scandal|lawsuit|sued?|primary election|re-?election|election campaign|corruption probe|probe into)\b)/i;

/** 이름이 제목에서 처음 나오는 자리. 영어 낱말은 단어 경계, 두 글자 한글은 낱말 꼬리를 본다 */
function findName(haystack: string, leader: Leader): { start: number; end: number } | null {
  let best: { start: number; end: number } | null = null;
  for (const alias of leader.aliases) {
    const term = normalizeText(alias);
    if (!term) continue;
    if (!aliasAllowed(leader.id, term, haystack)) continue;
    const asciiLeft = /[a-z0-9]/.test(term[0] ?? "");
    const asciiRight = /[a-z0-9]/.test(term[term.length - 1] ?? "");
    const shortHangul = term.length <= 2 && HANGUL.test(term);
    let from = 0;
    while (from <= haystack.length) {
      const at = haystack.indexOf(term, from);
      if (at < 0) break;
      const before = at > 0 ? haystack[at - 1] : undefined;
      const after = haystack[at + term.length];
      const leftOk = (!asciiLeft || before === undefined || !/[a-z0-9]/.test(before)) && !(shortHangul && before !== undefined && HANGUL.test(before));
      const rightOk = !asciiRight || after === undefined || !/[a-z0-9]/.test(after);
      if (leftOk && rightOk) {
        if (!best || at < best.start) best = { start: at, end: at + term.length };
        break;
      }
      from = at + 1;
    }
  }
  return best;
}

/**
 * 이름 뒤 동사. 붙임표로 이어진 낱말("Trump-backed bill")은 동사가 아니라 형용사라 건너뛴다.
 */
function verbAfter(haystack: string, from: number, pattern: RegExp): RegExpExecArray | null {
  const slice = haystack.slice(from, from + NEAR);
  const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
  let found: RegExpExecArray | null;
  while ((found = re.exec(slice))) {
    const before = found.index > 0 ? slice[found.index - 1] : "";
    const after = slice[found.index + found[0].length] ?? "";
    if (before !== "-" && after !== "-") return found;
    if (re.lastIndex === found.index) re.lastIndex += 1;
  }
  return null;
}

/**
 * 이름이 제목의 주어 자리인지 가리는 추가 조건. 이름 검색 결과는 이 사람이 목적어·소유격으로 나온 기사가 많아서 속보보다 엄격해야 한다.
 *  - 소유격(「Trump’s push」)은 그 사람이 한 일이 아니라 남이 그 사람의 무엇을 두고 한 말이다.
 *  - 이름이 제목 앞쪽(30자 안)에 있어야 한다. 뒤에 있어도 바로 「, Merz Says」처럼 말하는 동사가 붙은 발언은 받는다.
 *  - 동향은 한 일이어야 한다. 「없다·계획·예정·will·may」처럼 아직 하지 않았거나 하지 않는다는 제목은 뺀다.
 */
const NOT_DONE = /(\b(no|not|never|won't|can't|cannot|will|would|could|may|might|plans? to|set to|expected to|likely to)\b|없다|않|계획|예정|전망|가능성|할 듯|할 것|할 수|못|앞두|앞둔|앞서|앞에|\s앞(?![가-힣]))/;

function isSomebodyElsesLine(haystack: string, name: { start: number; end: number }): boolean {
  const before = haystack.slice(0, name.start);
  return SPEAKER_BEFORE_NAME.test(before) || COMMENTARY_BEFORE.test(before);
}

function isSubjectPosition(haystack: string, name: { start: number; end: number }, kind: "statement" | "activity"): boolean {
  const after = haystack.slice(name.end, name.end + 3);
  if (/^['’]s\b/.test(after) || /^['’]\s/.test(after)) return false;
  if (name.start <= 30) return true;
  // 뒤쪽에 있으면 이름 바로 뒤에 말하는 동사가 붙은 발언만("…, Merz Says")
  return kind === "statement" && SPEECH_VERB.test(haystack.slice(name.end, name.end + 14));
}

/** 제목 한 줄에서 이 사람이 한 말인지, 한 일인지 가른다. 아니면 null */
export function classifyHeadline(title: string, leader: Leader): "statement" | "activity" | null {
  const haystack = normalizeText(title);
  const name = findName(haystack, leader);
  if (!name) return null;
  if (KR_POLITICS_NOISE.test(haystack)) return null;
  if (COMMENTARY_TITLE.test(haystack)) return null;
  if (isSomebodyElsesLine(haystack, name)) return null;
  // 중국 최고위급: 전구·로켓군 시찰, 정치국·중앙군사위 회의, 순방, 숙청·부재 표현은 「한 일」로 잡는다
  let kind = rawKind(haystack, name);
  if (!kind && leader.country === "cn" && isChinaSeniorWatchActivity(haystack)) kind = "activity";
  if (!kind || !isSubjectPosition(haystack, name, kind)) return null;
  if (kind === "activity" && NOT_DONE.test(haystack)) return null;
  if (kind === "activity" && OBJECT_MEETING.test(haystack.slice(name.end, name.end + 24))) return null;
  return kind;
}

function rawKind(haystack: string, name: { start: number; end: number }): "statement" | "activity" | null {
  // 이름 바로 뒤의 콜론("트럼프: …") 또는 이름 뒤 40자 안에서 여는 따옴표가 나오면 그 사람의 말이다
  const rest = haystack.slice(name.end, name.end + NEAR);
  if (/^\s*[:：]/.test(rest)) return "statement";
  if (quoteMarks(rest.slice(0, QUOTE_GAP)).match(QUOTE) && !insideQuote(haystack.slice(0, name.start))) return "statement";

  if (verbAfter(haystack, name.end, SPEECH_VERB)) return "statement";
  if (verbAfter(haystack, name.end, ACTIVITY_VERB)) return "activity";

  // 상대가 있는 행동은 이름이 동사 뒤에 와도 된다("Xi meets Putin"). 단 「회담 전·앞」은 아직 한 일이 아니다
  const bilateral = BILATERAL_VERB.exec(haystack);
  if (bilateral && bilateral.index < name.start && name.start - bilateral.index <= NEAR) {
    const gap = haystack.slice(bilateral.index + bilateral[0].length, name.start);
    if (!/(전|직전|앞|앞서|앞두|예정|계기)/.test(gap)) return "activity";
  }
  return null;
}

/** 문서가 이 인물의 나라 정부가 직접 낸 것인가 */
function issuedByOwnCountry(item: LeadershipFeedItem, leader: Leader): boolean {
  if (!item.issuerId) return false;
  return ISSUER_COUNTRY[item.issuerId] === leader.country;
}

/** 미국 대통령이 서명해 내는 문서. 제목에 서명 문서 이름이 들어 있다 */
const SIGNED_BY_HEAD = /(executive order|proclamation|presidential memorandum|national security (presidential )?memorandum)/i;

/** 문서 한 건이 이 사람의 문서인지. 아니면 null */
export function classifyDocument(item: LeadershipFeedItem, leader: Leader, via: LeaderMention["via"]): PersonRecord["kind"] | null {
  if (item.kind !== "doc") return null;
  if (!issuedByOwnCountry(item, leader)) return null;
  // 공식 연설·기자회견 기록은 그 사람이 한 말이다
  if (item.docKind === "remarks") return via === "name" ? "statement" : null;
  if (via === "name") return "document";
  if (leader.tier === 0 && leader.country === "us" && SIGNED_BY_HEAD.test(item.title)) return "document";
  // 이름 없이 부처 이름으로 잡힌 문서는 서명자를 모른다. 주무부처 후속 발표로만 싣는다
  return "document";
}

/** 최근 기록 중에서 이 사람이 직접 한 것만 갈래별로 모은다. 갈래마다 최신순 `perKind`건까지 */
export function recordsFor(
  mentions: readonly LeaderMention[],
  leader: Leader,
  perKind = 3,
): Record<RecordKind, PersonRecord[]> {  const out: Record<RecordKind, PersonRecord[]> = { statement: [], activity: [], document: [] };
  for (const mention of mentions) {
    const { item, via } = mention;
    if (item.kind === "report") continue;
    let kind: RecordKind | null;
    let byMinistry = false;
    if (item.kind === "doc") {
      kind = classifyDocument(item, leader, via);
      byMinistry = via === "post" && kind === "document" && !(leader.tier === 0 && SIGNED_BY_HEAD.test(item.title));
    } else if (via === "name") {
      kind = classifyHeadline(item.title, leader);
    } else {
      kind = null;
    }
    if (!kind || out[kind].length >= perKind) continue;
    out[kind].push({
      id: `${item.kind}-${item.id}`,
      kind,
      at: item.at,
      source: item.source,
      title: item.title,
      url: item.url,
      ...(item.summary ? { summary: item.summary } : {}),
      ...(byMinistry ? { byMinistry: true } : {}),
    });
  }
  return out;
}
