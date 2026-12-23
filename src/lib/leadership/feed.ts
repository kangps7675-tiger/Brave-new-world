import type { NewsStreamPayload } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import type { LeadershipFeedItem } from "./types";
import type { ReportRow } from "./reportParse";

/**
 * 지구본 화면이 이미 받고 있는 두 주소를 인물 동향 자료로 바꾼다.
 * 새 수집기를 만들지 않는다. 서버에 없는 것은 화면에 세우지 않는다.
 */

function isoOrEmpty(value: string | null | undefined): string {
  if (!value) return "";
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : "";
}

/** 속보 한 건 — 제목은 화면 언어로, 원문 제목은 따로 붙여 둔다 */
export function newsToFeedItems(payload: NewsStreamPayload | null, lang: LabelLanguage): LeadershipFeedItem[] {
  if (!payload) return [];
  const rows = [
    ...(payload.flashHeroes ?? []),
    ...(payload.hero ? [payload.hero] : []),
    ...(payload.verified ?? []),
    ...(payload.stateMedia ?? []),
  ];
  const seen = new Set<string>();
  const items: LeadershipFeedItem[] = [];
  for (const row of rows) {
    if (!row.link || seen.has(row.link)) continue;
    seen.add(row.link);
    const title = (lang === "ko" ? row.titleKo : row.title) || row.title;
    // 한국어 화면에서는 한국어 요약을 먼저 싣는다. 없으면 원문 요약을 그대로 쓴다
    const summary = ((lang === "ko" ? row.bodyKo : row.summary) || row.summary || "").trim();
    items.push({
      id: row.id,
      kind: "news",
      title,
      originalTitle: row.title,
      url: row.link,
      source: row.source,
      at: isoOrEmpty(row.pubDate),
      text: `${row.title} ${row.summary ?? ""} ${row.bodyKo ?? ""}`,
      ...(summary ? { summary } : {}),
    });
  }
  return items;
}

/** 공식 문서 한 건 — 발행처 이름까지 붙여야 "어느 정부가 낸 문서인지" 보인다 */
export function docsToFeedItems(docs: readonly PolledDoc[] | null, lang: LabelLanguage): LeadershipFeedItem[] {
  if (!docs) return [];
  const items: LeadershipFeedItem[] = [];
  for (const doc of docs) {
    const title = (lang === "ko" ? doc.titleKo : doc.titleEn)?.trim() || doc.title;
    const summary = (lang === "ko" ? doc.summaryKo : doc.summaryEn)?.trim() || doc.summary || "";
    const issuer = lang === "ko" ? issuerNameKo(doc.issuerId) : issuerNameEn(doc.issuerId);
    items.push({
      id: doc.id,
      kind: "doc",
      title,
      originalTitle: doc.titleEn?.trim() || doc.title,
      url: doc.url,
      source: doc.agency || issuer || doc.issuerId,
      at: isoOrEmpty(doc.publishedAt),
      issuerId: doc.issuerId,
      docKind: doc.kind,
      text: `${doc.title} ${doc.titleKo ?? ""} ${doc.titleEn ?? ""} ${summary}`,
      ...(summary ? { summary } : {}),
    });
  }
  return items;
}

/** 연구기관 보고서 한 건 — 제목·날짜·원문 주소만 있다 */
export function reportsToFeedItems(rows: readonly ReportRow[] | null): LeadershipFeedItem[] {
  if (!rows) return [];
  return rows.map((row) => ({
    id: row.id,
    kind: "report" as const,
    title: row.title,
    url: row.url,
    source: row.source,
    at: row.at,
    sourceId: row.sourceId,
    ...(row.origin ? { origin: row.origin } : {}),
  }));
}

/** "12분 전" / "3시간 전". 하루가 넘으면 날짜로 적는다 */
export function timeAgo(iso: string, lang: LabelLanguage, now = Date.now()): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return lang === "ko" ? "시각 없음" : "no time";
  const minutes = Math.max(0, Math.round((now - time) / 60_000));
  if (minutes < 1) return lang === "ko" ? "방금" : "just now";
  if (minutes < 60) return lang === "ko" ? `${minutes}분 전` : `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return lang === "ko" ? `${hours}시간 전` : `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return lang === "ko" ? `${days}일 전` : `${days} d ago`;
  const date = new Date(time);
  return lang === "ko"
    ? `${date.getMonth() + 1}월 ${date.getDate()}일`
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** 취임일 표기 — 2026-08-03은 "2026. 8. 3." / "3 Aug 2026" */
export function dateLabel(iso: string, lang: LabelLanguage, display?: string): string {
  if (display) return display;
  const time = Date.parse(`${iso}T00:00:00Z`);
  if (!Number.isFinite(time)) return iso;
  const date = new Date(time);
  if (lang === "ko") return `${date.getUTCFullYear()}. ${date.getUTCMonth() + 1}. ${date.getUTCDate()}.`;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
