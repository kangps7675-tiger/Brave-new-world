/**
 * 육상 군사활동 — 지구본 위 원형 마커.
 *
 * 이 점은 부대 위치가 아니다. 자료에 좌표가 들어 있는 사건(GDELT·공식 훈련)이거나,
 * 기사 본문에 나온 도시다. 그래서 압정·핀이 아니라 국가 묶음 색의 고리로 두고,
 * 기사 지명(도시)은 점선 고리로 구분한다.
 *
 * 찍지 않는 것
 * - 나라만 확인된 항목(`precision: country`), 대륙만 확인된 항목(`continent`),
 *   위치 미상 항목은 좌표가 없다. 수도 좌표를 대신 찍지 않고 목록에만 남긴다.
 */

import type {
  LandActivityItem,
  LandContinentId,
  LandCountryGroupId,
  LandPrecision,
} from "@/lib/land/landMilitaryActivity";
import {
  LAND_GROUP_COLORS,
  LAND_GROUP_LABEL,
  LAND_KIND_LABEL,
} from "@/lib/land/landMilitaryActivity";

export type LandActivityHtmlMarker = {
  markerId: string;
  displayKind: "land-activity-html";
  id: string;
  lat: number;
  lng: number;
  label: string;
  group: LandCountryGroupId;
  kind: LandActivityItem["kind"];
  continent: LandContinentId | null;
  precision: LandPrecision;
  /** 기사가 말한 도시 — 정확한 지점이 아니므로 점선 고리로 그린다 */
  approx: boolean;
  color: string;
};

/** 좌표가 자료에 들어 있는 항목만 지구본에 올린다 */
export function landItemHasPoint(item: LandActivityItem): boolean {
  return (
    item.lat != null &&
    item.lng != null &&
    Number.isFinite(item.lat) &&
    Number.isFinite(item.lng)
  );
}

/**
 * 한 화면에 올릴 마커 수. 240건이 넘는 날에도 지구본이 버티게 하고,
 * 이름표가 서로 덮이지 않게 자른다. 자른 수는 패널에 그대로 적는다.
 */
export const LAND_MARKER_LIMIT = 120;

export type LandMarkerSummary = {
  /** 좌표가 확인된 항목 수(자르기 전) */
  located: number;
  /** 지구본에 올린 마커 수 */
  shown: number;
  /** 올리지 못하고 목록에만 남은 수 */
  omitted: number;
};

export type LandMarkerBuild = {
  markers: LandActivityHtmlMarker[];
  summary: LandMarkerSummary;
};

function timeOf(item: LandActivityItem): number {
  const at = item.publishedAt ? Date.parse(item.publishedAt) : Number.NaN;
  return Number.isFinite(at) ? at : 0;
}

/**
 * 좌표가 확인된 항목을 마커로 바꾼다.
 *
 * 순서: 자료가 준 좌표 → 기사 지명(도시) → 최신. 자르기 전에 순서를 정하므로
 * 상한에 걸려도 정확한 좌표가 먼저 남는다.
 */
export function buildLandActivityMarkers(
  items: readonly LandActivityItem[],
  lang: "ko" | "en",
  limit: number = LAND_MARKER_LIMIT,
): LandMarkerBuild {
  const located = items.filter(landItemHasPoint);
  const ordered = [...located].sort((a, b) => {
    const rankA = a.precision === "coordinate" ? 0 : 1;
    const rankB = b.precision === "coordinate" ? 0 : 1;
    if (rankA !== rankB) return rankA - rankB;
    const diff = timeOf(b) - timeOf(a);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
  const kept = ordered.slice(0, Math.max(0, limit));

  const markers: LandActivityHtmlMarker[] = kept.map((item) => ({
    markerId: `land-${item.id}`,
    displayKind: "land-activity-html" as const,
    id: item.id,
    lat: item.lat as number,
    lng: item.lng as number,
    label:
      lang === "en"
        ? `${LAND_GROUP_LABEL[item.group].en} · ${LAND_KIND_LABEL[item.kind].en}`
        : `${LAND_GROUP_LABEL[item.group].ko} · ${LAND_KIND_LABEL[item.kind].ko}`,
    group: item.group,
    kind: item.kind,
    continent: item.continent,
    precision: item.precision,
    approx: item.precision !== "coordinate",
    color: LAND_GROUP_COLORS[item.group],
  }));

  return {
    markers,
    summary: {
      located: located.length,
      shown: markers.length,
      omitted: Math.max(0, located.length - markers.length),
    },
  };
}

/** 마커만 필요할 때 */
export function landMarkersFromItems(
  items: readonly LandActivityItem[],
  lang: "ko" | "en",
  limit: number = LAND_MARKER_LIMIT,
): LandActivityHtmlMarker[] {
  return buildLandActivityMarkers(items, lang, limit).markers;
}

/**
 * 지구본 위 고리 — 누르면 그 좌표로 확대하고 패널에서 그 항목을 고른다.
 * 이름표는 마우스를 올렸을 때만 보여 준다. 마커가 많아도 서로 덮이지 않게.
 */
export function createLandActivityPinElement(
  label: string,
  color: string,
  onClick?: () => void,
  approx = false,
): HTMLElement {
  const root = document.createElement("div");
  root.className = "land-activity-pin";
  root.setAttribute("role", "button");
  root.setAttribute("aria-label", label);
  root.title = label;
  root.tabIndex = 0;
  root.style.cssText = [
    "transform:translate(-50%,-50%)",
    "pointer-events:auto",
    "cursor:pointer",
    "display:flex",
    "flex-direction:column",
    "align-items:center",
    "gap:2px",
  ].join(";");
  if (onClick) {
    root.addEventListener("click", (event) => {
      event.stopPropagation();
      onClick();
    });
    root.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      onClick();
    });
  }

  const ring = document.createElement("span");
  ring.className = "land-activity-pin__ring";
  ring.style.cssText = [
    "width:11px",
    "height:11px",
    "border-radius:9999px",
    `border:2px ${approx ? "dashed" : "solid"} ${color}`,
    `background:${color}33`,
    `box-shadow:0 0 6px ${color}88`,
    "display:block",
  ].join(";");

  const tag = document.createElement("div");
  tag.textContent = label;
  tag.style.cssText = [
    "display:none",
    "max-width:170px",
    "overflow:hidden",
    "text-overflow:ellipsis",
    "white-space:nowrap",
    "font-size:10px",
    "font-weight:600",
    "color:#fff8ed",
    "text-shadow:0 1px 3px rgba(0,0,0,0.85)",
    "background:rgba(15,23,42,0.82)",
    `border:1px ${approx ? "dashed" : "solid"} ${color}99`,
    "border-radius:6px",
    "padding:1px 6px",
  ].join(";");
  root.addEventListener("mouseenter", () => {
    tag.style.display = "block";
  });
  root.addEventListener("mouseleave", () => {
    tag.style.display = "none";
  });
  root.addEventListener("focus", () => {
    tag.style.display = "block";
  });
  root.addEventListener("blur", () => {
    tag.style.display = "none";
  });

  root.append(ring, tag);
  return root;
}
