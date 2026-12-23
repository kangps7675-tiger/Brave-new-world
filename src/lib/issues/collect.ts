import type { FeedItem } from "@/lib/deepReport/feed";
import { extractQuotes, verifyQuote } from "@/lib/deepReport/quotes";
import { DEEP_REPORT_FEEDS } from "@/lib/deepReport/sources";
import { issuerNameEn } from "@/lib/countryName";
import { issuesOf } from "./match";
import type { IssueMaterial } from "./materials";
import type { IssueDef } from "./registry";

/**
 * 수집한 공식 문서·연구기관 글을 사안 자료로 바꾼다. 순수 함수(저장소·네트워크 없음).
 * 실제 읽기·쓰기는 `/api/issues/collect`가 맡는다.
 */

const QUOTE_MAX = 320;

/** 같은 글은 한 사안에 한 번만 — 사안 id와 원문 URL로 정해지는 id */
export function materialId(issueId: string, url: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < url.length; i++) {
    const c = url.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return `${issueId}:${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

function clip(text: string): string {
  const s = text.replace(/\s+/g, " ").trim();
  return s.length > QUOTE_MAX ? `${s.slice(0, QUOTE_MAX - 1)}…` : s;
}

function httpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

export type OfficialRowIn = {
  issuerId: string;
  agency?: string;
  kind: string;
  title: string;
  titleEn?: string;
  titleKo?: string;
  url: string;
  publishedAt: string | null;
  summary: string;
  summaryEn?: string;
  tags: string;
};

export function materialsFromOfficial(rows: readonly OfficialRowIn[], issues: readonly IssueDef[], nowIso: string): IssueMaterial[] {
  const out: IssueMaterial[] = [];
  for (const row of rows) {
    if (!row.title?.trim() || !httpUrl(row.url)) continue;
    const tags = row.tags ? row.tags.split(",").map((t) => t.trim()).filter(Boolean) : [];
    // 영어 번역이 있으면 같이 본다 — 한국어·일본어 원문 제목에도 사안 표지가 걸리게
    const title = [row.title, row.titleEn].filter(Boolean).join(" / ");
    const summary = [row.summary, row.summaryEn].filter(Boolean).join("\n");
    for (const issueId of issuesOf(issues, { title, summary, tags })) {
      out.push({
        id: materialId(issueId, row.url),
        issueId,
        kind: "official",
        sourceId: row.issuerId,
        source: row.agency?.trim() || issuerNameEn(row.issuerId),
        title: row.title.trim(),
        titleKo: row.titleKo?.trim() ?? "",
        url: row.url,
        publishedAt: row.publishedAt ?? "",
        firstSeenAt: nowIso,
        quote: clip(row.summaryEn?.trim() || row.summary || ""),
        docKind: row.kind,
      });
    }
  }
  return out;
}

const ORG_OF_FEED = new Map(DEEP_REPORT_FEEDS.map((f) => [f.id, f.org]));

export function materialsFromResearch(items: readonly FeedItem[], issues: readonly IssueDef[], nowIso: string): IssueMaterial[] {
  const out: IssueMaterial[] = [];
  for (const item of items) {
    if (!item.title?.trim() || !httpUrl(item.url)) continue;
    const ids = issuesOf(issues, { title: item.title, summary: item.excerpt });
    if (ids.length === 0) continue;
    // 인용은 요약에 그대로 있는 문장만. 없으면 비워 둔다(지어내지 않는다)
    const quote = extractQuotes(item).find((q) => verifyQuote(q, item)) ?? "";
    for (const issueId of ids) {
      out.push({
        id: materialId(issueId, item.url),
        issueId,
        kind: "research",
        sourceId: ORG_OF_FEED.get(item.sourceId) ?? item.sourceId,
        source: item.source,
        title: item.title.trim(),
        titleKo: "",
        url: item.url,
        publishedAt: item.at,
        firstSeenAt: nowIso,
        quote: clip(quote),
        docKind: "",
      });
    }
  }
  return out;
}
