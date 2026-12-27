import { clusterConflictEvents } from "@/lib/conflictEvents/clusterEvents";
import { extractRawConflictEvents, newsStreamItemToExtractable } from "@/lib/conflictEvents/extractRawEvents";
import { scoredEventsToRaw } from "@/lib/conflictEvents/fromGdelt";
import { newfeedsPointToConflictEvent } from "@/lib/conflictEvents/fromNewfeeds";
import {
  CONFLICT_CATEGORY_LABEL,
  CONFLICT_THEATER_LABEL,
} from "@/lib/conflictEvents/categoryKeywords";
import {
  clusterTitleWithUnverifiedMark,
  confidenceEvidenceTier,
  confidenceLabel,
  independentSourceLine,
} from "@/lib/conflictEvents/confidence";
import type {
  ConflictEventCluster,
  ConflictEventCategory,
  ConflictTheater,
} from "@/lib/conflictEvents/types";
import { isFreshNewfeedsAttack, type NewfeedsAttackPoint } from "@/lib/newfeeds";
import type { ScoredEvent } from "@/data/eventTiers";
import type { NewsStreamItem } from "@/lib/news/types";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { hasHangul } from "@/lib/markerLang";
import type { EvidenceTier } from "@/lib/evidenceTier";
import type { NeonRippleAccent } from "@/lib/neonRippleIncidentMarker";
import type { GlobeLodTier } from "@/lib/globeLod";
import { warEventHeading } from "@/lib/warEventMarker";
import {
  pickInViewOrNearest,
  VIEWPORT_RADIUS_BY_TIER,
  type ViewPoint,
} from "@/lib/viewportCull";
import { CONFLICT_THEATER_ORDER } from "@/lib/conflictEvents/theaterMeta";

export const CONFLICT_THEATER_FILTERS: ConflictTheater[] = [...CONFLICT_THEATER_ORDER];

/** HTML 네온 상한 — GDELT 태그보다 조금 낮게 (DOM 비용) */
export const MAX_CONFLICT_EVENT_MARKERS_BY_TIER: Record<GlobeLodTier, number> = {
  global: 18,
  continent: 28,
  regional: 40,
  near: 52,
  village: 64,
};

export type ConflictEventHtmlMarker = {
  markerId: string;
  displayKind: "conflict-event";
  clusterId: string;
  lat: number;
  lng: number;
  category: ConflictEventCategory | "unknown";
  theater: ConflictTheater | null;
  titleKo: string;
  titleEn: string;
  bodyKo: string;
  bodyEn: string;
  confidence: ConflictEventCluster["confidence"];
  sources: ConflictEventCluster["sources"];
  firstSeenAt: string;
  lastConfirmedAt: string;
  intensity: number;
  trustTier: 1 | 2 | 3;
  heroStatus: ConflictEventCluster["heroStatus"];
  evidenceTier: EvidenceTier;
  perspectiveCount: number;
  accent: NeonRippleAccent;
  /** IntelContract DisplayGrade — 배지·드릴용 */
  displayGrade?: "drop" | "hold" | "low" | "std" | "high";
};

export const CATEGORY_ACCENT: Record<ConflictEventCategory | "unknown", NeonRippleAccent> = {
  airstrike: "red",
  missile: "orange",
  drone: "cyan",
  clash: "red",
  explosion: "orange",
  incursion: "blue",
  unknown: "white",
};

function intensityOf(cluster: ConflictEventCluster): number {
  if (cluster.confidence === "high-confidence") return 1;
  if (cluster.confidence === "corroborated") return 0.82;
  return 0.55;
}

function markerRank(marker: ConflictEventHtmlMarker): number {
  const conf =
    marker.confidence === "high-confidence"
      ? 3
      : marker.confidence === "corroborated"
        ? 2
        : 1;
  const last = Date.parse(marker.lastConfirmedAt);
  return conf * 1_000_000_000_000 + (Number.isFinite(last) ? last : 0);
}

export function clusterToMarker(cluster: ConflictEventCluster): ConflictEventHtmlMarker {
  const cat = CONFLICT_CATEGORY_LABEL[cluster.category];
  const theater = cluster.theater ? CONFLICT_THEATER_LABEL[cluster.theater] : null;
  const sourceNames = cluster.sources.map((s) => s.name).join(", ");
  const n = cluster.sources.length;
  const titleKo = clusterTitleWithUnverifiedMark(cluster.title, "ko", cluster);
  const titleEn = clusterTitleWithUnverifiedMark(cluster.title, "en", cluster);
  return {
    markerId: `conflict-event-${cluster.clusterId}`,
    displayKind: "conflict-event",
    clusterId: cluster.clusterId,
    lat: cluster.lat,
    lng: cluster.lng,
    category: cluster.category,
    theater: cluster.theater,
    titleKo,
    titleEn,
    bodyKo: `${cat.ko}${theater ? ` · ${theater.ko}` : ""}\n${independentSourceLine(n, "ko")}\n${sourceNames}`,
    bodyEn: `${cat.en}${theater ? ` · ${theater.en}` : ""}\n${independentSourceLine(n, "en")}\n${sourceNames}`,
    confidence: cluster.confidence,
    sources: cluster.sources,
    firstSeenAt: cluster.firstSeenAt,
    lastConfirmedAt: cluster.lastConfirmedAt,
    intensity: intensityOf(cluster),
    trustTier: cluster.trustTier,
    heroStatus: cluster.heroStatus,
    evidenceTier: confidenceEvidenceTier(cluster.confidence),
    perspectiveCount: n,
    accent: CATEGORY_ACCENT[cluster.category],
  };
}

