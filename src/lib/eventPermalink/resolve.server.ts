/**
 * `/e/[id]` 가 사건을 찾는 곳 — **서버에서만** 실행된다.
 *
 * 공유 링크는 받는 사람의 브라우저 상태와 무관해야 한다. 그래서 화면이 들고
 * 있는 목록(localStorage·폴링 결과)을 쓰지 않고, 서버가 이미 갖고 있는 두 곳만 본다.
 *
 *  ① 지구본 속보 — Liveuamap 링버퍼(D1에 저장된 최신 48시간). 오늘의 속보
 *  ② 내 케이스 — D1의 사건 파일. 오래 남는 링크
 *
 * 판정은 화면과 같은 함수(`flashVerdictFor`)로 계산한다. 여기서만 다른 규칙을
 * 쓰면 공유 카드의 배지와 지구본의 배지가 어긋난다.
 *
 * 못 찾으면 null을 돌려주고, 페이지는 「지금 기록에 없는 사건」으로 정직하게
 * 적는다 — 있는 것처럼 꾸미지 않는다.
 */

import { getDb } from "@/db";
import { getCaseFile } from "@/lib/caseFile/store";
import { stackItemFromCase, stackItemFromLiveua, stackSourceName, type StackItem } from "@/lib/incidentStack/build";
import { hydrateLiveuamapStateFromD1 } from "@/lib/liveuamap/persistState";
import { getLiveuamapStore } from "@/lib/liveuamap/store";
import { readNewsItemsByTierFromD1 } from "@/lib/news/d1NewsSnapshots";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { flashPhysicalAnchor, flashPhysicalSentence, type FlashPhysicalLookup } from "@/lib/news/flashPhysical";
import { computeFlashPhysicalBatch, sanitizeAnchors } from "@/lib/news/flashPhysical.server";
import type { NewsStreamItem } from "@/lib/news/types";
import { absoluteUrl } from "@/lib/siteUrl";
import type { CaseIncident } from "@/lib/caseFile/types";
import { resolveWorldPlace } from "@/lib/geo/worldPlaceMatch";
import { verifyIncidentGeo } from "@/lib/geoVerify/geoVerify";
import { buildPermalinkEvent, type PermalinkEvent } from "./model";
import { eventPermalinkUrl, normalizePermalinkId } from "./permalink";

/** 판정 계산에 쓸 기사 풀 — D1에 쌓인 1·2·3등급 최근 기사. 실패하면 빈 풀 */
async function loadVerdictPool(): Promise<NewsStreamItem[]> {
  try {
    const [tier1, tier2, tier3] = await Promise.all([
      readNewsItemsByTierFromD1(1, 40),
      readNewsItemsByTierFromD1(2, 40),
      readNewsItemsByTierFromD1(3, 20),
    ]);
    return [...tier1, ...tier2, ...tier3];
  } catch {
    return [];
  }
}

/** 속보 링버퍼에서 한 건 — 콜드스타트면 D1 스냅샷에서 먼저 채운다 */
async function findLiveuaItem(id: string): Promise<StackItem | null> {
  try {
    await hydrateLiveuamapStateFromD1();
  } catch {
    /* D1 불가 — 메모리에 있는 것만 본다 */
  }
  const event = getLiveuamapStore().events.find((e) => e.id === id);
  if (!event) return null;
  return stackItemFromLiveua(event, true);
}

/** 내 케이스 파일 — `case:{id}` 또는 케이스 id 그대로. 위치·시각 근거용 앵커도 같이 돌려준다 */
async function findCaseItem(id: string): Promise<{ item: StackItem; incident: CaseIncident } | null> {
  const caseId = id.startsWith("case:") ? id.slice("case:".length) : id;
  try {
    const db = await getDb();
    const found = await getCaseFile(db, caseId);
    if (!found) return null;
    const item = stackItemFromCase(found.caseFile);
    return item ? { item, incident: found.caseFile.incident } : null;
  } catch {
    return null;
  }
}

/** 화면과 같은 물리 근거 대조. 대조할 속보가 아니거나 실패하면 undefined(매체 판정 그대로) */
async function loadPhysical(item: StackItem): Promise<FlashPhysicalLookup | undefined> {
  const anchor = flashPhysicalAnchor(item);
  if (!anchor) return undefined;
  const anchors = sanitizeAnchors([anchor]);
  if (anchors.length === 0) return undefined;
  try {
    const db = await getDb();
    const byId = await computeFlashPhysicalBatch(db, anchors);
    return new Map(Object.entries(byId));
  } catch {
    return undefined;
  }
}

/** 사건 하나의 공유 모델. 없으면 null. */
export async function loadPermalinkEvent(rawId: string): Promise<PermalinkEvent | null> {
  const id = normalizePermalinkId(rawId);
  if (!id) return null;

  const liveuaItem = await findLiveuaItem(id);
  const caseHit = liveuaItem ? null : await findCaseItem(id);
  const item = liveuaItem ?? caseHit?.item ?? null;
  if (!item) return null;

  // 케이스는 `case:` 접두어 없이 링크한다 — 받는 사람이 읽기 좋고, 리졸버는 둘 다 받는다.
  const linkId = id.startsWith("case:") ? id.slice("case:".length) : id;
  const url = eventPermalinkUrl(linkId, absoluteUrl("/").replace(/\/+$/, ""));
  const pool = await loadVerdictPool();
  const physical = await loadPhysical(item);
  const verdict = flashVerdictFor(item, pool, undefined, physical);
  // 위치·시각을 무엇으로 확인했는지 — 지구본 양피지와 같은 함수
  const geoVerify = verifyIncidentGeo({
    item,
    physical: physical?.get(item.id) ?? null,
    sensorApplicable: flashPhysicalAnchor(item) !== null,
    caseIncident: caseHit?.incident ?? null,
    world: resolveWorldPlace,
  });

  // 케이스 파일은 자체 판정(확인됨/일부 확인/…)을 들고 있다 — 그건 세 칸으로 옮겨 적는다.
  const verdictThree =
    item.source === "case" && item.verdict
      ? item.verdict === "confirmed"
        ? "confirmed"
        : item.verdict === "partial"
          ? "likely"
          : "nodata"
      : verdict.info.verdict;

  return buildPermalinkEvent({
    id: linkId,
    title: item.title,
    at: Number.isFinite(item.at) ? item.at : null,
    lat: item.lat,
    lng: item.lng,
    place: item.place,
    verdict: verdictThree,
    independentCount: item.source === "case" ? 0 : verdict.info.independentCount,
    sourceNames: item.source === "case" ? [] : verdict.info.sources,
    originLabel: item.sourceLabel ?? (item.source === "liveua" ? "Liveuamap" : null),
    originUrl: item.url ?? item.liveua?.sourceUrl ?? null,
    articles: verdict.articles,
    docs: verdict.docs,
    physicalNote:
      item.source === "case" ? null : flashPhysicalSentence(verdict.info.verdict, verdict.info.physical, "ko").trim() || null,
    url,
    geoVerify,
    geoSourceName: stackSourceName(item),
  });
}
