/** 뉴스 판 — 앱의 `/api/news-stream/warm`이 `packages`·`lang`으로 한 판씩 받는다 */
export const NEWS_WARM_JOBS: ReadonlyArray<{ packages: string; lang: "ko" | "en" }> = [
  { packages: "default", lang: "ko" },
  { packages: "default", lang: "en" },
  { packages: "conflict-watch", lang: "ko" },
  { packages: "geo-trader", lang: "ko" },
  { packages: "frontline-live", lang: "ko" },
  { packages: "conflict-watch", lang: "en" },
  { packages: "geo-trader", lang: "en" },
  { packages: "frontline-live", lang: "en" },
];

/** 판마다 쪼갠 데우기 주소. 주소에 이미 packages·lang이 있으면 그대로 한 번만 부른다 */
export function newsWarmUrls(raw: string | undefined): string[] {
  const base = raw?.trim();
  if (!base) return [];
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return [base];
  }
  if (url.searchParams.has("packages") || url.searchParams.has("lang")) return [base];
  return NEWS_WARM_JOBS.map(({ packages, lang }) => {
    const one = new URL(url.toString());
    one.searchParams.set("packages", packages);
    one.searchParams.set("lang", lang);
    return one.toString();
  });
}
