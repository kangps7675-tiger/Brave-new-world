/**
 * 공식 RSS가 없거나 막힌 교전국·당사자 사이트의 **보도목록 HTML**을 읽는 파서 모음.
 *
 * - 기존 `listPages.ts`(`READERS`)는 손대지 않고, 당사자 피드에서만 쓰는 파서를 따로 둔다(다른 PR과 파일 충돌을 줄이려고).
 * - 읽는 곳
 *   1. telegram  — `t.me/s/<channel>` 공개 채널 미리보기(러시아 국방부 `mod_russia`, 러시아 외무부 `MID_Russia`)
 *   2. kcna      — 조선중앙통신 영문 홈·목록(`kcna.kp/en/...`, `/en/article/detail/<id>` 링크와 `[YYYY.MM.DD.]` 날짜)
 *   3. sepah     — 이란 혁명수비대 공식 세파뉴스(`sepahnews.ir`, `/fa/news/<id>/<slug>` 링크. 목록에 날짜가 없어 워커가 상세 페이지에서 `datePublished`를 보충한다)
 *   4. cn81      — 중국군망(中国军网, `81.cn`) `li.article` 목록(제목·시각·이미지)
 * - 주소를 지어내지 않는다: HTML에 실제로 있는 링크만 절대 주소로 바꾼다.
 */

import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { classifyDocKind, weightOf } from "@/lib/officialDocs/classify";
import type { DocCandidate } from "@/lib/officialDocs/feed";
import type { IssuerId } from "@/data/officialDocs";

export type PartyParserKind = "telegram" | "kcna" | "sepah" | "cn81";

