/**
 * 언어별 브리핑 — 글로벌 영어 판(`global-en`)을 구독자의 언어로 옮겨 같은 모양의 메일로 만든다.
 * 순수 함수 + fetch만 둔다(워커·테스트 공용, 앱 별칭 import 금지).
 *
 * 지키는 것
 *  - 번역은 **언어당 하루 한 번**이다. 구독자가 있는 언어만 부르고(`translateLocalePlan`을 부르는 쪽이 정한다),
 *    같은 날 같은 언어 구독자 전원이 그 한 번의 결과를 나눠 쓴다. 키가 없거나 호출이 실패하면 null을 돌려
 *    부르는 쪽이 영어 원문(`global-en`)으로 보내게 한다 — 발송이 번역 때문에 깨지지 않는다.
 *  - 번역하는 것은 화면에 실제로 실릴 것만이다: 판 이름·라벨, 전선 이름, 기사 제목, 공식 문서 제목·요약,
 *    전선별 「24시간 기록」 문장. 기사 링크·출처 이름·발행 시각은 그대로 둔다(출처는 번역하지 않는다).
 *  - 번역 응답이 배열 길이·순서에서 어긋나면 그 언어는 통째로 영어로 돌아간다(반쯤 섞인 메일을 만들지 않는다).
 *  - 오른쪽에서 왼쪽 언어(ar·he·fa)는 본문에 dir="rtl"을 단다.
 *
 * 한국 판(`kr`)은 이 파일을 쓰지 않는다 — 한국 시사점은 한국어 판의 몫이다.
 */

import { LANG_ENGLISH_NAME, RTL_LANGS, localeTag, needsTranslation, type EmailLang } from "../emailGeo";
import { esc } from "../emailLinkCard";
import { C, EMAIL_CSS, MAIL_BYTES_MAX, a, mailBand, mailBytes, mailShell } from "../emailTheme";
import { actionBox, briefHeader, categoryHead, clampText, headlineBlock, metricStrip, newsItem, type MailMetric } from "../emailLayout";
import { briefForEmail } from "./briefForEmail";
import type { BriefDoc, BriefNews, BriefSectionId, KoreaBrief } from "./koreaBrief";
import { renderScheduleFromCalendar } from "./traderTerminalMail";

/** 한국 판·영어 판과 같은 길이 상한(Gmail 102KB) — text-first 레이아웃이라 사진 카드가 없다 */
const MAX = { news: 10, docs: 5, diplomacy: 8 } as const;

/** 길이가 넘칠 때 차례로 줄여 보는 단계 — 번역문이 원문보다 길어도 Gmail에서 잘리지 않게 */
const FIT: readonly { news: number; docs: number; diplomacy: number }[] = [
  MAX,
  { news: 8, docs: 4, diplomacy: 6 },
  { news: 6, docs: 3, diplomacy: 5 },
  { news: 4, docs: 2, diplomacy: 3 },
  { news: 3, docs: 2, diplomacy: 3 },
];

/** 계획을 그대로 두고 실을 항목만 줄인 사본 — 이미 번역이 끝난 뒤라 strings·slots는 다시 쓰지 않는다 */
function trimPlan(plan: LocalePlan, limits: { news: number; docs: number; diplomacy: number }): LocalePlan {
  return {
    ...plan,
    fronts: plan.fronts.map((f) => ({ ...f, news: f.news.slice(0, limits.news), docs: f.docs.slice(0, limits.docs) })),
    diploDocs: plan.diploDocs.slice(0, limits.diplomacy),
  };
}

/**
 * 번역을 한 번에 보내는 글자·문자열 상한.
 * 근거 기사를 넓히면 제목·요약 문자열이 200개를 넘어 한 요청의 응답이 잘릴 수 있다(잘리면 그 언어는 영어로 돌아간다).
 * 언어당 호출은 여러 번이 되지만, 구독자가 있는 언어는 하루 한 번만 번역하는 규칙은 그대로다(이 함수는 언어당 한 번 불린다).
 */
const TRANSLATE_CHUNK_CHARS = 6000;
const TRANSLATE_CHUNK_STRINGS = 80;

export const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";

/** 키 발급 후 ANTHROPIC_MODEL 로 덮어쓰기 — 워커 env와 같은 기본값 */
export const DEFAULT_LOCALE_MODEL = "claude-sonnet-4-6";

