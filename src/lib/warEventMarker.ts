/**
 * 전장 사건 마커 — 「자연스럽게, 하지만 진짜 드론 피격·공습·교전임을 느끼게」 (2026-12-27).
 *
 * 필성 지시:
 *  · 「요란한 게임식 십자 과녁/네온 점멸/두꺼운 원 절대 금지 — 로이터 그래픽스/제인스 디펜스 스타일」
 *  · FIRMS(위성 열감지) = 옅은 앰버 안개 점 → 그 위에 「작고 또렷한 딥 크림슨 단색 마커」로 포커스.
 *  · 머리말: 드론 피격 / 공습·포격 / 교전 (실제 사건 유형이 있을 때만)
 *  · 클릭 → 카메라 flyTo 금지 · 상세 카드.
 *  · 숫자 배지(겹친 출처 수)는 따로 누를 수 있고 → 그 숫자만큼의 보도·신호 목록 사이드바.
 *
 * 애니메이션·글로우·굵은 원 없음. 코어는 작은 다이아몬드/역삼각형/사각형(2.2~2.8px 반경).
 */

import type { EvidenceTier } from "@/lib/evidenceTier";

export const WAR_EVENT_MARKER_ROOT = "war-event-marker";

export type WarEventShape = "diamond" | "triangle" | "square" | "dot";

export type WarEventHeading = { ko: string; en: string };

/** 사건 유형 → 머리말. 실제 유형이 있을 때만 분류한다(추측 금지) */
export function warEventHeading(category: string | null | undefined): WarEventHeading {
  switch (category) {
    case "drone":
      return { ko: "드론 피격", en: "Drone strike" };
    case "airstrike":
    case "missile":
    case "explosion":
      return { ko: "공습·포격", en: "Airstrike · Shelling" };
    case "clash":
    case "incursion":
      return { ko: "교전", en: "Clash" };
    default:
      return { ko: "전장 사건", en: "Battle event" };
  }
}

export function warEventHeadingFor(kind: "drone" | "airstrike" | "clash", lang: "ko" | "en"): string {
  const h = warEventHeading(kind);
  return lang === "en" ? h.en : h.ko;
}

/** 유형별 모양·색 — 딥 크림슨(드론) / 버밀리온(공습·포격) / 진한 적갈(교전) */
export function warEventShapeFor(category: string | null | undefined): {
  shape: WarEventShape;
  color: string;
} {
  switch (category) {
    case "drone":
      return { shape: "diamond", color: "#9b1120" };
    case "airstrike":
    case "missile":
    case "explosion":
      return { shape: "triangle", color: "#c0392b" };
    case "clash":
    case "incursion":
      return { shape: "square", color: "#8e1b1b" };
    default:
      return { shape: "dot", color: "#9aa0a6" };
  }
}

/** 관측창 위성 열감지 화재를 폭격으로 「단정」하지 않는 문구 — 툴팁·카드 공통 */
export const FIRMS_HEAT_TOOLTIP_KO = "위성 열감지 (산불·공장 포함, 폭격 단정 불가)";
export const FIRMS_HEAT_TOOLTIP_EN =
  "Satellite thermal (wildfires/factories included; not proof of a strike)";

export const WAR_CROSSCHECK_TOOLTIP_KO = "교차확인 (위성 열감지 + 보도 일치)";
export const WAR_CROSSCHECK_TOOLTIP_EN = "Cross-check (satellite thermal + report match)";

const STYLE_VERSION = "war-event-marker-v1";

