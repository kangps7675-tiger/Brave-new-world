import type { BriefDoc, BriefNews, BriefSection, Implication, KoreaBrief } from "./koreaBrief";
import type { EmailRef } from "./koreaCardEmail";
import { esc, evidenceBlock, linkCardGrid, type LinkCardInput } from "../emailLinkCard";
import { C, a } from "../emailTheme";
import {
  categoryHead,
  clampText,
  headlineBlock,
  newsItem,
} from "../emailLayout";

export { MAIL_BYTES_MAX, mailBytes } from "../emailTheme";
import { gazetteLinkLabel, gazetteLinkNote, normalizeGazetteUrl } from "../gazetteUrl";
import { collectPrimarySources, countPrimarySources, renderPrimarySourceGroups, type PrimarySourceInput } from "./primarySources";
import { briefForEmail, emailRelevance, primarySourcesForEmail } from "./briefForEmail";

/**
 * 「한국 시사점 브리핑」을 메일 본문(텍스트·HTML)으로 만든다 — 순수 함수만 둔다(워커·테스트 공용, 앱 별칭(@/) import 금지).
 *
 * 2026-12-21 — 모바일 우선·가독성 리디자인(SBHNews 뉴스레터 참고).
 *   ① 대표 헤드라인 1건 — 분야 라벨 + 큰 굵은 제목 + 3~4줄 요약 + 원문 / 터미널에서 보기 링크
 *   ② 먼저 결론만 — 분야별 한 줄 요약과 책갈피
 *   ③ 분야별 `■ 분야명 N건` — 얇은 구분선·넉넉한 여백, 각 항목은 굵은 제목(+[속보] 빨간 배지)과 3~4줄 요약
 *   ④ 외교·공식 문서, 원문 1차 자료
 * 모든 모양은 emailTheme의 이름 붙은 스타일로만 만든다. 모든 기사·문서는 원문 링크가 있어야 싣는다.
 * 새 소식이 없는 전선은 없다고 적고 시사점을 싣지 않는다. 한국어만 지원한다.
 */

export type BriefEmailOpts = {
  /** 우리 사이트 주소 — 보관 원본·원문 첫 화면 사진의 절대 주소를 만든다 */
  publicBase: string;
  resolve: (id: string) => EmailRef | null;
  /** 링크 주소 → 대표 사진(og:image 등). text-first 판에서는 쓰지 않지만 호출부 호환을 위해 남긴다 */
  images?: Record<string, string>;
  /** 메일을 만드는 시각 — 최신 24시간 문턱과 「몇 시간 전」의 기준. 비우면 brief.generatedAt */
  now?: number;
  /** 경제·산업 카드(수출통제 등). headline은 요약 칸에 한 줄로 들어갈 핵심 문장(카드 본문에서 가져온 것만) */
  economy?: { id: string; title: string; headline: string; /** 분야 대표 사진(기사 사진) */ hero?: { imageUrl: string; caption: string }; /** 번호를 받아 만드는 함수도 된다(제목줄에 요약 칸과 같은 번호를 붙일 때) */ body: Block | ((num: number, heroHtml: string) => Block) }[];
  /**
   * 본문 문서 말고 따로 모은 1차 자료(싱크탱크 보고서·팩트시트 PDF 등).
   * 관보·정부 발표문은 브리핑에 실린 공식 문서에서 자동으로 모으므로 여기 넣지 않아도 된다.
   */
  primarySources?: PrimarySourceInput[];
};

/** 메일에 싣는 양 — 큰 뉴스 날에는 `MAIL_FIT`으로 한 단계씩 줄어든다 */
export type MailLimits = {
  news: number;
  docsPerSection: number;
  docsDiplomacy: number;
  facts: number;
  /** 시사점마다 붙는 「근거 출처」 카드 수 — 길이가 넘치면 이 수부터 줄어든다 */
  sourceCards: number;
};

/**
 * 메일 길이 상한 — Gmail은 약 102KB에서 메일을 자른다.
 * text-first 레이아웃이라 사진 카드가 없어 예전보다 훨씬 가볍다. 그래도 넘치면 `MAIL_FIT` 단계로 뒤에서부터 덜어 낸다.
 */
export const MAIL_MAX: MailLimits = {
  news: 10,
  docsPerSection: 5,
  docsDiplomacy: 8,
  facts: 2,
  sourceCards: 6,
};

