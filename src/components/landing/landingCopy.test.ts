import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { landingCopy } from "@/components/landing/landingCopy";
import { BRAND_NAME } from "@/lib/brand";
import { FLASH_VERDICTS, flashVerdictHint, flashVerdictLabel } from "@/lib/news/flashVerdict";
import { DEEP_REPORT_CATEGORIES } from "@/lib/deepReportCategories";

const HANGUL = /[\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f]/;

/**
 * 랜딩 문구 — 2026-12-15 Base44 시안으로 개편한 관제판 한 장.
 *
 * 지키는 것
 *  - 한·영 모두 빈 문구가 없다.
 *  - 확인 상태 네 칸의 이름과 뜻은 제품 판정(`flashVerdict`)과 같은 말을 쓴다. 랜딩만 다른
 *    말을 쓰면 같은 소식을 두 등급으로 읽게 된다(2026-12-13 지적).
 *  - 시안에 있던, 화면에 없는 숫자를 쓰지 않는다(`111 live data endpoints`, `/case/1042`).
 *  - 브리핑 일정은 실제 분야 7개와 같은 순서·이름이다.
 */

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
  return out;
}

describe("랜딩 문구", () => {
  it("한국어·영어 모두 빈 문구가 없다", () => {
    for (const lang of ["ko", "en"] as const) {
      const empty = collectStrings(landingCopy(lang)).filter((s) => s.trim().length === 0);
      expect(empty).toEqual([]);
    }
  });

  it("브랜드 표기는 화면 제목과 첫 화면에 그대로 남는다", () => {
    const ko = landingCopy("ko");
    const en = landingCopy("en");
    expect(ko.pageTitle).toContain(BRAND_NAME.ko);
    expect(en.pageTitle).toContain(BRAND_NAME.en);
    expect(ko.openGlobe).toBe("지구본 열기");
    expect(en.openGlobe).toBe("Open the globe");
  });

  it("첫 화면은 독자가 이미 겪은 일부터 짚는다 — 먼저 온 속보가 틀리는 순간", () => {
    const ko = landingCopy("ko");
    const en = landingCopy("en");
    const koTitle = `${ko.hero.titleLead}${ko.hero.titleAccent}${ko.hero.titleTrail}`;
    const enTitle = `${en.hero.titleLead}${en.hero.titleAccent}${en.hero.titleTrail}`;
    expect(koTitle).toContain("속보");
    expect(koTitle).toContain("틀립니다");
    expect(enTitle).toContain("first report");
    expect(enTitle).toContain("often wrong");
    // 문제를 짚은 다음 줄에서 무엇을 하는지 말하고, 판정 네 칸 이름을 그대로 적는다
    expect(ko.hero.body).toContain("지구본");
    expect(ko.hero.body).toContain("원문");
    expect(ko.hero.body).toContain("자료 없음");
    expect(en.hero.body).toContain("3D globe");
    expect(en.hero.body).toContain("no data");
  });

  it("학습형 표현을 쓰지 않는다", () => {
    const ko = collectStrings(landingCopy("ko")).filter((s) => /배우|배웁|배움|학습|공부/.test(s));
    const en = collectStrings(landingCopy("en")).filter((s) => /\b(learn|learned|learning|lesson|study)\b/i.test(s));
    expect(ko).toEqual([]);
    expect(en).toEqual([]);
  });

  it("영어판 문구에는 한글이 한 글자도 없다", () => {
    const leaked = collectStrings(landingCopy("en")).filter((s) => HANGUL.test(s));
    expect(leaked).toEqual([]);
  });

  /**
   * 영어 직역체로 돌아가지 않게 — 실제로 고쳤던 문장을 그대로 적어 둔다.
   * (`자기가 반박하는`, `~라고 부르지 않습니다`, `발효 중인`, `읽힙니다`, `최종 판단은 …에게 있습니다`)
   */
  it("영어를 그대로 옮긴 문장이 돌아오지 않는다", () => {
    const banned = [
      "자기가 반박하는",
      "라고 부르지 않습니다",
      "발효 중인",
      "으로 읽힙니다",
      "판단은 이용자에게 있습니다",
      "날짜를 받치는",
      "확인 못 한 것은",
    ];
    const all = collectStrings(landingCopy("ko"));
    for (const phrase of banned) {
      expect(all.filter((s) => s.includes(phrase)), phrase).toEqual([]);
    }
  });

  it("신청 폼도 영어판에 한글을 남기지 않는다", () => {
    const src = readFileSync(new URL("./LandingSignup.tsx", import.meta.url), "utf8");
    // pick(lang, "한국어 문구", "English copy") 두 번째 인자만 본다
    const pairs = [...src.matchAll(/pick\(\s*lang,\s*[`"]([^`"]*)[`"],\s*[`"]([^`"]*)[`"]/g)];
    expect(pairs.length).toBeGreaterThan(10);
    const leaked = pairs.map((m) => m[2]!).filter((s) => HANGUL.test(s));
    expect(leaked).toEqual([]);
  });

  it("상단 메뉴 다섯은 모두 이 페이지 안의 절을 가리킨다", () => {
    const ko = landingCopy("ko");
    const ids = ko.nav.map((item) => item.id);
    expect(ids).toEqual(["verification", "case", "investigate", "maritime", "briefing"]);
    for (const id of ids) {
      expect(collectStrings(landingCopy("ko")).length).toBeGreaterThan(0);
      expect(id.trim().length).toBeGreaterThan(0);
    }
    expect(landingCopy("en").nav.map((item) => item.id)).toEqual(ids);
  });

  it("판정 네 칸의 이름과 뜻은 제품 판정과 같다", () => {
    for (const lang of ["ko", "en"] as const) {
      const copy = landingCopy(lang);
      expect(copy.grading.labels.badges.map((b) => b.tag)).toEqual(
        FLASH_VERDICTS.map((verdict) => flashVerdictLabel(verdict, lang)),
      );
      expect(copy.grading.labels.badges.map((b) => b.body)).toEqual(
        FLASH_VERDICTS.map((verdict) => flashVerdictHint(verdict, lang)),
      );
    }
    expect(landingCopy("ko").grading.labels.badges.map((b) => b.tag)).toEqual([
      "확인",
      "유력",
      "단독 보도",
      "자료 없음",
    ]);
    expect(landingCopy("en").grading.labels.badges.map((b) => b.tag)).toEqual([
      "Confirmed",
      "Likely",
      "Single report",
      "No data",
    ]);
  });

  it("다른 배지 말버릇(탄탄함·교차확인·얇음·모으는 중)을 쓰지 않는다", () => {
    const legacyKo = /탄탄함|교차확인|근거가 얇|모으는 중/;
    const legacyEn = /\bSolid\b|Cross-checked|Thin\b|Gathering/;
    expect(collectStrings(landingCopy("ko")).filter((s) => legacyKo.test(s))).toEqual([]);
    expect(collectStrings(landingCopy("en")).filter((s) => legacyEn.test(s))).toEqual([]);
  });

  it("시안에 있던, 화면에 없는 숫자·주소를 옮기지 않는다", () => {
    for (const lang of ["ko", "en"] as const) {
      const all = collectStrings(landingCopy(lang)).join(" ");
      expect(all).not.toContain("111");
      expect(all).not.toContain("/case/1042");
      expect(all).not.toContain("GDELT");
    }
  });

  it("근거 축 다섯은 제품이 실제로 세는 축과 같다", () => {
    const rows = landingCopy("ko").grading.axis2.rows.map((r) => r.id);
    expect(rows).toEqual(["report", "heat", "sea", "network", "quake"]);
  });

  it("브리핑 일정은 실제 분야 7개를 월요일부터 늘어놓는다", () => {
    const days = landingCopy("ko").briefing.schedule.days;
    expect(days).toHaveLength(DEEP_REPORT_CATEGORIES.length);
    expect(days[0].label).toBe(DEEP_REPORT_CATEGORIES.find((c) => c.weekday === 1)!.ko);
    expect(days[6].label).toBe(DEEP_REPORT_CATEGORIES.find((c) => c.weekday === 0)!.ko);
    expect(landingCopy("en").briefing.schedule.days).toHaveLength(DEEP_REPORT_CATEGORIES.length);
  });

  it("길목 칩은 여덟 곳이고, 모두 지구본 좌표를 갖고 있다", () => {
    for (const lang of ["ko", "en"] as const) {
      const chips = landingCopy(lang).maritime.chips;
      expect(chips).toHaveLength(8);
      for (const chip of chips) {
        expect(chip.label.trim().length).toBeGreaterThan(0);
        expect(Number.isFinite(chip.lat)).toBe(true);
        expect(Number.isFinite(chip.lng)).toBe(true);
        expect(chip.href.startsWith("/?")).toBe(true);
      }
    }
    expect(landingCopy("ko").maritime.chips.map((c) => c.slug)).toEqual(
      landingCopy("en").maritime.chips.map((c) => c.slug),
    );
  });

  it("제공 범위는 네 묶음이고, 한·영 문항 수가 같다", () => {
    for (const lang of ["ko", "en"] as const) {
      const modules = landingCopy(lang).delivers.modules;
      expect(modules.map((m) => m.no)).toEqual(["01", "02", "03", "04"]);
      for (const mod of modules) {
        expect(mod.items.length, mod.title).toBeGreaterThanOrEqual(5);
      }
    }
    const counts = (lang: "ko" | "en") => landingCopy(lang).delivers.modules.map((m) => m.items.length);
    expect(counts("ko")).toEqual(counts("en"));
  });

  it("제공 범위는 첫 화면 제목이 말한 스물일곱 가지와 같다", () => {
    for (const lang of ["ko", "en"] as const) {
      const total = landingCopy(lang).delivers.modules.reduce((n, m) => n + m.items.length, 0);
      expect(total).toBe(27);
    }
    expect(landingCopy("ko").delivers.title).toContain("스물일곱");
    expect(landingCopy("en").delivers.title).toContain("Twenty-seven");
  });

  it("제공 범위에만 있는 기능을 지어내지 않는다 — 확인한 것만 적는다", () => {
    const all = collectStrings(landingCopy("ko").delivers).join(" ");
    // 아직 화면에 없는 것
    expect(all).not.toContain("잠수함");
    expect(all).not.toContain("GDELT");
    expect(all).not.toContain("111");
    // 있고 있는 것
    expect(all).toContain("GPS 재밍");
    expect(all).toContain("폴리마켓");
    expect(all).toContain("색인함");
  });

  it("상단 메뉴에 설문조사 링크 문구가 있고, 구글 폼 주소는 https 다", async () => {
    expect(landingCopy("ko").navSurvey).toBe("설문조사");
    expect(landingCopy("en").navSurvey).toBe("Survey");
    const { SURVEY_URL } = await import("@/lib/survey");
    expect(SURVEY_URL).toMatch(/^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform$/);
  });
});
