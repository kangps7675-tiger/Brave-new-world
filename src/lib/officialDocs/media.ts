import { decodeHtmlEntities } from "@/lib/htmlEntities";

/**
 * 공식 피드가 직접 싣는 사진·영상 주소만 안전하게 뽑는다.
 *
 * 지키는 것
 *  - `https://` 주소만 남긴다. `http://`, `javascript:`, `data:`, `blob:`, 자격 증명이 붙은 주소는 버린다.
 *  - 주소를 지어내지 않는다. 피드 항목이 준 `<enclosure>`·`<media:content>`·`<media:thumbnail>`·
 *    Atom `<link rel="enclosure">`와, 발행처가 요약문 안에 직접 넣은 `<img>`만 읽는다.
 *  - 이미지·영상으로 종류가 확인되는 것만 미디어로 본다(형식 `type`/`medium` 또는 파일 확장자).
 *  - 같은 주소가 여러 태그에 나와도 한 번만 쓴다.
 */

export type FeedMediaType = "image" | "video";

export type FeedMedia = {
  mediaUrl?: string;
  mediaType?: FeedMediaType;
  mediaThumbUrl?: string;
};

const VIDEO_EXT_RE = /\.(?:mp4|m4v|webm|mov|m3u8)(?:$|[?#])/i;
const IMAGE_EXT_RE = /\.(?:jpe?g|png|webp|gif|avif)(?:$|[?#])/i;
const BUTTON_EXT_RE = /\.(?:html?|php|aspx?|jsp|pdf|zip|docx?|xlsx?)(?:$|[?#])/i;
/** 발행처가 공식 글 안에 끼워 넣는 영상 embed 호스트만 허용한다 */
const OFFICIAL_VIDEO_EMBED_HOST_RE = /^(?:www\.)?(?:youtube\.com|youtube-nocookie\.com|player\.vimeo\.com)$/i;

/** 원문 미디어 주소로 쓸 수 있는가 — https만 허용하고 자격 증명·제어문자를 막는다. */
export function safeFeedMediaUrl(raw: string | null | undefined): string | null {
  const value = decodeHtmlEntities((raw ?? "").trim()).replace(/^['"]|['"]$/g, "");
  if (!value || /[\u0000-\u001f\u007f\s]/.test(value)) return null;
  if (!/^https:\/\//i.test(value)) return null;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (!parsed.hostname || parsed.username || parsed.password) return null;
  return parsed.toString();
}

function attrsOf(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tag)) !== null) {
    out[m[1]!.toLowerCase()] = decodeHtmlEntities((m[2] ?? m[3] ?? m[4] ?? "").trim());
  }
  return out;
}

function kindOf(url: string, mime = "", medium = ""): FeedMediaType | null {
  const type = mime.toLowerCase();
  const mid = medium.toLowerCase();
  if (type.startsWith("video/") || mid === "video" || VIDEO_EXT_RE.test(url)) return "video";
  if (type.startsWith("image/") || mid === "image") return "image";
  if (BUTTON_EXT_RE.test(url)) return null;
  if (IMAGE_EXT_RE.test(url)) return "image";
  return null;
}

function tagsOf(block: string, nameRe: string): string[] {
  const re = new RegExp(`<${nameRe}\\b[^>]*>`, "gi");
  return ((block ?? "").match(re) ?? []).slice(0, 12);
}

function firstThumb(block: string): string | null {
  for (const tag of tagsOf(block, "media:thumbnail")) {
    const a = attrsOf(tag);
    const url = safeFeedMediaUrl(a.url ?? a.href);
    if (url) return url;
  }
  return null;
}

/**
 * RSS/Atom 항목 하나에서 미디어를 뽑는다. 미디어가 없으면 빈 객체다.
 * 우선순위: 영상(media:content·enclosure·atom enclosure) → 사진(enclosure·media:content·요약문 안 img).
 */
export function extractFeedMedia(block: string): FeedMedia {
  const images: string[] = [];
  const videos: string[] = [];
  const push = (list: string[], url: string | null) => {
    if (url && !list.includes(url)) list.push(url);
  };

  // 1) RSS <enclosure url type>
  for (const tag of tagsOf(block, "enclosure")) {
    const a = attrsOf(tag);
    const url = safeFeedMediaUrl(a.url);
    if (!url) continue;
    const kind = kindOf(url, a.type ?? "", a.medium ?? "");
    if (kind === "video") push(videos, url);
    else if (kind === "image") push(images, url);
  }

  // 2) Media RSS <media:content url type medium>
  for (const tag of tagsOf(block, "media:content")) {
    const a = attrsOf(tag);
    const url = safeFeedMediaUrl(a.url);
    if (!url) continue;
    const kind = kindOf(url, a.type ?? "", a.medium ?? "");
    if (kind === "video") push(videos, url);
    else if (kind === "image") push(images, url);
  }

  // 3) Atom <link rel="enclosure" href type>
  for (const tag of tagsOf(block, "link")) {
    const a = attrsOf(tag);
    if ((a.rel ?? "").toLowerCase() !== "enclosure") continue;
    const url = safeFeedMediaUrl(a.href ?? a.url);
    if (!url) continue;
    const kind = kindOf(url, a.type ?? "", "");
    if (kind === "video") push(videos, url);
    else if (kind === "image") push(images, url);
  }

  // 4) 발행처가 요약문·본문(description/summary/content:encoded) 안에 직접 넣은 <img>·<video>·공식 영상 embed
  const desc = /<(?:description|summary|content:encoded)\b[^>]*>([\s\S]*?)<\/(?:description|summary|content:encoded)>/i.exec(block)?.[1] ?? "";
  if (desc) {
    const html = decodeHtmlEntities(desc.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"));
    for (const m of html.matchAll(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi)) {
      const url = safeFeedMediaUrl(m[1] ?? m[2] ?? m[3]);
      if (url && IMAGE_EXT_RE.test(url)) push(images, url);
    }
    for (const m of html.matchAll(/<video\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi)) {
      const url = safeFeedMediaUrl(m[1] ?? m[2] ?? m[3]);
      if (url && kindOf(url, "video/", "") === "video") push(videos, url);
    }
    for (const m of html.matchAll(/<(?:iframe|embed)\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi)) {
      const url = safeFeedMediaUrl(m[1] ?? m[2] ?? m[3]);
      if (url && OFFICIAL_VIDEO_EMBED_HOST_RE.test(new URL(url).hostname)) push(videos, url);
    }
  }

  const thumb = firstThumb(block);
  if (videos.length > 0) {
    return {
      mediaUrl: videos[0],
      mediaType: "video",
      ...(thumb ?? images[0] ? { mediaThumbUrl: thumb ?? images[0] } : {}),
    };
  }
  if (images.length > 0) {
    return {
      mediaUrl: images[0],
      mediaType: "image",
      ...(thumb ? { mediaThumbUrl: thumb } : {}),
    };
  }
  return {};
}
