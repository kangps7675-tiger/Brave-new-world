import { describe, expect, it } from "vitest";
import { fxChipFromAlert } from "./chip";

const base = { id: "alert-1", lat: 37.5, lng: 127.0 };

describe("시세 칩", () => {
  it("실제 좌표와 실제 시세 값이 있으면 그 값만 적는다", () => {
    const chip = fxChipFromAlert({
      ...base,
      marketSurge: { symbol: "CL=F", changePercent: 2.345 },
    });
    expect(chip).not.toBeNull();
    expect(chip!.text).toBe("CL=F +2.35%");
    expect(chip!.tone).toBe("up");
    expect(chip!.lat).toBe(37.5);
    expect(chip!.lng).toBe(127.0);
  });

  it("예측시장 확률과 24시간 변동은 %p로 적는다", () => {
    const chip = fxChipFromAlert({
      ...base,
      market: { probability: 0.34, change: -0.021 },
    });
    expect(chip!.text).toBe("Yes 34% (-2.1%p)");
    expect(chip!.tone).toBe("down");
  });

  it("좌표가 없거나 값이 없으면 칩을 만들지 않는다", () => {
    expect(fxChipFromAlert(null)).toBeNull();
    expect(fxChipFromAlert({ id: "x", lat: null as unknown as number, lng: 127 })).toBeNull();
    expect(fxChipFromAlert({ id: "x", lat: 0, lng: 0, market: { probability: 0.5, change: null } })).toBeNull();
    expect(fxChipFromAlert({ ...base, market: { probability: null, change: null } })).toBeNull();
    expect(fxChipFromAlert({ ...base })).toBeNull();
  });
});
