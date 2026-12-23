/**
 * 형광펜 자리 찾기 — 저장한 따옴표를 본문에서 다시 찾아내는 규칙.
 *
 * 화면(DOM)을 모르는 순수 함수만 둔다. 브라우저에서는 `userIndexPaint`가 이 값을 받아
 * 실제 글자 노드를 감싼다. 여기서 정하는 것은 "어느 문단의 몇 번째 같은 문장인가"뿐이다.
 *
 * 왜 오프셋만 쓰지 않는가
 *  - 문서가 다시 생성되면(새 속보·번역 교체) 앞쪽 글자가 늘거나 줄어 오프셋이 밀린다.
 *  - 그래서 ① 따옴표가 그대로인지 먼저 보고 ② 안 맞으면 공백을 눌러 가며 보고
 *    ③ 그래도 없으면 문서 전체에서 같은 문장을 찾는다. 형광펜이 조용히 사라지는 것보다
 *    한 문단 옆에 붙는 편이 낫다.
 */

/** 공백을 한 칸으로 눌러 비교용 글자열을 만든다. 원문 자리(오프셋)는 따로 계산한다. */
export function normalizeSpace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** 정규화된 글자열의 자리를 원문 자리로 되돌리는 표 — normalized[i]가 원문 몇 번째인지 */
function spaceMap(text: string): { normalized: string; index: number[] } {
  let out = "";
  const index: number[] = [];
  let pendingSpace = false;
  let started = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const isSpace = /\s/.test(ch);
    if (isSpace) {
      if (started) pendingSpace = true;
      continue;
    }
    if (pendingSpace) {
      out += " ";
      index.push(i - 1);
      pendingSpace = false;
    }
    out += ch;
    index.push(i);
    started = true;
  }
  return { normalized: out, index };
}

export type QuoteMatch = { start: number; end: number };

/**
 * 글자열 안에서 따옴표를 찾는다.
 * @param occurrence 같은 따옴표가 여러 번 나올 때 몇 번째(0부터). 범위를 넘으면 마지막 것을 쓴다.
 */
export function findQuote(text: string, quote: string, occurrence = 0): QuoteMatch | null {
  const needle = normalizeSpace(quote);
  if (!needle) return null;

  const exact = findAllExact(text, needle);
  if (exact.length > 0) return exact[Math.min(occurrence, exact.length - 1)];

  // 공백이 달라진 경우 — 원문 글자 사이에 공백이 끼어도 같은 문장으로 본다
  const { normalized, index } = spaceMap(text);
  const at = findAllExact(normalized, needle);
  if (at.length > 0) {
    const pick = at[Math.min(occurrence, at.length - 1)];
    const start = index[pick.start];
    const last = index[pick.end - 1];
    if (start == null || last == null) return null;
    return { start, end: last + 1 };
  }
  return null;
}

function findAllExact(haystack: string, needle: string): QuoteMatch[] {
  const out: QuoteMatch[] = [];
  if (!needle) return out;
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) break;
    out.push({ start: at, end: at + needle.length });
    from = at + Math.max(1, needle.length);
    if (out.length > 200) break;
  }
  return out;
}

/** 같은 문단 안에서 이 자리 앞에 같은 문장이 몇 번 나왔는지 — 저장할 때 occurrence를 정한다 */
export function occurrenceAt(text: string, quote: string, start: number): number {
  const needle = normalizeSpace(quote);
  if (!needle) return 0;
  const before = text.slice(0, Math.max(0, start));
  return findAllExact(before, needle).length + countNormalized(before, needle);
}

function countNormalized(before: string, needle: string): number {
  const { normalized } = spaceMap(before);
  return Math.max(0, findAllExact(normalized, needle).length - findAllExact(before, needle).length);
}

/**
 * 문단 목록(번호 → 글자)에서 따옴표를 찾는다.
 * ① 저장한 문단 번호부터 ② 전체에서 가장 가까운 문단 순서로 본다.
 */
export function locateQuote(
  blocks: readonly string[],
  quote: string,
  anchor: { block?: number; occurrence?: number } | null,
): { block: number; start: number; end: number } | null {
  if (!normalizeSpace(quote)) return null;
  const preferred = anchor?.block ?? -1;
  const occurrence = Math.max(0, anchor?.occurrence ?? 0);

  if (preferred >= 0 && preferred < blocks.length) {
    const hit = findQuote(blocks[preferred], quote, occurrence);
    if (hit) return { block: preferred, ...hit };
  }

  const order: number[] = [];
  for (let i = 0; i < blocks.length; i += 1) order.push(i);
  if (preferred >= 0) {
    order.sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred) || a - b);
  }
  for (const i of order) {
    if (i === preferred) continue;
    const hit = findQuote(blocks[i], quote, occurrence) ?? findQuote(blocks[i], quote, 0);
    if (hit) return { block: i, ...hit };
  }
  return null;
}

/** 미리보기용 — 길면 줄임표 */
export function shortQuote(quote: string, max = 90): string {
  const flat = normalizeSpace(quote);
  return flat.length <= max ? flat : `${flat.slice(0, Math.max(0, max - 1))}…`;
}
