import { describe, expect, it } from "vitest";
import { MAP_LABEL_MAX_CHARS, pathMapLabel, pointMapLabel, shortMapLabel } from "@/lib/globeMapLabels";

describe("globeMapLabels — 지구본 위 짧은 이름표", () => {
  it("선: 해저케이블·파이프라인·항로·전략 회랑에만 이름표를 단다", () => {
    expect(pathMapLabel("submarine-cable", "2Africa")).toEqual({ label: "2Africa", rank: 18 });
    expect(pathMapLabel("gas-pipeline", "Nord Stream")).toEqual({ label: "Nord Stream", rank: 26 });
    expect(pathMapLabel("shipping-lane", "Malacca")).toMatchObject({ rank: 34 });
    // 이름표 대상이 아닌 선(국경·해안선 등)은 null
    expect(pathMapLabel("country-border", "DMZ")).toBeNull();
    expect(pathMapLabel("coastline", "Korea")).toBeNull();
    // 이름이 비면 null
    expect(pathMapLabel("submarine-cable", "  ")).toBeNull();
  });

  it("점: LNG·정유·데이터센터·IXP·해협 같은 시설에만 이름표를 단다", () => {
    expect(pointMapLabel("lng-terminal", "Sabine Pass LNG Terminal")).toEqual({
      label: "Sabine Pass LNG Terminal",
      rank: 14,
    });
    expect(pointMapLabel("chokepoint", "Strait of Hormuz")).toEqual({
      label: "Strait of Hormuz",
      rank: 6,
    });
    expect(pointMapLabel("airport", "Jeju")).toBeNull();
    expect(pointMapLabel("port", "Busan")).toBeNull();
    expect(pointMapLabel("lng-terminal", null)).toBeNull();
  });

  it("긴 이름은 한 줄로 줄이고 말줄임한다", () => {
    const long = "Oldelval Oil Pipeline · Allen-Puerto Rosales · Second segment name";
    const label = shortMapLabel(long);
    expect(label.length).toBeLessThanOrEqual(MAP_LABEL_MAX_CHARS);
    expect(label.endsWith("…")).toBe(true);
    expect(shortMapLabel("  a   b  ")).toBe("a b");
    expect(shortMapLabel("")).toBe("");
  });
});
