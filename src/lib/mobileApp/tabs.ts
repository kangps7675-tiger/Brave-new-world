/**
 * 모바일 앱 탭 — 폰 화면 하단에 늘 붙어 있는 네 칸과 "더보기" 안의 목록.
 *
 * 화면(`components/mobile/MobileAppShell`)은 이 값만 보고 그린다. 탭 이름·순서·주소를
 * 여기 한 곳에서 정해 두면, 폰 화면을 고칠 때 문구와 순서가 두 군데로 갈라지지 않는다.
 */

import { LANDING_EXIT_LABEL } from "@/lib/navExits";

/** 사건 · 지도 · 내 나라 · 더보기 */
export type MobileAppTab = "events" | "map" | "country" | "more";

/** 하단 탭 순서 — 왼쪽부터 */
export const MOBILE_APP_TABS: readonly MobileAppTab[] = ["events", "map", "country", "more"];

/** 들어온 값이 탭 이름인가 */
export function isMobileAppTab(value: string): value is MobileAppTab {
  return (MOBILE_APP_TABS as readonly string[]).includes(value);
}

/** 하단 탭에 적히는 짧은 이름 */
export function mobileAppTabLabel(tab: MobileAppTab, en = false): string {
  switch (tab) {
    case "events":
      return en ? "Cases" : "사건";
    case "map":
      return en ? "Map" : "지도";
    case "country":
      return en ? "My country" : "내 나라";
    case "more":
      return en ? "More" : "더보기";
  }
}

/** 화면 맨 위 제목. 내 나라 칸은 지금 한국 시사점만 있으므로 무엇을 보는지 밝힌다. */
export function mobileAppTabTitle(tab: MobileAppTab, en = false): string {
  switch (tab) {
    case "events":
      return en ? "Today's cases" : "오늘 사건";
    case "map":
      return en ? "Event map" : "사건 지도";
    case "country":
      return en ? "Korea outlook" : "한국 시사점";
    case "more":
      return en ? "More" : "더보기";
  }
}

/** 탭 한 칸을 화면 읽기 프로그램이 어떻게 부를지 */
export function mobileAppTabHint(tab: MobileAppTab, en = false): string {
  switch (tab) {
    case "events":
      return en ? "Today's cases, newest first" : "오늘 사건을 최신순으로 봅니다";
    case "map":
      return en ? "Events on a map" : "사건을 지도에서 봅니다";
    case "country":
      return en ? "What events change for Korea" : "사건이 한국에 무엇을 바꾸는지 봅니다";
    case "more":
      return en ? "Official documents and other screens" : "공식 문서와 다른 화면으로 갑니다";
  }
}

/** 더보기에서 바로 가는 화면 하나 */
export type MobileMoreLink = {
  id: "chokepoints" | "strikes" | "missile" | "investigate" | "leadership" | "landing";
  href: string;
  ko: string;
  en: string;
  koNote: string;
  enNote: string;
};

/**
 * 더보기 바로가기 — 폰에서 화면을 떠나 그 페이지로 간다.
 * 앱 밖으로 나가는 랜딩은 도구 목록에 섞지 않고 `MOBILE_EXIT_LINK`로 따로 둔다.
 */
export const MOBILE_MORE_LINKS: readonly MobileMoreLink[] = [
  {
    id: "chokepoints",
    href: "/chokepoints",
    ko: "해협별 선박",
    en: "Straits and ships",
    koNote: "전쟁위험 보험료와 통과량",
    enNote: "War-risk premiums and transits",
  },
  {
    id: "strikes",
    href: "/strikes",
    ko: "타격 확인",
    en: "Strike checks",
    koNote: "맞은 곳과 확인한 근거",
    enNote: "What was hit and the evidence",
  },
  {
    id: "missile",
    href: "/missile-tracker",
    ko: "미사일 추적",
    en: "Missile tracker",
    koNote: "발사와 비행 경로",
    enNote: "Launches and flight paths",
  },
  {
    id: "investigate",
    href: "/investigate",
    ko: "기사 확인",
    en: "Check a story",
    koNote: "기사 한 건을 원문으로 대조",
    enNote: "Compare one story with its sources",
  },
];

/**
 * 앱 밖으로 나가는 문 — 랜딩(`/landing`).
 *
 * 2026-12-08까지 폰에는 랜딩으로 나가는 길이 더보기의 「소개와 구독」 한 줄뿐이었고,
 * 그 이름도 무엇을 하는지 알기 어렵다는 지적이 있었다. 지구본과 같은 이름(`나가기`)을 쓰고,
 * 상단 헤더와 더보기 양쪽에 둔다.
 */
/**
 * 폰에서 주요국 조직도로 바로 가는 줄.
 * 다른 화면 목록(`MOBILE_MORE_LINKS`)과 섞지 않고 위에 따로 둔다. 조직도는 문서가 아니라 사람 화면이다.
 */
export const MOBILE_LEADERSHIP_LINK: MobileMoreLink = {
  id: "leadership",
  href: "/leadership",
  ko: "주요국 조직도 및 인물동향",
  en: "Org chart & people",
  koNote: "15개국 안보·외교·정보 수뇌부와 최근 인사 교체",
  enNote: "Security, defense and intelligence leaders in 15 countries, plus recent changes",
};

export const MOBILE_EXIT_LINK: MobileMoreLink = {
  id: "landing",
  href: "/landing",
  ko: LANDING_EXIT_LABEL.ko,
  en: LANDING_EXIT_LABEL.en,
  koNote: "소개와 구독 페이지로 나갑니다",
  enNote: "Takes you out to the about and subscribe page",
};

/** 더보기 바로가기의 이름 */
export function mobileMoreLinkLabel(link: MobileMoreLink, en = false): string {
  return en ? link.en : link.ko;
}

/** 더보기 바로가기의 한 줄 설명 */
export function mobileMoreLinkNote(link: MobileMoreLink, en = false): string {
  return en ? link.enNote : link.koNote;
}

/** 탭 칸이 비었을 때 (사건이 하나도 없거나 지도에 올릴 좌표가 없을 때) */
export function mobileAppEmptyText(tab: MobileAppTab, en = false): { title: string; note: string } {
  if (tab === "map") {
    return {
      title: en ? "No event has a location yet" : "지도에 올릴 사건이 아직 없습니다",
      note: en
        ? "Events without coordinates still show up in the case list."
        : "위치를 못 찾은 사건은 사건 칸 목록에 그대로 있습니다.",
    };
  }
  if (tab === "country") {
    return {
      title: en ? "Korea outlook is loading" : "한국 시사점을 불러오는 중입니다",
      note: en
        ? "It shows up once news and official documents arrive."
        : "뉴스와 공식 문서를 받아 오면 여기에 나옵니다.",
    };
  }
  return {
    title: en ? "Nothing here yet" : "아직 없습니다",
    note: en ? "New events land here first." : "새 사건이 들어오면 여기부터 나옵니다.",
  };
}
