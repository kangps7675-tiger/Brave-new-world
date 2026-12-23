/**
 * 출처·인용 묶음 — 사건 하나를 남에게 인용할 수 있는 한 덩어리 글로 만든다.
 *
 * 왜 필요한가: 기자·OSINT가 우리 화면을 인용할 때 실제로 필요한 것은
 * 스크린샷이 아니라 「제목 · 시각 · 판정 · 링크 · 출처 목록」이다. 이걸 손으로
 * 옮겨 적으면 ① 시각이 빠지고 ② 판정이 「확인됨」처럼 사실 판정으로 바뀌고
 * ③ 출처가 사라진다. 그래서 문장을 사람이 쓰지 않고 이 함수가 만든다.
 *
 * 판정 표기는 `flashVerdict`의 네 칸(확인·유력·단독 보도·자료 없음)을 그대로 쓴다 —
 * 여기서 새 말을 만들지 않는다.
 */

import type { FlashVerdict } from "@/lib/news/flashVerdict";

/** 인용에 실리는 출처 한 곳 */
export type CitationSource = {
  /** 발행처·기관 이름 (Reuters, 미 국무부 …) */
  publisher: string;
  /** 기사 제목·문서 제목 */
  title: string;
  /** 원문 주소(http/https). 없으면 빈 문자열 */
  url: string;
  /** 발행·공개 시각 epoch ms. 모르면 null */
  at: number | null;
};

/** 인용 묶음으로 만들 사건 */
export type CitationEvent = {
  title: string;
  /** 사건 시각 epoch ms */
  at: number | null;
  verdict: FlashVerdict;
  /** 판정 근거가 된 독립 매체 수 */
  independentCount: number;
  /** 지역·해역 표기 (없으면 빈 문자열) */
  place?: string | null;
  /** 이 사건의 고유 링크 */
  url: string;
  sources: readonly CitationSource[];
};

export type CitationFormat = "markdown" | "text";
export type CitationLang = "ko" | "en";

const VERDICT_LABEL: Record<FlashVerdict, { ko: string; en: string }> = {
  confirmed: { ko: "확인", en: "Confirmed" },
  likely: { ko: "유력", en: "Likely" },
  solo: { ko: "단독 보도", en: "Single report" },
  nodata: { ko: "자료 없음", en: "No data" },
};

const NOTE: Record<CitationLang, string> = {
  ko: "확인·유력·단독 보도·자료 없음은 어느 급의 독립 매체가 몇 곳 보도했는지를 센 것이며, 사실 여부를 가린 판정이 아닙니다.",
  en: "Confirmed / Likely / Single report / No data counts which independent outlets reported it. It does not rule on whether it is true.",
};

/** 판정 이름 — 다른 화면과 같은 네 말만 쓴다 */
export function citationVerdictLabel(verdict: FlashVerdict, lang: CitationLang = "ko"): string {
  return VERDICT_LABEL[verdict][lang];
}

/** epoch ms → `2026-12-07 04:12 UTC` */
export function citationStamp(at: number | null | undefined): string | null {
  if (at == null || !Number.isFinite(at)) return null;
  return `${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** epoch ms → `2026-12-07` */
export function citationDate(at: number | null | undefined): string | null {
  if (at == null || !Number.isFinite(at)) return null;
  return new Date(at).toISOString().slice(0, 10);
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * 출처 한 줄 — `1. Reuters — 제목 (2026-12-07 03:58 UTC)`.
 * 주소는 다음 줄에 둔다(마크다운·플레인 모두에서 길게 늘어지지 않게).
 */
function sourceLines(
  source: CitationSource,
  index: number,
  lang: CitationLang,
): string[] {
  const publisher = oneLine(source.publisher) || (lang === "en" ? "source" : "출처");
  const title = oneLine(source.title);
  const stamp = citationStamp(source.at);
  const head = [publisher, title ? `— ${title}` : "", stamp ? `(${stamp})` : ""]
    .filter(Boolean)
    .join(" ");
  const out = [`${index}. ${head}`];
  const url = (source.url ?? "").trim();
  if (/^https?:\/\//i.test(url)) out.push(`   ${url}`);
  return out;
}

/**
 * 인용 묶음을 만든다. 같은 입력이면 언제나 같은 글이 나온다(시각·순서 고정).
 *
 * - `format: "markdown"` — X·슬랙·노션·메일에 그대로 붙이는 글
 * - `format: "text"` — 메모·문자·구형 편집기용
 */
export function buildCitationBundle(
  event: CitationEvent,
  options: { lang?: CitationLang; format?: CitationFormat } = {},
): string {
  const lang = options.lang ?? "ko";
  const format = options.format ?? "markdown";
  const md = format === "markdown";

  const title = oneLine(event.title) || (lang === "en" ? "(untitled event)" : "(제목 없음)");
  const verdict = citationVerdictLabel(event.verdict, lang);
  const stamp = citationStamp(event.at);
  const place = oneLine(event.place ?? "");
  const url = event.url.trim();

  const lines: string[] = [];
  lines.push(md ? `## ${verdict} · ${title}` : `${verdict} · ${title}`);
  lines.push("");

  if (stamp) lines.push(md ? `- ${lang === "en" ? "Time" : "시각"}: ${stamp}` : `${lang === "en" ? "Time" : "시각"}: ${stamp}`);
  const counted =
    event.independentCount > 0
      ? lang === "en"
        ? `${verdict} (${event.independentCount} independent outlet${event.independentCount === 1 ? "" : "s"})`
        : `${verdict} (독립 매체 ${event.independentCount}곳)`
      : `${verdict}`;
  lines.push(md ? `- ${lang === "en" ? "Check status" : "판정"}: ${counted}` : `${lang === "en" ? "Check status" : "판정"}: ${counted}`);
  if (place) lines.push(md ? `- ${lang === "en" ? "Where" : "지역"}: ${place}` : `${lang === "en" ? "Where" : "지역"}: ${place}`);
  if (/^https?:\/\//i.test(url)) {
    lines.push(md ? `- ${lang === "en" ? "Link" : "링크"}: ${url}` : `${lang === "en" ? "Link" : "링크"}: ${url}`);
  }

  const withUrl = event.sources.filter((s) => /^https?:\/\//i.test((s.url ?? "").trim()));
  const list = withUrl.length > 0 ? withUrl : event.sources;
  if (list.length > 0) {
    lines.push("");
    lines.push(md ? (lang === "en" ? "### Sources" : "### 출처") : lang === "en" ? "Sources" : "출처");
    list.forEach((source, i) => {
      lines.push(...sourceLines(source, i + 1, lang));
    });
  }

  lines.push("");
  lines.push(md ? `> ${NOTE[lang]}` : NOTE[lang]);
  lines.push(md ? "> CrossCheckGlobe" : "CrossCheckGlobe");
  return lines.join("\n");
}