/** 번역하는 고정 라벨 — 순서가 곧 응답 배열의 순서다 */
export const LOCALE_LABEL_KEYS = [
  "band",
  "note",
  "lead",
  "summaryTitle",
  "documents",
  "documentsSub",
  "badgeReport",
  "badgeDocument",
  "badgeArchive",
  "openOriginal",
  "openArchived",
  "backTop",
  "tag24h",
  "tagNewest",
  "tagOnFile",
  "tagNext",
  "readNext",
  "quietFront",
  "quietNoDocs",
  "quietDocsAbove",
  "keepCopy",
  "foot",
  "openGlobe",
  "unsubscribe",
  "leadToday",
  "countDocs",
  "countReports",
  "countFronts",
  "openTerminal",
  "ctaTitle",
  "ctaText",
] as const;

export type LocaleLabelKey = (typeof LOCALE_LABEL_KEYS)[number];

/** 영어 원문 라벨 — 번역이 없거나 실패한 항목은 이 값으로 돌아간다 */
export const EN_LOCALE_LABELS: Record<LocaleLabelKey, string> = {
  band: "Global briefing",
  note: "Our reading, not yet reviewed · reports from the last 24 hours; gazettes and statutes only as background for today's events",
  lead: "The same 24 hours we brief our Korean readers on, read from outside Seoul: what changed on each front, with the documents behind it. No Korea-specific judgment in this edition — the record and the primary sources only.",
  summaryTitle: "THE LAST 24 HOURS, FRONT BY FRONT",
  documents: "Official documents",
  documentsSub: "Recent first, background included",
  badgeReport: "Report",
  badgeDocument: "Official document",
  badgeArchive: "Archive",
  openOriginal: "Open original ↗",
  openArchived: "Open archived copy ↗",
  backTop: "↑ Back to the summary",
  tag24h: "24h",
  tagNewest: "Newest",
  tagOnFile: "On file",
  tagNext: "Next",
  readNext: "The documents above are the record this read is built on.",
  quietFront: "No new reports in the last 24 hours. We did not fill the gap with older stories.",
  quietNoDocs: "No official documents on file.",
  quietDocsAbove: "The documents are in their fronts above.",
  keepCopy: "The copy we keep",
  foot: "One email a day, to subscribers only. Every report links to its original source and every document to the issuing body. A photo is the report's own lead image, not field confirmation. For reference only — not investment or navigation advice.",
  openGlobe: "Open the globe",
  unsubscribe: "Unsubscribe (one click)",
  leadToday: "Today's lead",
  countDocs: "official documents",
  countReports: "reports",
  countFronts: "fronts",
  openTerminal: "Open in terminal →",
  ctaTitle: "Open CrossCheckGlobe",
  ctaText: "Live order books, whale alerts and the A4 official record open in the terminal.",
};

