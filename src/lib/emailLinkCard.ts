/**
 * 메일 안의 링크를 SNS 링크 미리보기처럼 보이게 하는 카드 — 순수 함수만 둔다(워커·테스트 공용, 앱 별칭(@/) import 금지).
 * 위에 대표 사진, 아래에 주소(도메인)·제목·한 줄 설명·확인 등급이 붙고, 카드 어디를 눌러도 원문으로 간다.
 * 메일 프로그램이 CSS를 거의 못 읽으므로 표(table)와 인라인 스타일만 쓰고, 스타일은 emailTheme에서만 가져온다.
 * 사진은 https 주소만 쓰고, 못 불러오면 글만 남는다.
 */
import { S, a } from "./emailTheme";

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
  /** 카드 맨 아래 링크 이름. 기본 "원문 보기 ↗". 관보 텍스트 아카이브는 "정부 원문 아카이브(텍스트) ↗"로 바꿔 건다 */
  cta?: string;
  /** 관보 문서의 SUMMARY처럼, 원문에 들어가기 전에 읽을 한두 문장 */
  excerpt?: string;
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
  const h = c.imageHeight ?? 170;
  const href = esc(c.href);
  const img = isHttps(c.imageUrl)
    ? `<tr><td ${a("cardImgCell")}><a href="${href}" style="display:block"><img src="${esc(c.imageUrl)}" alt="" width="520" height="${h}" class="cv-cardImg" style="${S.cardImg};height:${h}px"></a></td></tr>`
    : "";
  const badge = c.badge ? `<span ${a("badge")}>${esc(c.badge)}</span>` : "";
  const html =
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ${a("card")}>` +
    img +
    `<tr><td ${a("cardBody")}><a href="${href}" ${a("cardLink")}>` +
    `<div ${a("cardDomain")}>${badge}${esc(domain)}</div>` +
    `<div ${a("cardTitle")}>${esc(c.title)}</div>` +
    (c.desc ? `<div ${a("cardDesc")}>${esc(c.desc)}</div>` : "") +
    (c.excerpt ? `<div ${a("cardExcerpt")}>${esc(c.excerpt)}</div>` : "") +
    (c.meta ? `<div ${a("cardMeta")}>${esc(c.meta)}</div>` : "") +
    `<div ${a("cardCta")}>${esc(c.cta ?? "원문 보기 ↗")}</div>` +
    `</a></td></tr></table>`;
  const text = `- ${c.badge ? `[${c.badge}] ` : ""}${c.title}${c.meta ? ` (${c.meta})` : ""}\n  ${domain} — ${c.href}${c.excerpt ? `\n  ${c.excerpt}` : ""}`;
  return { html, text };
}

/** 작은 카드 여러 장을 두 칸 표로 놓는다(출처 목록용, 사진 주소가 있으면 위에 붙는다). 카드가 없으면 null.
 *  좁은 화면에서는 EMAIL_CSS가 한 칸으로 쌓는다. */
export function linkCardGrid(cards: LinkCardInput[]): { html: string; text: string } | null {
  const made = cards.map((c) => linkCard({ imageHeight: 100, ...c })).filter((x): x is { html: string; text: string } => Boolean(x));
  if (made.length === 0) return null;
  const cells = made.map((m) => `<td width="50%" valign="top" ${a("cell")}>${m.html}</td>`);
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += 2) rows.push(`<tr>${cells[i]}${cells[i + 1] ?? `<td width="50%" ${a("cell")}></td>`}</tr>`);
  return {
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ${a("grid")}>${rows.join("")}</table>`,
    text: made.map((m) => m.text).join("\n"),
  };
}

/** 3층(근거) 상자 — 출처 카드 묶음에 점선 테두리와 작은 라벨을 씌운다 */
export function evidenceBlock(label: string, inner: { html: string; text: string }): { html: string; text: string } {
  return {
    html: `<div ${a("ev")}><div ${a("evLabel")}>${esc(label)}</div>${inner.html}</div>`,
    text: `${label}\n${inner.text}`,
  };
}
