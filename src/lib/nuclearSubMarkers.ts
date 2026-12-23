/**
 * 미·중·러 3대 핵잠 공개 확인 마커 — DOM 요소와 HTML 문자열.
 *
 * 마커에는 확정 팔레트(미 스틸 블루 / 중 칠흑 블랙 / 러 다크 버건디)와
 * 날렵한 옆모습 v2(OPTION B) SVG를 쓴다. 호버 카드와 클릭 상세에는 반드시
 * 「공식 공개 확인 기준 · 실시간 잠항 위치 아님 · 만료까지 남은 시간」과 출처 URL을 적는다.
 * 48~72시간에는 점선 링과 감소한 opacity로 페이드아웃한다.
 */

import {
  NUCLEAR_SUB_COUNTRY_LABEL,
  NUCLEAR_SUB_DISCLAIMER_EN,
  NUCLEAR_SUB_DISCLAIMER_KO,
  NUCLEAR_SUB_EVENT_LABEL,
  NUCLEAR_SUB_PALETTES,
} from "@/data/nuclearSubs";
import type { NuclearSubWatchItem } from "@/lib/nuclearSubWatch";
import { submarineSideIconSvg } from "@/lib/submarineDeckIcon";

export const NUCLEAR_SUB_MARKER_CLASS = "nuclear-sub-marker";
export const NUCLEAR_SUB_MARKER_WIDTH = 88;
export const NUCLEAR_SUB_MARKER_HEIGHT = 23;

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escAttr(value: string): string {
  return esc(value).replace(/\n/g, " ");
}

export function nuclearSubConfirmedLabel(iso: string, lang: "ko" | "en"): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const d = new Date(ms);
  const ymd = d.toISOString().slice(0, 16).replace("T", " ");
  return lang === "en" ? `${ymd} UTC` : `${ymd} UTC`;
}

export function nuclearSubDisplayTitle(item: NuclearSubWatchItem, lang: "ko" | "en"): string {
  const en = lang === "en";
  const cls = en ? item.classEn : item.classKo;
  if (item.hullName) return `${item.hullName} · ${cls}`;
  const country = NUCLEAR_SUB_COUNTRY_LABEL[item.country][en ? "en" : "ko"];
  return `${country} ${cls}`;
}

export function nuclearSubPlaceLabel(item: NuclearSubWatchItem, lang: "ko" | "en"): string {
  return lang === "en" ? item.placeNameEn : item.placeNameKo;
}

export function nuclearSubEventLabel(item: NuclearSubWatchItem, lang: "ko" | "en"): string {
  return NUCLEAR_SUB_EVENT_LABEL[item.eventKind][lang === "en" ? "en" : "ko"];
}

export function nuclearSubRemainingLabel(item: NuclearSubWatchItem, lang: "ko" | "en"): string {
  return lang === "en" ? item.exposure.remainingLabelEn : item.exposure.remainingLabelKo;
}

export function nuclearSubDisclaimer(lang: "ko" | "en"): string {
  return lang === "en" ? NUCLEAR_SUB_DISCLAIMER_EN : NUCLEAR_SUB_DISCLAIMER_KO;
}

/**
 * 마커 버튼·링·호버 카드·클릭 상세를 한 문자열로 만든다.
 * `exposure.opacity`는 마커 전체에, 점선 링은 48시간 이후(fading/expired)에만 적용한다.
 */
