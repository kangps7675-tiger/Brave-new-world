"use client";

import { useEffect, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { PolymarketEvidencePayload, PolymarketMarket, PolymarketWhalesPayload } from "@/lib/polymarket/types";
import { buildLeadRecord, saveLeadRecord } from "@/lib/polymarket/leadRecord";
import {
  checkingTriggerLine,
  collectTriggerFacts,
  resolveSpikeTrigger,
  spikeTriggerUrls,
  type SpikeTriggerLine,
} from "@/lib/polymarket/spikeTrigger";

/**
 * 급변 카드에 붙는 «왜 움직였나» 한 줄.
 *
 * 카드는 이 조회를 기다리지 않는다. 카드가 먼저 뜨고, 이 훅이 뒤에서 두 주소를 병렬로 읽는다.
 * 1.5초 안에 답이 없으면 요청을 접고 «이유 미확인»으로 적는다 — 늦게 도착한 답으로 카드 글자가
 * 바뀌면 읽던 사람이 놀란다.
 */

export const SPIKE_TRIGGER_TIMEOUT_MS = 1_500;

function asEvidence(value: unknown): PolymarketEvidencePayload | null {
  if (!value || typeof value !== "object") return null;
  const payload = value as PolymarketEvidencePayload;
  if (payload.ok === false) return null;
  return payload.press && Array.isArray(payload.press.samples) ? payload : null;
}

function asWhales(value: unknown): PolymarketWhalesPayload | null {
  if (!value || typeof value !== "object") return null;
  const payload = value as PolymarketWhalesPayload;
  if (payload.ok !== true) return null;
  return Array.isArray(payload.trades) ? payload : null;
}

async function readJson<T>(url: string, signal: AbortSignal): Promise<T | null> {
  const res = await fetch(url, { signal, cache: "no-store" });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

/** 이미 서버에 남긴 발화 — 언어를 바꿔도 같은 알림을 두 번 남기지 않는다 */
const postedRecords = new Set<string>();
/** 이만큼 쌓이면 비운다 — 한 화면 수명 안의 알림 수는 작지만, 끝없이 들고 있을 이유는 없다 */
const POSTED_RECORDS_MAX = 200;

/**
 * 적중 기록표에 알림 한 건을 남긴다.
 *
 * 판정 글자는 보내지 않는다. 카드가 본 사실(보도·큰손)만 보내고, 글자는 서버가 같은 규칙으로 다시 뽑는다.
 * 남기지 못해도 카드는 그대로 떠 있어야 하므로 기다리지 않고, 실패는 삼킨다.
 */
function postVerdictSnapshot({
  market,
  move,
  facts,
}: {
  market: PolymarketMarket;
  move: { at: number; from: number; to: number; windowMs: number };
  facts: ReturnType<typeof collectTriggerFacts>;
}): void {
  const key = `${market.id}:${move.at}`;
  if (postedRecords.has(key)) return;
  if (postedRecords.size >= POSTED_RECORDS_MAX) postedRecords.clear();
  postedRecords.add(key);
  try {
    void fetch("/api/polymarket/track-record", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        marketId: market.id,
        tokenId: market.tokenId,
        conditionId: market.conditionId,
        question: market.question,
        url: market.url,
        endDate: market.endDate,
        from: move.from,
        to: move.to,
        windowMs: move.windowMs,
        at: move.at,
        facts,
      }),
    }).catch(() => undefined);
  } catch {
    // 남기지 못한 기록 때문에 카드가 깨지지는 않는다
  }
}

export function usePolymarketSpikeTrigger({
  market,
  lang,
  move,
}: {
  market: PolymarketMarket;
  lang: LabelLanguage;
  /**
   * 알림이 난 시각과 확률 변화 — 있으면 시차 기록과 적중 기록표에 남긴다.
   * from/to/windowMs는 적중 기록표가 «나중에 어디로 갔는지»를 채점할 때 쓰는 기준값이다.
   */
  move?: { at: number; delta: number; from: number; to: number; windowMs: number };
}): SpikeTriggerLine {
  const [line, setLine] = useState<SpikeTriggerLine>(() => checkingTriggerLine(lang));
  // 주소는 카드가 뜬 순간의 마켓 값으로 한 번만 만든다 — 확률이 갱신돼도 다시 부르지 않는다
  const marketRef = useRef(market);
  marketRef.current = market;
  const moveRef = useRef(move);
  moveRef.current = move;

  useEffect(() => {
    setLine(checkingTriggerLine(lang));
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), SPIKE_TRIGGER_TIMEOUT_MS);
    let alive = true;
    const urls = spikeTriggerUrls(marketRef.current, lang);

    void (async () => {
      const [evidence, whales] = await Promise.allSettled([
        readJson<PolymarketEvidencePayload>(urls.evidence, controller.signal),
        urls.whales ? readJson<PolymarketWhalesPayload>(urls.whales, controller.signal) : Promise.resolve(null),
      ]);
      window.clearTimeout(timer);
      if (!alive) return;
      const evidenceValue = evidence.status === "fulfilled" ? asEvidence(evidence.value) : null;
      const whalesValue = whales.status === "fulfilled" ? asWhales(whales.value) : null;
      const spike = moveRef.current;
      const now = Date.now();
      if (spike) {
        saveLeadRecord(
          buildLeadRecord({
            marketId: marketRef.current.id,
            question: marketRef.current.question,
            spikeAt: spike.at,
            delta: spike.delta,
            evidence: evidenceValue,
          }),
        );
        postVerdictSnapshot({
          market: marketRef.current,
          move: { at: spike.at, from: spike.from, to: spike.to, windowMs: spike.windowMs },
          facts: collectTriggerFacts({ evidence: evidenceValue, whales: whalesValue, now }),
        });
      }
      setLine(
        resolveSpikeTrigger({
          evidence: evidenceValue,
          whales: whalesValue,
          now,
          lang,
        }),
      );
    })();

    return () => {
      alive = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [market.id, lang]);

  return line;
}
