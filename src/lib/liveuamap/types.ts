/**
 * LIVEUAMAP 정규화 이벤트·피드.
 * Attribution: Liveuamap (third-party OSINT map). Respect ToS; server-side only.
 */

import type { NewsTheater } from "@/lib/news/types";

export type LiveuamapRegionId =
  | "ukraine"
  | "iran"
  | "yemen"
  | "lebanon"
  | "israel-palestine"
  | "gulf"
  | "pirates"
  | "emirates"
  | "qatar"
  | "taiwan"
  | "korea"
  | "nato-east";

/**
 * 이 이벤트가 어디서 왔는지.
 * Liveuamap 유료 API가 비었을 때 텔레그램 공개 채널과 mapa.ua 집계를 같은 모양으로 올린다.
 * 화면에는 절대 "Liveuamap"으로 적지 않는다 — 출처를 섞으면 안 되는 자리다.
 */
export type LiveuamapEventOrigin = "liveuamap" | "telegram" | "mapa";

export type LiveuamapEvent = {
  id: string;
  regionId: LiveuamapRegionId;
  resid: number;
  theater: NewsTheater;
  lat: number;
  lng: number;
  title: string;
  body: string;
  /** 한국어 UI용 (sync 시 번역). 없으면 title 사용 */
  titleKo?: string;
  bodyKo?: string;
  imageUrl?: string;
  /** Liveuamap이 인용한 원 게시물의 사진들(첫 장이 imageUrl) — 최대 6장 */
  imageUrls?: string[];
  videoUrl?: string;
  sourceUrl: string;
  viaSource?: string;
  publishedAt: string;
  /** 우리 서버가 이 속보를 처음 받은 시각 */
  seenAt?: string;
  tags: string[];
  /** 없으면 Liveuamap. 텔레그램·mapa.ua에서 온 항목은 그대로 적는다 */
  origin?: LiveuamapEventOrigin;
  /** 글에서 찾은 지명 — 좌표가 어느 곳인지 화면에 밝힌다 */
  placeLabel?: string;
  /**
   * 텔레그램 채널이 국영 매체(`state-media`)이거나 정부·군 공식 채널(`official`)이면 붙는다.
   * 화면은 출처 옆에 밝히고, 독립 보도로 세지 않는다.
   */
  affiliation?: "state-media" | "official";
};

export type LiveuamapFeedPayload = {
  fetchedAt: string;
  events: LiveuamapEvent[];
  status: "ok" | "idle" | "error";
  error?: string;
  /** liveuamap = 유료 API 응답, fallback = 텔레그램·mapa.ua 대체 피드, empty = 아무것도 없음 */
  source: "liveuamap" | "empty" | "mock" | "fallback";
  /** 대체 피드로 내보냈을 때 무엇이 몇 건 들어갔는지 */
  fallback?: {
    telegram: number;
    mapa: number;
    note: string;
  };
  budget?: {
    dayUtc: string;
    used: number;
    cap: number;
  };
};

export type LiveuamapControlRegionId =
  | "ukraine"
  | "iran"
  | "yemen"
  | "lebanon"
  | "israel-palestine";

export const LIVEUAMAP_CONTROL_REGION_IDS: LiveuamapControlRegionId[] = [
  "ukraine",
  "iran",
  "yemen",
  "lebanon",
  "israel-palestine",
];

export function isLiveuamapControlRegionId(
  value: string,
): value is LiveuamapControlRegionId {
  return (LIVEUAMAP_CONTROL_REGION_IDS as string[]).includes(value);
}
