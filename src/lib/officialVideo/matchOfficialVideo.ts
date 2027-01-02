/**
 * 글(속보 제목·요약·쇼릴 정류장)에 붙일 **공식 공개 영상**을 결정론적으로 고른다.
 *
 * - 네트워크·LLM 없음. 확인된 카탈로그(`OFFICIAL_PUBLIC_DOMAIN_VIDEOS`) 안에서만 고른다.
 * - 이란·에픽 퓨리 작전 관련 글에만 붙는다. 다른 나라 타격·공습 기사에 CENTCOM 영상이
 *   잘못 붙지 않도록 주제 게이트를 먼저 통과해야 한다.
 * - 붙은 영상은 「이 사건의 현장 영상으로 확인된 것」이 아니다 — 화면 문구에 그렇게 적는다.
 */

import { OFFICIAL_PUBLIC_DOMAIN_VIDEOS } from "@/data/officialPublicDomainVideos";
import { parseOfficialVideo, parseOfficialVideoList, type OfficialVideo } from "@/lib/officialVideo/officialVideo";

/** 주제 게이트 — '에픽 퓨리'·CENTCOM·IRGC, 또는 이란 + 타격/공습 계열 단어 */
const EPIC_FURY_RE = /(epic\s*fury|에픽\s*퓨리)/i;
const COMMAND_RE = /(centcom|중부사령부|u\.s\.\s*central command)/i;
const IRGC_RE = /(irgc|혁명수비대|islamic revolutionary guard)/i;
const IRAN_RE = /(iran|이란)/i;
const STRIKE_RE = /(strike|strikes|airstrike|air strike|공습|타격|missile|미사일|tomahawk|토마호크|combat operation|전투 작전|military target|군사 목표)/i;

/** 영상별 골라내기 단어 — 이란 주제 글 안에서만 본다 */
const VIDEO_KEYWORDS: Record<string, readonly string[]> = {
  // 작전 개시 — 기본값
  "1034784": ["작전 개시", "전투 작전", "combat operations", "initiates", "개시"],
  // 구축함 토마호크
  "1034785": ["tomahawk", "tomahawks", "토마호크", "tlam", "tlams", "destroyer", "destroyers", "구축함"],
  // 항모 전투기·TLAM
  "1034787": [
    "fighter jet",
    "fighter jets",
    "전투기",
    "carrier",
    "aircraft carrier",
    "항모",
    "함재기",
    "theodore roosevelt",
    "george h.w. bush",
  ],
  // 이란 군사 목표 타격
  "1034788": [
    "strike",
    "strikes",
    "airstrike",
    "airstrikes",
    "공습",
    "타격",
    "military target",
    "military targets",
    "군사 목표",
    "missile",
    "missiles",
  ],
};

/** 기본으로 붙는 영상 — 이란 작전 주제인데 더 구체적인 단어가 없을 때 */
const DEFAULT_DVIDS_ID = "1034784";

function includesTerm(haystack: string, term: string): boolean {
  const t = term.toLowerCase();
  if (!t) return false;
  // ASCII 단어는 낱말 경계로, 한글은 그대로 찾는다
  if (/^[a-z0-9 .-]+$/.test(t)) {
    const esc = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`, "i").test(haystack);
  }
  return haystack.includes(t);
}

/** 이 글에 공식 영상 카탈로그를 붙일 주제인가 */
export function isOfficialVideoTopic(text: string): boolean {
  if (!text) return false;
  if (EPIC_FURY_RE.test(text)) return true;
  if (IRGC_RE.test(text)) return true;
  if (COMMAND_RE.test(text) && (IRAN_RE.test(text) || STRIKE_RE.test(text))) return true;
  return IRAN_RE.test(text) && STRIKE_RE.test(text);
}

/**
 * 글에 맞는 공식 영상을 점수순으로 돌려준다. 주제가 아니거나 카탈로그가 비면 빈 배열.
 * 같은 입력이면 언제나 같은 결과다.
 */
export function matchOfficialVideos(
  text: string,
  videos: readonly OfficialVideo[] = OFFICIAL_PUBLIC_DOMAIN_VIDEOS,
  max = 2,
): OfficialVideo[] {
  if (!text || !isOfficialVideoTopic(text)) return [];
  const valid = parseOfficialVideoList(videos);
  if (valid.length === 0) return [];
  const lower = text.toLowerCase();

  const scored = valid.map((video) => {
    const terms = VIDEO_KEYWORDS[video.dvidsId] ?? [];
    let score = 0;
    for (const term of terms) if (includesTerm(lower, term)) score += 1;
    return { video, score };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.video.date !== b.video.date) return b.video.date < a.video.date ? -1 : 1;
    return a.video.dvidsId < b.video.dvidsId ? -1 : a.video.dvidsId > b.video.dvidsId ? 1 : 0;
  });

  const top = scored.filter((s) => s.score > 0);
  if (top.length === 0) {
    const fallback = valid.find((v) => v.dvidsId === DEFAULT_DVIDS_ID);
    return fallback ? [fallback] : [];
  }
  const cap = Math.max(1, Math.floor(max));
  return top.slice(0, cap).map((s) => s.video);
}

/** 한 건의 글(제목·요약·본문)에 붙는 첫 공식 영상 — 없으면 null */
export function pickOfficialVideo(
  parts: ReadonlyArray<string | null | undefined>,
  videos: readonly OfficialVideo[] = OFFICIAL_PUBLIC_DOMAIN_VIDEOS,
): OfficialVideo | null {
  const text = parts.filter((p): p is string => typeof p === "string" && p.trim().length > 0).join(" ");
  if (!text) return null;
  return matchOfficialVideos(text, videos, 1)[0] ?? null;
}

/** 들어온 값이 이미 공식 영상 메타면 검사해서, 아니면 글에서 골라 돌려준다 */
export function resolveOfficialVideo(
  raw: unknown,
  parts: ReadonlyArray<string | null | undefined> = [],
  videos: readonly OfficialVideo[] = OFFICIAL_PUBLIC_DOMAIN_VIDEOS,
): OfficialVideo | null {
  return parseOfficialVideo(raw) ?? pickOfficialVideo(parts, videos);
}
