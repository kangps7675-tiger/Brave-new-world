/**
 * 네온 점 + 물방울 리플 — 중국 대치(빨강) / 북한 미사일(주황) / 우크라 GDELT(시안) 공용.
 * EvidenceTier 가 있으면 테두리(실선·파선·점선)와 불투명도로 인식론을 구분한다.
 *
 * 렌더링 비용(2026-12-21): 코어의 호흡 글로우는 예전에 `box-shadow` 키프레임이었다.
 * box-shadow 는 합성(compositing)이 안 되는 속성이라 매 프레임 페인트를 유발한다.
 * 이제 코어는 **정지 box-shadow**(한 번만 칠한다) + `::after` 의 방사형 그라데이션을
 * `opacity`·`transform` 으로만 움직이는 합성 전용 키프레임으로 맥동시킨다(메인스레드 페인트 0).
 * 모션 줄이기(prefers-reduced-motion)·탭 숨김(document.hidden)·랜딩 덮임
 * (`[data-landing-covered="true"]`)에서는 애니메이션을 멈춘다.
 */

import type { EvidenceTier } from "@/lib/evidenceTier";
import { evidenceTierOpacity } from "@/lib/evidenceTier";
import {
  applyTierOpacity,
  tierAriaSuffix,
  tierBorderCss,
} from "@/lib/evidenceTierMarker";
import {
  MARKER_DOC_HIDDEN_ATTR,
  bindMarkerDocumentHidden,
  syncMarkerDocumentHidden,
} from "@/lib/markerDocumentHidden";

export type NeonRippleAccent = "red" | "orange" | "cyan" | "blue" | "white" | "green";

export const NEON_RIPPLE_MARKER_ROOT = "neon-ripple-incident-marker";

/** 탭이 숨은 동안(document.hidden) 네온 리플 애니메이션을 멈추게 하는 html 속성 */
export const NEON_RIPPLE_DOC_HIDDEN_ATTR = MARKER_DOC_HIDDEN_ATTR;

/** 테스트·호환용 별칭 — 실제 구현은 markerDocumentHidden 과 공유한다 */
export const syncNeonRippleDocumentHidden = syncMarkerDocumentHidden;

const ACCENT_CSS: Record<
  NeonRippleAccent,
  {
    border: string;
    glow: string;
    core: string;
    /** `::after` 합성 전용 펄스의 방사형 글로우 중심색 */
    coreGlow: string;
    /** 정지 상태 코어의 box-shadow — 애니메이션하지 않는다 */
    coreShadow: string;
  }
> = {
  red: {
    border: "rgba(255, 70, 85, 0.85)",
    glow: "rgba(239, 68, 68, 0.45)",
    core: "radial-gradient(circle at 35% 30%, #fff5f5 0%, #ff4d5a 42%, #b91c1c 100%)",
    coreGlow: "rgba(255, 90, 100, 0.85)",
    coreShadow: "0 0 4px 1px rgba(255, 80, 90, 0.95), 0 0 10px 3px rgba(239, 68, 68, 0.55)",
  },
  orange: {
    border: "rgba(255, 160, 60, 0.9)",
    glow: "rgba(251, 146, 60, 0.5)",
    core: "radial-gradient(circle at 35% 30%, #fff7ed 0%, #fb923c 42%, #c2410c 100%)",
    coreGlow: "rgba(255, 190, 100, 0.85)",
    coreShadow: "0 0 4px 1px rgba(255, 180, 80, 0.95), 0 0 10px 3px rgba(251, 146, 60, 0.55)",
  },
  /** UA 전선 언어 · sky `#38bdf8` / electric cyan `#45f3ff` */
  cyan: {
    border: "rgba(69, 243, 255, 0.92)",
    glow: "rgba(56, 189, 248, 0.55)",
    core: "radial-gradient(circle at 35% 30%, #e0f7ff 0%, #38bdf8 42%, #0284c7 100%)",
    coreGlow: "rgba(86, 226, 252, 0.85)",
    coreShadow: "0 0 5px 1px rgba(69, 243, 255, 0.95), 0 0 12px 4px rgba(56, 189, 248, 0.5), 0 0 22px 8px rgba(14, 165, 233, 0.28)",
  },
  blue: {
    border: "rgba(96, 165, 250, 0.92)",
    glow: "rgba(59, 130, 246, 0.5)",
    core: "radial-gradient(circle at 35% 30%, #eff6ff 0%, #60a5fa 42%, #1d4ed8 100%)",
    coreGlow: "rgba(140, 190, 255, 0.85)",
    coreShadow: "0 0 4px 1px rgba(147, 197, 253, 0.95), 0 0 10px 3px rgba(59, 130, 246, 0.55)",
  },
  /** 지경학·시장 뉴스 — emerald */
  green: {
    border: "rgba(52, 211, 153, 0.92)",
    glow: "rgba(16, 185, 129, 0.55)",
    core: "radial-gradient(circle at 35% 30%, #ecfdf5 0%, #34d399 42%, #047857 100%)",
    coreGlow: "rgba(80, 220, 170, 0.85)",
    coreShadow: "0 0 4px 1px rgba(52, 211, 153, 0.95), 0 0 10px 3px rgba(16, 185, 129, 0.55)",
  },
  white: {
    border: "rgba(255, 255, 255, 0.9)",
    glow: "rgba(248, 250, 252, 0.55)",
    core: "radial-gradient(circle at 35% 30%, #ffffff 0%, #e2e8f0 45%, #94a3b8 100%)",
    coreGlow: "rgba(255, 255, 255, 0.85)",
    coreShadow: "0 0 4px 1px rgba(255, 255, 255, 0.95), 0 0 10px 3px rgba(226, 232, 240, 0.55)",
  },
};

