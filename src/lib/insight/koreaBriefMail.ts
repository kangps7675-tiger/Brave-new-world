import { esc } from "../emailLinkCard";
import { EMAIL_CSS, MAIL_BYTES_MAX, a, mailBand, mailBytes, mailShell } from "../emailTheme";
import { actionBox, briefHeader, countLine, countLineText, metricStrip, type MailMetric } from "../emailLayout";
import { briefForEmail } from "./briefForEmail";
import type { KoreaBrief } from "./koreaBrief";
import { MAIL_FIT, renderKoreaBriefEmail, type BriefEmailOpts } from "./koreaBriefEmail";
import { renderScheduleFromCalendar } from "./traderTerminalMail";

/**
 * 「매일 아침 브리핑」 메일 한 통 — 본문은 한국 시사점 브리핑(koreaBriefEmail)이고, 여기서는 그 위에
 * 머리말·핵심 지표 4칸 스트립·1줄 카운트·수신 해지 발판을 씌운다. 순수 함수만 둔다(워커·테스트 공용).
 *
 * 2026-12-21 — 모바일 우선·가독성 리디자인(SBHNews 뉴스레터 참고):
 *   터미널 머리띠 → 발행 날짜·큰 제목·1줄 설명 → 핵심 지표 4칸 가로 스트립 → `N건 발령/검증 · M건 속보 · K개 분야`
 *   → 개장 전 트레이더 노트(leading) → 한국 시사점 본문 → 하단 CTA(CrossCheckGlobe 열기) → 수신 해지 푸터.
 * `leading`에는 트레이더 인텔리전스 브리핑이 들어온다 — 예측시장 24시간 급변, 선행 물리·매크로 신호,
 * 1차 공식 원문(A4), 리스크 일정, 터미널 CTA. 전선별 뉴스·한국 시사점 본문은 그 뒤에 이어진다.
 * 오늘 전선 소식이 없어 본문이 비어도 `leading`이 있으면 한 통을 만든다(빈 메일은 여전히 보내지 않는다).
 *
 * 지키는 것
 *  - 모든 메일에 수신 해지 링크를 넣는다(한 번에 끝나는 링크, 목록에서만 눌러도 되는 List-Unsubscribe는 보내는 쪽이 헤더로 단단다).
 *  - 보여 줄 것이 없으면 메일을 만들지 않는다(null). 빈 메일을 보내지 않는다.
 *  - 최신 24시간 안에 난 기사·문서만 싣고, 관보·근거법령은 뺀다(`briefForEmail`) — 제목의 건수도 줄인 뒤에 센다.
 *  - 제목·날짜는 한국시간 아침 기준이다. 같은 날 두 번 만들어도 같은 제목이 나간다(실행마다 달라지지 않게).
 *  - 본문이 Gmail의 102KB를 넘으면 앞의 근거를 남기고 뒤에서부터 덜어 내며 한도 안에 맞춘다(MAIL_FIT).
 */

export type BriefMailInput = BriefEmailOpts & {
  brief: KoreaBrief;
  /** 수신 해지 링크 — 메일마다 다르다(구독자별 토큰) */
  unsubscribeUrl: string;
  /** 같은 브리핑을 화면에서 보는 주소. 없으면 publicBase/korea */
  webUrl?: string;
  now?: number;
  /** 상단 핵심 지표 4칸 스트립 — 트레이더 인텔의 실제 시세(유가·반도체·방산·환율)를 넘긴다 */
  metrics?: readonly MailMetric[];
  /** 브리핑 본문 앞에 붙는 칸(트레이더 인텔리전스 브리핑). 순서 그대로 본문 앞에 들어간다 */
  leading?: { text: string; html: string }[];
  /** 브리핑 본문 뒤에 붙는 칸(내 나라 시사점·오늘의 해협). 순서 그대로 본문과 발판 사이에 들어간다 */
  sections?: { text: string; html: string }[];
};

const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;

/** 한국시간 날짜 — 메일 제목·머리띠에 쓴다: "12월 8일 (화)" */
export function koreaDateLabel(now: number): string {
  const kst = new Date(now + 9 * 3_600_000);
  return `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일 (${WEEKDAY_KO[kst.getUTCDay()]})`;
}

/** 메일에 실제로 실린 새 소식·공식 문서 수(제목과 요약 줄에 쓴다) */
export function countBriefItems(brief: KoreaBrief): { news: number; docs: number; sections: number } {
  return {
    news: brief.sections.reduce((n, s) => n + s.news.length, 0),
    docs: brief.diplomacy.docs.length,
    sections: brief.sections.filter((s) => s.active).length,
  };
}

/** 1줄 카운트용 — 발령/검증(공식 문서, 중복 제거) · 속보(새 소식) · 분야(살아 있는 전선) */
export function mailCounts(brief: KoreaBrief): { official: number; news: number; sections: number } {
  const docIds = new Set([
    ...brief.sections.flatMap((s) => s.docs.map((d) => d.id)),
    ...brief.diplomacy.docs.map((d) => d.id),
  ]);
  const news = brief.sections.reduce((n, s) => n + s.news.length, 0);
  const sections = brief.sections.filter((s) => s.active || s.news.length > 0 || s.docs.length > 0).length;
  return { official: docIds.size, news, sections };
}

function subjectOf(brief: KoreaBrief, now: number): string {
  const { news, docs } = countBriefItems(brief);
  const date = koreaDateLabel(now);
  if (news > 0) return `[CrossCheckGlobe] 매일 브리핑 — 새 소식 ${news}건 · ${date}`;
  if (docs > 0) return `[CrossCheckGlobe] 매일 브리핑 — 공식 문서 ${docs}건 · ${date}`;
  return `[CrossCheckGlobe] 매일 브리핑 — ${date}`;
}

