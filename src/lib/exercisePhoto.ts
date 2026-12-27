import type { ExerciseSource, MilitaryExercise } from "@/lib/militaryExercises";

/**
 * 훈련 브리프 사진 — 출처 기사의 대표 이미지(og:image)를 서버에서 한 번 찾아 훈련 출처에 붙인다.
 * 사용자가 준 주소는 받지 않는다. 훈련 목록이 이미 들고 있는 출처 주소만 쓴다(SSRF 방지).
 * 가져오는 함수는 robots.txt를 지키는 `fetchArticleOgImage`를 넣는다.
 */

export type ArticleImageFetcher = (url: string) => Promise<string>;

/** 구글 뉴스 중계 주소는 기사 페이지가 아니라 구글 로고가 나온다 */
export function isRelayArticleHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "news.google.com" || host.endsWith(".news.google.com");
  } catch {
    return true;
  }
}

/** 사진 후보 출처 — 링크가 있고, 이미 사진이 있거나 중계 주소가 아닌 것 */
export function pickPhotoSource(sources: readonly ExerciseSource[]): ExerciseSource | null {
  for (const source of sources) {
    if (source.imageUrl) return source;
  }
  for (const source of sources) {
    if (source.url && !isRelayArticleHost(source.url)) return source;
  }
  return null;
}

/** 훈련 출처에 `imageUrl`을 채운 새 목록. 앞에서부터 `max`건만 찾고, 못 찾으면 그대로 둔다. */
export async function enrichExercisePhotos(
  exercises: readonly MilitaryExercise[],
  fetchImage: ArticleImageFetcher,
  max = 8,
): Promise<MilitaryExercise[]> {
  const targets = new Set<string>();
  for (const ex of exercises) {
    if (targets.size >= max) break;
    const source = pickPhotoSource(ex.sources);
    if (source && !source.imageUrl && source.url) targets.add(ex.id);
  }
  const found = new Map<string, { url: string; imageUrl: string }>();
  await Promise.all(
    exercises
      .filter((ex) => targets.has(ex.id))
      .map(async (ex) => {
        const source = pickPhotoSource(ex.sources);
        if (!source?.url) return;
        try {
          const imageUrl = await fetchImage(source.url);
          if (imageUrl) found.set(ex.id, { url: source.url, imageUrl });
        } catch {
          /* 사진은 덤이다 — 실패해도 훈련 목록은 그대로 나간다 */
        }
      }),
  );
  return exercises.map((ex) => {
    const hit = found.get(ex.id);
    if (!hit) return ex;
    return {
      ...ex,
      sources: ex.sources.map((s) => (s.url === hit.url ? { ...s, imageUrl: hit.imageUrl } : s)),
    };
  });
}
