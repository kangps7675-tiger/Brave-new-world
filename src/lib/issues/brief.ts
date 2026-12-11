/**
 * 장기 사안 → 심층 보고서 요청(`WebBriefInput`).
 *
 * 사건 심층과 같은 차례(한 문단 요약 · 무슨 일이 있었나 · 독립 분석 · 기관들이 갈리는 곳 · 합의와 쟁점 · 분석)로
 * 쓰게 하려고, 쌓인 자료 가운데 최근 것만 골라 같은 모양으로 넘긴다. 서버가 쓰는 글과 규칙 글이 모두 이 입력을 읽는다.
 * - 공식 문서: 최신 8건, 문서 요약(quote)을 요약으로 넘긴다.
 * - 연구기관 글: 최신순, 한 기관에서 2건까지, 8건. quote는 수집 때 원문과 대조한 문장만 들어 있다.
 * - facts: 쌓인 자료를 센 문장(흐름·발행처·다른 사안과 얽힘). 예측이 아니다.
 */

import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import type { WebBriefInput } from "@/lib/deepReport/webBrief";
import { formatDay } from "@/lib/mobileApp/deepReport";
import { materialTime, type IssueMaterial } from "./materials";
import { aftermathProse, linksProse } from "./prose";
import { issueById, type IssueDef } from "./registry";
import type { IssueReport } from "./report";

const MAX_OFFICIAL = 8;
const MAX_RESEARCH = 8;
const PER_ORG = 2;

export function issueSourceName(row: Pick<IssueMaterial, "kind" | "source" | "sourceId">, en: boolean): string {
  if (row.kind !== "official") return row.source;
  // 기관 이름이 따로 있으면(연방관보 등) 그 이름을, 아니면 나라·기구 이름을 쓴다
  const byIssuer = en ? issuerNameEn(row.sourceId) : issuerNameKo(row.sourceId);
  return row.source && row.source !== issuerNameEn(row.sourceId) ? row.source : byIssuer;
}

export function issueTitleOf(row: Pick<IssueMaterial, "title" | "titleKo">, en: boolean): string {
  return !en && row.titleKo ? row.titleKo : row.title;
}

function dayOf(row: IssueMaterial, en: boolean): string {
  const at = row.publishedAt || row.firstSeenAt;
  return at ? formatDay(at, en) : "";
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

  const facts = [
    ...aftermathProse(report.momentum, en),
    ...linksProse({
      en,
      links: report.links,
      recent90: report.recent90,
      nameOf: (id) => {
        const other = issueById(id);
        return other ? (en ? other.en : other.ko) : id;
      },
    }),
  ];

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
      official: official.length,
      research: research.length,
    },
    officialDocs: official.map((row) => ({
      org: issueSourceName(row, en),
      title: issueTitleOf(row, en),
      date: dayOf(row, en),
      url: row.url || null,
      summary: row.quote || null,
    })),
    researchItems: research.map((row) => ({
      org: issueSourceName(row, en),
      title: issueTitleOf(row, en),
      date: dayOf(row, en),
      url: row.url || null,
      quote: row.quote || null,
      bodySeen: false,
    })),
    articles: [],
    gaps: [],
    checks: [],
    facts,
  };
}
