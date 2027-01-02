/**
 * 속보 본문 → 기사 요약 노트 (2027-01-02, 필성 「규칙요약으로」 → 「연례보고서 형태 느낌으로. 기사요약」).
 * 모델·번역·네트워크 호출이 없다. 받아 둔 본문 전체에서 문장을 점수로 고르고 자를 뿐이다.
 *  - 요점: 최대 5문장. 첫 문장은 늘 넣고, 나머지는 수치·발표 동사·고유 이름·앞쪽 위치로 점수를 매겨 고른 뒤 원문 순서로 세운다.
 *    문장은 다시 쓰지 않는다. 줄마다 역할(핵심 사건·수치·발표·세부)을 붙인다.
 *  - 형광펜: 문장 안의 수치·금액(`**…**`)에만 칠한다. 우리 문장이 아니라 원문 대목이다.
 *  - 발언: 따옴표 안 발언 최대 2개, 15낱말(한국어는 15어절) 이하로 자른다
 * 본문이 짧거나 없으면 줄을 만들지 않는다(지어내지 않는다). 점수 기준은 시작값이다.
 */

export type DigestRole = "lead" | "figure" | "statement" | "detail";

export type ArticleDigest = {
  /** 고른 요점 문장 — 원문 순서. 수치에 `**…**` 형광펜 표시가 들어 있을 수 있다 */
  points: string[];
  /** points와 같은 순서의 역할 */
  roles: DigestRole[];
  /** 따옴표 안 발언 — 15낱말 이하 */
  quotes: string[];
};

export const DIGEST_MAX_POINTS = 5;
export const DIGEST_MAX_QUOTES = 2;
export const DIGEST_QUOTE_MAX_WORDS = 15;
const MIN_SENTENCE_CHARS = 12;
const MAX_POINT_CHARS = 200;

