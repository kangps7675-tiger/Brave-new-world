/**
 * 교차 조건 경보가 보는 피드 한 벌 — 감시자가 받아 싣고, 패널과 판정이 같이 읽는다.
 *
 * 피드마다 «받았는가»를 따로 들고 있다. 못 받은 피드를 빈 목록으로 두면 «조건이 안 맞았다»로
 * 읽히기 때문이다(판정은 null = 판단 불가로 돌려준다). 받은 시각도 피드별로 남겨,
 * 화면이 «언제 받은 값인지» 적을 수 있게 한다.
 */

import {
  EMPTY_CONDITIONAL_FEED,
  type ConditionalAlertFeed,
  type ConditionalFeedAvailability,
} from "@/lib/conditionalAlertRules";

export type ConditionalFeedKey = keyof ConditionalFeedAvailability;

export type ConditionalFeedSnapshot = {
  feed: ConditionalAlertFeed;
  /** 피드별 마지막으로 받은 시각(epoch ms). 못 받았으면 없다 */
  updatedAt: Partial<Record<ConditionalFeedKey, number>>;
};

let markets: ConditionalAlertFeed["markets"] = [];
let straits: ConditionalAlertFeed["straits"] = [];
let power: ConditionalAlertFeed["power"] = [];
let gas: ConditionalAlertFeed["gas"] = [];
let macro: ConditionalAlertFeed["macro"] = [];
let assets: ConditionalAlertFeed["assets"] = [];
let dispatches: ConditionalAlertFeed["dispatches"] = [];
let received: ConditionalFeedAvailability = { ...EMPTY_CONDITIONAL_FEED.received };
const updatedAt: Partial<Record<ConditionalFeedKey, number>> = {};

let snapshot: ConditionalFeedSnapshot = { feed: EMPTY_CONDITIONAL_FEED, updatedAt: {} };
const listeners = new Set<() => void>();

function rebuild(now: number, key?: ConditionalFeedKey): void {
  if (key) updatedAt[key] = now;
  const feed: ConditionalAlertFeed = {
    received: { ...received },
    markets,
    straits,
    power,
    gas,
    macro,
    assets,
    dispatches,
  };
  snapshot = { feed, updatedAt: { ...updatedAt } };
  for (const listener of listeners) listener();
}

export function publishConditionalMarkets(rows: ConditionalAlertFeed["markets"], now = Date.now()): void {
  markets = rows;
  received = { ...received, markets: true };
  rebuild(now, "markets");
}

export function publishConditionalStraits(rows: ConditionalAlertFeed["straits"], now = Date.now()): void {
  straits = rows;
  received = { ...received, straits: true };
  rebuild(now, "straits");
}

export function publishConditionalPower(rows: ConditionalAlertFeed["power"], now = Date.now()): void {
  power = rows;
  received = { ...received, power: true };
  rebuild(now, "power");
}

export function publishConditionalGas(rows: ConditionalAlertFeed["gas"], now = Date.now()): void {
  gas = rows;
  received = { ...received, gas: true };
  rebuild(now, "gas");
}

export function publishConditionalMacro(rows: ConditionalAlertFeed["macro"], now = Date.now()): void {
  macro = rows;
  received = { ...received, macro: true };
  rebuild(now, "macro");
}

export function publishConditionalAssets(rows: ConditionalAlertFeed["assets"], now = Date.now()): void {
  assets = rows;
  received = { ...received, assets: true };
  rebuild(now, "assets");
}

export function publishConditionalDispatches(
  rows: ConditionalAlertFeed["dispatches"],
  source: "official" | "arms",
  now = Date.now(),
): void {
  dispatches = rows;
  received = {
    ...received,
    dispatches: true,
    ...(source === "official" ? { officialDispatches: true } : { armsDispatches: true }),
  };
  rebuild(now, "dispatches");
}

export function getConditionalFeedSnapshot(): ConditionalFeedSnapshot {
  return snapshot;
}

export function getConditionalFeedServerSnapshot(): ConditionalFeedSnapshot {
  return { feed: EMPTY_CONDITIONAL_FEED, updatedAt: {} };
}

export function subscribeConditionalFeed(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 — 모듈 상태를 처음으로 */
export function resetConditionalFeedStoreForTests(): void {
  markets = [];
  straits = [];
  power = [];
  gas = [];
  macro = [];
  assets = [];
  dispatches = [];
  received = { ...EMPTY_CONDITIONAL_FEED.received };
  for (const key of Object.keys(updatedAt)) delete updatedAt[key as ConditionalFeedKey];
  snapshot = { feed: EMPTY_CONDITIONAL_FEED, updatedAt: {} };
  listeners.clear();
}
