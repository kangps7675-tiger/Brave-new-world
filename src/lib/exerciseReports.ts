import { inferActorsFromText, type ExerciseActor } from "@/lib/militaryExercises";
import { isLongformNews } from "@/lib/news/featureAnalysisNoise";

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
  // 대북한 훈련·발표 질의 (2026-12-19 추가) — 북한군 훈련·합참 탐지 보도
  { category: null, lang: "ko", query: '북한군 훈련 OR 북한 군사훈련 OR "조선인민군" 훈련 OR 북한 포병 훈련 when:14d' },
  { category: null, lang: "en", query: '"Korean People\'s Army" exercise OR drill OR "firing drill" when:14d' },
  { category: null, lang: "ko", query: "군사훈련 실시 when:7d" },
  { category: null, lang: "ko", query: "연합훈련 OR 합동훈련 국방부 when:7d" },
  { category: null, lang: "ko", query: "육군 기갑 OR 포병 훈련 when:7d" },
  { category: null, lang: "ko", query: "한미 상륙훈련 OR 해상훈련 OR 해군 훈련 when:8d" },
  { category: null, lang: "en", query: '"military exercise" when:7d' },
  { category: null, lang: "en", query: '"live fire" drill when:8d' },
  { category: null, lang: "en", query: "joint exercise navy when:7d" },
  { category: null, lang: "en", query: "air force drill when:7d" },
  // 육상 기동·포병·상륙·해군 훈련 — 주요국 훈련장·해역까지 지명 매칭이 닿게 넓힌다
  { category: null, lang: "en", query: '"armored drill" OR "armoured exercise" OR "tank drill" when:8d' },
  { category: null, lang: "en", query: '"artillery drill" OR "artillery exercise" when:8d' },
  { category: null, lang: "en", query: '"amphibious exercise" OR "amphibious landing" when:8d' },
  { category: null, lang: "en", query: '"naval exercise" OR "fleet exercise" when:7d' },
  { category: null, lang: "en", query: "NATO soldiers exercise when:7d" },
  { category: null, lang: "en", query: '"army exercise" Europe when:7d' },
  { category: null, lang: "en", query: '"Indo-Pacific" military exercise when:8d' },
  { category: null, lang: "en", query: '"Middle East" military exercise when:8d' },
];

export function exerciseFeedUrl(entry: ExerciseNewsQuery): string {
  const locale =
    entry.lang === "en" ? "hl=en-US&gl=US&ceid=US:en" : "hl=ko&gl=KR&ceid=KR:ko";
  return `https://news.google.com/rss/search?q=${encodeURIComponent(entry.query)}&${locale}`;
}

/** 훈련 기사를 가리키는 낱말 — 제목(headline)에서만 본다. 요약의 낱말만으로는 통과하지 않는다. */
const DRILL_WORD_RE =
  /military\s*exercise|(?:joint|naval|amphibious|ground|field|army|armored|armoured|artillery|maritime|combined)\s+exercise|(?:armored|armoured|artillery|tank|amphibious|infantry)\s+(?:drill|training)|live[- ]?fire|war\s*games?|drill|훈련|실사격|실탄사격|연합훈련|합동훈련|演习/i;

/**
 * 해설·논평·분석 제목 — 훈련 자체의 실시 보도가 아니다.
 * `featureAnalysisNoise`의 기획 기사 판정과 함께, 훈련 기사에서 자주 보이는
 * `how`·`what … reveals/shows/signal`·`takeaways`·한국어 분석 표지를 더한다.
 */
const ANALYSIS_TITLE_RE =
  /\bhow\b|\bwhy\b|\bwhat\b[^?]{0,120}?\b(?:reveals?|shows?|signals?|means?|spells?|tells)\b|\bexplainers?\b|\banalysis\b|\bopinion\b|\bcolumns?\b|\btakeaways?\b|\bwhat to know\b|\bcould mean\b|\bimplications?\b|분석|해설|칼럼|논평|시사점|비결|역량|어떻게|무엇을|전망/i;

/** 장비·시스템·기술 소개 — 훈련 실시가 아니라 능력 자랑·기술 기사다 */
const EQUIPMENT_SYSTEM_RE =
  /data[-\s]?sharing|\bsystems?\b|\bnetworks?\b|\bsoftware\b|\bcombat\s+edge\b|\bcapabilit(?:y|ies)\b|\bboosting\b|데이터\s?공유|\b시스템\b|네트워크|소프트웨어|전투력\s?강화|역량\s?강화/i;

