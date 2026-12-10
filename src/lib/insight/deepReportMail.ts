import {
  DEEP_REPORT_CATEGORIES,
  weekdayLabel,
  type DeepReportCategoryId,
} from "../deepReportCategories";
import { EMAIL_CSS, a, mailBytes, MAIL_BYTES_MAX } from "../emailTheme";
import { esc } from "../emailLinkCard";
import type { NewsStreamItem } from "../news/types";
import type { PolledDoc } from "../officialDocs/matchPolled";

/**
 * 심층 보고서 한 통 — 구독자가 고른 분야 하나를, **그때 화면·D1에 있던 실제 소식과 공식 문서만으로** 엮는다.
 *
 * 지키는 것
 *  - 새로 지어내지 않는다. 모델을 부르지 않고, 받아 온 기사 제목·출처·시각과 공식 문서 제목·발행처·날짜만 쓴다.
 *  - 원문 주소가 있는 항목만 싣는다(링크 없는 보도는 빼 둔다).
 *  - 보여 줄 것이 없으면 지어내지 않고 **「현재 확인된 신규 항목 없음」** 이라고 적는다. 빈칸을 감추지 않는다.
 *  - 한 곳만 보도한 내용을 「확인」으로 세지 않는다 — 이 메일은 확인 등급을 매기지 않고, 무엇을 근거로 봤는지만 적는다.
 *  - 본문이 Gmail 한도(약 102KB)를 넘지 않게 항목 수를 미리 줄인다.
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

const KIND_LABEL: Record<string, { ko: string; en: string }> = {
  factsheet: { ko: "팩트시트", en: "Fact sheet" },
  "joint-statement": { ko: "공동성명", en: "Joint statement" },
  readout: { ko: "회담 요약", en: "Readout" },
  statement: { ko: "성명", en: "Statement" },
  "press-release": { ko: "보도자료", en: "Press release" },
  remarks: { ko: "발언", en: "Remarks" },
  treaty: { ko: "조약", en: "Treaty" },
  gazette: { ko: "관보", en: "Gazette" },
};

const NEWS_FRESH_MS = 72 * 3_600_000;
/** 72시간에 아무것도 없으면 여기까지 넓혀 보고, 넓혔다는 사실을 메일에 적는다 */
const NEWS_WIDE_MS = 7 * 86_400_000;
const DOC_DAYS = 30;
const MAX_NEWS = 6;
const MAX_DOCS = 6;
/** 최근 문서가 이보다 적으면 오래된 문서로 채운다 */
const MIN_RECENT_DOCS = 2;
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

export function deepReportCategory(id: DeepReportCategoryId) {
  return DEEP_REPORT_CATEGORIES.find((c) => c.id === id) ?? DEEP_REPORT_CATEGORIES[0];
}

function ageLabel(at: number, now: number, ko: boolean): string {
  const min = Math.max(0, Math.floor((now - at) / 60_000));
  if (min < 60) return ko ? `${Math.max(1, min)}분 전` : `${Math.max(1, min)} min ago`;
  const hours = Math.floor(min / 60);
  if (hours < 48) return ko ? `${hours}시간 전` : `${hours} h ago`;
  return ko ? `${Math.floor(hours / 24)}일 전` : `${Math.floor(hours / 24)} d ago`;
}

