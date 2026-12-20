/**
 * 후속 교차확인 매칭 결과 → Flash 배너 입력.
 *
 * 배너·인박스·푸시가 같은 사실을 들고 서로 다르게 말하지 않도록, 매칭에서 나온 신호·속보를
 * 그대로 옮기기만 한다. 문구는 `retroactiveFollowup.RETRO_COPY`가 정본이다.
 */

import type { FlashAlertInput } from "./flashAlert";
import {
  buildRetroInsight,
  isRetroMatchVerified,
  retroKindLabel,
  retroRelationOf,
  type RetroFollowupMatch,
} from "./retroactiveFollowup";

/**
 * Flash 배너에 싣는 제목은 «후속 속보»다. 선행 신호 쪽은 `retroactive.signal`에 따로 들어가
 * 배너가 두 기록을 나란히 그린다. `lat`·`lng`는 선행 신호 자리(시장이면 마켓 좌표)라
 * 배너를 누르면 그 자리로 간다.
 *
 * **검증된 매칭만 Flash로 올린다.** 신호가 pending이거나 후속 속보가 미검증
 * (단독 보도·Tier 3·출처/URL 누락·데스크 미확인)이면 null을 돌려준다. 그런 워치는
 * 감시 루프(모달·activeWatches)에만 남고 Flash 배너로는 뜨지 않는다.
 */
export function retroMatchToFlashInput(match: RetroFollowupMatch): FlashAlertInput | null {
  if (!isRetroMatchVerified(match)) return null;
  const { entry, news } = match;
  // 기존 #983의 매칭에 있던 값을 그대로 넣는다 — 저장된 후속 속보에 글·좌표가 없으면 그 항목만 빼고 말한다
  const insightKo = buildRetroInsight(entry, news, false);
  const insightEn = buildRetroInsight(entry, news, true);
  return {
    kind: "breaking",
    title: news.title,
    source: news.source,
    category: null,
    lat: entry.lat,
    lng: entry.lng,
    newsId: news.id,
    url: news.url,
    publishedAt: news.publishedAt,
    retroactive: {
      relation: retroRelationOf(entry),
      kindLabelKo: retroKindLabel(entry, false),
      kindLabelEn: retroKindLabel(entry, true),
      signal: {
        kind: entry.kind,
        titleKo: entry.titleKo,
        titleEn: entry.titleEn,
        at: entry.signaledAt,
        lat: entry.lat,
        lng: entry.lng,
        sourceUrl: entry.sourceUrl,
        provider: entry.provider,
      },
      news: {
        id: news.id,
        title: news.title,
        source: news.source,
        at: news.at,
        url: news.url,
        publishedAt: news.publishedAt ?? null,
        // 이 속보가 검증 게이트(isRetroNewsVerified)를 통과했음을 Flash 쪽에도 남긴다
        verified: true,
      },
      marketId: entry.kind === "market" ? entry.market?.id ?? null : null,
      marketQuestion: entry.kind === "market" ? entry.market?.question ?? null : null,
      insightKo,
      insightEn,
    },
  };
}
