import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decideLandingCurtain } from "@/lib/landingCurtainPolicy";

const read = (rel: string) => readFileSync(rel, "utf8");

describe("PC·태블릿 `/` 첫 방문 — 새 360° 히어로가 옛 소개 막을 대신한다", () => {
  it("정책은 그대로다 — `/` 첫 방문·재방문은 랜딩을 띄우고 `?enter=1`은 바로 입장한다", () => {
    const base = { pathname: "/", hash: "", returningVisitor: false };
    expect(decideLandingCurtain({ ...base, search: "" })).toEqual({
      show: true,
      reason: "first-visit",
    });
    expect(decideLandingCurtain({ ...base, search: "", returningVisitor: true })).toEqual({
      show: true,
      reason: "returning",
    });
    expect(decideLandingCurtain({ ...base, search: "?enter=1" })).toEqual({
      show: false,
      reason: "direct-entry",
    });
    expect(decideLandingCurtain({ ...base, search: "", isMobile: true })).toEqual({
      show: false,
      reason: "mobile",
    });
  });

  it("부트 로더는 PC·태블릿에서 LandingCurtain 대신 LanguageGateOverlay를 띄우고, 옛 막은 어디에도 띄우지 않는다", () => {
    const boot = read("src/components/GlobeBootLoader.tsx");
    expect(boot).toContain("const useHero = decision.show && !isMobile;");
    expect(boot).toContain("curtainModeRef.current = false;");
    expect(boot).toContain("setHeroLanding(useHero);");
    expect(boot).toContain("{heroLandingUp ? <HeroLandingLayer lang={heroLang} onSelect={handleHeroSelect} /> : null}");
    expect(boot).toContain("<LanguageGateOverlay lang={lang} onSelect={onSelect} />");
    // 옛 소개 막은 2026-12-26부터 그리지 않는다
    expect(boot).not.toContain("<LandingCurtain");
    // 새 히어로가 떠 있는 동안 옛 소개 막과 같은 표시를 세워 속보·사운드를 막는다
    expect(boot).toContain("setLandingCurtainActive(true);");
    expect(boot).toContain("introCurtainActive={heroLandingUp || (showLoadingOverlay && curtainMode !== false)}");
  });

  it("새 히어로 언어 선택은 예전 소개 막 입장과 같은 경로로 언어를 확정하고 랜딩을 닫는다", () => {
    const boot = read("src/components/GlobeBootLoader.tsx");
    expect(boot).toContain("const handleHeroSelect = useCallback((lang: LabelLanguage) => {");
    expect(boot).toContain("publishLandingLanguage(lang);");
    expect(boot).toContain("markLandingCurtainLifted();");
    expect(boot).toContain("markGlobeVisited();");
    expect(boot).toContain("setHeroLandingDone(true);");
    // 히어로가 떠 있는 동안에는 부팅 로딩 셰이더를 같이 돌리지 않는다
    expect(boot).toContain("{showLoadingOverlay && curtainMode === false && !heroLandingUp ? (");
  });

  it("옛 랜딩 주소 /landing 은 첫 화면으로 보내고, 사이트맵에도 싣지 않는다", () => {
    const config = read("next.config.mjs");
    expect(config).toContain('{ source: "/landing", destination: "/", permanent: false }');
    expect(read("src/app/sitemap.ts")).not.toContain('absoluteUrl("/landing")');
  });
});
