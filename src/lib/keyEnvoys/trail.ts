import type { KeyEnvoy } from "@/data/keyEnvoys";
import type { LeadershipFeedItem } from "@/lib/leadership/types";

/**
 * 비공식 특사·핵심 협상 창구의 「최근 공개 보도」 매칭.
 *
 * 새 수집기·LLM·유료 API 없이, 화면이 이미 받는 `/api/news-stream`과 `/api/official-docs`를
 * 인물 이름·별칭으로 결정론적으로 찾는다. 제목(번역 제목과 원문 제목)만 본다.
 * 매칭이 0건이면 지어내지 않고 빈 목록을 돌려준다 — 화면이 "최근 수신된 공개 보도 없음"으로 비운다.
 */

/** 카드 한 장에 붙이는 최근 보도 최대 건수 */
export const ENVOY_TRAIL_LIMIT = 4;

/** 매칭이 0건일 때 화면에 그대로 적는 문구 */
export const ENVOY_TRAIL_EMPTY_LABEL = {
  ko: "최근 수신된 공개 보도 없음",
  en: "No recent public reporting received",
} as const;

export type EnvoyTrailRow = {
  id: string;
  kind: "news" | "doc";
  title: string;
  url: string;
  source: string;
  at: string;
};

export function normalizeEnvoyText(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

const HANGUL = /[가-힣]/;

function isHangul(char: string | undefined): boolean {
  return char !== undefined && HANGUL.test(char);
}

/** "피단"·"쿠슈너" 같은 이름이 낱말 꼬리에서 걸리지 않게 앞 글자를 본다 */
function isShortHangul(term: string): boolean {
  return term.length <= 2 && HANGUL.test(term);
}

/**
 * 정규식 없이 단어 경계를 본다. 영어·숫자로 시작하거나 끝나는 별칭은 앞뒤가 글자·숫자면 건너뛴다.
 * 한글 두 글자 이하 별칭은 앞 글자가 한글이면 다른 낱말로 본다("피단"이 "선피단"에 붙지 않게).
 */
export function termInEnvoyText(haystack: string, term: string): boolean {
  const needle = normalizeEnvoyText(term);
  if (!needle) return false;
  const asciiLeft = /[a-z0-9]/.test(needle[0] ?? "");
  const asciiRight = /[a-z0-9]/.test(needle[needle.length - 1] ?? "");
  let from = 0;
  while (from <= haystack.length) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) return false;
    const before = at > 0 ? haystack[at - 1] : undefined;
    const after = at + needle.length < haystack.length ? haystack[at + needle.length] : undefined;
    const leftOk =
      (!asciiLeft || before === undefined || !/[a-z0-9]/.test(before)) &&
      !(isShortHangul(needle) && isHangul(before));
    const rightOk = !asciiRight || after === undefined || !/[a-z0-9]/.test(after);
    if (leftOk && rightOk) return true;
    from = at + 1;
  }
  return false;
}

/** 글에 이 특사의 영·한 이름이나 별칭이 있는가 */
export function matchEnvoyText(text: string, envoy: Pick<KeyEnvoy, "aliases">): boolean {
  const haystack = normalizeEnvoyText(text);
  if (!haystack) return false;
  return envoy.aliases.some((alias) => termInEnvoyText(haystack, alias));
}

/** 속보·공식문서 한 건에서 제목(화면 언어 제목과 원문 제목)만 모은다 */
function envoyMatchText(item: Pick<LeadershipFeedItem, "title" | "originalTitle">): string {
  return `${item.title} ${item.originalTitle ?? ""}`;
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/**
 * 속보·공식문서 목록에서 이 특사의 이름이 제목에 나온 기록만 최신순으로 모은다.
 * 같은 원문 주소는 한 번만 싣고, 원문 링크가 없는 항목은 뺀다.
 */
export function envoyTrailFromItems(
  envoy: Pick<KeyEnvoy, "aliases">,
  items: readonly LeadershipFeedItem[],
  limit = ENVOY_TRAIL_LIMIT,
): EnvoyTrailRow[] {
  const seen = new Set<string>();
  const rows: EnvoyTrailRow[] = [];
  for (const item of items) {
    if (item.kind !== "news" && item.kind !== "doc") continue;
    if (!isHttpUrl(item.url)) continue;
    if (!matchEnvoyText(envoyMatchText(item), envoy)) continue;
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    rows.push({
      id: item.id,
      kind: item.kind,
      title: item.title,
      url: item.url,
      source: item.source,
      at: item.at,
    });
  }
  rows.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  return rows.slice(0, Math.max(0, limit));
}

/** 모든 특사의 최근 보도 목록을 한 번에 만든다 */
export function buildEnvoyTrails(
  envoys: readonly KeyEnvoy[],
  items: readonly LeadershipFeedItem[],
  limit = ENVOY_TRAIL_LIMIT,
): Record<string, EnvoyTrailRow[]> {
  const out: Record<string, EnvoyTrailRow[]> = {};
  for (const envoy of envoys) out[envoy.id] = envoyTrailFromItems(envoy, items, limit);
  return out;
}

/** 화면에 적는 날짜 — 2026. 12. 16. / 16 Dec 2026 */
export function envoyDateLabel(iso: string, lang: "ko" | "en"): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return iso;
  const date = new Date(time);
  if (lang === "ko") {
    return `${date.getUTCFullYear()}. ${date.getUTCMonth() + 1}. ${date.getUTCDate()}.`;
  }
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
