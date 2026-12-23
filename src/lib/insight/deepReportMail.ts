import {
  DEEP_REPORT_CATEGORIES,
  weekdayLabel,
  type DeepReportCategoryId,
} from "../deepReportCategories";
import { EMAIL_CSS, a, mailBand, mailBytes, mailShell, MAIL_BYTES_MAX } from "../emailTheme";
import { briefHeader } from "../emailLayout";
import { ukraineEventMailBlock } from "../ukraineEvents/mailBlock";
import type { UkraineEventSummary } from "../ukraineEvents/summary";
import { esc } from "../emailLinkCard";
import type { NewsStreamItem } from "../news/types";
import type { PolledDoc } from "../officialDocs/matchPolled";
import { docIssuerName } from "../officialDocs/issuerDisplay";
import { fixKoreanTranslation } from "../news/translationKoPostEdit";
import { outletName } from "../news/outletDisplay";
import { normalizeKoMilitaryTerms } from "../militaryTerms";
import {
  groundedDeepNarrative,
  type DeepDraftKey,
  type DeepDraftStore,
  type DeepNarrativeWriter,
} from "./deepReportAiNarrative";
import {
  buildDeepNarrative,
  type DeepNarrative,
  type NarrativeInput,
  type NarrativeResearch,
} from "./deepReportNarrative";

/**
 * 심층 보고서 한 통 — 구독자가 고른 분야 하나를, **그때 화면·D1에 있던 실제 소식·공식 문서·연구기관 인용만으로** 엮는다.
 *
 * 지키는 것
 *  - 새로 지어내지 않는다. 받아 온 기사 제목·출처·시각과 공식 문서 제목·발행처·날짜,
 *    연구기관이 공개한 요약에서 서버가 대조한 인용문만 쓴다.
 *  - 원문 주소가 있는 항목만 싣는다(링크 없는 보도는 빼 둔다).
 *  - 보여 줄 것이 없으면 지어내지 않고 **「현재 확인된 신규 항목 없음」** 이라고 적는다. 빈칸을 감추지 않는다.
 *  - 한 곳만 보도한 내용을 「확인」으로 세지 않는다 — 이 메일은 확인 등급을 매기지 않고, 무엇을 근거로 봤는지만 적는다.
 *  - 본문이 Gmail 한도(약 102KB)를 넘지 않게 항목 수를 미리 줄인다.
 *
 * 글은 두 갈래로 만든다.
 *  1) 서버 LLM이 있으면 첨부되는 보도·공식 문서·연구기관 인용만 넘겨 7단 줄글을 쓴다(`deepReportAiNarrative.ts`).
 *     같은 날·분야·언어의 원고는 D1에 남겨 두었다가 다시 쓴다(구독자가 여럿이어도 호출은 한 번).
 *  2) 키가 없거나 호출이 실패하면 규칙 문장 조립(`deepReportNarrative.ts`)으로 내려간다.
 *     이때도 첨부한 자료의 요약·쟁점을 그대로 보여 주고, 해설이 빠진 이유를 메일에 적는다.
 *
 * 확인 직후 보내는 한 통은 72시간(없으면 7일로 넓힘)을 보고, 요일마다 가는 정기 보고서는
 * `windowDays`로 지난 7일을 한 번에 본다. 창이 다를 뿐 원칙(원문 링크만·지어내지 않기)은 같다.
 */

