/** 연구기관 RSS 한 건. excerpt는 피드가 준 요약 글이고, 인용은 여기서만 따온다. */
export type FeedItem = {
  id: string;
  sourceId: string;
  source: string;
  title: string;
  url: string;
  /** ISO 시각 */
  at: string;
  excerpt: string;
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#8217;/g, "’")
    .replace(/&#8216;/g, "‘")
    .replace(/&#8220;/g, "“")
    .replace(/&#8221;/g, "”")
    .replace(/&#8211;/g, "–")
    .replace(/&#8212;/g, "—")
    .replace(/&#8230;|&hellip;/g, "…")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)));
}

/** 태그와 CDATA를 걷어 낸 글. 엔티티를 먼저 풀어야 이중으로 이스케이프된 태그(&lt;p&gt;)도 걷힌다 */
export function plainText(raw: string): string {
  const unwrapped = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  const once = decodeEntities(unwrapped);
  const stripped = once.replace(/<[^>]+>/g, " ");
  return decodeEntities(stripped).replace(/\s+/g, " ").trim();
}

function tag(block: string, name: string): string {
  const match = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(block);
  return match ? match[1]! : "";
}

/** RFC 822 날짜, 그리고 Crisis Group처럼 "Monday, December 7, 2026 - 13:59"로 쓰는 날짜를 읽는다. 못 읽으면 빈 문자열 */
export function parseFeedDate(raw: string): string {
  const direct = Date.parse(raw);
  if (Number.isFinite(direct)) return new Date(direct).toISOString();
  const match = /([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})(?:\s*-\s*(\d{1,2}):(\d{2}))?/.exec(raw);
  if (!match) return "";
  const month = MONTHS.indexOf(match[1]!.toLowerCase());
  if (month < 0) return "";
  const time = Date.UTC(Number(match[3]), month, Number(match[2]), Number(match[4] ?? 0), Number(match[5] ?? 0));
  return Number.isFinite(time) ? new Date(time).toISOString() : "";
}

const MAX_EXCERPT_CHARS = 3000;

/** 요약 끝에 붙는 "더 읽기"·"~ appeared first on" 같은 군더더기 문장 */
const BOILERPLATE = /(data cut-?off|methodology|appeared first on|the post .{0,200}appeared|read more|continue reading|click here|subscribe|\[…\]|\[&#8230;\])/i;

/** 요약에서 군더더기를 걷어 낸 글. 이 글이 인용의 유일한 출처다 */
export function cleanExcerpt(raw: string): string {
  const text = plainText(raw);
  const sentences = text.split(/(?<=[.!?…])\s+/).filter((s) => s && !BOILERPLATE.test(s));
  return sentences.join(" ").replace(/\s*\[…\]\s*$/, "").trim();
}

/** RSS 2.0 item을 읽는다. 제목·링크·날짜 중 하나라도 없으면 건너뛴다. 요약이 너무 짧으면 content:encoded의 앞부분을 쓴다 */
export function parseFeed(xml: string, source: { id: string; label: string }): FeedItem[] {
  const out: FeedItem[] = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  for (const block of blocks) {
    const title = plainText(tag(block, "title"));
    const url = plainText(tag(block, "link"));
    const at = parseFeedDate(plainText(tag(block, "pubDate")));
    if (!title || !/^https?:\/\//.test(url) || !at) continue;
    // 영어가 아닌 번역판(/es/, /uk/ 같은 언어 길)은 같은 글이 겹쳐 들어오므로 뺀다
    if (/^https?:\/\/[^/]+\/[a-z]{2}\//.test(url)) continue;
    let excerpt = cleanExcerpt(tag(block, "description"));
    if (excerpt.split(/\s+/).length < 25) {
      const body = cleanExcerpt(tag(block, "content:encoded")).slice(0, 1500);
      if (body.length > excerpt.length) excerpt = body;
    }
    // 전문을 통째로 싣는 피드(MERICS 등)가 있어, 인용 후보는 앞부분만 둔다
    excerpt = excerpt.slice(0, MAX_EXCERPT_CHARS);
    out.push({ id: `${source.id}-${url}`, sourceId: source.id, source: source.label, title, url, at, excerpt });
  }
  return out;
}
