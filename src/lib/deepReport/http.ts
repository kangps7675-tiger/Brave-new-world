export const FETCH_TIMEOUT_MS = 20_000;
export const USER_AGENT = "StraitDesk/1.0 (+https://conflict-view.vercel.app; research feed excerpts with attribution)";

/** 글·피드를 문자열로 받는다. 응답이 오류이면 http_<코드>로 던진다 */
export async function fetchText(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { Accept: "text/html,application/xhtml+xml,application/rss+xml,application/xml", "User-Agent": USER_AGENT },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`http_${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}
