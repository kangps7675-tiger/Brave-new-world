/**
 * 속보수신함의 두 갈래 — «속보 뉴스»와 «피격·전술 전보».
 *
 * 수신함에는 성격이 다른 두 소식이 한 목록에 섞여 들어온다.
 *  - 속보 뉴스: 주요 언론·RSS 속보와 정치·외교·거시 소식. 「러시아, 휴전 협상 제안」 같은 것.
 *  - 피격·전술 전보: LiveUAMap·텔레그램의 교전·공습·폭발·이동 전보, 해상 피격(UKMTO·NGA),
 *    물리 센서(열점·전력·GPS 재밍 등) 신호. 「드론이 공항에 떨어져 불이 났다」 같은 것.
 *
 * 전보가 뉴스보다 훨씬 많이 들어와 목록이 전보로 덮이므로, 화면은 이 함수 하나로
 * 두 갈래를 가르고 탭마다 따로 보여 준다. 화면(React) 없이 그대로 시험한다.
 */

import type { StackItem } from "@/lib/incidentStack/build";
import { isMajorConfirmedStrike } from "@/lib/liveuamap/majorStrike";
import { classifyRegionalPosture } from "@/lib/liveuamap/regionalPosture";

export type FlashCategory = "news" | "field";
/** 갈래 탭 — 전체 / 속보 뉴스 / 피격·전술 전보 */
export type FlashCategoryTab = "all" | FlashCategory;

export const FLASH_CATEGORY_TABS: readonly FlashCategoryTab[] = ["all", "news", "field"];

export type FlashCategoryMeta = {
  /** 탭 이름 — 좁은 수신함(320px)에서도 한 줄에 들어가는 길이 */
  tabKo: string;
  tabEn: string;
  /** 목록 묶음 머리글 이름 */
  ko: string;
  en: string;
  hintKo: string;
  hintEn: string;
  ink: string;
};

export const FLASH_CATEGORY_META: Record<FlashCategoryTab, FlashCategoryMeta> = {
  all: {
    tabKo: "전체",
    tabEn: "All",
    ko: "전체",
    en: "All",
    hintKo: "속보 뉴스와 피격·전술 전보를 한 목록에서",
    hintEn: "News flashes and strike/tactical dispatches together",
    ink: "#94a3b8",
  },
  news: {
    tabKo: "속보 뉴스",
    tabEn: "News",
    ko: "속보 뉴스",
    en: "News flashes",
    hintKo: "정치·외교·거시·예측시장·주요 언론 속보",
    hintEn: "Politics, diplomacy, macro, markets and major-outlet breaking news",
    ink: "#ef4444",
  },
  field: {
    tabKo: "피격·전술 전보",
    tabEn: "Strike & tactical",
    ko: "피격·전술 전보",
    en: "Strike & tactical dispatches",
    hintKo: "피격·교전·공습·해상 피격·물리 신호 전보",
    hintEn: "Strike, engagement, air raid, maritime attack and physical-signal dispatches",
    ink: "#f59e0b",
  },
};

/** 피격·전술 전보로 보는 출처 — 해상 피격 경보, 물리 센서, 내 케이스 */
const FIELD_SOURCES: ReadonlySet<StackItem["source"]> = new Set(["ukmto", "nga", "newfeeds", "case"]);

export type FlashClassifyInput = Pick<StackItem, "source" | "liveua">;

/**
 * 한 건이 「속보 뉴스」인지 「피격·전술 전보」인지 가른다.
 *
 *  - RSS·뉴스피드 속보(rss) → 속보 뉴스. 제목에 타격 표현이 있어도 언론 기사라서 뉴스다.
 *  - 해상 피격 경보(ukmto·nga), 물리 신호(newfeeds), 내 케이스(case) → 피격·전술 전보.
 *  - LiveUAMap·텔레그램·mapa.ua 속보(liveua)는 알맹이를 본다.
 *      · 드론·미사일·유도폭탄이 실제로 떨어진 큰 타격 → 피격·전술 전보
 *      · 외교·담화·훈련 공지·기소·폐쇄·항의(`classifyRegionalPosture`) → 속보 뉴스
 *      · 그 밖의 전선 소식(교전·공습·폭발·이동·경보) → 피격·전술 전보
 *  - 원본 이벤트가 비어 있으면 전보 쪽으로 둔다 — 뉴스 탭에 정체 모를 줄을 섞지 않는다.
 */
export function classifyFlashItem(item: FlashClassifyInput): FlashCategory {
  if (item.source === "rss") return "news";
  if (FIELD_SOURCES.has(item.source)) return "field";
  const ev = item.liveua;
  if (ev) {
    if (isMajorConfirmedStrike(ev)) return "field";
    if (classifyRegionalPosture(ev)) return "news";
    return "field";
  }
  return "field";
}

/** 탭에 붙일 건수 — 전체·속보 뉴스·피격·전술 전보 */
export function countFlashCategories(
  items: readonly FlashClassifyInput[],
): Record<FlashCategoryTab, number> {
  const counts: Record<FlashCategoryTab, number> = { all: 0, news: 0, field: 0 };
  for (const it of items) {
    counts.all += 1;
    counts[classifyFlashItem(it)] += 1;
  }
  return counts;
}

/** 고른 갈래에 드는 항목만 남긴다. 입력 순서는 화면이 정한 순서 그대로 둔다. */
export function filterFlashCategory<T extends FlashClassifyInput>(
  items: readonly T[],
  tab: FlashCategoryTab,
): T[] {
  if (tab === "all") return [...items];
  return items.filter((it) => classifyFlashItem(it) === tab);
}