/** 분야별로 어떤 소식·문서를 그 분야로 볼지 — 제목·요약·태그에서 읽는다(기사 본문은 받지 않는다) */
const RULES: Record<DeepReportCategoryId, { news: RegExp; docs: RegExp }> = {
  diplomacy: {
    news: /(diplomat|summit|bilateral|foreign minister|ambassador|state visit|alliance|treaty|talks|외교|정상회담|회담|외교장관|대사|동맹|조약|협정|수교)/i,
    docs: /(diplomat|summit|readout|joint statement|treaty|alliance|consular|외교|정상회담|공동성명|조약|협정)/i,
  },
  sanctions: {
    news: /(sanction|export control|embargo|blacklist|designat|tariff|제재|수출통제|금수|블랙리스트|관세)/i,
    docs: /(sanction|export control|entity list|embargo|tariff|designat|제재|수출통제|관세)/i,
  },
  military: {
    news: /(missile|weapon|arms deal|defen[cs]e|military|troops|drone|warplane|fighter jet|aircraft carrier|artillery|군사|무기|방산|미사일|병력|드론|전투기|항모|포병)/i,
    docs: /(defen[cs]e|arms|weapon|military|missile|procurement|방산|무기|군사|미사일|조달)/i,
  },
  battlefield: {
    news: /(attack|strike|shelling|offensive|ceasefire|front line|casualt|clashes|airstrike|공격|포격|교전|전선|휴전|사상|폭격|진격)/i,
    docs: /(ceasefire|humanitarian|conflict|civilian|attack|휴전|인도적|분쟁|민간인|공격)/i,
  },
  nuclear: {
    news: /(nuclear|uranium|enrich|warhead|iaea|atomic|핵|우라늄|농축|탄두|원자력)/i,
    docs: /(nuclear|uranium|enrichment|iaea|arms control|핵|우라늄|농축|군비통제)/i,
  },
  domains: {
    news: /(maritime|strait|shipping|vessel|tanker|cyber|space|satellite|undersea cable|해상|해협|선박|유조선|사이버|우주|위성|해저케이블)/i,
    docs: /(maritime|shipping|cyber|space|satellite|spectrum|해상|해운|사이버|우주|위성)/i,
  },
  politics: {
    news: /(president|parliament|election|coup|prime minister|impeach|ruling party|cabinet|대통령|의회|선거|총리|쿠데타|탄핵|여당|내각)/i,
    docs: /(presidential|executive order|election|minister|대통령|행정명령|선거|장관)/i,
  },
};

const NEWS_FRESH_MS = 72 * 3_600_000;
/** 72시간에 아무것도 없으면 여기까지 넓혀 보고, 넓혔다는 사실을 메일에 적는다 */
const NEWS_WIDE_MS = 7 * 86_400_000;
const DOC_DAYS = 30;
const MAX_NEWS = 6;
const MAX_DOCS = 6;
/** 최근 문서가 이보다 적으면 오래된 문서로 채운다 */
const MIN_RECENT_DOCS = 2;
/**
 * 근거가 담고 있는 속 내용의 한도. 예전에는 160~180자로 잘라 요약 한 줄만 남았고,
 * 그 상태로는 모델이 사건 경위와 수치를 다각도로 해부할 재료를 받지 못했다.
 */
const MAX_MATERIAL_SUMMARY = 900;
/** 한도에 걸리면 앞의 항목을 남기고 뒤에서부터 덜어 낸다 */
const FIT: { news: number; docs: number }[] = [
  { news: MAX_NEWS, docs: MAX_DOCS },
  { news: 4, docs: 4 },
  { news: 3, docs: 3 },
  { news: 2, docs: 2 },
];

const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;

/** 한국시간 기준 "12월 10일 (목)" */
export function koreaDayLabel(now: number): string {
  const kst = new Date(now + 9 * 3_600_000);
  return `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일 (${WEEKDAY_KO[kst.getUTCDay()]})`;
}

function httpUrl(value: unknown): value is string {
  return typeof value === "string" && /^https?:\/\//i.test(value);
}

function normTitle(title: string): string {
  return title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 40);
}

/** 한국어 번역문을 원문과 대조해 흔한 오역과 군사 약어를 바로잡는다(되풀이해도 결과가 같다) */
function koFix(source: string, translated: string): string {
  return normalizeKoMilitaryTerms(fixKoreanTranslation(source, translated));
}