type PickedNews = { id: string; title: string; source: string; link: string; at: number; summary?: string };
type PickedDoc = { id: string; title: string; issuer: string; kind: string; date: string; link: string; summary?: string };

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
): { items: PickedNews[]; widened: boolean } {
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
  const items: PickedNews[] = [];
  for (const row of pool) {
    const key = normTitle(row.title) || row.n.link;
    if (seen.has(key)) continue;
    seen.add(key);
    const summary = ko ? row.n.bodyKo?.trim() || row.n.summary?.trim() : row.n.summary?.trim() || row.n.bodyKo?.trim();
    items.push({
      id: row.n.id,
      title: row.title,
      source: (row.n.publisher || row.n.source || "").trim(),
      link: row.n.link,
      at: row.at,
      summary: summary ? summary.slice(0, 180) : undefined,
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
): PickedDoc[] {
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
  const out: PickedDoc[] = [];
  for (const row of pool) {
    const key = normTitle(row.title) || row.d.url;
    if (seen.has(key)) continue;
    seen.add(key);
    const summary = ko ? row.d.summaryKo?.trim() || row.d.summary?.trim() : row.d.summaryEn?.trim() || row.d.summary?.trim();
    out.push({
      id: row.d.id,
      title: row.title,
      issuer: (row.d.agency || row.d.issuerId || "").trim(),
      kind: row.d.kind,
      date: new Date(row.at).toISOString().slice(0, 10),
      link: row.d.url,
      summary: summary ? summary.slice(0, 160) : undefined,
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
   * 창을 고정하면 '넓혔다'는 문장 대신 '확인 창은 최근 N일'이라고 적는다.
   */
  windowDays?: number;
  /** 확인 직후 보내는 한 통인지 — 머리말이 다르다 */
  first?: boolean;
};

export type DeepReportMail = {
  subject: string;
  text: string;
  html: string;
  pick: DeepReportPick;
};

/**
 * 심층 보고서 한 통을 만든다. 실을 것이 하나도 없어도 메일은 만든다 —
 * 확인 직후 보내기로 한 통이라, 없는 것을 없다고 적어 보내는 편이 조용히 건너뛰는 것보다 낫다.
 */
export function buildDeepReportMail(input: DeepReportMailInput): DeepReportMail {
  const ko = input.lang === "ko";
  const def = deepReportCategory(input.category);
  const label = ko ? def.ko : def.en;
  const day = koreaDayLabel(input.now);
  // 영어 제목의 날짜도 한국시간 기준 — 07:30 KST 발송이면 UTC로는 전날이라 하루 어긋난다
  const dateEn = new Date(input.now + 9 * 3_600_000).toISOString().slice(0, 10);
  const base = input.publicBase.replace(/\/+$/, "");

  const windowDays = input.windowDays && input.windowDays > 0 ? Math.min(30, Math.round(input.windowDays)) : null;
  const newsPick = pickCategoryNews(input.category, input.news, input.now, input.lang, MAX_NEWS, windowDays ?? undefined);
  const docs = pickCategoryDocs(input.category, input.docs, input.now, input.lang);
  const pick: DeepReportPick = {
    news: newsPick.items.length,
    docs: docs.length,
    widened: newsPick.widened,
  };
  const windowLabel = windowDays
    ? ko
      ? `지난 ${windowDays}일`
      : `the last ${windowDays} days`
    : pick.widened
      ? ko
        ? "지난 7일"
        : "the last 7 days"
      : ko
        ? "지난 72시간"
        : "the last 72 hours";

  const subject = pick.news === 0 && pick.docs === 0
    ? ko
      ? `[CONFLICT-VIEW] 심층 보고서 — ${label} · ${day} · 신규 없음`
      : `[CONFLICT-VIEW] In-depth — ${label} · ${dateEn} · nothing new`
    : ko
      ? `[CONFLICT-VIEW] 심층 보고서 — ${label} · ${day} · 소식 ${pick.news}건`
      : `[CONFLICT-VIEW] In-depth — ${label} · ${dateEn} · ${pick.news} item(s)`;

  const foot = ko
    ? "CONFLICT-VIEW · 심층 보고서는 고른 분야의 요일에 한 통씩 갑니다. 정보는 참고용이며 투자·항해 결정의 근거가 될 수 없습니다."
    : "CONFLICT-VIEW · One in-depth report per weekday of the topics you picked. For reference only; not a basis for investment or navigation decisions.";

  const render = (limits: { news: number; docs: number }): { html: string; text: string } => {
    const newsItems = pickCategoryNews(input.category, input.news, input.now, input.lang, limits.news, windowDays ?? undefined).items;
    const docItems = pickCategoryDocs(input.category, input.docs, input.now, input.lang, limits.docs);
    const hasAny = newsItems.length > 0 || docItems.length > 0;

    const lead = !hasAny
      ? ko
        ? `${windowLabel} 동안 ${label} 분야에서 원문 주소가 확인된 새 소식이나 공식 문서를 찾지 못했습니다. 없는 것을 채우지 않고 그대로 적습니다.`
        : `Nothing in ${label.toLowerCase()} over ${windowLabel} came with a link we could open. We do not fill the gap.`
      : ko
        ? `${windowLabel} ${label} 분야에서 원문으로 확인한 소식 ${newsItems.length}건과 공식 문서 ${docItems.length}건입니다.`
        : `${newsItems.length} report(s) and ${docItems.length} primary document(s) in ${label.toLowerCase()} from ${windowLabel}.`;

    const emptyLine = ko ? "현재 확인된 신규 항목 없음" : "Nothing new confirmed for this report";
    const nextWeekday = weekdayLabel(def.weekday, ko ? "ko" : "en");
    const nextLine = ko
      ? `다음 정기 보고서는 ${nextWeekday}요일(한국시간)에 이 분야로 갑니다. 분야는 메일 맨 아래 링크에서 언제든 바꿀 수 있습니다.`
      : `The next regular report in this topic goes out on ${nextWeekday} (KST). You can change topics any time from the link at the bottom of this email.`;
    const honest = ko
      ? [
          "원문 주소가 있는 기사·문서만 실었습니다. 링크를 열어 보지 못한 보도는 빼 두었습니다.",
          "한 곳만 보도한 내용은 「확인」으로 세지 않았습니다. 이 메일은 확인 등급을 매기지 않고, 무엇을 근거로 봤는지만 적습니다.",
          windowDays
            ? `확인 창은 최근 ${windowDays}일입니다. 이 기간에 확인된 것을 모두 싣고, 그보다 오래된 소식은 넣지 않았습니다.`
            : pick.widened
              ? "최근 72시간에 이 분야 소식이 없어 지난 7일까지 넓혀서 봤습니다."
              : "확인 창은 최근 72시간입니다.",
        ]
      : [
          "Only reports and documents with a working link are included; anything we could not open is left out.",
          "A claim reported by a single outlet is not counted as confirmed. This email does not grade claims — it lists what we looked at.",
          windowDays
            ? `The window is the last ${windowDays} days — everything confirmed in it, and nothing older.`
            : pick.widened
              ? "Nothing in this topic over 72 hours, so the window was widened to the last 7 days."
              : "The window is the last 72 hours.",
        ];

    const newsRowsHtml = newsItems
      .map((item) => {
        const meta = [item.source, ageLabel(item.at, input.now, ko)].filter(Boolean).join(" · ");
        return (
          `<p ${a("line")}><a href="${esc(item.link)}" ${a("srcLink")}><strong>${esc(item.title)}</strong></a><br>` +
          `<span ${a("srcMeta")}>${esc(meta)} · ${ko ? "원문 보기 ↗" : "Open source ↗"}</span>` +
          (item.summary ? `<br><span ${a("srcMeta")}>${esc(item.summary)}</span>` : "") +
          `</p>`
        );
      })
      .join("");

    const docRowsHtml = docItems
      .map((doc) => {
        const kind = KIND_LABEL[doc.kind]?.[ko ? "ko" : "en"] ?? doc.kind;
        const meta = [doc.issuer, kind, doc.date].filter(Boolean).join(" · ");
        return (
          `<p ${a("line")}><a href="${esc(doc.link)}" ${a("srcLink")}><strong>${esc(doc.title)}</strong></a><br>` +
          `<span ${a("srcMeta")}>${esc(meta)} · ${ko ? "원문 열기 ↗" : "Open the document ↗"}</span>` +
          (doc.summary ? `<br><span ${a("srcMeta")}>${esc(doc.summary)}</span>` : "") +
          `</p>`
        );
      })
      .join("");

    const preheader = !hasAny
      ? ko
        ? `${label} · ${windowLabel} 원문이 확인된 항목이 없습니다`
        : `${label}: nothing with a source in ${windowLabel}`
      : ko
        ? `${label} · 소식 ${newsItems.length}건 · 원문 문서 ${docItems.length}건`
        : `${label}: ${newsItems.length} report(s), ${docItems.length} document(s)`;

    const html =
      EMAIL_CSS +
      `<div ${a("page")}><div ${a("frame")}>` +
      `<div ${a("pre")}>${esc(preheader)}</div>` +
      `<div ${a("band")}>CONFLICT-VIEW<span ${a("bandDate")}>${esc(ko ? `심층 보고서 · ${label}` : `In-depth · ${label}`)}</span></div>` +
      `<div ${a("body")}>` +
      `<h1 ${a("mailTitle")}>${esc(label)}</h1>` +
      `<p ${a("mailLead")}>${esc(lead)}</p>` +
      (input.first
        ? `<p ${a("quiet")}>${esc(
            ko
              ? "확인해 주셔서 바로 보내 드리는 첫 보고서입니다. 고르신 나머지 분야도 한 통씩 이어서 도착합니다."
              : "This is the first report, sent now that you confirmed. The other topics you picked follow, one by one.",
          )}</p>`
        : "") +
      `<h2 ${a("h2")}>01 ${esc(ko ? "확인된 소식" : "Reports we could open")}</h2>` +
      (newsItems.length > 0 ? newsRowsHtml : `<p ${a("quiet")}>${esc(emptyLine)}</p>`) +
      `<h2 ${a("h2")}>02 ${esc(ko ? "공식 문서·원문" : "Primary documents")}</h2>` +
      (docItems.length > 0
        ? docRowsHtml
        : `<p ${a("quiet")}>${esc(ko ? "이 분야에서 최근에 확인된 공식 문서가 없습니다" : "No official document in this topic in the window")}</p>`) +
      `<h2 ${a("h2")}>03 ${esc(ko ? "이 보고서가 하지 않은 것" : "What this report did not do")}</h2>` +
      honest.map((line) => `<p ${a("note")}>${esc(line)}</p>`).join("") +
      `<p ${a("quiet")}>${esc(nextLine)}</p>` +
      `<p ${a("ctaWrap")}><a href="${esc(`${base}/?enter=1`)}" ${a("cta")}>${esc(ko ? "지구본에서 직접 보기" : "See it on the globe")} →</a></p>` +
      `<hr ${a("hr")}><p ${a("foot")}>${esc(foot)}<br>` +
      `<a href="${esc(`${base}/korea`)}">${esc(ko ? "웹에서 보기" : "Read on the web")}</a> · ` +
      (input.prefsUrl
        ? `<a href="${esc(input.prefsUrl)}">${esc(ko ? "받을 분야 바꾸기" : "Change topics")}</a> · `
        : "") +
      `<a href="${esc(input.unsubscribeUrl)}">${esc(ko ? "심층 보고서만 수신 해지" : "Unsubscribe from in-depth reports only")}</a></p>` +
      `</div></div></div>`;

    const text = [
      `${label} — ${ko ? day : dateEn}`,
      "",
      lead,
      "",
      `01 ${ko ? "확인된 소식" : "Reports we could open"}`,
      ...(newsItems.length > 0
        ? newsItems.map(
            (item) => `- ${item.title} (${[item.source, ageLabel(item.at, input.now, ko)].filter(Boolean).join(", ")})\n  ${item.link}`,
          )
        : [`- ${emptyLine}`]),
      "",
      `02 ${ko ? "공식 문서·원문" : "Primary documents"}`,
      ...(docItems.length > 0
        ? docItems.map(
            (doc) =>
              `- ${doc.title} (${[doc.issuer, KIND_LABEL[doc.kind]?.[ko ? "ko" : "en"] ?? doc.kind, doc.date].filter(Boolean).join(", ")})\n  ${doc.link}`,
          )
        : [`- ${ko ? "이 분야에서 최근에 확인된 공식 문서가 없습니다" : "No official document in this topic in the window"}`]),
      "",
      `03 ${ko ? "이 보고서가 하지 않은 것" : "What this report did not do"}`,
      ...honest.map((line) => `- ${line}`),
      "",
      nextLine,
      "",
      foot,
      `${ko ? "웹에서 보기" : "Read on the web"}: ${base}/korea`,
      ...(input.prefsUrl ? [`${ko ? "받을 분야 바꾸기" : "Change topics"}: ${input.prefsUrl}`] : []),
      `${ko ? "심층 보고서만 수신 해지" : "Unsubscribe from in-depth reports only"}: ${input.unsubscribeUrl}`,
    ].join("\n");

    return { html, text };
  };

  let used = FIT[0]!;
  let rendered = render(used);
  for (const limits of FIT.slice(1)) {
    if (mailBytes(rendered.html) <= MAIL_BYTES_MAX) break;
    used = limits;
    rendered = render(limits);
  }

  const finalPick: DeepReportPick = {
    news: pickCategoryNews(input.category, input.news, input.now, input.lang, used.news, windowDays ?? undefined).items.length,
    docs: pickCategoryDocs(input.category, input.docs, input.now, input.lang, used.docs).length,
    widened: newsPick.widened,
  };

  return { subject, text: rendered.text, html: rendered.html, pick: finalPick };
}
