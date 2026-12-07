import { esc, linkCard } from "../emailLinkCard";
import { a } from "../emailTheme";
import { gazetteLinkLabel, gazetteLinkNote, normalizeGazetteUrl } from "../gazetteUrl";
import { briefForEmail } from "./briefForEmail";
import type { BriefDoc, BriefNews, BriefSection, BriefSectionId, KoreaBrief } from "./koreaBrief";

/**
 * 「글로벌 브리핑」 — 같은 24시간의 사건과 관보를 **영어 판**으로 만든다(순수 함수만 둔다, 앱 별칭 import 금지).
 *
 * 한국 판(koreaBriefEmail)과 무엇이 다른가
 *  - 라벨·머리·요약·발판이 모두 영어다. 기사 제목은 원문 언어를 그대로 싣고(번역투로 덮지 않는다),
 *    공식 문서는 발행처가 붙인 영문 제목(titleEn)이 있으면 그것을 쓴다.
 *  - 「한국에 미치는 시사점」은 넣지 않는다. 그 판단은 한국어 판의 몫이고, 여기서는 **24시간의 기록과 그 근거 문서**만
 *    사실로 적는다(Global read = 건수·출처 수·가장 새 소식·대표 문서 — 우리가 새로 지어낸 판단이 아니다).
 *  - 그래서 이 판의 요약은 "무엇이 바뀌었나"이지 "한국에는 무엇을 뜻하나"가 아니다.
 *
 * 한국 판과 같은 규칙
 *  - 기사·일반 문서는 최신 24시간만(어제 판을 다시 싣지 않는다). 관보·근거법령은 날짜로 자르지 않되 오늘 사건에 맞을 때만.
 *  - 실을 것이 없으면 메일을 만들지 않는다(null) — 빈 메일을 보내지 않는다.
 *  - 모든 카드는 원문으로 가는 링크이고, 관보는 사람이 읽는 화면으로 올려 건다(gazetteUrl).
 */

export type GlobalBriefEmailOpts = {
  /** 우리 사이트 주소 — 보관 원본·첫 화면 사진의 절대 주소를 만든다 */
  publicBase: string;
  /** 링크 주소 → 대표 사진(og:image 등). 카드에 사진이 없을 때 채운다 */
  images?: Record<string, string>;
  /** 메일을 만드는 시각 — 최신 24시간 문턱과 「몇 시간 전」의 기준 */
  now?: number;
};

/**
 * 한국 판과 같은 길이 상한(Gmail 102KB) — 근거 기사를 예전 3건에서 10건으로 넓혔다.
 * 카드 한 장은 인라인 스타일 때문에 1KB가 넘으므로 앞쪽 몇 건만 카드로, 나머지는 한 줄 링크로 싣는다(한국 판과 같은 규칙).
 */
export type GlobalMailLimits = {
  news: number;
  docs: number;
  diplomacy: number;
  fullCards: number;
  fullDocCards: number;
  fullDipCards: number;
  photos: number;
};

export const GLOBAL_MAX: GlobalMailLimits = { news: 10, docs: 5, diplomacy: 8, fullCards: 4, fullDocCards: 2, fullDipCards: 3, photos: 2 };

/** 길이가 넘칠 때 차례로 줄여 보는 단계 — 앞의 근거는 남고 뒤의 것부터 줄어든다(한국 판과 같은 방식) */
export const GLOBAL_FIT: readonly GlobalMailLimits[] = [
  GLOBAL_MAX,
  { ...GLOBAL_MAX, news: 8, docs: 4, diplomacy: 6, fullCards: 3, fullDipCards: 2 },
  { ...GLOBAL_MAX, news: 6, docs: 3, diplomacy: 5, fullCards: 3, fullDipCards: 2 },
  { ...GLOBAL_MAX, news: 4, docs: 2, diplomacy: 3, fullCards: 3, fullDocCards: 1, fullDipCards: 1 },
  { ...GLOBAL_MAX, news: 3, docs: 2, diplomacy: 3, fullCards: 2, fullDocCards: 1, fullDipCards: 1 },
];

const MAX = GLOBAL_MAX;