export function buildConflictEventClusters(input: {
  newsItems?: NewsStreamItem[];
  gdeltEvents?: ScoredEvent[];
  newfeedsAttacks?: NewfeedsAttackPoint[];
  /** 화면 언어 — EN이면 한글 제목을 마커 제목으로 쓰지 않는다 */
  lang?: LabelLanguage;
}): ConflictEventCluster[] {
  const lang = input.lang ?? "ko";
  // EN 화면: 한글이 남은 제목은 걸지 않는다(번역이 끝내 오지 않은 원문).
  // 실서버 EN 토글에서 연합뉴스 원문 제목이 지구본 마커에 그대로 찍혔다.
  const newsItems = (input.newsItems ?? []).filter(
    (item) => lang !== "en" || !hasHangul(item.title),
  );
  const raw = [
    ...extractRawConflictEvents(newsItems.map(newsStreamItemToExtractable)),
    ...scoredEventsToRaw(input.gdeltEvents ?? [], lang).filter((e) => e.keywords.length > 0),
    // 35차 점검: 갱신이 멈춘 NewFeeds 스냅샷의 3월 기사 — 72시간 넘은 공격은 전장 이벤트로 올리지 않는다
    ...(input.newfeedsAttacks ?? []).filter((a) => isFreshNewfeedsAttack(a)).map(newfeedsPointToConflictEvent),
  ];
  return clusterConflictEvents(raw);
}

/**
 * 전장 칩 필터.
 * - 칩 0개 → 빈 화면
 * - 칩 N개 → 그 전장만 (theater 없는 클러스터는 숨김)
 * - enabled 비었거나 null → 마커 0 (칩 전부 = 빈 화면)
 * - 기본 ON은 theaterMeta 지정 12전장 — null 전장 핀은 안 띄움
 */
export function filterClustersByTheaters(
  clusters: ConflictEventCluster[],
  enabled: ReadonlySet<ConflictTheater> | null,
): ConflictEventCluster[] {
  if (!enabled || enabled.size === 0) return [];
  return clusters.filter((c) => c.theater != null && enabled.has(c.theater));
}

/** 뷰포트 우선 + LOD 상한. 뷰 안이 비면 가까운 것부터 채운다. */
export function selectConflictEventMarkers(
  markers: ConflictEventHtmlMarker[],
  options: {
    view: ViewPoint;
    lodTier: GlobeLodTier;
    maxCount?: number;
  },
): ConflictEventHtmlMarker[] {
  const max =
    options.maxCount ?? MAX_CONFLICT_EVENT_MARKERS_BY_TIER[options.lodTier] ?? 40;
  if (markers.length === 0 || max <= 0) return [];
  const ranked = [...markers].sort((a, b) => markerRank(b) - markerRank(a));
  const radiusDeg = VIEWPORT_RADIUS_BY_TIER[options.lodTier] ?? 40;
  return pickInViewOrNearest(ranked, options.view, radiusDeg, max);
}

export function hoverCopyForCluster(
  marker: ConflictEventHtmlMarker,
  lang: LabelLanguage,
): {
  badge: string;
  title: string;
  detail: string;
  body: string;
  meta: string;
} {
  const n = marker.sources.length;
  const grade =
    marker.displayGrade && marker.displayGrade !== "drop"
      ? lang === "en"
        ? marker.displayGrade === "high"
          ? "Strong evidence"
          : marker.displayGrade === "std"
            ? "Checked"
            : marker.displayGrade === "low"
              ? "Thin evidence"
              : "Still collecting"
        : marker.displayGrade === "high"
          ? "근거 탄탄함"
          : marker.displayGrade === "std"
            ? "교차확인"
            : marker.displayGrade === "low"
              ? "근거 얇음"
              : "모으는 중"
      : null;
  // 2026-12-27 — 툴팁 머리말은 실제 사건 유형(드론 피격 / 공습·포격 / 교전) 먼저
  const heading = warEventHeading(marker.category);
  const headingText = lang === "en" ? heading.en : heading.ko;
  return {
    badge: [headingText, confidenceLabel(marker.confidence, lang), grade]
      .filter(Boolean)
      .join(" · "),
    title: lang === "en" ? marker.titleEn : marker.titleKo,
    detail: independentSourceLine(n, lang),
    body: lang === "en" ? marker.bodyEn : marker.bodyKo,
    meta: marker.sources
      .map((s) => s.name)
      .slice(0, 8)
      .join(" · "),
  };
}
