import { describe, expect, it } from "vitest";
import {
  initialDeskInboxOpen,
  isDirectEntrySearch,
  rightMetricsAlwaysOpen,
  showGlobeFirstSignalHero,
  showMobileFirstSignalHero,
} from "@/lib/firstScreenLayout";

/**
 * 첫 화면(3초) 레이아웃 기본값.
 * - 넓은 데스크톱: 속보 수신함·우측 지표를 처음부터 펼친다(기존 동작 유지 — e2e ④가 이 모양을 본다)
 * - 좁은 화면(폰·컴팩트·태블릿·폭 768px 미만): 접어 두고 기존 버튼으로 연다
 */
const DESKTOP = {
  isPhoneUi: false,
  isCompactUi: false,
  isTabletUi: false,
  isMobileFeedViewport: false,
};

describe("initialDeskInboxOpen — 처음부터 속보 데스크를 펼치나", () => {
  it("넓은 데스크톱에서는 처음부터 펼친다", () => {
    expect(initialDeskInboxOpen(DESKTOP)).toBe(true);
  });

  it("폰에서는 닫고 시작한다 — 앱 첫 화면(사건 탭)이 먼저다", () => {
    expect(initialDeskInboxOpen({ ...DESKTOP, isPhoneUi: true })).toBe(false);
  });

  it("컴팩트(좁은 창·거친 포인터 태블릿)에서는 닫고 시작한다", () => {
    expect(initialDeskInboxOpen({ ...DESKTOP, isCompactUi: true })).toBe(false);
  });

  it("태블릿 가로(1024~1366 거친 포인터)에서도 닫고 시작한다", () => {
    expect(initialDeskInboxOpen({ ...DESKTOP, isTabletUi: true })).toBe(false);
  });

  it("768px 미만(사건 카드 피드가 지구본을 덮는 화면)에서는 닫고 시작한다", () => {
    // 폰 UA가 아닌 좁은 데스크톱 창 — 예전에는 데스크가 화면을 전체로 덮었다
    expect(initialDeskInboxOpen({ ...DESKTOP, isMobileFeedViewport: true })).toBe(false);
  });

  it("넓은 데스크톱이라도 `?enter=1` 바로 진입은 닫고 시작한다 — 첫 화면은 지구본과 히어로다", () => {
    expect(initialDeskInboxOpen({ ...DESKTOP, directEntry: true })).toBe(false);
    expect(initialDeskInboxOpen({ ...DESKTOP, directEntry: false })).toBe(true);
  });

  it("관측창(관측 모드 + 인텔 다크) 우측은 토글 범례 자리 — 뉴스 속보창은 닫고 시작한다", () => {
    expect(initialDeskInboxOpen({ ...DESKTOP, observeView: true })).toBe(false);
    expect(initialDeskInboxOpen({ ...DESKTOP, observeView: false })).toBe(true);
  });
});

describe("isDirectEntrySearch — `?enter=1` 표식", () => {
  it("enter=1이 있을 때만 참이다", () => {
    expect(isDirectEntrySearch("?enter=1")).toBe(true);
    expect(isDirectEntrySearch("?enter=1&market=m1")).toBe(true);
    expect(isDirectEntrySearch("?landing=0")).toBe(false);
    expect(isDirectEntrySearch("?enter=0")).toBe(false);
    expect(isDirectEntrySearch("?enter=true")).toBe(false);
    expect(isDirectEntrySearch("")).toBe(false);
  });
});

describe("rightMetricsAlwaysOpen — 우측 지표 서랍을 상시 펼치나", () => {
  it("순수 데스크톱에서는 펼친다", () => {
    expect(rightMetricsAlwaysOpen({ isCompactUi: false, isTabletUi: false })).toBe(true);
  });

  it("태블릿·컴팩트에서는 접힌 손잡이로 둔다", () => {
    expect(rightMetricsAlwaysOpen({ isCompactUi: false, isTabletUi: true })).toBe(false);
    expect(rightMetricsAlwaysOpen({ isCompactUi: true, isTabletUi: false })).toBe(false);
  });
});

describe("showGlobeFirstSignalHero — 지구본 위 히어로를 올리나", () => {
  const base = {
    entryGate: null,
    showModePicker: false,
    intelSheetOpen: false,
    showLeftPanel: false,
    landingCurtainActive: false,
    isPhoneUi: false,
    isMobileFeedViewport: false,
  };

  it("게이트가 걷힌 데스크톱·태블릿 지구본에서는 올린다", () => {
    expect(showGlobeFirstSignalHero(base)).toBe(true);
  });

  it.each([
    ["랜딩 막이 떠 있는 동안", { landingCurtainActive: true }],
    ["진입 게이트(언어·목적)가 뜬 동안", { entryGate: "welcome" }],
    ["모드 선택 창이 뜬 동안", { showModePicker: true }],
    ["인텔 시트가 열린 동안", { intelSheetOpen: true }],
    ["왼쪽 패널이 열린 동안", { showLeftPanel: true }],
    ["폰(앱 화면)에서", { isPhoneUi: true }],
    ["768px 미만 사건 카드 피드 화면에서", { isMobileFeedViewport: true }],
  ])("%s에는 올리지 않는다", (_label, patch) => {
    expect(showGlobeFirstSignalHero({ ...base, ...patch })).toBe(false);
  });
});

describe("showMobileFirstSignalHero — 폰 사건 탭 맨 위 히어로", () => {
  it("폰의 사건 탭에서만 올린다", () => {
    expect(showMobileFirstSignalHero({ isPhoneUi: true, tab: "events" })).toBe(true);
    expect(showMobileFirstSignalHero({ isPhoneUi: true, tab: "map" })).toBe(false);
    expect(showMobileFirstSignalHero({ isPhoneUi: true, tab: "more" })).toBe(false);
    expect(showMobileFirstSignalHero({ isPhoneUi: false, tab: "events" })).toBe(false);
  });
});
