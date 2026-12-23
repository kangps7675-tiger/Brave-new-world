/**
 * 장기 사안 자료 모으기(Next `/api/issues/collect`) 주소.
 *
 * `ISSUE_COLLECT_URL`이 있으면 그대로 쓴다. 없으면 이미 등록된 Next 앱 갱신 주소(뉴스·영상 뉴스·선박 이동)의
 * 출처(https://앱)에 `/api/issues/collect`를 붙인다 — 시크릿을 하나 더 등록하지 않아도 머지만으로 돌게.
 * 셋 다 없으면 null(건너뜀).
 */
export function issueCollectUrl(env: {
  ISSUE_COLLECT_URL?: string;
  NEWS_WARM_URL?: string;
  VIDEO_NEWS_WARM_URL?: string;
  SHIP_MOVEMENTS_WARM_URL?: string;
}): string | null {
  const explicit = env.ISSUE_COLLECT_URL?.trim();
  if (explicit) return explicit.toLowerCase() === "off" ? null : explicit;
  for (const raw of [env.NEWS_WARM_URL, env.VIDEO_NEWS_WARM_URL, env.SHIP_MOVEMENTS_WARM_URL]) {
    const value = raw?.trim();
    if (!value) continue;
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" && url.protocol !== "http:") continue;
      return `${url.origin}/api/issues/collect`;
    } catch {
      continue;
    }
  }
  return null;
}
