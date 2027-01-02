/**
 * 화약고 키워드 매칭 — 다른 모듈을 끌어오지 않는 작은 파일.
 * 수렴 경보 채점(`convergenceScoring`)이 화면 쪽 코드(`fourAxisConvergence` 등)와 같은 번들에 실려,
 * `h3-js`를 쓰는 큰 모듈(`preConflictConvergence`)을 통째로 끌어오지 않게 떼어 두었다.
 * `preConflictConvergence`는 기존 이름 그대로 다시 내보낸다.
 */

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const ASCII_KEYWORD = /^[a-z0-9][a-z0-9 .'-]*$/;

/** 키워드가 본문에 걸리는지 본다. 영문 낱말은 낱말 경계로 잘라 「niger」가 「nigeria」에 걸리지 않게 한다. */
export function textHasKeyword(text: string, keywords: readonly string[]): string | null {
  const lower = text.toLowerCase();
  for (const kw of keywords) {
    if (!kw) continue;
    if (ASCII_KEYWORD.test(kw)) {
      const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(kw)}(?:$|[^a-z0-9])`);
      if (re.test(lower)) return kw;
    } else if (lower.includes(kw)) {
      return kw;
    }
  }
  return null;
}