function ensureStyles() {
  if (typeof document === "undefined") return;
  const existing = document.querySelector(`style[data-war-event-marker="${STYLE_VERSION}"]`);
  if (existing) return;
  document.querySelectorAll("style[data-war-event-marker]").forEach((el) => el.remove());
  const style = document.createElement("style");
  style.setAttribute("data-war-event-marker", STYLE_VERSION);
  style.textContent = `
    /* 히트 영역 — 보이는 점은 5px 안팎이지만 누르기 쉽게 20px 투명 상자 */
    .${WAR_EVENT_MARKER_ROOT} {
      position: relative;
      width: 20px;
      height: 20px;
      pointer-events: auto;
      transform: translate(-50%, -50%);
      cursor: pointer;
      background: transparent;
    }
    .${WAR_EVENT_MARKER_ROOT} .we-glyph {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 6px;
      height: 6px;
      transform: translate(-50%, -50%);
      display: block;
      pointer-events: none;
    }
    .${WAR_EVENT_MARKER_ROOT}:hover .we-glyph,
    .${WAR_EVENT_MARKER_ROOT}:focus-visible .we-glyph {
      filter: brightness(1.35);
    }
    .${WAR_EVENT_MARKER_ROOT}:focus-visible {
      outline: 1px solid rgba(255, 255, 255, 0.6);
      outline-offset: 1px;
      border-radius: 9999px;
    }
    /* 겹친 출처 수 — 작은 원형 배지, 독립적으로 누를 수 있다(목록 사이드바) */
    .${WAR_EVENT_MARKER_ROOT} .we-count {
      position: absolute;
      left: 12px;
      top: -6px;
      min-width: 14px;
      height: 14px;
      padding: 0 3px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 9999px;
      background: rgba(10, 12, 16, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.82);
      color: #f8fafc;
      font: 700 9px/12px ui-sans-serif, system-ui, sans-serif;
      font-variant-numeric: tabular-nums;
      cursor: pointer;
      pointer-events: auto;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.55);
    }
    .${WAR_EVENT_MARKER_ROOT} .we-count:hover,
    .${WAR_EVENT_MARKER_ROOT} .we-count:focus-visible {
      border-color: #fff;
      background: rgba(155, 17, 32, 0.92);
      outline: none;
    }
    @media (prefers-reduced-motion: reduce) {
      .${WAR_EVENT_MARKER_ROOT} .we-glyph { transition: none; }
    }
  `;
  document.head.appendChild(style);
}

function glyphSvg(shape: WarEventShape, color: string): string {
  const common = `xmlns="http://www.w3.org/2000/svg" width="6" height="6" viewBox="0 0 10 10" aria-hidden="true"`;
  switch (shape) {
    case "diamond":
      return `<svg ${common}><path d="M5 0.6 L9.4 5 L5 9.4 L0.6 5 Z" fill="${color}"/></svg>`;
    case "triangle":
      // 역삼각형 — 공습·포격 (아래로 떨어지는 모양)
      return `<svg ${common}><path d="M0.8 1.4 H9.2 L5 9.0 Z" fill="${color}"/></svg>`;
    case "square":
      return `<svg ${common}><rect x="1.6" y="1.6" width="6.8" height="6.8" rx="0.5" fill="${color}"/></svg>`;
    case "dot":
    default:
      return `<svg ${common}><circle cx="5" cy="5" r="2.9" fill="${color}"/></svg>`;
  }
}

export type WarEventBadgeOptions = {
  markerId: string;
  /** 분류된 사건 유형 — 머리말·모양·색이 여기서 나온다 */
  category: string | null | undefined;
  lang: "ko" | "en";
  /** 호버 카드·title 에 쓰는 제목 */
  title: string;
  /** 겹친 출처(보도) 수 — 2 이상이면 원형 숫자 배지를 단다 */
  count?: number;
  evidenceTier?: EvidenceTier;
  /** 근거 등급이 약하면 조금 더 옅게(단정 금지) */
  intensity?: number;
};

export type WarEventBadgeHandlers = {
  onHover?: (active: boolean) => void;
  /** 본체 클릭 — 상세 카드 (flyTo 금지) */
  onClick?: () => void;
  /** 숫자 배지 클릭 — 그 N개 보도·신호 목록 사이드바 (flyTo 금지) */
  onCountClick?: () => void;
};

/**
 * 전장 사건 마커 DOM. (충돌·드론 피격·공습·교전 공용)
 * getComputedStyle 없이도 배지 숫자/머리말을 읽을 수 있게 data-* 를 단다.
 */
