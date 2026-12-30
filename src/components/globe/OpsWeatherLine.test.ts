import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OpsWeatherLine, formatOpsWeatherLine } from "./OpsWeatherLine";

/**
 * 노트 보고서용 작전 기상 창 1줄.
 *  - 응답이 없으면 「미확인」으로 두고 숫자를 지어내지 않는다.
 *  - 한국어·영어 문구를 갈라 쓰고, 출처(Open-Meteo · CC BY 4.0)를 함께 적는다.
 */

const SAMPLE = {
  ok: true,
  condition: "marginal" as const,
  signalConfidenceModifier: 0.95,
  moon: {
    at: "2026-12-26T12:00:00.000Z",
    illuminationPct: 12.3,
    phaseName: "waning_crescent" as const,
    phaseNameKo: "그믐달",
    phaseAngleDeg: 318,
    phaseAgeDays: 26.1,
    isWaxing: false,
    lowLightAdvantage: true,
    lowLightMaxPct: 15,
  },
  weather: {
    status: "ok" as const,
    source: "open-meteo" as const,
    observedAt: "2026-12-26T11:45:00.000Z",
    windSpeedKmh: 18.4,
    precipitationMm: 0.4,
    cloudCoverPct: 40,
    visibilityM: 10000,
    waveHeightM: 1.1,
    waveObservedAt: null,
    gridLat: 26.5,
    gridLng: 56.2,
    waveGridLat: null,
    waveGridLng: null,
    missing: [],
    error: null,
  },
  attribution: "Weather data by Open-Meteo.com (CC BY 4.0)",
};

describe("OpsWeatherLine — 작전 기상 창 1줄", () => {
  it("한국어 줄은 상태·풍속·강수·시정·달·가중치·출처를 한 줄로 적는다", () => {
    const line = formatOpsWeatherLine(SAMPLE as never, "ko");
    expect(line).toContain("작전 기상 창 한계");
    expect(line).toContain("풍속 18.4 km/h");
    expect(line).toContain("강수 0.4 mm");
    expect(line).toContain("시정 10000 m");
    expect(line).toContain("달 그믐달 12.3%");
    expect(line).toContain("신뢰도 가중치 0.95");
    expect(line).toContain("Open-Meteo (CC BY 4.0)");
  });

  it("영어 줄에는 한글이 없다", () => {
    const line = formatOpsWeatherLine(SAMPLE as never, "en");
    expect(line).toContain("Operational weather window: Marginal");
    expect(line).toContain("wind 18.4 km/h");
    expect(line).toContain("confidence modifier 0.95");
    expect(line).toContain("Open-Meteo");
    expect(line).not.toMatch(/[가-힣]/);
  });

  it("응답이 없으면 미확인으로 둔다 — 숫자를 지어내지 않는다", () => {
    const ko = formatOpsWeatherLine(null, "ko");
    expect(ko).toContain("미확인");
    expect(ko).not.toMatch(/\d+ km\/h/);
    const en = formatOpsWeatherLine(null, "en");
    expect(en).toContain("unavailable");
    expect(en).not.toMatch(/[가-힣]/);
  });

  it("SSR 첫 렌더는 확인 중 한 줄이고, 좌표가 없으면 아무것도 그리지 않는다(호출측 조건)", () => {
    const html = renderToStaticMarkup(
      createElement(OpsWeatherLine, { lat: 26.5, lng: 56.2, lang: "ko" }),
    );
    expect(html).toContain("data-ops-weather-line");
    expect(html).toContain('data-ops-weather-status="loading"');
    expect(html).toContain("작전 기상 창: 확인 중…");
  });

  it("소스는 온디맨드 fetch(열 때 1회 · 5분 캐시)이고 유료 API·LLM 을 부르지 않는다", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("./OpsWeatherLine.tsx", import.meta.url), "utf8");
    expect(src).toContain("/api/ops-weather?lat=");
    expect(src).toContain("OPS_WEATHER_LINE_TTL_MS");
    expect(src).toContain("inflight");
    expect(src).not.toMatch(/open-meteo\.com\/v1/);
    expect(src.toLowerCase()).not.toContain("anthropic");
    expect(src.toLowerCase()).not.toContain("claude");
  });
});
