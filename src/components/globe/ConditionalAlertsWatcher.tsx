"use client";

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import {
  evaluateConditionalRule,
  shouldTriggerConditionalRule,
  type ConditionalAlertFeed,
  type ConditionalDispatchQuote,
  type ConditionalRule,
} from "@/lib/conditionalAlertRules";
import {
  getConditionalFeedSnapshot,
  publishConditionalAssets,
  publishConditionalDispatches,
  publishConditionalGas,
  publishConditionalMacro,
  publishConditionalMarkets,
  publishConditionalPower,
  publishConditionalStraits,
} from "@/lib/conditionalAlertFeedStore";
import {
  getConditionalRulesServerSnapshot,
  getConditionalRulesSnapshot,
  markConditionalRuleTriggered,
  subscribeConditionalRules,
} from "@/lib/conditionalRulesStore";
import { isFlashAlertBootHold, pushFlashAlert } from "@/lib/flashAlert";
import { isLandingCurtainActive } from "@/lib/landingCurtainState";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { PowerGridPayload } from "@/lib/powerGrid";
import type { EuGasStoragePayload } from "@/lib/euGasStorage";
import type { MacroDeskPayload } from "@/lib/macroDeskSignals";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { DscaFmsFeedPayload } from "@/lib/dscaFms";
import { loadStockTickers } from "@/lib/stockTickersClient";
import { fetchClientJson } from "@/lib/clientJsonCache";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 교차 조건 경보 감시자 — 켜 둔 규칙을 폴링마다 판정하고, 처음 맞선 순간 한 번 Flash를 세운다.
 *
 * 값은 이미 있는 응답을 그대로 쓴다. 규칙이 쓰는 갈래만 받는다 — 규칙이 해협을 보지 않으면
 * PortWatch를 부르지 않고, 공고를 보지 않으면 연방관보를 부르지 않는다. 마켓 확률은
 * 지구본이 이미 받고 있는 목록(`markets`)을 그대로 넘겨받아 두 번 받지 않는다.
 *
 * 발동은 규칙마다 한 번이다. 발동하면 쉬는 시간(기본 4시간)이나 한 번 발동(auto-pause)이
 * 기록되고, 그동안에는 같은 조건이 계속 맞아도 다시 울리지 않는다. 랜딩 막이 떠 있거나
 * 부팅 로딩 중이면 발동을 미룬다(그때는 아무것도 세우지 않고 기록도 하지 않는다).
 *
 * 브라우저 알림은 이미 허용된 경우에만 함께 띄운다 — 권한을 스스로 묻지 않는다.
 */

const STRAIT_REFRESH_MS = 60 * 60_000;
const POWER_REFRESH_MS = 2 * 60_000;
const GAS_REFRESH_MS = 30 * 60_000;
const MACRO_REFRESH_MS = 30 * 60_000;
const ASSET_REFRESH_MS = 60_000;
const OFFICIAL_REFRESH_MS = 12 * 60_000;
const ARMS_REFRESH_MS = 10 * 60_000;
const EVALUATE_MS = 30_000;

type FeedNeeds = {
  straits: boolean;
  power: boolean;
  gas: boolean;
  macro: boolean;
  assets: boolean;
  official: boolean;
  arms: boolean;
};

function needsOf(rules: readonly ConditionalRule[]): FeedNeeds {
  const needs: FeedNeeds = {
    straits: false,
    power: false,
    gas: false,
    macro: false,
    assets: false,
    official: false,
    arms: false,
  };
  for (const rule of rules) {
    if (!rule.enabled) continue;
    for (const leg of rule.legs) {
      if (!leg) continue;
      switch (leg.kind) {
        case "strait":
          needs.straits = true;
          break;
        case "power":
          needs.power = true;
          break;
        case "gas":
          needs.gas = true;
          break;
        case "macro":
          needs.macro = true;
          break;
        case "asset":
          needs.assets = true;
          break;
        case "dispatch":
          if (leg.topic === "arms") needs.arms = true;
          else needs.official = true;
          break;
        default:
          break;
      }
    }
  }
  return needs;
}

