import { describe, expect, it } from "vitest";
import type { UsCarrier } from "@/data/usCarriers";
import { carrierLabelOffsets } from "@/lib/usCarrierMarkers";

function carrier(id: string, lat: number, lng: number): UsCarrier {
  return {
    id,
    name: `USS ${id}`,
    hull: `CVN ${id}`,
    lat,
    lng,
    status: "deployed",
    location: "테스트",
    airwing: "",
    notes: "",
  };
}

/**
 * 같은 좌표에 겹친 항모는 세로로 펼쳐야 한다.
 * 2026-12-11 실서버 화면: 아라비아해에서 세 척이 같은 AIS 접점에 묶여
 * 함명·「작전중」 배지가 한 덩어리로 뭉개졌다. 오프셋 자체가 0 이라
 * 마커를 그리는 쪽에서 아무리 transform 을 걸어도 펼쳐지지 않았다.
 */
describe("carrierLabelOffsets — 겹친 항모 펼치기", () => {
  it("같은 좌표의 항모는 아이콘 한 칸(64px) 아래로 차례로 내려간다", () => {
    const offsets = carrierLabelOffsets([
      carrier("68", 18.2, 62.4),
      carrier("71", 18.2, 62.4),
      carrier("77", 18.2, 62.4),
    ]);

    expect(offsets.get("68")).toBe(0);
    expect(offsets.get("71")).toBe(64);
    expect(offsets.get("77")).toBe(108);
  });

  it("떨어진 항모는 제자리(0)에 그대로 둔다", () => {
    const offsets = carrierLabelOffsets([
      carrier("70", 12.34, 150.1),
      carrier("73", 18.2, 62.4),
      carrier("76", 34.5, -120.2),
    ]);

    expect([...offsets.values()]).toEqual([0, 0, 0]);
  });

  it("두 항모씩 같은 자리가 두 군데면 각 군데가 따로 쌓인다", () => {
    const offsets = carrierLabelOffsets([
      carrier("a", 10.001, 20.001),
      carrier("b", 10.004, 20.004),
      carrier("c", -5.5, 44.4),
      carrier("d", -5.5, 44.4),
    ]);

    expect(offsets.get("a")).toBe(0);
    expect(offsets.get("b")).toBe(64);
    expect(offsets.get("c")).toBe(0);
    expect(offsets.get("d")).toBe(64);
  });

  it("좌표가 달라도 1.5도 안에 붙은 항모는 같은 무리로 쌓는다", () => {
    const offsets = carrierLabelOffsets([
      carrier("a", 25.0, 55.0),
      carrier("b", 25.9, 55.8),
      carrier("c", 30.0, 60.0),
    ]);

    expect(offsets.get("a")).toBe(0);
    expect(offsets.get("b")).toBe(64);
    expect(offsets.get("c")).toBe(0);
  });
});