export function nuclearSubMarkerHtml(item: NuclearSubWatchItem, lang: "ko" | "en" = "ko"): string {
  const en = lang === "en";
  const palette = NUCLEAR_SUB_PALETTES[item.country];
  const title = nuclearSubDisplayTitle(item, lang);
  const eventLabel = nuclearSubEventLabel(item, lang);
  const placeLabel = nuclearSubPlaceLabel(item, lang);
  const disclaimer = nuclearSubDisclaimer(lang);
  const remaining = nuclearSubRemainingLabel(item, lang);
  const confirmedLabel = nuclearSubConfirmedLabel(item.confirmedAt, lang);
  const url = item.sourceUrl;
  let host = url;
  try {
    host = new URL(url).hostname;
  } catch {
    /* 주소가 깨져 있으면 원문 그대로 보여 준다 */
  }
  const sourceName = en ? item.sourceNameEn : item.sourceNameKo;
  const evidence = en ? item.evidenceEn : item.evidenceKo;
  const svg = submarineSideIconSvg(
    { width: NUCLEAR_SUB_MARKER_WIDTH, height: NUCLEAR_SUB_MARKER_HEIGHT },
    NUCLEAR_SUB_MARKER_WIDTH,
    palette,
  );
  const dashed = item.exposure.dashedRing;
  const ringStyle = [
    "border:1px " + (dashed ? "dashed" : "solid") + " " + palette.stroke,
    "opacity:" + (dashed ? Math.max(0.35, item.exposure.opacity).toFixed(2) : "0.4"),
    "box-shadow:0 0 14px rgba(0,0,0,0.55)",
    "background:" + (dashed ? "transparent" : "rgba(2,6,12,0.18)"),
  ].join(";");
  const opacity = item.exposure.opacity.toFixed(2);
  const timeLeftLabel = en ? "Time left" : "만료까지 남은 시간";

  return `
    <button type="button" class="nuclear-sub-btn" style="opacity:${opacity}" aria-label="${escAttr(
      `${title} · ${eventLabel} · ${placeLabel} · ${disclaimer} · ${timeLeftLabel} ${remaining}`,
    )}">
      <span class="nuclear-sub-ring" style="${ringStyle}"></span>
      <span class="nuclear-sub-silhouette">${svg}</span>
    </button>
    <div class="nuclear-sub-tip" role="tooltip">
      <div class="nuclear-sub-tip-title">${esc(title)}</div>
      <div class="nuclear-sub-tip-meta">${esc(eventLabel)} · ${esc(placeLabel)}</div>
      <div class="nuclear-sub-tip-note">${esc(disclaimer)} · ${esc(timeLeftLabel)} ${esc(remaining)}</div>
      <div class="nuclear-sub-tip-src">${en ? "Source" : "출처"} · ${esc(host)} ↗</div>
    </div>
    <div class="nuclear-sub-detail" hidden data-phase="${item.exposure.phase}">
      <div class="nuclear-sub-detail-head">
        <strong class="nuclear-sub-detail-title">${esc(title)}</strong>
        <button type="button" class="nuclear-sub-close" aria-label="${en ? "Close" : "닫기"}">×</button>
      </div>
      <div class="nuclear-sub-row"><span>${en ? "Confirmation basis" : "확인 기준"}</span><span>${esc(disclaimer)}</span></div>
      <div class="nuclear-sub-row"><span>${en ? "Event" : "확인 유형"}</span><span>${esc(eventLabel)}</span></div>
      <div class="nuclear-sub-row"><span>${en ? "Confirmed place" : "확인 장소"}</span><span>${esc(placeLabel)} (${item.lat.toFixed(3)}, ${item.lng.toFixed(3)})</span></div>
      <div class="nuclear-sub-row"><span>${en ? "Confirmed at" : "확인 시각"}</span><span>${esc(confirmedLabel)}</span></div>
      <div class="nuclear-sub-row"><span>${esc(timeLeftLabel)}</span><span>${esc(remaining)}</span></div>
      <div class="nuclear-sub-detail-evidence">${esc(evidence)}</div>
      <a class="nuclear-sub-source" href="${escAttr(url)}" target="_blank" rel="noopener noreferrer">${esc(sourceName)} · ${esc(url)} ↗</a>
    </div>
  `.trim();
}

let stylesReady = false;

