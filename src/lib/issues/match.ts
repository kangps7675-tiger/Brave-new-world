import { rareTagsOf } from "@/lib/news/eventScenarios";
import type { IssueDef, IssueThreadDef } from "./registry";

/** 사안을 고를 때 읽는 글 한 편 — 제목·요약과, 문서에 이미 붙어 있는 희귀 지명 태그 */
export type MatchText = { title: string; summary?: string; tags?: readonly string[] };

function hits(res: readonly RegExp[], text: string): number[] {
  const out: number[] = [];
  res.forEach((re, i) => {
    if (re.test(text)) out.push(i);
  });
  return out;
}

/**
 * 이 글이 이 사안의 자료인가. 규칙은 `registry.ts` 머리말에 적었다.
 * 정밀도 우선이다. 넓은 말(우라늄·ICBM) 하나만으로는 붙이지 않는다.
 */
export function matchesIssue(issue: IssueDef, row: MatchText): boolean {
  const title = row.title ?? "";
  const all = `${title}\n${row.summary ?? ""}`;
  if (issue.exclude?.some((re) => re.test(title))) return false;

  const tags = new Set([...(row.tags ?? []), ...rareTagsOf(all)]);
  if (issue.rareTags.some((tag) => tags.has(tag))) return true;

  if (hits(issue.terms, title).length > 0) return true;

  const strong = hits(issue.terms, all);
  if (strong.length === 0) return false;
  const support = hits(issue.support ?? [], all);
  return strong.length + support.length >= 2;
}

/** 이 글이 걸리는 사안 id(여러 사안에 걸칠 수 있다) */
export function issuesOf(issues: readonly IssueDef[], row: MatchText): string[] {
  return issues.filter((issue) => matchesIssue(issue, row)).map((issue) => issue.id);
}

/** 사람이 올린 갈래 중 이 글이 걸리는 것 */
export function threadsOf(issue: IssueDef, row: MatchText): IssueThreadDef[] {
  const all = `${row.title ?? ""}\n${row.summary ?? ""}`;
  return (issue.threads ?? []).filter((thread) => thread.terms.some((re) => re.test(all)));
}