/** 배너 한 줄에 넣을 값 — 조건 줄에서 «· 상세»를 뗀 앞부분만 */
function compactValue(value: string | null): string {
  if (!value) return "자료 없음";
  return value.split(" · ")[0] ?? value;
}

function fetchJson<T>(url: string, ttlMs: number): Promise<T | null> {
  return fetchClientJson<T>(url, { ttlMs }).then((json) =>
    json && typeof json === "object" ? json : null,
  );
}

export function ConditionalAlertsWatcher({
  markets,
  enabled = true,
}: {
  /** 지구본이 이미 받고 있는 예측시장 목록 — 여기서 다시 받지 않는다 */
  markets: readonly PolymarketMarket[];
  enabled?: boolean;
}) {
  const rules = useSyncExternalStore(
    subscribeConditionalRules,
    getConditionalRulesSnapshot,
    getConditionalRulesServerSnapshot,
  );
  const needs = useMemo(() => needsOf(rules), [rules]);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  /** 발동 판정 — 지금 피드로 규칙을 훑고 새로 맞은 규칙만 세운다 */
  const evaluate = useCallback(() => {
    if (!enabledRef.current) return;
    if (isLandingCurtainActive() || isFlashAlertBootHold()) return;
    const now = Date.now();
    const feed = getConditionalFeedSnapshot().feed;
    for (const rule of getConditionalRulesSnapshot()) {
      if (!rule.enabled) continue;
      const result = evaluateConditionalRule(rule, feed, now);
      if (!shouldTriggerConditionalRule(rule, result)) continue;
      const values = result.legs.map((leg) => compactValue(leg.currentKo)).join(" / ");
      const title = `조건 발동 · ${rule.label} — ${values}`;
      const text = result.legs.map((leg) => `${leg.conditionKo} → ${leg.currentKo ?? "자료 없음"}`).join(" 그리고 ");
      // 조건 갈래를 함께 넘긴다 — 전력 도매가·가스 저장고만으로 선 «에너지 전용» 규칙의 Flash는
      // 에너지 Flash 게이트(`lib/energyFlashGate`)가 막는다(수신함·지표에는 그대로 남는다).
      const ruleKinds = rule.legs
        .filter((leg): leg is NonNullable<typeof leg> => leg != null)
        .map((leg) => leg.kind);
      pushFlashAlert(
        {
          kind: "breaking",
          category: "rule",
          title,
          text,
          source: "CrossCheckGlobe · 조건 경보",
          ruleKinds,
        },
        now,
      );
      markConditionalRuleTriggered(rule.id, now);
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          new Notification("CrossCheckGlobe · 조건 경보", { body: title });
        } catch {
          // 알림을 못 띄워도 배너·소리는 그대로다
        }
      }
    }
  }, []);

  // 마켓 확률 — 지구본 목록을 그대로 옮긴다
  useEffect(() => {
    publishConditionalMarkets(
      markets.map((market) => ({
        id: market.id,
        question: market.question,
        probability: market.probability,
        change24h: market.change24h,
        tags: market.tags,
        eventTitle: market.eventTitle,
      })),
    );
    evaluate();
  }, [markets, evaluate]);

  // 규칙이 바뀌면 바로 한 번 판정한다 — 새로 켠 규칙이 이미 맞아 있으면 그 순간 알린다
  useEffect(() => {
    evaluate();
    // 배경 탭에서는 판정을 멈추고, 돌아오면 한 번 바로 판정한 뒤 재개한다
    return visibleInterval(evaluate, EVALUATE_MS);
  }, [evaluate, rules]);

  // 해협 통항 — 상류가 주 1회 갱신이라 한 시간에 한 번이면 충분하다
  useEffect(() => {
    if (!enabled || !needs.straits) return undefined;
    let alive = true;
    const pull = async () => {
      const json = await fetchJson<{
        ok?: boolean;
        straits?: Array<{
          id?: unknown;
          latestDate?: unknown;
          status?: unknown;
          total?: { changePct?: unknown };
        }>;
      }>("/api/layers/strait-transit", 5 * 60_000);
      if (!alive || !json || json.ok !== true || !Array.isArray(json.straits)) return;
      publishConditionalStraits(
        json.straits
          .filter((row) => typeof row.id === "string")
          .map((row) => ({
            id: row.id as string,
            changePct:
              typeof row.total?.changePct === "number" && Number.isFinite(row.total.changePct)
                ? (row.total.changePct as number)
                : null,
            latestDate: typeof row.latestDate === "string" ? row.latestDate : null,
            status: typeof row.status === "string" ? row.status : "unknown",
          })),
      );
      evaluate();
    };
    void pull();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(() => void pull(), STRAIT_REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled, needs.straits, evaluate]);

  // 유럽 전력 도매가
  useEffect(() => {
    if (!enabled || !needs.power) return undefined;
    let alive = true;
    const pull = async () => {
      const json = await fetchJson<PowerGridPayload>("/api/power-grid", 60_000);
      if (!alive || !json || json.ok !== true || !Array.isArray(json.markets)) return;
      publishConditionalPower(
        json.markets.map((row) => ({
          market: row.id,
          price: typeof row.price === "number" && Number.isFinite(row.price) ? row.price : null,
          change24hPct:
            typeof row.change24hPct === "number" && Number.isFinite(row.change24hPct)
              ? row.change24hPct
              : null,
          observedAt: row.observedAt ?? null,
        })),
      );
      evaluate();
    };
    void pull();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(() => void pull(), POWER_REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled, needs.power, evaluate]);

  // EU 가스 저장고
  useEffect(() => {
    if (!enabled || !needs.gas) return undefined;
    let alive = true;
    const pull = async () => {
      const json = await fetchJson<EuGasStoragePayload>("/api/eu-gas-storage", 5 * 60_000);
      if (!alive || !json || json.ok !== true || !json.eu) return;
      const rows = [
        { scope: "eu" as const, snapshot: json.eu },
        ...(Array.isArray(json.countries)
          ? json.countries.map((country) => ({
              scope: country.code as "DE" | "IT" | "FR" | "NL",
              snapshot: country,
            }))
          : []),
      ];
      publishConditionalGas(
        rows.map((row) => ({
          scope: row.scope,
          fillPct:
            typeof row.snapshot.fillPct === "number" && Number.isFinite(row.snapshot.fillPct)
              ? row.snapshot.fillPct
              : null,
          fillChangePctPt:
            typeof row.snapshot.fillChangePctPt === "number" &&
            Number.isFinite(row.snapshot.fillChangePctPt)
              ? row.snapshot.fillChangePctPt
              : null,
          gasDay: row.snapshot.gasDay ?? null,
        })),
      );
      evaluate();
    };
    void pull();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(() => void pull(), GAS_REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled, needs.gas, evaluate]);

  // ^MOVE · 연준 순유동성
  useEffect(() => {
    if (!enabled || !needs.macro) return undefined;
    let alive = true;
    const pull = async () => {
      const json = await fetchJson<MacroDeskPayload>("/api/macro-desk", 5 * 60_000);
      if (!alive || !json || !Array.isArray(json.indicators)) return;
      const find = (sourceId: string, series: "move" | "net_liquidity") => {
        for (const indicator of json.indicators) {
          const hit = indicator.series?.find((row) => row.sourceId === sourceId);
          if (hit) {
            return {
              series,
              value: typeof hit.value === "number" && Number.isFinite(hit.value) ? hit.value : null,
              date: hit.date ?? null,
            };
          }
        }
        return null;
      };
      const rows = [find("yahoo-move", "move"), find("derived-net-liquidity", "net_liquidity")].filter(
        (row): row is { series: "move" | "net_liquidity"; value: number | null; date: string | null } =>
          row != null,
      );
      if (rows.length === 0) return;
      publishConditionalMacro(rows);
      evaluate();
    };
    void pull();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(() => void pull(), MACRO_REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled, needs.macro, evaluate]);

  // 자산 등락률 — 속보 배너·시장 보드와 같은 60초 캐시를 쓴다
  useEffect(() => {
    if (!enabled || !needs.assets) return undefined;
    let alive = true;
    const pull = async () => {
      try {
        const snapshot = await loadStockTickers();
        if (!alive) return;
        publishConditionalAssets(
          snapshot.tickers.map((ticker) => ({
            symbol: ticker.symbol,
            changePercent:
              typeof ticker.changePercent === "number" && Number.isFinite(ticker.changePercent)
                ? ticker.changePercent
                : null,
          })),
        );
        evaluate();
      } catch {
        // 시세를 못 받으면 이번 차례는 건너뛴다 — 없는 값을 만들지 않는다
      }
    };
    void pull();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(() => void pull(), ASSET_REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled, needs.assets, evaluate]);

  // 1차 공식 공고(BIS 수출통제·OFAC) — 같은 응답을 도크와 나눠 쓴다
  useEffect(() => {
    if (!enabled || !needs.official) return undefined;
    let alive = true;
    const pull = async () => {
      const json = await fetchJson<{ ok?: boolean; records?: OfficialRecord[] }>(
        "/api/official-records?tier=1",
        15 * 60_000,
      );
      if (!alive || !json || !Array.isArray(json.records)) return;
      const rows: ConditionalDispatchQuote[] = [];
      for (const record of json.records) {
        if (record.bisExportControl?.matched) {
          rows.push({
            topic: "bis",
            id: record.id,
            title: record.title,
            publishedAt: record.publishedAt ?? null,
            source: record.source,
          });
        }
        if (record.sourceId === "ofac") {
          rows.push({
            topic: "ofac",
            id: record.id,
            title: record.title,
            publishedAt: record.publishedAt ?? null,
            source: record.source,
          });
        }
      }
      publishConditionalDispatches(mergeDispatches(rows), "official");
      evaluate();
    };
    void pull();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(() => void pull(), OFFICIAL_REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled, needs.official, evaluate]);

  // 미 무기수출 공고(DSCA) — 두 수집 갈래가 한 목록을 나눠 쓴다
  useEffect(() => {
    if (!enabled || !needs.arms) return undefined;
    let alive = true;
    const pull = async () => {
      const json = await fetchJson<DscaFmsFeedPayload>("/api/dsca-fms", 5 * 60_000);
      if (!alive || !json || json.ok !== true || !Array.isArray(json.items)) return;
      publishConditionalDispatches(
        mergeDispatches(
          json.items.map((item) => ({
            topic: "arms" as const,
            id: item.id,
            title: item.system || item.title || item.purchaser || "Arms sales notice",
            publishedAt: item.publishedDate || null,
            source: "US Arms Sales Notices",
          })),
        ),
        "arms",
      );
      evaluate();
    };
    void pull();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(() => void pull(), ARMS_REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled, needs.arms, evaluate]);

  return null;
}

/**
 * 두 수집 갈래(BIS·OFAC / DSCA)가 같은 목록에 싣는다.
 * 한 갈래가 늦게 와도 다른 갈래가 이미 싣은 것을 지우지 않는다 — id로 합친다.
 */
function mergeDispatches(incoming: readonly ConditionalDispatchQuote[]): ConditionalDispatchQuote[] {
  const previous = getConditionalFeedSnapshot().feed.dispatches;
  const byId = new Map<string, ConditionalDispatchQuote>();
  for (const row of previous) byId.set(`${row.topic}:${row.id}`, row);
  for (const row of incoming) byId.set(`${row.topic}:${row.id}`, row);
  return [...byId.values()];
}

/** 테스트가 순수 함수만 확인할 때 쓰는 이름 */
export const conditionalFeedNeeds = needsOf;
export type { FeedNeeds as ConditionalFeedNeeds };
export type { ConditionalAlertFeed };
