import type { PolledDoc } from "./matchPolled";

/**
 * 공식 문서를 받는 두 창 — 화면과 메일이 같은 주소를 쓴다.
 *
 *  - 최근: 오늘의 소식·성명. 기본 30일(`days`).
 *  - 서 있는 규범: 조약·협정·공동성명은 올해 낸 것이 아니라 몇 해 전에 서 있는 경우가 많다.
 *    최근 창에서 최신 문서 더미에 밀리지 않도록 갈래를 좁혀 따로 받는다. **나이 제한은 두지 않는다**
 *    (`standing=1`) — 유엔해양법협약(1982)·몽트뢰 협약(1936)·한미상호방위조약(1953)처럼 몇십 년 전에
 *    맺어진 규범도 오늘 사건의 배경이 되기 때문이다. 아무 옛 문서나 붙지 않게 하는 일은 받은 쪽
 *    (`matchPolled`·`briefForEmail`)이 강한 단서로 가른다.
 *
 * 어느 문서를 오늘 사건에 붙일지는 받은 쪽이 정한다.
 */

/** `/api/official-docs`가 받는 최근 창(`days`)의 위쪽 한계(일) — 10년 */
export const MAX_DOC_DAYS = 3650;
/** 한 응답의 최대 행 수. 조약처럼 드문 갈래를 오래 훑을 때 늘려 부를 수 있다 */
export const MAX_DOC_ROWS = 400;
export const DEFAULT_DOC_ROWS = 150;
/** 서 있는 규범으로 보는 갈래 */
export const STANDING_DOC_KIND_LIST = ["treaty", "joint-statement"] as const;
export const STANDING_DOC_KINDS = STANDING_DOC_KIND_LIST.join(",");
/**
 * 메일의 1차 자료 목록(`primarySourcesFromDocs`)에서 조약·관보를 훑는 창(일).
 * 목록은 최근 것 위주로 두고, 몇십 년 전 조약은 브리핑 분야의 「과거 근거」 자리가 강한 단서로 고른다.
 */
export const STANDING_DOC_DAYS = 3650;

export function recentDocsQuery(days = 30): string {
  return `/api/official-docs?days=${days}`;
}

export function standingDocsQuery(limit = 200): string {
  return `/api/official-docs?standing=1&kinds=${STANDING_DOC_KINDS}&limit=${limit}`;
}

/** 두 목록을 한 목록으로 — 같은 문서(id)는 앞의 것(최근 목록의 번역 칸이 찼을 수 있다)을 남긴다 */
export function mergeDocLists(recent: readonly PolledDoc[], standing: readonly PolledDoc[]): PolledDoc[] {
  const seen = new Set(recent.map((d) => d.id));
  return [...recent, ...standing.filter((d) => !seen.has(d.id))];
}
