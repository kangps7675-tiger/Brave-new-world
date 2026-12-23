/**
 * 장기 사안 → 심층 보고서 요청(`WebBriefInput`).
 *
 * 사건 심층과 같은 차례(한 문단 요약 · 무슨 일이 있었나 · 독립 분석 · 기관들이 갈리는 곳 · 합의와 쟁점 · 분석)로
 * 쓰게 하려고, 쌓인 자료 가운데 최근 것만 골라 같은 모양으로 넘긴다. 서버가 쓰는 글과 규칙 글이 모두 이 입력을 읽는다.
 * - 공식 문서: 최신 8건, 문서 요약(quote)을 요약으로 넘긴다.
 * - 연구기관 글: 최신순, 한 기관에서 2건까지, 8건. quote는 수집 때 원문과 대조한 문장만 들어 있다.
 * - facts: 쌓인 자료를 센 문장(흐름·발행처·다른 사안과 얽힘). 예측이 아니다.
 */

import type { WebBriefInput } from "@/lib/deepReport/webBrief";
import { formatDay } from "@/lib/mobileApp/deepReport";
import { ALLIED_NUCLEAR_SOURCES } from "@/lib/alliedNuclear";
import { issueSourceName, issueTitleOf } from "./display";
import { materialTime, type IssueMaterial } from "./materials";
import { linksProse, momentumProse } from "./prose";
import type { IssueDef } from "./registry";
import type { IssueReport } from "./report";

const MAX_OFFICIAL = 8;
const MAX_RESEARCH = 8;
const PER_ORG = 2;

function dayOf(row: IssueMaterial, en: boolean): string {
  const at = row.publishedAt || row.firstSeenAt;
  return at ? formatDay(at, en) : "";
}

function isoOf(row: IssueMaterial): { at?: string } {
  const t = materialTime(row);
  return t > 0 ? { at: new Date(t).toISOString() } : {};
}

export function issueBriefInput(issue: IssueDef, report: IssueReport, en: boolean): WebBriefInput {
  const recent = report.timeline.slice().sort((a, b) => materialTime(b) - materialTime(a));

  const official = recent.filter((row) => row.kind === "official").slice(0, MAX_OFFICIAL);
  const perOrg = new Map<string, number>();
  const research: IssueMaterial[] = [];
  for (const row of recent) {
    if (row.kind !== "research") continue;
    const used = perOrg.get(row.sourceId) ?? 0;
    if (used >= PER_ORG) continue;
    perOrg.set(row.sourceId, used + 1);
    research.push(row);
    if (research.length >= MAX_RESEARCH) break;
  }

  const used = [...official, ...research];
  const times = used.map(materialTime).filter((t) => t > 0);
  const from = times.length > 0 ? new Date(Math.min(...times)).toISOString() : "";
  const to = times.length > 0 ? new Date(Math.max(...times)).toISOString() : "";
  const dateLabel = from && to ? `${formatDay(from, en)} ~ ${formatDay(to, en)}` : "";

  // 흐름 숫자·다른 사안과 얽힘(모바일과 같은 문장). 모델은 이걸 판정이 아니라 센 값으로 받는다
  const facts = [
    ...momentumProse({ report, en }),
    ...linksProse({ report, en }),
    en
      ? "Counts also move when we add or lose a source, and a shared item only means one piece mentions both issues."
      : "수집처가 늘거나 줄어도 건수가 움직이고, 두 사안에 함께 걸렸다는 것은 한 글이 둘을 같이 다뤘다는 뜻일 뿐입니다.",
  ];

  // 동맹국 핵 임계 사안 — 검증한 원문 링크를 근거 목록 맨 앞에 세워 심층 보고서에서도 바로 열 수 있게 한다
  const alliedVerified = issue.id === "allied-nuclear" ? ALLIED_NUCLEAR_SOURCES : [];
  const alliedOfficial = alliedVerified
    .filter((source) => source.kind === "official" || source.kind === "legislature")
    .slice(0, 4)
    .map((source) => ({
      org: source.publisher,
      title: source.title,
      date: source.publishedAt ?? "",
      url: source.url,
      summary: en ? source.noteEn : source.noteKo,
    }));
  const alliedResearch = alliedVerified
    .filter((source) => source.kind !== "official" && source.kind !== "legislature")
    .slice(0, 4)
    .map((source) => ({
      org: source.publisher,
      title: source.title,
      date: source.publishedAt ?? "",
      url: source.url,
      quote: null,
      summary: en ? source.noteEn : source.noteKo,
      bodySeen: false as const,
    }));
  const officialDocs = [
    ...alliedOfficial,
    ...official.map((row) => ({
      org: issueSourceName(row, en),
      title: issueTitleOf(row, en),
      date: dayOf(row, en),
      url: row.url || null,
      summary: row.quote || null,
      ...isoOf(row),
    })),
  ].filter((row, i, arr) => arr.findIndex((r) => r.url === row.url) === i).slice(0, MAX_OFFICIAL);
  const researchItems = [
    ...alliedResearch,
    ...research.map((row) => ({
      org: issueSourceName(row, en),
      title: issueTitleOf(row, en),
      date: dayOf(row, en),
      url: row.url || null,
      quote: row.quote || null,
      bodySeen: false,
      ...isoOf(row),
    })),
  ].filter((row, i, arr) => arr.findIndex((r) => r.url === row.url) === i).slice(0, MAX_RESEARCH);

  return {
    lang: en ? "en" : "ko",
    anchorKind: "issue",
    title: en ? issue.en : issue.ko,
    place: en ? issue.scopeEn : issue.scopeKo,
    dateLabel,
    verdict: null,
    counts: {
      checked: 0,
      confirmed: 0,
      likely: 0,
      noData: 0,
      articles: 0,
      official: officialDocs.length,
      research: researchItems.length,
    },
    officialDocs,
    researchItems,
    articles: [],
    gaps: [],
    checks: [],
    facts,
  };
}
