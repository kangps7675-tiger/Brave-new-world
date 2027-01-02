import { afterEach, describe, expect, it } from "vitest";
import {
  buildCountryBadges,
  getCountryBadges,
  getSelectedBadgeCountry,
  itemCountryCodes,
  itemMatchesCountry,
  resetCountryBadgesForTest,
  setCountryBadges,
  toggleBadgeCountry,
} from "./countryBadges";

const NOW = Date.parse("2027-01-02T07:00:00Z");
const H = 3600_000;

describe("buildCountryBadges", () => {
  it("제목에 이름으로 나온 나라를 24시간 창 안에서 세어 중심점에 단다", () => {
    const out = buildCountryBadges(
      [
        { id: "a", title: "Iran seizes tanker near Hormuz", at: NOW - H },
        { id: "b", title: "Iran denies seizure", at: NOW - 2 * H },
        { id: "c", title: "Ukraine says drones hit Odesa", at: NOW - 3 * H },
        { id: "d", title: "Iran old story", at: NOW - 30 * H },
      ],
      NOW,
      "en",
    );
    const iran = out.find((b) => b.iso2 === "IR");
    expect(iran?.count).toBe(2);
    expect(out.find((b) => b.iso2 === "UA")?.count).toBe(1);
    expect(out[0]!.iso2).toBe("IR");
    expect(iran!.lat).not.toBe(0);
  });

  it("나라 이름이 없는 제목과 창 밖 글은 세지 않는다", () => {
    expect(buildCountryBadges([{ id: "x", title: "Markets rally on rate hopes", at: NOW - H }], NOW, "ko")).toEqual([]);
    expect(buildCountryBadges([{ id: "y", title: "Iran news", at: NOW - 25 * H }], NOW, "ko")).toEqual([]);
  });

  it("한 카드가 센 나라는 최대 셋이다", () => {
    const codes = itemCountryCodes({ title: "Iran, Iraq, Syria, Israel, Jordan and Egypt meet" });
    expect(codes.length).toBeLessThanOrEqual(3);
  });

  it("고른 나라 이름이 든 카드만 맞는다", () => {
    expect(itemMatchesCountry({ title: "Iran seizes tanker" }, "ir")).toBe(true);
    expect(itemMatchesCountry({ title: "Iran seizes tanker" }, "UA")).toBe(false);
  });
});

describe("배지 저장소", () => {
  afterEach(() => resetCountryBadgesForTest());

  it("같은 나라를 다시 누르면 푼다", () => {
    setCountryBadges([{ iso2: "IR", lat: 32, lng: 54, count: 2, name: "Iran" }]);
    toggleBadgeCountry("IR");
    expect(getSelectedBadgeCountry()).toBe("IR");
    toggleBadgeCountry("IR");
    expect(getSelectedBadgeCountry()).toBeNull();
  });

  it("고른 나라가 배지에서 사라지면 필터도 푼다", () => {
    setCountryBadges([{ iso2: "IR", lat: 32, lng: 54, count: 2, name: "Iran" }]);
    toggleBadgeCountry("IR");
    setCountryBadges([]);
    expect(getSelectedBadgeCountry()).toBeNull();
    expect(getCountryBadges()).toEqual([]);
  });
});

describe("배선", () => {
  it("배지 레이어는 원과 숫자 둘 다 클릭·손가락 커서를 받고, 속보창은 필터 칩을 단다", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const layer = readFileSync(join(__dirname, "../../components/globe/CountryBadgeLayer.tsx"), "utf8");
    expect(layer).toContain('for (const id of [DOT, NUM])');
    expect(layer).toContain('"click"');
    expect(layer).toContain('"pointer"');
    expect(layer).not.toMatch(/useState|<Source|<Layer/);
    const desk = readFileSync(join(__dirname, "../../components/globe/LiveFlashDesk.tsx"), "utf8");
    expect(desk).toContain("data-desk-country-filter");
    expect(desk).toContain("국가 단위 · 정확한 위치 아님");
  });
});
