/**
 * 사건 하나의 고유 링크 — 공유 주소의 모양을 한 곳에서 정한다.
 *
 * 왜 필요한가: 지금까지 공유는 「그때 화면」(`?scene=…`)이거나 `/case/[id]`
 * 뿐이었고, 지구본 속보 한 건에는 주소가 없었다. 그래서 X·카카오에 링크를
 * 보내면 「무엇을 보내줬는지」가 카드에 남지 않았다.
 *
 * 규칙
 *  - 경로는 `/e/{id}` 하나만 쓴다. 쿼리에 사건을 싣지 않는다(길어지고, 지워진다).
 *  - id는 소스가 준 문자열을 그대로 쓴다. 우리가 다시 만들면 재현이 안 된다.
 *    (Liveuamap은 숫자 id 또는 `liveua-지역-위도-경도-순번`, 내 케이스는 slug)
 *  - 이상한 값은 통과시키지 않는다. 이 문자열은 그대로 URL·OG 카드에 실린다.
 */

/** 사건 링크 경로 접두어 */
export const EVENT_PERMALINK_PREFIX = "/e";

/**
 * 받아들이는 id 모양 — 영숫자로 시작하고 영숫자·`.`·`_`·`-`·`:`만, 120자 이하.
 * 콜론은 내 케이스(`case:…`)처럼 소스가 스스로 붙이는 접두어를 위한 것이다.
 */
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;

/** 원본 그대로 쓸 수 있는 id인가 */
export function isPermalinkId(raw: string | null | undefined): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  // `.`·`..`는 경로에서 상위로 올라가는 말이라 id가 아니다
  if (trimmed === "." || trimmed === "..") return false;
  return ID_RE.test(trimmed);
}

/**
 * URL 조각에서 id를 꺼낸다. 퍼센트 인코딩이면 한 번 풀고, 모양이 아니면 null.
 * (푸는 데 실패한 값은 그대로 두고 검사한다 — 이중 인코딩을 만들지 않는다)
 */
export function normalizePermalinkId(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    /* 잘린 인코딩 — 원문으로 검사 */
  }
  return isPermalinkId(decoded) ? decoded : null;
}

/** `/e/{id}` — 경로만 */
export function eventPermalinkPath(id: string): string {
  return `${EVENT_PERMALINK_PREFIX}/${encodeURIComponent(id)}`;
}

/**
 * 주소. 오리진을 주면 절대 주소, 없으면 경로만(`/e/{id}`).
 * 브라우저에서는 `window.location.origin`을 넘기고, 서버·OG 카드에서는
 * `absoluteUrl`(siteUrl)으로 만든 절대 주소를 넘긴다.
 */
export function eventPermalinkUrl(id: string, origin?: string | null): string {
  const base = (origin ?? "").trim().replace(/\/+$/, "");
  return `${base}${eventPermalinkPath(id)}`;
}

/** epoch ms → `2026-12-07 04:12 UTC`. 없으면 `—` */
export function utcStamp(at: number | null | undefined): string {
  if (at == null || !Number.isFinite(at)) return "—";
  return `${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** epoch ms → `2026-12-07`. 없으면 `—` */
export function utcDate(at: number | null | undefined): string {
  if (at == null || !Number.isFinite(at)) return "—";
  return new Date(at).toISOString().slice(0, 10);
}

/** ISO 문자열 → epoch ms. 못 읽으면 null */
export function parseAt(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
}