const SECTION_NAME: Record<BriefSectionId, { title: string; subtitle: string; short: string }> = {
  ukraine: { title: "Russia–Ukraine", subtitle: "The front line and Europe's rearmament", short: "Ukraine" },
  "middle-east": { title: "Middle East", subtitle: "Hormuz, the Red Sea and energy", short: "Middle East" },
  "china-taiwan": { title: "Taiwan Strait and China", subtitle: "US–China competition and the chip supply chain", short: "Taiwan" },
  "korea-japan": { title: "Korean Peninsula and Japan", subtitle: "North Korea, Russia–North Korea ties and the US–Japan–ROK axis", short: "Korea/Japan" },
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** 영어로 된 「몇 분·시간·일 전」 — 번역 문장 안에 그대로 넣는다 */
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

/** 메일 제목·머리띠의 날짜 — UTC 날짜를 구독자 언어의 표기로 */
export function localeDateLabel(now: number, lang: EmailLang): string {
  try {
    return new Intl.DateTimeFormat(localeTag(lang), {
      day: "numeric",
      month: "short",
      year: "numeric",
      weekday: "short",
      timeZone: "UTC",
    }).format(new Date(now));
  } catch {
    return new Date(now).toISOString().slice(0, 10);
  }
}

/** 번역 요청이 돌려줄 문자열 하나의 자리 */
type Slot =
  | { t: "label"; key: LocaleLabelKey }
  | { t: "section"; id: BriefSectionId; f: "title" | "subtitle" | "short" }
  | { t: "news"; sid: BriefSectionId; i: number }
  | { t: "doc"; sid: BriefSectionId; i: number; f: "title" | "excerpt" }
  | { t: "read"; sid: BriefSectionId; i: number }
  | { t: "diplo"; i: number; f: "title" | "excerpt" };

export type LocalePlanFront = {
  id: BriefSectionId;
  title: string;
  subtitle: string;
  short: string;
  news: { item: BriefNews; title: string }[];
  docs: { item: BriefDoc; title: string; excerpt?: string }[];
  /** 24시간 기록 문장 — 앞의 라벨(tag24h·tagNewest·tagOnFile)은 라벨 번역을 쓴다 */
  read: { tag: Extract<LocaleLabelKey, "tag24h" | "tagNewest" | "tagOnFile">; text: string }[];
};

export type LocalePlan = {
  lang: EmailLang;
  now: number;
  labels: Record<LocaleLabelKey, string>;
  sections: { id: BriefSectionId; title: string; subtitle: string; short: string }[];
  fronts: LocalePlanFront[];
  diploDocs: { item: BriefDoc; title: string; excerpt?: string }[];
  /** 번역에 보낼 문자열 — slots와 1:1 */
  strings: string[];
  slots: Slot[];
};

function docExcerpt(d: BriefDoc): string | undefined {
  const text = d.summaryExcerpt?.trim();
  return text ? text.slice(0, 400) : undefined;
}

/** 전선 하나의 24시간 기록 문장 — 숫자·기간을 넣은 완성 문장이라 번역기가 수(數)에 맞춰 옮길 수 있다 */
function readLines(
  news: BriefNews[],
  docs: BriefDoc[],
  now: number,
): { tag: "tag24h" | "tagNewest" | "tagOnFile"; text: string }[] {
  const lines: { tag: "tag24h" | "tagNewest" | "tagOnFile"; text: string }[] = [];
  if (news.length === 0) return lines;
  const sources = new Set(news.map((n) => n.source)).size;
  const newest = [...news].sort((x, y) => y.at - x.at)[0]!;
  lines.push({
    tag: "tag24h",
    text: `In the last 24 hours: ${plural(news.length, "new report")} from ${plural(sources, "outlet")}; newest ${ageEn(newest.at, now)}.`,
  });
  lines.push({ tag: "tagNewest", text: `Newest: ${newest.source} — ${ageEn(newest.at, now)}.` });
  if (docs.length > 0) {
    const first = docs[0]!;
    lines.push({ tag: "tagOnFile", text: `On file: ${first.issuer} (${first.date}).` });
  }
  return lines;
}

/**
 * 영어 글로벌 브리핑 하나를 번역할 준비가 된 계획으로 바꾼다.
 * 화면에 실릴 것만 골라 slots·strings를 만들므로, 번역 응답을 자리별로 되돌려 놓기만 하면 된다.
 */
export function buildLocalePlan(brief: KoreaBrief, now: number, lang: EmailLang): LocalePlan | null {
  const b = briefForEmail(brief, now);
  const active = b.sections.filter((s) => s.active || s.news.length > 0 || s.docs.length > 0);
  const shown = new Set(active.flatMap((s) => s.docs.slice(0, MAX.docs).map((d) => d.id)));
  const diploDocs = b.diplomacy.docs.filter((d) => !shown.has(d.id)).slice(0, MAX.diplomacy);
  if (active.length === 0 && b.diplomacy.docs.length === 0) return null;

  const labels: Record<LocaleLabelKey, string> = { ...EN_LOCALE_LABELS };
  const sections = (Object.keys(SECTION_NAME) as BriefSectionId[]).map((id) => ({ id, ...SECTION_NAME[id] }));
  const strings: string[] = [];
  const slots: Slot[] = [];
  const push = (text: string, slot: Slot) => {
    strings.push(text);
    slots.push(slot);
  };

  for (const key of LOCALE_LABEL_KEYS) push(labels[key], { t: "label", key });
  for (const section of sections) {
    push(section.title, { t: "section", id: section.id, f: "title" });
    push(section.subtitle, { t: "section", id: section.id, f: "subtitle" });
    push(section.short, { t: "section", id: section.id, f: "short" });
  }

  const fronts: LocalePlanFront[] = active.map((s) => {
    const name = SECTION_NAME[s.id];
    const news = s.news.slice(0, MAX.news);
    const docs = s.docs.slice(0, MAX.docs);
    news.forEach((item, i) => push(item.title, { t: "news", sid: s.id, i }));
    docs.forEach((item, i) => {
      push(item.title, { t: "doc", sid: s.id, i, f: "title" });
      const excerpt = docExcerpt(item);
      if (excerpt) push(excerpt, { t: "doc", sid: s.id, i, f: "excerpt" });
    });
    const read = readLines(news, docs, now);
    read.forEach((line, i) => push(line.text, { t: "read", sid: s.id, i }));
    return {
      id: s.id,
      title: name.title,
      subtitle: name.subtitle,
      short: name.short,
      news: news.map((item) => ({ item, title: item.title })),
      docs: docs.map((item) => ({ item, title: item.title, excerpt: docExcerpt(item) })),
      read,
    };
  });

  const diplo = diploDocs.map((item, i) => {
    push(item.title, { t: "diplo", i, f: "title" });
    const excerpt = docExcerpt(item);
    if (excerpt) push(excerpt, { t: "diplo", i, f: "excerpt" });
    return { item, title: item.title, excerpt };
  });

  return { lang, now, labels, sections, fronts, diploDocs: diplo, strings, slots };
}

/** 번역 응답을 계획의 자리마다 되돌려 놓는다. 길이가 어긋나거나 빈 값이면 null(그 언어는 영어로 간다) */
export function applyLocaleStrings(plan: LocalePlan, translated: unknown): LocalePlan | null {
  if (!Array.isArray(translated) || translated.length !== plan.strings.length) return null;
  if (!translated.every((s) => typeof s === "string" && s.trim().length > 0)) return null;

  const next: LocalePlan = {
    ...plan,
    labels: { ...plan.labels },
    sections: plan.sections.map((s) => ({ ...s })),
    fronts: plan.fronts.map((f) => ({
      ...f,
      news: f.news.map((n) => ({ ...n })),
      docs: f.docs.map((d) => ({ ...d })),
      read: f.read.map((r) => ({ ...r })),
    })),
    diploDocs: plan.diploDocs.map((d) => ({ ...d })),
    strings: [...plan.strings],
    slots: [...plan.slots],
  };

  plan.slots.forEach((slot, i) => {
    const value = String(translated[i]).trim();
    if (!value) return;
    switch (slot.t) {
      case "label":
        next.labels[slot.key] = value;
        break;
      case "section": {
        const section = next.sections.find((s) => s.id === slot.id);
        if (section) section[slot.f] = value;
        const front = next.fronts.find((f) => f.id === slot.id);
        if (front) front[slot.f] = value;
        break;
      }
      case "news": {
        const front = next.fronts.find((f) => f.id === slot.sid);
        if (front?.news[slot.i]) front.news[slot.i]!.title = value;
        break;
      }
      case "doc": {
        const front = next.fronts.find((f) => f.id === slot.sid);
        const doc = front?.docs[slot.i];
        if (doc) doc[slot.f] = value;
        break;
      }
      case "read": {
        const front = next.fronts.find((f) => f.id === slot.sid);
        const line = front?.read[slot.i];
        if (line) line.text = value;
        break;
      }
      case "diplo": {
        const doc = next.diploDocs[slot.i];
        if (doc) doc[slot.f] = value;
        break;
      }
    }
  });
  next.strings = translated.map((s) => String(s).trim());
  return next;
}

/** 번역 프롬프트 — 건조한 통신사 데스크 문체. AI 티 나는 말투·설명·덧붙임을 넣지 않게 한다 */
export function localePromptSystem(lang: EmailLang): string {
  const language = LANG_ENGLISH_NAME[lang];
  return [
    `You translate a daily geopolitical news briefing into ${language} for subscribers of CrossCheckGlobe, a service that cross-checks breaking news against primary sources.`,
    "Write like a wire-service desk editor: plain, dry, factual news-briefing prose in the target language. No marketing adjectives, no exclamation marks, no calls to action you were not given, no editorialising, no added explanation, no apologies or notes about being a translation.",
    // 2026-12-31 후속 — 한국어 구독자 메일만 짧게 어문 규칙을 덧붙인다(다른 언어 프롬프트·비용은 그대로)
    ...(lang === "ko"
      ? [
          'For Korean, write natural Korean 어문: keep Korean word order and particles, drop redundant pronouns, and avoid literal calques such as "이것은 ~한 방법입니다" for "This is a way to ~".',
        ]
      : []),
    "Keep every number, date, URL and organisation name exactly as given. Keep outlet and agency names (Reuters, AP, UKMTO, NATO, Federal Register) untranslated unless the target language has a long-standing conventional form; use the form a local newspaper would print for country and place names.",
    "Short interface labels (24h, Next, On file, Report, Archive) should be the natural short equivalent in the target language, not a sentence.",
    "The strings are in the order they appear in the email. Translate each one and return them in the same order with the same count — never merge, split, drop or reorder.",
    'Return only JSON: {"strings": ["...", "..."]} with exactly one string per input string.',
  ].join("\n");
}

/** 번역 요청 본문 — 문자열 묶음 하나 */
export function localePromptUser(lang: EmailLang, strings: readonly string[]): string {
  return JSON.stringify(
    { language: LANG_ENGLISH_NAME[lang], locale: localeTag(lang), count: strings.length, strings },
    null,
    0,
  );
}

/** 번역 프롬프트 한 벌 — 계획 전체(테스트·검사용) */
export function buildLocalePrompt(plan: LocalePlan): { system: string; user: string } {
  return { system: localePromptSystem(plan.lang), user: localePromptUser(plan.lang, plan.strings) };
}

/** 계획의 문자열을 응답이 잘리지 않을 크기로 나눈다 — 순서는 그대로다 */
export function localeChunks(strings: readonly string[]): string[][] {
  const chunks: string[][] = [];
  let cur: string[] = [];
  let chars = 0;
  for (const s of strings) {
    const next = cur.length + 1;
    if (cur.length > 0 && (next > TRANSLATE_CHUNK_STRINGS || chars + s.length > TRANSLATE_CHUNK_CHARS)) {
      chunks.push(cur);
      cur = [];
      chars = 0;
    }
    cur.push(s);
    chars += s.length;
  }
  if (cur.length > 0) chunks.push(cur);
  return chunks;
}

export type LocaleTranslateOptions = {
  /** 서버 Anthropic 키 — 없으면 번역하지 않는다(부르는 쪽이 영어로 보낸다) */
  apiKey: string | null | undefined;
  model?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

/** 응답 본문에서 번역 배열만 꺼낸다 — 코드 펜스·앞뒤 설명이 붙어도 읽는다 */
export function parseLocaleTranslation(raw: string): unknown[] | null {
  const text = raw.trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as { strings?: unknown };
    return Array.isArray(parsed.strings) ? parsed.strings : null;
  } catch {
    return null;
  }
}

/**
 * 계획 하나를 구독자 언어로 번역한다 — **언어당 한 번**만 부르는 것은 이 함수를 부르는 쪽의 책임이다.
 * 문자열이 많으면(근거 기사를 넓힌 날) 응답이 잘리지 않게 여러 묶음으로 나눠 보내고, 순서대로 이어 붙인다.
 * 한 묶음이라도 실패하면 null을 돌려준다(반쯤 번역된 메일을 보내지 않고 영어 원문으로 간다).
 */
export async function translateLocalePlan(
  plan: LocalePlan,
  options: LocaleTranslateOptions,
): Promise<LocalePlan | null> {
  if (!needsTranslation(plan.lang)) return plan;
  const apiKey = options.apiKey?.trim();
  if (!apiKey) return null;
  const fetchImpl = options.fetchImpl ?? fetch;
  const system = localePromptSystem(plan.lang);
  const translated: string[] = [];

  for (const chunk of localeChunks(plan.strings)) {
    const user = localePromptUser(plan.lang, chunk);
    // 응답 길이는 묶음 길이에 맞추고, 그래도 모자라면 이 묶음은 실패로 본다(잘린 JSON을 반으로 쓰지 않는다)
    const maxTokens = Math.min(8000, Math.max(1500, Math.ceil(user.length / 2)));
    try {
      const res = await fetchImpl(ANTHROPIC_MESSAGES_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: options.model?.trim() || DEFAULT_LOCALE_MODEL,
          max_tokens: maxTokens,
          temperature: 0,
          system,
          messages: [{ role: "user", content: user }],
        }),
        signal: AbortSignal.timeout(options.timeoutMs ?? 45_000),
      });
      if (!res.ok) return null;
      const payload = (await res.json()) as { content?: { type?: string; text?: string }[] };
      const text = (payload.content ?? [])
        .filter((block) => block.type === "text" && typeof block.text === "string")
        .map((block) => block.text as string)
        .join("\n");
      if (!text.trim()) return null;
      const parsed = parseLocaleTranslation(text);
      if (!parsed || parsed.length !== chunk.length) return null;
      translated.push(...parsed.map((s) => String(s)));
    } catch {
      return null;
    }
  }

  return applyLocaleStrings(plan, translated);
}

