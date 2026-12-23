import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CrinkWatchWindow } from "./CrinkWatchWindow";
import { ExternalLayerChips } from "./ExternalLayerChips";
import { MapCardDetailParchment } from "./MapCardDetailParchment";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";
import { SWING_BLOC_TAB_COUNTRIES, swingBlocCountryById } from "@/data/swingBlocs";
import { INDIA_OSINT_AXES, INDIA_OSINT_HUBS, INDIA_OSINT_SYMBOLS } from "@/data/indiaDeepOsint";
import { buildSwingBlocDetail } from "@/lib/swingBlocCard";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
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

describe("상황실 ⑤ 스윙 · BRICS+ 핵심국 탭 SSR — 인도 분리 후", () => {
  it("탭이 생기고, 대조 안내·인도 분리 안내·국가 카드 7장·심층 OSINT 7편이 들어 있다", () => {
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
    // 인도 전용 탭이 별도로 열린다
    expect(html).toContain('data-crink-tab="india"');
    expect(html).toContain("인도 (글로벌 사우스)");
    // 서방/반서방 대항 구도와 분리된 축이라는 안내
    expect(html).toContain("data-crink-swing-notice");
    expect(html).toContain("서방 / 반서방 대항 구도와 분리된 별도 축");
    expect(html).toContain("매수·매도 의견이 아닙니다");
    // 인도 분리 안내 배지 + 원클릭 이동 버튼
    expect(html).toContain("data-crink-swing-india-split");
    expect(html).toContain("인도는 전용 탭으로 분리됨");
    expect(html).toContain("data-crink-swing-india-link");
    expect(html).toContain("인도 전용 탭으로 이동");
    // 국가 카드 7장 (인도 제외) — 누르면 지구본 거점으로 이동하는 버튼
    expect(SWING_BLOC_TAB_COUNTRIES).toHaveLength(7);
    expect(SWING_BLOC_TAB_COUNTRIES.some((c) => c.id === "ind")).toBe(false);
    for (const country of SWING_BLOC_TAB_COUNTRIES) {
      expect(html, country.id).toContain(`data-crink-swing-card="${country.id}"`);
      expect(html, country.id).toContain(`data-crink-swing-deep="${country.id}"`);
      expect(html, country.id).toContain(`data-crink-swing-globe="${country.id}"`);
    }
    expect((html.match(/data-crink-swing-card="/g) ?? []).length).toBe(7);
    expect((html.match(/data-crink-swing-deep="/g) ?? []).length).toBe(7);
    expect(html).not.toContain('data-crink-swing-card="ind"');
    expect(html).not.toContain('data-crink-swing-deep="ind"');
    // 심층 4갈래 섹션 (나라별 4개)
    for (const section of ["stance", "sanctions", "defense", "leverage"]) {
      expect((html.match(new RegExp(`data-crink-swing-section="${section}"`, "g")) ?? []).length).toBe(7);
    }
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    // 다른 탭 본문은 섞이지 않는다
    expect(html).not.toContain("data-crink-tab-panel=\"summary\"");
    expect(html).not.toContain("data-crink-tab-panel=\"india\"");
  });

  it("영문 스윙 탭도 7개국과 인도 분리 안내를 보여 준다", () => {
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
    expect(html).toContain("India has moved to its own tab");
    expect(html).toContain("data-crink-swing-india-link");
    expect(html).toContain("Reference market symbols");
    expect(html).toContain("Verified sources");
    expect((html.match(/data-crink-swing-card="/g) ?? []).length).toBe(7);
  });
});

describe("상황실 ⑥ 🇮🇳 인도 (글로벌 사우스) 전용 탭 SSR", () => {
  it("인도 전용 탭·6대 축·지구본 거점·참고 심볼·확인된 출처·비투자 면책이 들어 있다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, {
        open: true,
        onClose: noop,
        lang: "ko",
        news: [],
        quakes: [],
        now: NOW,
        initialTab: "india",
        onFlyTo: noop,
      }),
    );
    expect(html).toContain('data-crink-tab="india"');
    expect(html).toContain('data-crink-tab-panel="india"');
    expect(html).toContain("data-crink-india-notice");
    expect(html).toContain("인도 (글로벌 사우스)");
    expect(html).toContain("스윙 · BRICS+ 핵심국 탭에서 분리된 인도 전용 탭 · 6대 축");
    expect(html).toContain("매수·매도 의견이 아닙니다");
    // ①~⑤ 심층 축 5개와 6번째 축(거점·심볼)
    expect(INDIA_OSINT_AXES).toHaveLength(5);
    for (const axis of INDIA_OSINT_AXES) {
      expect(html, axis.id).toContain(`data-crink-india-axis="${axis.id}"`);
      expect(html, axis.id).toContain(axis.titleKo);
    }
    expect((html.match(/data-crink-india-axis="/g) ?? []).length).toBe(5);
    expect(html).toContain("data-crink-india-hubs");
    expect(html).toContain("⑥ 지구본 핵심 거점");
    for (const hub of INDIA_OSINT_HUBS) {
      expect(html, hub.id).toContain(`data-crink-india-hub="${hub.id}"`);
    }
    expect(html).toContain('data-crink-india-hub="jamnagar"');
    expect(html).toContain('data-crink-india-hub="port-blair"');
    expect(html).toContain('data-crink-india-hub="dholera"');
    expect(html).toContain('data-crink-india-globe="new-delhi"');
    expect(html).toContain("data-crink-india-facts");
    // 연관 시장 참고 심볼
    expect(html).toContain("data-crink-india-symbols");
    for (const symbol of INDIA_OSINT_SYMBOLS) {
      expect(html, symbol.symbol).toContain(symbol.symbol);
    }
    expect(html).toContain("INDA");
    expect(html).toContain("INR=X");
    expect(html).toContain("^NSEI");
    expect(html).toContain("BZ=F");
    // 핵심 팩트와 출처 링크
    expect(html).toContain("S-400");
    expect(html).toContain("디르함");
    expect(html).toContain("data-crink-india-sources");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("thehindu.com/business/Economy/indias-russian-oil-imports-rose-again-in-october");
    expect(html).toContain("indiannavy.gov.in/content/inauguration-project-seabird");
    expect(html).toContain("pib.gov.in/PressReleasePage.aspx?PRID=2252649");
    // 다른 탭 본문은 섞이지 않는다
    expect(html).not.toContain('data-crink-tab-panel="swing"');
    expect(html).not.toContain('data-crink-tab-panel="summary"');
  });

  it("영문 인도 탭도 같은 구조의 영문 OSINT를 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(CrinkWatchWindow, {
        open: true,
        onClose: noop,
        lang: "en",
        news: [],
        quakes: [],
        now: NOW,
        initialTab: "india",
        onFlyTo: noop,
      }),
    );
    expect(html).toContain("India (Global South)");
    expect(html).toContain("Dedicated tab split from Swing · BRICS+ core · 6 axes");
    expect(html).toContain("not buy/sell advice");
    expect(html).toContain("⑥ Key sites on the globe");
    expect(html).toContain("⑥ Reference market symbols");
    expect(html).toContain("Verified sources");
    expect((html.match(/data-crink-india-axis="/g) ?? []).length).toBe(5);
    expect((html.match(/data-crink-india-hub="/g) ?? []).length).toBe(INDIA_OSINT_HUBS.length);
  });

  it("소스: 원클릭 탭 전환과 거점 onFlyTo 콜백이 연결돼 있다", () => {
    const src = read("./CrinkWatchWindow.tsx");
    expect(src).toContain("data-crink-swing-india-link");
    expect(src).toContain('setTab("india")');
    expect(src).toContain("IndiaDeepOsintPanel");
    expect(src).toContain("onClick={() => onFlyTo?.(hub.lat, hub.lng, hub.altitude ?? 0.6)}");
    expect(src).toContain("onClick={() => onFlyTo?.(INDIA_OSINT_COUNTRY.lat, INDIA_OSINT_COUNTRY.lng, 0.65)}");
    expect(src).toContain("SWING_BLOC_TAB_COUNTRIES");
    expect(src).not.toContain("SWING_BLOC_COUNTRIES.map");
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
