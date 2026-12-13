import { matchConflictCategory } from "@/lib/conflictEvents/categoryKeywords";
import { displaySourceName } from "@/lib/conflictEvents/confidence";
import { matchGazetteer } from "@/lib/geo/gazetteer";
import { dropKoreanSegments, hasHangul } from "@/lib/markerLang";
import type { ScoredEvent } from "@/data/eventTiers";
import type { RawConflictEvent } from "@/lib/conflictEvents/types";
import type { LabelLanguage } from "@/lib/layerPrefs";

function eventBlob(event: ScoredEvent): string {
  return `${event.title ?? ""} ${event.category ?? ""} ${event.country ?? ""}`;
}

/**
 * GDELT 포인트 → 사건 원자료.
 *
 * `event.title`은 인제스트 워커가 만든 한국어 라벨(`우크라이나 지정학 긴장 · 무력 충돌 · RUS · …`)을
 * 앞에 달고 온다. EN 화면(lang="en")에서는 그 한국어 조각을 떼고 남는 제목만 쓴다.
 * 남는 것이 없으면 null — 한글 제목을 영문 지구본에 찍지 않는다.
 */
export function scoredEventToRaw(
  event: ScoredEvent,
  lang: LabelLanguage = "ko",
): RawConflictEvent | null {
  const blob = eventBlob(event);
  const cat = matchConflictCategory(blob);
  const place = matchGazetteer(blob);
  const rawTitle = (event.title ?? event.category ?? "GDELT event").trim();
  const title = lang === "en" ? dropKoreanSegments(rawTitle) : rawTitle;
  // EN 화면에는 한글이 한 글자도 남지 않게 한다 — 남으면 그 포인트는 마커가 되지 않는다
  if (!title || (lang === "en" && hasHangul(title))) return null;
  return {
    id: event.id,
    title,
    snippet: event.category ?? "",
    sourceName: displaySourceName("GDELT", event.sourceUrl),
    sourceUrl: event.sourceUrl,
    occurredAt: event.createdAt ?? event.eventDate,
    category: cat?.category ?? "unknown",
    keywords: cat?.keywords ?? [],
    theater: place?.theater ?? null,
    lat: event.lat,
    lng: event.lng,
    matchedPlaceId: place?.id ?? null,
    extraction: "gdelt",
    channel: "gdelt",
  };
}

export function scoredEventsToRaw(
  events: ScoredEvent[],
  lang: LabelLanguage = "ko",
): RawConflictEvent[] {
  const out: RawConflictEvent[] = [];
  for (const event of events) {
    const raw = scoredEventToRaw(event, lang);
    if (raw) out.push(raw);
  }
  return out;
}