const STYLE_VERSION = "evidence-tier-v3-compositor";

const ACCENTS = Object.keys(ACCENT_CSS) as NeonRippleAccent[];

function ensureStyles() {
  if (typeof document === "undefined") return;
  bindMarkerDocumentHidden();
  const existing = document.querySelector(`style[data-neon-ripple-incident-markers="${STYLE_VERSION}"]`);
  if (existing) return;
  document.querySelectorAll("style[data-neon-ripple-incident-markers]").forEach((el) => el.remove());
  const style = document.createElement("style");
  style.setAttribute("data-neon-ripple-incident-markers", STYLE_VERSION);
  const accentRules = ACCENTS.map((accent) => {
    const a = ACCENT_CSS[accent];
    return `
    .${NEON_RIPPLE_MARKER_ROOT}[data-accent="${accent}"] .neon-ripple-wave {
      border: 1.5px solid ${a.border};
      box-shadow: 0 0 8px 1px ${a.glow};
    }
    .${NEON_RIPPLE_MARKER_ROOT}[data-accent="${accent}"] .neon-ripple-core {
      --neon-ripple-core-glow: ${a.coreGlow};
      background: ${a.core};
      box-shadow: ${a.coreShadow};
    }`;
  }).join("");
  style.textContent = `
    @keyframes neon-ripple-wave {
      0% {
        transform: translate(-50%, -50%) scale(0.35);
        opacity: 0.85;
      }
      70% {
        opacity: 0.25;
      }
      100% {
        transform: translate(-50%, -50%) scale(1.55);
        opacity: 0;
      }
    }
    /* 코어 글로우 호흡 — opacity·transform 만 움직인다(합성 전용, 페인트 0) */
    @keyframes neon-ripple-core-pulse {
      0%, 100% {
        opacity: 0.45;
        transform: translate(-50%, -50%) scale(0.8);
      }
      50% {
        opacity: 1;
        transform: translate(-50%, -50%) scale(1.2);
      }
    }
    .${NEON_RIPPLE_MARKER_ROOT} {
      position: relative;
      width: 28px;
      height: 28px;
      pointer-events: auto;
      transform: translate(-50%, -50%);
      cursor: pointer;
      transition: transform 0.12s ease-out, filter 0.12s ease-out;
    }
    .${NEON_RIPPLE_MARKER_ROOT}:hover {
      transform: translate(-50%, -50%) scale(1.35);
      filter: brightness(1.6) drop-shadow(0 0 6px rgba(255,255,255,0.55));
      z-index: 5;
    }
    .${NEON_RIPPLE_MARKER_ROOT}:focus-visible {
      outline: 2px solid rgba(255,255,255,0.8);
      outline-offset: 2px;
      border-radius: 9999px;
    }
    .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-count {
      position: absolute;
      left: 62%;
      top: 12%;
      min-width: 13px;
      height: 13px;
      padding: 0 3px;
      border-radius: 9999px;
      background: rgba(10,16,32,0.92);
      border: 1px solid rgba(255,255,255,0.55);
      color: #f8fafc;
      font: 700 8.5px/13px ui-sans-serif, system-ui, sans-serif;
      text-align: center;
      pointer-events: auto;
      cursor: pointer;
      box-shadow: 0 0 4px rgba(0,0,0,0.6);
    }
    .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-count:hover,
    .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-count:focus-visible {
      border-color: #fff;
      background: rgba(155, 17, 32, 0.92);
      outline: none;
    }
    .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-wave {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 22px;
      height: 22px;
      border-radius: 9999px;
      transform: translate(-50%, -50%);
      animation: neon-ripple-wave 2.4s ease-out infinite;
      pointer-events: none;
    }
    .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-wave:nth-child(2) {
      animation-delay: 0.8s;
    }
    .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-wave:nth-child(3) {
      animation-delay: 1.6s;
    }
    .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-core {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 7px;
      height: 7px;
      margin: -3.5px 0 0 -3.5px;
      border-radius: 9999px;
      pointer-events: none;
    }
    .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-core::after {
      content: "";
      position: absolute;
      left: 50%;
      top: 50%;
      width: 28px;
      height: 28px;
      border-radius: 9999px;
      background: radial-gradient(circle, var(--neon-ripple-core-glow, rgba(255,255,255,0.8)) 0%, transparent 68%);
      opacity: 0.6;
      transform: translate(-50%, -50%) scale(0.8);
      animation: neon-ripple-core-pulse 1.8s ease-in-out infinite;
      pointer-events: none;
    }${accentRules}
    @media (prefers-reduced-motion: reduce) {
      .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-wave,
      .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-core::after {
        animation: none;
      }
      .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-wave {
        opacity: 0.45;
      }
      .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-wave:nth-child(n+2) {
        display: none;
      }
      .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-core::after {
        opacity: 0.7;
        transform: translate(-50%, -50%) scale(1);
      }
    }
    /* 랜딩이 화면을 덮고 있는 동안(대시보드 루트 data-landing-covered) · 탭이 숨은 동안에는 정지 */
    [data-landing-covered="true"] .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-wave,
    [data-landing-covered="true"] .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-core::after,
    html[${NEON_RIPPLE_DOC_HIDDEN_ATTR}="true"] .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-wave,
    html[${NEON_RIPPLE_DOC_HIDDEN_ATTR}="true"] .${NEON_RIPPLE_MARKER_ROOT} .neon-ripple-core::after {
      animation-play-state: paused;
    }
  `;
  document.head.appendChild(style);
}