function plainText(html: string): string {
  return decodeHtmlEntities(
    (html ?? "")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(?:br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function absUrl(url: string, base: string): string {
  try {
    return new URL(url.trim(), base).toString();
  } catch {
    return "";
  }
}

function isoDay(raw: string): string | null {
  const m = /(\d{4})[-./](\d{2})[-./](\d{2})/.exec(raw ?? "");
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

function mkCandidate(
  issuerId: IssuerId,
  title: string,
  url: string,
  date: string | null,
  summary = "",
  media?: { url: string; type: "image" | "video"; thumb?: string },
): DocCandidate | null {
  const t = title.replace(/\s+/g, " ").trim().slice(0, 300);
  if (!t || !/^https?:\/\//i.test(url)) return null;
  const kind = classifyDocKind(t);
  return {
    issuerId,
    title: t,
    url,
    publishedAt: date,
    kind,
    weight: weightOf(kind),
    summary: summary.replace(/\s+/g, " ").trim().slice(0, 280),
    ...(media ? { mediaUrl: media.url, mediaType: media.type, ...(media.thumb ? { mediaThumbUrl: media.thumb } : {}) } : {}),
  };
}

/* ── Telegram 공개 채널 미리보기(t.me/s/<channel>) ───────────────── */

function parseTelegram(html: string, pageUrl: string, issuerId: IssuerId): DocCandidate[] {
  const out: DocCandidate[] = [];
  const seen = new Set<string>();
  const parts = html.split(/<div class="tgme_widget_message\b/).slice(1);
  for (const part of parts) {
    const post = /data-post="([A-Za-z0-9_]+)\/(\d+)"/.exec(part);
    if (!post) continue;
    const channel = post[1]!;
    const id = post[2]!;
    const url = `https://t.me/${channel}/${id}`;
    if (seen.has(url)) continue;
    const textMatch = /<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(part);
    const text = textMatch ? plainText(textMatch[1]!) : "";
    if (!text) continue;
    const dateMatch = /<time[^>]*datetime="([^"]+)"/.exec(part);
    const date = dateMatch ? isoDay(dateMatch[1]!) : null;
    // 사진: background-image:url('https://...') 가운데 이모지·아이콘(telegram.org)을 뺀 첫 장
    let photo: string | undefined;
    for (const m of part.matchAll(/background-image:url\('([^']+)'\)/g)) {
      const u = m[1] ?? "";
      if (!/^https:\/\//i.test(u)) continue;
      if (/telegram\.org\/img\/emoji/i.test(u)) continue;
      photo = u;
      break;
    }
    const firstSentence = text.split(/(?<=[.!?…])\s/)[0] ?? text;
    const title = firstSentence.length > 160 ? `${firstSentence.slice(0, 157)}…` : firstSentence;
    const c = mkCandidate(issuerId, title, url, date, text, photo ? { url: photo, type: "image" } : undefined);
    if (!c) continue;
    seen.add(url);
    out.push(c);
  }
  void pageUrl;
  return out;
}

/* ── 조선중앙통신 영문(www.kcna.kp/en) ───────────────────────── */

function parseKcna(html: string, pageUrl: string, issuerId: IssuerId): DocCandidate[] {
  const out: DocCandidate[] = [];
  const seen = new Set<string>();
  const re =
    /<a[^>]+href="(\/en\/article\/detail\/[a-z0-9]+)"[^>]*>([\s\S]*?)<\/a>\s*<span[^>]*>\s*(?:<nobr>)?\s*\[(\d{4})\.(\d{2})\.(\d{2})\.?\]/gi;
  for (const m of html.matchAll(re)) {
    const url = absUrl(m[1]!, pageUrl);
    if (!url || seen.has(url)) continue;
    const title = plainText(m[2]!);
    const date = `${m[3]}-${m[4]}-${m[5]}`;
    const c = mkCandidate(issuerId, title, url, date);
    if (!c) continue;
    seen.add(url);
    out.push(c);
  }
  return out;
}

/* ── 세파뉴스(sepahnews.ir) — 이란 혁명수비대 공식 ────────────── */

function parseSepah(html: string, pageUrl: string, issuerId: IssuerId): DocCandidate[] {
  const byId = new Map<string, DocCandidate & { _id?: string }>();
  const re = /<a\s+href="(\/fa\/news\/(\d+)\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of html.matchAll(re)) {
    const url = absUrl(m[1]!, pageUrl);
    const id = Number(m[2]);
    const title = plainText(m[3]!);
    if (!url || !title || !Number.isFinite(id)) continue;
    if (byId.has(url)) continue;
    const c = mkCandidate(issuerId, title, url, null);
    if (c) byId.set(url, c);
  }
  // 목록에 날짜가 없다 — 기사 번호가 클수록 새 글이므로 그 순서로 앞에 둔다(워커가 새 글만 상세 페이지에서 날짜를 보충)
  return [...byId.entries()]
    .map(([url, c]) => ({ c, id: Number(/\/fa\/news\/(\d+)\//.exec(url)?.[1] ?? 0) }))
    .sort((a, b) => b.id - a.id)
    .map((x) => x.c);
}

/* ── 중국군망(81.cn) ───────────────────────────────────────── */

function parseCn81(html: string, pageUrl: string, issuerId: IssuerId): DocCandidate[] {
  const out: DocCandidate[] = [];
  const seen = new Set<string>();
  for (const li of html.matchAll(/<li[^>]*class="[^"]*\barticle\b[^"]*"[^>]*>([\s\S]*?)<\/li>/gi)) {
    const block = li[1]!;
    const href = /<a[^>]+href="([^"]+\.html)"/i.exec(block)?.[1] ?? "";
    const url = absUrl(href, pageUrl);
    if (!url || seen.has(url)) continue;
    const title = plainText(/<div class="title"[^>]*>([\s\S]*?)<\/div>/i.exec(block)?.[1] ?? "");
    const date = isoDay(/<small class="time"[^>]*>([\s\S]*?)<\/small>/i.exec(block)?.[1] ?? "");
    if (!title) continue;
    const c = mkCandidate(issuerId, title, url, date);
    if (!c) continue;
    seen.add(url);
    out.push(c);
  }
  return out;
}

/** HTML 목록 페이지 하나를 당사자 문서 후보로 바꾼다. 파서 종류를 모르면 빈 배열. */
export function parsePartyListPage(
  html: string,
  pageUrl: string,
  issuerId: IssuerId,
  kind: PartyParserKind,
): DocCandidate[] {
  if (!html) return [];
  try {
    if (kind === "telegram") return parseTelegram(html, pageUrl, issuerId);
    if (kind === "kcna") return parseKcna(html, pageUrl, issuerId);
    if (kind === "sepah") return parseSepah(html, pageUrl, issuerId);
    if (kind === "cn81") return parseCn81(html, pageUrl, issuerId);
  } catch {
    return [];
  }
  return [];
}