type Block = { text: string; html: string };

const localeSectionDot = (id: BriefSectionId): string =>
  id === "ukraine" ? C.dotBlue : id === "middle-east" ? C.dotRose : id === "china-taiwan" ? C.dotViolet : C.dotGreen;

function localeNewsRow(item: BriefNews, title: string, labels: LocalePlan["labels"], now: number): Block {
  const meta = `${item.source} · ${ageEn(item.at, now)}`;
  return {
    text: [`- [${labels.badgeReport}] ${title}`, `  ${meta}`, `  ${labels.openOriginal}: ${item.link}`].join("\n"),
    html: newsItem({
      title,
      href: item.link,
      meta,
      badge: labels.badgeReport,
      badgeKind: "doc",
      ctaLabel: labels.openOriginal,
    }),
  };
}

function localeDocRow(
  d: BriefDoc,
  title: string,
  excerpt: string | undefined,
  labels: LocalePlan["labels"],
  publicBase: string,
): Block {
  const file = d.fileUrl ? `${publicBase.replace(/\/+$/, "")}${d.fileUrl}` : undefined;
  const kept = file && /^https:\/\//i.test(file) ? { label: labels.keepCopy, href: file } : null;
  const meta = `${d.issuer} · ${d.date}`;
  const summary = clampText(excerpt, 110);
  return {
    text: [
      `- [${labels.badgeDocument}] ${title}`,
      ...(summary ? [`  ${summary}`] : []),
      `  ${meta}`,
      `  ${labels.openOriginal}: ${d.link}`,
      ...(kept ? [`  ${kept.label}: ${kept.href}`] : []),
    ].join("\n"),
    html: newsItem({
      title,
      href: d.link,
      summary: excerpt,
      meta,
      badge: labels.badgeDocument,
      badgeKind: "doc",
      ctaLabel: labels.openOriginal,
      altLinks: kept ? [kept] : undefined,
    }),
  };
}

