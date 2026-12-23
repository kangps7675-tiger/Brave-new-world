/**
 * 5대양 군사 해양활동 — 지구본 위 핀.
 *
 * 배의 실시간 항적이 아니다. 항행경보 구역의 중심점, 항모 스냅샷의 대략 위치,
 * 보도에 적힌 해역이다. 그래서 핀은 "배 모양"이 아니라 **국가 색의 고리**로 두고,
 * 이름표에 국가와 활동 종류를 적는다. 정밀도가 낮은 항목은 점선 테두리로 구분한다.
 */

import type { NavalActivityItem, NavalCountryCode } from "@/lib/maritime/navalActivity";
import {
  NAVAL_COUNTRY_COLORS,
  navalCountryLabel,
  navalKindLabel,
} from "@/lib/maritime/navalActivity";

export type NavalActivityHtmlMarker = {
  markerId: string;
  displayKind: "naval-activity-html";
  id: string;
  lat: number;
  lng: number;
  label: string;
  country: NavalCountryCode;
  kind: NavalActivityItem["kind"];
  ocean: NavalActivityItem["ocean"];
  color: string;
};

/** 지도에 올릴 수 있는 항목만 — 좌표가 없으면 목록에만 남긴다 */
export function navalMarkersFromItems(
  items: NavalActivityItem[],
  lang: "ko" | "en",
): NavalActivityHtmlMarker[] {
  return items
    .filter(
      (item) =>
        item.lat != null &&
        item.lng != null &&
        Number.isFinite(item.lat) &&
        Number.isFinite(item.lng),
    )
    .map((item) => ({
      markerId: `naval-${item.id}`,
      displayKind: "naval-activity-html" as const,
      id: item.id,
      lat: item.lat as number,
      lng: item.lng as number,
      label:
        lang === "en"
          ? `${navalCountryLabel(item.country, "en")} · ${navalKindLabel(item.kind, "en")}`
          : `${navalCountryLabel(item.country, "ko")} · ${navalKindLabel(item.kind, "ko")}`,
      country: item.country,
      kind: item.kind,
      ocean: item.ocean,
      color: NAVAL_COUNTRY_COLORS[item.country],
    }));
}

/** 지구본 위 핀 — 국가 색 고리 + 이름표. 누르면 그 좌표로 확대한다. */
export function createNavalActivityPinElement(
  label: string,
  color: string,
  onClick?: () => void,
  approx = false,
): HTMLElement {
  const root = document.createElement("div");
  root.className = "naval-activity-pin";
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
  }

  const ring = document.createElement("span");
  ring.className = "naval-activity-pin__ring";
  ring.style.cssText = [
    "width:12px",
    "height:12px",
    "border-radius:9999px",
    `border:2px ${approx ? "dashed" : "solid"} ${color}`,
    `background:${color}33`,
    `box-shadow:0 0 6px ${color}88`,
    "display:block",
  ].join(";");

  const tag = document.createElement("div");
  tag.textContent = label;
  tag.style.cssText = [
    "max-width:150px",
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

  root.append(ring, tag);
  return root;
}
