import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ExitLinks } from "@/components/nav/ExitLinks";
import { NAV_EXIT_LINKS, exitLabel, type NavExitScreen } from "@/lib/navExits";

/**
 * 화면 사이 출구(동선) 회귀 가드.
 *
 * 2026-12-08 이전에는 /korea 에서 나가는 링크가 없었고, 지구본에는 한국 시사점·소개 출구가 없었고,
 * 랜딩의 한국 링크는 `hidden md:inline` 이라 폰에서 보이지 않았다. 세 화면이 서로를 잊지 않게 한다.
 */
const SCREENS = ["globe", "korea", "landing"] as const satisfies readonly NavExitScreen[];

/** 보조 페이지 — 2026-12-08에 출구(한국 시사점·소개)를 붙인 다섯 화면 */
const DOC_SCREENS: NavExitScreen[] = ["strikes", "missile", "chokepoints", "chokepoint", "investigate"];
const ALL_SCREENS: NavExitScreen[] = [...SCREENS, ...DOC_SCREENS];

const screenSource = {
  globe: readFileSync("src/components/globe/DashboardTopChrome.tsx", "utf8"),
  korea: readFileSync("src/components/korea/KoreaBrief.tsx", "utf8"),
  landing: readFileSync("src/components/landing/LandingContent.tsx", "utf8"),
};

/** 보조 페이지 파일과, 그 화면에 원래 있던 지구본(또는 상위 목록) 링크 */
const docScreenSource: Record<string, { file: string; keeps: RegExp }> = {
  strikes: { file: "src/components/strikes/StrikesChrome.tsx", keeps: /href="\/"[^>]*>\s*\{pick\(lang, "지구본", "Globe"\)\}/ },
  missile: { file: "src/components/missile/MissileTracker.tsx", keeps: /href="\/"[^>]*>← 세계 지도/ },
  chokepoints: { file: "src/app/chokepoints/page.tsx", keeps: /href="\/"[^>]*>\s*Globe\s*</ },
  chokepoint: { file: "src/app/chokepoints/[slug]/page.tsx", keeps: /href="\/chokepoints"/ },
  investigate: { file: "src/app/investigate/InvestigateChrome.tsx", keeps: /href="\/"[^>]*>\s*\{BRAND_NAME\[lang\]\}/ },
};

const readDocScreen = (screen: string) => readFileSync(docScreenSource[screen].file, "utf8");

const hrefsOf = (screen: NavExitScreen) => NAV_EXIT_LINKS[screen].map((l) => l.href);

describe("navExits — 화면별 출구 목록", () => {
  it("지구본에서는 한국 시사점(/korea)과 소개(/landing)로 나간다", () => {
    expect(hrefsOf("globe")).toEqual(["/korea", "/landing"]);
  });

  it("한국 시사점 브리핑에서는 지구본(/)과 소개(/landing)로 나간다", () => {
    expect(hrefsOf("korea")).toEqual(["/", "/landing"]);
  });

  it("랜딩에서는 한국 시사점(/korea)으로 간다 — 지구본은 '지구본 열기' 버튼이 맡는다", () => {
    expect(hrefsOf("landing")).toContain("/korea");
    expect(screenSource.landing).toContain('renderEnter("nav")');
  });

  it("같은 화면 안에서 같은 목적지를 두 번 그리지 않는다", () => {
    for (const screen of ALL_SCREENS) {
      const hrefs = hrefsOf(screen);
      expect(new Set(hrefs).size).toBe(hrefs.length);
    }
  });

  it("모든 출구에 한국어·영어 이름이 채워져 있다", () => {
    for (const screen of ALL_SCREENS) {
      for (const link of NAV_EXIT_LINKS[screen]) {
        expect(link.href.startsWith("/")).toBe(true);
        expect(exitLabel(link, "ko").trim().length).toBeGreaterThan(0);
        expect(exitLabel(link, "en").trim().length).toBeGreaterThan(0);
        // 영어 사용자에게 한글이 새지 않는다
        expect(exitLabel(link, "en")).not.toMatch(/[가-힣]/);
      }
    }
  });
});

