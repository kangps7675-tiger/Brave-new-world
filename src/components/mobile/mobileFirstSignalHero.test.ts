import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MobileHomeView } from "@/components/MobileHomeView";
import { MobileMapTab } from "@/components/mobile/MobileMapTab";
import type { StackItem } from "@/lib/incidentStack/build";

/**
 * 첫 3초 핵심 선행 신호 히어로 — 폰 첫 화면(사건 탭) 맨 위에 서고,
 * 「지도에서 보기」로 지도 탭이 그 신호 좌표를 보여 준다.
 */

const NOW = Date.UTC(2026, 11, 20, 0, 0);

function item(over: Partial<StackItem> = {}): StackItem {
  return {
    id: "e1",
    source: "liveua",
    at: NOW - 60 * 60_000,
    title: "호르무즈 해협 통항 중단",
    place: "호르무즈",
    lat: 26.6,
    lng: 56.3,
    sea: "hormuz",
    ...over,
  };
}

function home(props: Partial<Parameters<typeof MobileHomeView>[0]> = {}) {
  return renderToString(
    createElement(MobileHomeView, {
      labelLanguage: "ko",
      onLabelLanguageChange: () => {},
      mapItems: [],
      onOpenCase: () => {},
      newsPool: [],
      tab: "events",
      onTabChange: () => {},
      ...props,
    }),
  );
}

describe("폰 사건 탭 — 히어로가 맨 위", () => {
  it("firstSignalHero 슬롯이 전선 미니 지도보다 먼저 선다", () => {
    const html = home({
      firstSignalHero: createElement("section", { "data-first-signal-hero": "mobile" }, "핵심 선행 신호"),
    });
    const heroAt = html.indexOf('data-first-signal-hero="mobile"');
    const frontAt = html.indexOf("data-mobile-front-strip");
    expect(heroAt).toBeGreaterThanOrEqual(0);
    expect(frontAt).toBeGreaterThan(heroAt);
  });

  it("히어로 슬롯이 없으면 예전처럼 전선 미니 지도가 맨 위다", () => {
    const html = home();
    expect(html).not.toContain("data-first-signal-hero");
    expect(html).toContain("data-mobile-front-strip");
  });
});

describe("폰 지도 탭 — 선행 신호 자리", () => {
  it("signalFocus가 있으면 그 신호 문구를 카드로 띄운다", () => {
    const html = renderToString(
      createElement(MobileMapTab, {
        items: [item()],
        signalFocus: {
          lat: 26.6,
          lng: 56.3,
          title: "호르무즈 통항 −23.5%",
          subtitle: "IMF PortWatch · 3시간 전",
        },
        onOpen: () => {},
        en: false,
      }),
    );
    expect(html).toContain("data-mobile-map-signal");
    expect(html).toContain("호르무즈 통항 −23.5%");
    expect(html).toContain("IMF PortWatch · 3시간 전");
    expect(html).toContain("선행 신호 위치");
  });

  it("signalFocus가 없으면 예전처럼 가운데 사건 카드를 쓴다", () => {
    const html = renderToString(
      createElement(MobileMapTab, { items: [item()], onOpen: () => {}, en: false }),
    );
    expect(html).not.toContain("data-mobile-map-signal");
    expect(html).toContain("data-mobile-map-focus");
  });

  it("사건이 없어도 signalFocus가 있으면 빈 화면 대신 지도를 그린다", () => {
    const html = renderToString(
      createElement(MobileMapTab, {
        items: [],
        signalFocus: { lat: 26.6, lng: 56.3, title: "호르무즈 통항 −23.5%" },
        onOpen: () => {},
        en: false,
      }),
    );
    expect(html).toContain("data-mobile-map-tab");
    expect(html).toContain("data-mobile-map-signal");
  });

  it("MobileHomeView 지도 탭에 signalFocus를 넘기면 그 자리가 보인다", () => {
    const html = home({
      tab: "map",
      mapItems: [item()],
      signalFocus: { lat: 26.6, lng: 56.3, title: "호르무즈 통항 −23.5%", subtitle: "IMF PortWatch" },
    });
    expect(html).toContain("data-mobile-map-signal");
    expect(html).toContain("호르무즈 통항 −23.5%");
  });

  it("영어 지도 탭은 같은 자리에 영어 이름표", () => {
    const html = renderToString(
      createElement(MobileMapTab, {
        items: [item()],
        signalFocus: { lat: 26.6, lng: 56.3, title: "Hormuz transits −23.5%" },
        onOpen: () => {},
        en: true,
      }),
    );
    expect(html).toContain("Lead signal location");
    expect(html).toContain("Hormuz transits −23.5%");
  });
});
