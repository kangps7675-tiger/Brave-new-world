import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GpsJamDeltaCard } from "@/components/globe/GpsJamDeltaCard";
import {
  buildSpaceWeatherSnapshot,
  classifyGpsJamContext,
  spaceWeatherUnavailable,
} from "@/lib/spaceWeather";

const BASE_PROPS = {
  status: "ok" as const,
  mode: "realtime+csv" as const,
  date: "2026-12-23",
  surgeZones: [],
  realtime: null,
  onFlyTo: () => {},
  stacked: true,
};

function contextFor(kp: number) {
  return classifyGpsJamContext(
    buildSpaceWeatherSnapshot(
      [{ time_tag: "2026-12-23T12:00:00", Kp: kp, a_running: 61, station_count: 8 }],
      "2026-12-23T16:43:29.000Z",
    ),
  );
}

describe("GpsJamDeltaCard — NOAA 지자기 오탐 판별", () => {
  it("한국어: Kp·G 배지와 지자기 폭풍 오탐 주의 한 줄을 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(GpsJamDeltaCard, {
        ...BASE_PROPS,
        lang: "ko",
        spaceWeather: contextFor(5.67),
      }),
    );
    expect(html).toContain('data-gps-jam-space-weather="storm"');
    expect(html).toContain("Kp 5.7 · G1");
    expect(html).toContain("지자기 폭풍 활성(Kp 5.7 · G1) — 자연 요인 혼입 가능");
    expect(html).toContain("12:00 UTC");
  });

  it("영어: 같은 배지와 영어 오탐 주의 문구를 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(GpsJamDeltaCard, {
        ...BASE_PROPS,
        lang: "en",
        spaceWeather: contextFor(2.0),
      }),
    );
    expect(html).toContain('data-gps-jam-space-weather="quiet"');
    expect(html).toContain("Kp 2.0 · G0");
    expect(html).toContain("Geomagnetic field quiet (Kp 2.0) — local interference possible");
  });

  it("NOAA 응답이 없으면 수치 대신 NOAA 미수신을 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(GpsJamDeltaCard, {
        ...BASE_PROPS,
        lang: "ko",
        spaceWeather: classifyGpsJamContext(spaceWeatherUnavailable("upstream timeout")),
      }),
    );
    expect(html).toContain('data-gps-jam-space-weather="unavailable"');
    expect(html).toContain("NOAA 미수신");
    expect(html).toContain("NOAA 미수신 — 자연 요인 여부 미확인");
    expect(html).not.toContain("Kp ");
  });

  it("문맥이 아직 없으면 배지 칸을 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(GpsJamDeltaCard, { ...BASE_PROPS, lang: "ko" }),
    );
    expect(html).not.toContain("data-gps-jam-space-weather");
  });
});
