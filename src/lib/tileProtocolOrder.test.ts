import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const map = readFileSync("src/components/MapGlobeView.tsx", "utf8");

function bodyOf(name: string): string {
  const start = map.indexOf(`function ${name}(`);
  expect(start).toBeGreaterThan(-1);
  return map.slice(start, map.indexOf("\n}\n", start));
}

describe("커스텀 타일 프로토콜은 소스를 넣기 전에 등록한다", () => {
  it("밤 음영은 syncNightSide 안에서 등록한다", () => {
    const body = bodyOf("syncNightSide");
    expect(body.indexOf("registerNightTileProtocols")).toBeGreaterThan(-1);
    expect(body.indexOf("registerNightTileProtocols")).toBeLessThan(body.indexOf("applyNightSide"));
  });

  it("구름은 syncCloudCover 안에서 등록한다", () => {
    const body = bodyOf("syncCloudCover");
    expect(body.indexOf("registerCloudTileProtocol")).toBeGreaterThan(-1);
    expect(body.indexOf("registerCloudTileProtocol")).toBeLessThan(body.indexOf("applyCloudCover"));
  });
});
