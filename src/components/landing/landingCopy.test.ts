import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { landingCopy } from "@/components/landing/landingCopy";
import { BRAND_NAME } from "@/lib/brand";
import { FLASH_VERDICTS, flashVerdictHint, flashVerdictLabel } from "@/lib/news/flashVerdict";
import { DEEP_REPORT_CATEGORIES } from "@/lib/deepReportCategories";

const HANGUL = /[\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f]/;

/**
 * 랜딩 문구 — 2026-12-28 A안(`인프라, 분쟁, 시장. 한 화면에.`)으로 히어로를 갈아엎은 관제판 한 장.
 *
 * 지키는 것
 *  - 한·영 모두 빈 문구가 없다.
 *  - 첫 화면은 A안 — `1 인프라 · 2 분쟁 · 3 시장`, 메인 CTA `지금 터미널 열기 (무료)`,
 *    보조 CTA `3모드 둘러보기`, 숫자는 코드에서 확인한 값만(공식 LIVE 21곳, S&P 500 503종목,
 *    선물 19·옵션 6·중국 9타일, 길목 8곳).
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

  it("첫 화면은 A안 — 인프라·분쟁·시장이 한 화면에 이어지고, CTA는 터미널 열기와 3모드 둘러보기다", () => {
    const ko = landingCopy("ko");
    const en = landingCopy("en");
    const koTitle = `${ko.hero.titleLead} ${ko.hero.titleAccent}${ko.hero.titleTrail}`;
    const enTitle = `${en.hero.titleLead} ${en.hero.titleAccent}${en.hero.titleTrail}`;
    expect(koTitle).toBe("인프라, 분쟁, 시장. 한 화면에.");
    expect(enTitle).toBe("Infra. Conflict. Markets. One screen.");
    expect(ko.hero.ctaOpen).toBe("지금 터미널 열기 (무료)");
    expect(en.hero.ctaOpen).toBe("Open the terminal (free)");
    expect(ko.hero.ctaModes).toBe("3모드 둘러보기");
    expect(en.hero.ctaModes).toBe("See the 3 views");
    // 핵심 메시지 — 3모드와 실제로 있는 것만 적는다
    for (const phrase of ["1 인프라", "2 분쟁", "3 시장", "15분 봉", "공식 LIVE 21곳", "폴리마켓"]) {
      expect(ko.hero.body, phrase).toContain(phrase);
    }
    for (const phrase of ["1 Infra", "2 Conflict", "3 Markets", "15-minute", "21 official live", "Polymarket"]) {
      expect(en.hero.body, phrase).toContain(phrase);
    }
    // 유사투자자문업 선 — 매수·매도·수익 보장 뉘앙스 금지
    expect(ko.hero.body).not.toMatch(/매수|매도|수익/);
    expect(en.hero.body).not.toMatch(/\b(buy|sell|profit|guarantee)\b/i);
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

  it("상단 메뉴 다섯은 3모드 → 판정 기준 → 브리핑 순으로, 페이지 안의 절을 가리킨다", () => {
    const ko = landingCopy("ko");
    const ids = ko.nav.map((item) => item.id);
    expect(ids).toEqual(["mode-infra", "mode-conflict", "mode-markets", "verification", "briefing"]);
    expect(ko.nav.map((item) => item.label)).toEqual([
      "1 인프라",
      "2 분쟁",
      "3 시장",
      "판정 기준",
      "브리핑",
    ]);
    expect(landingCopy("en").nav.map((item) => item.label)).toEqual([
      "1 Infra",
      "2 Conflict",
      "3 Markets",
      "Grading",
      "Briefings",
    ]);
    expect(landingCopy("en").nav.map((item) => item.id)).toEqual(ids);
    // 앞의 셋은 3모드 절 카드의 id와 같고, 나머지 절은 LandingContent에 실제로 있다
    expect(ko.modes.items.map((mode) => mode.id)).toEqual(ids.slice(0, 3));
    const content = readFileSync(new URL("./LandingContent.tsx", import.meta.url), "utf8");
    expect(content).toContain('id="modes"');
    expect(content).toContain('id="verification"');
    expect(content).toContain('id="briefing"');
  });

  it("3모드는 1 인프라 · 2 분쟁 · 3 시장 세 칸이고, 숫자는 코드의 실제 수와 같다", async () => {
    const { OFFICIAL_LIVE_AUTO_CHANNELS } = await import("@/lib/traderLiveTv");
    const { SP500_CONSTITUENTS } = await import("@/lib/sp500");
    const { TRADER_WALL_MARKET_PANELS } = await import("@/lib/traderWall");
    const { CHOKEPOINTS } = await import("@/data/chokepoints");
    const { GLOBE_MODES } = await import("@/lib/globeModes");

    // 코드에서 직접 센 값 — 문구가 이 수와 어긋나면 실패한다
    expect(OFFICIAL_LIVE_AUTO_CHANNELS).toHaveLength(21);
    expect(SP500_CONSTITUENTS).toHaveLength(503);
    expect(CHOKEPOINTS).toHaveLength(8);
    expect(TRADER_WALL_MARKET_PANELS.map((panel) => panel.rows.length)).toEqual([19, 6, 9]);
    expect([
      GLOBE_MODES.observe.hotkey,
      GLOBE_MODES.tactical.hotkey,
      GLOBE_MODES.trader.hotkey,
    ]).toEqual(["1", "2", "3"]);
    expect([
      GLOBE_MODES.observe.labelKo,
      GLOBE_MODES.tactical.labelKo,
      GLOBE_MODES.trader.labelKo,
    ]).toEqual(["인프라", "분쟁", "시장"]);
    expect([
      GLOBE_MODES.observe.labelEn,
      GLOBE_MODES.tactical.labelEn,
      GLOBE_MODES.trader.labelEn,
    ]).toEqual(["Infra", "Conflict", "Markets"]);

    for (const lang of ["ko", "en"] as const) {
      const copy = landingCopy(lang);
      expect(copy.modes.items.map((mode) => mode.key)).toEqual(["1", "2", "3"]);
      expect(copy.modes.items.map((mode) => mode.id)).toEqual([
        "mode-infra",
        "mode-conflict",
        "mode-markets",
      ]);
      for (const mode of copy.modes.items) {
        expect(mode.label.trim().length).toBeGreaterThan(0);
        expect(mode.body.trim().length).toBeGreaterThan(0);
        expect(mode.chips.length).toBeGreaterThanOrEqual(4);
      }
    }

    const ko = landingCopy("ko");
    expect(ko.hero.body).toContain(`공식 LIVE ${OFFICIAL_LIVE_AUTO_CHANNELS.length}곳`);
    expect(ko.hero.body).toContain(`S&P 500 ${SP500_CONSTITUENTS.length}종목`);
    const markets = ko.modes.items.find((mode) => mode.key === "3")!;
    expect(markets.body).toContain(`선물 ${TRADER_WALL_MARKET_PANELS[0]!.rows.length}`);
    expect(markets.body).toContain(`변동성 ${TRADER_WALL_MARKET_PANELS[1]!.rows.length}`);
    expect(markets.body).toContain(`중국주식 ${TRADER_WALL_MARKET_PANELS[2]!.rows.length}타일`);
    expect(markets.body).toContain(`S&P 500 ${SP500_CONSTITUENTS.length}종목`);
    expect(markets.body).toContain(`공식 LIVE 방송 ${OFFICIAL_LIVE_AUTO_CHANNELS.length}곳`);
    expect(ko.footer.summary.join(" ")).toContain(`공식 LIVE ${OFFICIAL_LIVE_AUTO_CHANNELS.length}곳`);
    // 유사투자자문업 선 — 시장 화면은 읽기 전용이라고 적는다
    expect(markets.body).toContain("매매를 권하지 않습니다");
    expect(ko.modes.body).toContain("매매를 권하지 않습니다");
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
