/**
 * 군사 목적 전략 핵시설 레이어의 순수 로직.
 *
 *  - 데이터(`src/data/strategicNuclearSites.ts`) → 3D 시설(`GroundFacility`) 변환
 *  - 검은색 원 + 검은색 별 HTML 마커(기존 전략시설 빨간 원·빨간 별 마커와 대칭)
 *  - USGS 천발 지진파(`nuclear-site-seismic`) 감시 대상과의 연결
 *
 * React·네트워크·지도 인스턴스에 기대지 않는다(테스트 가능).
 */

import type { GroundFacility } from "@/data/groundFacilities";
import {
  STRATEGIC_NUCLEAR_ATTRIBUTION,
  STRATEGIC_NUCLEAR_ROLE_LABEL,
  STRATEGIC_NUCLEAR_SITES,
  type StrategicNuclearRole,
  type StrategicNuclearSite,
} from "@/data/strategicNuclearSites";
import { NUCLEAR_TEST_SITES } from "@/lib/globalMissileWatch";
import { sourceHostLabel } from "@/lib/strategicFormationMarkers";

export const STRATEGIC_NUCLEAR_MARKER_CLASS = "strategic-nuclear-marker";
export const STRATEGIC_NUCLEAR_MARKER_LAYER_ID = "strategic-nuclear-sites";

export const STRATEGIC_NUCLEAR_DISCLAIMER_KO =
  "공개 출처로 확인된 시설만 수록 · 무기 배치·가동 상태는 공개 자료 기준이며 실시간 확인 아님";
export const STRATEGIC_NUCLEAR_DISCLAIMER_EN =
  "Verified public-source sites only · weapon presence and operating status follow open sources, not live confirmation";

export function strategicNuclearRoleLabel(
  roles: readonly StrategicNuclearRole[],
  lang: "ko" | "en",
): string {
  return roles.map((r) => STRATEGIC_NUCLEAR_ROLE_LABEL[r][lang]).join(" · ");
}

export function strategicNuclearCoordsLabel(site: StrategicNuclearSite): string {
  const base = `${site.lat.toFixed(4)}, ${site.lng.toFixed(4)}`;
  return site.precisionKm ? `${base} (±${site.precisionKm}km)` : base;
}

/**
 * 기존 `nuclear-site-seismic` 감시 목록(USGS 천발 지진)에 같은 id·같은 좌표로
 * 들어 있는 전략 핵시설이면 그 감시 id를 돌려준다. 아니면 null.
 */
export function strategicNuclearSeismicWatchId(site: Pick<StrategicNuclearSite, "id">): string | null {
  return NUCLEAR_TEST_SITES.some((n) => n.id === site.id) ? site.id : null;
}

/** 전략 핵시설 → 3D 지상 시설(`GroundFacility`). id는 `snuc:` 접두어로 기존 시설과 구분한다. */
export function strategicNuclearSiteToGroundFacility(site: StrategicNuclearSite): GroundFacility {
  const roleKo = strategicNuclearRoleLabel(site.roles, "ko");
  const roleEn = strategicNuclearRoleLabel(site.roles, "en");
  return {
    id: `snuc:${site.id}`,
    kind: "nuclear",
    nameKo: site.nameKo,
    nameEn: site.nameEn,
    lat: site.lat,
    lng: site.lng,
    country: site.country,
    typeLabelKo: `전략 핵시설 · ${roleKo}`,
    typeLabelEn: `Strategic nuclear · ${roleEn}`,
    source: site.source,
    strategicNuclear: {
      siteId: site.id,
      roles: [...site.roles],
      roleKo,
      roleEn,
      countryKo: site.countryKo,
      countryEn: site.countryEn,
      sourceUrl: site.sourceUrl,
      precisionKm: site.precisionKm,
      coordSource: site.coordSource,
      seismicWatchId: strategicNuclearSeismicWatchId(site),
    },
  };
}

let cachedFacilities: readonly GroundFacility[] | null = null;

