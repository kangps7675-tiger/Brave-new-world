import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BgpRoutingSummaryView, type BgpRoutingFeedState } from "@/components/globe/BgpRoutingSection";
import { PowerGridSummaryView, type PowerGridFeedState } from "@/components/globe/PowerGridStrip";
import { EnergyAnomalyPanel } from "@/components/globe/EnergyAnomalyPanel";
import { InternetOutagePanel } from "@/components/globe/InternetOutagePanel";
import { DEFAULT_POWER_THRESHOLDS, type PowerGridMarket, type PowerGridPayload } from "@/lib/powerGrid";
import type { BgpCountrySnapshot, BgpRoutingPayload } from "@/lib/bgpRouting";

/** React SSR은 이웃한 텍스트 노드 사이에 <!-- --> 를 넣는다 — 문구를 찾을 땐 걷어 낸다 */
function text(html: string): string {
  return html.replace(/<!-- -->/g, "");
}

function uk(over: Partial<PowerGridMarket> = {}): PowerGridMarket {
  return {
    id: "uk",
    nameKo: "영국",
    nameEn: "United Kingdom",
    currency: "GBP",
    price: 160.79,
    unit: "£/MWh",
    observedAt: "2026-12-18T16:30:00.000Z",
    periodLabel: "Settlement period 34",
    change24h: -2.79,
    change24hPct: -1.7,
    high24h: 166.58,
    low24h: 129.86,
    alerts: [],
    sourceName: "Elexon BMRS",
    sourceUrl: "https://bmrs.elexon.co.uk/",
    attribution: "Contains BMRS data © Elexon Limited copyright and database right 2026",
    ...over,
  };
}

function de(over: Partial<PowerGridMarket> = {}): PowerGridMarket {
  return {
    id: "de",
    nameKo: "독일",
    nameEn: "Germany",
    currency: "EUR",
    price: 183.32,
    unit: "€/MWh",
    observedAt: "2026-12-18T17:00:00.000Z",
    periodLabel: "18:00 Berlin",
    change24h: -35.62,
    change24hPct: -16.3,
    high24h: 218.94,
    low24h: 132.61,
    alerts: [],
    sourceName: "SMARD",
    sourceUrl: "https://www.smard.de/home/marktdaten",
    attribution: "Bundesnetzagentur | SMARD.de · CC BY 4.0",
    ...over,
  };
}

function powerPayload(markets: PowerGridMarket[]): PowerGridPayload {
  return {
    ok: true,
    fetchedAt: "2026-12-18T17:01:00.000Z",
    thresholds: DEFAULT_POWER_THRESHOLDS,
    markets,
    failures: [],
  };
}

function okPower(markets: PowerGridMarket[]): PowerGridFeedState {
  return { kind: "ok", payload: powerPayload(markets) };
}

function ua(over: Partial<BgpCountrySnapshot> = {}): BgpCountrySnapshot {
  return {
    code: "UA",
    nameKo: "우크라이나",
    nameEn: "Ukraine",
    lat: 50.45,
    lng: 30.52,
    observedAt: "2026-12-18T15:00:00.000Z",
    stepHours: 1,
    v4: 11546,
    v6: 969,
    asns: 1406,
    v4Step: { delta: 4, pct: 0.03 },
    asnsStep: { delta: -1, pct: -0.07 },
    v4Change24h: { delta: 4, pct: 0.03 },
    v6Change24h: { delta: 0, pct: 0 },
    asnsChange24h: { delta: 0, pct: 0 },
    alerts: [],
    sourceUrl: "https://stat.ripe.net/data/country-resource-stats/data.json?resource=UA&resolution=1h",
    ...over,
  };
}

function bgpPayload(countries: BgpCountrySnapshot[]): BgpRoutingPayload {
  return {
    ok: true,
    fetchedAt: "2026-12-18T17:01:00.000Z",
    countries,
    failures: [],
    alertCount: countries.reduce((sum, c) => sum + c.alerts.length, 0),
    thresholds: {
      dropPct: -2,
      dropMin: 25,
      v6DropPct: -6,
      v6DropMin: 40,
      stepDropPct: -1,
      stepDropMin: 20,
      surgePct: 5,
      surgeMin: 25,
      v6SurgePct: 10,
      v6SurgeMin: 50,
      asnChangePct: 2,
      asnChangeMin: 5,
    },
    sourceUrl: "https://stat.ripe.net/",
    attribution: "RIPEstat · RIPE NCC",
    commercialNote: "RIPEstat 데이터는 비상업 이용만 허용 (유료화 전 RIPE NCC 서면 허가 필요)",
  };
}

function okBgp(countries: BgpCountrySnapshot[]): BgpRoutingFeedState {
  return { kind: "ok", payload: bgpPayload(countries) };
}

