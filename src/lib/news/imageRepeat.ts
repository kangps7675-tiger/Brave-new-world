/**
 * 같은 매체가 서로 다른 기사에 되풀이해 붙이는 그림은 기사 사진이 아니다.
 *
 * 피드가 기사마다 같은 대표 그림(매체 로고 카드, 「속보」 배너, 사이트 기본 og:image)을 내려 주는 경우가
 * 있다. 주소만 보는 검사(`imageUrl.ts`)는 파일 이름이 평범하면 못 거른다. 그래서 한 번에 받은 목록에서
 * 같은 매체의 서로 다른 기사 셋 이상이 같은 그림을 쓰면 그 그림을 모두 뗀다.
 *
 * 뗀 자리는 빈 칸이다. 다른 매체가 같은 사건에 같은 통신사 사진을 쓰는 것은 정상이라 매체별로만 센다.
 * 쿼리(`?w=1200`)와 크기 꼬리(`-1024x683`)는 같은 그림으로 본다.
 *
 * 순수 함수만 둔다(네트워크·React·저장소 없음).
 */

/** 같은 매체의 서로 다른 기사가 이만큼 같은 그림을 쓰면 기본 그림으로 본다 */
export const REPEATED_IMAGE_MIN_ARTICLES = 3;

type WithImage = { imageUrl?: string; link: string; source?: string; publisher?: string };

/** 같은 그림을 같은 키로 묶는다 — 호스트 + 경로(크기 꼬리 제외), 쿼리 제외 */
export function imageIdentity(url: string): string {
  try {
    const u = new URL(url.startsWith("//") ? `https:${url}` : url);
    const path = u.pathname.toLowerCase().replace(/-\d{2,4}x\d{2,4}(?=\.[a-z0-9]{3,4}$)/, "");
    return `${u.hostname.replace(/^www\./, "").toLowerCase()}${path}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

function outletOf(item: WithImage): string {
  return (item.publisher || item.source || "").trim().toLowerCase();
}

/** 되풀이되는 그림이 붙은 기사의 imageUrl을 비운다. 원본 배열은 바꾸지 않는다 */
export function dropRepeatedImages<T extends WithImage>(items: readonly T[], minArticles = REPEATED_IMAGE_MIN_ARTICLES): T[] {
  const links = new Map<string, Set<string>>();
  for (const item of items) {
    if (!item.imageUrl) continue;
    const outlet = outletOf(item);
    if (!outlet) continue;
    const key = `${outlet}\u0000${imageIdentity(item.imageUrl)}`;
    const set = links.get(key) ?? new Set<string>();
    set.add(item.link);
    links.set(key, set);
  }
  const repeated = new Set<string>();
  for (const [key, set] of links) if (set.size >= minArticles) repeated.add(key);
  if (repeated.size === 0) return items.slice();

  return items.map((item) => {
    if (!item.imageUrl) return item;
    const outlet = outletOf(item);
    if (!outlet) return item;
    if (!repeated.has(`${outlet}\u0000${imageIdentity(item.imageUrl)}`)) return item;
    return { ...item, imageUrl: undefined };
  });
}