/** 받은편지함 목록에 뜨는 미리보기 한 줄 */
function preheaderOf(brief: KoreaBrief, hasLeading: boolean): string {
  const { news, sections } = countBriefItems(brief);
  const first = brief.sections.find((s) => s.active && s.news.length > 0)?.news[0];
  const head = news > 0 ? `전선 ${sections}곳 · 새 소식 ${news}건` : "오늘의 공식 문서";
  if (first) return `${head} — ${first.title}`;
  if (hasLeading) return "예측시장 급변 · 선행 물리·매크로 신호 · 1차 공식 원문 — 지난 24시간";
  return `${head} — 한국에 미치는 시사점까지 한 통에`;
}

/** 브리핑 본문 + 머리띠 + 발판을 한 메일로 묶는다. 실을 내용이 없으면 null. */
export function buildBriefMail(input: BriefMailInput): { subject: string; text: string; html: string } | null {
  const now = input.now ?? input.brief.generatedAt ?? Date.now();
  // 메일은 오늘 것만 — 줄인 뒤에 제목·미리보기·본문을 모두 같은 기준으로 만든다
  const brief = briefForEmail(input.brief, now);

  const date = koreaDateLabel(now);
  const base = input.publicBase.replace(/\/+$/, "");
  const web = input.webUrl ?? `${base}/korea`;
  const terminal = `${base}/?enter=1`;
  const subject = subjectOf(brief, now);
  const leading = input.leading ?? [];
  const counts = mailCounts(brief);

  const title = "오늘의 지정학 브리핑";
  const subtitle = leading.length > 0
    ? "개장 전 트레이더 노트 · 한국 시사점 · 공식 원문까지, 지난 24시간 한 통에."
    : "한국 시사점 · 공식 원문까지, 지난 24시간 한 통에.";
  const metricsHtml = metricStrip(input.metrics ?? []);
  const metricsText = (input.metrics ?? [])
    .slice(0, 4)
    .map((m) => `${m.label} ${m.value}${m.change ? ` (${m.change})` : ""}`)
    .join(" · ");

  const footLine = "매일 아침 한 번, 구독하신 분께만 보냅니다. 정보는 참고용이며 투자·항해 결정의 근거가 될 수 없습니다.";
  const leadHtml = leading.map((s) => s.html).join("");
  // 트레이더 노트가 없는 날에도 주요 일정 칸은 남긴다(트레이더 노트가 있으면 그 안에 리스크 캘린더가 있다)
  const fallbackSchedule = leading.length === 0 ? renderScheduleFromCalendar(now, "ko") : { html: "", text: "" };
  const extraHtml = (input.sections ?? []).map((s) => s.html).join("");
  const wrap = (body: { text: string; html: string }) =>
    EMAIL_CSS +
    mailShell(
      `<div ${a("pre")}>${esc(preheaderOf(brief, leading.length > 0))}</div>` +
      mailBand("MORNING BRIEF", `매일 아침 브리핑 · ${date}`) +
      `<div ${a("body")}>` +
      briefHeader({ date, title, subtitle }) +
      metricsHtml +
      countLine(counts, "ko") +
      fallbackSchedule.html +
      leadHtml +
      body.html +
      extraHtml +
      actionBox({
        title: "CrossCheckGlobe 열기",
        text: "실시간 호가창·고래 알림·A4 공식 원문은 터미널에서 바로 열립니다.",
        href: terminal,
        label: "CrossCheckGlobe 열기",
        sub: "예측시장과 물리 신호를 같은 화면에서 봅니다.",
      }) +
      `<hr ${a("hr")}><p ${a("foot")}>${esc(footLine)}<br>` +
      `<a href="${esc(web)}" ${a("footLink")}>웹에서 보기</a> · <a href="${esc(input.unsubscribeUrl)}" ${a("footLink")}>수신 해지 (한 번에)</a></p>` +
      `</div>`,
    );

  // Gmail은 약 102KB에서 메일을 자른다. 근거가 많은 날은 앞의 기사·문서를 남기고 뒤에서부터 덜어 내며 한도 안에 맞춘다.
  let body = renderKoreaBriefEmail(brief, { ...input, now });
  if (!body && leading.length === 0) return null;
  if (!body) body = { text: "", html: "" };
  let html = wrap(body);
  if (body.html) {
    for (const limits of MAIL_FIT.slice(1)) {
      if (mailBytes(html) <= MAIL_BYTES_MAX) break;
      const next = renderKoreaBriefEmail(brief, { ...input, now }, limits);
      if (next) {
        body = next;
        html = wrap(body);
      }
    }
  }

  const leadText = leading.map((s) => s.text).join("\n\n");
  const extraText = (input.sections ?? []).map((s) => s.text).join("\n\n");
  const text = [
    `CROSSCHECKGLOBE // MORNING BRIEF — 매일 아침 브리핑 · ${date}`,
    `${date} · ${title}`,
    subtitle,
    ...(metricsText ? [metricsText] : []),
    countLineText(counts, "ko"),
    "",
    ...(fallbackSchedule.text ? [fallbackSchedule.text, ""] : []),
    ...(leadText ? [leadText, ""] : []),
    body.text,
    ...(extraText ? ["", extraText] : []),
    "",
    "CrossCheckGlobe 열기",
    terminal,
    "",
    footLine,
    `웹에서 보기: ${web}`,
    `수신 해지: ${input.unsubscribeUrl}`,
  ]
    .filter((line, i, arr) => !(line === "" && arr[i - 1] === ""))
    .join("\n");

  return { subject, text, html };
}
