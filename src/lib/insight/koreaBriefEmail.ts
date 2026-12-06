import type { BriefDoc, BriefNews, BriefSection, Implication, KoreaBrief } from "./koreaBrief";
import type { EmailRef } from "./koreaCardEmail";
import { esc, linkCard, linkCardGrid, type LinkCardInput } from "../emailLinkCard";

/**
 * 「한국 시사점 브리핑」을 메일 본문(텍스트·HTML)으로 만든다 — 순수 함수만 둔다(워커·테스트 공용, 앱 별칭(@/) import 금지).
 * 전선별 최근 뉴스(사진 썸네일 포함)와 외교·공식 문서(과거 근거 포함)에 한국 시사점을 묶는다.
 * 메일은 스크립트·외부 CSS가 막혀서 표(table)와 인라인 스타일로만 짠다. 모든 기사·문서·출처는 SNS 링크 미리보기 같은 카드(사진·도메인·제목·원문 보기)로 나가고 카드 전체가 링크다.
 * 새 소식이 없는 전선은 없다고 적고 시사점을 싣지 않는다. 한국어만 지원한다.
 */

export type BriefEmailOpts = {
  /** 우리 사이트 주소 — 보관 원본·원문 첫 화면 사진의 절대 주소를 만든다 */
  publicBase: string;
  resolve: (id: string) => EmailRef | null;
  /** 경제·산업 카드(수출통제 등). headline은 요약 칸에 한 줄로 들어갈 핵심 문장(카드 본문에서 가져온 것만) */
  /** 링크 주소 → 대표 사진(og:image 등). 기사·문서·출처 카드에 사진이 없을 때 채운다 */
  images?: Record<string, string>;
  economy?: { id: string; title: string; headline: string; body: { text: string; html: string } }[];
};

const NAV_COLOR = "#1f4e79";
const anchor = (id: string) => `<a id="sec-${id}" name="sec-${id}" style="display:block;height:0;line-height:0;font-size:0"></a>`;
const toTop = `<p style="margin:6px 0 0;text-align:right;font-size:11px"><a href="#top" style="color:#777;text-decoration:none">↑ 맨 위 요약으로</a></p>`;

const httpsUrl = (u?: string): u is string => typeof u === "string" && /^https:\/\//i.test(u);
const absUrl = (base: string, path?: string) => (path ? `${base.replace(/\/+$/, "")}${path}` : undefined);

/** 기사 하나 — SNS 링크 미리보기처럼 사진·도메인·제목·원문 보기를 한 카드로 */
function newsRow(n: BriefNews, images: Record<string, string> = {}): { text: string; html: string } {
  const c = linkCard({ href: n.link, title: n.title, imageUrl: n.imageUrl ?? images[n.link], meta: `${n.source} · ${n.age}`, badge: "보도" });
  if (!c) return { text: `- ${n.title} (${n.source} · ${n.age})`, html: "" };
  return c;
}

function docRow(d: BriefDoc, base: string, images: Record<string, string> = {}): { text: string; html: string } {
  const photo = absUrl(base, d.photoUrl) ?? images[d.link];
  const file = absUrl(base, d.fileUrl);
  const when = d.past ? `${d.date} · 과거 근거 · ${d.age}` : `${d.date} · ${d.age}`;
  const main = linkCard({ href: d.link, title: d.title, imageUrl: photo, badge: "공식 문서", meta: `${d.issuer} · ${when}`, imageHeight: 150 });
  const kept = file && httpsUrl(file) ? linkCard({ href: file, title: "우리가 보관한 원본", badge: "보관본", desc: d.title }) : null;
  return {
    text: `${main?.text ?? `- [공식 문서] ${d.title} (${d.issuer} · ${when})`}${kept ? `\n${kept.text}` : ""}`,
    html: `${main?.html ?? ""}${kept ? kept.html : ""}`,
  };
}