/** 전략 핵시설 전체의 3D 시설 목록(모듈 로드 때 한 번 계산). */
export function strategicNuclearGroundFacilities(): readonly GroundFacility[] {
  if (!cachedFacilities) {
    cachedFacilities = STRATEGIC_NUCLEAR_SITES.map(strategicNuclearSiteToGroundFacility);
  }
  return cachedFacilities;
}

/**
 * 기존 지상 전략시설 목록에서 전략 핵시설과 같은 자리(기본 2.5km 안)에 있는 항목을 찾는다.
 * 토글 ON일 때 같은 시설이 3D 블록 두 개로 겹치지 않게 걸러내는 데 쓴다.
 */
export function isDuplicateOfStrategicNuclearSite(
  facility: Pick<GroundFacility, "lat" | "lng" | "strategicNuclear">,
  km = 2.5,
): boolean {
  if (facility.strategicNuclear) return false;
  const p = Math.PI / 180;
  for (const s of STRATEGIC_NUCLEAR_SITES) {
    const a =
      0.5 -
      Math.cos((s.lat - facility.lat) * p) / 2 +
      (Math.cos(facility.lat * p) * Math.cos(s.lat * p) * (1 - Math.cos((s.lng - facility.lng) * p))) / 2;
    const d = 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(a)));
    if (d <= km) return true;
  }
  return false;
}

