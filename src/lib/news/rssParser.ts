import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { isPlausibleArticleImageUrl } from "@/lib/news/imageUrl";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { isTitleEchoSummary } from "@/lib/news/titleEcho";
export type RawRssItem = {
  title: string;
  link: string;
  pubDate: string;
  category?: string;
  publisher?: string;
  /**
   * 발행 매체의 홈 주소 — 구글 뉴스 피드는 `<source url="https://www.koreatimes.co.kr">`로 실제 매체를 준다.
   * 글 주소(link)가 news.google.com 이라 주소로는 매체를 못 가리므로 판정이 이 값으로 매체를 본다.
   */
  publisherUrl?: string;
  imageUrl?: string;
  /** 사진 설명 — 지명 추출 전용. 표시·재배포하지 않는다 */
  imageCaption?: string;
  summary?: string;
};

function decodeEntities(text: string): string {
  return decodeHtmlEntities(text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).trim();
}

function tagContent(block: string, tag: string): string {
  const cdata = new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>`, "i");
  const plain = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = block.match(cdata) || block.match(plain);
  return match ? decodeEntities(match[1]) : "";
}

function atomLink(block: string): string {
  const hrefMatch = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*\/?>/i);
  if (hrefMatch) return hrefMatch[1];
  return tagContent(block, "link");
}

function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

/**
 * RSS 본문 스니펫 상한 — **저작권 정책 상수. 올리지 말 것.**
 *
 * 타 매체 기사 본문의 재현 범위를 인용 관행 안에 묶어두기 위한 값이다.
 * 짧은 속보는 1000자면 사실상 전문(全文)이 되고, 여기에 한국어 번역까지
 * 얹으면 2차적저작물 작성(저작권법 제22조)에 해당해 인용(제28조) 항변이
 * 어려워진다. Telegram 측 `TELEGRAM_SNIPPET_MAX_CHARS = 280` 과 같은 사상.
 *
 * @see docs/copyright-audit-2026-08-01.md — R-3
 * @see docs/copyright-checklist.md
 */
const RSS_BODY_SNIPPET_MAX = 220;
/** 피드당 파싱 상한 — "한 사건, 여러 관점"용 재료 확보 (기존 15) */
const PER_FEED_MAX_ITEMS = 40; // 모바일 홈·전체 풀링 확대

/**
 * 요약 자르기 — 글자 수로 끊으면 낱말·문장 한가운데서 잘려 번역도 「서쪽은…」처럼 끊긴다(2026-12-23 19차 점검).
 * 상한 안에서 마지막 문장 끝(마침표·물음표·느낌표 + 빈칸)이 100자 넘게 남으면 거기서 끊고 말줄임표를 붙이지 않는다.
 * 문장 끝이 없으면 마지막 빈칸(낱말 경계)에서 끊는다. 상한(220자, 저작권 인용 범위)은 그대로다.
 */
export function truncateSummary(text: string, max = RSS_BODY_SNIPPET_MAX): string {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  const head = clean.slice(0, max - 1);
  let sentenceEnd = -1;
  const re = /[.!?。！？](?=["'”’)\]]?\s)/g;
  for (let m = re.exec(head); m; m = re.exec(head)) sentenceEnd = m.index + 1;
  if (sentenceEnd >= 100) return head.slice(0, sentenceEnd).trim();
  const space = head.lastIndexOf(" ");
  const cut = space >= Math.floor(max * 0.6) ? head.slice(0, space) : head;
  return `${cut.replace(/[\s,;:—–-]+$/, "").trim()}…`;
}

function isImageUrl(url: string): boolean {
  if (!url) return false;
  if (!/^https?:\/\//i.test(url) && !url.startsWith("//")) return false;
  return true;
}

/**
 * 피드가 준 이미지 주소 하나 — 사진으로 쓸 만한 것만 남긴다.
 * enclosure에 로고를 넣는 피드, description 첫 `<img>`가 언론사 아이콘인 피드가 흔하다.
 * 걸러 두지 않으면 그 로고가 기사 사진으로 카드에 올라간다(`@/lib/news/imageUrl`).
 */
function photoCandidate(url: string | undefined): string | undefined {
  if (!url) return undefined;
  // 피드 XML 안의 주소는 `&amp;`로 이스케이프돼 온다. 그대로 쓰면 서명 쿼리가 깨져 사진이 안 뜬다
  const trimmed = decodeHtmlEntities(url).trim();
  if (!trimmed) return undefined;
  const absolute = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
  return isPlausibleArticleImageUrl(absolute) ? absolute : undefined;
}

/** 태그 속성 하나 — 따옴표 종류와 대소문자를 가리지 않는다 */
function attrOf(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
  const value = m ? (m[1] ?? m[2]) : undefined;
  return value === undefined ? undefined : value.trim();
}

function pixelsOf(value: string | undefined): number | undefined {
  if (!value || !/^\d{1,5}(?:px)?$/i.test(value)) return undefined;
  const n = parseInt(value, 10);
  return n > 0 ? n : undefined;
}

/** 이 크기보다 작다고 밝힌 그림은 아이콘·이모지·썸네일이다 */
const FEED_IMG_MIN_WIDTH = 240;
const FEED_IMG_MIN_HEIGHT = 140;
/** 본문 `<img>`는 크기를 느슨하게 본다. 속성이 없으면 통과, 있으면 이 값 아래는 아이콘이다 */
const BODY_IMG_MIN_WIDTH = 150;
const BODY_IMG_MIN_HEIGHT = 100;

/** 그림 자리에 올리면 안 되는 본문 `<img>`의 class·alt·id·title 낱말 */
const BODY_IMG_CHROME = /\b(?:emoji|smiley|wp-smiley|avatar|gravatar|logo|icon|badge|button|share|sharing|sprite|advert|sponsored)\b/i;

type FeedImageCandidate = { url: string; width: number; order: number };

/**
 * 피드가 준 첨부(enclosure·media:content·media:thumbnail) 중 사진 후보를 모은다.
 * 오디오·비디오·문서이거나 크기를 작다고 밝힌 것은 뺀다. 여럿이면 가장 큰 쪽을 고른다.
 */
function mediaCandidates(block: string): FeedImageCandidate[] {
  const out: FeedImageCandidate[] = [];
  let order = 0;
  for (const m of block.matchAll(/<(enclosure|media:content|media:thumbnail)\b([^>]*?)\/?>/gi)) {
    const attrs = m[2] ?? "";
    const raw = attrOf(attrs, "url");
    if (!raw || !isImageUrl(raw)) continue;
    const type = attrOf(attrs, "type")?.toLowerCase();
    if (type && !type.startsWith("image/")) continue;
    const medium = attrOf(attrs, "medium")?.toLowerCase();
    if (medium && medium !== "image") continue;
    const width = pixelsOf(attrOf(attrs, "width"));
    const height = pixelsOf(attrOf(attrs, "height"));
    if ((width !== undefined && width < FEED_IMG_MIN_WIDTH) || (height !== undefined && height < FEED_IMG_MIN_HEIGHT)) continue;
    const ok = photoCandidate(raw);
    if (ok) out.push({ url: ok, width: width ?? 0, order: order++ });
  }
  return out;
}

/** 본문 HTML의 `<img>` 중 사진 후보. 아이콘·이모지·아바타·작은 그림은 뺀다 */
function bodyImageCandidates(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const width = pixelsOf(attrOf(tag, "width"));
    const height = pixelsOf(attrOf(tag, "height"));
    if ((width !== undefined && width < BODY_IMG_MIN_WIDTH) || (height !== undefined && height < BODY_IMG_MIN_HEIGHT)) continue;
    const label = `${attrOf(tag, "class") ?? ""} ${attrOf(tag, "alt") ?? ""} ${attrOf(tag, "id") ?? ""} ${attrOf(tag, "title") ?? ""}`;
    if (BODY_IMG_CHROME.test(label)) continue;
    // 지연 로딩 피드는 src에 투명 gif를 두고 진짜 주소를 data-src에 둔다
    const src =
      attrOf(tag, "data-src") ?? attrOf(tag, "data-lazy-src") ?? attrOf(tag, "data-original") ?? attrOf(tag, "src");
    const ok = photoCandidate(src);
    if (ok) out.push(ok);
  }
  return out;
}

function extractImageUrl(block: string, description: string): string | undefined {
  const media = mediaCandidates(block);
  if (media.length > 0) {
    // 가장 넓은 것. 크기를 밝히지 않은 것끼리는 피드가 먼저 적은 순서
    media.sort((a, b) => b.width - a.width || a.order - b.order);
    return media[0]!.url;
  }

  const contentEncoded = tagContent(block, "content:encoded") || tagContent(block, "content");
  for (const html of [description, contentEncoded]) {
    const found = bodyImageCandidates(html)[0];
    if (found) return found;
  }
  return undefined;
}

/** 사진 설명 상한 — 요약과 같은 인용 한도 안에서만 보관한다 */
const IMAGE_CAPTION_MAX = 200;

/**
 * 사진 설명(캡션) — 「위치로 가기」 지명 추출 재료.
 * media:description / media:title / figcaption / img alt 순. 표시용 본문이 아니다.
 */
function extractImageCaption(block: string, description: string): string | undefined {
  const candidates: string[] = [
    tagContent(block, "media:description"),
    tagContent(block, "media:title"),
    tagContent(block, "media:text"),
  ];
  const html = description || tagContent(block, "content:encoded") || tagContent(block, "content");
  const figcaption = html.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
  if (figcaption) candidates.push(figcaption[1]);
  const alt = html.match(/<img[^>]+alt=["']([^"']{8,})["']/i);
  if (alt) candidates.push(alt[1]);

  for (const raw of candidates) {
    const plain = stripHtml(raw ?? "").trim();
    if (plain.length >= 8) return truncateSummary(plain, IMAGE_CAPTION_MAX);
  }
  return undefined;
}

function extractSummary(block: string, title: string): string | undefined {
  /*
   * 순서가 곧 저작권 정책이다 — **뒤집지 말 것.**
   *
   * `description` / `summary` 는 매체가 "요약용으로 배포하라"고 스스로 넣은 필드다.
   * `content:encoded` 는 RSS 규격상 **기사 전문(full text)** 이 들어가는 자리이므로
   * 최후순위로 내린다. 전문 필드를 1순위로 고르는 것은 "더 많은 본문을 가져오는"
   * 의도적 설계로 읽히고, 분쟁 시 인용 항변을 약화시킨다.
   *
   * @see docs/copyright-audit-2026-08-01.md — R-3
   */
  const description =
    tagContent(block, "description") ||
    tagContent(block, "summary") ||
    tagContent(block, "content") ||
    tagContent(block, "content:encoded");

  if (!description) return undefined;

  const plain = stripHtml(description);
  if (!plain || plain.toLowerCase() === title.toLowerCase()) return undefined;
  // 구글 뉴스 묶음 피드의 「제목 매체이름」 요약은 정보가 없다(번역하면 매체 이름까지 옮겨진다)
  if (isTitleEchoSummary(plain, title, [feedItemSource(block).name])) return undefined;
  return truncateSummary(plain, RSS_BODY_SNIPPET_MAX);
}

/**
 * RSS `<source url="…">매체 이름</source>` — 구글 뉴스 같은 모음 피드가 실제 발행 매체를 적는 자리.
 * 주소는 http(s) 절대 주소일 때만 받는다.
 */
function feedItemSource(block: string): { name?: string; url?: string } {
  const m = block.match(/<source\b([^>]*)>([\s\S]*?)<\/source>/i);
  if (!m) return {};
  const rawUrl = attrOf(m[1] ?? "", "url");
  const url = rawUrl ? decodeHtmlEntities(rawUrl).trim() : "";
  const name = decodeEntities(m[2] ?? "");
  return {
    ...(name ? { name } : {}),
    ...(/^https?:\/\/[^\s/]+/i.test(url) ? { url } : {}),
  };
}

/**
 * 「제목 - 꼬리」의 꼬리가 매체 이름처럼 보이는가. 매체 자체 피드의 제목에도 « - »가 들어가,
 * JPost 제목 끝 「- report」가 발행처 «report»가 되어 독립 출처 하나로 세어지고 Walla 제목 조각
 * 「…פרסום ראשון」(첫 보도)이 발행처 칸에 들어갔다(2026-12-23 재점검). 그런 꼬리는 제목에 남긴다.
 */
const GENERIC_TAIL_RE =
  /^(?:report|reports|analysis|opinion|op-?ed|editorial|commentary|live|live updates?|updates?|explainer|video|watch|photos?|exclusive|breaking|sources?|official|podcast|interview|review|first publication|פרסום ראשון|בלעדי|דיווח|تقرير|عاجل)$/i;

/** 출처 칸에 들어가면 안 되는 일반 낱말인가(report·analysis·live 등) — 편집 데스크(`newsDesk.ts`)도 쓴다 */
export function isGenericOutletWord(raw: string | null | undefined): boolean {
  return GENERIC_TAIL_RE.test((raw ?? "").trim());
}

export function looksLikeOutletName(rawTail: string): boolean {
  const tail = rawTail.trim();
  if (!tail || tail.length > 60) return false;
  if (/^[…."'“‘(]/.test(tail)) return false;
  if (tail.split(/\s+/).length > 7) return false;
  // 히브리·아랍 문자 꼬리가 네 낱말 이상이면 매체 이름이 아니라 제목 조각이다
  // (2026-12-23 9차 점검: Walla 「…- כעת מתקיימת פגישת הצוותים המצומצמים」가 영어판 「같이 보도한 곳」에 들어갔다)
  if (/[\u0590-\u06FF]/.test(tail) && tail.split(/\s+/).length >= 4) return false;
  return !GENERIC_TAIL_RE.test(tail);
}

export function parseRssXml(xml: string): RawRssItem[] {
  if (xml.trimStart().startsWith("<!DOCTYPE") || xml.trimStart().startsWith("<html")) {
    return [];
  }

  const items: RawRssItem[] = [];
  const blocks = Array.from(xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)).map((m) => m[1]);
  const entries =
    blocks.length > 0
      ? blocks
      : Array.from(xml.matchAll(/<entry[\s>]([\s\S]*?)<\/entry>/gi)).map((m) => m[1]);

  for (const block of entries.slice(0, PER_FEED_MAX_ITEMS)) {
    let title = tagContent(block, "title");
    // 피드 원문 주소는 http(s) 만 싣는다 — javascript:/data: 링크가 화면·메일로 흐르지 않게.
    const link = safeHttpUrl(atomLink(block)) ?? "";
    const pubDate =
      tagContent(block, "pubDate") ||
      tagContent(block, "published") ||
      tagContent(block, "updated");
    const category = tagContent(block, "category") || undefined;
    const description = tagContent(block, "description");

    if (!title) continue;

    let publisher: string | undefined;
    const dashIdx = title.lastIndexOf(" - ");
    if (dashIdx > 20 && looksLikeOutletName(title.slice(dashIdx + 3))) {
      publisher = title.slice(dashIdx + 3).trim();
      title = title.slice(0, dashIdx).trim();
    }
    // 섹션 꼬리 — 「… | World News」(Hindustan Times). 매체 이름을 뗀 뒤 남는 섹션 이름은 기사 내용이 아니다(2026-12-23 10차 점검)
    title = title.replace(SECTION_TAIL_RE, "").trim();
    const source = feedItemSource(block);
    if (!publisher && source.name) publisher = source.name;
    const sourceUrl = safeHttpUrl(source.url);

    items.push({
      title,
      link,
      pubDate,
      category,
      publisher,
      ...(sourceUrl ? { publisherUrl: sourceUrl } : {}),
      imageUrl: extractImageUrl(block, description),
      imageCaption: extractImageCaption(block, description),
      summary: extractSummary(block, title),
    });
  }

  return items;
}

/** 제목 끝 섹션 이름 꼬리: 「 | World News」「 | India News」「 | Opinion」 */
export const SECTION_TAIL_RE = /\s+\|\s+(?:[A-Z][A-Za-z]+\s){0,2}(?:News|Opinion|Analysis)\s*$/;

export async function fetchRssFeed(
  url: string,
  timeoutMs = 5000,
): Promise<RawRssItem[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "User-Agent": "StraitDesk/1.0 RSS Reader",
        Accept: "application/rss+xml, application/xml, text/xml, */*",
      },
      redirect: "follow",
    });
    if (!res.ok) return [];
    const text = await res.text();
    return parseRssXml(text);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
