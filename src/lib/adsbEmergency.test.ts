import { describe, expect, it } from "vitest";
import {
  adsbEmergencyCopy,
  emergencySquawkMeaning,
  isEmergencySquawk,
  normalizeSquawk,
} from "./adsbEmergency";

describe("normalizeSquawk", () => {
  it("keeps the four digits and drops everything else", () => {
    expect(normalizeSquawk("7700")).toBe("7700");
    expect(normalizeSquawk(" 7600 ")).toBe("7600");
    expect(normalizeSquawk("sq 7500")).toBe("7500");
  });

  it("returns null when there are not four digits", () => {
    expect(normalizeSquawk("")).toBeNull();
    expect(normalizeSquawk(null)).toBeNull();
    expect(normalizeSquawk(undefined)).toBeNull();
    expect(normalizeSquawk("770")).toBeNull();
  });
});

describe("isEmergencySquawk", () => {
  it("accepts only 7700, 7600 and 7500", () => {
    expect(isEmergencySquawk("7700")).toBe(true);
    expect(isEmergencySquawk("7600")).toBe(true);
    expect(isEmergencySquawk("7500")).toBe(true);
    expect(isEmergencySquawk("1200")).toBe(false);
    expect(isEmergencySquawk(null)).toBe(false);
  });
});

describe("emergencySquawkMeaning", () => {
  it("says what each code means in Korean", () => {
    expect(emergencySquawkMeaning("7700", true)).toContain("7700");
    expect(emergencySquawkMeaning("7700", true)).toContain("일반 비상");
    expect(emergencySquawkMeaning("7600", true)).toBe("7600 무선 통신 두절");
    expect(emergencySquawkMeaning("7500", true)).toBe("7500 공중 납치");
  });

  it("says what each code means in English", () => {
    expect(emergencySquawkMeaning("7700", false)).toContain("General emergency");
    expect(emergencySquawkMeaning("7600", false)).toBe("7600 Radio failure");
    expect(emergencySquawkMeaning("7500", false)).toBe("7500 Hijack");
  });

  it("never names a cause the code does not carry", () => {
    // ADS-B는 4자리 코드만 보낸다. 7700의 사유(기체 고장·응급 환자 등)는 어느 피드에도 없다.
    const ko = emergencySquawkMeaning("7700", true);
    expect(ko).toContain("사유는 코드에 없음");
    expect(ko).not.toMatch(/엔진|의료|화재|연료/);

    const en = emergencySquawkMeaning("7700", false);
    expect(en).toContain("reason not in the code");
    expect(en).not.toMatch(/engine|medical|fire|fuel/);
  });

  it("falls back to the raw code instead of guessing", () => {
    expect(emergencySquawkMeaning("1234", true)).toBe("비상 코드 1234");
    expect(emergencySquawkMeaning("1234", false)).toBe("Emergency code 1234");
  });
});

describe("adsbEmergencyCopy", () => {
  const view = { squawk: "7700", activeCount: 3 };

  it("leads with plain words, not squawk jargon", () => {
    for (const ko of [true, false]) {
      const copy = adsbEmergencyCopy(view, ko);
      expect(copy.headline).not.toContain("스쿼크");
      expect(copy.headline).not.toContain("squawk");
      expect(copy.headline).not.toContain("ADS-B");
      expect(copy.badge).not.toContain("스쿼크");
      expect(copy.badge).not.toContain("squawk");
    }
    expect(adsbEmergencyCopy(view, true).headline).toBe("항공기 비상 신호 감지");
    expect(adsbEmergencyCopy(view, false).headline).toBe("Aircraft emergency signal");
  });

  it("counts the aircraft worldwide", () => {
    expect(adsbEmergencyCopy({ squawk: "7500", activeCount: 3 }, true).count).toBe(
      "현재 전 세계 하늘에서 비상 신호를 보낸 항공기 3대",
    );
    expect(adsbEmergencyCopy({ squawk: "7500", activeCount: 1 }, true).count).toContain("1대");
    expect(adsbEmergencyCopy({ squawk: "7600", activeCount: 2 }, false).count).toBe(
      "2 aircraft currently broadcasting an emergency code worldwide",
    );
  });

  it("names the code and says the reason is not in it", () => {
    const ko = adsbEmergencyCopy({ squawk: "7600", activeCount: 1 }, true);
    expect(ko.body).toContain("7600");
    expect(ko.body).toContain("사유는 코드에 없습니다");
    expect(ko.body).toContain("사이렌");

    const en = adsbEmergencyCopy({ squawk: "7500", activeCount: 1 }, false);
    expect(en.body).toContain("7500");
    expect(en.body).toContain("does not carry the reason");
  });

  it("sends people to the Observatory when tracks cannot render here", () => {
    const here = adsbEmergencyCopy(view, true, false);
    const elsewhere = adsbEmergencyCopy(view, true, true);
    expect(elsewhere.body).not.toBe(here.body);
    expect(elsewhere.body).toContain("관측대");
    // 자동 이동도 사이렌도 없던 경우라 사이렌 안내를 붙이지 않는다.
    expect(elsewhere.body).not.toContain("사이렌");
    expect(elsewhere.goToObserve).toBe("관측대에서 보기");

    const en = adsbEmergencyCopy(view, false, true);
    expect(en.body).toContain("Observatory");
    expect(en.goToObserve).toBe("Show in Observatory");
  });
});
