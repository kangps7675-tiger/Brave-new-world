/**
 * 속보와 공식 문서가 같은 사안을 말하는가 — 두 글에서 읽은 단서를 한 곳에서 만든다.
 *
 * 사안 유형(`EventFamily`)은 "무엇이 일어났나"를 센다. 지명 하나(hormuz)나 나라 이름 하나(us)만
 * 겹친다고 문서를 붙이면, 딴 날 다른 사안의 성명이나 몇십 년 전 조약이 근거 자리에 앉는다.
 * 그래서 지명·나라·주제와 함께 "같은 종류의 일"이 겹치는지를 교차 조건으로 쓴다.
 *
 * 낱말(`distinctiveTerms`)은 회사·품목·조약 이름처럼 그 사안에만 나오는 말만 센다.
 * 나라 이름과 지명, 어느 문서에나 나오는 말은 빼 둔다 — 그 말들은 어디에나 있어서 단서가 아니다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·React 없음).
 */
import { GAZETTEER } from "@/lib/geo/gazetteer";

/** 사안의 종류. 한 글에서 여러 개가 읽힐 수 있다. */
export type EventFamily =
  | "attack"
  | "seizure"
  | "passage"
  | "sanctions"
  | "nuclear"
  | "talks"
  | "exercise"
  | "cyber"
  | "aid";

const FAMILIES: ReadonlyArray<{ id: EventFamily; re: RegExp }> = [
  // 실제로 때린 일 — 협박·전망("threatens", "could strike")은 여기 넣지 않는다
  {
    id: "attack",
    re: /\b(airstrikes?|strikes?|struck|attacks?|attacked|missiles?|rockets?|drones?|shelling|shelled|bombard(?:ment|ed|ing|s)?|bombed|killed|wounded|casualt(?:y|ies)|blast|explosion|offensive|raid|assassinat(?:ed|ion)s?)\b|공습|공격|피격|미사일|폭격|포격|사망|부상|폭발|攻撃|攻撃を受/i,
  },
  // 배·사람을 붙잡은 일
  {
    id: "seizure",
    re: /\b(seized|seizes|seizure|boarded|boarding|hijack(?:ed|ing|ers?)?|detained|impounded|captured|piracy|tanker|vessel|freighter)\b|나포|억류|피랍|유조선|화물선/i,
  },
  // 해협·길을 막거나 지나간 일
  {
    id: "passage",
    re: /\b(blockade[ds]?|closed|closure|shut|shutdown|halt(?:ed|s)?|suspend(?:ed|s)?|transit|passage|shipping lane|chokepoint|navigation rights|convoy)\b|봉쇄|통항|항행|운항 중단|해협 통과/i,
  },
  {
    id: "sanctions",
    re: /\b(sanctions?|embargo(?:es)?|export controls?|entity list|blacklist(?:ed)?|tariffs?|designat(?:ed|ion)s?)\b|제재|수출통제|관세/i,
  },
  {
    id: "nuclear",
    re: /\b(nuclear|enrichment|uranium|warheads?|iaea|npt|jcpoa|plutonium)\b|핵무기|핵실험|핵협상|핵시설|핵개발|비핵화|우라늄|농축/i,
  },
  {
    id: "talks",
    re: /\b(talks?|negotiat(?:e|ed|ing|ions?)|summit|ceasefire|truce|agreement|mediat(?:e|ed|ion|ors?)|diplomatic)\b|회담|협상|휴전|합의/i,
  },
  {
    id: "exercise",
    re: /\b(drills?|exercises?|mobiliz(?:e|ed|ation)|mobilis(?:e|ed|ation)|deployment|war games)\b|훈련|기동|배치/i,
  },
  { id: "cyber", re: /\b(cyber(?:attack|war|security)?|hack(?:ed|ing|ers?)|ransomware|malware)\b|사이버|해킹/i },
  {
    id: "aid",
    re: /\b(humanitarian|aid convoys?|evacuat(?:e|ed|ion|ions)|refugees?|famine)\b|구호|대피|난민/i,
  },
];

