import { esc } from "../emailLinkCard";
import { EMAIL_CSS, MAIL_BYTES_MAX, a, mailBand, mailBytes, mailShell } from "../emailTheme";
import { actionBox, briefHeader, countLine, metricStrip, type MailMetric } from "../emailLayout";
import { briefForEmail } from "./briefForEmail";
import type { KoreaBrief } from "./koreaBrief";
import { GLOBAL_FIT, globalDateLabel, renderGlobalBriefEmail, type GlobalBriefEmailOpts } from "./globalBriefEmail";
import { renderScheduleFromCalendar } from "./traderTerminalMail";

/**
 * 「글로벌 브리핑」 메일 한 통 — 본문은 renderGlobalBriefEmail이고, 여기서는 그 위에
 * 머리말·핵심 지표 4칸 스트립·1줄 카운트·수신 해지 발판을 씌운다. 순수 함수만 둔다(워커·테스트 공용).
 *
 * 2026-12-21 — 모바일 우선·가독성 리디자인(한국 판과 같은 레이아웃):
 *   터미널 머리띠 → 날짜·큰 제목·1줄 설명 → 핵심 지표 4칸 스트립 → `N official documents · M reports · K fronts`
 *   → 트레이더 노트(leading) → 글로벌 브리핑 본문 → 하단 CTA → 수신 해지 푸터.
 *
 * 지키는 것
 *  - 모든 메일에 수신 해지 링크를 넣는다(목록에서만 눌러도 되는 List-Unsubscribe는 보내는 쪽이 헤더로 단다).
 *  - 보여 줄 것이 없으면 메일을 만들지 않는다(null) — 빈 메일을 보내지 않는다(한국 판과 같은 규칙).
 *  - 제목·날짜는 UTC 날짜다 — 전 세계 구독자가 같은 날 같은 제목을 받는다.
 */

export type GlobalBriefMailInput = GlobalBriefEmailOpts & {
  brief: KoreaBrief;
  /** 수신 해지 링크 — 메일마다 다르다(구독자별 토큰) */
  unsubscribeUrl: string;
  /** 같은 브리핑을 화면에서 보는 주소. 없으면 publicBase의 지구본 */
  webUrl?: string;
  now?: number;
  /** 상단 핵심 지표 4칸 스트립 — 트레이더 인텔의 실제 시세를 넘긴다 */
  metrics?: readonly MailMetric[];
  /** 브리핑 본문 앞에 붙는 칸(트레이더 인텔리전스 브리핑). 순서 그대로 본문 앞에 들어간다 */
  leading?: { text: string; html: string }[];
  /** 브리핑 본문 뒤에 붙는 칸(내 나라 시사점·오늘의 해협). 순서 그대로 본문과 발판 사이에 들어간다 */
  sections?: { text: string; html: string }[];
};

