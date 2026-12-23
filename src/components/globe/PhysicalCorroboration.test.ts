import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

describe("좌표 없는 속보 (mapa.ua 집계)", () => {
  it("물리적 교차 근거는 좌표가 유한할 때만 그린다", () => {
    const src = read("./ParchmentDossier.tsx");
    expect(src).toMatch(
      /Number\.isFinite\(item\.lat\)\s*&&\s*Number\.isFinite\(item\.lng\)\s*\?\s*\(\s*<PhysicalCorroboration/,
    );
  });

  it("캐시 키는 좌표가 null이어도 toFixed를 부르지 않는다", () => {
    const src = read("./PhysicalCorroboration.tsx");
    const start = src.indexOf("const cacheKey");
    const block = src.slice(start, src.indexOf("[item.lat", start));
    expect(block).toMatch(/Number\.isFinite\(item\.lat\)/);
    expect(block).toContain('"no-coords"');
  });
});