/** 길이가 넘칠 때 차례로 줄여 보는 단계 — 앞의 근거는 남고 뒤의 것부터 줄어든다 */
export const MAIL_FIT: readonly MailLimits[] = [
  MAIL_MAX,
  { ...MAIL_MAX, news: 8, docsPerSection: 4, docsDiplomacy: 6, sourceCards: 4 },
  { ...MAIL_MAX, news: 6, docsPerSection: 3, docsDiplomacy: 5, sourceCards: 3 },
  { ...MAIL_MAX, news: 4, docsPerSection: 2, docsDiplomacy: 3, sourceCards: 3 },
  { ...MAIL_MAX, news: 3, docsPerSection: 2, docsDiplomacy: 3, sourceCards: 2 },
];

type Block = { text: string; html: string };

const absUrl = (base: string, path?: string) => (path ? `${base.replace(/\/+$/, "")}${path}` : undefined);

const anchor = (id: string) => `<a id="sec-${esc(id)}" name="sec-${esc(id)}" style="display:block;height:0;line-height:0;font-size:0"></a>`;
const toTop = `<p ${a("top")}><a href="#top" ${a("topLink")}>↑ 맨 위 요약으로</a></p>`;

/** 분야별 도트 색 — 어두운 바탕에서 구분되는 채도 */
const SECTION_DOT: Record<string, string> = {
  ukraine: C.dotBlue,
  "middle-east": C.dotRose,
  "china-taiwan": C.dotViolet,
  "korea-japan": C.dotGreen,
};

const terminalUrl = (base: string) => `${base.replace(/\/+$/, "")}/?enter=1`;

/** 최근 3시간 안에 나온 기사(또는 제목에 속보 표시가 있는 기사)는 [속보] 빨간 배지 */
export function isBreakingNews(n: Pick<BriefNews, "at" | "title">, now: number): boolean {
  if (Number.isFinite(n.at) && now - n.at <= 3 * 3_600_000) return true;
  return /\[속보\]|breaking/i.test(n.title);
}

/** 분야 제목줄 — 색 도트 `■` + 분야명 + 건수. 요약 칸의 번호와 같은 번호가 앞에 붙는다 */
function sectionHead(num: number, title: string, count: number, color: string): string {
  return categoryHead(title, count, color, num);
}

// ───────── 2층: 본문 ─────────

function newsText(n: BriefNews, now: number): string[] {
  const badge = isBreakingNews(n, now) ? "[속보] " : "";
  const summary = clampText(n.summary, 110);
  return [
    `- ${badge}${n.title}`,
    ...(summary ? [`  ${summary}`] : []),
    `  ${n.source} · ${n.age}`,
    `  원문 보기: ${n.link}`,
  ];
}

/** 기사 하나 — 굵은 제목([속보] 배지) + 3~4줄 요약 + 출처·시각 + 원문 보기 */
function newsRow(n: BriefNews, now: number): Block {
  return {
    text: newsText(n, now).join("\n"),
    html: newsItem({
      title: n.title,
      href: n.link,
      summary: n.summary,
      meta: `${n.source} · ${n.age}`,
      badge: isBreakingNews(n, now) ? "[속보]" : undefined,
      badgeKind: "breaking",
      ctaLabel: "원문 보기 ↗",
    }),
  };
}