/** 실제 훈련 실시·발표 동사(영문·국문) */
const EXERCISE_EVENT_RE =
  /\b(?:holds?|held|holding|conducts?|conducted|conducting|starts?|started|starting|begins?|began|beginning|launch(?:es|ed|ing)?|wraps?(?:\s+up)?|wrapped(?:\s+up)?|completes?|completed|commences?|commenced|kicks?\s+off|kicked\s+off|stages?|staged|mounts?|mounted|runs?|ran|running|opens?|opened|ends?|ended|carries?\s+out|carried\s+out|announces?|announced)\b|실시|돌입|개시|종료|진행|발표|개최|시작|마무리|마쳤|벌였|벌인|열려|열린|열었다/i;

/** 명확한 훈련 고유명 — 동사가 없어도 훈련 실시 기사로 본다 */
const NAMED_EXERCISE_RE =
  /\b(?:Freedom\s+Shield|Freedom\s+Edge|Ulchi(?:\s+Freedom)?|Talisman\s+Sabre|RIMPAC|Zapad|Vostok|Han\s*Kuang|Key\s+Resolve|Foal\s+Eagle|Ssang\s*Yong|Balikatan|Cobra\s+Gold|Malabar|Steadfast\s+(?:Defender|Noon|Jupiter)|Saber\s+Strike|Iron\s+Fist|Northern\s+Edge|Valiant\s+Shield|Dynamic\s+(?:Force|Monger)|Trident\s+Juncture|Cold\s+Response|Defender\s+(?:Europe|Africa|\d{4})|Global\s+Thunder|Keen\s+Sword|Resolute\s+Dragon|Super\s+Garuda\s+Shield|Kakadu|Iron\s+Resolve|Crimson\s+Dagger|Joint\s+Warrior|Noble\s+Partner|BALTOPS|Sea\s+Breeze|Pitch\s+Black|Red\s+Flag|Arctic\s+Edge|African\s+Lion|Flintlock|Cutlass\s+Express|Neptune\s+Strike|Formidable\s+Shield)\b|한광\s*훈련|태극\s*연습|호국\s*훈련|키\s*리졸브|독수리\s*훈련|쌍용\s*훈련|을지\s*프리덤|자유의\s*방패|프리덤\s*(?:실드|에지)|발리카탄|코브라\s*골드|맬라바|림팩|자파드|보스토크/;

/** 제목에 실제 훈련 실시·발표 동사나 명확한 훈련 고유명이 있는가 */
export function hasExerciseEventCue(title: string): boolean {
  return EXERCISE_EVENT_RE.test(title) || NAMED_EXERCISE_RE.test(title);
}

/** 제목에 명확한 훈련 고유명(Freedom Shield·한광훈련…)이 있는가 */
export function hasExerciseName(title: string): boolean {
  return NAMED_EXERCISE_RE.test(title);
}

/**
 * 훈련을 다루지만 훈련 자체의 실시 보도가 아닌 해설·논평·장비·시스템 소개 제목인가.
 *
 * 장비·시스템 낱말(`system`·`network`·`software`·`capability`…)이 있어도
 * 실제 훈련 실시·발표 동사와 훈련 표지가 함께 있으면 통과시킨다 —
 * 예: "U.S. Army holds live-fire exercise with new THAAD system" (2026-12-29 과차단 보완).
 * 해설·기획 표지(`how`·`what … reveals` 등)가 있으면 장비 예외를 주지 않는다(SCMP 해설 계속 차단).
 */
export function isExerciseAnalysisOrGearTitle(title: string): boolean {
  if (isLongformNews({ title })) return true;
  if (ANALYSIS_TITLE_RE.test(title)) return true;
  if (!EQUIPMENT_SYSTEM_RE.test(title)) return false;
  const named = NAMED_EXERCISE_RE.test(title);
  const drillCue = named || DRILL_WORD_RE.test(title);
  const eventCue = named || EXERCISE_EVENT_RE.test(title);
  return !(drillCue && eventCue);
}

/**
 * 훈련 기사 여부 — 제목에 훈련 낱말 + (실제 훈련 실시·발표 동사 또는 훈련 고유명)이 있고,
 * 해설·칼럼·장비/시스템 소개가 아니며, 행위자를 알아볼 수 있어야 한다.
 * 요약(summary)은 행위자 보완에만 쓰고, 요약의 훈련 낱말만으로는 통과하지 않는다.
 */
export function isExerciseArticle(title: string, summary = ""): boolean {
  const headline = title.replace(/\s+/g, " ").trim();
  if (!headline) return false;
  const named = NAMED_EXERCISE_RE.test(headline);
  if (!DRILL_WORD_RE.test(headline) && !named) return false;
  if (isExerciseAnalysisOrGearTitle(headline)) return false;
  if (!named && !EXERCISE_EVENT_RE.test(headline)) return false;
  const actors = inferActorsFromText(`${headline} ${summary}`);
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
