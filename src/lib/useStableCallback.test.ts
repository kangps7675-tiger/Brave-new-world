import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { useStableCallback } from "./useStableCallback";

describe("useStableCallback", () => {
  it("받은 함수를 그대로 부르고 인자와 반환값을 전달한다", () => {
    let captured: ((a: number, b: number) => number) | null = null;
    const Probe = () => {
      captured = useStableCallback((a: number, b: number) => a + b);
      return null;
    };
    renderToStaticMarkup(createElement(Probe));
    expect(captured).not.toBeNull();
    expect(captured!(2, 3)).toBe(5);
  });
});

describe("지도 속성으로 넘기는 함수는 겉모양이 고정돼 있다", () => {
  const read = (path: string) => readFileSync(path, "utf8");

  it("클릭 처리 함수 넷은 useStableCallback으로 감싼다", () => {
    const src = read("src/components/globe/hooks/useMapInteractionHandlers.ts");
    for (const name of ["handleGlobePointClick", "handlePathClick", "handlePolygonClick", "handleGlobeClick"]) {
      expect(src).toContain(`const ${name} = useStableCallback(${name}Impl)`);
    }
  });

  it("configureGlobe는 useStableCallback으로 감싼다", () => {
    expect(read("src/components/globe/hooks/useGlobeCamera.ts")).toContain(
      "const configureGlobe = useStableCallback(configureGlobeImpl)",
    );
  });

  it("conflictZoneFromPath는 데이터가 바뀔 때만 새로 만든다", () => {
    expect(read("src/components/globe/hooks/useDisputeZoneLayers.ts")).toMatch(
      /const conflictZoneFromPath = useCallback\([\s\S]*\[conflictZoneByPath\]\)/,
    );
  });
});
