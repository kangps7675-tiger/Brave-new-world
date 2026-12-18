import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

const cssBlock = (css: string, start: string) => {
  const at = css.indexOf(start);
  expect(at, start).toBeGreaterThan(-1);
  const open = css.indexOf("{", at);
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(at, i + 1);
    }
  }
  return css.slice(at);
};

describe("라이브 폴링 재렌더 방지", () => {
  const src = read("src/components/globe/hooks/useLiveVesselAirPolling.ts");

  it("이미 데이터를 받은 뒤에는 폴링마다 loading 토글을 왕복하지 않는다", () => {
    expect(src).toContain("const firstLoad = !aisLoadedRef.current;");
    expect(src).toContain("const firstLoad = !milLoadedRef.current;");
    expect(src).toContain("const firstLoad = !civLoadedRef.current;");
    // loading(true)는 firstLoad일 때만
    expect(src).not.toMatch(/if \(deferOrRetry\("ais"\)\) return;\n\s*setAisLoading\(true\)/);
    expect(src).not.toMatch(/if \(deferOrRetry\("mil"\)\) return;\n\s*setMilLoading\(true\)/);
    expect(src).not.toMatch(/if \(deferOrRetry\("civ"\)\) return;\n\s*setCivLoading\(true\)/);
  });

  it("같은 스냅샷이면 setState를 건너뛴다", () => {
    expect(src).toContain("sameAisVesselList(prev, vessels) ? prev : vessels");
    expect(src).toContain("sameAircraftList(prev, nextList) ? prev : nextList");
    expect(src).toContain("sameAircraftList(prevList, next) ? prevList : next");
    expect(src).toContain("sameAircraftList(prevList, merged) ? prevList : merged");
  });

  it("레이어가 꺼져 있으면 폴링·갱신을 돌리지 않고, 늦게 온 응답도 버린다", () => {
    expect(src).toContain("if (!showAis) return;");
    expect(src).toContain("if (isEconomyViewer || !showMilitaryActivity) return;");
    expect(src).toContain("if (!showAirTraffic) return;");
    expect(src).toContain("if (!showAisRef.current) return;");
    expect(src).toContain("if (economyRef.current || !showMilRef.current) return;");
    expect(src).toContain("if (!showCivRef.current) return;");
  });
});

describe("실시간 위치 태그 펄스는 합성 가능한 속성만 움직인다", () => {
  const css = read("src/app/globals.css");

  it("cyber-pulse는 filter 대신 opacity를 쓴다", () => {
    const block = cssBlock(css, "@keyframes cyber-pulse");
    expect(block).toContain("opacity");
    expect(block).not.toContain("filter");
    expect(block).not.toContain("drop-shadow");
  });

  it("carrier-deployed-pulse도 filter 대신 opacity를 쓴다", () => {
    const block = cssBlock(css, "@keyframes carrier-deployed-pulse");
    expect(block).toContain("opacity");
    expect(block).not.toContain("filter");
    expect(block).not.toContain("drop-shadow");
  });

  it("Ultra-Lite에서는 장식 펄스를 끈다", () => {
    expect(css).toContain('html[data-ultra-lite="1"] .gdelt-location-tag-pin');
    expect(css).toContain('html[data-ultra-lite="1"] .location-pin-marker.gdelt-news-pin');
    const shell = read("src/components/GlobeDashboard.tsx");
    expect(shell).toContain('document.documentElement.dataset.ultraLite = ultraLite ? "1" : "0";');
  });
});
