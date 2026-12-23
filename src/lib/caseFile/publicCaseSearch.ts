/**
 * 검색창의 «사건 파일» 줄 — 편집자가 공개로 켠 사건만 제목·유형으로 찾는다.
 * 목록은 서버가 공개 사건만 돌려주고, 여기서는 그 안에서 검색어에 맞는 것을 고른다.
 */

import { VERDICT_LABEL } from "@/lib/caseFile/verdict";
import type { CommandHit } from "@/lib/searchCommands";

export type PublicCaseListItem = {
  id: string;
  title: string | null;
  verdict: string;
  eventType: string;
  updatedAt: string;
};

const CASE_ID_RE = /^case_[a-z0-9]{6,40}$/;

function norm(s: string): string {
  return s.normalize("NFC").toLowerCase().trim();
}

function verdictLabel(verdict: string): string {
  return (VERDICT_LABEL as Record<string, string>)[verdict] ?? "판정 없음";
}

export function searchPublicCases(
  items: readonly PublicCaseListItem[],
  query: string,
  limit = 4,
): CommandHit[] {
  const q = norm(query);
  if (q.length < 2) return [];
  const hits: CommandHit[] = [];
  for (const item of items) {
    if (!CASE_ID_RE.test(item.id)) continue;
    const title = (item.title ?? "").trim();
    if (!title) continue;
    const t = norm(title);
    let score: number;
    if (t === q) score = 0;
    else if (t.startsWith(q)) score = 0.1;
    else if (t.includes(q)) score = 0.25;
    else continue;
    const label = verdictLabel(item.verdict);
    hits.push({
      kind: "command",
      id: `case:${item.id}`,
      href: `/case/${encodeURIComponent(item.id)}`,
      title: { ko: title, en: title },
      hint: { ko: `사건 파일 · ${label}`, en: `Case file · ${label}` },
      score,
    });
  }
  hits.sort((a, b) => a.score - b.score);
  return hits.slice(0, limit);
}
