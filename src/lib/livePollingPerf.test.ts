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

describe("실시간 위치 태그·항모 마커는 무한 펄스 없이 정적으로 둔다", () => {
  const css = read("src/app/globals.css");

  it("위치 태그·항모 펄스 키프레임과 무한 animation을 두지 않는다", () => {
    expect(css).not.toContain("@keyframes cyber-pulse");
    expect(css).not.toContain("@keyframes carrier-deployed-pulse");
    expect(css).not.toContain("@keyframes carrier-badge-pulse");
    expect(css).not.toContain("animation: cyber-pulse");
    expect(css).not.toContain("animation: carrier-deployed-pulse");
    expect(css).not.toContain("animation: carrier-badge-pulse");
  });

  it("항모 마커 글로우는 정적 drop-shadow로 남긴다", () => {
    const block = cssBlock(
      css,
      ".carrier-marker-root.carrier-marker-deployed .carrier-marker--deployed svg",
    );
    expect(block).toContain("drop-shadow");
    expect(block).not.toContain("animation");
  });

  it("Ultra-Lite 전용 펄스 분기(html[data-ultra-lite])는 남기지 않는다", () => {
    expect(css).not.toContain('html[data-ultra-lite="1"]');
    const shell = read("src/components/GlobeDashboard.tsx");
    expect(shell).not.toContain("dataset.ultraLite");
  });
});
