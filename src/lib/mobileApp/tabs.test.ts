import { describe, expect, it } from "vitest";
import {
  MOBILE_APP_TABS,
  MOBILE_EXIT_LINK,
  MOBILE_MORE_LINKS,
  isMobileAppTab,
  mobileAppEmptyText,
  mobileAppTabHint,
  mobileAppTabLabel,
  mobileAppTabTitle,
  mobileMoreLinkLabel,
  mobileMoreLinkNote,
} from "@/lib/mobileApp/tabs";

describe("모바일 앱 탭", () => {
  it("탭은 사건 · 지도 · 내 나라 · 더보기 네 칸이고 순서가 고정이다", () => {
    expect([...MOBILE_APP_TABS]).toEqual(["events", "map", "country", "more"]);
  });

  it("이름이 비어 있지 않고 한국어·영어가 서로 다르다", () => {
    for (const tab of MOBILE_APP_TABS) {
      const ko = mobileAppTabLabel(tab, false);
      const en = mobileAppTabLabel(tab, true);
      expect(ko.trim().length).toBeGreaterThan(0);
      expect(en.trim().length).toBeGreaterThan(0);
      expect(ko).not.toBe(en);
      expect(mobileAppTabTitle(tab, false).trim().length).toBeGreaterThan(0);
      expect(mobileAppTabHint(tab, false).trim().length).toBeGreaterThan(0);
    }
  });

  it("탭 이름이 아닌 값은 걸러 낸다", () => {
    expect(isMobileAppTab("events")).toBe(true);
    expect(isMobileAppTab("more")).toBe(true);
    expect(isMobileAppTab("markets")).toBe(false);
    expect(isMobileAppTab("")).toBe(false);
  });

  it("이름표에 엠대시를 쓰지 않는다", () => {
    for (const tab of MOBILE_APP_TABS) {
      for (const en of [false, true]) {
        expect(mobileAppTabLabel(tab, en)).not.toContain("—");
        expect(mobileAppTabTitle(tab, en)).not.toContain("—");
        expect(mobileAppTabHint(tab, en)).not.toContain("—");
      }
    }
  });
});

describe("더보기 바로가기", () => {
  it("해협 · 타격 · 미사일 · 기사 확인 네 개다", () => {
    expect(MOBILE_MORE_LINKS.map((l) => l.id)).toEqual([
      "chokepoints",
      "strikes",
      "missile",
      "investigate",
    ]);
  });

  it("주소는 사이트 안 경로이고 서로 겹치지 않는다", () => {
    const hrefs = MOBILE_MORE_LINKS.map((l) => l.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const href of hrefs) {
      expect(href.startsWith("/")).toBe(true);
      expect(href.includes(" ")).toBe(false);
    }
  });

  it("이름과 설명이 한국어·영어 모두 채워져 있다", () => {
    for (const link of MOBILE_MORE_LINKS) {
      expect(mobileMoreLinkLabel(link, false).trim().length).toBeGreaterThan(0);
      expect(mobileMoreLinkLabel(link, true).trim().length).toBeGreaterThan(0);
      expect(mobileMoreLinkNote(link, false).trim().length).toBeGreaterThan(0);
      expect(mobileMoreLinkNote(link, true).trim().length).toBeGreaterThan(0);
    }
  });
});

describe("앱 밖으로 나가는 문", () => {
  it("랜딩으로 가고 이름은 지구본과 같은 「나가기」다", () => {
    expect(MOBILE_EXIT_LINK.href).toBe("/landing");
    expect(mobileMoreLinkLabel(MOBILE_EXIT_LINK, false)).toBe("나가기");
    expect(mobileMoreLinkLabel(MOBILE_EXIT_LINK, true)).toBe("Exit");
    expect(mobileMoreLinkNote(MOBILE_EXIT_LINK, false)).toContain("나갑니다");
  });

  it("다른 화면 바로가기와 같은 목적지를 두 번 그리지 않는다", () => {
    expect(MOBILE_MORE_LINKS.map((l) => l.href)).not.toContain(MOBILE_EXIT_LINK.href);
  });
});

describe("빈 칸 안내", () => {
  it("지도 칸은 좌표가 없다고 말하고 사건 칸으로 돌려보낸다", () => {
    const ko = mobileAppEmptyText("map", false);
    expect(ko.title).toContain("지도");
    expect(ko.note).toContain("사건");
  });

  it("사건 칸 안내는 두 언어 모두 있다", () => {
    expect(mobileAppEmptyText("events", false).note.length).toBeGreaterThan(0);
    expect(mobileAppEmptyText("events", true).note.length).toBeGreaterThan(0);
  });
});
