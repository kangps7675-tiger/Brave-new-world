import { esc } from "./emailLinkCard";
import { C, a } from "./emailTheme";

/**
 * 브리핑 메일 공용 레이아웃 — 한눈에 읽히는 머리말·핵심 지표·일정·대표 헤드라인·분야 머리·기사 항목·CTA.
 * 순수 함수만 둔다(워커·테스트 공용, 앱 별칭(@/) import 금지).
 *
 * 2026-12-21 — 모바일 우선·가독성 리디자인. SBHNews 뉴스레터처럼
 *   ① 브랜드·날짜·큰 제목·1줄 설명 → ② 핵심 지표 4칸 가로 스트립 → ③ `N건 발령/검증 · M건 속보 · K개 분야`
 *   ④ 이번 주/오늘 주요 일정(관전 포인트 1문장) → ⑤ 대표 헤드라인 1건 → ⑥ `■ 분야명 N건`과 기사 항목
 *   ⑦ 하단 CTA·수신 해지 푸터 순서로 읽힌다.
 *
 * 지키는 것
 *  - 숫자는 넘겨받은 값만 쓴다. 값이 없으면 빈칸이나 「자료 없음」으로 두고 지어내지 않는다.
 *  - 요약은 3~4줄 안에 들어가게 자르고(자르면 말줄임표), 없는 내용을 덧붙이지 않는다.
 *  - 모든 모양은 emailTheme의 이름 붙은 인라인 스타일로만 만든다(메일 프로그램이 CSS를 거의 못 읽는다).
 */

export type MailMetric = {
  label: string;
  value: string;
  /** "+3.6%" 처럼 부호가 붙은 등락률. 값이 없으면 비운다 */
  change?: string | null;
  direction?: "up" | "down" | "flat" | null;
};

export type ScheduleItem = {
  /** "12.23 08:30 KST" 같은 날짜·시각 라벨 */
  dateLabel: string;
  /** "물가" · "고용" · "선거" 같은 분류 라벨 */
  category?: string;
  title: string;
  /** 짧은 설명 — 오늘/며칠 뒤, 또는 한 줄 맥락 */
  desc?: string;
  /** 관전 포인트 1문장 */
  watch?: string;
  href?: string;
  linkLabel?: string;
};

export type HeadlineBlockInput = {
  label: string;
  title: string;
  summary?: string;
  meta?: string;
  links: { label: string; href: string }[];
};

export type NewsItemInput = {
  title: string;
  href: string;
  summary?: string;
  meta?: string;
  /** 왼쪽에 붙는 짧은 배지 — "[속보]" 빨간 배지 또는 "공식 문서" 시안 배지 */
  badge?: string;
  badgeKind?: "breaking" | "doc";
  ctaLabel?: string;
  /** 아래에 붙는 보조 링크(관보 PDF·보관본 등) */
  altLinks?: { label: string; href: string }[];
};

/** 요약을 3~4줄 안에 들어가는 길이로 자른다. 넘치면 말줄임표를 붙인다 */
export function clampText(text: string | undefined | null, max = 110): string {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  if (!flat) return "";
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}

const HTTP = /^https?:\/\//i;

/** 머리말 — 발행 날짜·굵고 큰 제목·1줄 서브 설명 */
export function briefHeader(input: { date: string; title: string; subtitle?: string }): string {
  return (
    `<div ${a("briefHead")}>` +
    `<div ${a("briefDate")}>${esc(input.date)}</div>` +
    `<h1 ${a("headlineTitle")}>${esc(input.title)}</h1>` +
    (input.subtitle ? `<p ${a("headlineSub")}>${esc(input.subtitle)}</p>` : "") +
    `</div>`
  );
}

