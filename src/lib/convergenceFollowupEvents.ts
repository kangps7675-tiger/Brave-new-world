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
 * 규칙 v2(2027-01-02): 후보를 만드는 자리에서 「실제로 벌어진 일」만 남긴다.
 *  - UKMTO는 피습·나포·폭발 유형만(`isUkmtoAttackType`). 경고·의심 활동·통신 문의는 사건이 아니다.
 *  - 뉴스는 제목이 경보급 실제 사건(`bannerSeverity` 3 이상)으로 읽히고, 시황·전략 투자 기사가 아닐 때만.
 *    회담·방문·성명·전망 기사는 좌표가 붙어 있어도 후속 사건이 아니다.
 *  - 뉴스는 제목 글(`topicText`)을 달아 둔다. 화약고 키워드가 걸려야 적중으로 센다(채점기가 본다).
 *
 * 지어내지 않는다: 좌표·시각이 없거나 깨진 항목은 그냥 뺀다.
 */

import { BANNER_ALERT_MIN_SEVERITY, bannerSeverity, isMajorMacroTitle } from "@/lib/bannerSeverity";
import { isUkmtoAttackType } from "@/lib/incidentStack/shipText";
import { textHasKeyword } from "@/lib/keywordMatch";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { isStrategicInvestmentFlash } from "@/lib/strategicInvestmentFlash";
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

/**
 * 뉴스 제목이 「실제로 벌어진 경보급 사건」으로 읽히는가. 경보 배너와 같은 판별(`bannerSeverity`)을 쓰되
 * 금리 결정 같은 거시 속보와 국책 투자 발표는 뺀다 — 수렴 경보의 후속 사건이 아니다.
 */
export function isQualifyingNewsTitle(title: string): boolean {
  const t = title.trim();
  if (!t) return false;
  if (isMajorMacroTitle(t) || isStrategicInvestmentFlash(t)) return false;
  return bannerSeverity({ title: t }) >= BANNER_ALERT_MIN_SEVERITY;
}

/**
 * 규칙 v1로 이미 「적중」이라고 적힌 줄이 v2에서도 적중인가. 사건 좌표는 저장하지 않아서 남아 있는 값
 * (권역까지의 거리·사건 id·제목)으로만 본다. 출처를 알 수 없는 줄은 통과시키지 않는다.
 *  - 거리가 0(권역 상자 안)이 아니면 탈락. 거리가 없어도 탈락.
 *  - UKMTO 사건: 피습·나포 유형이어야 한다.
 *  - 뉴스 사건: 제목에 화약고 키워드가 있고 실제 사건 제목이어야 한다.
 */
export function isStoredHitStillValid(
  stored: { eventId: string | null; title: string; distanceKm: number | null },
  keywords: readonly string[] | null | undefined,
  allowedKm = 0,
): boolean {
  if (stored.distanceKm == null || !Number.isFinite(stored.distanceKm) || stored.distanceKm > allowedKm) return false;
  const id = stored.eventId ?? "";
  if (id.startsWith("ukmto:")) return isUkmtoAttackType(stored.title);
  if (id.startsWith("news:")) {
    if (!keywords || keywords.length === 0) return false;
    return textHasKeyword(stored.title, keywords) !== null && isQualifyingNewsTitle(stored.title);
  }
  return false;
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
    // 경고·의심 활동 같은 유형은 후속 사건이 아니다 — 후보로 만들지 않는다
    if (!isUkmtoAttackType(kind)) continue;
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
      const titleKo = cleanLine(item.titleKo, 200);
      const titleEn = cleanLine(item.title, 200);
      const title = titleKo || titleEn;
      if (!title) continue;
      // 원문·번역 제목 중 하나라도 경보급 실제 사건으로 읽혀야 한다
      if (!isQualifyingNewsTitle(titleEn) && !isQualifyingNewsTitle(titleKo)) continue;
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
        topicText: [titleEn, titleKo].filter(Boolean).join(" "),
      });
    }
  }
  return out;
}
