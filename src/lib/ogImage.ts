/**
 * 링크 미리보기 사진(og:image) 뽑기 — 순수 함수만 둔다(워커·테스트 공용, 앱 별칭(@/) import 금지, 상대 경로 import만).
 * 메일의 링크 카드에 쓸 대표 사진을 상대 페이지의 og:image·twitter:image 태그에서 읽는다.
 * 네트워크는 호출하는 쪽이 주는 fetcher로만 나가므로, 여기서는 시간·개수 제한과 https 검사만 책임진다.
 */

import { isPlausibleArticleImageUrl } from "./news/imageUrl";

const META_RE = /<meta\b[^>]*>/gi;

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
  return m ? (m[1] ?? m[2] ?? "").trim() : null;
}

/** 페이지 HTML에서 대표 사진 주소를 찾아 절대 https 주소로 돌려준다. 없거나 https가 아니면 null */
export function parseOgImage(html: string, pageUrl: string): string | null {
  const head = html.slice(0, 200_000);
  const found: Record<string, string> = {};
  for (const tag of head.match(META_RE) ?? []) {
    const key = (attr(tag, "property") ?? attr(tag, "name") ?? "").toLowerCase();
    const content = attr(tag, "content");
    if (content && /^(og:image(:secure_url)?|twitter:image(:src)?)$/.test(key) && !found[key]) found[key] = content;
  }
  const raw = found["og:image:secure_url"] ?? found["og:image"] ?? found["twitter:image"] ?? found["twitter:image:src"];
  if (!raw) return null;
  try {
    const u = new URL(raw.replace(/&amp;/g, "&"), pageUrl);
    // 로고·기본 배너·작은 썸네일·스톡 미리보기는 대표 사진이 아니다(`news/imageUrl.ts`와 같은 기준)
    return u.protocol === "https:" && isPlausibleArticleImageUrl(u.toString()) ? u.toString() : null;
  } catch {
    return null;
  }
}

export type PageFetcher = (url: string, signal: AbortSignal) => Promise<string | null>;

/** 주소 목록의 대표 사진을 모은다. 중복 주소는 한 번만, 최대 max개, 동시 4개, 주소마다 timeoutMs 안에 못 오면 건너뛴다. 실패는 조용히 빈 칸으로 둔다. */
export async function fetchOgImages(
  urls: readonly string[],
  fetcher: PageFetcher,
  opts: { max?: number; timeoutMs?: number } = {},
): Promise<Record<string, string>> {
  const list = [...new Set(urls.filter((u) => /^https:\/\//i.test(u)))].slice(0, opts.max ?? 40);
  const out: Record<string, string> = {};
  let i = 0;
  const worker = async () => {
    while (i < list.length) {
      const url = list[i++];
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 4000);
      try {
        const html = await fetcher(url, ctl.signal);
        const img = html ? parseOgImage(html, url) : null;
        if (img) out[url] = img;
      } catch {
        /* 못 받으면 사진 없는 카드로 둔다 */
      } finally {
        clearTimeout(timer);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, worker));
  return out;
}
