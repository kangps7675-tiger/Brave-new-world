/**
 * 모바일 사건 카드 피드 — 순서·필터·토글만 계산하는 순수 함수.
 *
 * 화면(`components/globe/MobileEventFeed`)은 이 값들을 종이 위에 놓기만 한다.
 * 폰 세로 화면에서는 지구본을 열지 않고 이 카드 목록이 첫 화면이 되고,
 * 카드를 누르면 양피지 사건 파일(ParchmentDossier)이 열린다.
 */

import type { StackItem } from "@/lib/incidentStack/build";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import {
  classifyFlashItem,
  type FlashCategory,
  type FlashCategoryTab,
} from "@/lib/liveDesk/flashCategory";
import { stripRawUrls } from "@/lib/parchmentText";

/** 상태 필터 — 랜딩이 약속한 세 칸(확인·유력·자료 없음)과 같은 말을 쓴다. */
export type MobileFeedFilter = "all" | FlashVerdict;

/** 카드 한 장에 필요한 값만 추린 한 줄 */
export type MobileFeedRow = {
  id: string;
  title: string;
  /** 지역 이름 — 없으면 좌표, 그것도 없으면 "위치 미상" */
  place: string;
  /** epoch ms */
  at: number;
  lat: number;
  lng: number;
  verdict: FlashVerdict;
  /** 독립 보도 매체 수 (확인 상태의 근거) */
  sourceCount: number;
  /** 같은 사건으로 받아 둔 정부 1차 문서 수 */
  docCount: number;
  /** 카드에 한두 줄로 붙는 요약 — 비어 있으면 카드에서 줄을 뺀다 */
  summary: string;
  /** 속보 갈래 — 속보 뉴스 / 피격·전술 전보. 갈래 거르기에만 쓴다(없으면 전체에만 든다) */
  category?: FlashCategory;
};

/** 갈래 칩 순서 — 전체 → 속보 뉴스 → 피격·전술 전보 */
export type MobileFeedCategory = FlashCategoryTab;
export const MOBILE_FEED_CATEGORIES: readonly MobileFeedCategory[] = ["all", "news", "field"];

/** 갈래로 거르기. "all"이면 전부 */
export function filterMobileFeedByCategory(
  rows: readonly MobileFeedRow[],
  category: MobileFeedCategory,
): MobileFeedRow[] {
  if (category === "all") return [...rows];
  return rows.filter((r) => r.category === category);
}

/** 갈래 칩에 붙는 숫자 — 거르기 전 목록 기준 */
export function mobileFeedCategoryCounts(rows: readonly MobileFeedRow[]): Record<MobileFeedCategory, number> {
  const counts: Record<MobileFeedCategory, number> = { all: rows.length, news: 0, field: 0 };
  for (const r of rows) {
    if (r.category === "news") counts.news += 1;
    else if (r.category === "field") counts.field += 1;
  }
  return counts;
}

/** 필터 칩 순서 — 전체 → 확인 → 유력 → 자료 없음 */
export const MOBILE_FEED_FILTERS: readonly MobileFeedFilter[] = ["all", "confirmed", "likely", "solo", "nodata"];

/** 지도에서 보기 / 지구본 보기로 넘어가는 두 칸 */
export type MobileFeedPane = "feed" | "map";

export const MOBILE_FEED_LIMIT = 60;

function isFiniteCoord(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
}

/**
 * 최신순. 같은 시각이면 id 순으로 고정해 렌더가 흔들리지 않게 한다.
 * 들어온 배열은 건드리지 않는다.
 */