/** 글에서 읽힌 사안 유형. 없으면 빈 배열. */
export function eventFamilies(text: string): EventFamily[] {
  const out: EventFamily[] = [];
  for (const row of FAMILIES) if (row.re.test(text)) out.push(row.id);
  return out;
}

/** 두 글에 함께 나오는 사안 유형. */
export function sharedEventFamilies(a: string, b: string): EventFamily[] {
  const inB = new Set(eventFamilies(b));
  return eventFamilies(a).filter((id) => inB.has(id));
}

/** 사안 유형의 화면 이름 */
export const EVENT_FAMILY_LABELS: Record<EventFamily, { ko: string; en: string }> = {
  attack: { ko: "공격·피해", en: "attack" },
  seizure: { ko: "선박 나포·억류", en: "seizure" },
  passage: { ko: "해협 통항·봉쇄", en: "passage" },
  sanctions: { ko: "제재", en: "sanctions" },
  nuclear: { ko: "핵", en: "nuclear" },
  talks: { ko: "회담·휴전", en: "talks" },
  exercise: { ko: "훈련·기동", en: "exercise" },
  cyber: { ko: "사이버", en: "cyber" },
  aid: { ko: "구호·대피", en: "aid" },
};

/**
 * 어느 문서 제목에나 나오는 말 — "같은 단어"로 세지 않는다.
 * 여기에 나라 이름과 지명은 따로(GAZETTEER에서) 뺀다.
 */
const STOP = new Set(
  (
    "statement joint declaration communique readout factsheet fact sheet press release remarks meeting " +
    "united states state american department secretary president minister ministry foreign affairs office " +
    "government federal national international general council committee regarding concerning following between " +
    "about after before their there which would should could where these those other under against during " +
    "india indian france french germany german turkey turkish britain british european union nato " +
    "rule rules notice final proposed order orders action actions request comment comments agency program " +
    "announces announced announces says said new first second third week month year today " +
    "security maritime shipping regional global official officials spokesperson spokesman " +
    "military defense defence forces force report reports update statement statements"
  ).split(/\s+/),
);

/** 나라·지명 낱말 — 겹쳐도 단서로 세지 않는다(지명 단서는 태그가 따로 센다) */
const PLACE_WORDS: ReadonlySet<string> = (() => {
  const out = new Set<string>();
  for (const entry of GAZETTEER) {
    for (const alias of [entry.id, ...entry.aliases]) {
      for (const word of alias.toLowerCase().split(/[^a-z]+/)) {
        if (word.length >= 3) out.add(word);
      }
    }
  }
  for (const word of "russia russian china chinese iran iranian israel israeli ukraine ukrainian korea korean japan japanese".split(" ")) {
    out.add(word);
  }
  return out;
})();

/**
 * 그 사안에만 나오는 낱말 — 5글자 이상, 흔한 말·지명·나라 이름 제외.
 * 회사명(Rosneft), 품목(petroleum), 조약 이름(new start) 같은 말이 남는다.
 */
export function distinctiveTerms(text: string): Set<string> {
  const out = new Set<string>();
  for (const match of text.toLowerCase().matchAll(/[a-z][a-z-]{4,}/g)) {
    const word = match[0];
    if (STOP.has(word) || PLACE_WORDS.has(word)) continue;
    out.add(word);
  }
  return out;
}

/** 두 글에 함께 나오는 고유 낱말. 문서 제목 쪽 기준. */
export function sharedDistinctiveTerms(text: string, other: string): string[] {
  const own = distinctiveTerms(other);
  return [...distinctiveTerms(text)].filter((word) => own.has(word));
}

/** 날짜 문자열(YYYY-MM-DD)과 기준 시각의 거리(일). 읽을 수 없으면 null. */
export function daysFrom(at: number, date: string | null | undefined): number | null {
  if (!date || !Number.isFinite(at)) return null;
  const parsed = Date.parse(date.length === 10 ? `${date}T00:00:00Z` : date);
  if (!Number.isFinite(parsed)) return null;
  return Math.abs(parsed - at) / 86_400_000;
}
