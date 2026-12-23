import { describe, expect, it } from "vitest";
import {
  FRONT_CHIPS,
  frontChip,
  frontChipLabel,
  frontChipNear,
  type FrontChipId,
} from "@/lib/mobileApp/frontChips";

describe("지도 전선 칩", () => {
  it("다섯 곳이 정해진 순서로 있다", () => {
    expect(FRONT_CHIPS.map((chip) => chip.id)).toEqual([
      "hormuz",
      "redSea",
      "blackSea",
      "korea",
      "ukraine",
    ]);
  });

  it("이름과 좌표가 비어 있지 않다", () => {
    for (const chip of FRONT_CHIPS) {
      expect(chip.labelKo.trim().length).toBeGreaterThan(0);
      expect(chip.labelEn.trim().length).toBeGreaterThan(0);
      expect(chip.labelKo).not.toBe(chip.labelEn);
      expect(Number.isFinite(chip.lat)).toBe(true);
      expect(Number.isFinite(chip.lng)).toBe(true);
      expect(chip.zoom).toBeGreaterThanOrEqual(3);
      expect(chip.zoom).toBeLessThanOrEqual(8);
    }
  });

  it("이름표에 엠대시를 쓰지 않는다", () => {
    for (const chip of FRONT_CHIPS) {
      expect(chip.labelKo).not.toContain("—");
      expect(chip.labelEn).not.toContain("—");
    }
  });

  it("한국어·영어 이름을 골라 준다", () => {
    expect(frontChipLabel("hormuz", false)).toBe("호르무즈");
    expect(frontChipLabel("hormuz", true)).toBe("Hormuz");
  });

  it("모르는 이름이면 빈 값이나 null", () => {
    expect(frontChip("mars")).toBeNull();
    expect(frontChipLabel("mars" as FrontChipId, false)).toBe("");
  });

  it("가까운 점은 그 칩으로 잡는다", () => {
    expect(frontChipNear(26.5, 56.2)).toBe("hormuz");
    expect(frontChipNear(16.0, 41.0)).toBe("redSea");
    expect(frontChipNear(44.0, 34.0)).toBe("blackSea");
    expect(frontChipNear(37.5, 127.0)).toBe("korea");
    expect(frontChipNear(48.0, 37.0)).toBe("ukraine");
  });

  it("칩 사이 한가운데는 어느 칩도 켜지 않는다", () => {
    // 인도양 한가운데
    expect(frontChipNear(-10, 80)).toBeNull();
  });

  it("숫자가 아닌 좌표는 조용히 넘긴다", () => {
    expect(frontChipNear(Number.NaN, 0)).toBeNull();
    expect(frontChipNear(0, Number.POSITIVE_INFINITY)).toBeNull();
  });
});