export function deepReportCategory(id: DeepReportCategoryId) {
  return DEEP_REPORT_CATEGORIES.find((c) => c.id === id) ?? DEEP_REPORT_CATEGORIES[0];
}

export type DeepReportNewsItem = { id: string; title: string; source: string; link: string; at: number; summary?: string };
export type DeepReportDocItem = { id: string; title: string; issuer: string; kind: string; date: string; link: string; summary?: string };

/**
 * 분야에 맞는 소식 고르기 — 원문 링크가 있는 것만, 최신 순.
 *
 * `windowDays`를 주면 그 창 하나만 본다(정기 보고서는 지난 7일). 주지 않으면 기본값 그대로
 * 72시간을 먼저 보고, 거기 없으면 7일로 넓혀 `widened`로 알린다(확인 직후 보내는 한 통).
 */
export function pickCategoryNews(
  category: DeepReportCategoryId,
  news: readonly NewsStreamItem[],
  now: number,
  lang: "ko" | "en",
  limit = MAX_NEWS,
  windowDays?: number,
): { items: DeepReportNewsItem[]; widened: boolean } {
  const rule = RULES[category].news;
  const ko = lang === "ko";
  const fixedWindowMs = windowDays && windowDays > 0 ? windowDays * 86_400_000 : null;
  const usable = news
    .map((n) => {
      const title = ko ? n.titleKo?.trim() || n.title?.trim() || "" : n.title?.trim() || n.titleKo?.trim() || "";
      const haystack = `${n.title ?? ""} ${n.titleKo ?? ""} ${n.summary ?? ""} ${n.bodyKo ?? ""} ${n.category ?? ""}`;
      const at = Date.parse(n.pubDate ?? "");
      return { n, title, at, hit: Boolean(title) && httpUrl(n.link) && rule.test(haystack) };
    })
    .filter((row) => row.hit && Number.isFinite(row.at) && row.at - now <= 3_600_000)
    .sort((a, b) => b.at - a.at);

  const fresh = usable.filter((row) => now - row.at <= (fixedWindowMs ?? NEWS_FRESH_MS));
  const widened = fixedWindowMs === null && fresh.length === 0;
  const pool = fixedWindowMs !== null
    ? fresh
    : widened
      ? usable.filter((row) => now - row.at <= NEWS_WIDE_MS)
      : fresh;

  const seen = new Set<string>();
  const items: DeepReportNewsItem[] = [];
  for (const row of pool) {
    const key = normTitle(row.title) || row.n.link;
    if (seen.has(key)) continue;
    seen.add(key);
    const summaryRaw = ko ? row.n.bodyKo?.trim() || row.n.summary?.trim() : row.n.summary?.trim() || row.n.bodyKo?.trim();
    // 저장된 번역이 예전 오역(DPR→조선민주주의인민공화국 등)을 달고 있어도 메일에 싣기 전에 원문과 대조해 바로잡는다
    const title = ko ? koFix(row.n.title ?? "", row.title) : row.title;
    const summary = ko && summaryRaw ? koFix(`${row.n.title ?? ""} ${row.n.summary ?? ""}`, summaryRaw) : summaryRaw;
    items.push({
      id: row.n.id,
      title,
      source: outletName(row.n.publisher || row.n.source, lang),
      link: row.n.link,
      at: row.at,
      summary: summary ? summary.slice(0, MAX_MATERIAL_SUMMARY) : undefined,
    });
    if (items.length >= limit) break;
  }
  return { items, widened };
}

