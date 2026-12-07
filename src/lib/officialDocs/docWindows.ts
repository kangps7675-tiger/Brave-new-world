import type { PolledDoc } from "./matchPolled";

/**
 * 공식 문서를 받는 두 창 — 화면과 메일이 같은 주소를 쓴다.
 *
 *  - 최근: 오늘의 소식·성명. 기본 30일.
 *  - 서 있는 규범: 조약·협정·공동성명은 올해 낸 것이 아니라 몇 해 전에 서 있는 경우가 많다.
 *    최근 창에서 최신 문서 더미에 밀리지 않도록 갈래를 좁혀 따로 받는다(최대 10년).
 *
 * 어느 문서를 오늘 사건에 붙일지는 받은 쪽(`matchPolled`·`briefForEmail`)이 강한 단서로 가른다.
 */

/** 최근 문서 창의 위쪽 — 오래된 조약·관보를 배경으로 찾는 10년 창 */
export const STANDING_DOC_DAYS = 3650;

/** `/api/official-docs`가 받는 조회 창의 위쪽 한계(일) — 10년. 라우트 파일은 상수를 export할 수 없어 여기 둔다 */
export const MAX_DOC_DAYS = STANDING_DOC_DAYS;
/** 한 응답의 최대 행 수. 조약처럼 드문 갈래를 오래 훑을 때 늘려 부를 수 있다 */
export const MAX_DOC_ROWS = 400;
export const DEFAULT_DOC_ROWS = 150;
/** 서 있는 규범으로 보는 갈래 */
export const STANDING_DOC_KINDS = "treaty,joint-statement";

export function recentDocsQuery(days = 30): string {
  return `/api/official-docs?days=${days}`;
}

export function standingDocsQuery(limit = 200): string {
  return `/api/official-docs?days=${STANDING_DOC_DAYS}&kinds=${STANDING_DOC_KINDS}&limit=${limit}`;
}

/** 두 목록을 한 목록으로 — 같은 문서(id)는 앞의 것(최근 목록의 번역 칸이 찼을 수 있다)을 남긴다 */
export function mergeDocLists(recent: readonly PolledDoc[], standing: readonly PolledDoc[]): PolledDoc[] {
  const seen = new Set(recent.map((d) => d.id));
  return [...recent, ...standing.filter((d) => !seen.has(d.id))];
}
