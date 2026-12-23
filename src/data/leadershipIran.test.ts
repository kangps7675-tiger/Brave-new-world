import { describe, expect, it } from "vitest";
import { LEADERS } from "./leadership";
import { IRAN_ALIAS_PATCH, IRAN_LEADERS } from "./leadershipIran";

describe("leadershipIran — 2026년 12월 현직 검증", () => {
  const byId = new Map(LEADERS.map((l) => [l.id, l]));
  const iran = LEADERS.filter((l) => l.country === "ir");

  it("이란 인물이 20명 이상이고 국가원수는 한 명이다", () => {
    expect(iran.length).toBeGreaterThanOrEqual(20);
    expect(iran.filter((l) => l.tier === 0)).toHaveLength(1);
    expect(iran.find((l) => l.tier === 0)?.id).toBe("mojtaba");
  });

  it("새로 확인된 현직자가 들어 있다", () => {
    for (const id of [
      "akhlaghi",
      "eslami",
      "karami",
      "majid-mousavi",
      "izadi",
      "heydari",
      "mohseni-ejei",
      "jannati",
      "movahedi-kermani",
      "sadeq-larijani",
      "kadkhodaei",
    ]) {
      expect(byId.get(id), id).toBeTruthy();
      expect(byId.get(id)!.country).toBe("ir");
    }
    expect(IRAN_LEADERS).toHaveLength(11);
  });

  it("국방장관은 아크라기이고 전 대행은 차관으로 바뀌었다", () => {
    expect(byId.get("akhlaghi")?.titleEn).toContain("Minister of Defense");
    expect(byId.get("akhlaghi")?.since).toBe("2026-10-18");
    expect(byId.get("ebnreza")?.titleEn).toContain("Deputy Minister");
    expect(byId.get("ebnreza")?.acting).toBeUndefined();
  });

  it("기존·신규 인물에 페르시아어 별칭이 있다", () => {
    expect(byId.get("mojtaba")!.aliases).toContain("مجتبی خامنه‌ای");
    expect(byId.get("pezeshkian")!.aliases).toContain("مسعود پزشکیان");
    expect(byId.get("aragchi")!.aliases).toContain("عباس عراقچی");
    expect(byId.get("vahidi")!.aliases).toContain("احمد وحیدی");
    expect(byId.get("azmaei")!.aliases).toContain("علی عظمایی");
    expect(byId.get("qaani")!.aliases).toContain("اسماعیل قاآنی");
    expect(byId.get("akhlaghi")!.aliases).toContain("مهرداد اخلاقی کتابچی");
    for (const [id, extra] of Object.entries(IRAN_ALIAS_PATCH)) {
      const leader = byId.get(id);
      expect(leader, id).toBeTruthy();
      for (const alias of extra) expect(leader!.aliases).toContain(alias);
    }
  });

  it("보고 체계가 이란 안에서 닫혀 있다", () => {
    for (const leader of iran) {
      if (leader.reportsTo === null) continue;
      const parent = byId.get(leader.reportsTo);
      expect(parent, `${leader.id}의 상급자`).toBeTruthy();
      expect(parent!.country).toBe("ir");
    }
  });

  it("미확인 인물(자파리·사야리)은 넣지 않았다", () => {
    expect(LEADERS.some((l) => l.id === "jafari")).toBe(false);
    expect(LEADERS.some((l) => l.id === "sayyari")).toBe(false);
    expect(LEADERS.some((l) => l.aliases.some((a) => /محمدعلی جعفری/.test(a)))).toBe(false);
  });
});