/** 텍스트판에서 문장 끝에 붙이는 출처 주소 */
function refText(ids: string[], resolve: BriefEmailOpts["resolve"]): string {
  return ids
    .map((id) => resolve(id))
    .filter((r): r is EmailRef => Boolean(r))
    .map((r) => ` [${r.confidence === "verified" ? "공식" : "보도"}: ${r.url}]`)
    .join("");
}

/** 시사점이 기댄 출처를 카드로 모은다(주소 중복 제거). 순서는 처음 인용된 순서 */
function refCards(ids: string[], resolve: BriefEmailOpts["resolve"], images: Record<string, string> = {}): { text: string; html: string } | null {
  const seen = new Set<string>();
  const cards: LinkCardInput[] = [];
  for (const id of ids) {
    const r = resolve(id);
    if (!r || seen.has(r.url)) continue;
    seen.add(r.url);
    cards.push({
      href: r.url,
      imageUrl: images[r.url],
      title: r.label ?? r.sourceName,
      desc: r.label ? r.sourceName : undefined,
      badge: r.confidence === "verified" ? "공식 출처" : "보도",
      meta: `확인 ${r.retrievedAt}`,
    });
  }
  return linkCardGrid(cards, "근거 출처");
}

function implication(imp: Implication, resolve: BriefEmailOpts["resolve"], images: Record<string, string> = {}): { text: string; html: string } {
  const text: string[] = [`  ▶ 한국에 미치는 시사점 · ${imp.title}`];
  const html: string[] = [
    `<div style="margin:8px 0 14px;padding:10px 12px;background:#f1eddc;border-radius:8px"><div style="font-size:14px;font-weight:700;margin-bottom:4px">한국에 미치는 시사점 · ${esc(imp.title)}</div>`,
  ];
  for (const f of imp.facts) {
    text.push(`  (사실) ${f.text}${refText(f.refs, resolve)}`);
    html.push(`<p style="margin:5px 0;font-size:13px;line-height:1.5"><span style="font-size:11px;font-weight:700;color:#1f5b3a">사실</span> ${esc(f.text)}</p>`);
  }
  for (const [label, color, s] of [["얻을 수 있는 것", "#1f5b3a", imp.gain], ["잃을 수 있는 것", "#9a2f1d", imp.risk]] as const) {
    text.push(`  ${label}`, `  (판단 · 확신도 ${s.confidence}) ${s.text}${refText(s.refs, resolve)}`);
    html.push(
      `<div style="margin:6px 0;padding:6px 10px;background:#fff;border-left:3px solid ${color};border-radius:4px"><div style="font-size:11px;font-weight:700;color:${color}">${label}</div><div style="font-size:13px;line-height:1.5"><span style="font-size:11px;font-weight:700;color:#8a5a12">판단 · 확신도 ${s.confidence}</span> ${esc(s.text)}</div></div>`,
    );
  }
  text.push(`  지켜볼 신호: ${imp.watch}`);
  html.push(`<p style="margin:6px 0 0;font-size:12px;color:#444"><strong>지켜볼 신호</strong> · ${esc(imp.watch)}</p>`);
  const cards = refCards([...imp.facts.flatMap((f) => f.refs), ...imp.gain.refs, ...imp.risk.refs], resolve, images);
  if (cards) {
    text.push(`  ${cards.text.replace(/\n/g, "\n  ")}`);
    html.push(cards.html);
  }
  html.push(`</div>`);
  return { text: text.join("\n"), html: html.join("") };
}

