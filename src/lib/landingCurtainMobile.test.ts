import { afterEach, describe, expect, it, vi } from "vitest";
import { detectMobileScreen, landingCurtainDecision } from "@/lib/landingCurtainPolicy";

/**
 * 모바일 판정 파일 테스트 — node 환경에는 DOM이 없으므로 window만 흉내 낸다.
 *
 * `detectMobileScreen()`은 두 신호를 함께 본다:
 *  1) 폰 기기(User-Agent)`isPhoneDevice`
 *  2) 폭 768px 미만 `MOBILE_FEED_QUERY` = "(max-width: 767px)"
 * 어느 하나만 보면 그 사이(넓은 폰·좁은 데스크톱 창)가 비어 소개 막이 다시 선다.
 */

type FakePhone = {
  userAgent: string;
  width: number;
  height: number;
  /** 거친 포인터(터치) + hover 없음 — 실제 폰 */
  coarse: boolean;
};

/** 그 기기에서 실제로 참이 될 미디어쿼리만 골라 답하는 matchMedia. */
function fakeMatchMedia({ width, height, coarse }: FakePhone) {
  return (query: string): MediaQueryList => {
    let matches = false;
    if (query.includes("max-width: 640px")) {
      matches = coarse && width <= 640;
    } else if (query.includes("max-height: 480px")) {
      matches = coarse && height <= 480;
    } else if (query === "(max-width: 767px)") {
      matches = width <= 767;
    }
    return {
      matches,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList;
  };
}

function installFakeWindow(phone: FakePhone, storage: Storage | null = null) {
  vi.stubGlobal("navigator", { userAgent: phone.userAgent });
  vi.stubGlobal("window", {
    location: { pathname: "/", search: "", hash: "" },
    localStorage: storage,
    matchMedia: fakeMatchMedia(phone),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("detectMobileScreen — 모바일 판정", () => {
  it("폰 UA(아이폰)면 폭과 무관하게 모바일이다 — 가로로 들면 폭이 768px을 넘는다", () => {
    installFakeWindow({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      width: 900,
      height: 430,
      coarse: true,
    });
    expect(detectMobileScreen()).toBe(true);
  });

  it("넓은 폰(폭 700px·터치)도 모바일이다 — 폰 게이트(640px)만 보면 새는 구간", () => {
    installFakeWindow({
      userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel)",
      width: 700,
      height: 900,
      coarse: true,
    });
    expect(detectMobileScreen()).toBe(true);
  });

  it("데스크톱 창을 768px 미만으로 줄여도 모바일 UI라 모바일이다", () => {
    installFakeWindow({
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      width: 700,
      height: 900,
      coarse: false,
    });
    expect(detectMobileScreen()).toBe(true);
  });

  it("넓은 데스크톱은 모바일이 아니다 — 768px 경계", () => {
    installFakeWindow({
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      width: 768,
      height: 900,
      coarse: false,
    });
    expect(detectMobileScreen()).toBe(false);
  });
});

describe("landingCurtainDecision — 모바일이면 소개 막을 건너뛴다", () => {
  it("폰에서 `/`로 오면 막 없이 앱 화면으로 간다 (localStorage가 막혀 있어도)", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    } as unknown as Storage;
    installFakeWindow(
      {
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
        width: 390,
        height: 844,
        coarse: true,
      },
      blocked,
    );
    expect(landingCurtainDecision()).toEqual({ show: false, reason: "mobile" });
  });

  it("넘겨받은 isMobile 판정을 그대로 쓴다 — 화면이 마운트 뒤에 넘긴 값", () => {
    installFakeWindow({
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      width: 1440,
      height: 900,
      coarse: false,
    });
    expect(landingCurtainDecision({ isMobile: true })).toEqual({ show: false, reason: "mobile" });
    expect(landingCurtainDecision({ isMobile: false })).toEqual({ show: true, reason: "first-visit" });
  });

  it("데스크톱은 그대로 소개부터 — 1440px 창에서는 막을 띄운다", () => {
    installFakeWindow({
      userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/120",
      width: 1440,
      height: 900,
      coarse: false,
    });
    expect(landingCurtainDecision()).toEqual({ show: true, reason: "first-visit" });
  });

  it("폰에서도 ?landing=1 은 이긴다 — 소개를 다시 보는 문", () => {
    installFakeWindow({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      width: 390,
      height: 844,
      coarse: true,
    });
    const win = globalThis.window as unknown as { location: { search: string } };
    win.location.search = "?landing=1";
    expect(landingCurtainDecision()).toEqual({ show: true, reason: "forced" });
  });
});
