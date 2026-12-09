import { inferActorsFromText, type ExerciseActor } from "@/lib/militaryExercises";

export type ExerciseCategory = "cn" | "tw" | "rok" | "ru" | "trilateral";

export const EXERCISE_CATEGORY_LABEL: Record<ExerciseCategory, string> = {
  cn: "중국군 훈련",
  tw: "대만군 훈련",
  rok: "한국군 훈련",
  ru: "러시아군 훈련",
  trilateral: "한미일 연합훈련",
};

export type ExerciseNewsQuery = {
  category: ExerciseCategory | null;
  query: string;
  lang: "ko" | "en";
};

/**
 * 훈련 기사 수집 질의.
 *
 * 좁은 5개 질의는 최근 2주에 결과가 0~8건이라 지도에 올릴 훈련이 거의 남지 않았다.
 * 넓은 한국어 질의와 영어 질의를 더한다. 영어권은 .mil·DVIDS·Reuters처럼
 * 발표 주체가 분명한 출처가 많아 검증에 유리하다.
 */
export const EXERCISE_NEWS_QUERIES: ExerciseNewsQuery[] = [
  { category: "cn", lang: "ko", query: '"인민해방군" OR "PLA" 훈련 OR exercise 대만해협 OR "Taiwan Strait" when:14d' },
  { category: "tw", lang: "ko", query: '대만 국방부 훈련 OR "Han Kuang" OR "한광훈련" when:14d' },
  { category: "rok", lang: "ko", query: '합참 자체훈련 OR "태극연습" OR "호국훈련" 발표 when:14d' },
  { category: "ru", lang: "ko", query: '"러시아 국방부" 훈련 OR "Russian Ministry of Defence" exercise when:14d' },
  { category: "trilateral", lang: "ko", query: '한미일 훈련 OR "Freedom Edge" OR "Freedom Shield" 발표 when:14d' },
  { category: null, lang: "ko", query: "군사훈련 실시 when:7d" },
  { category: null, lang: "ko", query: "연합훈련 OR 합동훈련 국방부 when:7d" },
  { category: null, lang: "en", query: '"military exercise" when:7d' },
  { category: null, lang: "en", query: '"live fire" drill when:8d' },
  { category: null, lang: "en", query: "joint exercise navy when:7d" },
  { category: null, lang: "en", query: "air force drill when:7d" },
];

export function exerciseFeedUrl(entry: ExerciseNewsQuery): string {
  const locale =
    entry.lang === "en" ? "hl=en-US&gl=US&ceid=US:en" : "hl=ko&gl=KR&ceid=KR:ko";
  return `https://news.google.com/rss/search?q=${encodeURIComponent(entry.query)}&${locale}`;
}

/** 훈련 기사 여부 — 군사훈련 키워드 + 인식 가능한 행위자가 모두 있어야 한다. */
export function isExerciseArticle(text: string): boolean {
  const hasDrillWord =
    /military\s*exercise|joint\s*exercise|live[- ]?fire|war\s*games?|drill|훈련|실사격|실탄사격|연합훈련|합동훈련|演习/i.test(
      text,
    );
  if (!hasDrillWord) return false;
  const actors = inferActorsFromText(text);
  return actors.some((a) => a !== "other");
}

/** 기사에서 언급된 행위자로부터 5개 카테고리 중 하나를 추정한다. 근거는 원문 발견용일 뿐,
 * 자동으로 사건을 확정하거나 지도 좌표를 부여하지 않는다. */
export function exerciseCategoryFromActors(actors: ExerciseActor[]): ExerciseCategory | null {
  const set = new Set(actors);
  if (set.has("rok") && set.has("us") && set.has("jp")) return "trilateral";
  if (set.size === 1) {
    const only = actors[0];
    if (only === "cn" || only === "tw" || only === "ru" || only === "rok") return only;
  }
  return null;
}

export type ExerciseArticleCandidate = {
  title: string;
  link: string;
  pubDate: string;
  publisher?: string;
  /** 피드 요약 — 지명 판독에만 쓴다 */
  summary?: string;
  /** 정부·군이 직접 올린 문서면 true (official_doc_feed) */
  official?: boolean;
  actors: ExerciseActor[];
  category: ExerciseCategory | null;
  queriedCategories: ExerciseCategory[];
  status: "needs-review";
};
