import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";
import type { EvidenceNewsItem } from "@/lib/polymarket/types";

/**
 * 근거 화면이 쓰는 뉴스 묶음 — D1에 남은 스냅샷 여러 장을 한 풀로 합친다.
 *
 * 예전에는 `news_stream_snapshots`에서 «가장 최근에 쓰인 행 하나»만 읽었다. 그 표의 키는
 * 캐시 키(`default:en`·`conflict-wan`·`newfeeds-iran` 등)마다 한 행이라, 마지막으로 쓰인 행이
 * 작은 묶음이거나 방금 만들어진 빈 묶음이면 보도 축이 통째로 0건이 됐다. 읽기는 성공했으니
 * `newsFailed`도 false라 화면에는 «맞는 보도 없음»으로, 괴리 카드에는 «현장 신호 0건»으로
 * 조용히 적혔다. 실제로는 그 시간대 기사가 수백 건 있었는데도 그렇다.
 *
 * 그래서 가장 풍부한 스냅샷 몇 장을 골라 링크 기준으로 합친다. 합치는 것은 «더 많은 기존
 * 기사»를 후보에 올리는 일뿐이고, 붙일지 말지는 여전히 엄격/넓힘 매칭이 따로 정한다.
 */

const DAY_MS = 86_400_000;

/** D1에서 읽어 온 스냅샷 한 행 — 필요한 칸만 */
export type NewsSnapshotRow = {
  cacheKey: string;
  itemCount?: number | null;
  fetchedAt: string | null;
  payloadJson: string | null;
};

export type NewsPool = {
  items: EvidenceNewsItem[];
  /** 합친 스냅샷 가운데 가장 최근에 만들어진 시각 */
  asOf: string | null;
  /** 실제로 기사를 보탠 스냅샷 키 */
  sourceKeys: string[];
  /** 행은 있었지만 payload가 비었거나 깨진 키 */
  emptyKeys: string[];
};

function isNewsStreamPayload(value: unknown): value is NewsStreamPayload {
  if (!value || typeof value !== "object") return false;
  return Array.isArray((value as NewsStreamPayload).verified);
}

export function parseNewsPayload(raw: string | null | undefined): NewsStreamPayload | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isNewsStreamPayload(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function toNewsItem(item: NewsStreamItem | null | undefined): EvidenceNewsItem | null {
  if (!item) return null;
  const at = Date.parse(item.pubDate ?? "");
  if (!Number.isFinite(at)) return null;
  const link = item.link?.trim();
  if (!link) return null;
  return {
    title: item.title ?? "",
    titleKo: item.titleKo?.trim() || null,
    summary: `${item.summary ?? ""} ${item.bodyKo ?? ""}`.trim(),
    source: item.source ?? item.publisher ?? "news",
    url: link,
    at: new Date(at).toISOString(),
    theater: item.theater ?? null,
  };
}

/** 스냅샷 한 장에 든 기사 — hero·flashHeroes·verified·stateMedia를 모두 본다. */
export function newsItemsFromPayload(payload: NewsStreamPayload): EvidenceNewsItem[] {
  const all: Array<NewsStreamItem | null | undefined> = [
    payload.hero,
    ...(payload.flashHeroes ?? []),
    ...(payload.verified ?? []),
    ...(payload.stateMedia ?? []),
  ];
  return all.map(toNewsItem).filter((item): item is EvidenceNewsItem => item != null);
}

/** 같은 기사(링크)가 여러 장에 있으면 더 많은 글자가 담긴 쪽을 남긴다(번역 제목·본문 포함). */
function richerOf(a: EvidenceNewsItem, b: EvidenceNewsItem): EvidenceNewsItem {
  const weight = (item: EvidenceNewsItem) =>
    item.title.length + item.summary.length + (item.titleKo ? item.titleKo.length + 40 : 0);
  return weight(b) > weight(a) ? b : a;
}

/**
 * 스냅샷 여러 장을 한 풀로 합친다.
 *
 * @param rows D1에서 읽은 행 (순서는 상관없다 — 풍부한 행을 먼저 보낼 필요도 없다)
 * @param now 기준 시각
 * @param options.lookbackDays 이보다 오래된 기사는 버린다
 * @param options.limit 풀 상한
 */
export function mergeNewsPool(
  rows: readonly NewsSnapshotRow[],
  now: number,
  options: { lookbackDays?: number; limit?: number } = {},
): NewsPool {
  const lookbackDays = options.lookbackDays ?? 8;
  const limit = options.limit ?? 320;
  const since = now - lookbackDays * DAY_MS;

  const byUrl = new Map<string, EvidenceNewsItem>();
  const sourceKeys: string[] = [];
  const emptyKeys: string[] = [];

  for (const row of rows) {
    const payload = parseNewsPayload(row.payloadJson);
    if (!payload) {
      emptyKeys.push(row.cacheKey);
      continue;
    }
    const items = newsItemsFromPayload(payload);
    if (items.length === 0) {
      emptyKeys.push(row.cacheKey);
      continue;
    }
    sourceKeys.push(row.cacheKey);
    for (const item of items) {
      const ts = Date.parse(item.at);
      if (!Number.isFinite(ts) || ts < since) continue;
      const prev = byUrl.get(item.url);
      byUrl.set(item.url, prev ? richerOf(prev, item) : item);
    }
  }

  const items = [...byUrl.values()]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, limit);

  const asOf =
    sourceKeys
      .map((key) => rows.find((row) => row.cacheKey === key)?.fetchedAt ?? null)
      .filter((value): value is string => Boolean(value))
      .sort()
      .pop() ?? null;

  return { items, asOf, sourceKeys, emptyKeys };
}
