import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  AUTO_RELOAD_ENTER_KEY,
  GLOBE_VISITED_KEY,
  armAutoReloadEnter,
  consumeAutoReloadEnter,
  decideLandingCurtain,
  detectMobileScreen,
  hasAutoReloadEnter,
  hasDeepLinkHash,
  hasSharedLinkParams,
  isDeepLinkPath,
  isSharedDeepLink,
  landingCurtainDecision,
  markGlobeVisited,
  readGlobeVisited,
  resetAutoReloadEnterForTest,
  type LandingCurtainInput,
  type SessionStorageLike,
  type WebStorageLike,
} from "@/lib/landingCurtainPolicy";

const firstVisit = (overrides: Partial<LandingCurtainInput> = {}): LandingCurtainInput => ({
  pathname: "/",
  search: "",
  hash: "",
  returningVisitor: false,
  ...overrides,
});

/** localStorage 대역 — Map 하나. */
function fakeStorage(initial: Record<string, string> = {}): WebStorageLike & { dump: () => Record<string, string> } {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    dump: () => Object.fromEntries(map),
  };
}

describe("landingCurtainPolicy — 첫 방문", () => {
  it("평범한 `/` 첫 방문에는 랜딩 막을 띄운다", () => {
    const decision = decideLandingCurtain(firstVisit());
    expect(decision).toEqual({ show: true, reason: "first-visit" });
  });

  it("쿼리·해시가 비어 있으면 딥링크가 아니다", () => {
    expect(hasSharedLinkParams("")).toBe(false);
    expect(hasSharedLinkParams("?")).toBe(false);
    expect(hasDeepLinkHash("")).toBe(false);
    expect(hasDeepLinkHash("#")).toBe(false);
    expect(hasDeepLinkHash("#top")).toBe(false);
  });
});

describe("landingCurtainPolicy — 재방문자", () => {
  it("재접속해도(지구본에 들어가 본 브라우저여도) 랜딩 막을 띄운다", () => {
    expect(decideLandingCurtain(firstVisit({ returningVisitor: true }))).toEqual({
      show: true,
      reason: "returning",
    });
  });

  it("재방문 표시는 저장소에 '1'로 남고, 없으면 첫 방문이다", () => {
    const storage = fakeStorage();
    expect(readGlobeVisited(storage)).toBe(false);
    markGlobeVisited(storage);
    expect(storage.dump()[GLOBE_VISITED_KEY]).toBe("1");
    expect(readGlobeVisited(storage)).toBe(true);
  });

  it("저장소가 없거나 막혀 있으면 첫 방문으로 본다 (throw 없음)", () => {
    expect(readGlobeVisited(null)).toBe(false);
    const broken: WebStorageLike = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readGlobeVisited(broken)).toBe(false);
    expect(() => markGlobeVisited(broken)).not.toThrow();
    expect(() => markGlobeVisited(null)).not.toThrow();
  });
});

