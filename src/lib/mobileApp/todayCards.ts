/**
 * 「오늘 핵심 3장」 — 출근길 30초에 훑을 카드 세 장을 고르는 순수 함수.
 *
 * 화면(`components/mobile/MobileTodayCards`)은 순서만 받아서 종이 카드로 놓는다.
 * 기준은 셋이다. 확인된 사건을 먼저, 독립 보도와 공식 문서가 많은 사건을 다음으로,
 * 마지막으로 갓 들어온 사건을 본다. 같은 곳에서 난 사건이 세 장을 다 차지하지 않도록
 * 지역이 겹치면 뒤로 미룬다.
 */

import type { MobileFeedRow } from "@/lib/mobileFeed/feedModel";

/** 한 장에 매기는 점수 — 클수록 먼저 본다 */
export function scoreTodayCard(row: MobileFeedRow, now = Date.now()): number {
  const verdictScore = row.verdict === "confirmed" ? 6 : row.verdict === "likely" ? 3 : 1;
  const sourceScore = Math.min(10, Math.max(0, row.sourceCount)) * 2;
  const docScore = Math.min(6, Math.max(0, row.docCount)) * 3;
  const ageH = Number.isFinite(row.at) ? Math.max(0, (now - row.at) / 3_600_000) : 999;
  const freshScore = ageH <= 3 ? 6 : ageH <= 6 ? 4 : ageH <= 24 ? 2 : 0;
  return verdictScore + sourceScore + docScore + freshScore;
}

function byScore(a: MobileFeedRow, b: MobileFeedRow, now: number): number {
  const diff = scoreTodayCard(b, now) - scoreTodayCard(a, now);
  if (diff !== 0) return diff;
  const at = (Number.isFinite(b.at) ? b.at : 0) - (Number.isFinite(a.at) ? a.at : 0);
  if (at !== 0) return at;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * 카드 세 장 고르기.
 *
 * 1) 점수·최신순으로 줄을 세운다.
 * 2) 지역이 앞서 고른 카드와 같으면 건너뛰고 다음 줄로 넘어간다.
 * 3) 그래도 자리가 남으면 건너뛴 줄로 채운다 — 사건이 한 곳에 몰린 날에도 세 장은 채운다.
 */
export function pickTodayCards(
  rows: readonly MobileFeedRow[],
  limit = 3,
  now = Date.now(),
): MobileFeedRow[] {
  const cap = Math.max(0, Math.floor(limit));
  if (cap === 0) return [];
  const sorted = [...rows].sort((a, b) => byScore(a, b, now));
  const picked: MobileFeedRow[] = [];
  const deferred: MobileFeedRow[] = [];
  const places = new Set<string>();

  for (const row of sorted) {
    if (picked.length >= cap) break;
    const place = (row.place || "").trim();
    if (place && places.has(place)) {
      deferred.push(row);
      continue;
    }
    picked.push(row);
    if (place) places.add(place);
  }

  for (const row of deferred) {
    if (picked.length >= cap) break;
    picked.push(row);
  }

  return picked;
}

/**
 * 카드 요약이 제목과 사실상 같은 문장인지 — 같은 말을 두 번 찍지 않으려고 본다(2026-12-20).
 *
 * 속보 원문은 제목을 그대로 요약에 다시 넣는 경우가 많다("…공격했습니다…"가 두 줄로).
 * 끝의 말줄임·마침표와 공백만 다른 경우, 또는 한쪽이 다른 쪽을 그대로 담고 있으면 같은 문장으로 본다.
 */
export function summaryRepeatsTitle(title: string, summary: string | null | undefined): boolean {
  if (!summary) return false;
  const norm = (value: string) => value.replace(/\s+/g, " ").replace(/[.…·\s]+$/g, "").trim().toLowerCase();
  const t = norm(title);
  const s = norm(summary);
  if (!s) return true;
  if (t === s) return true;
  const shorter = Math.min(t.length, s.length);
  if (shorter >= 12 && (t.includes(s) || s.includes(t))) return true;
  return false;
}