describe("PowerGridSummaryView (에너지·지진 칸 위 전력 도매가 요약)", () => {
  it("두 시장의 가격·24시간 변동·고저·시각·출처를 그린다", () => {
    const html = text(
      renderToStaticMarkup(
        createElement(PowerGridSummaryView, { lang: "ko", state: okPower([uk(), de()]) }),
      ),
    );
    expect(html).toContain("전력 도매가 · 실시간");
    expect(html).toContain("£160.79");
    expect(html).toContain("€183.32");
    expect(html).toContain("/MWh");
    expect(html).toContain("▼ -1.7%");
    expect(html).toContain("▼ -16.3%");
    expect(html).toContain("24h 고 £166.58");
    expect(html).toContain("저 £129.86");
    expect(html).toContain("2026-12-18 16:30 UTC (12-19 01:30 KST)");
    expect(html).toContain("영국 전력망(Elexon)");
    expect(html).toContain("독일 연방전력망청(SMARD)");
    expect(html).toContain("Bundesnetzagentur | SMARD.de (CC BY 4.0)");
    expect(html).toContain('href="https://bmrs.elexon.co.uk/"');
    expect(html).toContain('data-power-grid-market="uk"');
    expect(html).toContain('data-power-grid-market="de"');
  });

  it("경보가 붙으면 딱지를 단다", () => {
    const html = text(
      renderToStaticMarkup(
        createElement(PowerGridSummaryView, {
          lang: "ko",
          state: okPower([
            uk({ alerts: ["spike"], price: 160.79, change24hPct: 14.9 }),
            de({ alerts: ["negative", "jump"], price: -4.5, change24hPct: 25.2 }),
          ]),
        }),
      ),
    );
    expect(html).toContain('data-power-grid-alert="spike"');
    expect(html).toContain("임계 초과");
    expect(html).toContain('data-power-grid-alert="negative"');
    expect(html).toContain("마이너스 가격");
    expect(html).toContain('data-power-grid-alert="jump"');
    expect(html).toContain("24h 급변");
    expect(html).toContain("▲ +14.9%");
    expect(html).toContain("€-4.50");
  });

  it("영어로도 그린다", () => {
    const html = text(
      renderToStaticMarkup(
        createElement(PowerGridSummaryView, {
          lang: "en",
          state: okPower([uk({ alerts: ["spike"] }), de()]),
        }),
      ),
    );
    expect(html).toContain("Wholesale power · live");
    expect(html).toContain("Above threshold");
    expect(html).toContain("24h hi £166.58");
    expect(html).toContain("lo £129.86");
  });

  it("확인 중과 실패 상태에서는 값을 지어내지 않는다", () => {
    const loading = text(
      renderToStaticMarkup(createElement(PowerGridSummaryView, { lang: "ko", state: { kind: "loading" } })),
    );
    expect(loading).toContain("영국 전력망(Elexon)·독일 연방전력망청(SMARD) 가격을 확인하는 중");
    expect(loading).not.toContain("data-power-grid-market");

    const error = text(
      renderToStaticMarkup(createElement(PowerGridSummaryView, { lang: "ko", state: { kind: "error" } })),
    );
    expect(error).toContain("추측해서 채우지 않고 비워 둡니다");
    expect(error).toContain("data-power-grid-unverified");
    expect(error).not.toContain("data-power-grid-market");
  });

  it("한 시장만 실패하면 빠진 시장 자리에 응답 없음을 적는다", () => {
    const html = text(
      renderToStaticMarkup(createElement(PowerGridSummaryView, { lang: "ko", state: okPower([de()]) })),
    );
    expect(html).toContain('data-power-grid-market="de"');
    expect(html).not.toContain('data-power-grid-market="uk"');
    expect(html).toContain('data-power-grid-unavailable="uk"');
    expect(html).toContain("영국 전력망(Elexon) 응답이 없어 영국 가격은 확인하지 못했습니다");
  });
});

