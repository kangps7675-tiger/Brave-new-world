import { describe, expect, it } from "vitest";
import { classifyNavareaSecurity, isSecurityCriticalNavarea } from "./navareaSecurity";

describe("classifyNavareaSecurity — 상-4 NAVAREA 경보 분류", () => {
  it("사고·기뢰 경보 끝의 EXERCISE EXTREME CAUTION 상투 문구를 훈련으로 읽지 않는다", () => {
    const strayFeature = {
      areaHint: "STRAIT OF HORMUZ",
      description:
        "OMAN. M/V LIPSI SUFFERED A SECURITY INCIDENT, DISABLED AND ADRIFT. VESSELS ARE ADVISED TO EXERCISE EXTREME CAUTION.",
    };
    expect(classifyNavareaSecurity(strayFeature)).toBeNull();
    expect(isSecurityCriticalNavarea(strayFeature)).toBe(false);
    expect(
      classifyNavareaSecurity({
        areaHint: "",
        description: "VESSELS ARE ADVISED TO EXERCISE CAUTION IN THE AREA.",
      }),
    ).toBeNull();
  });

  it("민간 AMMUNITION 정리·잔해 공고는 훈련이 아니다", () => {
    expect(
      classifyNavareaSecurity({
        areaHint: "BALTIC SEA",
        description: "AMMUNITION DUMPING OPERATIONS IN AREA BOUNDED BY 55-00N 020-00E UNTIL 10 DEC.",
      }),
    ).toBeNull();
    expect(
      classifyNavareaSecurity({
        areaHint: "",
        description: "AMMUNITION REMOVAL OPERATION, RADIUS 3 NM AROUND 54-30N 012-00E.",
      }),
    ).toBeNull();
    expect(
      classifyNavareaSecurity({
        areaHint: "",
        description: "UNEXPLODED AMMUNITION REPORTED, VESSELS KEEP CLEAR OF AREA.",
      }),
    ).toBeNull();
  });

  it("실제 군사훈련·사격 경고는 계속 exercise로 통과한다", () => {
    expect(
      classifyNavareaSecurity({ areaHint: "EAST CHINA SEA", description: "GUNNERY EXERCISE IN AREA B" }),
    ).toBe("exercise");
    expect(
      classifyNavareaSecurity({ areaHint: "", description: "LIVE FIRING EXERCISES UNTIL 120000Z DEC" }),
    ).toBe("exercise");
    expect(classifyNavareaSecurity({ areaHint: "", description: "GUN FIRE PRACTICE IN AREA" })).toBe(
      "exercise",
    );
    expect(
      classifyNavareaSecurity({ areaHint: "", description: "NAVAL EXERCISE IN AREA BOUNDED BY 20-00N" }),
    ).toBe("exercise");
    expect(classifyNavareaSecurity({ areaHint: "", description: "LIVE AMMUNITION FIRING" })).toBe(
      "exercise",
    );
    expect(
      classifyNavareaSecurity({ areaHint: "", description: "AMMUNITION PRACTICE IN AREA B" }),
    ).toBe("exercise");
  });

  it("상투 문구가 함께 붙어 있어도 훈련 경보는 exercise다", () => {
    expect(
      classifyNavareaSecurity({
        areaHint: "SOUTH CHINA SEA",
        description: "GUNNERY EXERCISE IN AREA B. VESSELS ARE ADVISED TO EXERCISE EXTREME CAUTION.",
      }),
    ).toBe("exercise");
  });

  it("미사일·발사체·낙하 위험은 계속 missile로 통과한다", () => {
    expect(
      classifyNavareaSecurity({ areaHint: "", description: "MISSILE FIRING OPERATIONS 26-00N 058-00E" }),
    ).toBe("missile");
    expect(
      classifyNavareaSecurity({ areaHint: "", description: "BALLISTIC MISSILE FIRING IN AREA RADIUS 5 NM" }),
    ).toBe("missile");
    expect(classifyNavareaSecurity({ areaHint: "", description: "FALLING DEBRIS DANGER AREA" })).toBe(
      "missile",
    );
    expect(
      classifyNavareaSecurity({ areaHint: "", description: "SPACE LAUNCH OPERATIONS IN AREA BOUND BY 20-00N" }),
    ).toBe("missile");
  });

  it("민간 정리 공고에 상투 문구가 붙어도 훈련이 아니다", () => {
    expect(
      classifyNavareaSecurity({
        areaHint: "",
        description:
          "AMMUNITION DUMPING OPERATIONS IN AREA. VESSELS ARE ADVISED TO EXERCISE EXTREME CAUTION.",
      }),
    ).toBeNull();
  });
});
