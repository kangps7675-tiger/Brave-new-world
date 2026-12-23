/**
 * 요약이 제목을 되풀이하고 매체 이름만 붙인 꼴인가 — 구글 뉴스 묶음 피드는 description에
 * 「제목 매체이름」만 넣는다. 그대로 번역하면 매체 이름까지 옮겨져
 * 「…2027년은 여기에서 끝날 것 같습니다. 잡다한 바보」(The Motley Fool)가 된다(2026-12-23 15차 점검).
 * 이런 요약은 정보가 없어 버린다. 무료 번역 호출도 아낀다.
 */
function norm(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019\u201c\u201d"'`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const TAIL_RE = /\s+[-–—|]\s+([^-–—|]{1,60})$/;

export function isTitleEchoSummary(
  summary: string | null | undefined,
  title: string | null | undefined,
  outlets: Array<string | null | undefined> = [],
): boolean {
  const s = norm(summary ?? "");
  if (!s || !title) return false;
  const tail = title.match(TAIL_RE)?.[1];
  const core = tail ? title.replace(TAIL_RE, "") : title;
  // 매체 이름으로 볼 꼬리: 알려진 발행처·출처, 또는 제목 끝 「 - 매체」에서 뗀 이름
  const names = [...outlets, tail].filter((o): o is string => Boolean(o)).map(norm).filter(Boolean);
  for (const t of [norm(title), norm(core)]) {
    if (!t || !s.startsWith(t)) continue;
    const rest = s.slice(t.length).trim();
    if (!rest || names.includes(rest)) return true;
  }
  return false;
}