/** 분야에 맞는 원문 문서 고르기 — 최근 30일을 먼저 보고, 2건이 안 되면 오래된 문서로 채운다 */
export function pickCategoryDocs(
  category: DeepReportCategoryId,
  docs: readonly PolledDoc[],
  now: number,
  lang: "ko" | "en",
  limit = MAX_DOCS,
): DeepReportDocItem[] {
  const rule = RULES[category].docs;
  const ko = lang === "ko";
  const matched = docs
    .map((d) => {
      const title = ko ? d.titleKo?.trim() || d.title?.trim() || "" : d.titleEn?.trim() || d.title?.trim() || "";
      const haystack = `${d.title ?? ""} ${d.titleEn ?? ""} ${d.titleKo ?? ""} ${d.summary ?? ""} ${d.summaryEn ?? ""} ${d.tags ?? ""} ${d.agency ?? ""}`;
      const at = Date.parse(d.publishedAt ?? "");
      return { d, title, at, hit: Boolean(title) && httpUrl(d.url) && rule.test(haystack) };
    })
    .filter((row) => row.hit && Number.isFinite(row.at) && row.at - now <= 86_400_000)
    .sort((a, b) => b.at - a.at);

  const since = now - DOC_DAYS * 86_400_000;
  const recent = matched.filter((row) => row.at >= since);
  const older = matched.filter((row) => row.at < since);
  const pool = recent.length >= MIN_RECENT_DOCS ? recent : [...recent, ...older];

  const seen = new Set<string>();
  const out: DeepReportDocItem[] = [];
  for (const row of pool) {
    const key = normTitle(row.title) || row.d.url;
    if (seen.has(key)) continue;
    seen.add(key);
    const summaryRaw = ko ? row.d.summaryKo?.trim() || row.d.summary?.trim() : row.d.summaryEn?.trim() || row.d.summary?.trim();
    const title = ko ? koFix(row.d.title ?? "", row.title) : row.title;
    const summary = ko && summaryRaw ? koFix(`${row.d.title ?? ""} ${row.d.summary ?? ""}`, summaryRaw) : summaryRaw;
    out.push({
      id: row.d.id,
      title,
      issuer: docIssuerName({ agency: row.d.agency, issuerId: row.d.issuerId, url: row.d.url }, lang),
      kind: row.d.kind,
      date: new Date(row.at).toISOString().slice(0, 10),
      link: row.d.url,
      summary: summary ? summary.slice(0, MAX_MATERIAL_SUMMARY) : undefined,
    });
    if (out.length >= limit) break;
  }
  return out;
}

export type DeepReportPick = {
  news: number;
  docs: number;
  /** 소식을 찾은 창 — 72시간 안에 없으면 7일로 넓힌다 */
  widened: boolean;
};

export type DeepReportMailInput = {
  category: DeepReportCategoryId;
  lang: "ko" | "en";
  news: readonly NewsStreamItem[];
  docs: readonly PolledDoc[];
  now: number;
  /** 사이트 주소(끝 슬래시 무관) — 웹에서 보기 링크 */
  publicBase: string;
  /** 심층 보고서만 해지하는 링크 */
  unsubscribeUrl: string;
  /** 받을 분야를 바꾸는 링크 — 정기 보고서가 맨 아래에 둔다(없으면 안 그린다) */
  prefsUrl?: string;
  /**
   * 소식을 볼 창(일). 정기 보고서는 7을 준다. 주지 않으면 72시간 → 7일 확대(확인 직후 한 통의 기본값).
   * 창을 고정하면 '넓혔다' 문장 대신 '확인 창은 최근 N일'이라고 적는다.
   */
  windowDays?: number;
  /** 확인 직후 보내는 한 통인지 — 머리말이 다르다 */
  first?: boolean;
  /**
   * 같은 사안을 다룬 연구기관 인용. 주지 않으면 독립 분석 자리를 비운다 —
   * 빈 자리를 보도로 메우지 않는다.
   */
  research?: NarrativeResearch;
  /**
   * 이미 써 둔 7단 줄글. 이 메일이 실제로 싣는 항목(`planDeepReport`)으로 만든 것만 넘긴다.
   * 없으면 규칙 문장 조립으로 만든다.
   */
  narrative?: DeepNarrative;
  /**
   * 우크라이나 사건 지도·숫자(VIINA). 전장·분쟁 분야 보고서에만 붙는다.
   * 주지 않으면 지도 없이 나간다 — 데이터가 없는 날 보고서를 막지 않는다.
   */
  ukraineEvents?: UkraineEventSummary | null;
};

