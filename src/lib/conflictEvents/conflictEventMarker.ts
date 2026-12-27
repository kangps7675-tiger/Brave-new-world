import type { ConflictEventHtmlMarker } from "@/lib/conflictEvents/buildLayer";
import { createWarEventBadge } from "@/lib/warEventMarker";

/**
 * 통합 전장 이벤트 마커 — 2026-12-27 「자연스럽게」 (로이터 그래픽스/제인스 디펜스 톤).
 *  · 옅은 FIRMS 열감지 위에 작고 또렷한 딥 크림슨 단색 마커(다이아몬드/역삼각형/사각형).
 *  · 네온 리플(물방울 애니메이션) 제거 — 정지한 작은 표식.
 *  · 본체 클릭 → 상세 카드(flyTo 금지). 숫자 배지 클릭 → 그 N개 보도·신호 목록(flyTo 금지).
 */
export function createConflictEventBadge(
  incident: ConflictEventHtmlMarker,
  lang: "ko" | "en",
  handlers?: {
    onHover?: (item: ConflictEventHtmlMarker | null) => void;
    onClick?: (item: ConflictEventHtmlMarker) => void;
    /** 원형 숫자 배지 — 겹친 출처(보도) N개를 목록으로 */
    onCountClick?: (item: ConflictEventHtmlMarker) => void;
  },
): HTMLElement {
  const title = lang === "en" ? incident.titleEn : incident.titleKo;
  return createWarEventBadge(
    {
      markerId: incident.markerId,
      category: incident.category,
      lang,
      title,
      count: incident.sources.length,
      evidenceTier: incident.evidenceTier,
      intensity: incident.intensity,
    },
    {
      onHover: (active) => handlers?.onHover?.(active ? incident : null),
      onClick: () => handlers?.onClick?.(incident),
      onCountClick: () => handlers?.onCountClick?.(incident),
    },
  );
}
