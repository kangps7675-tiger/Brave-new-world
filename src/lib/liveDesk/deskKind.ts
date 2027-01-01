import type { StackItem } from "@/lib/incidentStack/build";
import { deskCategory } from "@/lib/liveDesk/deskMeta";
import { THEATER_LABELS } from "@/lib/uiStrings";
import type { NewsTheater } from "@/lib/news/types";

/**
 * 우측 창이 보여 주는 두 갈래 (2026-12-28, 필성 지시 「속보 100건 시그널 100건」).
 * - flash: 뉴스 피드가 올린 속보(RSS·NewFeeds)와 텔레그램 채널 보도(필성 「속보는 RSS나 텔레그램에 뜬 보도」)
 * - signal: 라이브유에이 전선·타격, UKMTO 선박, 훈련·정세 같은 현장 신호
 * 한 목록에 섞어 100건에서 자르면 시그널이 먼저 차서 속보가 밀리므로 갈래마다 따로 센다.
 */
export type DeskFeedKind = "flash" | "signal";

export const DESK_FEED_KINDS: readonly DeskFeedKind[] = ["flash", "signal"];

export const DESK_FEED_KIND_LABEL: Record<DeskFeedKind, { ko: string; en: string }> = {
  flash: { ko: "속보", en: "Flash" },
  signal: { ko: "시그널", en: "Signals" },
};

export function deskFeedKind(item: StackItem, isShip: boolean): DeskFeedKind {
  if (isShip) return "signal";
  if (item.source === "liveua" && item.liveua?.origin === "telegram") return "flash";
  return deskCategory(item, isShip) === "flash" ? "flash" : "signal";
}

function isTheater(value: string): value is NewsTheater {
  return Object.prototype.hasOwnProperty.call(THEATER_LABELS.ko, value);
}

/**
 * 카드에 붙일 지역명. 전장(권역) 이름을 먼저, 출처가 준 지명이 있으면 뒤에 붙인다.
 * 전장도 지명도 모르면 null — 지역을 지어내지 않는다.
 * RSS 속보의 `place`는 전장 id이고, 라이브유에이는 `liveua.theater` + `placeLabel`, UKMTO는 지명 문장이다.
 */
export function deskRegionLabel(
  item: Pick<StackItem, "source" | "place" | "liveua">,
  lang: "ko" | "en",
): string | null {
  const place = (item.place ?? "").trim();
  const theater: NewsTheater | null = item.liveua?.theater
    ? item.liveua.theater
    : place && isTheater(place)
      ? place
      : null;
  const theaterText = theater ? THEATER_LABELS[lang][theater] : null;
  const rawId = item.liveua?.regionId ?? null;
  // RSS·NewFeeds 속보의 place는 전장 id뿐이다. 출처가 직접 준 지명은 라이브유에이·UKMTO 같은 현장 신호에서만 쓴다
  const fromFeed = item.source === "rss" || item.source === "newfeeds";
  const placeText = !fromFeed && place && !isTheater(place) && place !== rawId ? place : null;
  if (theaterText && placeText) return `${theaterText} · ${placeText}`;
  return theaterText ?? placeText;
}

/**
 * 섞인 목록(최신순)에서 갈래마다 최신 `cap`건까지만 남긴다 (2027-01-02).
 * 한 목록 전체를 100건에서 자르면 자주 들어오는 시그널이 자리를 다 차지해 속보 탭이 비므로 갈래별로 센다.
 * 입력 순서를 그대로 유지한다.
 */
export function capDeskItemsByKind(
  items: readonly StackItem[],
  shipIds: ReadonlySet<string>,
  cap: number,
): StackItem[] {
  const counts: Record<DeskFeedKind, number> = { flash: 0, signal: 0 };
  const out: StackItem[] = [];
  for (const it of items) {
    const kind = deskFeedKind(it, shipIds.has(it.id));
    if (counts[kind] >= cap) continue;
    counts[kind] += 1;
    out.push(it);
  }
  return out;
}
