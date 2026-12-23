import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { isIosSafari, shouldShowIosHomeGuide } from "@/lib/mobileApp/iosHomeGuide";
import { MobileIosHomeGuide, MobileIosHomeGuideView } from "@/components/mobile/MobileIosHomeGuide";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
const MAC_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
const IPHONE_CRIOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/128.0.6613.98 Mobile/15E148 Safari/604.1";
const IPHONE_FXIOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/130.0 Mobile/15E148 Safari/605.1.15";
const IPHONE_INSTAGRAM =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0 (iPhone15,2; iOS 18_0; ko_KR)";
const IPHONE_THREADS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Threads/350.0.0.0";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36";

describe("iOS Safari 판별", () => {
  it("iPhone Safari 와 iPad 데스크톱 UA Safari 를 iOS Safari 로 본다", () => {
    expect(isIosSafari(IPHONE_SAFARI)).toBe(true);
    expect(isIosSafari(IPAD_DESKTOP_SAFARI, 5)).toBe(true);
  });

  it("데스크톱 Mac Safari·Android Chrome 은 iOS Safari 가 아니다", () => {
    expect(isIosSafari(MAC_SAFARI, 0)).toBe(false);
    expect(isIosSafari(ANDROID_CHROME, 5)).toBe(false);
    expect(isIosSafari("")).toBe(false);
  });

  it("iOS Chrome·Firefox·인앱 브라우저는 Safari 로 보지 않는다", () => {
    expect(isIosSafari(IPHONE_CRIOS)).toBe(false);
    expect(isIosSafari(IPHONE_FXIOS)).toBe(false);
    expect(isIosSafari(IPHONE_INSTAGRAM)).toBe(false);
    expect(isIosSafari(IPHONE_THREADS)).toBe(false);
  });
});

describe("iOS 홈 화면 안내 노출 조건", () => {
  it("iOS Safari 이고 standalone 이 아니면 보인다", () => {
    expect(shouldShowIosHomeGuide({ userAgent: IPHONE_SAFARI })).toBe(true);
  });

  it("이미 standalone 이거나 스토어 앱 안이면 숨긴다", () => {
    expect(shouldShowIosHomeGuide({ userAgent: IPHONE_SAFARI, navigatorStandalone: true })).toBe(false);
    expect(shouldShowIosHomeGuide({ userAgent: IPHONE_SAFARI, displayModeStandalone: true })).toBe(false);
    expect(shouldShowIosHomeGuide({ userAgent: IPHONE_SAFARI, nativeApp: true })).toBe(false);
  });
});

describe("MobileIosHomeGuide", () => {
  it("한국어 1줄 안내 — 공유 → 홈 화면에 추가 → 전체화면·알림", () => {
    const html = renderToStaticMarkup(createElement(MobileIosHomeGuideView, { en: false }));
    expect(html).toContain("data-mobile-ios-home-guide");
    expect(html).toContain("role=\"note\"");
    expect(html).toContain("공유(□↑) → 홈 화면에 추가 · 전체화면 &amp; 알림");
  });

  it("영어 1줄 안내 — 한글이 섞이지 않는다", () => {
    const html = renderToStaticMarkup(createElement(MobileIosHomeGuideView, { en: true }));
    expect(html).toContain("Share(□↑) → Add to Home Screen · full-screen &amp; alerts");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("서버 렌더에서는 비어 있다(마운트 뒤에만 판별)", () => {
    expect(renderToStaticMarkup(createElement(MobileIosHomeGuide, { en: false }))).toBe("");
  });

  it("더보기 화면이 이 안내를 싣는다", () => {
    const src = readFileSync("src/components/mobile/MobileMoreTab.tsx", "utf8");
    expect(src).toContain('import { MobileIosHomeGuide } from "@/components/mobile/MobileIosHomeGuide"');
    expect(src).toContain("<MobileIosHomeGuide en={en} />");
  });
});
