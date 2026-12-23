/**
 * 속보·보고서에 관보·연구글을 붙이는 공통 기준.
 *
 * 심층 보고서와 사건 카드·양피지 사건 파일이 같은 규칙을 쓴다. 따로 만들면 한쪽만 느슨해져
 * 같은 사건에 화면마다 다른 근거가 붙는다.
 *
 *  1. 범용 낱말은 세지 않는다. `military`·`security`·`report`·`statement`처럼 어느 사건 기사에나
 *     나오는 말만 겹치는 글은 같은 사안을 다룬 것이 아니다.
 *  2. 지명·인물·기관·구체적 사안 낱말(핵심어)이 MIN_SHARED_CORE_TERMS개 이상 겹쳐야 한다.
 *     기준 글에 핵심어가 모자라도 MIN_SHARED_CORE_FLOOR 아래로는 내리지 않는다 — 번역문만 있는
 *     짧은 속보에서 영어 낱말 하나만 겹쳐도 붙던 구멍을 막는다.
 *  3. 지역·주체가 다른 전선을 가리키면 낱말이 겹쳐도 붙이지 않는다
 *     (예멘·이란·호르무즈 ≠ 우크라이나·러시아, 대만·중국 ≠ 한반도·북한).
 *  4. 사건 시각 앞뒤 MATCH_WINDOW_DAYS일 밖의 자료는 붙이지 않는다. 다만 조약·관보처럼
 *     세상에 서 있는 규범은 나이로 자르지 않는다 — 오늘 사건의 배경이 되는 문서다.
 *  5. 위 기준을 넘는 자료가 없으면 빈 자리는 비워 둔다. 비슷한 분야라는 이유로 채우지 않는다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·React·저장소 없음).
 */

/** 같은 사안으로 보려면 핵심어가 이만큼은 겹쳐야 한다 */
export const MIN_SHARED_CORE_TERMS = 3;

/**
 * 기준 글에 핵심어가 모자라도 이 아래로는 낮추지 않는다.
 * 예전에는 기준 글의 핵심어가 1개면 필요한 겹침도 1개가 되어, 영어 낱말 하나(iran)만 겹쳐도
 * 모든 문서·분석 글이 붙었다. 핵심어가 1개뿐인 글에는 아무것도 붙이지 않는 편이 맞다.
 */
export const MIN_SHARED_CORE_FLOOR = 2;

/** 사건 시각 앞뒤 이만큼 안의 자료만 같은 시기로 본다 */
export const MATCH_WINDOW_DAYS = 30;

const DAY_MS = 86_400_000;

/**
 * 어느 사건에나 나오는 범용 낱말. 이 말만 겹치는 글은 겹침으로 세지 않는다.
 * 목록은 소문자로 맞추고 복수형도 함께 넣어 둔다(정규화는 canonicalTerm이 한다).
 */
const GENERIC_WORDS = (
  "military defense defence security report war conflict government official statement maritime forces force " +
  "attack global region regional tension naval crisis policy strategy national international state power world " +
  "news update brief briefing issue analysis source country according " +
  "operation operations force deployment exercise drill drills mission missions activity activities"
).split(/\s+/);

/** significantTerms와 같은 꼴로 낱말을 맞춘다(복수형 s 하나를 걷는다) */
export function canonicalTerm(word: string): string {
  const w = word.toLowerCase().trim();
  return w.length > 5 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;
}

const GENERIC_TERMS: ReadonlySet<string> = new Set(GENERIC_WORDS.flatMap((w) => [w, canonicalTerm(w)]));

export function isGenericTerm(word: string): boolean {
  return GENERIC_TERMS.has(canonicalTerm(word));
}

/**
 * 글에서 지명·인물·기관·구체적 사안 낱말만 남긴다.
 * 네 자 이상인 영어 낱말만 본다(두세 자 약어는 너무 흔하다).
 */
export function coreTerms(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().match(/[a-z][a-z-]{3,}/g) ?? []) {
    const word = canonicalTerm(raw);
    if (!GENERIC_TERMS.has(word)) out.add(word);
  }
  return out;
}

function asTerms(value: string | ReadonlySet<string>): Set<string> {
  return typeof value === "string" ? coreTerms(value) : new Set(value);
}

/** 두 글에 함께 나오는 핵심어(정규화된 꼴) */
export function sharedCoreTerms(a: string | ReadonlySet<string>, b: string | ReadonlySet<string>): string[] {
  const ta = asTerms(a);
  const tb = asTerms(b);
  return [...ta].filter((term) => tb.has(term));
}

/**
 * 기준 글에 있는 핵심어가 3개보다 적으면, 있는 핵심어가 모두 겹쳐야 한다(최소 둘).
 * 짧은 속보 제목("Strike in Gaza")에는 핵심어가 두 개뿐이라 3개를 요구하면 어떤 문서도 붙지 않는다.
 * 다만 핵심어가 하나뿐인 글은 어느 문서와도 맞물리지 않는다 — 낱말 하나로 잇는 것은 추측이다.
 * (기준 글은 번역문만 넘기지 말고 원문 영어 제목·본문까지 넘긴다 — `lib/news/matchText`)
 */
export function coreOverlapNeeded(text: string | ReadonlySet<string>): number {
  const size = asTerms(text).size;
  if (size === 0) return 0;
  return Math.min(MIN_SHARED_CORE_TERMS, Math.max(MIN_SHARED_CORE_FLOOR, size));
}

