import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("국가 영토 클릭 — 하단 국가 정보창을 열지 않는다", () => {
  it("국가 폴리곤 클릭은 확대만 하고 선택(하단 정보창)을 열지 않는다", () => {
    const src = read("./useMapInteractionHandlers.ts");
    const branch = src.match(/if \(feature\.polygonLayer === "country"\) \{[\s\S]*?\n    \}/);
    expect(branch).not.toBeNull();
    expect(branch![0]).not.toContain("openSelection");
    expect(branch![0]).toContain("flyTo(");
  });

  it("검색으로 나라를 고르는 길과 「내 나라 영향」 패널은 그대로 남는다", () => {
    const dashboard = read("../../GlobeDashboard.tsx");
    expect(dashboard).toContain('if (place.type === "country")');
    expect(dashboard).toContain('openSelection({ kind: "country", item: country })');
    expect(read("../CountryImpactPanel.tsx")).toContain("export function CountryImpactPanel");
    expect(read("../AnalysisPanel.tsx")).toContain('selection.kind === "country"');
  });
});
