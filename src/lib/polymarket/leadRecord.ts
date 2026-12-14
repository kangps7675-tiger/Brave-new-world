import { newestNews, pressIsEmpty } from "@/lib/polymarket/spikeTrigger";
import type { PolymarketEvidencePayload } from "@/lib/polymarket/types";

/**
 * 시차 기록 — 급변 알림이 울린 순간, 맞는 보도가 이미 있었는지를 남긴다.
 *
 *   news-first    보도가 확률보다 먼저였다. gapMinutes만큼 앞섰다.
 *   market-first  보도 0건을 확인했는데 확률이 먼저 움직였다.
 *   unknown       근거 응답을 못 받았다. 어느 쪽이 먼저인지 말하지 않는다.
 *
 * 알림 시점 기준이다. 그 뒤에 나온 보도는 따라가며 고치지 않는다.
 * 기록은 이 브라우저의 localStorage에만 쌓이고, 서버로 보내지 않는다.
 */

export const LEAD_RECORD_KEY = "cv-lead-record-v1";
export const LEAD_RECORD_MAX = 100;

export type LeadRecordKind = "news-first" | "market-first" | "unknown";

export type LeadRecord = {
  id: string;
  marketId: string;
  question: string;
  /** 알림이 난 시각(ms) */
  spikeAt: number;
  /** 확률 변화(%p, 부호 있음) */
  deltaPp: number;
  kind: LeadRecordKind;
  /** news-first일 때: 보도가 알림보다 몇 분 앞섰나 */
  gapMinutes: number | null;
  source: string | null;
};

export function buildLeadRecord(input: {
  marketId: string;
  question: string;
  spikeAt: number;
  delta: number;
  evidence: PolymarketEvidencePayload | null;
}): LeadRecord {
  const base = {
    id: `${input.marketId}:${input.spikeAt}`,
    marketId: input.marketId,
    question: input.question,
    spikeAt: input.spikeAt,
    deltaPp: Math.round(input.delta * 1000) / 10,
  };
  const news = newestNews(input.evidence, input.spikeAt);
  if (news) {
    const at = Date.parse(news.at);
    // 시각을 못 읽는 보도는 «있었다»까지만 안다. 앞선 분은 지어내지 않는다.
    if (!Number.isFinite(at)) return { ...base, kind: "unknown", gapMinutes: null, source: news.source || null };
    return {
      ...base,
      kind: "news-first",
      gapMinutes: Math.max(0, Math.round((input.spikeAt - at) / 60_000)),
      source: news.source || null,
    };
  }
  if (pressIsEmpty(input.evidence)) return { ...base, kind: "market-first", gapMinutes: null, source: null };
  return { ...base, kind: "unknown", gapMinutes: null, source: null };
}

export function parseLeadRecords(raw: string | null): LeadRecord[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list.filter(
      (row): row is LeadRecord =>
        !!row &&
        typeof row === "object" &&
        typeof (row as LeadRecord).id === "string" &&
        typeof (row as LeadRecord).spikeAt === "number" &&
        ["news-first", "market-first", "unknown"].includes((row as LeadRecord).kind),
    );
  } catch {
    return [];
  }
}

export function readLeadRecords(): LeadRecord[] {
  if (typeof window === "undefined") return [];
  try {
    return parseLeadRecords(window.localStorage.getItem(LEAD_RECORD_KEY));
  } catch {
    return [];
  }
}

/** 같은 id는 한 번만 쌓고, 오래된 것부터 버려 100건을 넘기지 않는다 */
export function appendLeadRecord(list: readonly LeadRecord[], next: LeadRecord): LeadRecord[] {
  if (list.some((row) => row.id === next.id)) return [...list];
  return [next, ...list].slice(0, LEAD_RECORD_MAX);
}

export function saveLeadRecord(next: LeadRecord): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LEAD_RECORD_KEY, JSON.stringify(appendLeadRecord(readLeadRecords(), next)));
  } catch {
    // 저장하지 못해도 카드는 그대로 뜬다
  }
}

export type LeadSummary = {
  total: number;
  newsFirst: number;
  marketFirst: number;
  unknown: number;
  /** news-first 기록의 중앙값(분). 없으면 null */
  medianGapMinutes: number | null;
};

export function summarizeLeadRecords(list: readonly LeadRecord[]): LeadSummary {
  const gaps = list
    .filter((row) => row.kind === "news-first" && row.gapMinutes != null)
    .map((row) => row.gapMinutes as number)
    .sort((a, b) => a - b);
  const mid = Math.floor(gaps.length / 2);
  const median = gaps.length === 0 ? null : gaps.length % 2 ? gaps[mid]! : Math.round((gaps[mid - 1]! + gaps[mid]!) / 2);
  return {
    total: list.length,
    newsFirst: list.filter((row) => row.kind === "news-first").length,
    marketFirst: list.filter((row) => row.kind === "market-first").length,
    unknown: list.filter((row) => row.kind === "unknown").length,
    medianGapMinutes: median,
  };
}