/** 문장 끝(마침표·물음표·느낌표·「다.」) 뒤 공백에서 나눈다. 숫자 소수점·약어는 나누지 않는다. */
export function splitSentences(text: string): string[] {
  const flat = text.replace(/\s+/g, " ").trim();
  if (!flat) return [];
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < flat.length; i++) {
    const ch = flat[i];
    if (ch !== "." && ch !== "?" && ch !== "!" && ch !== "。") continue;
    const next = flat[i + 1];
    if (next !== undefined && next !== " " && next !== "\"" && next !== "”" && next !== "」") continue;
    // 3.5 같은 소수·U.S. 같은 약어는 건너뛴다
    if (ch === "." && /\d$/.test(flat.slice(Math.max(0, i - 1), i)) && /^\d/.test(flat.slice(i + 1, i + 2))) continue;
    if (ch === "." && /(?:^|[\s(])(?:[A-Z]|Mr|Mrs|Dr|St|No|vs|U\.S|U\.K)$/.test(flat.slice(0, i))) continue;
    const end = next === "\"" || next === "”" || next === "」" ? i + 2 : i + 1;
    out.push(flat.slice(start, end).trim());
    start = end;
  }
  const tail = flat.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

function clipWords(text: string, maxWords: number): string {
  const words = text.split(" ").filter(Boolean);
  if (words.length <= maxWords) return text;
  return `${words.slice(0, maxWords).join(" ")}…`;
}

const QUOTE_RE = /[“"「『]([^”"」』]{12,400})[”"」』]/g;

const BOILERPLATE_RE =
  /(?:all rights reserved|copyright|subscribe|sign up|newsletter|follow us|read more|click here|advertisement|무단 ?전재|구독|기자 *=|저작권|관련 기사)/i;
const FIGURE_RE =
  /[$€£¥₩]?\d[\d,]*(?:\.\d+)?\s?(?:%|percent|퍼센트|명|건|척|대|기|발|억|만|천|조|원|달러|km|㎞|miles?|million|billion|trillion|bn|m\b)?/gi;
const STATEMENT_RE =
  /(?:\b(?:said|says|announced|stated|claimed|denied|confirmed|warned|according to)\b|밝혔|발표했|주장했|말했|확인했|부인했|경고했|전했)/i;
const ACTION_RE =
  /(?:\b(?:killed|struck|attacked|seized|launched|fired|captured|sank|blocked|closed|sanctioned|agreed|signed)\b|공격|피격|격추|나포|발사|점령|차단|봉쇄|제재|합의|체결|사망|부상)/i;
const ENTITY_RE = /(?:[A-Z][a-z]{2,}(?:\s[A-Z][a-z]{2,})*|[가-힣]{2,}(?:부|청|군|사|국|은행|위원회|대통령|장관))/g;

function digitFigures(sentence: string): string[] {
  const out: string[] = [];
  for (const m of sentence.matchAll(FIGURE_RE)) {
    const t = m[0].trim();
    if (!/\d/.test(t)) continue;
    // 연도·한 자리 서수는 수치로 치지 않는다
    if (/^(?:19|20)\d\d$/.test(t) || /^\d$/.test(t)) continue;
    out.push(t);
  }
  return out;
}

function scoreSentence(sentence: string, index: number): number {
  let score = Math.max(0, 3 - index) * 1.2;
  const figures = digitFigures(sentence);
  if (figures.length > 0) score += 2 + Math.min(1, figures.length - 1);
  if (STATEMENT_RE.test(sentence)) score += 1.5;
  if (ACTION_RE.test(sentence)) score += 1.5;
  const entities = sentence.match(ENTITY_RE)?.length ?? 0;
  score += Math.min(2, entities * 0.5);
  if (sentence.length > 220) score -= 1;
  if (sentence.length < 24) score -= 1;
  return score;
}

function markFigures(sentence: string): string {
  const figures = [...new Set(digitFigures(sentence))].slice(0, 2);
  let out = sentence;
  for (const f of figures) {
    if (out.includes(`**${f}**`)) continue;
    out = out.replace(f, `**${f}**`);
  }
  return out;
}

function roleOf(sentence: string, isFirst: boolean): DigestRole {
  if (isFirst) return "lead";
  if (STATEMENT_RE.test(sentence)) return "statement";
  if (digitFigures(sentence).length > 0) return "figure";
  return "detail";
}

export function summarizeArticleBody(rawBody: string | null | undefined): ArticleDigest {
  const body = (rawBody ?? "").replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim();
  if (body.length < MIN_SENTENCE_CHARS * 2) return { points: [], roles: [], quotes: [] };

  const candidates: { text: string; index: number; score: number }[] = [];
  const seen = new Set<string>();
  splitSentences(body).forEach((sentence, index) => {
    if (sentence.length < MIN_SENTENCE_CHARS) return;
    if (BOILERPLATE_RE.test(sentence)) return;
    if (seen.has(sentence)) return;
    seen.add(sentence);
    const text = sentence.length > MAX_POINT_CHARS ? `${sentence.slice(0, MAX_POINT_CHARS - 1).trimEnd()}…` : sentence;
    candidates.push({ text, index, score: scoreSentence(sentence, index) });
  });

  // 첫 문장은 늘 넣는다. 나머지는 점수 순으로 고른 뒤 원문 순서로 세운다.
  const first = candidates[0];
  const rest = candidates.slice(1).sort((a, b) => b.score - a.score || a.index - b.index);
  const picked = [...(first ? [first] : []), ...rest.slice(0, DIGEST_MAX_POINTS - 1)].sort((a, b) => a.index - b.index);
  const points = picked.map((c) => markFigures(c.text));
  const roles = picked.map((c) => roleOf(c.text, c === first));

  const quotes: string[] = [];
  for (const m of body.matchAll(QUOTE_RE)) {
    const inner = (m[1] ?? "").trim();
    if (!inner) continue;
    const cut = clipWords(inner, DIGEST_QUOTE_MAX_WORDS);
    if (quotes.includes(cut)) continue;
    quotes.push(cut);
    if (quotes.length >= DIGEST_MAX_QUOTES) break;
  }
  return { points, roles, quotes };
}
