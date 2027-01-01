import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GlobePinView } from "@/components/globe/GlobePinOverlay";
import type { GlobePin } from "@/lib/globePin";

const PIN: GlobePin = {
  id: "static:oil-refinery:r1",
  lat: 22.35,
  lng: 69.75,
  title: "RPL Jamnagar Refinery",
  detail: "정유공장 · 인도",
  category: "infra",
  facts: ["공습·가동 중단 시 휘발유·디젤 가격 직결", "정제능력 1,240,000 bbl/일"],
  source: "Climate TRACE (CC BY 4.0)",
};

function html(pin: GlobePin | null, en = false): string {
  return renderToStaticMarkup(createElement(GlobePinView, { en, pin, onClose: () => undefined }));
}

describe("GlobePinView — 고정 핀 링 + 카드", () => {
  it("핀이 없으면 아무것도 그리지 않는다", () => {
    expect(html(null)).toBe("");
  });

  it("핀이 있으면 링·카드·이름·종류·사실·출처·좌표(tabular-nums)·닫기 버튼을 그린다", () => {
    const out = html(PIN);
    expect(out).toContain("data-globe-pin-ring");
    expect(out).toContain("data-globe-pin-card");
    expect(out).toContain('data-globe-pin-category="infra"');
    expect(out).toContain("RPL Jamnagar Refinery");
    expect(out).toContain("정유공장 · 인도");
    expect(out).toContain("정제능력 1,240,000 bbl/일");
    expect(out).toContain("Climate TRACE (CC BY 4.0)");
    expect(out).toContain("22.35°N 69.75°E");
    expect(out).toContain("tabular-nums");
    expect(out).toContain("data-globe-pin-close");
    // 우측 고정 크롬(관례 범례·속보창)과 겹치지 않게 장애물로 등록된다
    expect(out).toContain('data-floating-obstacle="globe-pin-card"');
    // 카드는 mapControl 층
    expect(out).toContain("z-[200]");
  });

  it("영어 모드에서는 영어 라벨", () => {
    const out = html(PIN, true);
    expect(out).toContain("PIN");
    expect(out).toContain("infra");
    expect(out).toContain("Close pin");
  });
});

describe("GlobePinOverlay — 배선", () => {
  it("인프라·신호 클릭은 flyTo 없이 setGlobePin만 부른다", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const src = readFileSync(join(__dirname, "hooks/useMapInteractionHandlers.ts"), "utf8");
    expect(src).toContain("setGlobePin(");
    expect(src).toContain("isPinnableInfraKind(point.kind)");

    const staticBranch = src.slice(src.indexOf("if (isPinnableInfraKind(point.kind))"), src.indexOf('if (point.kind === "chokepoint")'));
    expect(staticBranch).toContain("setGlobePin(");
    expect(staticBranch).not.toContain("flyTo(");

    const firmsBranch = src.slice(src.indexOf('if (point.displayKind === "firms-fire")'), src.indexOf('if (\n        point.displayKind === "static" &&'));
    expect(firmsBranch).toContain("globePinFromFirmsFire(");
    expect(firmsBranch).not.toContain("flyTo(");

    const milSelect = src.slice(src.indexOf("const handleMilAircraftSelect ="), src.indexOf("const handleCivAircraftSelect ="));
    expect(milSelect).toContain("globePinFromMilitaryAircraft(");
    expect(milSelect).not.toContain("flyTo(");

    const jamBranch = src.slice(src.indexOf('if (feature.polygonLayer === "gps-jam")'), src.indexOf("function handleGlobeClickImpl"));
    expect(jamBranch).toContain("globePinFromGpsJamCell(");
    expect(jamBranch).not.toContain("flyTo(");

    const dashboard = (readFileSync(join(__dirname, "..", "GlobeDashboard.tsx"), "utf8") + readFileSync(join(__dirname, "..", "globe/DashboardWatchers.tsx"), "utf8"));
    expect(dashboard).toContain("<GlobePinOverlay");
  });
});
