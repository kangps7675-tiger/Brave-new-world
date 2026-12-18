import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { htmlMarkerBearingDependency, htmlMarkerNeedsBearing } from "@/lib/htmlMarkerBearing";

describe("htmlMarkerBearing — 방위가 필요한 마커만 골라낸다", () => {
  it("ais-html과 수상전함 옆모습만 카메라 방위가 필요하다", () => {
    expect(htmlMarkerNeedsBearing({ displayKind: "ais-html" })).toBe(true);
    expect(htmlMarkerNeedsBearing({ displayKind: "mil-html", category: "military", militaryKind: "destroyer" })).toBe(true);
    expect(htmlMarkerNeedsBearing({ displayKind: "mil-html", category: "military", militaryKind: "frigate" })).toBe(true);
  });

  it("나머지 마커는 방위와 무관하다 — 매 5° 회전마다 다시 만들 이유가 없다", () => {
    for (const displayKind of [
      "gdelt-tag-html",
      "news-stream-neon",
      "news-insight-callout",
      "telegram-neon",
      "recon-sat-html",
      "us-carrier-html",
      "casualty-skull",
      "situation-callout",
      "conflict-event",
      "mil-html",
      "civ-html",
      "static",
      "event",
    ]) {
      expect(htmlMarkerNeedsBearing({ displayKind, category: "military", militaryKind: "carrier" }), displayKind).toBe(false);
    }
    expect(htmlMarkerNeedsBearing({ displayKind: "mil-html", category: "military", militaryKind: "submarine" })).toBe(false);
    expect(htmlMarkerNeedsBearing({ displayKind: "mil-html", category: "military", militaryKind: "unknown" })).toBe(false);
    expect(htmlMarkerNeedsBearing({ displayKind: "mil-html", category: "military", militaryKind: null })).toBe(false);
    expect(htmlMarkerNeedsBearing({ displayKind: "mil-html", category: "military", militaryKind: "destroyer", disguised: true })).toBe(false);
    expect(htmlMarkerNeedsBearing(null)).toBe(false);
  });

  it("방위가 필요한 마커가 없으면 방위 의존 값이 0으로 고정돼 메모가 다시 돌지 않는다", () => {
    const items = [{ displayKind: "gdelt-tag-html" }, { displayKind: "news-stream-neon" }];
    expect(htmlMarkerBearingDependency(items, 0)).toBe(0);
    expect(htmlMarkerBearingDependency(items, 45)).toBe(0);
    expect(htmlMarkerBearingDependency(items, 90)).toBe(0);
    const withAis = [...items, { displayKind: "ais-html" }];
    expect(htmlMarkerBearingDependency(withAis, 45)).toBe(45);
    expect(htmlMarkerBearingDependency(withAis, 90)).toBe(90);
  });

  it("MapGlobeView의 htmlMarkerNodes 메모 의존성에 mapBearingDeg가 다시 묶이지 않았다", () => {
    const src = readFileSync(join(__dirname, "../components/MapGlobeView.tsx"), "utf8");
    expect(src).not.toContain("[htmlElementsData, htmlElement, mapBearingDeg, basemapMode, uiLang]");
    expect(src).toContain("htmlMarkerBearingDependency(");
    expect(src).toContain("bearingHtmlMarkerNodes");
  });
});
