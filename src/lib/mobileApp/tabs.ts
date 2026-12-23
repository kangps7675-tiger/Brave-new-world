/**
 * 모바일 앱 탭 — 폰 화면 하단에 늘 붙어 있는 네 칸과 "더보기" 안의 목록.
 *
 * 화면(`components/mobile/MobileAppShell`)은 이 값만 보고 그린다. 탭 이름·순서·주소를
 * 여기 한 곳에서 정해 두면, 폰 화면을 고칠 때 문구와 순서가 두 군데로 갈라지지 않는다.
 */

/** 알림 · 증시 · 사건 · 지도 · 더보기 */
export type MobileAppTab = "alerts" | "markets" | "events" | "map" | "more";

/**
 * 하단 탭 순서 — 왼쪽부터.
 *
 * 2026-12-21 사용자 지시: 모바일은 «증시/거시 알림창»이 알맹이다.
 * 첫 화면·첫 탭은 「알림」(거시 뉴스 · 기업 뉴스 · 중요 1차 원문 · 시장 영향 지정학 급보),
 * 두 번째 「증시」는 전체 자산·예측시장·워치리스트. 지구본·전장·사건 피드는 「사건」·「지도」 보조 탭으로,
 * 「내 나라」는 더보기 안으로 옮겨 메인 동선을 방해하지 않게 했다.
 */
export const MOBILE_APP_TABS: readonly MobileAppTab[] = ["alerts", "markets", "events", "map", "more"];

/** 들어온 값이 탭 이름인가 */
export function isMobileAppTab(value: string): value is MobileAppTab {
  return (MOBILE_APP_TABS as readonly string[]).includes(value);
}

/** 하단 탭에 적히는 짧은 이름 */
export function mobileAppTabLabel(tab: MobileAppTab, en = false): string {
  switch (tab) {
    case "alerts":
      return en ? "Alerts" : "알림";
    case "events":
      return en ? "Cases" : "사건";
    case "map":
      return en ? "Map" : "지도";
    case "markets":
      return en ? "Markets" : "증시";
    case "more":
      return en ? "More" : "더보기";
  }
}

/** 화면 맨 위 제목. 「증시·거시 알림」 탭은 시장 알림창이라는 것을 밝힌다. */
export function mobileAppTabTitle(tab: MobileAppTab, en = false): string {
  switch (tab) {
    case "alerts":
      return en ? "Market alerts" : "증시·거시 알림";
    case "events":
      return en ? "Today's cases" : "오늘 사건";
    case "map":
      return en ? "Event map" : "사건 지도";
    case "markets":
      return en ? "Markets and logistics" : "증시·물류";
    case "more":
      return en ? "More" : "더보기";
  }
}

/** 탭 한 칸을 화면 읽기 프로그램이 어떻게 부를지 */
export function mobileAppTabHint(tab: MobileAppTab, en = false): string {
  switch (tab) {
    case "alerts":
      return en
        ? "Macro news, company news, primary records and market-moving geopolitics"
        : "거시·기업 뉴스, 중요 1차 원문, 시장에 꽂히는 지정학 급보를 봅니다";
    case "events":
      return en ? "Today's cases, newest first" : "오늘 사건을 최신순으로 봅니다";
    case "map":
      return en ? "Events on a map" : "사건을 지도에서 봅니다";
    case "markets":
      return en
        ? "Prediction markets, M2, liquidity and assets"
        : "예측시장·M2 유동성·자산 시세를 봅니다";
    case "more":
      return en ? "Official documents and other screens" : "공식 문서와 다른 화면으로 갑니다";
  }
}

/** 더보기에서 바로 가는 화면 하나 */
export type MobileMoreLink = {
  id: "chokepoints" | "strikes" | "missile" | "investigate" | "leadership";
  href: string;
  ko: string;
  en: string;
  koNote: string;
  enNote: string;
};

/**
 * 더보기 바로가기 — 폰에서 화면을 떠나 그 페이지로 간다.
 *
 * 앱 밖(랜딩)으로 나가는 문은 두지 않는다(2026-12-10) — 폰의 첫 화면이 곧 앱이라
 * 나갈 곳이 없고, 나가기를 누르면 돌아올 길도 마땅찮았다.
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
  if (tab === "markets") {
    return {
      title: en ? "Market data is loading" : "시장 자료를 불러오는 중입니다",
      note: en
        ? "Prediction markets and prices show up once they arrive. Values are not filled in."
        : "예측시장과 시세를 받아 오면 여기에 나옵니다. 값이 없으면 지어내지 않습니다.",
    };
  }
  if (tab === "alerts") {
    return {
      title: en ? "No market alerts yet" : "아직 시장 알림이 없습니다",
      note: en
        ? "Macro news, company news and primary records land here as they arrive."
        : "거시·기업 뉴스와 1차 원문이 들어오면 여기부터 나옵니다.",
    };
  }
  return {
    title: en ? "Nothing here yet" : "아직 없습니다",
    note: en ? "New events land here first." : "새 사건이 들어오면 여기부터 나옵니다.",
  };
}
