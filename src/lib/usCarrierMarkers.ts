import type { UsCarrier } from "@/data/usCarriers";
import {
  US_CARRIER_STATUS_COLORS,
  US_CARRIER_STATUS_LABELS,
  US_CARRIER_STATUS_LABELS_EN,
} from "@/data/usCarriers";
import {
  US_CARRIER_DECK_CLASS_LABELS,
  US_CARRIER_FULL_LOAD,
  US_CARRIER_MARKER_SIZE,
  usCarrierDeckClass,
} from "@/data/usCarrierDeckSilhouette";
import { FOREIGN_CARRIER_PALETTES } from "@/data/foreignCarrierMeta";
import { AIS_WARSHIP_POINT } from "@/lib/aisVesselClass";
import { carrierEvidenceDisplay } from "@/lib/maritime/navalEvidenceValidator";
import { isLightTone } from "@/lib/basemapTone";
import { carrierDeckIconSvg } from "@/lib/usCarrierDeckIcon";
import {
  foreignCarrierIconSize,
  foreignCarrierIconSvg,
  foreignCarrierGlowShadow,
} from "@/lib/foreignCarrierIcon";

export const CARRIER_MARKER_ROOT_CLASS = "carrier-marker-root";
export const CARRIER_MARKER_DEPLOYED_CLASS = "carrier-marker-deployed";
export const CARRIER_MARKER_HOME_CLASS = "carrier-marker-home";
/** 미 해군 외 주요국 항모·키로프급 마커 — 라벨을 숨기고 아이콘만 둔다(호버 카드로 상세). */
export const CARRIER_MARKER_FOREIGN_CLASS = "carrier-marker--foreign";

/*
 * 같은 좌표에 겹친 항모를 세로로 늘어놓는 간격.
 * 예전엔 22px 이었는데, 한 칸(아이콘 22 + 배지 14 + 이름 두 줄 22 ≈ 62)보다
 * 작아서 늘어놓아도 배지·함명이 서로를 덮었다. 칸 높이에 맞춰 잡는다.
 */
/** 첫 칸 — 함재기 실루엣 + 「작전중」 배지 + 함명 */
const STACK_FIRST_GAP_PX = 64;
/** 두 번째부터 — 아이콘 없이 「작전중」 배지 + 함명만 (한 칸 ≈ 42) */
const STACK_NEXT_GAP_PX = 44;

/** 작전·배치 중인 항모만 (항구·정비 제외) */
export function isOperationalCarrier(carrier: UsCarrier): boolean {
  return carrier.status === "deployed";
}

export function filterVisibleCarriers(carriers: UsCarrier[], showAll: boolean): UsCarrier[] {
  if (showAll) return carriers;
  return carriers.filter(isOperationalCarrier);
}

export function carrierPointColor(): string {
  return `${AIS_WARSHIP_POINT}e8`;
}

/**
 * 동일 좌표(같은 AIS 접점 등)에 겹친 항모를 세로로 펼칠 오프셋(px).
 * 첫 항모는 제자리(0), 같은 자리의 다음 항모부터 아래로 한 칸씩 내린다.
 * 아이콘을 반복하지 않으므로 첫 칸만 아이콘 높이를 더 준다.
 */
/** 이 거리(도) 안에 든 항모는 한 무리로 보고 세로로 늘어놓는다. 줌과 무관한 고정값이다. */
const CLUSTER_RADIUS_DEG = 1.5;

export function carrierLabelOffsets(carriers: UsCarrier[]): Map<string, number> {
  const clusters: { lat: number; lng: number; count: number }[] = [];
  const offsets = new Map<string, number>();

  for (const carrier of carriers) {
    let cluster = clusters.find(
      (c) =>
        Math.abs(c.lat - carrier.lat) <= CLUSTER_RADIUS_DEG &&
        Math.abs(c.lng - carrier.lng) <= CLUSTER_RADIUS_DEG,
    );
    if (!cluster) {
      cluster = { lat: carrier.lat, lng: carrier.lng, count: 0 };
      clusters.push(cluster);
    }
    const index = cluster.count++;
    offsets.set(
      carrier.id,
      index === 0 ? 0 : STACK_FIRST_GAP_PX + (index - 1) * STACK_NEXT_GAP_PX,
    );
  }

  return offsets;
}