function sectionBlock(s: BriefSection, opts: BriefEmailOpts): { text: string; html: string } {
  const text: string[] = [`■ ${s.title} — ${s.subtitle}`];
  const html: string[] = [
    `<h2 style="font-size:16px;margin:20px 0 4px;border-bottom:2px solid #2a1c0a;padding-bottom:3px">${esc(s.title)} <span style="font-size:12px;font-weight:400;color:#777">${esc(s.subtitle)}</span></h2>`,
  ];
  if (s.news.length === 0) {
    const q = "최근 72시간 안에 새 소식이 없습니다. 옛 기사로 채우지 않았습니다.";
    text.push(q);
    html.push(`<p style="margin:6px 0;font-size:13px;color:#777">${q}</p>`);
  }
  for (const n of s.news) {
    const r = newsRow(n, opts.images);
    text.push(r.text);
    html.push(r.html);
  }
  for (const d of s.docs) {
    const r = docRow(d, opts.publicBase, opts.images);
    text.push(r.text);
    html.push(r.html);
  }
  if (s.implication) {
    const i = implication(s.implication, opts.resolve, opts.images);
    text.push(i.text);
    html.push(i.html);
  }
  return { text: text.join("\n"), html: html.join("") };
}

/** 한 줄 요약 — 새 소식이 있으면 가장 새로운 기사 제목과 시사점 제목, 없으면 없다고 적는다 */
function sectionSummary(s: BriefSection): string {
  if (s.news.length === 0) return "최근 72시간 새 소식 없음";
  const head = s.news[0].title;
  return `새 소식 ${s.news.length}건 — ${head}${s.implication ? ` ▸ 한국에는: ${s.implication.title}` : ""}`;
}