describe("landingCurtainPolicy — 공유·딥링크", () => {
  it("장면 링크(?scene=1&mode=…&lat=…&lng=…)는 막을 건너뛴다", () => {
    const decision = decideLandingCurtain(
      firstVisit({ search: "?scene=1&mode=conflict&lat=12.61&lng=43.35&alt=1.2&layers=showWarZones" }),
    );
    expect(decision).toEqual({ show: false, reason: "shared-link" });
  });

  it.each(["event", "case", "strike", "lat", "lng", "alt", "layers", "asOf", "mode", "scene"])(
    "`?%s=` 파라미터 하나만 있어도 공유 링크로 본다",
    (key) => {
      expect(hasSharedLinkParams(`?${key}=1`)).toBe(true);
      expect(decideLandingCurtain(firstVisit({ search: `?${key}=1` })).reason).toBe("shared-link");
    },
  );

  it("관계없는 파라미터는 공유 링크가 아니다", () => {
    expect(hasSharedLinkParams("?utm_source=kakao&ref=friend")).toBe(false);
    expect(decideLandingCurtain(firstVisit({ search: "?utm_source=kakao" }))).toEqual({
      show: true,
      reason: "first-visit",
    });
  });

  it("해시 이동(#case-…)은 딥링크로 본다", () => {
    expect(hasDeepLinkHash("#case-hormuz-2026")).toBe(true);
    expect(decideLandingCurtain(firstVisit({ hash: "#case-hormuz-2026" }))).toEqual({
      show: false,
      reason: "shared-link",
    });
  });

  it("짧은 공유 경로 /e/… 도 딥링크다", () => {
    expect(isDeepLinkPath("/e/9f2c")).toBe(true);
    expect(isDeepLinkPath("/case/abc")).toBe(true);
    expect(isDeepLinkPath("/")).toBe(false);
    expect(decideLandingCurtain(firstVisit({ pathname: "/e/9f2c" }))).toEqual({
      show: false,
      reason: "shared-link",
    });
  });

  it("경로·쿼리·해시 중 하나만 걸려도 공유 링크다", () => {
    expect(isSharedDeepLink({ pathname: "/", search: "", hash: "#x" })).toBe(true);
    expect(isSharedDeepLink({ pathname: "/", search: "?event=a", hash: "" })).toBe(true);
    expect(isSharedDeepLink({ pathname: "/", search: "", hash: "" })).toBe(false);
  });

  it("재방문자라도 공유·딥링크로 들어오면 막을 건너뛴다", () => {
    expect(decideLandingCurtain(firstVisit({ search: "?event=abc123", returningVisitor: true }))).toEqual({
      show: false,
      reason: "shared-link",
    });
    expect(decideLandingCurtain(firstVisit({ pathname: "/e/9f2c", returningVisitor: true })).reason).toBe(
      "shared-link",
    );
  });
});

describe("landingCurtainPolicy — 지구본 버튼으로 돌아온 경우", () => {
  it("보조 페이지의 지구본 버튼(?enter=1)은 소개 막을 건너뛰고 지도를 바로 연다", () => {
    expect(decideLandingCurtain(firstVisit({ search: "?enter=1" }))).toEqual({
      show: false,
      reason: "direct-entry",
    });
  });

  it("재방문자·다른 쿼리가 섮여도 들어오겠다는 표식이 있으면 막을 세우지 않는다", () => {
    expect(decideLandingCurtain(firstVisit({ search: "?enter=1", returningVisitor: true })).reason).toBe(
      "direct-entry",
    );
    expect(decideLandingCurtain(firstVisit({ search: "?enter=1&utm_source=kakao" })).reason).toBe(
      "direct-entry",
    );
  });

  it("다시 소개를 보고 싶으면 ?landing=1 이 이긴다", () => {
    expect(decideLandingCurtain(firstVisit({ search: "?enter=1&landing=1" }))).toEqual({
      show: true,
      reason: "forced",
    });
  });

  it("표식 없는 / 는 예전처럼 소개부터 보여 준다", () => {
    expect(decideLandingCurtain(firstVisit({ search: "?enter=0" })).reason).toBe("first-visit");
    expect(decideLandingCurtain(firstVisit({ search: "?enter=true" })).reason).toBe("first-visit");
  });
});

describe("landingCurtainPolicy — 스위치와 /landing", () => {
  it("?landing=0 은 개발·점검용으로 막을 끈다", () => {
    expect(decideLandingCurtain(firstVisit({ search: "?landing=0" }))).toEqual({
      show: false,
      reason: "landing-off",
    });
  });

  it("?landing=1 은 재방문·딥링크보다 우선해 막을 다시 띄운다", () => {
    expect(decideLandingCurtain(firstVisit({ search: "?landing=1", returningVisitor: true }))).toEqual({
      show: true,
      reason: "forced",
    });
    expect(decideLandingCurtain(firstVisit({ search: "?landing=1&scene=1&lat=1&lng=2" })).reason).toBe(
      "forced",
    );
  });

  it("/landing 독립 랜딩은 이 정책이 건드리지 않는다", () => {
    expect(decideLandingCurtain(firstVisit({ pathname: "/landing" }))).toEqual({
      show: false,
      reason: "landing-page",
    });
    // 쿼리·해시·재방문 여부와 무관하게 그대로 랜딩이다.
    expect(decideLandingCurtain(firstVisit({ pathname: "/landing", search: "?scene=1" })).reason).toBe(
      "landing-page",
    );
    expect(
      decideLandingCurtain(firstVisit({ pathname: "/landing", hash: "#faq", returningVisitor: true })).reason,
    ).toBe("landing-page");
  });
});