export type DeepReportMail = {
  subject: string;
  text: string;
  html: string;
  pick: DeepReportPick;
};

/**
 * 이 메일이 실제로 싣는 항목 — 본문이 Gmail 한도를 넘지 않는 선에서 고른다.
 * 계획과 렌더를 나눠 두면, 모델이 쓴 글을 **같은 항목**에 붙일 수 있다.
 */
export type DeepReportPlan = {
  limits: { news: number; docs: number };
  news: DeepReportNewsItem[];
  docs: DeepReportDocItem[];
  windowDays: number | null;
  windowLabel: string;
  widened: boolean;
};

/** 창 표기 — 고정 창이면 그 창을, 넓혔으면 넓힌 사실을 적는다 */
function windowLabelOf(lang: "ko" | "en", windowDays: number | null, widened: boolean): string {
  const ko = lang === "ko";
  if (windowDays) return ko ? `지난 ${windowDays}일` : `the last ${windowDays} days`;
  if (widened) return ko ? "지난 7일" : "the last 7 days";
  return ko ? "지난 72시간" : "the last 72 hours";
}

function narrativeInputOf(input: DeepReportMailInput, plan: DeepReportPlan): NarrativeInput {
  return {
    lang: input.lang,
    categoryLabel: input.lang === "ko" ? deepReportCategory(input.category).ko : deepReportCategory(input.category).en,
    now: input.now,
    windowLabel: plan.windowLabel,
    windowDays: plan.windowDays,
    widened: plan.widened,
    news: plan.news,
    docs: plan.docs,
    research: input.research ?? { state: "empty", quotes: [] },
  };
}

