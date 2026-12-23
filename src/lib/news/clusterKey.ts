/**
 * 같은 사건으로 묶는 열쇠 — 속보 판정(배지)과 사건 배지 적중률 기록이 같은 함수를 쓴다.
 *
 * 제목에서 4글자 넘는 낱말을 앞쪽부터 최대 6개 골라 정렬해 잇는다. 소문자·영숫자만 남기므로
 * 번역 전 원문(영어) 제목으로 계산해야 배지 계산(`pipeline.ts`)과 값이 같아진다.
 */
export function newsClusterKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3)
    .slice(0, 6)
    .sort()
    .join("-");
}

/** 같은 사건 판단에서 낱말로 치지 않는 흔한 말 — 나라 이름·보도 동사·접속어 */
const GROUPING_STOPWORDS = new Set([
  "says", "said", "after", "with", "from", "that", "this", "over", "into", "amid", "about", "their", "them",
  "been", "were", "will", "would", "could", "have", "more", "than", "news", "live", "update", "updates",
  "latest", "report", "reports", "reported", "video", "photo", "photos", "what", "when", "where", "which",
  "russia", "russian", "ukraine", "ukrainian", "israel", "israeli", "iran", "iranian", "china", "chinese",
  "attack", "attacks", "strike", "strikes", "killed", "dead", "wounded", "injured", "hits", "hit",
  // 날짜 낱말 — 연구소 일일 보고서는 제목이 «X Update, December 22, 2026»꼴이라 날짜만 겹쳐도
  // 서로 다른 지역 보고서가 한 사건이 됐다(2026-12-23: ISW 이란 보고서와 Critical Threats 에티오피아 보고서)
  "january", "february", "march", "april", "june", "july", "august", "september", "october", "november",
  "december", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "today",
  "yesterday", "tonight", "week", "weekly", "daily",
]);

/** 꼴을 맞춘 금액 낱말(「70b」) */
const MONEY_TOKEN = /^\d+(?:\.\d+)?[bmt]$/;

/** 연도(1900~2099)도 날짜 낱말로 본다 */
const YEAR_TOKEN = /^(?:19|20)\d{2}$/;

/** 같은 사건으로 묶는 시간 폭 — 시작값 */
export const SAME_EVENT_WINDOW_MS = 6 * 60 * 60_000;
/** 겹쳐야 하는 낱말 수와 작은 쪽 대비 비율 — 시작값 */
export const SAME_EVENT_MIN_SHARED = 2;
export const SAME_EVENT_MIN_RATIO = 0.6;

export function eventTokens(title: string): Set<string> {
  const out = new Set<string>();
  // 금액은 꼴을 맞춘다 — 「$70bn」·「$70B」·「$70 billion」을 같은 낱말 「70b」로(22차 점검: 엔비디아 투자 기사 중복)
  const money = title
    .toLowerCase()
    .replace(/\$\s?(\d+(?:\.\d+)?)\s?(?:bn|b|billion)\b/g, " $1b ")
    .replace(/\$\s?(\d+(?:\.\d+)?)\s?(?:mn|m|million)\b/g, " $1m ")
    .replace(/\$\s?(\d+(?:\.\d+)?)\s?(?:tn|t|trillion)\b/g, " $1t ");
  for (const raw0 of money.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/)) {
    if (!raw0) continue;
    if (MONEY_TOKEN.test(raw0)) {
      out.add(raw0);
      continue;
    }
    // invested·investment·investments → invest
    const raw = /^[a-z]{7,}$/.test(raw0) ? raw0.replace(/(?:ments?|ed)$/, "") : raw0;
    // 영문·숫자 낱말은 4자 이상, 한글·히브리어 같은 다른 문자는 2자 이상을 낱말로 센다
    const latin = /^[a-z0-9]+$/.test(raw);
    if (latin ? raw.length <= 3 || GROUPING_STOPWORDS.has(raw) || YEAR_TOKEN.test(raw) : raw.length < 2) continue;
    // 복수형 s를 떼어 «apartment»와 «apartments»를 같은 낱말로 본다
    out.add(latin && raw.length > 4 && raw.endsWith("s") ? raw.slice(0, -1) : raw);
  }
  return out;
}

/**
 * 묶음 열쇠. `newsClusterKey`는 영문·숫자만 남기므로 한글·히브리어 제목은 열쇠가 비고, 영문 낱말이
 * 하나뿐인 제목(«NATO»)도 서로 다른 사건이 같은 열쇠가 된다. 그런 제목은 열쇠를 제목 자체로 만들어
 * 우연히 한 사건으로 묶이지 않게 한다(2026-12-23 점검: 연합뉴스 북한-일본 기사와 Walla 이스라엘 시위 기사가
 * 한 사건으로 묶여 «확인, 6곳»이 떴다).
 */
export function eventGroupKey(title: string): string {
  const own = newsClusterKey(title);
  if (own.split("-").filter(Boolean).length >= 2) return own;
  const normalized = title.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  return `u:${normalized}`;
}

export function isSameEventTitles(a: Set<string>, b: Set<string>): boolean {
  const smaller = Math.min(a.size, b.size);
  if (smaller === 0) return false;
  let shared = 0;
  let sharedMoney = false;
  for (const t of a) {
    if (!b.has(t)) continue;
    shared += 1;
    if (MONEY_TOKEN.test(t)) sharedMoney = true;
  }
  // 같은 금액과 낱말 둘 이상을 같이 쓰면 같은 사건으로 본다(같은 날 같은 회사의 같은 금액 기사)
  if (sharedMoney && shared >= 3) return true;
  return shared >= SAME_EVENT_MIN_SHARED && shared / smaller >= SAME_EVENT_MIN_RATIO;
}

/**
 * 제목이 다른 매체의 같은 사건을 한 묶음으로 잇는다.
 * `newsClusterKey`는 제목 앞 낱말 6개가 통째로 같아야 묶여, 같은 공격을 다르게 쓴 두 매체가 따로 서서
 * 둘 다 «단독 보도»로 읽혔다(2026-12-23 점검: 키이우 아파트 공격, Ukrinform과 Ukrainska Pravda).
 *
 * 두 기사가 의미 있는 낱말을 2개 이상, 작은 쪽의 60% 이상 공유하고 발행이 6시간 안이면 같은 사건이다.
 * 묶음 대표는 처음 만난 기사이고, 낱말 비교는 대표하고만 한다(체인으로 번지지 않게). 대표가 없으면
 * 예전 열쇠(`newsClusterKey`)를 그대로 쓴다. 반환은 입력 순서와 같은 열쇠 배열이다.
 */
export function groupSameEventKeys(items: ReadonlyArray<{ title: string; pubDate?: string }>): string[] {
  const reps: Array<{ key: string; tokens: Set<string>; ts: number | null }> = [];
  const keys: string[] = [];
  for (const item of items) {
    const own = eventGroupKey(item.title);
    const tokens = eventTokens(item.title);
    const parsed = item.pubDate ? Date.parse(item.pubDate) : NaN;
    const ts = Number.isFinite(parsed) ? parsed : null;
    let joined: string | null = null;
    for (const rep of reps) {
      if (rep.key === own) {
        joined = rep.key;
        break;
      }
      if (ts != null && rep.ts != null && Math.abs(ts - rep.ts) > SAME_EVENT_WINDOW_MS) continue;
      if (isSameEventTitles(tokens, rep.tokens)) {
        joined = rep.key;
        break;
      }
    }
    if (joined == null) {
      reps.push({ key: own, tokens, ts });
      joined = own;
    }
    keys.push(joined);
  }
  return keys;
}
