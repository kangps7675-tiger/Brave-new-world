/**
 * 한국 시점 카드(메일·화면)에 붙일 사진 고르기 — 순수 함수(워커·테스트 공용, 앱 별칭 import 금지).
 *  - 기사 사진: RSS가 준 기사 대표 사진. 주제에 맞는 최근 기사만, 같은 사진은 한 번만. 그 기사의 사진이지 현장 사진이 아니다.
 *  - 원문 사진: 우리가 찍어 둔 공식 문서 첫 화면(웹페이지로 된 문서, 우리 서버에서 보여 줘도 되는 발행처만).
 */

export type PhotoNewsRow = { title: string; link: string; source: string; publisher?: string; pubDate: string; imageUrl?: string };
export type PhotoDocRow = { id: string; title: string; issuerName?: string; url: string; fileAvailable?: boolean; fileRendered?: boolean };

export type CardPhoto = { imageUrl: string; href: string; caption: string };

export function pickArticlePhotos(
  news: readonly PhotoNewsRow[],
  topic: RegExp,
  now: number,
  opts: { max?: number; windowDays?: number } = {},
): CardPhoto[] {
  const max = opts.max ?? 6;
  const windowMs = (opts.windowDays ?? 3) * 86_400_000;
  const rows = news
    .map((n) => ({ n, at: Date.parse(n.pubDate) }))
    .filter(({ n, at }) => Number.isFinite(at) && now - at <= windowMs && at <= now + 3_600_000)
    .filter(({ n }) => n.imageUrl && /^https:\/\//i.test(n.imageUrl) && /^https?:\/\//i.test(n.link) && topic.test(n.title))
    .sort((a, b) => b.at - a.at);
  const seen = new Set<string>();
  const out: CardPhoto[] = [];
  for (const { n } of rows) {
    if (seen.has(n.imageUrl!)) continue;
    seen.add(n.imageUrl!);
    out.push({ imageUrl: n.imageUrl!, href: n.link, caption: `${(n.publisher || n.source).trim()}: ${n.title.trim()}` });
    if (out.length >= max) break;
  }
  return out;
}

export function pickDocPhotos(docs: readonly PhotoDocRow[], topic: RegExp, publicBase: string, max = 2): CardPhoto[] {
  const base = publicBase.replace(/\/+$/, "");
  const out: CardPhoto[] = [];
  for (const d of docs) {
    if (!d.fileAvailable || !d.fileRendered || !topic.test(d.title)) continue;
    out.push({
      imageUrl: `${base}/api/official-docs/image/${d.id}`,
      href: d.url,
      caption: `${d.issuerName ? `${d.issuerName} · ` : ""}${d.title.trim()}(공식 문서 첫 화면)`,
    });
    if (out.length >= max) break;
  }
  return out;
}
