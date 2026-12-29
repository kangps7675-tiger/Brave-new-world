import { matchGazetteerAll, type GazetteerEntry } from "@/lib/geo/gazetteer";
import { matchConflictCategory } from "@/lib/conflictEvents/categoryKeywords";
import { classifyLongformNews } from "@/lib/news/featureAnalysisNoise";
import type { RawConflictEvent } from "@/lib/conflictEvents/types";
import type { HeroStatus, MediaTrustTier, NewsStreamItem } from "@/lib/news/types";

export type ExtractableItem = {
  id: string;
  title: string;
  snippet?: string | null;
  sourceName: string;
  sourceUrl?: string | null;
  /** 기사 주소 — 매체가 스스로 붙인 해설·칼럼 칸 판별용 */
  link?: string | null;
  /** RSS 카테고리 — Opinion·Analysis·Features 표지 판별용 */
  category?: string | null;
  occurredAt?: string | null;
  trustTier?: MediaTrustTier | null;
  heroStatus?: HeroStatus | null;
  channel?: RawConflictEvent["channel"];
};

function blobOf(item: ExtractableItem): string {
  return `${item.title} ${item.snippet ?? ""}`.trim();
}

/**
 * 제목에만 드러나는 해설·칼럼·예고 표지.
 * `featureAnalysisNoise`의 표지·생김새 판정을 먼저 쓰고, 거기 없는 것만 아래에서 더 본다.
 */
const ANALYSIS_PREVIEW_RE = new RegExp(
  [
    "\\b(?:analysis|analy[sz]es?|explainer|explained|opinion|op-?ed|commentary|column|editorial|takeaways?|what\\s+to\\s+know|what\\s+we\\s+know|what\\s+it\\s+means|what\\s+[^?]{0,60}\\s+means\\s+for|could\\s+mean|signals?\\s+for|preview|what\\s+to\\s+expect|look(?:ing)?\\s+ahead|outlook|year\\s+in\\s+review|roundup|recap|deep\\s+dive)\\b",
    // 「Why …?」「How …?」 — 질문형 해설 제목
    "\\b(?:why|how)\\b[^.!?]{0,80}\\?",
    // 예고 — 「(러시아) will hold drills」「plans to test a missile」
    "\\b(?:will|plans?\\s+to|set\\s+to|expected\\s+to|scheduled\\s+to)\\s+(?:hold|stage|conduct|launch|test|fire|begin|start)\\b",
    // 한국어 표지·예고
    "분석|해설|칼럼|사설|논평|기고|전망|예고|총정리|해부|일문일답|심층\\s*기획|예정|예고",
  ].join("|"),
  "i",
);

/** 해설·칼럼·예고 기사면 분쟁 이벤트 후보로 쓰지 않는다 */
export function isConflictAnalysisOrPreview(item: {
  title: string;
  snippet?: string | null;
  link?: string | null;
  category?: string | null;
}): boolean {
  const title = (item.title ?? "").replace(/\s+/g, " ").trim();
  if (!title) return false;
  if (
    classifyLongformNews({
      title,
      summary: item.snippet ?? "",
      link: item.link ?? null,
      category: item.category ?? null,
    })
  ) {
    return true;
  }
  return ANALYSIS_PREVIEW_RE.test(title);
}

/**
 * 좌표로 쓸 수 있는 가장 정밀한 지명 — **국가 정밀도는 뺀다**.
 * `matchGazetteerAll`(국가 제외)을 쓰고, 도시 > 해역(region) 순, 같은 정밀도면 더 긴 별칭이 이긴다.
 * (2026-12-29 상-7) 나라 이름만 나온 기사가 그 나라 한가운데에 '미사일·교전' 마커로 찍히던 것을 막는다.
 */
function escapeRe(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function aliasAppears(text: string, alias: string): boolean {
  const trimmed = alias.trim();
  if (!trimmed) return false;
  if (/[a-z]/i.test(trimmed) && !/[가-힣]/.test(trimmed)) {
    return new RegExp(`\\b${escapeRe(trimmed)}\\b`, "i").test(text);
  }
  return text.toLowerCase().includes(trimmed.toLowerCase());
}

function bestLocatedPlace(text: string): GazetteerEntry | null {
  const hits = matchGazetteerAll(text);
  if (hits.length === 0) return null;
  let best: { entry: GazetteerEntry; spec: number; aliasLen: number } | null = null;
  for (const entry of hits) {
    const spec = entry.precision === "city" ? 2 : entry.precision === "region" ? 1 : 0;
    let aliasLen = 0;
    for (const alias of entry.aliases) {
      if (aliasAppears(text, alias)) aliasLen = Math.max(aliasLen, alias.length);
    }
    if (!best || spec > best.spec || (spec === best.spec && aliasLen > best.aliasLen)) {
      best = { entry, spec, aliasLen };
    }
  }
  return best?.entry ?? null;
}

/**
 * 키워드+지명 1차 매칭.
 * 좌표는 gazetteer(도시·시설·해역) 성공 시에만 채운다. 실패하면 lat/lng null — 지어내지 않음.
 * 카테고리 키워드가 없거나 해설·칼럼·예고 기사면 후보가 아니다.
 */
export function extractRawConflictEvent(item: ExtractableItem): RawConflictEvent | null {
  if (isConflictAnalysisOrPreview(item)) return null;
  const blob = blobOf(item);
  const cat = matchConflictCategory(blob);
  if (!cat) return null;
  const place = bestLocatedPlace(blob);
  return {
    id: item.id,
    title: item.title.trim(),
    snippet: (item.snippet ?? "").trim(),
    sourceName: item.sourceName,
    sourceUrl: item.sourceUrl ?? null,
    occurredAt: item.occurredAt ?? null,
    category: cat.category,
    keywords: cat.keywords,
    theater: place?.theater ?? null,
    lat: place ? place.lat : null,
    lng: place ? place.lng : null,
    matchedPlaceId: place?.id ?? null,
    extraction: "gazetteer",
    trustTier: item.trustTier ?? null,
    heroStatus: item.heroStatus ?? null,
    channel: item.channel ?? "rss",
  };
}

export function extractRawConflictEvents(items: ExtractableItem[]): RawConflictEvent[] {
  const out: RawConflictEvent[] = [];
  for (const item of items) {
    const raw = extractRawConflictEvent(item);
    if (raw) out.push(raw);
  }
  return out;
}

/** 좌표 없는 후보는 지도에 올리지 않는다. LLM 게이트 전 단계. */
export function locatedEventsOnly(events: RawConflictEvent[]): RawConflictEvent[] {
  return events.filter(
    (e) => typeof e.lat === "number" && typeof e.lng === "number" && Number.isFinite(e.lat) && Number.isFinite(e.lng),
  );
}

/** 좌표 미확정 + 카테고리 키워드는 걸린 애매 케이스 — LLM 후보 */
export function ambiguousUnlocatedEvents(events: RawConflictEvent[]): RawConflictEvent[] {
  return events.filter(
    (e) =>
      e.category !== "unknown" &&
      e.keywords.length > 0 &&
      (e.lat == null || e.lng == null),
  );
}

export function newsStreamItemToExtractable(item: NewsStreamItem): ExtractableItem {
  return {
    id: item.id,
    title: item.title,
    snippet: item.summary ?? "",
    sourceName: item.source,
    sourceUrl: item.link,
    link: item.link,
    category: item.category ?? null,
    occurredAt: item.pubDate,
    trustTier: item.trustTier,
    channel: "rss",
  };
}