/** 분야 이름의 영어 판 — 한국어 제목을 옮기지 않고, 같은 분야를 영어로 부른다 */
export const SECTION_EN: Record<BriefSectionId, { title: string; subtitle: string; short: string }> = {
  ukraine: { title: "Russia–Ukraine", subtitle: "The front line and Europe's rearmament", short: "Ukraine" },
  "middle-east": { title: "Middle East", subtitle: "Hormuz, the Red Sea and energy", short: "Middle East" },
  "china-taiwan": { title: "Taiwan Strait and China", subtitle: "US–China competition and the chip supply chain", short: "Taiwan" },
  "korea-japan": { title: "Korean Peninsula and Japan", subtitle: "North Korea, Russia–North Korea ties and the US–Japan–ROK axis", short: "Korea/Japan" },
};

type Block = { text: string; html: string };

const httpsUrl = (u?: string): u is string => typeof u === "string" && /^https:\/\//i.test(u);
const absUrl = (base: string, path?: string) => (path ? `${base.replace(/\/+$/, "")}${path}` : undefined);

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** 영어로 된 「몇 분·시간·일 전」 — 한국어 age 필드를 옮기지 않고 at에서 다시 센다 */
export function ageEn(at: number, now: number): string {
  const min = Math.floor(Math.max(0, now - at) / 60_000);
  if (min < 2) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${plural(h, "hour")} ago`;
  const d = Math.floor(h / 24);
  if (d < 60) return `${plural(d, "day")} ago`;
  if (d < 730) return `${plural(Math.floor(d / 30), "month")} ago`;
  return `${plural(Math.floor(d / 365), "year")} ago`;
}

const WEEKDAY_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** 메일 제목·머리띠의 날짜 — UTC 날짜를 쓴다(전 세계 구독자가 같은 날 같은 제목을 받는다) */
export function globalDateLabel(now: number): string {
  const d = new Date(now);
  return `${d.getUTCDate()} ${MONTH_EN[d.getUTCMonth()]} ${d.getUTCFullYear()} (${WEEKDAY_EN[d.getUTCDay()]})`;
}

const anchor = (id: string) => `<a id="sec-${esc(id)}" name="sec-${esc(id)}" style="display:block;height:0;line-height:0;font-size:0"></a>`;
const toTop = `<p ${a("top")}><a href="#top" ${a("topLink")}>↑ Back to the summary</a></p>`;

function hero(img: string | undefined, caption: string): Block {
  if (!httpsUrl(img)) return { text: "", html: "" };
  return {
    text: `[Lead photo] ${caption}`,
    html: `<div ${a("hero")}><img src="${esc(img)}" alt="" width="564" ${a("heroImg")}><div ${a("heroCap")}>${esc(caption)}</div></div>`,
  };
}

function sectionHead(num: number, title: string, subtitle: string): string {
  return `<h2 ${a("h2")}><span ${a("num")}>${num}</span>${esc(title)} <span ${a("h2sub")}>${esc(subtitle)}</span></h2>`;
}

/** 카드 대신 한 줄 — 근거 기사 수는 넓히되 메일이 Gmail에서 잘리지 않게 */
function tailRow(href: string, title: string, meta: string): Block {
  return {
    text: `- ${title} (${meta}) ${href}`,
    html: `<p ${a("line")}><a href="${esc(href)}" ${a("sumLink")}>${esc(title)}</a> <span ${a("where")}>· ${esc(meta)}</span></p>`,
  };
}

/** 기사 하나 — 사진·도메인·제목·원문 열기를 한 카드로. 제목은 원문 언어 그대로다 */
function newsRow(n: BriefNews, images: Record<string, string>, now: number, withImage = true): Block {
  const meta = `${n.source} · ${ageEn(n.at, now)}`;
  const card = linkCard({
    href: n.link,
    title: n.title,
    imageUrl: withImage ? (n.imageUrl ?? images[n.link]) : undefined,
    meta,
    badge: "Report",
    cta: "Open original ↗",
  });
  return card ?? { text: `- ${n.title} (${meta})`, html: "" };
}

/** 공식 문서 하나 — 관보는 사람이 읽는 화면으로 올리고, 아카이브는 이름을 밝혀 따로 적는다 */
function docRow(d: BriefDoc, base: string, images: Record<string, string>, now: number): Block {
  const photo = absUrl(base, d.photoUrl) ?? images[d.link];
  const file = absUrl(base, d.fileUrl);
  // 몇 해 전 조약·관보는 「배경(background)」으로 이름을 밝혀 오늘 문서와 섞이지 않게 한다
  const when = `${d.date} · ${d.past ? "background · " : ""}${ageEn(d.at, now)}`;
  const g = normalizeGazetteUrl(d.link);
  const main = linkCard({
    href: g?.href ?? d.link,
    title: d.title,
    imageUrl: photo,
    badge: g?.textArchive ? "Archive" : "Official document",
    excerpt: d.summaryExcerpt,
    cta: g ? gazetteLinkLabel(g, true) : "Open original ↗",
    meta: `${d.issuer} · ${when}`,
    imageHeight: 150,
  });
  const kept = httpsUrl(file)
    ? linkCard({ href: file, title: "The copy we keep", badge: "Archive", desc: d.title, cta: "Open archived copy ↗" })
    : null;
  const note = g ? gazetteLinkNote(g, true) : null;
  return {
    text: `${main?.text ?? `- [Official document] ${d.title} (${d.issuer} · ${when})`}${kept ? `\n${kept.text}` : ""}`,
    html:
      `${main?.html ?? ""}` +
      (note && (g?.upgraded || g?.textArchive) ? `<p ${a("docAlt")}>${esc(note)}</p>` : "") +
      `${kept?.html ?? ""}`,
  };
}

/** 한 분야의 기록을 글로벌 시점에서 한 상자로 요약한다 — 새로 지어낸 판단 없이, 이 파일에 있는 사실만 */
function globalRead(s: BriefSection, labels: { title: string; short: string }, now: number, limits: GlobalMailLimits): Block | null {
  const news = s.news.slice(0, limits.news);
  const docs = s.docs.slice(0, limits.docs);
  if (news.length === 0 && docs.length === 0) return null;
  const sources = new Set(news.map((n) => n.source)).size;
  const newest = [...news].sort((x, y) => y.at - x.at)[0];
  const lines: string[] = [`Global read · ${labels.title}`];
  const html: string[] = [];
  html.push(`<div ${a("imp")}><div ${a("impTitle")}>Global read · ${esc(labels.title)}</div>`);
  if (newest) {
    const counts = `${plural(news.length, "new report")} from ${plural(sources, "outlet")}; newest ${ageEn(newest.at, now)}`;
    lines.push(`In the last 24 hours: ${counts}.`);
    html.push(`<p ${a("impFact")}><span ${a("tagFact")}>24h</span> ${esc(counts)}</p>`);
    const lead = `"${newest.title}" — ${newest.source}`;
    lines.push(`Newest: ${lead}`);
    html.push(`<p ${a("impFact")}><span ${a("tagFact")}>Newest</span> ${esc(lead)}</p>`);
  } else {
    const line = "No new reports in the last 24 hours; the record below is the primary documents on this front.";
    lines.push(line);
    html.push(`<p ${a("impFact")}>${esc(line)}</p>`);
  }
  if (docs.length > 0) {
    const record = `Primary record: ${docs[0]!.title} — ${docs[0]!.issuer} (${docs[0]!.date})`;
    lines.push(record);
    html.push(`<p ${a("impFact")}><span ${a("tagFact")}>On file</span> ${esc(`${docs[0]!.title} — ${docs[0]!.issuer}`)}</p>`);
    if (docs.length > 1) {
      const more = `Plus ${plural(docs.length - 1, "earlier document")} under ${labels.short}.`;
      lines.push(more);
      html.push(`<p ${a("impFact")}>${esc(more)}</p>`);
    }
  }
  const watch = "The documents above are the record this read is built on.";
  lines.push(`Next: ${watch}`);
  html.push(`<p ${a("watch")}><span ${a("watchLabel")}>Next</span> ${esc(watch)}</p>`);
  html.push(`</div>`);
  return { text: lines.map((l) => `  ${l}`).join("\n"), html: html.join("") };
}

function sectionBlock(s: BriefSection, num: number, opts: GlobalBriefEmailOpts, now: number, limits: GlobalMailLimits): Block {
  const images = opts.images ?? {};
  const labels = SECTION_EN[s.id];
  const text: string[] = [`■ ${num}. ${labels.title} — ${labels.subtitle}`];
  const html: string[] = [anchor(s.id), sectionHead(num, labels.title, labels.subtitle)];
  const news = s.news.slice(0, limits.news);
  const heroIdx = news.findIndex((n) => httpsUrl(n.imageUrl ?? images[n.link]));
  if (heroIdx >= 0) {
    const n = news[heroIdx]!;
    const h = hero(n.imageUrl ?? images[n.link], `${n.source} · ${n.title}`);
    text.push(h.text);
    html.push(h.html);
  }
  if (s.news.length === 0) {
    const quiet = "No new reports in the last 24 hours. We did not fill the gap with older stories.";
    text.push(quiet);
    html.push(`<p ${a("quiet")}>${esc(quiet)}</p>`);
  }
  news.forEach((n, i) => {
    const row = i < limits.fullCards ? newsRow(n, images, now, i !== heroIdx && i < limits.photos) : tailRow(n.link, n.title, `${n.source} · ${ageEn(n.at, now)}`);
    text.push(row.text);
    html.push(row.html);
  });
  s.docs.slice(0, limits.docs).forEach((d, i) => {
    const when = `${d.issuer} · ${d.past ? "background · " : ""}${d.date}`;
    const row = i < limits.fullDocCards ? docRow(d, opts.publicBase, images, now) : tailRow(d.link, d.title, when);
    text.push(row.text);
    html.push(row.html);
  });
  const read = globalRead(s, labels, now, limits);
  if (read) {
    text.push(read.text);
    html.push(read.html);
  }
  html.push(toTop);
  return { text: text.join("\n"), html: html.join("\n") };
}

type Row = { id: string; label: string; short: string; line: string };

function summaryBlock(rows: Row[]): Block {
  const text = ["■■ Global briefing — the last 24 hours, front by front", ...rows.map((r, i) => `${i + 1}. ${r.label}: ${r.line}`)];
  text.push("", "Sections: " + rows.map((r, i) => `${i + 1} ${r.short}`).join(" / "));
  const lines = rows
    .map(
      (r, i) =>
        `<div ${a("sumRow")}><a href="#sec-${esc(r.id)}" ${a("sumLink")}><span ${a("num")}>${i + 1}</span><strong>${esc(r.label)}</strong> · ${esc(r.line)}</a></div>`,
    )
    .join("");
  const chips = rows.map((r, i) => `<a href="#sec-${esc(r.id)}" ${a("chip")}>${i + 1} ${esc(r.short)}</a>`).join("");
  return {
    text: text.join("\n"),
    html:
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td ${a("sumBox")}><div ${a("sumTitle")}>THE LAST 24 HOURS, FRONT BY FRONT</div>${lines}</td></tr></table>` +
      `<div ${a("chips")}>${chips}</div>`,
  };
}