describe("landingCurtainPolicy — 모바일", () => {
  it("폰·폭 768px 미만에서 평범한 `/`로 오면 막 없이 앱 화면으로 들어간다", () => {
    expect(decideLandingCurtain(firstVisit({ isMobile: true }))).toEqual({
      show: false,
      reason: "mobile",
    });
  });

  it("모바일이라도 재방문 표시·쿼리와 무관하게 막을 세우지 않는다", () => {
    expect(decideLandingCurtain(firstVisit({ isMobile: true, returningVisitor: true })).reason).toBe("mobile");
    expect(decideLandingCurtain(firstVisit({ isMobile: true, search: "?utm_source=kakao" })).reason).toBe(
      "mobile",
    );
    expect(decideLandingCurtain(firstVisit({ isMobile: true, hash: "#top" })).reason).toBe("mobile");
  });

  it("데스크톱은 예전 그대로 막을 띄운다 — isMobile을 안 넘기면 폰이 아니다", () => {
    expect(decideLandingCurtain(firstVisit({ isMobile: false })).reason).toBe("first-visit");
    expect(decideLandingCurtain(firstVisit()).reason).toBe("first-visit");
  });

  it("공유·딥링크·지구본 버튼·?landing=0 은 모바일에서도 자기 이유를 남긴다", () => {
    expect(decideLandingCurtain(firstVisit({ isMobile: true, search: "?enter=1" })).reason).toBe(
      "direct-entry",
    );
    expect(decideLandingCurtain(firstVisit({ isMobile: true, search: "?scene=1&lat=1&lng=2" })).reason).toBe(
      "shared-link",
    );
    expect(decideLandingCurtain(firstVisit({ isMobile: true, search: "?landing=0" })).reason).toBe(
      "landing-off",
    );
    expect(decideLandingCurtain(firstVisit({ isMobile: true, pathname: "/landing" })).reason).toBe(
      "landing-page",
    );
  });

  it("?landing=1 은 모바일에서도 이긴다 — 소개를 다시 열고 싶을 때의 문은 남긴다", () => {
    expect(decideLandingCurtain(firstVisit({ isMobile: true, search: "?landing=1" }))).toEqual({
      show: true,
      reason: "forced",
    });
  });
});

describe("landingCurtainPolicy — 모바일 판정과 화면 연결", () => {
  it("SSR에서는 모바일로 보지 않는다 (window가 없다)", () => {
    expect(detectMobileScreen()).toBe(false);
  });

  it("GlobeBootLoader가 마운트 시 모바일 여부를 판정해 결정 함수에 넘긴다", () => {
    const boot = readFileSync("src/components/GlobeBootLoader.tsx", "utf8");
    expect(boot).toContain("detectMobileScreen");
    expect(boot).toContain("landingCurtainDecision({ isMobile })");
  });

  it("폰 판정은 isPhoneUi\u00b7모바일 폭(768px 미만) 두 기준을 함께 본다", () => {
    const policy = readFileSync("src/lib/landingCurtainPolicy.ts", "utf8");
    expect(policy).toContain("isPhoneDevice");
    expect(policy).toContain("MOBILE_FEED_QUERY");
  });
});

