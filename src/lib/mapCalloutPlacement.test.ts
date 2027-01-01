import { describe, expect, it } from "vitest";
import { CALLOUT_PIN_GAP, placeCallout } from "@/lib/mapCalloutPlacement";

const viewport = { width: 1496, height: 905 };

describe("placeCallout — 호버 콜아웃이 화면 밖으로 잘리지 않게 편을 바꾼다", () => {
  it("가운데 핀은 오른쪽·가운데(지금 모습 그대로)", () => {
    expect(
      placeCallout({
        anchor: { left: 600, top: 300, right: 616, bottom: 316 },
        chip: { width: 300, height: 42 },
        viewport,
      }),
    ).toEqual({ side: "right", vertical: "middle" });
  });

  it("오른쪽 끝 핀은 왼쪽으로 뒤집는다", () => {
    expect(
      placeCallout({
        anchor: { left: 1230, top: 300, right: 1246, bottom: 316 },
        chip: { width: 300, height: 42 },
        viewport,
      }),
    ).toEqual({ side: "left", vertical: "middle" });
  });

  it("양쪽 다 좁으면 더 넓은 쪽에 붙인다", () => {
    expect(
      placeCallout({
        anchor: { left: 90, top: 300, right: 106, bottom: 316 },
        chip: { width: 300, height: 42 },
        viewport: { width: 420, height: 800 },
      }),
    ).toEqual({ side: "right", vertical: "middle" });
  });

  it("위쪽 끝 핀은 칩을 핀 아래로 내린다", () => {
    expect(
      placeCallout({
        anchor: { left: 600, top: 4, right: 616, bottom: 20 },
        chip: { width: 300, height: 42 },
        viewport,
      }),
    ).toEqual({ side: "right", vertical: "below" });
  });

  it("간격 기본값은 칩 인라인 스타일과 같은 20px", () => {
    expect(CALLOUT_PIN_GAP).toBe(20);
  });
});