export function createWarEventBadge(
  opts: WarEventBadgeOptions,
  handlers?: WarEventBadgeHandlers,
): HTMLElement {
  ensureStyles();
  const heading = warEventHeading(opts.category);
  const { shape, color } = warEventShapeFor(opts.category);
  const lang = opts.lang;
  const headingText = lang === "en" ? heading.en : heading.ko;

  const root = document.createElement("div");
  root.className = WAR_EVENT_MARKER_ROOT;
  root.dataset.markerId = opts.markerId;
  root.dataset.warKind = String(opts.category ?? "unknown");
  root.dataset.warHeading = headingText;
  if (opts.evidenceTier) root.dataset.evidenceTier = opts.evidenceTier;
  root.title = `${headingText} · ${opts.title}`;
  root.setAttribute("role", "button");
  root.setAttribute("tabindex", "0");
  root.setAttribute("aria-label", `${headingText} ${opts.title}`);

  const glyph = document.createElement("span");
  glyph.className = "we-glyph";
  glyph.innerHTML = glyphSvg(shape, color);
  root.appendChild(glyph);

  const count = opts.count ?? 1;
  if (count >= 2) {
    const badge = document.createElement("button");
    badge.type = "button";
    badge.className = "we-count";
    badge.dataset.warCount = String(count);
    badge.textContent = String(count);
    badge.setAttribute(
      "aria-label",
      lang === "en"
        ? `Show ${count} sources for this ${heading.en}`
        : `이 ${heading.ko} 관련 보도·신호 ${count}건 보기`,
    );
    badge.addEventListener("click", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      handlers?.onCountClick?.();
    });
    badge.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.stopPropagation();
      }
    });
    root.appendChild(badge);
  }

  root.addEventListener("mouseenter", () => handlers?.onHover?.(true));
  root.addEventListener("mouseleave", () => handlers?.onHover?.(false));
  root.addEventListener("click", (ev) => {
    ev.stopPropagation();
    handlers?.onClick?.();
  });
  root.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      ev.stopPropagation();
      handlers?.onClick?.();
    }
  });

  return root;
}

/** 교차확인 링 — 0.75px 반투명 아이보리/금색 얇은 고리 하나 (애니메이션 없음) */
export const WAR_CROSSCHECK_RING_PX = 14;
export const WAR_CROSSCHECK_RING_STROKE_PX = 0.75;

export function createWarCrossCheckRing(
  opts: {
    markerId: string;
    lang: "ko" | "en";
    /** 25km 안 · 24h 안에 실제로 겹친 열점과 보도 요약 */
    title: string;
    distanceKm: number;
    hoursApart: number;
  },
  handlers?: { onHover?: (active: boolean) => void },
): HTMLElement {
  const root = document.createElement("div");
  root.dataset.firmsCrossCheck = opts.markerId;
  const tip = opts.lang === "en" ? WAR_CROSSCHECK_TOOLTIP_EN : WAR_CROSSCHECK_TOOLTIP_KO;
  root.title = `${tip} · ${opts.title}`;
  root.setAttribute("aria-label", `${tip} · ${opts.title}`);
  root.style.cssText = [
    "position:relative",
    "width:20px",
    "height:20px",
    "transform:translate(-50%,-50%)",
    "pointer-events:auto",
    "cursor:pointer",
    "background:transparent",
  ].join(";");
  const ring = document.createElement("span");
  ring.style.cssText = [
    "position:absolute",
    "left:50%",
    "top:50%",
    `width:${WAR_CROSSCHECK_RING_PX}px`,
    `height:${WAR_CROSSCHECK_RING_PX}px`,
    "transform:translate(-50%,-50%)",
    "border-radius:9999px",
    `border:${WAR_CROSSCHECK_RING_STROKE_PX}px solid rgba(234,217,168,0.62)`,
    "background:transparent",
    "pointer-events:none",
  ].join(";");
  root.appendChild(ring);
  root.addEventListener("mouseenter", () => handlers?.onHover?.(true));
  root.addEventListener("mouseleave", () => handlers?.onHover?.(false));
  return root;
}