describe("ExitLinks — 실제로 링크로 그려진다", () => {
  it("한국 시사점 브리핑: 지구본 행은 뒤로 가기 화살표를 aria-hidden으로 두고 링크 두 개를 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(ExitLinks, { screen: "korea", lang: "ko", linkClassName: "exit" }),
    );
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/landing"');
    expect(html).toContain('data-nav-exit="globe"');
    expect(html).toContain('data-nav-exit="landing"');
    expect(html).toContain("지구본");
    expect(html).toContain("소개 · 구독");
    expect(html).toContain('aria-hidden="true"');
  });

  it("지구본: 영어 설정이면 Korea brief / About 이다", () => {
    const html = renderToStaticMarkup(
      createElement(ExitLinks, { screen: "globe", lang: "en", linkClassName: "strip" }),
    );
    expect(html).toContain('href="/korea"');
    expect(html).toContain('href="/landing"');
    expect(html).toContain("Korea brief");
    expect(html).toContain("About");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("랜딩: 폰 폭에서도 한국 시사점 링크를 숨기는 클래스가 없다", () => {
    const html = renderToStaticMarkup(
      createElement(ExitLinks, { screen: "landing", lang: "ko", linkClassName: "nav-link" }),
    );
    expect(html).toContain('href="/korea"');
    expect(html).toContain("한국 시사점");
    expect(html).not.toContain("hidden");
  });
});

describe("세 화면이 같은 출구 부품을 쓴다", () => {
  it.each(SCREENS)("%s 화면이 ExitLinks 를 그린다", (screen) => {
    expect(screenSource[screen]).toContain(`screen="${screen}"`);
    expect(screenSource[screen]).toContain("ExitLinks");
  });

  it("랜딩 상단의 한국 링크는 더 이상 md 이상에서만 보이지 않는다", () => {
    expect(screenSource.landing).not.toMatch(/hidden[^"]*md:inline[^"]*">\{?copy\.navKorea/);
    expect(screenSource.landing).not.toContain('href="/korea" className="hidden');
  });
});

describe("보조 페이지도 한국 시사점·소개로 나간다", () => {
  it.each(DOC_SCREENS)("%s 화면은 /korea 와 /landing 으로 나간다", (screen: NavExitScreen) => {
    expect(hrefsOf(screen)).toEqual(["/korea", "/landing"]);
  });

  it.each(DOC_SCREENS)("%s 화면이 같은 출구 부품을 그리고, 원래 있던 위로 가는 링크를 지운다", (screen: NavExitScreen) => {
    const src = readDocScreen(screen);
    expect(src).toContain("ExitLinks");
    expect(src).toContain(`screen="${screen}"`);
    expect(src).toMatch(docScreenSource[screen].keeps);
  });

  it("초크포인트 화면(영어 문서)은 영어 이름으로 그리고 한글이 새지 않는다", () => {
    for (const screen of ["chokepoints", "chokepoint"] as NavExitScreen[]) {
      const html = renderToStaticMarkup(
        createElement(ExitLinks, { screen, lang: "en", linkClassName: "exit" }),
      );
      expect(html).toContain('href="/korea"');
      expect(html).toContain("Korea brief");
      expect(html).toContain("About");
      expect(html).not.toMatch(/[가-힣]/);
    }
  });

  it("피격 확인 화면은 한국어 설정에서 한국 시사점·소개를 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(ExitLinks, { screen: "strikes", lang: "ko", linkClassName: "exit" }),
    );
    expect(html).toContain('href="/korea"');
    expect(html).toContain('href="/landing"');
    expect(html).toContain("한국 시사점");
    expect(html).toContain("소개");
    expect(html).toContain('data-nav-exit-from="strikes"');
  });
});