function frontSection(plan: LocalePlan, front: LocalePlanFront, num: number, publicBase: string): Block {
  const { labels, now } = plan;
  const text: string[] = [];
  const html: string[] = [];
  const anchor = `<a id="sec-${esc(front.id)}" name="sec-${esc(front.id)}" style="display:block;height:0;line-height:0;font-size:0"></a>`;
  const count = front.news.length + front.docs.length;
  text.push(`■ ${num}. ${front.title} — ${front.subtitle} (${count})`);
  html.push(anchor, categoryHead(front.title, count, localeSectionDot(front.id), num, ""));
  html.push(`<p ${a("note")}>${esc(front.subtitle)}</p>`);

  if (front.news.length === 0) {
    text.push(labels.quietFront);
    html.push(`<p ${a("quiet")}>${esc(labels.quietFront)}</p>`);
  }
  front.news.forEach((n) => {
    const row = localeNewsRow(n.item, n.title, labels, now);
    text.push(row.text);
    if (row.html) html.push(row.html);
  });
  front.docs.forEach((doc) => {
    const row = localeDocRow(doc.item, doc.title, doc.excerpt, labels, publicBase);
    text.push(row.text);
    html.push(row.html);
  });
  if (front.read.length > 0) {
    text.push(`  Global read · ${front.title}`);
    html.push(`<div ${a("imp")}><div ${a("impTitle")}>Global read · ${esc(front.title)}</div>`);
    for (const line of front.read) {
      text.push(`  ${line.text}`);
      html.push(`<p ${a("impFact")}><span ${a("tagFact")}>${esc(labels[line.tag])}</span> ${esc(line.text)}</p>`);
    }
    text.push(`  ${labels.readNext}`);
    html.push(`<p ${a("watch")}><span ${a("watchLabel")}>${esc(labels.tagNext)}</span> ${esc(labels.readNext)}</p></div>`);
  }
  text.push(`  ${labels.backTop}`);
  html.push(`<p ${a("top")}><a href="#top" ${a("topLink")}>${esc(labels.backTop)}</a></p>`);
  return { text: text.join("\n"), html: html.join("\n") };
}