/** 공식 문서 하나 — 시안 배지 + 제목 + 요약 + 관보 화면/보관본 링크 */
function docRow(d: BriefDoc, base: string): Block {
  const file = absUrl(base, d.fileUrl);
  const when = d.past ? `${d.date} · 과거 근거 · ${d.age}` : `${d.date} · ${d.age}`;
  // 관보 문서는 서식 없는 .txt 원문 대신 사람이 읽는 공식 화면으로 걸고, 원래 텍스트 아카이브는 이름을 밝혀 따로 적는다.
  // 정규화는 화면(양피지 사건 파일)과 같은 모듈(gazetteUrl)을 쓴다 — 관보로 부르는 기준과 문구가 한 곳에서만 나온다.
  const g = normalizeGazetteUrl(d.link);
  const href = g?.href ?? d.link;
  const badge = g?.textArchive ? "보관본" : "공식 문서";
  const cta = g ? gazetteLinkLabel(g, false) : "원문 보기 ↗";
  const alt: { label: string; href: string }[] = [];
  if (g && g.upgraded && g.format === "text") {
    alt.push({ label: gazetteLinkLabel({ ...g, textArchive: true, official: true, href: g.sourceUrl }, false), href: g.sourceUrl });
  }
  if (g && g.pdfUrl && g.href !== g.pdfUrl) alt.push({ label: "관보 PDF 열기 ↗", href: g.pdfUrl });
  if (file && /^https:\/\//i.test(file)) alt.push({ label: "우리가 보관한 원본", href: file });
  const note = g ? gazetteLinkNote(g, false) : null;
  const summary = clampText(d.summaryExcerpt, 110);
  const textLines = [
    `- [${badge}] ${d.title}`,
    ...(summary ? [`  ${summary}`] : []),
    `  ${d.issuer} · ${when}`,
    `  ${cta}: ${href}`,
    ...alt.map((x) => `  ${x.label}: ${x.href}`),
  ];
  return {
    text: textLines.join("\n"),
    html:
      newsItem({
        title: d.title,
        href,
        summary: d.summaryExcerpt,
        meta: `${d.issuer} · ${when}`,
        badge,
        badgeKind: "doc",
        ctaLabel: cta,
        altLinks: alt,
      }) +
      (note && g?.upgraded ? `<p ${a("docAlt")}>${esc(note)}</p>` : ""),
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

// ───────── 3층: 근거 ─────────

/** 시사점이 기댄 출처를 카드로 모은다(주소 중복 제거, 처음 인용된 순서) */
function sourceBlock(ids: string[], resolve: BriefEmailOpts["resolve"], max: number): Block | null {
  const seen = new Set<string>();
  const cards: LinkCardInput[] = [];
  for (const id of ids) {
    const r = resolve(id);
    if (!r || seen.has(r.url)) continue;
    if (cards.length >= max) break;
    seen.add(r.url);
    const g = normalizeGazetteUrl(r.url);
    cards.push({
      href: g?.href ?? r.url,
      title: r.label ?? r.sourceName,
      desc: r.label ? r.sourceName : undefined,
      badge: g?.textArchive ? "보관본" : r.confidence === "verified" ? "공식 출처" : "보도",
      meta: `확인 ${r.retrievedAt}`,
      cta: g ? gazetteLinkLabel(g, false) : undefined,
    });
  }
  const grid = linkCardGrid(cards);
  return grid ? evidenceBlock("근거 출처 · 눌러서 원문 확인", grid) : null;
}

function implication(imp: Implication, resolve: BriefEmailOpts["resolve"], limits: MailLimits): Block {
  const text: string[] = [`  ▶ 한국에 미치는 시사점 · ${imp.title}`];
  const html: string[] = [`<div ${a("imp")}><div ${a("impTitle")}>한국에 미치는 시사점 · ${esc(imp.title)}</div>`];
  for (const f of imp.facts.slice(0, MAIL_MAX.facts)) {
    text.push(`  (사실) ${f.text}${refText(f.refs, resolve)}`);
    html.push(`<p ${a("impFact")}><span ${a("tagFact")}>사실</span> ${esc(f.text)}</p>`);
  }
  for (const [label, box, tag, s] of [
    ["얻을 수 있는 것", "gain", "gainLabel", imp.gain],
    ["잃을 수 있는 것", "risk", "riskLabel", imp.risk],
  ] as const) {
    text.push(`  ${label}`, `  (판단 · 확신도 ${s.confidence}) ${s.text}${refText(s.refs, resolve)}`);
    html.push(
      `<div ${a(box)}><div ${a(tag)}>${label}</div><div ${a("judge")}><span ${a("tagJudge")}>판단 · 확신도 ${s.confidence}</span> ${esc(s.text)}</div></div>`,
    );
  }
  text.push(`  지켜볼 신호: ${imp.watch}`);
  html.push(`<p ${a("watch")}><span ${a("watchLabel")}>지켜볼 신호</span> ${esc(imp.watch)}</p>`);
  const src = sourceBlock(
    [...imp.facts.slice(0, MAIL_MAX.facts).flatMap((f) => f.refs), ...imp.gain.refs, ...imp.risk.refs],
    resolve,
    limits.sourceCards,
  );
  if (src) {
    text.push(`  ${src.text.replace(/\n/g, "\n  ")}`);
    html.push(src.html);
  }
  html.push(`</div>`);
  return { text: text.join("\n"), html: html.join("") };
}

function sectionBlock(s: BriefSection, num: number, opts: BriefEmailOpts, limits: MailLimits, now: number, leadId: string | null): Block {
  const news = s.news.slice(0, limits.news);
  const docs = s.docs.slice(0, limits.docsPerSection);
  const shownNews = news.filter((n) => n.id !== leadId);
  const count = shownNews.length + docs.length;
  const text: string[] = [`■ ${num}. ${s.title} — ${s.subtitle} (${count}건)`];
  const html: string[] = [anchor(s.id), sectionHead(num, s.title, count, SECTION_DOT[s.id] ?? C.dotBlue)];

  if (s.news.length === 0) {
    const q = "최근 24시간 안에 새 소식이 없습니다. 옛 기사로 채우지 않았습니다.";
    text.push(q);
    html.push(`<p ${a("quiet")}>${q}</p>`);
  } else if (shownNews.length === 0 && docs.length > 0) {
    const q = "새 소식은 위 대표 헤드라인에 실었습니다.";
    text.push(q);
    html.push(`<p ${a("quiet")}>${q}</p>`);
  } else if (shownNews.length === 0) {
    const q = "새 소식은 위 대표 헤드라인에 실었습니다.";
    text.push(q);
    html.push(`<p ${a("quiet")}>${q}</p>`);
  }

  for (const n of shownNews) {
    const r = newsRow(n, now);
    text.push(r.text);
    html.push(r.html);
  }
  for (const d of docs) {
    const r = docRow(d, opts.publicBase);
    text.push(r.text);
    html.push(r.html);
  }
  if (s.implication) {
    const i = implication(s.implication, opts.resolve, limits);
    text.push(i.text);
    html.push(i.html);
  }
  html.push(toTop);
  return { text: text.join("\n"), html: html.join("") };
}

// ──────── 원문 1차 자료 ────────

const SOURCE_PREAMBLE = "보도 기사는 빼고, 직접 눌러 확인할 수 있는 1차 문헌만 모았습니다.";

/**
 * 브리핑에 실린 공식 문서를 「원문 1차 자료」 입력으로 바꾼다.
 * 관보 문서는 사람이 읽는 화면으로 올린 주소를 싣고(gazetteUrl), 종류(kind)를 함께 넘겨 갈래를 가른다.
 */
function docSource(section: string, d: BriefDoc): PrimarySourceInput {
  const g = normalizeGazetteUrl(d.link);
  return {
    url: g?.href ?? d.link,
    title: d.title,
    publisher: d.issuer,
    date: d.date,
    section,
    kind: g ? "gazette" : d.kind,
  };
}

// ───────── 1층: 결론 ─────────

/** 한 줄 요약 — 새 소식이 있으면 가장 새로운 기사 제목과 시사점 제목, 없으면 없다고 적는다 */
function sectionSummary(s: BriefSection): string {
  if (s.news.length === 0) return "최근 24시간 새 소식 없음";
  return `새 소식 ${s.news.length}건 — ${s.news[0].title}${s.implication ? ` ▸ 한국에는: ${s.implication.title}` : ""}`;
}

type Row = { id: string; label: string; short: string; line: string };

function summaryBlock(rows: Row[]): Block {
  const text = ["■■ 한국 시사점 브리핑 — 한눈에 보기", ...rows.map((r, i) => `${i + 1}. ${r.label}: ${r.line}`)];
  text.push("", "분야별 본문: " + rows.map((r, i) => `${i + 1} ${r.label}`).join(" / "));
  const lines = rows
    .map((r, i) => `<div ${a("sumRow")}><a href="#sec-${esc(r.id)}" ${a("sumLink")}><span ${a("num")}>${i + 1}</span><strong>${esc(r.label)}</strong> · ${esc(r.line)}</a></div>`)
    .join("");
  const chips = rows
    .map((r, i) => `<a href="#sec-${esc(r.id)}" ${a("chip")}>${i + 1} ${esc(r.short)}</a>`)
    .join("");
  return {
    text: text.join("\n"),
    html:
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td ${a("sumBox")}><div ${a("sumTitle")}>먼저 결론만 — 분야별 한 줄</div>${lines}</td></tr></table>` +
      `<div ${a("chips")}>${chips}</div>`,
  };
}

/**
 * 전선별 뉴스·경제 카드·외교 문서·한국 시사점을 두괄식(결론 → 본문 → 근거)으로 만든 메일 구역. 보여 줄 것이 전혀 없으면 null.
 *
 * 메일에는 화면보다 좁은 규칙이 있다(자세한 이유는 `briefForEmail`):
 *  - 기사·일반 문서는 최신 24시간 안의 것만 — 어제 메일과 같은 기사를 다시 싣지 않는다.
 *  - 관보·근거법령은 날짜로 자르지 않는다. 다만 오늘 사건(살아 있는 분야·오늘 기사와 겹치는 낱말)에 맞을 때만 싣는다.
 */
export function renderKoreaBriefEmail(input: KoreaBrief, opts: BriefEmailOpts, limits: MailLimits = MAIL_MAX): Block | null {
  const now = opts.now ?? input.generatedAt;
  const brief = briefForEmail(input, now);
  const emailSources = primarySourcesForEmail(opts.primarySources ?? [], now, emailRelevance(brief));
  const economy = opts.economy ?? [];
  const hasAny = economy.length > 0 || brief.sections.some((s) => s.active) || brief.diplomacy.docs.length > 0;
  if (!hasAny) return null;

  // 대표 헤드라인 1건 — 싣는 범위 안에서 가장 새로운 기사. 분야 목록에서 그 기사는 한 번만(헤드라인으로) 싣는다.
  let lead: { section: BriefSection; news: BriefNews } | null = null;
  for (const s of brief.sections) {
    for (const n of s.news.slice(0, limits.news)) {
      if (!/^https?:\/\//i.test(n.link)) continue;
      if (!lead || n.at > lead.news.at) lead = { section: s, news: n };
    }
  }

  const rows: Row[] = [
    ...economy.map((e) => ({ id: e.id, label: `경제 · ${e.title}`, short: "경제", line: e.headline })),
    ...brief.sections.map((s) => ({ id: s.id, label: s.title, short: s.title.replace(/ 전선$/, ""), line: sectionSummary(s) })),
    {
      id: "diplomacy",
      label: "외교·공식 문서",
      short: "외교·공식 문서",
      line: brief.diplomacy.docs.length ? `공식 문서 ${brief.diplomacy.docs.length}건 — ${brief.diplomacy.docs[0].title}` : "받아 둔 공식 문서 없음",
    },
  ];

  // 원문 1차 자료 — 본문에 실린 공식 문서와, 따로 모아 넘긴 연구기관 보고서·팩트시트를 갈래별로 한곳에 모은다.
  const sourceGroups = collectPrimarySources([
    ...brief.sections.flatMap((s) => s.docs.map((d) => docSource(s.title, d))),
    ...brief.diplomacy.docs.map((d) => docSource("외교·공식 문서", d)),
    ...emailSources,
  ]);
  const sourceCount = countPrimarySources(sourceGroups);
  const sourceRow = sourceGroups.length
    ? [
        {
          id: "sources",
          label: "원문 1차 자료",
          short: "원문",
          line: `${sourceCount}건 — ${sourceGroups.map((g) => g.label).join(" / ")}`,
        },
      ]
    : [];
  rows.push(...sourceRow);
  const numOf = (id: string) => rows.findIndex((r) => r.id === id) + 1;

  const text: string[] = [];
  const html: string[] = [
    `<a id="top" name="top" style="display:block;height:0;line-height:0;font-size:0"></a>`,
    `<h2 ${a("h2")}>한국 시사점 브리핑</h2>`,
  ];

  if (lead) {
    const label = `오늘의 핵심 · ${lead.section.title}`;
    const summary = clampText(lead.news.summary, 130) || `${lead.news.source} · ${lead.news.age} 보도 — 원문에서 세부 내용을 확인할 수 있습니다.`;
    const links = [
      { label: "원문 보기 ↗", href: lead.news.link },
      { label: "터미널에서 보기 →", href: terminalUrl(opts.publicBase) },
    ];
    text.push(
      `■ ${label}`,
      lead.news.title,
      summary,
      `${lead.news.source} · ${lead.news.age}`,
      `원문 보기: ${lead.news.link}`,
      `터미널에서 보기: ${terminalUrl(opts.publicBase)}`,
      "",
    );
    html.push(
      headlineBlock({
        label,
        title: lead.news.title,
        summary,
        meta: `${lead.news.source} · ${lead.news.age}`,
        links,
      }),
    );
  }

  html.push(`<p ${a("note")}>우리의 해석 · 검수 전 · 뉴스는 최근 24시간, 법령·관보는 오늘 사건에 맞는 배경만</p>`);

  const sum = summaryBlock(rows);
  text.push(sum.text);
  html.push(sum.html);

  for (const e of economy) {
    const num = numOf(e.id);
    const body = typeof e.body === "function" ? e.body(num, "") : e.body;
    text.push("", `■ ${num}. 경제 · ${e.title}`, body.text);
    html.push(anchor(e.id), categoryHead(`경제 · ${e.title}`, 1, C.dotGreen, num), body.html, toTop);
  }
  if (brief.cross) {
    const c = implication(brief.cross.implication, opts.resolve, limits);
    text.push("", c.text);
    html.push(c.html);
  }
  for (const s of brief.sections) {
    const b = sectionBlock(s, numOf(s.id), opts, limits, now, lead && lead.section.id === s.id ? lead.news.id : null);
    text.push("", b.text);
    html.push(b.html);
  }

  const dnum = numOf("diplomacy");
  const shown = new Set(brief.sections.flatMap((s) => s.docs.slice(0, limits.docsPerSection).map((d) => d.id)));
  const dipDocs = brief.diplomacy.docs.filter((d) => !shown.has(d.id)).slice(0, limits.docsDiplomacy);
  text.push("", `■ ${dnum}. 외교·공식 문서 (${dipDocs.length}건)`);
  html.push(anchor("diplomacy"), sectionHead(dnum, "외교·공식 문서", dipDocs.length, C.dotCyan));
  html.push(`<p ${a("note")}>최근 것 먼저, 과거 사례 포함</p>`);
  if (brief.diplomacy.docs.length === 0) {
    text.push("받아 둔 공식 문서가 없습니다.");
    html.push(`<p ${a("quiet")}>받아 둔 공식 문서가 없습니다.</p>`);
  }
  if (dipDocs.length === 0 && brief.diplomacy.docs.length > 0) {
    text.push("공식 문서는 위 분야별 본문에 실었습니다.");
    html.push(`<p ${a("quiet")}>공식 문서는 위 분야별 본문에 실었습니다.</p>`);
  }
  dipDocs.forEach((d) => {
    const r = docRow(d, opts.publicBase);
    text.push(r.text);
    html.push(r.html);
  });
  if (brief.diplomacy.implication) {
    const i = implication(brief.diplomacy.implication, opts.resolve, limits);
    text.push(i.text);
    html.push(i.html);
  }
  html.push(toTop);

  if (sourceGroups.length > 0) {
    const snum = numOf("sources");
    text.push("", `■ ${snum}. 원문 1차 자료`);
    html.push(anchor("sources"), sectionHead(snum, "원문 1차 자료", sourceCount, C.dotViolet));
    text.push(SOURCE_PREAMBLE);
    html.push(`<p ${a("note")}>${SOURCE_PREAMBLE}</p>`);
    const block = renderPrimarySourceGroups(sourceGroups);
    if (block) {
      text.push(block.text);
      html.push(block.html);
    }
    html.push(toTop);
  }

  const foot = `시사점은 우리의 해석이며 검수 전입니다. 사실은 출처 링크가 달린 것만 적고, 확인하지 못한 것은 그렇다고 적었습니다. 기사 사진은 그 기사의 대표 사진이며 현장 사진으로 확인된 것이 아닙니다. 오래돼서 뺀 기사 ${brief.droppedStale}건. 정책을 권하는 글이 아닙니다.`;
  text.push("", foot);
  html.push(`<p ${a("foot")}>${esc(foot)}</p>`);
  return { text: text.join("\n"), html: html.join("") };
}

/** 미리보기 사진이 아직 없는 링크 주소들 — 호출하는 쪽이 fetchOgImages로 채워 opts.images에 넘긴다(text-first 판에서는 쓰지 않는다) */
export function linksNeedingImages(brief: KoreaBrief, opts: Pick<BriefEmailOpts, "resolve">): string[] {
  const urls: string[] = [];
  for (const s of brief.sections) {
    for (const n of s.news.slice(0, MAIL_MAX.news)) if (!n.imageUrl) urls.push(n.link);
    for (const d of s.docs.slice(0, MAIL_MAX.docsPerSection)) if (!d.photoUrl) urls.push(d.link);
  }
  for (const d of brief.diplomacy.docs.slice(0, MAIL_MAX.docsDiplomacy + 4)) if (!d.photoUrl) urls.push(d.link);
  const imps = [brief.cross?.implication, ...brief.sections.map((s) => s.implication), brief.diplomacy.implication].filter((x): x is Implication => Boolean(x));
  for (const imp of imps)
    for (const id of [...imp.facts.slice(0, MAIL_MAX.facts).flatMap((f) => f.refs), ...imp.gain.refs, ...imp.risk.refs]) {
      const r = opts.resolve(id);
      if (r) urls.push(r.url);
    }
  return [...new Set(urls)];
}