/** 주어진 항목 수로 한 통을 그린다 — 계획 단계의 바이트 재기와 실제 발송이 같은 함수를 쓴다 */
function renderWith(
  input: DeepReportMailInput,
  counts: { news: number; docs: number },
  narrative: DeepNarrative,
): DeepReportMail {
  const ko = input.lang === "ko";
  const def = deepReportCategory(input.category);
  const label = ko ? def.ko : def.en;
  const day = koreaDayLabel(input.now);
  // 영어 제목의 날짜도 한국시간 기준 — 07:30 KST 발송이면 UTC로는 전날이라 하루 어긋난다
  const dateEn = new Date(input.now + 9 * 3_600_000).toISOString().slice(0, 10);
  const base = input.publicBase.replace(/\/+$/, "");
  const windowDays = input.windowDays && input.windowDays > 0 ? Math.min(30, Math.round(input.windowDays)) : null;
  const newsPick = pickCategoryNews(input.category, input.news, input.now, input.lang, counts.news, windowDays ?? undefined);
  const docs = pickCategoryDocs(input.category, input.docs, input.now, input.lang, counts.docs);
  const pick: DeepReportPick = {
    news: newsPick.items.length,
    docs: docs.length,
    widened: newsPick.widened,
  };

  const subject = pick.news === 0 && pick.docs === 0
    ? ko
      ? `[CrossCheckGlobe] 심층 보고서 — ${label} · ${day} · 신규 없음`
      : `[CrossCheckGlobe] In-depth — ${label} · ${dateEn} · nothing new`
    : ko
      ? `[CrossCheckGlobe] 심층 보고서 — ${label} · ${day} · 소식 ${pick.news}건`
      : `[CrossCheckGlobe] In-depth — ${label} · ${dateEn} · ${pick.news} item(s)`;

  const foot = ko
    ? "CrossCheckGlobe · 심층 보고서는 고른 분야의 요일에 한 통씩 갑니다. 정보는 참고용이며 투자·항해 결정의 근거가 될 수 없습니다."
    : "CrossCheckGlobe · One in-depth report per weekday of the topics you picked. For reference only; not a basis for investment or navigation decisions.";

  const hasAny = newsPick.items.length > 0 || docs.length > 0;
  const emptyLine = ko ? "현재 확인된 신규 항목 없음" : "Nothing new confirmed for this report";
  const nextWeekday = weekdayLabel(def.weekday, ko ? "ko" : "en");
  const nextLine = ko
    ? `다음 정기 보고서는 ${nextWeekday}요일(한국시간)에 이 분야로 갑니다. 분야는 메일 맨 아래 링크에서 언제든 바꿀 수 있습니다.`
    : `The next regular report in this topic goes out on ${nextWeekday} (KST). You can change topics any time from the link at the bottom of this email.`;

  const preheader = !hasAny
    ? ko
      ? `${label} · ${windowLabelOf(input.lang, windowDays, newsPick.widened)} 원문이 확인된 항목이 없습니다`
      : `${label}: nothing with a source in ${windowLabelOf(input.lang, windowDays, newsPick.widened)}`
    : ko
      ? `${label} · ${narrative.summary.slice(0, 80)}`
      : `${label}: ${narrative.summary.slice(0, 80)}`;

  const ukraineBlock =
    input.category === "battlefield" && input.ukraineEvents
      ? ukraineEventMailBlock(input.ukraineEvents, { lang: input.lang, publicBase: base })
      : null;

  const sectionHtml = narrative.sections
    .map(
      (section) =>
        `<h2 ${a("h2")}>${esc(section.heading)}</h2>` +
        section.paragraphs.map((line) => `<p ${a("line")}>${esc(line)}</p>`).join(""),
    )
    .join("");

  const sourceHtml = narrative.sources.length
    ? narrative.sources
        .map(
          (row) =>
            `<p ${a("srcRow")}><a href="${esc(row.url)}" ${a("srcLink")}>[${row.n}] ${esc(row.org)}, “${esc(row.title)}”</a><br>` +
            `<span ${a("srcMeta")}>${esc(row.date)} · ${esc(row.note)} · ${esc(row.url)}</span>` +
            (row.quote ? `<br><span ${a("srcMeta")}>${ko ? "원문 문장" : "Original sentence"}: “${esc(row.quote)}”</span>` : "") +
            (row.summary ? `<br><span ${a("srcMeta")}>${ko ? "원문 요약" : "Original summary"}: ${esc(row.summary)}</span>` : "") +
            `</p>`,
        )
        .join("")
    : `<p ${a("quiet")}>${esc(ko ? "실을 출처가 없습니다." : "There is no source to list.")}</p>`;

  const html =
    EMAIL_CSS +
    mailShell(
      `<div ${a("pre")}>${esc(preheader)}</div>` +
        `${mailBand("WEEKLY INTEL", ko ? `심층 보고서 · ${label}` : `In-depth · ${label}`)}` +
        `<div ${a("body")}>` +
        briefHeader({
          date: ko ? day : dateEn,
          title: label,
          subtitle: ko
            ? `논문형 6단 심층보고서 · ${input.windowDays ? `최근 ${input.windowDays}일` : newsPick.widened ? "최근 7일" : "최근 72시간"} 기준`
            : `Six-section in-depth report · ${input.windowDays ? `last ${input.windowDays} days` : newsPick.widened ? "last 7 days" : "last 72 hours"}`,
        }) +
        (!hasAny ? `<p ${a("quiet")}>${esc(emptyLine)}</p>` : "") +
        `<div ${a("sumBox")}><p ${a("note")}>${esc(narrative.notice)}</p></div>` +
        (input.first
          ? `<p ${a("quiet")}>${esc(
              ko
                ? "확인해 주셔서 바로 보내 드리는 첫 보고서입니다. 고르신 나머지 분야도 한 통씩 이어서 도착합니다."
                : "This is the first report, sent now that you confirmed. The other topics you picked follow, one by one.",
            )}</p>`
          : "") +
        `<h2 ${a("h2")}>${esc(narrative.summaryHeading)}</h2>` +
        `<p ${a("mailLead")}>${esc(narrative.summary)}</p>` +
        (ukraineBlock?.html ?? "") +
        sectionHtml +
        `<h2 ${a("h2")}>${esc(narrative.sourcesHeading)}</h2>` +
        sourceHtml +
        `<p ${a("quiet")}>${esc(nextLine)}</p>` +
        `<p ${a("ctaWrap")}><a href="${esc(`${base}/?enter=1`)}" ${a("cta")}>${esc(ko ? "실시간 호가창·고래 알림 터미널 열기" : "Open the live terminal — order book & whale alerts")} →</a></p>` +
        `<hr ${a("hr")}><p ${a("foot")}>${esc(foot)}<br>` +
        `<a href="${esc(`${base}/korea`)}" ${a("footLink")}>${esc(ko ? "웹에서 보기" : "Read on the web")}</a> · ` +
        (input.prefsUrl
          ? `<a href="${esc(input.prefsUrl)}" ${a("footLink")}>${esc(ko ? "받을 분야 바꾸기" : "Change topics")}</a> · `
          : "") +
        `<a href="${esc(input.unsubscribeUrl)}" ${a("footLink")}>${esc(ko ? "심층 보고서만 수신 해지" : "Unsubscribe from in-depth reports only")}</a></p>` +
        `</div>`,
    );

  const text = [
    `${label} — ${ko ? day : dateEn}`,
    "",
    ...(!hasAny ? [emptyLine, ""] : []),
    narrative.notice,
    "",
    narrative.summaryHeading,
    narrative.summary,
    "",
    ...(ukraineBlock ? [ukraineBlock.text] : []),
    ...narrative.sections.flatMap((section) => [section.heading, ...section.paragraphs, ""]),
    narrative.sourcesHeading,
    ...(narrative.sources.length
      ? narrative.sources.map(
          (row) =>
            `[${row.n}] ${row.org}, “${row.title}”, ${row.date}, ${row.url} (${row.note})` +
            (row.quote ? `\n    ${ko ? "원문 문장" : "Original sentence"}: “${row.quote}”` : "") +
            (row.summary ? `\n    ${ko ? "원문 요약" : "Original summary"}: ${row.summary}` : ""),
        )
      : [ko ? "실을 출처가 없습니다." : "There is no source to list."]),
    "",
    nextLine,
    "",
    foot,
    `${ko ? "웹에서 보기" : "Read on the web"}: ${base}/korea`,
    ...(input.prefsUrl ? [`${ko ? "받을 분야 바꾸기" : "Change topics"}: ${input.prefsUrl}`] : []),
    `${ko ? "심층 보고서만 수신 해지" : "Unsubscribe from in-depth reports only"}: ${input.unsubscribeUrl}`,
  ].join("\n");

  return { subject, text, html, pick };
}