export function createUsCarrierBadge(
  carrier: UsCarrier,
  handlers: {
    onHover: (carrier: UsCarrier | null) => void;
    onClick: (carrier: UsCarrier) => void;
    /** 마커의 [심층 OSINT ↗] CTA — 있으면 호버 시 마커 아래에 버튼을 단다 */
    onOpenDossier?: (carrier: UsCarrier) => void;
  },
  options?: { labelOffsetY?: number; lang?: "ko" | "en" },
): HTMLElement {
  const en = options?.lang === "en";
  const foreign = carrier.foreign;
  const palette = foreign ? FOREIGN_CARRIER_PALETTES[foreign.country] : null;
  const color = palette ? palette.stroke : US_CARRIER_STATUS_COLORS[carrier.status];
  const deployed = isOperationalCarrier(carrier);
  const stackOffsetY = options?.labelOffsetY ?? 0;
  /** 같은 자리에 겹친 두 번째 항모부터는 함재기 실루엣을 반복하지 않는다(미 항모만) */
  const stacked = stackOffsetY > 0;
  const displayName = foreign ? (en ? foreign.nameEn : foreign.nameKo) : carrier.name;
  /** 미 항모는 함급별 갑판(니미츠급 CVN-68~77 vs 포드급 CVN-78~)으로 그린다. */
  const deckClass = foreign ? null : usCarrierDeckClass(carrier);

  const outer = document.createElement("div");
  outer.className = [
    CARRIER_MARKER_ROOT_CLASS,
    foreign ? "carrier-marker-root--foreign" : "",
    !foreign && deployed ? CARRIER_MARKER_DEPLOYED_CLASS : "",
    !foreign && !deployed && carrier.status === "home" ? CARRIER_MARKER_HOME_CLASS : "",
  ]
    .filter(Boolean)
    .join(" ");
  outer.dataset.stackOffsetY = String(stackOffsetY);
  outer.dataset.carrierStatus = carrier.status;
  // 근거가 낡았거나 최신 트래커에 없는 미 항모는 옅게 그린다 — 마지막 확인 좌표를 현재 위치로 읽지 않게
  if (!foreign) {
    const evidence = carrierEvidenceDisplay(carrier, en ? "en" : "ko");
    if (evidence.isStale || !evidence.evidenceValid) {
      outer.dataset.carrierPositionUnconfirmed = "1";
      outer.style.opacity = "0.55";
      if (evidence.staleLabel) outer.title = evidence.staleLabel;
    }
  }
  if (foreign) {
    outer.dataset.carrierCountry = foreign.country;
    outer.dataset.carrierSilhouette = foreign.silhouette;
  } else if (deckClass) {
    outer.dataset.carrierDeckClass = deckClass;
  }

  const inner = document.createElement("button");
  inner.type = "button";
  inner.className = [
    "carrier-marker",
    foreign ? CARRIER_MARKER_FOREIGN_CLASS : deployed ? "carrier-marker--deployed" : "",
  ]
    .filter(Boolean)
    .join(" ");
  inner.setAttribute("role", "img");
  inner.setAttribute("aria-label", `${displayName} (${carrier.hull})`);
  if (!foreign && deckClass) {
    const classLabel = US_CARRIER_DECK_CLASS_LABELS[deckClass][en ? "en" : "ko"];
    const fullLoadLabel = US_CARRIER_FULL_LOAD[deckClass][en ? "en" : "ko"];
    inner.title = `${carrier.name} · ${carrier.hull}\n${classLabel} · ${(en ? US_CARRIER_STATUS_LABELS_EN : US_CARRIER_STATUS_LABELS)[carrier.status]} · ${en ? carrier.location.replace(/^AIS 실시간/, "Live AIS") : carrier.location}\n${en ? "Full load" : "만재배수량"} · ${fullLoadLabel}`;
  }

  inner.style.display = "flex";
  inner.style.flexDirection = "column";
  inner.style.alignItems = "center";
  inner.style.gap = "2px";
  inner.style.margin = "0";
  inner.style.padding = "0";
  inner.style.background = "transparent";
  inner.style.border = "none";
  inner.style.cursor = "pointer";
  inner.style.transition = "transform 0.15s ease";
  inner.style.pointerEvents = "auto";
  if (!deployed && !foreign) {
    inner.style.opacity = carrier.status === "maintenance" ? "0.55" : "0.78";
  }

  const foreignIconSize = foreign
    ? foreignCarrierIconSize(foreign.silhouette, deployed)
    : null;

  /** 미 항모(10만 톤급)는 상태와 무관하게 52×24 — 외국 항모는 만재배수량 등급별 고정 크기. */
  const usIconSize = US_CARRIER_MARKER_SIZE;
  const iconWrap = document.createElement("span");
  iconWrap.style.display = "block";
  iconWrap.style.width = `${foreignIconSize?.width ?? usIconSize.width}px`;
  iconWrap.style.height = `${foreignIconSize?.height ?? usIconSize.height}px`;
  iconWrap.style.flexShrink = "0";
  iconWrap.style.lineHeight = "0";
  iconWrap.style.filter = foreign
    ? foreignCarrierGlowShadow(foreign.country)
    : "drop-shadow(0 1px 2px rgba(0,0,0,0.9)) drop-shadow(0 0 2.5px rgba(239,68,68,0.38))";
  iconWrap.innerHTML = foreign
    ? foreignCarrierIconSvg({
        silhouette: foreign.silhouette,
        country: foreign.country,
        size: foreignIconSize ?? undefined,
      })
    : carrierDeckIconSvg(usIconSize, undefined, deckClass ?? "nimitz");

  const statusBadge = deployed && !foreign ? document.createElement("span") : null;
  if (statusBadge) {
    statusBadge.textContent = en ? "On ops" : "작전중";
    statusBadge.className = "carrier-status-badge";
    statusBadge.style.display = "block";
    statusBadge.style.marginTop = "1px";
    statusBadge.style.padding = "1px 5px";
    statusBadge.style.borderRadius = "9999px";
    statusBadge.style.border = `1px solid ${color}99`;
    statusBadge.style.background = `${color}33`;
    statusBadge.style.fontSize = "8px";
    statusBadge.style.fontWeight = "700";
    statusBadge.style.lineHeight = "1.2";
    statusBadge.style.letterSpacing = "0.08em";
    statusBadge.style.color = "rgba(254, 242, 242, 0.98)";
    statusBadge.style.textShadow = "0 1px 2px rgba(0,0,0,0.85)";
    statusBadge.style.pointerEvents = "none";
  }

  const label = document.createElement("span");
  label.textContent = carrier.name;
  label.style.display = "block";
  label.style.maxWidth = "84px";
  label.style.fontSize = "11px";
  label.style.fontWeight = "600";
  label.style.lineHeight = "1.2";
  label.style.letterSpacing = "0.01em";
  label.style.textAlign = "center";
  const lightMap = isLightTone();
  label.style.color = lightMap
    ? "rgba(24, 28, 36, 0.94)"
    : "rgba(248, 250, 252, 0.96)";
  label.style.whiteSpace = "normal";
  label.style.wordBreak = "break-word";
  label.style.textShadow = lightMap
    ? "0 0 2px rgba(255,255,255,0.98), 0 1px 2px rgba(255,255,255,0.9)"
    : `0 0 6px ${color}bb, 0 1px 3px rgba(0,0,0,0.92)`;
  label.style.pointerEvents = "none";

  inner.append(
    ...(stacked && !foreign ? [] : [iconWrap]),
    ...(statusBadge ? [statusBadge] : []),
    ...(foreign ? [] : [label]),
  );

  /*
   * 겹침 오프셋은 마커 상자를 만드는 이 자리에서 직접 건다.
   * 예전엔 dataset.stackOffsetY 만 남기고, react-globe.gl 쪽
   * htmlElementVisibilityModifier 가 그 값을 transform 에 넣었는데 —
   * 지금 화면(MapLibre)은 그 콜백을 부르지 않아 같은 좌표의 항모들이
   * 정확히 겹친 채로 그려졌다(2026-12-11: 아라비아해에서 세 척이 한 덩이가 됨).
   * 그래서 두 렌더러 모두에서 먹는 안쪽 랩에 오프셋을 둔다.
   */
  const offsetRow = document.createElement("span");
  offsetRow.style.display = "block";
  offsetRow.style.position = "relative";
  offsetRow.style.transform = `translateY(${stackOffsetY}px)`;
  offsetRow.append(inner);

  /*
   * [심층 OSINT 보고서 ↗] CTA — 평소엔 숨기고 마커에 호버·포커스할 때만 보인다.
   * (CSS: globals.css 의 .carrier-osint-cta). 부모가 pointer-events none 이어도 버튼은 받는다.
   */
  if (handlers.onOpenDossier) {
    const cta = document.createElement("button");
    cta.type = "button";
    cta.className = "carrier-osint-cta";
    cta.dataset.carrierOsintCta = carrier.id;
    cta.textContent = en ? "OSINT ↗" : "심층 OSINT ↗";
    cta.setAttribute(
      "aria-label",
      en ? `Open in-depth OSINT dossier: ${displayName}` : `${displayName} 심층 OSINT 보고서 열기`,
    );
    cta.addEventListener("click", (event) => {
      event.stopPropagation();
      handlers.onOpenDossier?.(carrier);
      handlers.onHover(null);
    });
    offsetRow.append(cta);
  }
  outer.append(offsetRow);

  /**
   * 호버 카드로 포인터를 옮길 수 있게 약간 늦게 숨긴다.
   * 카드(HoverCardLayer 의 [data-carrier-hover-card]) 위에 포인터가 있으면 숨기지 않는다.
   * 테스트의 가짜 DOM( window·querySelector 없음)에서는 예전처럼 바로 숨긴다.
   */
  let hideTimer: number | null = null;
  const cancelHide = () => {
    if (hideTimer != null && typeof window !== "undefined") {
      window.clearTimeout(hideTimer);
    }
    hideTimer = null;
  };
  inner.addEventListener("mouseenter", () => {
    cancelHide();
    inner.style.transform = "scale(1.08)";
    handlers.onHover(carrier);
  });
  inner.addEventListener("mouseleave", () => {
    inner.style.transform = "scale(1)";
    cancelHide();
    const canBridge = typeof window !== "undefined" && typeof document.querySelector === "function";
    if (!canBridge) {
      handlers.onHover(null);
      return;
    }
    hideTimer = window.setTimeout(() => {
      hideTimer = null;
      const card = document.querySelector("[data-carrier-hover-card]");
      if (card && card.matches(":hover")) return;
      handlers.onHover(null);
    }, 180);
  });
  inner.addEventListener("click", (event) => {
    event.stopPropagation();
    handlers.onClick(carrier);
  });

  return outer;
}
