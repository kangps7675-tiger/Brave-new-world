"use client";

import { useEffect, useMemo, useState } from "react";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { OfficialRecord } from "@/lib/officialRecords";
import {
  buildLeadLagSignals,
  type LeadLagNewsItem,
  type LeadLagRaw,
  type LeadLagSignal,
} from "@/lib/marketLeadLag";

/**
 * 실물 선행신호(Lead-Lag) 피드 — 시장 보드와 예측시장 창이 함께 쓰는 읽기 전용 훅.
 *
 * 받아 오는 곳(전부 공개 읽기 API): 해협 통과량(IMF PortWatch), EU 가스 저장고(GIE),
 * 영국·독일 전력 도매가(Elexon·SMARD), 기관 매크로 데스크, 미 국채 입찰, 달러 유동성.
 * 1차 공식 문서는 `useOfficialRecords`의 15분 캐시를 그대로 쓴다.
 *
 * 피드마다 5분 메모리 캐시(실패는 1분)를 두어 보드와 큰 창이 켜질 때 한 번만 부른다.
 * 하나가 실패해도 나머지로 신호를 만들고, 실패를 0건으로 바꾸지 않는다(그 종류만 빠진다).
 */

const FEED_TTL_MS = 5 * 60_000;
const FEED_FAIL_TTL_MS = 60_000;
const REFRESH_MS = 5 * 60_000;
const CLOCK_TICK_MS = 60_000;

const FEED_URLS = {
  portwatch: "/api/portwatch",
  euGas: "/api/eu-gas-storage",
  powerGrid: "/api/power-grid",
  macroDesk: "/api/macro-desk",
  treasury: "/api/treasury-auctions",
  dollarLiquidity: "/api/dollar-liquidity",
} as const;

type FeedKey = keyof typeof FEED_URLS;

type CacheEntry = { at: number; ok: boolean; data: unknown };

const cache: Partial<Record<FeedKey, CacheEntry>> = {};
const inflight: Partial<Record<FeedKey, Promise<unknown>>> = {};

const FEED_KEYS = Object.keys(FEED_URLS) as FeedKey[];

function loadFeed(key: FeedKey): Promise<unknown> {
  const hit = cache[key];
  if (hit && Date.now() - hit.at < (hit.ok ? FEED_TTL_MS : FEED_FAIL_TTL_MS)) {
    return Promise.resolve(hit.data);
  }
  const pending = inflight[key];
  if (pending) return pending;
  const promise = fetch(FEED_URLS[key])
    .then((res) => (res.ok ? (res.json() as Promise<unknown>) : null))
    .then((data) => {
      cache[key] = { at: Date.now(), ok: data != null, data };
      return data;
    })
    .catch(() => {
      cache[key] = { at: Date.now(), ok: false, data: null };
      return null;
    })
    .finally(() => {
      delete inflight[key];
    });
  inflight[key] = promise;
  return promise;
}

function rawFromCache(): LeadLagRaw {
  return {
    portwatch: cache.portwatch?.data ?? null,
    euGas: cache.euGas?.data ?? null,
    powerGrid: cache.powerGrid?.data ?? null,
    macroDesk: cache.macroDesk?.data ?? null,
    dollarLiquidity: cache.dollarLiquidity?.data ?? null,
    treasury: cache.treasury?.data ?? null,
    officialRecords: null,
  };
}

export type LeadLagSignalsResult = {
  signals: LeadLagSignal[];
  /** 1차 공식 문서 원본 — 차트 촉발 마커와 자산 상세 카드가 같이 쓴다 */
  records: OfficialRecord[];
  /** 피드 요청이 한 번이라도 끝났나(성공·실패 모두) */
  loaded: boolean;
  now: number;
};

export function useLeadLagSignals({
  enabled = true,
  lang,
  news,
}: {
  enabled?: boolean;
  lang: LabelLanguage;
  /** 속보(전선 격화) 신호 원료 — 수신함 속보에서 온 것 */
  news?: readonly LeadLagNewsItem[];
}): LeadLagSignalsResult {
  const records = useOfficialRecords(enabled);
  const [raw, setRaw] = useState<LeadLagRaw>(() => rawFromCache());
  const [loaded, setLoaded] = useState<boolean>(() => FEED_KEYS.every((key) => cache[key] != null));
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const pull = () => {
      void Promise.all(FEED_KEYS.map((key) => loadFeed(key).then(() => undefined))).then(() => {
        if (!alive) return;
        setRaw(rawFromCache());
        setLoaded(true);
      });
    };
    pull();
    const timer = window.setInterval(pull, REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
  }, [enabled]);

  const signals = useMemo(
    () =>
      buildLeadLagSignals(
        { ...raw, officialRecords: records },
        { now, lang: lang === "en" ? "en" : "ko", news },
      ),
    [raw, records, now, lang, news],
  );

  return { signals, records, loaded, now };
}