/** 검은 별 SVG — 원 안에서 검은 별이 식별되도록 별 테두리만 옅은 은색으로 둔다. */
function blackStarSvg(): string {
  return `<svg width="12" height="12" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M12 1.5l2.98 6.86 7.47.66-5.65 4.94 1.7 7.29L12 17.27 5.5 21.25l1.7-7.29-5.65-4.94 7.47-.66L12 1.5z" fill="#000000" stroke="rgba(226,232,240,0.9)" stroke-width="1.15" stroke-linejoin="round"/></svg>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

let markerStyleInjected = false;
function ensureMarkerStyle() {
  if (markerStyleInjected || typeof document === "undefined") return;
  if (document.getElementById("strategic-nuclear-marker-style")) {
    markerStyleInjected = true;
    return;
  }
  const style = document.createElement("style");
  style.id = "strategic-nuclear-marker-style";
  style.textContent = `
.strategic-nuclear-marker .strategic-nuclear-tip {
  opacity: 0;
  transform: translate(-50%, -6px);
  transition: opacity 120ms ease, transform 120ms ease;
}
.strategic-nuclear-marker:hover .strategic-nuclear-tip {
  opacity: 1;
  transform: translate(-50%, -10px);
}
.strategic-nuclear-marker:hover .strategic-nuclear-badge {
  transform: scale(1.12);
}
`;
  document.head.appendChild(style);
  markerStyleInjected = true;
}

export type StrategicNuclearMarkerOptions = {
  onClick?: (site: StrategicNuclearSite) => void;
  /** 선택된 시설 — 흰 이중 링으로 강조 */
  selected?: boolean;
};

/**
 * 전략 핵시설 마커 — **검은색 원 + 검은색 별**.
 *
 * 기존 전략시설 마커(`createStrategicPostureElement`의 18px 원 + 별 배지)와 같은 구조를
 * 쓰되 색만 검은색으로 바꾼 대칭형이다. 다크 지구본 위에서도 묻히지 않도록
 *  - 원 바탕은 #020304(검은색), 바깥에 1px 은색 대비 링(`box-shadow` 0 0 0 1px)
 *  - 별은 #000000(검은색), 별 테두리만 옅은 은색 1.15px
 * 로 둔다. 호버 시 시설명·국가·역할·출처·좌표 툴팁을 띄운다.
 */
export function createStrategicNuclearMarkerElement(
  site: StrategicNuclearSite,
  lang: "ko" | "en" = "ko",
  opts?: StrategicNuclearMarkerOptions,
): HTMLElement {
  ensureMarkerStyle();
  const en = lang === "en";
  const name = en ? site.nameEn : site.nameKo;
  const country = en ? site.countryEn : site.countryKo;
  const role = strategicNuclearRoleLabel(site.roles, en ? "en" : "ko");
  const note = en ? site.noteEn : site.noteKo;
  const sourceHost = sourceHostLabel(site.sourceUrl);
  const selected = opts?.selected === true;

  const root = document.createElement("div");
  root.className = `${STRATEGIC_NUCLEAR_MARKER_CLASS}${selected ? " is-selected" : ""}`;
  root.style.cssText = [
    "position:relative",
    "pointer-events:auto",
    opts?.onClick ? "cursor:pointer" : "cursor:default",
    "user-select:none",
    "z-index:4",
    "transform:translate(-50%,-50%)",
  ].join(";");

  const badge = document.createElement("div");
  badge.className = "strategic-nuclear-badge";
  badge.style.cssText = [
    "width:20px",
    "height:20px",
    "display:flex",
    "align-items:center",
    "justify-content:center",
    "border-radius:999px",
    "background:#020304",
    selected
      ? "box-shadow:0 0 0 2px rgba(255,255,255,0.95),0 0 0 3px rgba(2,4,8,0.9),inset 0 0 0 1px rgba(226,232,240,0.55),0 0 12px rgba(0,0,0,0.95)"
      : "box-shadow:0 0 0 1px rgba(226,232,240,0.9),inset 0 0 0 1px rgba(226,232,240,0.38),0 0 10px rgba(0,0,0,0.9)",
    "transition:transform 120ms ease",
  ].join(";");
  badge.innerHTML = blackStarSvg();
  root.appendChild(badge);

  const tip = document.createElement("div");
  tip.className = "strategic-nuclear-tip";
  tip.style.cssText = [
    "position:absolute",
    "left:50%",
    "bottom:100%",
    "min-width:200px",
    "max-width:260px",
    "padding:7px 9px",
    "border-radius:6px",
    "border:1px solid rgba(226,232,240,0.45)",
    "background:rgba(9,12,20,0.96)",
    "color:#e2e8f0",
    "font-size:11px",
    "line-height:1.4",
    "pointer-events:none",
    "z-index:20",
    "box-shadow:0 6px 18px rgba(0,0,0,0.5)",
  ].join(";");
  const sourceLine = sourceHost
    ? `<div style="margin-top:4px;font-size:9.5px;opacity:0.72">${en ? "Source" : "출처"} · ${escapeHtml(sourceHost)} ↗</div>`
    : "";
  const coordLine = `<div style="margin-top:2px;font-size:9.5px;opacity:0.62">${en ? "Coordinates" : "좌표"} · ${escapeHtml(
    strategicNuclearCoordsLabel(site),
  )}</div>`;
  const actionLine = opts?.onClick
    ? `<div style="margin-top:2px;font-size:9.5px;opacity:0.55">${
        en ? "Click for 3D, buildings and wiring" : "클릭하면 3D·건물·배선을 함께 엽니다"
      }</div>`
    : "";
  tip.innerHTML =
    `<div style="font-weight:700;color:#f8fafc;margin-bottom:2px">${escapeHtml(name)}</div>` +
    `<div style="opacity:0.66;font-size:9.5px;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:3px">` +
    `${en ? "Strategic nuclear" : "전략 핵시설"} · ${escapeHtml(country)} · ${escapeHtml(role)}</div>` +
    `<div style="opacity:0.92">${escapeHtml(note)}</div>` +
    sourceLine +
    coordLine +
    actionLine;
  root.appendChild(tip);

  if (opts?.onClick) {
    const onClick = opts.onClick;
    root.addEventListener("click", (ev) => {
      ev.stopPropagation();
      onClick(site);
    });
  }

  return root;
}

/** 마커 테스트·요약용 — 전체 사이트 수·국가 수 */
export function strategicNuclearSummary() {
  const countries = new Set(STRATEGIC_NUCLEAR_SITES.map((s) => s.country));
  return {
    sites: STRATEGIC_NUCLEAR_SITES.length,
    countries: countries.size,
    attribution: STRATEGIC_NUCLEAR_ATTRIBUTION,
  };
}

export { STRATEGIC_NUCLEAR_ATTRIBUTION };
export type { StrategicNuclearRole, StrategicNuclearSite };