function sectionLine(s: BriefSection, now: number): string {
  const labels = SECTION_EN[s.id];
  if (s.news.length === 0) {
    return s.docs.length > 0 ? `${labels.short}: no new reports — ${plural(s.docs.length, "document")} on file` : `${labels.short}: no new reports`;
  }
  const newest = [...s.news].sort((x, y) => y.at - x.at)[0]!;
  return `${plural(s.news.length, "new report")} — ${newest.title} (${ageEn(newest.at, now)})`;
}

/**
 * 글로벌 영어 브리핑 본문(텍스트·HTML). 실을 내용이 없으면 null — 빈 메일을 보내지 않는다.
 * 들어오는 브리핑은 영어로 세운 것(buildKoreaBrief lang:"en")이어야 기사 제목이 영어로 나온다.
 */
export function renderGlobalBriefEmail(input: KoreaBrief, opts: GlobalBriefEmailOpts, limits: GlobalMailLimits = MAX): Block | null {
  const now = opts.now ?? input.generatedAt;
  const brief = briefForEmail(input, now);
  const active = brief.sections.filter((s) => s.active || s.news.length > 0 || s.docs.length > 0);
  const hasAny = active.length > 0 || brief.diplomacy.docs.length > 0;
  if (!hasAny) return null;

  const rows: Row[] = [
    ...active.map((s) => ({ id: s.id, label: SECTION_EN[s.id].title, short: SECTION_EN[s.id].short, line: sectionLine(s, now) })),
    {
      id: "documents",
      label: "Official documents",
      short: "Documents",
      line: brief.diplomacy.docs.length
        ? `${plural(brief.diplomacy.docs.length, "document")} — ${brief.diplomacy.docs[0]!.title}`
        : "Nothing on file today",
    },
  ];
  const numOf = (id: string) => rows.findIndex((r) => r.id === id) + 1;

  const text: string[] = [];
  const html: string[] = [
    `<a id="top" name="top" style="display:block;height:0;line-height:0;font-size:0"></a>`,
    `<h2 ${a("h2")}>Global briefing</h2><p ${a("note")}>${esc(
      "Our reading, not yet reviewed · reports from the last 24 hours; gazettes and statutes only as background for today's events",
    )}</p>`,
    `<p ${a("mailLead")}>${esc(
      "The same 24 hours we brief our Korean readers on, read from outside Seoul: what changed on each front, with the documents behind it. No Korea-specific judgment in this edition — the record and the primary sources only.",
    )}</p>`,
  ];
  text.push(
    "GLOBAL BRIEFING — the same 24 hours we brief our Korean readers on, read from outside Seoul.",
  );

  const sum = summaryBlock(rows);
  text.push(sum.text);
  html.push(sum.html);

  for (const s of active) {
    const b = sectionBlock(s, numOf(s.id), opts, now, limits);
    text.push("", b.text);
    html.push(b.html);
  }

  const dnum = numOf("documents");
  text.push("", `■ ${dnum}. Official documents`);
  html.push(anchor("documents"), sectionHead(dnum, "Official documents", "Recent first, background included"));
  const shown = new Set(active.flatMap((s) => s.docs.slice(0, limits.docs).map((d) => d.id)));
  const dipDocs = brief.diplomacy.docs.filter((d) => !shown.has(d.id)).slice(0, limits.diplomacy);
  if (brief.diplomacy.docs.length === 0) {
    const quiet = "No official documents on file.";
    text.push(quiet);
    html.push(`<p ${a("quiet")}>${esc(quiet)}</p>`);
  } else if (dipDocs.length === 0) {
    const quiet = "The documents are in their fronts above.";
    text.push(quiet);
    html.push(`<p ${a("quiet")}>${esc(quiet)}</p>`);
  }
  dipDocs.forEach((d, i) => {
    const when = `${d.issuer} · ${d.past ? "background · " : ""}${d.date}`;
    const row = i < limits.fullDipCards ? docRow(d, opts.publicBase, opts.images ?? {}, now) : tailRow(d.link, d.title, when);
    text.push(row.text);
    html.push(row.html);
  });
  html.push(toTop);

  const foot =
    "This is the English (global) edition: the 24-hour record and the primary documents behind it. Every report links to its original source and every document to the issuing body. A photo is the report's own lead image, not field confirmation. For reference only — not investment or navigation advice.";
  text.push("", foot);
  html.push(`<p ${a("foot")}>${esc(foot)}</p>`);
  return { text: text.join("\n"), html: html.join("\n") };
}

/** 미리보기 사진이 아직 없는 링크 주소들 — 호출하는 쪽이 fetchOgImages로 채워 opts.images에 넘긴다 */
export function globalLinksNeedingImages(brief: KoreaBrief): string[] {
  const urls: string[] = [];
  for (const s of brief.sections) {
    for (const n of s.news.slice(0, MAX.news)) if (!n.imageUrl) urls.push(n.link);
    for (const d of s.docs.slice(0, MAX.docs)) if (!d.photoUrl) urls.push(d.link);
  }
  for (const d of brief.diplomacy.docs.slice(0, MAX.diplomacy + 2)) if (!d.photoUrl) urls.push(d.link);
  return [...new Set(urls)];
}
