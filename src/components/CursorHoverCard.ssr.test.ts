import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PolygonLayerFeature } from "@/components/globe/types";
import { buildHoverCard, type HoverCardParams } from "@/components/globe/hooks/useHoverCard";
import { CursorHoverCard } from "./CursorHoverCard";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

/**
 * 지형(light) 베이스맵 톤에서 globals.css가 `background-color: #ffffff !important`로
 * 뒤집는 배경 클래스 목록. 이 클래스를 카드 안에 쓰면 밝은 글자가 흰 바탕에 묻힌다.
 * (2026-12-23 강필성 님 제보: 국가 호버 카드 「의미 · WHAT THIS IS」 흰 상자 글자 안 보임)
 */
function lightToneWhiteFlipClasses(): Set<string> {
  const css = read("../app/globals.css");
  const out = new Set<string>();
  const blockRe = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(css)) !== null) {
    const [, selectorText, body] = m;
    if (!/background-color:\s*#ffffff\s*!important/i.test(body)) continue;
    if (!selectorText.includes('[data-basemap-tone="light"]')) continue;
    for (const sel of selectorText.split(",")) {
      const hit = sel.match(/\[data-basemap-tone="light"\]\s+\.((?:\\.|[^\s{:,])+)/);
      if (hit) out.add(hit[1].replace(/\\/g, ""));
    }
  }
  return out;
}

function classTokens(html: string): string[] {
  return [...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/).filter(Boolean));
}

/* ── WCAG 2.1 명도 대비 (작은 글씨 AA = 4.5:1) ───────────────────────── */
type Rgb = [number, number, number];
const hex = (h: string): Rgb => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
const mix = (fg: Rgb, alpha: number, bg: Rgb): Rgb =>
  fg.map((c, i) => c * alpha + bg[i] * (1 - alpha)) as Rgb;
