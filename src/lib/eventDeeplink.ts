/**
 * `?event={id}` — 사건 공유 링크가 지구본에 착지할 때 그 사건의 양피지 사건 파일을 바로 여는 배선.
 *
 * ── 왜 필요한가 ─────────────────────────────────────────────────────
 * `/e/{id}`(사건 고유 링크)의 「지구본에서 이 사건 보기 →」는 `/?event={id}`로 간다.
 * #504의 랜딩 막 정책이 `event`를 공유 링크로 알아보고 소개 막을 건너뛰게 해 두었지만,
 * 지구본은 그 쿼리를 **읽지 않아서** 링크를 누르면 사건 파일이 아니라 평소 지구본이 열렸다.
 * 여기서 하는 일은 세 가지뿐이다.
 *
 *  ① 주소에서 id를 꺼낸다 — 모양 검사는 `/e/[id]`와 같은 `normalizePermalinkId`를 쓴다
 *     (이 문자열은 그대로 주소·OG 카드에 실리는 값이라 두 곳의 규칙이 갈라지면 안 된다).
 *  ② 그 id를 화면이 이미 들고 있는 속보 목록에서 찾는다. Liveuamap id는 그대로지만,
 *     내 케이스는 화면 id가 `case:{id}`이고 공유 링크는 `case:`를 떼고 쓴다 — 접두어를 맞춰 본다.
 *  ③ 적용한 뒤 주소에서 `event`만 지운다. `?scene=`과 같은 규칙이다: 그건 「그때 화면」이지
 *     사건의 주소가 아니다(사건의 주소는 `/e/{id}` 하나뿐이다).
 *
 * 못 찾으면 아무 일도 하지 않는다 — 평소 지구본과 같다. 없는 사건을 있는 것처럼 열지 않는다.
 */

import type { StackItem } from "@/lib/incidentStack/build";
import { normalizePermalinkId } from "@/lib/eventPermalink/permalink";

/** 주소에 싣는 쿼리 이름 — `/e/[id]`의 「지구본에서 이 사건 보기」가 만드는 값 */
export const EVENT_QUERY_KEY = "event";

/** 내 케이스 사건이 화면 목록에서 쓰는 id 접두어 */
export const CASE_STACK_PREFIX = "case:";

/**
 * `?event=`에서 id를 꺼낸다. 없거나 모양이 틀리면 null.
 * (퍼센트 인코딩은 `normalizePermalinkId`가 한 번 풀어 본다)
 */
export function parseEventIdFromSearch(search: string | null | undefined): string | null {
  if (!search) return null;
  try {
    const raw = new URLSearchParams(search).get(EVENT_QUERY_KEY);
    if (raw == null) return null;
    // 퍼센트 인코딩을 풀면 끝에 공백이 붙어 있을 수 있다(`%20abc%20`) — 다듬고 돌려준다
    const id = normalizePermalinkId(raw);
    return id ? id.trim() : null;
  } catch {
    // 주소를 못 읽는 환경(잘린 인코딩 등) — 평범한 방문으로 친다
    return null;
  }
}

/** 공유 링크의 id(`abc`)와 화면 목록의 id(`abc` 또는 `case:abc`)가 같은 사건인가 */
function isSameEventId(linkId: string, stackId: string): boolean {
  if (linkId === stackId) return true;
  if (stackId.startsWith(CASE_STACK_PREFIX)) {
    return stackId.slice(CASE_STACK_PREFIX.length) === linkId;
  }
  return false;
}

/**
 * 속보 목록에서 그 사건을 찾는다. 없으면 null.
 *
 * 같은 사건이 두 모양으로 불릴 수 있어 id·케이스 id를 모두 본다. 목록 순서(최신순)를
 * 그대로 따르므로 같은 id가 두 번 들어 있어도 첫 줄을 쓴다.
 */
export function findStackItemForEventId<T extends Pick<StackItem, "id"> & { caseId?: string | null }>(
  id: string | null | undefined,
  items: readonly T[],
): T | null {
  const target = id?.trim();
  if (!target) return null;
  for (const item of items) {
    if (isSameEventId(target, item.id)) return item;
    if (item.caseId && item.caseId === target) return item;
  }
  return null;
}

/**
 * 주소에서 `event`만 지운다(다른 쿼리·해시는 그대로). 지웠으면 true.
 *
 * `replaceState`라 뒤로 가기 기록을 늘리지 않고, 새로고침해도 같은 사건이 다시 열리지 않는다.
 */
export function clearEventQueryFromUrl(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(EVENT_QUERY_KEY)) return false;
    url.searchParams.delete(EVENT_QUERY_KEY);
    const search = url.searchParams.toString();
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${search ? `?${search}` : ""}${url.hash}`,
    );
    return true;
  } catch {
    return false;
  }
}
