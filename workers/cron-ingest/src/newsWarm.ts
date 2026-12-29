/** 뉴스 판 — 앱의 `/api/news-stream/warm`이 `packages`·`lang`으로 한 판씩 받는다 */
export const NEWS_WARM_JOBS: ReadonlyArray<{ packages: string; lang: "ko" | "en" }> = [
  { packages: "default", lang: "ko" },
  { packages: "default", lang: "en" },
  { packages: "geo-trader", lang: "ko" },
  { packages: "geo-trader", lang: "en" },
  // 35차 점검: 해운 판은 화면 요청 뒤 백그라운드 빌드에만 기대다 12/26 14:41 사본에서 멈췄다(빌드 30초 넘으면 응답 뒤 작업이 잘림)
  { packages: "maritime", lang: "ko" },
  { packages: "maritime", lang: "en" },
];
// 분쟁 감시·전선 판은 앱이 기본 판 사본으로 접는다(2026-12-23) — 따로 데우지 않는다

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

/**
 * 마지막 수집 기록(detail_json)에서 뉴스 데우기 결과 한 줄만 꺼낸다 — /latest 공개용.
 * 판 이름·상태 코드·실패 사유 앞부분뿐이라 비밀이 없다(38차 점검: 데우기가 왜 멈췄는지 밖에서 볼 수 없었다).
 */
export function extractNewsWarmDetail(detailJson: string | null): string | null {
  if (!detailJson) return null;
  try {
    const parsed = JSON.parse(detailJson) as { newsWarm?: { ok?: boolean; status?: number; detail?: string } };
    const w = parsed?.newsWarm;
    if (!w) return null;
    return `${w.ok ? "ok" : `fail ${w.status ?? ""}`.trim()} ${String(w.detail ?? "").slice(0, 400)}`.trim();
  } catch {
    return null;
  }
}
