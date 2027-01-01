/**
 * 시차 연출의 「무엇을·얼마나 세게」 정하기 — 클릭된 DOM 요소에서 앵커(위치·배지·시세 칩)를 읽는다.
 *
 * 오버레이(`EventChoreographyOverlay`)가 문서 클릭을 캡처해서 이 함수를 부른다.
 * 기존 화면 코드를 하나도 고치지 않고 실제 클릭 지점(속보 카드·하단 속보 줄·
 * 지구본 속보 목록·지도 캔버스)에 연출을 붙이기 위한 어댑터다.
 */

import { CHOREOGRAPHY_PRIORITY } from "@/lib/motion/eventChoreography";

export type ChoreographyTicker = { symbol: string; change: string | null };

export type ChoreographyAnchor = {
  kind: "rect" | "point";
  /** rect면 프레임 좌상단, point면 중심 좌표 */
  left: number;
  top: number;
  width: number;
  height: number;
  /** 콜아웃에 띄울 짧은 이름(판정·분류). 없으면 null */
  label: string | null;
  /** 240ms 단계에서 띄울 시세 칩 — 카드에 실제로 그려진 참고 지표만 */
  tickers: ChoreographyTicker[];
};

export type ResolvedChoreographyTarget = {
  anchor: ChoreographyAnchor;
  priority: number;
};

const FEED_KIND_LABEL: Record<string, string> = {
  war: "전쟁·전선",
  tension: "긴장",
  diplomatic: "외교",
  market: "시장·무역",
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function readTickers(el: Element): ChoreographyTicker[] {
  const out: ChoreographyTicker[] = [];
  try {
    const nodes = el.querySelectorAll("[data-flash-ref-symbol]");
    for (let i = 0; i < nodes.length && out.length < 3; i += 1) {
      const node = nodes[i];
      const symbol = node.getAttribute("data-flash-ref-symbol");
      if (!symbol) continue;
      const change = node.getAttribute("data-flash-ref-change");
      out.push({ symbol, change: change && change.length > 0 ? change : null });
    }
  } catch {
    /* querySelectorAll 미지원 환경은 빈 배열 */
  }
  return out;
}

function textOf(el: Element | null): string | null {
  if (!el) return null;
  const t = (el.textContent ?? "").trim();
  return t.length > 0 ? t.slice(0, 24) : null;
}

/**
 * 클릭된 요소에서 연출 대상을 찾는다. 대상이 아니면 null.
 *  · `[data-flash-card]` 속보 카드 → 판정 배지 + 카드 안 참고 지표(시세 칩)
 *  · `[data-breaking-feed-row]` 하단 속보 줄 → 분류(전쟁이면 최우선)
 *  · `[data-news-spot-item]` 지구본 속보 목록 항목 → 판정
 *  · 지도 `<canvas>` → 클릭 지점에 파동
 */
export function resolveChoreographyTarget(
  target: Element,
  clickX: number,
  clickY: number,
  viewport?: { width: number; height: number },
): ResolvedChoreographyTarget | null {
  if (!target || typeof target.closest !== "function") return null;
  const vw =
    viewport?.width ??
    (typeof window !== "undefined" && window.innerWidth > 0 ? window.innerWidth : 1280);
  const vh =
    viewport?.height ??
    (typeof window !== "undefined" && window.innerHeight > 0 ? window.innerHeight : 800);

  // 1) 지도 클릭 — 캔버스 위 클릭 지점
  const canvas = target.closest("canvas");
  if (canvas) {
    return {
      anchor: {
        kind: "point",
        left: clamp(clickX, 0, vw),
        top: clamp(clickY, 0, vh),
        width: 0,
        height: 0,
        label: null,
        tickers: [],
      },
      priority: CHOREOGRAPHY_PRIORITY.normal,
    };
  }

  let el: Element | null = null;
  let priority: number = CHOREOGRAPHY_PRIORITY.normal;
  let label: string | null = null;
  let tickers: ChoreographyTicker[] = [];

  const flashCard = target.closest("[data-flash-card]");
  if (flashCard) {
    el = flashCard;
    const read = flashCard.getAttribute("data-flash-read") === "1";
    priority = read ? CHOREOGRAPHY_PRIORITY.normal : CHOREOGRAPHY_PRIORITY.breaking;
    label = textOf(flashCard.querySelector("[data-flash-verdict]"));
    tickers = readTickers(flashCard);
  } else {
    const feedRow = target.closest("[data-breaking-feed-row]");
    if (feedRow) {
      el = feedRow;
      const kind = feedRow.getAttribute("data-breaking-feed-row") ?? "";
      label = FEED_KIND_LABEL[kind] ?? null;
      priority = kind === "war" ? CHOREOGRAPHY_PRIORITY.breaking : CHOREOGRAPHY_PRIORITY.normal;
      tickers = readTickers(feedRow);
    } else {
      const spot = target.closest("[data-news-spot-item]");
      if (spot) {
        el = spot;
        label = textOf(spot.querySelector("[data-news-spot-verdict]"));
        priority = CHOREOGRAPHY_PRIORITY.normal;
      }
    }
  }
  if (!el) return null;

  let rect: { left: number; top: number; width: number; height: number };
  try {
    const r = el.getBoundingClientRect();
    rect = { left: r.left, top: r.top, width: r.width, height: r.height };
  } catch {
    rect = { left: clickX, top: clickY, width: 0, height: 0 };
  }

  // 화면 밖에 걸쳤거나 크기를 못 잰 요소는 클릭 지점 기준으로 떨어진다.
  if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width < 8 || rect.height < 8) {
    return {
      anchor: {
        kind: "point",
        left: clamp(clickX, 0, vw),
        top: clamp(clickY, 0, vh),
        width: 0,
        height: 0,
        label,
        tickers,
      },
      priority,
    };
  }

  const left = clamp(rect.left, 0, Math.max(0, vw - 8));
  const top = clamp(rect.top, 0, Math.max(0, vh - 8));
  const width = clamp(rect.width, 8, Math.max(8, vw - left));
  const height = clamp(rect.height, 8, Math.max(8, vh - top));

  return {
    anchor: { kind: "rect", left, top, width, height, label, tickers },
    priority,
  };
}