/** 전선별 뉴스·경제 카드·외교 문서·한국 시사점을 두괄식으로(맨 위 요약 + 책갈피, 이어서 분야별 본문) 만든 메일 구역. 보여 줄 것이 전혀 없으면 null */
export function renderKoreaBriefEmail(brief: KoreaBrief, opts: BriefEmailOpts): { text: string; html: string } | null {
  const economy = opts.economy ?? [];
  const hasAny = economy.length > 0 || brief.sections.some((s) => s.active) || brief.diplomacy.docs.length > 0;
  if (!hasAny) return null;

  type Row = { id: string; label: string; line: string };
  const rows: Row[] = [
    ...economy.map((e) => ({ id: e.id, label: `경제 · ${e.title}`, line: e.headline })),
    ...brief.sections.map((s) => ({ id: s.id, label: s.title, line: sectionSummary(s) })),
    {
      id: "diplomacy",
      label: "외교·공식 문서",
      line: brief.diplomacy.docs.length ? `공식 문서 ${brief.diplomacy.docs.length}건 — ${brief.diplomacy.docs[0].title}` : "받아 둔 공식 문서 없음",
    },
  ];

  const text: string[] = ["■■ 한국 시사점 브리핑 — 한눈에 보기"];
  const html: string[] = [
    `<a id="top" name="top" style="display:block;height:0;line-height:0;font-size:0"></a>`,
    `<h2 style="font-size:18px;margin:22px 0 2px">한국 시사점 브리핑</h2><p style="margin:0 0 8px;font-size:12px;color:#8a5a12">우리의 해석 · 검수 전 · 뉴스는 72시간 안의 것만, 공식 문서는 과거 사례도 날짜와 함께</p>`,
  ];

  // 1) 두괄식 요약 — 분야마다 한 줄
  html.push(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#f1eddc;border-radius:8px"><tr><td style="padding:10px 12px"><div style="font-size:13px;font-weight:700;margin-bottom:6px">먼저 결론만 — 분야별 한 줄</div>`);
  rows.forEach((r, i) => {
    text.push(`${i + 1}. ${r.label}: ${r.line}`);
    html.push(
      `<div style="margin:0 0 6px;font-size:13px;line-height:1.5"><a href="#sec-${esc(r.id)}" style="color:#111;text-decoration:none"><strong>${i + 1}. ${esc(r.label)}</strong> · ${esc(r.line)}</a></div>`,
    );
  });
  html.push(`</td></tr></table>`);

  // 2) 책갈피 — 눌러서 분야로 이동(일부 메일 프로그램은 메일 안 이동을 막는다)
  text.push("", "분야별 본문: " + rows.map((r, i) => `${i + 1} ${r.label}`).join(" / "));
  html.push(
    `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:10px 0 0"><tr>${rows
      .map(
        (r, i) =>
          `<td style="padding:0 4px 4px 0"><a href="#sec-${esc(r.id)}" style="display:inline-block;padding:4px 10px;border-radius:12px;background:${NAV_COLOR};color:#fff;font-size:12px;font-weight:600;text-decoration:none;white-space:nowrap">${i + 1} ${esc(r.label.replace(/^경제 · .*/, "경제").replace(/ 전선$/, ""))}</a></td>`,
      )
      .join("")}</tr></table>`,
  );

  // 3) 분야별 본문
  for (const e of economy) {
    text.push("", `■ 경제 · ${e.title}`, e.body.text);
    html.push(anchor(e.id), e.body.html, toTop);
  }
  if (brief.cross) {
    const c = implication(brief.cross.implication, opts.resolve, opts.images);
    text.push("", c.text);
    html.push(c.html);
  }
  for (const s of brief.sections) {
    const b = sectionBlock(s, opts);
    text.push("", b.text);
    html.push(anchor(s.id), b.html, toTop);
  }

  text.push("", "■ 외교·공식 문서");
  html.push(anchor("diplomacy"), `<h2 style="font-size:16px;margin:20px 0 4px;border-bottom:2px solid #2a1c0a;padding-bottom:3px">외교·공식 문서 <span style="font-size:12px;font-weight:400;color:#777">최근 것 먼저, 과거 사례 포함</span></h2>`);
  if (brief.diplomacy.docs.length === 0) {
    text.push("받아 둔 공식 문서가 없습니다.");
    html.push(`<p style="margin:6px 0;font-size:13px;color:#777">받아 둔 공식 문서가 없습니다.</p>`);
  }
  for (const d of brief.diplomacy.docs.slice(0, 5)) {
    const r = docRow(d, opts.publicBase, opts.images);
    text.push(r.text);
    html.push(r.html);
  }
  if (brief.diplomacy.implication) {
    const i = implication(brief.diplomacy.implication, opts.resolve, opts.images);
    text.push(i.text);
    html.push(i.html);
  }
  html.push(toTop);

  const foot = `시사점은 우리의 해석이며 검수 전입니다. 사실은 출처 링크가 달린 것만 적고, 확인하지 못한 것은 그렇다고 적었습니다. 기사 사진은 그 기사의 대표 사진이며 현장 사진으로 확인된 것이 아닙니다. 오래돼서 뺀 기사 ${brief.droppedStale}건. 정책을 권하는 글이 아닙니다.`;
  text.push("", foot);
  html.push(`<p style="color:#888;font-size:12px;line-height:1.5;border-top:1px solid #ddd;padding-top:6px">${esc(foot)}</p>`);
  return { text: text.join("\n"), html: html.join("") };
}

/** 미리보기 사진이 아직 없는 링크 주소들 — 호출하는 쪽이 fetchOgImages로 채워 opts.images에 넘긴다 */
export function linksNeedingImages(brief: KoreaBrief, opts: Pick<BriefEmailOpts, "resolve">): string[] {
  const urls: string[] = [];
  for (const s of brief.sections) {
    for (const n of s.news) if (!n.imageUrl) urls.push(n.link);
    for (const d of s.docs) if (!d.photoUrl) urls.push(d.link);
  }
  for (const d of brief.diplomacy.docs.slice(0, 5)) if (!d.photoUrl) urls.push(d.link);
  const imps = [brief.cross?.implication, ...brief.sections.map((s) => s.implication), brief.diplomacy.implication].filter((x): x is Implication => Boolean(x));
  for (const imp of imps)
    for (const id of [...imp.facts.flatMap((f) => f.refs), ...imp.gain.refs, ...imp.risk.refs]) {
      const r = opts.resolve(id);
      if (r) urls.push(r.url);
    }
  return [...new Set(urls)];
}