/** 메일에 실제로 실린 새 소식·공식 문서 수(제목과 미리보기 줄에 쓴다) */
export function countGlobalBriefItems(brief: KoreaBrief): { news: number; docs: number; fronts: number; sources: number } {
  const news = brief.sections.reduce((n, s) => n + s.news.length, 0);
  // 같은 문서가 분야와 외교 칸에 함께 올라도 한 번만 센다
  const docIds = new Set([
    ...brief.sections.flatMap((s) => s.docs.map((d) => d.id)),
    ...brief.diplomacy.docs.map((d) => d.id),
  ]);
  const docs = docIds.size;
  const fronts = brief.sections.filter((s) => s.active).length;
  const sources = new Set(brief.sections.flatMap((s) => s.news.map((n) => n.source))).size;
  return { news, docs, fronts, sources };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function subjectOf(brief: KoreaBrief, now: number): string {
  const { news, docs } = countGlobalBriefItems(brief);
  const date = globalDateLabel(now);
  if (news > 0) return `[CrossCheckGlobe] Global briefing — ${plural(news, "new report")} · ${date}`;
  if (docs > 0) return `[CrossCheckGlobe] Global briefing — ${plural(docs, "document")} · ${date}`;
  return `[CrossCheckGlobe] Global briefing — ${date}`;
}

function preheaderOf(brief: KoreaBrief, hasLeading: boolean): string {
  const { news, fronts, sources } = countGlobalBriefItems(brief);
  const newest = brief.sections
    .flatMap((s) => s.news)
    .sort((x, y) => y.at - x.at)[0];
  if (!newest) {
    return hasLeading
      ? "24h market movers, leading physical & macro signals, and official dispatches with A4."
      : "The official documents on file today — no new reports in the last 24 hours.";
  }
  return `${plural(news, "report")} across ${plural(fronts, "front")} from ${plural(sources, "outlet")} — ${newest.title}`;
}

/** 브리핑 본문 + 머리띠 + 발판을 한 메일로 묶는다. 실을 내용이 없으면 null. */
export function buildGlobalBriefMail(input: GlobalBriefMailInput): { subject: string; text: string; html: string } | null {
  const now = input.now ?? input.brief.generatedAt ?? Date.now();
  // 메일은 오늘 것만 — 줄인 뒤에 제목·미리보기·본문을 모두 같은 기준으로 만든다
  const brief = briefForEmail(input.brief, now);

  const date = globalDateLabel(now);
  const base = input.publicBase.replace(/\/+$/, "");
  const web = input.webUrl ?? `${base}/`;
  const terminal = `${base}/?enter=1`;
  const subject = subjectOf(brief, now);
  const leading = input.leading ?? [];
  const counts = countGlobalBriefItems(brief);
  const countShape = { official: counts.docs, news: counts.news, sections: counts.fronts };

  const title = "Global briefing";
  const subtitle = "The last 24 hours on each front, with the primary documents behind it.";
  const metricsHtml = metricStrip(input.metrics ?? []);
  const metricsText = (input.metrics ?? [])
    .slice(0, 4)
    .map((m) => `${m.label} ${m.value}${m.change ? ` (${m.change})` : ""}`)
    .join(" · ");

  const footLine =
    "One email a day, to subscribers only. For reference only — not investment or navigation advice.";
  const leadHtml = leading.map((s) => s.html).join("");
  // 트레이더 노트가 없는 날에도 주요 일정 칸은 남긴다
  const fallbackSchedule = leading.length === 0 ? renderScheduleFromCalendar(now, "en") : { html: "", text: "" };
  const extraHtml = (input.sections ?? []).map((s) => s.html).join("");
  const wrap = (body: { text: string; html: string }) =>
    EMAIL_CSS +
    mailShell(
      `<div ${a("pre")}>${esc(preheaderOf(brief, leading.length > 0))}</div>` +
      mailBand("MORNING BRIEF", `Global briefing · ${date}`) +
      `<div ${a("body")}>` +
      briefHeader({ date, title, subtitle }) +
      metricsHtml +
      countLine(countShape, "en") +
      fallbackSchedule.html +
      leadHtml +
      body.html +
      extraHtml +
      actionBox({
        title: "Open CrossCheckGlobe",
        text: "Live order books, whale alerts and the A4 official record open in the terminal.",
        href: terminal,
        label: "Open CrossCheckGlobe",
        sub: "Prediction markets and physical signals on one screen.",
      }) +
      `<hr ${a("hr")}><p ${a("foot")}>${esc(footLine)}<br>` +
      `<a href="${esc(web)}" ${a("footLink")}>Open the globe</a> · <a href="${esc(input.unsubscribeUrl)}" ${a("footLink")}>Unsubscribe (one click)</a></p>` +
      `</div>`,
    );

  // Gmail은 약 102KB에서 메일을 자른다 — 근거가 많은 날은 뒤에서부터 덜어 내며 한도 안에 맞춘다(한국 판과 같은 방식)
  let body = renderGlobalBriefEmail(brief, { ...input, now });
  if (!body && leading.length === 0) return null;
  if (!body) body = { text: "", html: "" };
  let html = wrap(body);
  if (body.html) {
    for (const limits of GLOBAL_FIT.slice(1)) {
      if (mailBytes(html) <= MAIL_BYTES_MAX) break;
      const next = renderGlobalBriefEmail(brief, { ...input, now }, limits);
      if (next) {
        body = next;
        html = wrap(body);
      }
    }
  }

  const leadText = leading.map((s) => s.text).join("\n\n");
  const extraText = (input.sections ?? []).map((s) => s.text).join("\n\n");
  const text = [
    `CROSSCHECKGLOBE // MORNING BRIEF — Global briefing · ${date}`,
    `${date} · ${title}`,
    subtitle,
    ...(metricsText ? [metricsText] : []),
    `${counts.docs} official document${counts.docs === 1 ? "" : "s"} · ${counts.news} report${counts.news === 1 ? "" : "s"} · ${counts.fronts} front${counts.fronts === 1 ? "" : "s"}`,
    "",
    ...(fallbackSchedule.text ? [fallbackSchedule.text, ""] : []),
    ...(leadText ? [leadText, ""] : []),
    body.text,
    ...(extraText ? ["", extraText] : []),
    "",
    "Open CrossCheckGlobe",
    terminal,
    "",
    footLine,
    `Open the globe: ${web}`,
    `Unsubscribe: ${input.unsubscribeUrl}`,
  ]
    .filter((line, i, arr) => !(line === "" && arr[i - 1] === ""))
    .join("\n");

  return { subject, text, html };
}