describe("landingCurtainPolicy — SSR·hydration 안전", () => {
  it("window가 없는 곳(SSR·node)에서는 막을 그리지 않고 던지지 않는다", () => {
    expect(typeof window).toBe("undefined");
    expect(() => landingCurtainDecision()).not.toThrow();
    expect(landingCurtainDecision()).toEqual({ show: false, reason: "first-visit" });
  });

  it("순수 판정은 window·localStorage를 읽지 않는다", () => {
    // node 환경에서 window가 없는데도 결정이 나온다 = DOM 접근 없음
    expect(decideLandingCurtain(firstVisit())).toEqual({ show: true, reason: "first-visit" });
    expect(readGlobeVisited()).toBe(false);
  });

  it("기형 쿼리 문자열에도 던지지 않는다", () => {
    expect(() => decideLandingCurtain(firstVisit({ search: "????&&==&%zz" }))).not.toThrow();
  });
});

/** sessionStorage 대역 — getItem/setItem/removeItem. */
function fakeSession(initial: Record<string, string> = {}): SessionStorageLike & { dump: () => Record<string, string> } {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map),
  };
}

afterEach(() => {
  resetAutoReloadEnterForTest();
});

describe("landingCurtainPolicy — 세션 중 자동 리로드 복귀", () => {
  it("자동 리로드로 돌아온 페이지는 랜딩을 다시 세우지 않는다", () => {
    expect(decideLandingCurtain(firstVisit({ autoReloadReturn: true }))).toEqual({
      show: false,
      reason: "auto-reload-return",
    });
    expect(decideLandingCurtain(firstVisit({ autoReloadReturn: true, returningVisitor: true })).reason).toBe(
      "auto-reload-return",
    );
  });

  it("?landing=1 강제 다시 보기와 ?landing=0 점검 스위치는 기존 정책이 이긴다", () => {
    expect(decideLandingCurtain(firstVisit({ autoReloadReturn: true, search: "?landing=1" }))).toEqual({
      show: true,
      reason: "forced",
    });
    expect(decideLandingCurtain(firstVisit({ autoReloadReturn: true, search: "?landing=0" }))).toEqual({
      show: false,
      reason: "landing-off",
    });
  });

  it("표식을 세우면 한 번 소비되고, 그 다음 판단은 다시 랜딩을 세운다", () => {
    const session = fakeSession();
    expect(hasAutoReloadEnter(session)).toBe(false);
    armAutoReloadEnter(session);
    expect(session.dump()[AUTO_RELOAD_ENTER_KEY]).toBe("1");
    expect(hasAutoReloadEnter(session)).toBe(true);
    expect(consumeAutoReloadEnter(session, 1_000)).toBe(true);
    // 단회성 — 저장소에서 지워졌고, 시간이 지난 뒤의 판단은 false
    expect(session.dump()[AUTO_RELOAD_ENTER_KEY]).toBeUndefined();
    resetAutoReloadEnterForTest();
    expect(consumeAutoReloadEnter(session, 5_000)).toBe(false);
  });

  it("같은 페이지 로드에서 곧바로 다시 물어도(StrictMode 효과 두 번) 계속 true다", () => {
    const session = fakeSession({ [AUTO_RELOAD_ENTER_KEY]: "1" });
    expect(consumeAutoReloadEnter(session, 1_000)).toBe(true);
    expect(consumeAutoReloadEnter(session, 1_500)).toBe(true);
  });

  it("저장소가 없거나 막혀 있으면 표식을 세우지도, 읽지도 못한다 (throw 없음)", () => {
    expect(hasAutoReloadEnter(null)).toBe(false);
    expect(consumeAutoReloadEnter(null, 1_000)).toBe(false);
    expect(() => armAutoReloadEnter(null)).not.toThrow();
    const broken: SessionStorageLike = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => armAutoReloadEnter(broken)).not.toThrow();
    expect(hasAutoReloadEnter(broken)).toBe(false);
    expect(consumeAutoReloadEnter(broken, 1_000)).toBe(false);
  });
});
