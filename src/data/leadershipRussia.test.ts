import { describe, expect, it } from "vitest";
import { LEADERS, LEADERSHIP_AS_OF } from "./leadership";

const ru = LEADERS.filter((l) => l.country === "ru");
const byId = new Map(ru.map((l) => [l.id, l]));

describe("leadershipRussia", () => {
  it("러시아 라인업이 핵심 13명과 보강 인물로 채워져 있다", () => {
    expect(ru.length).toBeGreaterThanOrEqual(35);
    for (const id of ["putin", "mishustin", "lavrov", "belousov", "bortnikov", "naryshkin", "shoigu", "medvedev", "vaino", "gerasimov", "siluanov", "kostyukov", "zolotov"]) {
      expect(byId.get(id), id).toBeTruthy();
    }
    for (const id of [
      "manturov",
      "okladnikova",
      "novak",
      "dmitry-patrushev",
      "nikitin",
      "kozhemyako",
      "kiriyenko",
      "oreshkin",
      "peskov",
      "nikolai-patrushev",
      "trutnev",
      "dyumin",
      "nabiullina",
      "alikhanov",
      "reshetnikov",
      "tsivilev",
      "chekunkov",
      "moiseyev",
      "chayko",
      "mordvichev",
      "teplinsky",
      "karakayev",
      "lyamin",
      "sechin",
      "gazprom-miller",
      "chemezov",
      "likhachev",
      "mikhelson",
    ]) {
      expect(byId.get(id), id).toBeTruthy();
    }
    // 2026년 12월 확인일보다 뒤에 취임한 사람은 없다
    for (const leader of ru) expect(leader.since <= LEADERSHIP_AS_OF, leader.id).toBe(true);
  });

  it("기존 러시아 인물에 러시아어 별칭이 붙어 있다", () => {
    expect(byId.get("putin")?.aliases).toEqual(expect.arrayContaining(["Путин", "Владимир Путин"]));
    expect(byId.get("lavrov")?.aliases).toEqual(expect.arrayContaining(["Лавров"]));
    expect(byId.get("gerasimov")?.aliases).toEqual(expect.arrayContaining(["Герасимов"]));
    expect(byId.get("siluanov")?.aliases).toEqual(expect.arrayContaining(["Силуанов"]));
  });

  it("2026-10-22 인사와 군 지휘부 변동이 반영돼 있다", () => {
    const siluanov = byId.get("siluanov")!;
    expect(siluanov.titleKo).toContain("부총리");
    expect(siluanov.update?.date).toBe("2026-10-22");
    for (const id of ["okladnikova", "nikitin", "kozhemyako", "trutnev"]) {
      expect(byId.get(id)?.since).toBe("2026-10-22");
    }
    expect(byId.get("nabiullina")?.titleEn).toMatch(/Bank of Russia/);
    expect(byId.get("chayko")?.since).toBe("2026-05-04");
    expect(byId.get("lyamin")?.since).toBe("2026-08-05");
    expect(byId.get("mordvichev")?.since).toBe("2025-05-15");
  });

  it("보고 체계가 러시아 안에서 닫혀 있다", () => {
    for (const leader of ru) {
      if (leader.reportsTo === null) continue;
      const parent = byId.get(leader.reportsTo);
      expect(parent, `${leader.id} → ${leader.reportsTo}`).toBeTruthy();
    }
  });
});