/** 핵심 지표 4칸 가로 스트립 — 라벨·값·등락률(+ 초록 / - 빨강). 넘긴 값만 그리고 빈 값은 「자료 없음」 */
export function metricStrip(metrics: readonly MailMetric[]): string {
  const cells = metrics.slice(0, 4);
  if (cells.length === 0) return "";
  const tds = cells.map((m, i) => {
    const dir = m.direction ?? (m.change ? (/^[+-]/.test(m.change.trim()) ? (m.change.trim().startsWith("-") ? "down" : "up") : null) : null);
    const changeStyle = dir === "up" ? a("metricUp") : dir === "down" ? a("metricDown") : a("metricFlat");
    const change = m.change ? `<p ${changeStyle}>${esc(m.change)}</p>` : "";
    return (
      `<td ${i === 0 ? a("metricCell") : a("metricCellSep")}>` +
      `<p ${a("metricLabel")}>${esc(m.label)}</p>` +
      `<p ${a("metricValue")}>${esc(m.value)}</p>` +
      change +
      `</td>`
    );
  });
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ${a("metricTable")}><tr>${tds.join("")}</tr></table>`;
}

/** 1줄 요약 카운트 — `N건 발령/검증 · M건 속보 · K개 분야` (영어 판은 같은 뜻의 영어 라벨) */
export function countLineText(counts: { official: number; news: number; sections: number }, lang: "ko" | "en" = "ko"): string {
  if (lang === "en") {
    const docs = `${counts.official} official document${counts.official === 1 ? "" : "s"}`;
    const news = `${counts.news} report${counts.news === 1 ? "" : "s"}`;
    const fronts = `${counts.sections} front${counts.sections === 1 ? "" : "s"}`;
    return `${docs} · ${news} · ${fronts}`;
  }
  return `${counts.official}건 발령/검증 · ${counts.news}건 속보 · ${counts.sections}개 분야`;
}

export function countLine(counts: { official: number; news: number; sections: number }, lang: "ko" | "en" = "ko"): string {
  return `<p ${a("countLine")}>${esc(countLineText(counts, lang))}</p>`;
}

/** 이번 주/오늘 주요 일정 — 날짜·분류 라벨 + 굵은 제목 + 짧은 설명 + 관전 포인트 1문장 */
export function scheduleSection(heading: string, items: readonly ScheduleItem[], opts: { dataAttr?: string; watchLabel?: string } = {}): string {
  if (items.length === 0) return "";
  const watchLabel = opts.watchLabel ?? "관전 포인트";
  const rows = items
    .map((item) => {
      const cat = item.category ? `<span ${a("schedCat")}>${esc(item.category)}</span>` : "";
      const title = item.href && HTTP.test(item.href)
        ? `<a href="${esc(item.href)}" ${a("itemTitleLink")}>${esc(item.title)}</a>`
        : esc(item.title);
      return (
        `<div ${a("schedItem")}>` +
        `<div ${a("schedLabel")}>${cat}${esc(item.dateLabel)}</div>` +
        `<div ${a("schedTitle")}>${title}</div>` +
        (item.desc ? `<p ${a("schedDesc")}>${esc(item.desc)}</p>` : "") +
        (item.watch ? `<p ${a("schedWatch")}><span ${a("schedWatchLabel")}>${esc(watchLabel)}</span>${esc(item.watch)}</p>` : "") +
        `</div>`
      );
    })
    .join("");
  const attr = opts.dataAttr ? ` ${opts.dataAttr}` : "";
  return `<div${attr}><div ${a("schedHead")}><span ${a("catDot")} style="color:${C.accent}">■</span>${esc(heading)}</div>${rows}</div>`;
}

/** 대표 헤드라인 1건 — 카테고리 라벨 + 큰 굵은 제목 + 3~4줄 핵심 요약 + 원문 / 터미널 링크 */
export function headlineBlock(h: HeadlineBlockInput): string {
  const links = h.links
    .filter((l) => HTTP.test(l.href))
    .map((l) => `<a href="${esc(l.href)}" ${a("headLink")}>${esc(l.label)}</a>`)
    .join(`<span ${a("headLinkSep")}>·</span>`);
  return (
    `<div ${a("headBlock")}>` +
    `<div ${a("headLabel")}>${esc(h.label)}</div>` +
    `<div ${a("headTitle")}>${esc(h.title)}</div>` +
    (h.summary ? `<p ${a("headSummary")}>${esc(h.summary)}</p>` : "") +
    (h.meta ? `<p ${a("headMeta")}>${esc(h.meta)}</p>` : "") +
    (links ? `<p ${a("headLinks")}>${links}</p>` : "") +
    `</div>`
  );
}

/** 분야 머리 — 색 도트 `■` + 분야명 + 건수. unit으로 다른 언어의 단위를 바꾼다(영어·번역 판은 빈 문자열) */
export function categoryHead(title: string, count: number, color: string = C.dotBlue, num?: number, unit: string = "건"): string {
  const no = num ? `<span ${a("catCount")}>${num}.</span> ` : "";
  return (
    `<div ${a("catHead")}>` +
    no +
    `<span ${a("catDot")} style="color:${esc(color)}">■</span>` +
    `<span ${a("catName")}>${esc(title)}</span>` +
    `<span ${a("catCount")}>${count}${esc(unit)}</span>` +
    `</div>`
  );
}

/** 기사·문서 항목 — 굵은 제목(+속보/공식 문서 배지) + 3~4줄 요약 + 메타 + 원문 링크 */
export function newsItem(item: NewsItemInput): string {
  const badge = item.badge
    ? `<span ${item.badgeKind === "breaking" ? a("badgeBreak") : a("badgeDoc")}>${esc(item.badge)}</span>`
    : "";
  const summary = clampText(item.summary, 110);
  const alts = (item.altLinks ?? [])
    .filter((l) => HTTP.test(l.href))
    .map((l) => `<a href="${esc(l.href)}" ${a("itemAltLink")}>${esc(l.label)}</a>`)
    .join(" · ");
  return (
    `<div ${a("item")}>` +
    `<p ${a("itemTitle")}>${badge}<a href="${esc(item.href)}" ${a("itemTitleLink")}>${esc(item.title)}</a></p>` +
    (summary ? `<p ${a("itemSummary")}>${esc(summary)}</p>` : "") +
    (item.meta ? `<p ${a("itemMeta")}>${esc(item.meta)}</p>` : "") +
    `<p ${a("itemCta")}><a href="${esc(item.href)}" ${a("itemCtaLink")}>${esc(item.ctaLabel ?? "원문 보기 ↗")}</a>` +
    (alts ? ` <span ${a("headLinkSep")}>·</span> ${alts}` : "") +
    `</p>` +
    `</div>`
  );
}

/** 하단 CTA 상자 — 제목·설명·버튼 */
export function actionBox(input: {
  title?: string;
  text?: string;
  href: string;
  label: string;
  sub?: string;
}): string {
  return (
    `<div ${a("ctaBox")}>` +
    (input.title ? `<p ${a("ctaTitle")}>${esc(input.title)}</p>` : "") +
    (input.text ? `<p ${a("ctaText")}>${esc(input.text)}</p>` : "") +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" ${a("ctaWrap")}>` +
    `<a href="${esc(input.href)}" ${a("cta")}>${esc(input.label)} →</a></td></tr></table>` +
    (input.sub ? `<p ${a("ctaSub")}>${esc(input.sub)}</p>` : "") +
    `</div>`
  );
}