export function sortMobileFeedRows(rows: readonly MobileFeedRow[]): MobileFeedRow[] {
  return [...rows].sort((a, b) => {
    const dt = (Number.isFinite(b.at) ? b.at : 0) - (Number.isFinite(a.at) ? a.at : 0);
    if (dt !== 0) return dt;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** 상태 칸으로 거르기. "all"이면 전부 */
export function filterMobileFeedRows(
  rows: readonly MobileFeedRow[],
  filter: MobileFeedFilter,
): MobileFeedRow[] {
  if (filter === "all") return [...rows];
  return rows.filter((r) => r.verdict === filter);
}

/** 칩에 붙는 숫자 — 거르기 전 목록 기준 */
export function mobileFeedCounts(rows: readonly MobileFeedRow[]): Record<MobileFeedFilter, number> {
  const counts: Record<MobileFeedFilter, number> = {
    all: rows.length,
    confirmed: 0,
    likely: 0,
    solo: 0,
    nodata: 0,
  };
  for (const r of rows) counts[r.verdict] += 1;
  return counts;
}

/** 화면에 놓을 순서: 최신순으로 정렬한 뒤 상태 칸으로 거르고 상한에서 자른다. */
export function visibleMobileFeedRows(
  rows: readonly MobileFeedRow[],
  filter: MobileFeedFilter,
  limit = MOBILE_FEED_LIMIT,
): MobileFeedRow[] {
  return filterMobileFeedRows(sortMobileFeedRows(rows), filter).slice(0, Math.max(0, limit));
}

/** 카드에 붙는 지역 — 지명 → 좌표 → "위치 미상" */
export function mobileFeedPlace(place: string | null | undefined, lat: number, lng: number, en = false): string {
  const named = (place ?? "").trim();
  if (named) return named;
  if (isFiniteCoord(lat, lng)) {
    const ns = lat >= 0 ? "N" : "S";
    const ew = lng >= 0 ? "E" : "W";
    return `${Math.abs(lat).toFixed(2)}°${ns} ${Math.abs(lng).toFixed(2)}°${ew}`;
  }
  return en ? "No place" : "위치 미상";
}

/** 카드 시각 — 분 단위 UTC. 지구본·사건 파일과 같은 표기를 쓴다. */
export function mobileFeedUtcStamp(at: number | null | undefined): string {
  if (at == null || !Number.isFinite(at)) return "—";
  return `${new Date(at).toISOString().slice(5, 16).replace("T", " ")} UTC`;
}

const SUMMARY_MAX = 160;

/** 카드에 붙는 한두 줄 요약 — 원문 본문 → 사건 설명 → 없으면 빈 문자열 */
export function mobileFeedSummary(item: Pick<StackItem, "detail" | "liveua">, en = false): string {
  void en;
  const raw =
    item.liveua?.bodyKo?.trim() ||
    item.liveua?.body?.trim() ||
    (item.detail ?? "").trim() ||
    "";
  if (!raw) return "";
  // 생 URL은 카드 글자로 싣지 않는다 — 원문은 사건 파일의 「원문 열기」 버튼으로 연다
  const flat = stripRawUrls(raw).replace(/\s+/g, " ").trim();
  if (!flat) return "";
  if (flat.length <= SUMMARY_MAX) return flat;
  return `${flat.slice(0, SUMMARY_MAX - 1).trimEnd()}…`;
}

/** 사건 한 건 → 카드 한 장 */
export function mobileFeedRowFrom(
  item: Pick<StackItem, "id" | "title" | "source" | "place" | "at" | "lat" | "lng" | "detail" | "liveua">,
  verdict: FlashVerdict,
  sourceCount: number,
  docCount: number,
  en = false,
): MobileFeedRow {
  return {
    id: item.id,
    title: item.title,
    place: mobileFeedPlace(item.place, item.lat, item.lng, en),
    at: item.at,
    lat: item.lat,
    lng: item.lng,
    verdict,
    sourceCount: Math.max(0, sourceCount),
    docCount: Math.max(0, docCount),
    summary: mobileFeedSummary(item, en),
    category: classifyFlashItem(item),
  };
}

/** 피드 ↔ 지도(지구본) 토글 — 누를 때마다 반대편 */
export function nextMobileFeedPane(pane: MobileFeedPane): MobileFeedPane {
  return pane === "feed" ? "map" : "feed";
}

/** 토글 두 칸의 이름. 폰에서는 지구본이 없으므로 2D 지도다. */
export function mobileFeedPaneLabel(
  pane: MobileFeedPane,
  surface: "globe" | "map",
  en = false,
): string {
  if (pane === "feed") return en ? "Feed" : "피드";
  return surface === "globe" ? (en ? "Globe" : "지구본") : en ? "Map" : "지도";
}

/** 칸이 비었을 때 — 왜 비었는지와 무엇을 하면 되는지 */
export function mobileFeedEmptyText(filter: MobileFeedFilter, en = false): { title: string; note: string } {
  if (filter === "confirmed") {
    return {
      title: en ? "No confirmed event yet" : "확인된 사건이 아직 없습니다",
      note: en
        ? "Confirmed means two or more independent outlets reported it, one of them a wire or major outlet."
        : "확인은 독립 매체 둘 이상이 보도했고 그중 하나가 통신사·주요 매체일 때 붙습니다.",
    };
  }
  if (filter === "likely") {
    return {
      title: en ? "No likely event" : "유력한 사건이 없습니다",
      note: en
        ? "Likely means one tier-1 outlet with a clear editorial desk, or two or more other independent outlets."
        : "유력은 데스크가 분명한 1등급 매체 한 곳, 또는 다른 독립 매체 두 곳 이상이 보도한 상태입니다.",
    };
  }
  if (filter === "solo") {
    return {
      title: en ? "No single report" : "단독 보도가 없습니다",
      note: en
        ? "A single report comes from one outlet outside tier 1. It moves up once an outlet with a clear editorial desk reports it."
        : "단독 보도는 1등급이 아닌 매체 한 곳만 낸 소식입니다. 데스크가 분명한 매체가 보도하면 유력으로 올라갑니다.",
    };
  }
  if (filter === "nodata") {
    return {
      title: en ? "Nothing without a source" : "자료 없는 사건이 없습니다",
      note: en
        ? "Every event here has at least one independent report."
        : "지금 목록의 사건은 모두 독립 매체 보도가 하나 이상 있습니다.",
    };
  }
  return {
    title: en ? "No event yet" : "아직 사건이 없습니다",
    note: en
      ? "New incidents land here newest first. Tap a card to open its case file."
      : "새 사건이 들어오면 최신순으로 여기 쌓입니다. 카드를 누르면 사건 파일이 열립니다.",
  };
}
