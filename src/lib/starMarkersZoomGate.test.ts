import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf-8");

describe("초록별·검은별은 빨간별처럼 확대해야 보인다", () => {
  it("초록별(전략 인프라) 심볼 레이어에 전역 줌 경계가 minzoom으로 걸린다", () => {
    const src = read("src/components/globe/StrategicInfraLayer.tsx");
    expect(src).toContain("minzoom={GLOBAL_CHROME_MAX_ZOOM}");
  });

  it("검은별(전략 핵시설) 마커는 전역 줌에서 만들지 않는다", () => {
    const src = read("src/components/MapGlobeView.tsx");
    expect(src).toContain("const globalOverviewZoom = isGlobalOverviewZoom(mapZoom);");
    expect(src).toContain("if (!showStrategicNuclearSites || globalOverviewZoom) return null;");
  });
});