export type LocaleMailInput = {
  plan: LocalePlan;
  /** 메일을 만드는 시각 — 없으면 계획의 시각 */
  now?: number;
  /** 확인·수신 해지 링크의 공개 주소 */
  publicBase: string;
  /** 구독자별 해지 링크 */
  unsubscribeUrl: string;
  /** 화면에서 같은 브리핑을 보는 주소. 없으면 publicBase의 첫 화면 */
  webUrl?: string;
  /** 상단 핵심 지표 4칸 스트립 — 트레이더 인텔의 실제 시세를 넘긴다 */
  metrics?: readonly MailMetric[];
  /** 본문 앞에 붙는 칸(트레이더 인텔리전스 브리핑) — 영어 라벨로 나간다(원문 소스가 영어다) */
  leading?: { text: string; html: string }[];
  /** 본문 뒤에 붙는 칸(내 나라 시사점·오늘의 해협) — 이 칸들은 영어 라벨로 나간다(원문 소스가 영어다) */
  sections?: { text: string; html: string }[];
};

/**
 * 언어별 브리핑 메일 한 통 — 영어 판과 같은 다크·가독성 레이아웃, 라벨과 본문만 구독자 언어다.
 * 실을 것이 없으면 null(빈 메일을 보내지 않는다).
 */
