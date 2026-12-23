import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import {
  MOBILE_INTRO_DISMISSED_KEY,
  MOBILE_INTRO_TEXT,
  dismissMobileIntro,
  isMobileIntroDismissed,
} from "@/lib/mobileApp/firstVisitIntro";
import {
  MobileFirstVisitIntro,
  MobileFirstVisitIntroView,
} from "@/components/mobile/MobileFirstVisitIntro";

/** localStorage 대신 — 읽지 못하는 저장소(사이버 모드 등)도 흉내 낸다 */
function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    dump: () => new Map(map),
  };
}

const brokenStorage = {
  getItem: (): string | null => {
    throw new Error("blocked");
  },
  setItem: (): void => {
    throw new Error("blocked");
  },
};

describe("모바일 첫 방문 소개 — 닫기 저장(localStorage)", () => {
  it("처음에는 닫힌 적이 없다", () => {
    const storage = memoryStorage();
    expect(isMobileIntroDismissed(storage)).toBe(false);
  });

  it("닫기를 누르면 이 기기에 기록되어 다시는 안 뜬다", () => {
    const storage = memoryStorage();
    dismissMobileIntro(storage);
    expect(storage.getItem(MOBILE_INTRO_DISMISSED_KEY)).toBe("1");
    expect(isMobileIntroDismissed(storage)).toBe(true);
  });

  it("저장소를 못 읽거나 못 써도 터지지 않는다", () => {
    expect(isMobileIntroDismissed(brokenStorage)).toBe(false);
    expect(isMobileIntroDismissed(null)).toBe(false);
    expect(() => dismissMobileIntro(brokenStorage)).not.toThrow();
    expect(() => dismissMobileIntro(null)).not.toThrow();
  });
});

describe("MobileFirstVisitIntro", () => {
  it("한국어 1~2줄 소개 — 무엇인지 한 줄로 알리고 닫기(×)가 있다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileFirstVisitIntroView, { en: false, onDismiss: () => {} }),
    );
    expect(html).toContain("data-mobile-first-visit-intro");
    expect(html).toContain('role="note"');
    expect(html).toContain("지정학 × 예측시장 팩트 터미널");
    expect(html).toContain("1차 원문·실물 신호로 검증");
    expect(html).toContain("data-mobile-first-visit-intro-close");
    expect(html).toContain('aria-label="소개 닫기"');
    expect(html).toContain("×");
    // 44px 터치 타깃 · 막는 모달이 아니다(dialog 없음)
    expect(html).toContain("tap-target");
    expect(html).not.toContain('role="dialog"');
  });

  it("영어 소개 — 한글이 섞이지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileFirstVisitIntroView, { en: true, onDismiss: () => {} }),
    );
    expect(html).toContain("Geopolitics × prediction-market fact terminal");
    expect(html).toContain('aria-label="Dismiss intro"');
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("서버 렌더에서는 비어 있다(마운트 뒤에만 localStorage를 읽는다)", () => {
    expect(renderToStaticMarkup(createElement(MobileFirstVisitIntro, { en: false }))).toBe("");
  });

  it("문구는 lib 상수 하나에서 온다 — 한국어·영어만", () => {
    expect(MOBILE_INTRO_TEXT.ko).toContain("지정학 × 예측시장 팩트 터미널");
    expect(MOBILE_INTRO_TEXT.en).not.toMatch(/[가-힣]/);
  });

  it("알림 탭 첫 화면 맨 위(워치리스트·시장 스트립보다 먼저)에 선다", () => {
    const src = readFileSync("src/components/MobileHomeView.tsx", "utf8");
    expect(src).toContain('import { MobileFirstVisitIntro } from "@/components/mobile/MobileFirstVisitIntro"');
    expect(src).toContain("<MobileFirstVisitIntro en={en} />");
    const alertsTab = src.indexOf("data-mobile-alerts-tab");
    const intro = src.indexOf("<MobileFirstVisitIntro en={en} />");
    const watchlist = src.indexOf("data-mobile-watchlist-host");
    const strip = src.indexOf("<MobileMarketStrip");
    expect(intro).toBeGreaterThan(alertsTab);
    expect(intro).toBeLessThan(watchlist);
    expect(intro).toBeLessThan(strip);
  });
});