const lin = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
};
const luminance = (rgb: Rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
const contrast = (a: Rgb, b: Rgb) => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const SKY_100 = hex("#e0f2fe");
const SKY_200 = hex("#bae6fd");
const SKY_300 = hex("#7dd3fc");
const ORANGE_100 = hex("#ffedd5");
const ORANGE_400 = hex("#fb923c");

/** 카드 바탕(#0a1830 @ 90%) — 지형 모드의 가장 밝은 지도(흰색) 위에서도 이보다 어둡다 */
const CARD_OVER_WHITE = mix(hex("#0a1830"), 0.9, hex("#ffffff"));
const CARD_OVER_DARK = mix(hex("#0a1830"), 0.9, hex("#02040a"));
/** 본문 상자 — bg-cv-layer(#0f172a) @ 70% */
const BODY_BOX_OVER_WHITE = mix(hex("#0f172a"), 0.7, CARD_OVER_WHITE);
const BODY_BOX_OVER_DARK = mix(hex("#0f172a"), 0.7, CARD_OVER_DARK);

function baseParams(overrides: Partial<HoverCardParams> = {}): HoverCardParams {
  return {
    hoveredCarrier: null,
    hoveredMilAircraft: null,
    civAircraft: [],
    hoveredNeptunThreat: null,
    hoveredPoint: null,
    hoveredPolygon: null,
    hoveredPath: null,
    hoverGlobeCoords: null,
    labelLanguage: "ko",
    gpsJamDate: null,
    ukmtoIncidents: [],
    navareaFeatures: [],
    displayMilitaryExercises: [],
    disputeFromPath: () => undefined,
    disputeOverviews: new Map(),
    ...overrides,
  };
}

describe("국가 호버 카드 흰 바탕 글자 대비 (2026-12-23 제보)", () => {
  it("북한 축 허브 호버 카드는 본문(body)이 있는 기본 CursorHoverCard 경로다", () => {
    const card = buildHoverCard(
      baseParams({
        hoveredPolygon: {
          polygonLayer: "axis-hub",
          name: "북한",
          iso: "PRK",
        } as unknown as PolygonLayerFeature,
      }),
    );
    expect(card.kind).toBe("polygon");
    expect(card.title).toBe("북한");
    expect(card.kind === "polygon" ? card.body : "").toContain("CRINK");
  });

  it("본문 상자는 지형(light) 톤에서 흰색으로 뒤집히는 배경 클래스를 쓰지 않는다", () => {
    const flip = lightToneWhiteFlipClasses();
    expect(flip.has("bg-sky-950/40")).toBe(true);
    expect(flip.has("bg-sky-950/50")).toBe(true);

    const html = renderToStaticMarkup(
      createElement(CursorHoverCard, {
        visible: true,
        x: 0,
        y: 0,
        title: "북한",
        badge: "축 허브",
        detail: "CRINK 축 허브 국가",
        body: "CRINK 네 나라(중국·러시아·이란·북한) 축 허브입니다. 빨간 면은 허브 윤곽이며, 공식 동맹 조약 표시가 아닙니다.",
        meta: "PRK",
        hint: "클릭하면 상세 설명",
      }),
    );
    const tokens = classTokens(html);
    const flipped = tokens.filter((t) => flip.has(t));
    expect(flipped).toEqual([]);
    expect(html).not.toContain("bg-sky-950/40");
    expect(html).toContain("bg-cv-layer/70");
    expect(html).toContain("의미 · What this is");
  });

  it("본문 상자 글씨는 두 톤 모두에서 WCAG AA 4.5:1 이상이다", () => {
    const src = read("./CursorHoverCard.tsx");
    expect(src).toContain("text-sky-300/80");
    expect(src).toContain("text-sky-100/80");
    expect(src).toContain("text-sky-200/75");
    expect(src).toContain("text-sky-200/65");

    for (const box of [BODY_BOX_OVER_WHITE, BODY_BOX_OVER_DARK]) {
      const boxCss = read("../app/globals.css");
      // --cv-layer: 15 23 42 (#0f172a)
      expect(boxCss).toContain("--cv-layer: 15 23 42");
      // 제목(의미 · What this is) sky-300/80
      expect(contrast(mix(SKY_300, 0.8, box), box)).toBeGreaterThanOrEqual(4.5);
      // 본문 sky-100/80
      expect(contrast(mix(SKY_100, 0.8, box), box)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("카드의 제목·배지·한 줄·보조 텍스트도 가장 밝은 지도 위에서 4.5:1 이상이다", () => {
    for (const cardBg of [CARD_OVER_WHITE, CARD_OVER_DARK]) {
      expect(contrast(SKY_100, cardBg)).toBeGreaterThanOrEqual(4.5); // title
      expect(contrast(mix(SKY_100, 0.85, cardBg), cardBg)).toBeGreaterThanOrEqual(4.5); // detail
      expect(
        contrast(ORANGE_100, mix(ORANGE_400, 0.15, cardBg)),
      ).toBeGreaterThanOrEqual(4.5); // badge
      expect(contrast(mix(SKY_200, 0.75, cardBg), cardBg)).toBeGreaterThanOrEqual(4.5); // meta
      expect(contrast(mix(SKY_200, 0.65, cardBg), cardBg)).toBeGreaterThanOrEqual(4.5); // hint
    }
  });

  it("다른 호버 카드(항모·군사구역·물류)에도 흰색으로 뒤집히는 배경 클래스가 없다", () => {
    const flip = lightToneWhiteFlipClasses();
    for (const rel of [
      "./CursorHoverCard.tsx",
      "./globe/CarrierHoverCard.tsx",
      "./globe/MilitaryZoneHoverCard.tsx",
      "./globe/HoverCardLayer.tsx",
      "./LogisticsStressCard.tsx",
    ]) {
      const src = read(rel);
      for (const cls of flip) {
        expect(src, `${rel} contains ${cls}`).not.toContain(cls);
      }
    }
  });
});
