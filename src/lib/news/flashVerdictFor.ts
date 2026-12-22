/**
 * 속보 한 건의 확인 상태를 한 번에 계산한다.
 *
 * 지도 콜아웃·속보 데스크·양피지 사건 파일이 같은 배지(확인·유력·자료 없음)를 달아야 하므로,
 * 판정 계산(독립 매체 수)과 그 근거 기사 목록을 한 곳에서 만든다.
 * 물리 근거(`physical`)를 받으면 같은 자리·시각의 센서 근거로 한 칸까지 올린다(`flashPhysical.ts`).
 * 화면마다 같은 조회 결과(`useFlashPhysical`)를 넘기므로 배지는 어디서나 같다.
 */

import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import { computeFlashVerdict, applyPartyOnlyGate, type FlashVerdictInfo } from "@/lib/news/flashVerdict";
import { applyFlashPhysical, type FlashPhysicalLookup } from "@/lib/news/flashPhysical";
import { articlesForFlash, docsForFlash, type RelatedArticle } from "@/lib/officialDocs/match";
import { flashMatchText } from "@/lib/news/matchText";
import type { OfficialDocMeta } from "@/data/officialDocs";
import { OFFICIAL_DOCS } from "@/data/officialDocs";

export type FlashVerdictBundle = {
  info: FlashVerdictInfo;
  /** 이 사건과 맞는 정부 1차 문서 */
  docs: OfficialDocMeta[];
  /** 받아 둔 정부 1차 문서 수 */
  docCount: number;
  /** 같은 사건을 다룬 기사 */
  articles: RelatedArticle[];
  /**
   * 대조에 쓴 글 — 문서·분석 매칭에도 같은 문자열을 쓴다.
   * 번역문과 원문 영어 제목·본문, 그리고 같은 사건을 다룬 기사의 (영어) 제목까지 담는다.
   * 번역문만 넘기면 영어 핵심어가 빠져 엉뚱한 문서가 붙거나 같은 사안의 문서가 붙지 않는다.
   */
  text: string;
};

export function flashVerdictFor(
  item: StackItem,
  newsPool: readonly NewsStreamItem[] = [],
  docs: readonly OfficialDocMeta[] = OFFICIAL_DOCS,
  physical?: FlashPhysicalLookup | null,
): FlashVerdictBundle {
  const ownText = flashMatchText(item);
  // ownId: 속보 자체가 뉴스 스트림 기사(RSS 갈래)면 표식 매칭이 실패해도 그 기사를 근거에 넣는다
  // (연성 기사는 희귀 지명·행동 낱말이 없어 자기 자신도 못 잡는다 — 2026-12-22 Iran International 사례)
  const ownId = item.source === "rss" ? item.id : undefined;
  const articles = articlesForFlash(ownText, item.at, newsPool, item.liveua?.sourceUrl, ownId);
  // 기사 제목은 원문 영어라, 사건 본문에 영어가 적은 날에도 문서·분석 매칭의 핵심어를 채워 준다
  const text = [ownText, ...articles.map((row) => row.title)].filter((part) => part.trim()).join(" ");
  const matchedDocs = docsForFlash(text, docs, item.at);
  const docCount = matchedDocs.length;
  const media = computeFlashVerdict(
    articles.map((row) => ({
      publisher: row.source,
      source: row.source,
      trustTier: row.tier,
      title: row.title,
      summary: row.summary,
      link: row.url,
      outletVetted: row.outletVetted,
    })),
  );
  // 당사자·교전국 성명만 있는 상태(partyOnly)는 확인(confirmed)에 못 올린다 — 물리 센서 교차확인이 붙기 전에는
  const info = applyFlashPhysical(applyPartyOnlyGate(media), physical?.get(item.id));
  const shown = docCount > 0 && info.verdict === "nodata" ? { ...info, partyOnly: true } : info;
  return { info: shown, docs: matchedDocs, docCount, articles, text };
}
