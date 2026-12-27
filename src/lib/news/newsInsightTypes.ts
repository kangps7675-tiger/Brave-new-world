import type { NewsStreamItem } from "@/lib/news/types";

/** 우측 패널 Selection.kind === "news-insight" 페이로드 */
export type NewsInsightSelectionItem = {
  article: NewsStreamItem;
  displayTitle?: string;
  displaySummary?: string;
  /** 하단 뉴스창에서 열었는가 — 창에 「← 목록」을 달고, 닫으면 그 목록이 다시 펴진다 */
  fromBottomFeed?: boolean;
};