describe("BgpRoutingSummaryView (차단 칸 안 사전 BGP 라우팅 경보)", () => {
  it("국가별 프리픽스·ASN과 24시간 변동, 원문 링크를 그린다", () => {
    const html = text(
      renderToStaticMarkup(
        createElement(BgpRoutingSummaryView, {
          lang: "ko",
          state: okBgp([ua(), ua({ code: "TW", nameKo: "대만", nameEn: "Taiwan", v4: 9598 })]),
        }),
      ),
    );
    expect(html).toContain("사전 BGP 라우팅 경보");
    expect(html).toContain("우크라이나");
    expect(html).toContain("대만");
    expect(html).toContain("11,546");
    expect(html).toContain("9,598");
    expect(html).toContain("v6 969 · ASN 1,406");
    expect(html).toContain("12-18 15:00 UTC");
    expect(html).toContain('data-bgp-country="UA"');
    expect(html).toContain('data-bgp-country="TW"');
    expect(html).toContain("유럽 인터넷망 관리기구(RIPE NCC) ↗");
    expect(html).toContain('href="https://stat.ripe.net/data/country-resource-stats/data.json?resource=UA&amp;resolution=1h"');
    expect(html).toContain("data-bgp-calm");
    expect(html).toContain("최근 48시간, 기준을 넘은 프리픽스·ASN 변화가 없습니다");
    expect(html).toContain("RIPE NCC 자료는 비상업 이용만 허용합니다");
  });

  it("경보가 있는 국가는 딱지를 달고 평시 문구를 빼며 live 점을 켠다", () => {
    const html = text(
      renderToStaticMarkup(
        createElement(BgpRoutingSummaryView, {
          lang: "ko",
          state: okBgp([
            ua({
              v4: 11500,
              alerts: ["prefix-drop", "asn-change"],
              v4Change24h: { delta: -500, pct: -4.2 },
              asnsChange24h: { delta: -14, pct: -3.2 },
            }),
          ]),
        }),
      ),
    );
    expect(html).toContain('data-bgp-alert="prefix-drop"');
    expect(html).toContain("프리픽스 감소");
    expect(html).toContain('data-bgp-alert="asn-change"');
    expect(html).toContain("ASN 변화");
    expect(html).toContain("▼ -4.2%");
    expect(html).toContain("2건");
    expect(html).not.toContain("data-bgp-calm");
    expect(html).toContain("bg-cv-up");
  });

  it("좌표 이동 함수가 있으면 국가 줄이 버튼이 된다", () => {
    const html = text(
      renderToStaticMarkup(
        createElement(BgpRoutingSummaryView, {
          lang: "ko",
          state: okBgp([ua()]),
          onGoToLocation: () => undefined,
        }),
      ),
    );
    expect(html).toContain("<button");
    expect(html).toContain("우크라이나: IPv4 프리픽스 11,546개");
  });

  it("영어 문구를 그린다", () => {
    const html = text(
      renderToStaticMarkup(
        createElement(BgpRoutingSummaryView, {
          lang: "en",
          state: okBgp([ua({ alerts: ["prefix-drop"], v4Change24h: { delta: -500, pct: -4.2 } })]),
        }),
      ),
    );
    expect(html).toContain("BGP routing early warning");
    expect(html).toContain("Prefix drop");
    expect(html).toContain("Ukraine");
  });

  it("확인 중·실패 상태와 빠진 국가를 밝힌다", () => {
    const loading = text(
      renderToStaticMarkup(createElement(BgpRoutingSummaryView, { lang: "ko", state: { kind: "loading" } })),
    );
    expect(loading).toContain("유럽 인터넷망 관리기구(RIPE NCC) 라우팅 집계를 확인하는 중");
    expect(loading).not.toContain("data-bgp-country");

    const error = text(
      renderToStaticMarkup(createElement(BgpRoutingSummaryView, { lang: "ko", state: { kind: "error" } })),
    );
    expect(error).toContain("data-bgp-unverified");
    expect(error).toContain("추측해서 채우지 않고 비워 둡니다");

    const partial: BgpRoutingFeedState = {
      kind: "ok",
      payload: { ...bgpPayload([ua()]), failures: [{ code: "IR", error: "upstream_http_500" }] },
    };
    const html = text(renderToStaticMarkup(createElement(BgpRoutingSummaryView, { lang: "ko", state: partial })));
    expect(html).toContain("data-bgp-failures");
    expect(html).toContain("IR는 이번에 응답이 없어 빠졌습니다");
  });
});

describe("기존 칸에 합쳐 그려진다", () => {
  it("EnergyAnomalyPanel 맨 위에 전력 요약이 붙는다", () => {
    const html = text(
      renderToStaticMarkup(
        createElement(EnergyAnomalyPanel, {
          lang: "ko",
          state: { kind: "loading" },
          onGoToLocation: () => undefined,
        }),
      ),
    );
    expect(html).toContain("data-power-grid-summary");
    expect(html).toContain("전력 도매가 · 실시간");
    expect(html).toContain("data-eu-gas-summary");
    expect(html).toContain("EU 가스 저장고 · 유럽 가스인프라협회(GIE)");
    expect(html).toContain("data-energy-anomaly-panel");
    // 전력 요약 → 가스 저장고 → 지진 헤더 순으로 선다
    expect(html.indexOf("data-power-grid-summary")).toBeLessThan(html.indexOf("data-eu-gas-summary"));
    expect(html.indexOf("data-eu-gas-summary")).toBeLessThan(html.indexOf("지진·에너지 시설"));
    expect(html.indexOf("data-power-grid-summary")).toBeLessThan(html.indexOf("지진·에너지 시설"));
  });

  it("InternetOutagePanel 안에 BGP 라우팅 경보 섹션이 붙는다", () => {
    const html = text(
      renderToStaticMarkup(
        createElement(InternetOutagePanel, { lang: "ko", onGoToLocation: () => undefined }),
      ),
    );
    expect(html).toContain("data-bgp-routing-section");
    expect(html).toContain("사전 BGP 라우팅 경보");
    expect(html).toContain("data-internet-outage-panel");
    expect(html).toContain("인터넷 차단 경보");
  });
});