export function createNeonRippleIncidentBadge(
  opts: {
    markerId: string;
    accent: NeonRippleAccent;
    intensity: number;
    title: string;
    ariaLabel: string;
    /** 이 사건을 보도한 매체 수. 2 이상이면 개수 배지 표시 */
    perspectiveCount?: number;
    /**
     * 증거 등급 — 있으면 테두리 스타일(실선/파선/점선) + 불투명도 적용.
     * 텔레그램 등 unverified 전언을 관측과 같은 실선으로 그리지 않기 위함.
     */
    evidenceTier?: EvidenceTier;
    /** aria/title 언어 (기본 ko) */
    lang?: "ko" | "en";
  },
  handlers?: {
    onHover?: (active: boolean) => void;
    onClick?: () => void;
    /**
     * 원형 숫자 배지 클릭 — 2026-12-27 「숫자 올라가있는 것들 누를 수 있게 · 누르면 우측에
     * 그 숫자만큼의 보도·신호를」. 주지 않으면 배지는 본체 클릭으로 넘긴다.
     */
    onCountClick?: () => void;
  },
): HTMLElement {
  ensureStyles();
  const intensity = Math.min(1, Math.max(0.35, opts.intensity));
  const count = opts.perspectiveCount ?? 1;
  const tier = opts.evidenceTier;
  const lang = opts.lang ?? "ko";
  const accent = ACCENT_CSS[opts.accent];
  const root = document.createElement("div");
  root.className = NEON_RIPPLE_MARKER_ROOT;
  root.dataset.markerId = opts.markerId;
  root.dataset.accent = opts.accent;
  if (tier) root.dataset.evidenceTier = tier;
  root.title = tier ? `${opts.title}\n${tierAriaSuffix(tier, lang)}` : opts.title;
  root.setAttribute("role", "button");
  root.setAttribute("tabindex", "0");
  root.setAttribute(
    "aria-label",
    tier ? `${opts.ariaLabel} ${tierAriaSuffix(tier, lang)}` : opts.ariaLabel,
  );
  const baseOpacity = 0.72 + intensity * 0.28;
  root.style.opacity = String(
    tier ? Math.max(0.28, baseOpacity * evidenceTierOpacity(tier)) : baseOpacity,
  );

  for (let i = 0; i < 3; i += 1) {
    const wave = document.createElement("span");
    wave.className = "neon-ripple-wave";
    const size = 18 + intensity * 8;
    wave.style.width = `${size}px`;
    wave.style.height = `${size}px`;
    if (tier) {
      const borderColor = applyTierOpacity(accent.border, tier);
      const glowColor = applyTierOpacity(accent.glow, tier);
      wave.style.border = tierBorderCss(tier, 1.5, borderColor);
      wave.style.boxShadow = `0 0 8px 1px ${glowColor}`;
    }
    root.appendChild(wave);
  }

  const core = document.createElement("span");
  core.className = "neon-ripple-core";
  root.appendChild(core);

  if (count >= 2) {
    const badge = document.createElement("button");
    badge.type = "button";
    badge.className = "neon-ripple-count";
    badge.dataset.neonCount = String(count);
    badge.textContent = count > 9 ? "9+" : String(count);
    badge.setAttribute(
      "aria-label",
      lang === "en" ? `Show all ${count} items` : `${count}건 목록 보기`,
    );
    badge.addEventListener("click", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      if (handlers?.onCountClick) handlers.onCountClick();
      else handlers?.onClick?.();
    });
    badge.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") ev.stopPropagation();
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
