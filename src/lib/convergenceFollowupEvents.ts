/**
 * 수렴 경보 채점에 쓰는 「실제 후속 사건」 추출 — D1 행 모양 → FollowupEventInput.
 *
 * 이미 모아 둔 무료 자료만 읽는다(추가 유료 호출 0원).
 *  1) UKMTO 해상 사건(`ukmto_incidents`) — 1차 공식(영국 해군 영국해사무역기구) 공개 경보.
 *     lat·lng·발생 시각이 있어 그대로 쓴다. sourceTier 1.
 *  2) 뉴스 스트림 스냅샷(`news_stream_snapshots.payload_json`)의 hero·flashHeroes —
 *     지도 핀(Liveuamap 등) 좌표가 붙은 속보 가운데 **확인(confirmed) 또는 Tier 1 매체**만.
 *     그 밖(Tier 2·3, 미확인·단독)은 자격 없음(verified=false)으로 남긴다.
 *
 * 지어내지 않는다: 좌표·시각이 없거나 깨진 항목은 그냥 뺀다.
 */

import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { isValidLatLng, toEpochMs, type FollowupEventInput } from "@/lib/convergenceScoring";

export type FollowupWindow = { sinceMs: number; untilMs: number };

export type UkmtoIncidentDbRow = {
  id: string;
  lat: number | null;
  lng: number | null;
  incident_type_name?: string | null;
  place?: string | null;
  detail?: string | null;
  utc_date_created?: string | null;
  utc_date_of_incident?: string | null;
};

export type NewsSnapshotDbRow = {
  cache_key?: string | null;
  payload_json: string;
  fetched_at?: string | null;
};

function cleanLine(raw: unknown, max = 240): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** UKMTO 공식 사건 행 → 채점용 사건 */
export function eventsFromUkmtoRows(
  rows: readonly UkmtoIncidentDbRow[],
  window: FollowupWindow,
): FollowupEventInput[] {
  const out: FollowupEventInput[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row.id !== "string" || !row.id) continue;
    const lat = typeof row.lat === "number" ? row.lat : row.lat == null || row.lat === "" ? Number.NaN : Number(row.lat);
    const lng = typeof row.lng === "number" ? row.lng : row.lng == null || row.lng === "" ? Number.NaN : Number(row.lng);
    if (!isValidLatLng(lat, lng)) continue;
    const timestamp = toEpochMs(row.utc_date_of_incident || row.utc_date_created || null);
    if (timestamp == null) continue;
    if (timestamp < window.sinceMs || timestamp > window.untilMs) continue;
    const key = `ukmto:${row.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = cleanLine(row.incident_type_name, 80);
    const place = cleanLine(row.place, 120);
    const detail = cleanLine(row.detail, 200);
    const title = [kind, place].filter(Boolean).join(" · ") || detail || "UKMTO incident";
    out.push({
      id: key,
      timestamp,
      lat,
      lng,
      title,
      sourceTier: 1,
      verified: true,
      confirmed: true,
      source: "UKMTO",
      url: null,
    });
  }
  return out;
}

type SnapshotNewsItem = {
  id?: unknown;
  title?: unknown;
  titleKo?: unknown;
  link?: unknown;
  source?: unknown;
  publisher?: unknown;
  pubDate?: unknown;
  trustTier?: unknown;
  lat?: unknown;
  lng?: unknown;
  verdict?: { verdict?: unknown; tier1Confirmed?: unknown } | null;
};

/**
 * 뉴스 스트림 스냅샷(payload_json)에서 좌표가 붙은 hero·flashHeroes 를 꺼낸다.
 * 스냅샷은 최신순으로 들어온다고 보고, 같은 기사 id 는 처음 만난 것(가장 새 스냅샷)만 쓴다.
 */
export function eventsFromNewsSnapshots(
  rows: readonly NewsSnapshotDbRow[],
  window: FollowupWindow,
): FollowupEventInput[] {
  const out: FollowupEventInput[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row.payload_json !== "string" || !row.payload_json) continue;
    let payload: unknown;
    try {
      payload = JSON.parse(row.payload_json);
    } catch {
      continue;
    }
    if (!payload || typeof payload !== "object") continue;
    const record = payload as { hero?: unknown; flashHeroes?: unknown };
    const candidates: unknown[] = [];
    if (record.hero) candidates.push(record.hero);
    if (Array.isArray(record.flashHeroes)) candidates.push(...record.flashHeroes);
    for (const raw of candidates) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as SnapshotNewsItem;
      if (typeof item.id !== "string" || !item.id) continue;
      const key = `news:${item.id}`;
      if (seen.has(key)) continue;
      const lat = typeof item.lat === "number" ? item.lat : null;
      const lng = typeof item.lng === "number" ? item.lng : null;
      if (!isValidLatLng(lat, lng)) continue;
      const ts = toEpochMs(typeof item.pubDate === "string" ? item.pubDate : null);
      if (ts == null) continue;
      if (ts < window.sinceMs || ts > window.untilMs) continue;
      seen.add(key);
      const trustTier =
        item.trustTier === 1 || item.trustTier === 2 || item.trustTier === 3 ? item.trustTier : null;
      const verdictValue =
        item.verdict && typeof item.verdict === "object" && typeof item.verdict.verdict === "string"
          ? item.verdict.verdict
          : null;
      const tier1Confirmed =
        item.verdict && typeof item.verdict === "object" && item.verdict.tier1Confirmed === true;
      const verified = trustTier === 1 || verdictValue === "confirmed" || tier1Confirmed;
      const title = cleanLine(item.titleKo, 200) || cleanLine(item.title, 200);
      if (!title) continue;
      const link = safeHttpUrl(typeof item.link === "string" ? item.link : null);
      const sourceLabel =
        cleanLine(item.publisher, 80) || cleanLine(item.source, 80) || null;
      out.push({
        id: key,
        timestamp: ts,
        lat,
        lng,
        title,
        sourceTier: trustTier,
        verified,
        confirmed: verdictValue === "confirmed" || tier1Confirmed,
        source: sourceLabel,
        url: link,
      });
    }
  }
  return out;
}