/**
 * 이 메일이 실을 항목과 창을 정한다.
 *
 * 한도(96KB)에 걸리면 항목을 줄여 다시 재 본다. 재는 데 쓰는 글은 규칙 조립이다 —
 * 모델 글은 이 계획이 고른 항목에 나중에 붙으므로, 계획 단계에서 모델을 부르지 않는다.
 */
export function planDeepReport(input: DeepReportMailInput): DeepReportPlan {
  const windowDays = input.windowDays && input.windowDays > 0 ? Math.min(30, Math.round(input.windowDays)) : null;
  const newsPick = pickCategoryNews(input.category, input.news, input.now, input.lang, MAX_NEWS, windowDays ?? undefined);
  const windowLabel = windowLabelOf(input.lang, windowDays, newsPick.widened);

  let chosen = FIT[0]!;
  for (const limits of FIT) {
    chosen = limits;
    const plan: DeepReportPlan = {
      limits,
      news: pickCategoryNews(input.category, input.news, input.now, input.lang, limits.news, windowDays ?? undefined).items,
      docs: pickCategoryDocs(input.category, input.docs, input.now, input.lang, limits.docs),
      windowDays,
      windowLabel,
      widened: !windowDays && newsPick.widened,
    };
    const rendered = renderWith(input, limits, buildDeepNarrative(narrativeInputOf(input, plan)));
    if (mailBytes(rendered.html) <= MAIL_BYTES_MAX) break;
  }
  return {
    limits: chosen,
    news: pickCategoryNews(input.category, input.news, input.now, input.lang, chosen.news, windowDays ?? undefined).items,
    docs: pickCategoryDocs(input.category, input.docs, input.now, input.lang, chosen.docs),
    windowDays,
    windowLabel,
    widened: !windowDays && newsPick.widened,
  };
}