export function renderLocaleBriefMail(
  input: LocaleMailInput,
): { subject: string; text: string; html: string } | null {
  // 번역문이 원문보다 길어 Gmail 한도(102KB)에 닿으면 뒤에서부터 항목을 덜어 내며 다시 그린다
  let out = renderLocaleBriefMailOnce(input);
  for (const limits of FIT.slice(1)) {
    if (!out || mailBytes(out.html) <= MAIL_BYTES_MAX) break;
    out = renderLocaleBriefMailOnce({ ...input, plan: trimPlan(input.plan, limits) });
  }
  return out;
}

function renderLocaleBriefMailOnce(
  input: LocaleMailInput,
): { subject: string; text: string; html: string } | null {
  const { plan } = input;
  const leading = input.leading ?? [];
  if (plan.fronts.length === 0 && plan.diploDocs.length === 0 && leading.length === 0) return null;
  const { labels } = plan;
  const now = input.now ?? plan.now;
  const base = input.publicBase.replace(/\/+$/, "");
  const web = input.webUrl ?? `${base}/`;
  const terminal = `${base}/?enter=1`;
  const date = localeDateLabel(now, plan.lang);
  const subject = `[CrossCheckGlobe] ${labels.band} · ${date}`;
  const preheader = labels.lead.length > 140 ? `${labels.lead.slice(0, 137)}…` : labels.lead;
  const hasBrief = plan.fronts.length > 0 || plan.diploDocs.length > 0;

  // 1줄 카운트 — 발령/검증(공식 문서) · 속보(새 소식) · 분야
  const docIds = new Set<string>([
    ...plan.fronts.flatMap((f) => f.docs.map((d) => d.item.id)),
    ...plan.diploDocs.map((d) => d.item.id),
  ]);
  const newsCount = plan.fronts.reduce((n, f) => n + f.news.length, 0);
  const countStr = `${docIds.size} ${labels.countDocs} · ${newsCount} ${labels.countReports} · ${plan.fronts.length} ${labels.countFronts}`;

  const leadHtml = leading.map((s) => s.html).join("");
  const leadText = leading.map((s) => s.text).join("\n\n");
  // 트레이더 노트가 없는 날에도 주요 일정 칸은 남긴다(영어 라벨)
  const fallbackSchedule = leading.length === 0 ? renderScheduleFromCalendar(now, "en") : { html: "", text: "" };
  const text: string[] = [...(leadText ? [leadText, ""] : []), `${labels.band.toUpperCase()} — ${date}`, "", labels.lead, "", countStr];
  const html: string[] = [
    `<a id="top" name="top" style="display:block;height:0;line-height:0;font-size:0"></a>`,
    briefHeader({ date, title: labels.band, subtitle: clampText(labels.lead, 130) }),
    metricStrip(input.metrics ?? []),
    `<p ${a("countLine")}>${esc(countStr)}</p>`,
    fallbackSchedule.html,
    leadHtml,
    ...(hasBrief ? [`<p ${a("note")}>${esc(labels.note)}</p>`] : []),
  ];

  // 대표 헤드라인 1건 — 싣는 범위 안에서 가장 새로운 기사
  let leadPick: { front: LocalePlanFront; news: { item: BriefNews; title: string } } | null = null;
  for (const front of plan.fronts) {
    for (const n of front.news) {
      if (!/^https?:\/\//i.test(n.item.link)) continue;
      if (!leadPick || n.item.at > leadPick.news.item.at) leadPick = { front, news: n };
    }
  }
  if (leadPick) {
    const label = `${labels.leadToday} · ${leadPick.front.title}`;
    const summary = leadPick.front.read[0]?.text ?? labels.quietFront;
    const links = [
      { label: labels.openOriginal, href: leadPick.news.item.link },
      { label: labels.openTerminal, href: terminal },
    ];
    text.push("", `■ ${label}`, leadPick.news.title, summary, ...links.map((l) => `${l.label}: ${l.href}`));
    html.push(
      headlineBlock({
        label,
        title: leadPick.news.title,
        summary,
        meta: `${leadPick.news.item.source} · ${ageEn(leadPick.news.item.at, now)}`,
        links,
      }),
    );
  }

  const rows = [
    ...plan.fronts.map((front, i) => ({
      id: front.id,
      num: i + 1,
      label: front.title,
      short: front.short,
      line:
        front.news.length > 0
          ? front.news[0]!.title
          : front.docs.length > 0
            ? front.docs[0]!.title
            : labels.quietFront,
    })),
    {
      id: "documents",
      num: plan.fronts.length + 1,
      label: labels.documents,
      short: labels.documents,
      line: plan.diploDocs.length > 0 ? plan.diploDocs[0]!.title : labels.quietNoDocs,
    },
  ];

  if (hasBrief) {
    text.push(
      `■■ ${labels.summaryTitle}`,
      ...rows.map((r) => `${r.num}. ${r.label}: ${r.line}`),
      "",
    );
    const summaryHtml =
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td ${a("sumBox")}>` +
      `<div ${a("sumTitle")}>${esc(labels.summaryTitle)}</div>` +
      rows
        .map(
          (r) =>
            `<div ${a("sumRow")}><a href="#sec-${esc(r.id)}" ${a("sumLink")}><span ${a("num")}>${r.num}</span><strong>${esc(r.label)}</strong> · ${esc(r.line)}</a></div>`,
        )
        .join("") +
      `</td></tr></table>` +
      `<div ${a("chips")}>${rows.map((r) => `<a href="#sec-${esc(r.id)}" ${a("chip")}>${r.num} ${esc(r.short)}</a>`).join("")}</div>`;
    html.push(summaryHtml);
  }

  plan.fronts.forEach((front, i) => {
    const block = frontSection(plan, front, i + 1, base);
    text.push("", block.text);
    html.push(block.html);
  });

  if (hasBrief) {
    const dnum = rows.length;
    text.push("", `■ ${dnum}. ${labels.documents} (${plan.diploDocs.length})`);
    html.push(
      `<a id="sec-documents" name="sec-documents" style="display:block;height:0;line-height:0;font-size:0"></a>` +
        categoryHead(labels.documents, plan.diploDocs.length, C.dotCyan, dnum, "") +
        `<p ${a("note")}>${esc(labels.documentsSub)}</p>`,
    );
    if (plan.diploDocs.length === 0) {
      text.push(labels.quietNoDocs);
      html.push(`<p ${a("quiet")}>${esc(labels.quietNoDocs)}</p>`);
    }
    plan.diploDocs.forEach((doc) => {
      const row = localeDocRow(doc.item, doc.title, doc.excerpt, labels, base);
      text.push(row.text);
      html.push(row.html);
    });
    html.push(`<p ${a("top")}><a href="#top" ${a("topLink")}>${esc(labels.backTop)}</a></p>`);
  }

  // 브리핑 본문 뒤, 발판 앞 — 내 나라 시사점과 오늘의 해협 칸이 여기 들어간다
  for (const section of input.sections ?? []) {
    text.push("", section.text);
    html.push(section.html);
  }

  text.push(
    "",
    labels.ctaTitle,
    terminal,
    "",
    labels.foot,
    `${labels.openGlobe}: ${web}`,
    `${labels.unsubscribe}: ${input.unsubscribeUrl}`,
  );
  html.push(
    actionBox({
      title: labels.ctaTitle,
      text: labels.ctaText,
      href: terminal,
      label: labels.ctaTitle,
    }),
  );
  html.push(`<p ${a("foot")}>${esc(labels.foot)}</p>`);

  const dir = RTL_LANGS.has(plan.lang) ? "rtl" : undefined;
  const htmlDoc =
    EMAIL_CSS +
    mailShell(
      `<div ${a("pre")}>${esc(preheader)}</div>` +
        mailBand("MORNING BRIEF", `${labels.band} · ${date}`) +
        `<div ${a("body")}>${html.join("")}` +
        `<hr ${a("hr")}><p ${a("foot")}><a href="${esc(web)}" ${a("footLink")}>${esc(labels.openGlobe)}</a> · <a href="${esc(input.unsubscribeUrl)}" ${a("footLink")}>${esc(labels.unsubscribe)}</a></p>` +
        `</div>`,
      dir ? { dir } : {},
    );

  return { subject, text: text.join("\n"), html: htmlDoc };
}
