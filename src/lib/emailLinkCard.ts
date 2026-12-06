/**
 * 메일 안의 링크를 SNS 링크 미리보기처럼 보이게 하는 카드 — 순수 함수만 둔다(워커·테스트 공용, 앱 별칭(@/) import 금지).
 * 위에 대표 사진, 아래에 주소(도메인)·제목·한 줄 설명·확인 등급이 붙고, 카드 어디를 눌러도 원문으로 간다.
 * 메일 프로그램이 CSS를 거의 못 읽으므로 표(table)와 인라인 스타일만 쓴다. 사진은 https 주소만 쓰고, 못 불러오면 글만 남는다.
 */

export type LinkCardInput = {
  href: string;
  title: string;
  /** 비우면 href에서 뽑는다 */
  domain?: string;
  desc?: string;
  /** https 사진 주소. 없으면 사진 없는 카드 */
  imageUrl?: string;
  /** "공식 문서", "공식 출처", "보도" 같은 짧은 표 */
  badge?: string;
  /** "1시간 전 · 예시통신"처럼 한 줄 부가 정보 */
  meta?: string;
  /** 사진 높이(px). 기본 170 */
  imageHeight?: number;
};

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

const isHttp = (u: string) => /^https?:\/\//i.test(u);
const isHttps = (u?: string): u is string => typeof u === "string" && /^https:\/\//i.test(u);

/** 링크가 http(s)가 아니면 카드를 만들지 않는다(null) */
export function linkCard(c: LinkCardInput): { html: string; text: string } | null {
  if (!isHttp(c.href) || !c.title.trim()) return null;
  const domain = c.domain ?? domainOf(c.href);
  const img = isHttps(c.imageUrl)
    ? `<tr><td style="padding:0;line-height:0"><a href="${esc(c.href)}" style="display:block"><img src="${esc(c.imageUrl)}" alt="" width="520" height="${c.imageHeight ?? 170}" style="display:block;width:100%;height:${c.imageHeight ?? 170}px;object-fit:cover;object-position:top;border:0;background:#e9e4d2"></a></td></tr>`
    : "";
  const badge = c.badge
    ? `<span style="display:inline-block;margin-right:6px;padding:0 6px;border-radius:3px;background:#e4ecf4;color:#1f4e79;font-size:11px;font-weight:700">${esc(c.badge)}</span>`
    : "";
  const html =
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border:1px solid #d9d2bd;border-radius:8px;overflow:hidden;margin:8px 0;background:#f7f5ee">` +
    img +
    `<tr><td style="padding:8px 10px"><a href="${esc(c.href)}" style="display:block;text-decoration:none;color:#111">` +
    `<div style="font-size:11px;letter-spacing:.03em;color:#777;text-transform:uppercase">${badge}${esc(domain)}</div>` +
    `<div style="font-size:14px;font-weight:700;line-height:1.4;margin-top:2px;color:#111">${esc(c.title)}</div>` +
    (c.desc ? `<div style="font-size:12px;line-height:1.45;color:#555;margin-top:2px">${esc(c.desc)}</div>` : "") +
    (c.meta ? `<div style="font-size:12px;color:#666;margin-top:3px">${esc(c.meta)}</div>` : "") +
    `<div style="font-size:12px;color:#1f4e79;font-weight:600;margin-top:4px">원문 보기 ↗</div>` +
    `</a></td></tr></table>`;
  const text = `- ${c.badge ? `[${c.badge}] ` : ""}${c.title}${c.meta ? ` (${c.meta})` : ""}\n  ${domain} — ${c.href}`;
  return { html, text };
}

/** 작은 카드 여러 장을 두 칸 표로 놓는다(출처 목록용, 사진 주소가 있으면 위에 붙는다). 카드가 없으면 null */
export function linkCardGrid(cards: (LinkCardInput)[], heading?: string): { html: string; text: string } | null {
  const made = cards.map((c) => ({ c, card: linkCard({ imageHeight: 100, ...c }) })).filter((x) => x.card);
  if (made.length === 0) return null;
  const cells = made.map((x) => `<td width="50%" valign="top" style="padding:0 4px">${x.card!.html}</td>`);
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += 2) rows.push(`<tr>${cells[i]}${cells[i + 1] ?? '<td width="50%"></td>'}</tr>`);
  return {
    html:
      (heading ? `<div style="font-size:12px;font-weight:700;color:#555;margin:8px 0 0">${esc(heading)}</div>` : "") +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${rows.join("")}</table>`,
    text: (heading ? `${heading}\n` : "") + made.map((x) => x.card!.text).join("\n"),
  };
}