function ensureNuclearSubMarkerStyles(): void {
  if (stylesReady || typeof document === "undefined") return;
  if (document.getElementById("nuclear-sub-marker-style")) {
    stylesReady = true;
    return;
  }
  stylesReady = true;
  const style = document.createElement("style");
  style.id = "nuclear-sub-marker-style";
  style.textContent = `
.${NUCLEAR_SUB_MARKER_CLASS} {
  position: relative;
  width: ${NUCLEAR_SUB_MARKER_WIDTH}px;
  height: ${NUCLEAR_SUB_MARKER_HEIGHT}px;
  pointer-events: auto;
  user-select: none;
  z-index: 6;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-btn {
  position: relative;
  display: block;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  line-height: 0;
  filter: drop-shadow(0 1px 3px rgba(0,0,0,0.85));
  transition: opacity 400ms ease, filter 120ms ease;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-btn:hover {
  filter: drop-shadow(0 1px 3px rgba(0,0,0,0.85)) drop-shadow(0 0 8px rgba(148,163,184,0.55));
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-ring {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 104px;
  height: 34px;
  transform: translate(-50%, -50%);
  border-radius: 999px;
  pointer-events: none;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-silhouette {
  position: relative;
  display: block;
  width: ${NUCLEAR_SUB_MARKER_WIDTH}px;
  height: ${NUCLEAR_SUB_MARKER_HEIGHT}px;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-tip {
  opacity: 0;
  pointer-events: none;
  position: absolute;
  left: 50%;
  bottom: 100%;
  min-width: 220px;
  max-width: 290px;
  transform: translate(-50%, -4px);
  margin-bottom: 8px;
  padding: 7px 9px;
  border-radius: 6px;
  border: 1px solid rgba(226,232,240,0.45);
  background: rgba(9,12,20,0.96);
  color: #e2e8f0;
  font-size: 11px;
  line-height: 1.45;
  text-align: left;
  z-index: 15;
  box-shadow: 0 6px 18px rgba(0,0,0,0.55);
  transition: opacity 120ms ease, transform 120ms ease;
}
.${NUCLEAR_SUB_MARKER_CLASS}:hover .nuclear-sub-tip,
.${NUCLEAR_SUB_MARKER_CLASS}:focus-within .nuclear-sub-tip {
  opacity: 1;
  transform: translate(-50%, -9px);
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-tip-title {
  font-weight: 700;
  color: #f8fafc;
  margin-bottom: 2px;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-tip-meta {
  opacity: 0.78;
  font-size: 10px;
  margin-bottom: 3px;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-tip-note {
  opacity: 0.95;
  color: #cbd5e1;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-tip-src {
  margin-top: 3px;
  opacity: 0.66;
  font-size: 10px;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-detail {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 12px);
  transform: translateX(-50%);
  width: 320px;
  max-width: 86vw;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(226,232,240,0.42);
  background: rgba(8,12,20,0.97);
  color: #e2e8f0;
  font-size: 11px;
  line-height: 1.5;
  text-align: left;
  z-index: 16;
  box-shadow: 0 10px 28px rgba(0,0,0,0.62);
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-detail-title {
  color: #f8fafc;
  font-size: 12px;
  line-height: 1.35;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-close {
  flex: none;
  border: 0;
  background: transparent;
  color: #94a3b8;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  padding: 0 2px;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 2px 0;
  border-top: 1px solid rgba(148,163,184,0.12);
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-row span:first-child {
  flex: none;
  color: #94a3b8;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-row span:last-child {
  text-align: right;
  color: #e2e8f0;
  word-break: keep-all;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-detail-evidence {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid rgba(148,163,184,0.16);
  color: #cbd5e1;
}
.${NUCLEAR_SUB_MARKER_CLASS} .nuclear-sub-source {
  display: block;
  margin-top: 6px;
  color: #7dd3fc;
  font-size: 10px;
  word-break: break-all;
  text-decoration: underline;
  text-underline-offset: 2px;
}
`;
  document.head.appendChild(style);
}

/**
 * 지구본 마커 요소를 만든다. 버튼을 누르면 그 자리 위에 상세 카드가 열리고,
 * 호버하면 요약 카드(확인 기준 · 만료까지 남은 시간 · 출처)가 뜬다.
 */
export function createNuclearSubMarkerElement(
  item: NuclearSubWatchItem,
  lang: "ko" | "en" = "ko",
): HTMLElement {
  ensureNuclearSubMarkerStyles();
  const root = document.createElement("div");
  root.className = NUCLEAR_SUB_MARKER_CLASS;
  root.dataset.nuclearSubId = item.id;
  root.dataset.nuclearSubCountry = item.country;
  root.dataset.nuclearSubPhase = item.exposure.phase;
  root.innerHTML = nuclearSubMarkerHtml(item, lang);

  const detail = root.querySelector<HTMLElement>(".nuclear-sub-detail");
  const btn = root.querySelector<HTMLButtonElement>(".nuclear-sub-btn");
  const close = root.querySelector<HTMLButtonElement>(".nuclear-sub-close");

  root.addEventListener("click", (ev) => ev.stopPropagation());
  btn?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    if (detail) detail.hidden = !detail.hidden;
  });
  close?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    if (detail) detail.hidden = true;
  });

  return root;
}