/** 공통 기준을 넘는 핵심어 겹침인가. 범용 낱말뿐인 글은 어떤 자료와도 맞물리지 않는다 */
export function coreOverlapPasses(
  text: string | ReadonlySet<string>,
  other: string | ReadonlySet<string>,
): boolean {
  const needed = coreOverlapNeeded(text);
  if (needed === 0) return false;
  return sharedCoreTerms(text, other).length >= needed;
}

type FrontId =
  | "middle-east"
  | "ukraine"
  | "taiwan"
  | "korea"
  | "south-asia"
  | "caucasus"
  | "sahel"
  | "latin-america";

/**
 * 지역·주체 신호. 예멘·이란·호르무즈, 우크라이나·러시아, 대만·중국, 한반도·북한처럼
 * 서로 다른 전선을 가리키는 두 글은 낱말 몇 개를 같이 써도 같은 사안이 아니다.
 * 세 글자 약어(PLA·DPRK)까지 잡으려고 넉 자 미만 낱말도 넣는다.
 */
const FRONT_TERMS: Record<FrontId, readonly string[]> = {
  "middle-east": [
    "israel", "israeli", "iran", "iranian", "tehran", "yemen", "yemeni", "houthi", "houthis", "hormuz",
    "gaza", "hamas", "hezbollah", "lebanon", "lebanese", "syria", "syrian", "damascus", "iraq", "iraqi",
    "baghdad", "saudi", "riyadh", "emirates", "emirati", "qatar", "doha", "bahrain", "kuwait", "oman",
    "suez",
  ],
  ukraine: [
    "ukraine", "ukrainian", "russia", "russian", "moscow", "kremlin", "kyiv", "kiev", "crimea", "donbas",
    "donetsk", "luhansk", "kharkiv", "odesa", "odessa", "zaporizhzhia", "kursk", "belgorod",
  ],
  taiwan: ["taiwan", "taiwanese", "taipei", "china", "chinese", "beijing", "pla", "prc"],
  korea: ["korea", "korean", "pyongyang", "seoul", "dprk", "dmz", "kaesong", "panmunjom"],
  "south-asia": ["india", "indian", "pakistan", "pakistani", "kashmir", "delhi", "islamabad", "rawalpindi"],
  caucasus: ["armenia", "armenian", "azerbaijan", "azerbaijani", "yerevan", "baku", "karabakh", "nagorno"],
  sahel: ["sahel", "mali", "niger", "burkina", "sudan", "khartoum", "ethiopia", "somalia", "chad", "nigeria"],
  "latin-america": ["venezuela", "venezuelan", "caracas", "maduro", "guyana", "essequibo", "colombia", "haiti"],
};

function wordsOf(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? []) out.add(raw);
  return out;
}

/** 글에서 읽히는 지역·전선 */
export function frontsOf(text: string): Set<FrontId> {
  const words = wordsOf(text);
  const out = new Set<FrontId>();
  for (const [id, terms] of Object.entries(FRONT_TERMS) as Array<[FrontId, readonly string[]]>) {
    if (terms.some((term) => words.has(term))) out.add(id);
  }
  return out;
}

/** 두 글이 서로 다른 지역·전선을 가리키는가. 한쪽에 지역 신호가 없으면 단정하지 않는다 */
export function regionMismatch(a: string, b: string): boolean {
  const fa = frontsOf(a);
  const fb = frontsOf(b);
  if (fa.size === 0 || fb.size === 0) return false;
  for (const id of fa) if (fb.has(id)) return false;
  return true;
}

function refTime(at: number | string | null | undefined): number {
  if (typeof at === "number") return Number.isFinite(at) ? at : NaN;
  if (!at) return NaN;
  return Date.parse(at);
}

/**
 * 사건 시각 앞뒤 MATCH_WINDOW_DAYS 안의 자료인가.
 * 기준 시각을 모르면 날짜로 자르지 않고, 자료 날짜를 모르면 같은 시기라고 말할 수 없으므로 붙이지 않는다.
 */
export function withinMatchWindow(
  iso: string | null | undefined,
  at: number | string | null | undefined,
  days = MATCH_WINDOW_DAYS,
): boolean {
  const ref = refTime(at);
  if (!Number.isFinite(ref)) return true;
  const time = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(time)) return false;
  return Math.abs(time - ref) <= days * DAY_MS;
}

/** 이 주소의 문서는 날짜와 상관없이 「서 있는 규범」으로 본다(관보·법령 원문) */
const STANDING_HOST =
  /(^|\.)(federalregister\.gov|govinfo\.gov|eur-lex\.europa\.eu|gwanbo\.go\.kr|legislation\.gov\.uk|gesetze-im-internet\.de|legifrance\.gouv\.fr|law\.go\.kr)$/i;

/**
 * 조약·관보처럼 세상에 서 있는 규범인가 — 오늘 사건과의 관련만 따지고 나이로 자르지 않는 대상.
 * 자동 수집 문서(`PolledDoc`)와 사람이 고른 문서(`OfficialDocMeta`) 모두에 쓴다.
 */
export function isStandingMeta(doc: { kind: string; url?: string | null; sourceUrl?: string | null }): boolean {
  if (doc.kind === "treaty" || doc.kind === "gazette") return true;
  const url = doc.url || doc.sourceUrl || "";
  try {
    return STANDING_HOST.test(new URL(url).hostname);
  } catch {
    return false;
  }
}