/** 계획이 고른 항목에 이미 써 둔 글을 붙여 한 통을 그린다 */
export function renderDeepReportMail(
  input: DeepReportMailInput,
  plan: DeepReportPlan,
  narrative: DeepNarrative,
): DeepReportMail {
  return renderWith(input, plan.limits, narrative);
}

/**
 * 심층 보고서 한 통을 만든다. 실을 것이 하나도 없어도 메일은 만든다 —
 * 확인 직후 보내기로 한 통이라, 없는 것을 없다고 적어 보내는 편이 조용히 건너뛰는 것보다 낫다.
 *
 * 본문은 7단 줄글이고, `input.narrative`가 있으면 그 글을, 없으면 규칙 조립을 쓴다.
 */
export function buildDeepReportMail(input: DeepReportMailInput): DeepReportMail {
  const plan = planDeepReport(input);
  const narrative = input.narrative ?? buildDeepNarrative(narrativeInputOf(input, plan));
  const mail = renderDeepReportMail(input, plan, narrative);
  // 모델 글이 길어 Gmail 한도를 넘으면 규칙 글로 되돌린다(계획이 그 글로 맞춰 두었다)
  if (input.narrative && mailBytes(mail.html) > MAIL_BYTES_MAX) {
    return renderDeepReportMail(input, plan, buildDeepNarrative(narrativeInputOf(input, plan)));
  }
  return mail;
}

export type DeepReportWriterOptions = {
  /** 모델 글을 쓸지 — 없으면 규칙 조립으로만 만든다 */
  writer?: DeepNarrativeWriter;
  /** 같은 날·분야·언어의 원고를 재사용하는 저장소 */
  store?: DeepDraftStore;
  /** 원고를 남길 때 쓰는 키 — 없으면 저장하지 않는다 */
  draftKey?: DeepDraftKey;
  log?: (message: string) => void;
};

/**
 * 모델이 쓴 글을 붙여 한 통을 만든다. 키가 없거나 호출·점검이 실패하면 규칙 조립으로 내려간다.
 *
 * 같은 날·분야·언어의 원고가 저장소에 있으면 모델을 부르지 않는다 — 확인 직후 여러 분야,
 * 같은 분야의 여러 구독자에게 나가도 호출은 한 번이다.
 */
export async function buildGroundedDeepReportMail(
  input: DeepReportMailInput,
  options: DeepReportWriterOptions = {},
): Promise<{ mail: DeepReportMail; narrativeFrom: "ai" | "cache" | "rules"; narrative: DeepNarrative }> {
  const plan = planDeepReport(input);
  const narrativeInput = narrativeInputOf(input, plan);
  const grounded = await groundedDeepNarrative(narrativeInput, {
    writer: options.writer,
    store: options.store,
    key: options.draftKey,
    log: options.log,
  });
  const mail = renderDeepReportMail(input, plan, grounded.narrative);
  if (grounded.from !== "rules" && mailBytes(mail.html) > MAIL_BYTES_MAX) {
    const rules = buildDeepNarrative(narrativeInput);
    return { mail: renderDeepReportMail(input, plan, rules), narrativeFrom: "rules", narrative: rules };
  }
  return { mail, narrativeFrom: grounded.from, narrative: grounded.narrative };
}
