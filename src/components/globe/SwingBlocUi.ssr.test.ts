import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CrinkWatchWindow } from "./CrinkWatchWindow";
import { ExternalLayerChips } from "./ExternalLayerChips";
import { MapCardDetailParchment } from "./MapCardDetailParchment";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";
import { SWING_BLOC_COUNTRIES, swingBlocCountryById } from "@/data/swingBlocs";
import { buildSwingBlocDetail } from "@/lib/swingBlocCard";

const noop = () => {};
const NOW = Date.parse("2026-12-21T02:00:00+09:00");

describe("지구본 진영 모드 세그먼트 SSR", () => {
  it("진영색 옆에 ① 서방/반서방 ↔ ② 스윙·브릭스 세그먼트와 현재 모드 범례를 단다", () => {
    const html = renderToStaticMarkup(
      createElement(ExternalLayerChips, {
        lang: "ko",
        prefs: DEFAULT_LAYER_PREFS,
        onToggle: noop,
        mode: "conflict",
        basemapMode: "intel",
        onBasemapModeChange: noop,
        factionMode: "swing",
        onFactionModeChange: noop,
      }),
    );
    expect(html).toContain("data-faction-mode-toggle");
    expect(html).toContain('data-faction-mode="west"');
    expect(html).toContain('data-faction-mode="swing"');
    expect(html).toMatch(/data-faction-mode="swing"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/data-faction-mode="west"[^>]*aria-pressed="false"/);
    expect(html).toContain("data-faction-mode-legend");
    expect(html).toContain("실리·줄타기 한 묶음");
    expect(html).toContain("스윙 및 브릭스");
    for (const id of ["vessels", "civair", "milair", "factions", "frontline", "clouds"]) {
      expect(html, id).toContain(`data-layer-chip="${id}"`);
    }
  });

  it("서방/반서방 모드에서는 대항 구도 범례를 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(ExternalLayerChips, {
        lang: "en",
        prefs: DEFAULT_LAYER_PREFS,
        onToggle: noop,
        mode: "conflict",
        factionMode: "west",
        onFactionModeChange: noop,
      }),
    );
    expect(html).toContain("adversarial blocs");
    expect(html).toContain('data-faction-mode-active="west"');
  });

  it("진영색을 끄면 세그먼트 범례를 숨긴다", () => {
    const html = renderToStaticMarkup(
      createElement(ExternalLayerChips, {
        lang: "ko",
        prefs: { ...DEFAULT_LAYER_PREFS, showFactionColors: false },
        onToggle: noop,
        mode: "conflict",
        factionMode: "swing",
        onFactionModeChange: noop,
      }),
    );
    expect(html).not.toContain("data-faction-mode-legend");
    expect(html).toContain("data-faction-mode-toggle");
  });
});

describe("상황실 ⑤ 스윙 · BRICS+ 핵심국 탭 SSR", () => {
  it("탭이 생기고, 대조 안내·국가 카드 8장·심층 OSINT 8편·출처 링크가 들어 있다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, {
        open: true,
        onClose: noop,
        lang: "ko",
        news: [],
        quakes: [],
        now: NOW,
        initialTab: "swing",
        onFlyTo: noop,
      }),
    );
    expect(html).toContain('data-crink-tab="swing"');
    expect(html).toContain('data-crink-tab-panel="swing"');
    // 서방/반서방 대항 구도와 분리된 축이라는 안내
    expect(html).toContain("data-crink-swing-notice");
    expect(html).toContain("서방 / 반서방 대항 구도와 분리된 별도 축");
    expect(html).toContain("매수·매도 의견이 아닙니다");
    // 국가 카드 8장 (누르면 지구본 거점으로 이동하는 버튼)
    for (const country of SWING_BLOC_COUNTRIES) {
      expect(html, country.id).toContain(`data-crink-swing-card="${country.id}"`);
      expect(html, country.id).toContain(`data-crink-swing-deep="${country.id}"`);
      expect(html, country.id).toContain(`data-crink-swing-globe="${country.id}"`);
    }
    expect((html.match(/data-crink-swing-card="/g) ?? []).length).toBe(8);
    expect((html.match(/data-crink-swing-deep="/g) ?? []).length).toBe(8);
    // 심층 4갈래 섹션 (나라별 4개)
    for (const section of ["stance", "sanctions", "defense", "leverage"]) {
      expect((html.match(new RegExp(`data-crink-swing-section="${section}"`, "g")) ?? []).length).toBe(8);
    }
    // 인도 심층 팩트와 출처
    expect(html).toContain("S-400");
    expect(html).toContain("디르함");
    expect(html).toContain("INDA");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("carnegieendowment.org/india/posts/2025/11/the-impact-of-us-sanctions-and-tariffs-on-indias-russian-oil-imports");
    // 다른 탭 본문은 섞이지 않는다
    expect(html).not.toContain("data-crink-tab-panel=\"summary\"");
  });

  it("영문 상황실도 같은 구조의 영문 OSINT를 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, {
        open: true,
        onClose: noop,
        lang: "en",
        news: [],
        quakes: [],
        now: NOW,
        initialTab: "swing",
        onFlyTo: noop,
      }),
    );
    expect(html).toContain("A separate axis from the adversarial West / Anti-West blocs");
    expect(html).toContain("not buy/sell advice");
    expect(html).toContain("Reference market symbols");
    expect(html).toContain("Verified sources");
    expect((html.match(/data-crink-swing-card="/g) ?? []).length).toBe(8);
  });
});

describe("스윙 상세 카드 양피지 SSR — 다중 출처 링크", () => {
  it("확인된 출처 목록을 링크와 함께 모두 그린다", () => {
    const india = swingBlocCountryById("ind")!;
    const detail = buildSwingBlocDetail(india, "ko");
    const html = renderToStaticMarkup(
      createElement(MapCardDetailParchment, { detail, lang: "ko", onDismiss: noop }),
    );
    expect(html).toContain("data-map-card-detail-links");
    expect(html).toContain(`확인된 출처 · ${india.sources.length}`);
    expect(html).toContain("정체성 · 공식 입장");
    expect(html).toContain("연관 시장 참고 심볼");
    expect(html).toContain("https://www.hindustantimes.com/india-news/");
    expect(html).toContain("Carnegie Endowment");
  });

  it("링크가 없는 기존 카드는 예전처럼 단일 원문 버튼을 쓴다", () => {
    const html = renderToStaticMarkup(
      createElement(MapCardDetailParchment, {
        detail: {
          id: "legacy:1",
          kicker: "K",
          title: "Legacy card",
          paragraphs: ["p"],
          rows: [],
          sourceLabel: "Original",
          sourceUrl: "https://example.org/source",
          lat: 1,
          lng: 2,
        },
        lang: "ko",
        onDismiss: noop,
      }),
    );
    expect(html).not.toContain("data-map-card-detail-links");
    expect(html).toContain("data-map-card-detail-source-label");
  });
});
