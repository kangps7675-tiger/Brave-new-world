/**
 * 신규 포착 감지 — 화면에 처음 뜬 고래($50K+), 7700 비상 스쿽 항공기, UKMTO 경보.
 *
 * 「처음 뜬 건」만 울리려면 세션마다 이미 본 키를 기억해야 한다.
 * 첫 스냅샷은 기준선으로만 채우고 조용히 지나간다 — 페이지를 열 때 이미 있던 건으로 울리지 않게.
 * 소리 자체는 `lib/tacticalSounds`가 맡고, 여기서는 무엇이 새로운지만 고른다(순수 모듈).
 */

import { normalizeSquawk } from "@/lib/adsbEmergency";

/** 이 금액 이상의 고래 체결만 신규 포착 비프를 울린다 */
export const WHALE_ALERT_MIN_USD = 50_000;

/** 세션 동안 기억하는 키 상한 — 넘치면 오래된 것부터 놓는다(오래된 체결이 다시 새 것처럼 보이지 않게 충분히 크다) */
const NEW_INTAKE_SEEN_MAX = 2_000;

export type NewIntakeKind = "whale" | "squawk" | "ukmto";

export type NewIntakeTracker = {
  /** 이번 스냅샷에서 처음 보는 키만 돌려준다. 첫 호출은 기준선으로만 채우고 빈 배열 */
  observe: (keys: readonly string[]) => string[];
  /** 기준선을 버린다 — 음소거를 껐다 켜는 등 처음부터 다시 잡을 때 */
  reset: () => void;
  /** 지금까지 본 키 수 */
  seenCount: () => number;
};

/**
 * 세션 기준선 추적기. 첫 observe는 무조건 조용하다(기준선).
 * 피드를 실제로 받은 뒤에만 부르는 책임은 호출측에 있다 — 로딩 전 빈 배열을 부르면
 * 그게 기준선이 되어 첫 스냅샷 전체가 «새 것»으로 보인다.
 */
export function createNewIntakeTracker(): NewIntakeTracker {
  let seen: Set<string> | null = null;
  return {
    observe(keys) {
      const incoming = keys.filter((key) => typeof key === "string" && key.length > 0);
      if (seen === null) {
        seen = new Set(incoming);
        return [];
      }
      const fresh: string[] = [];
      for (const key of incoming) {
        if (seen.has(key)) continue;
        seen.add(key);
        fresh.push(key);
      }
      while (seen.size > NEW_INTAKE_SEEN_MAX) {
        const oldest = seen.values().next().value;
        if (oldest === undefined) break;
        seen.delete(oldest);
      }
      return fresh;
    },
    reset() {
      seen = null;
    },
    seenCount() {
      return seen ? seen.size : 0;
    },
  };
}

export type WhaleAlertRow = {
  conditionId?: string | null;
  wallet?: string | null;
  at?: string | null;
  usd?: number | null;
  outcome?: string | null;
  price?: number | null;
};

/**
 * 고래 체결 한 건의 세션 키 — 같은 마켓·지갑·시각·금액·결과·가격이면 같은 체결이다.
 * $50K 미만이거나 단위가 맞지 않는 행은 null(추정으로 키를 만들지 않는다).
 */
export function whaleAlertKey(
  row: WhaleAlertRow,
  minUsd: number = WHALE_ALERT_MIN_USD,
): string | null {
  const usd = typeof row.usd === "number" && Number.isFinite(row.usd) ? row.usd : null;
  if (usd == null || usd < minUsd) return null;
  const conditionId = (row.conditionId ?? "").trim().toLowerCase();
  const wallet = (row.wallet ?? "").trim().toLowerCase();
  const at = (row.at ?? "").trim();
  const outcome = (row.outcome ?? "").trim().toLowerCase();
  const price = typeof row.price === "number" && Number.isFinite(row.price) ? row.price : null;
  if (!conditionId || !wallet || !at || !outcome || price == null) return null;
  return `whale:${conditionId}|${wallet}|${at}|${usd}|${outcome}|${price}`;
}

/** $50K+ 고래 체결들의 세션 키 */
export function whaleAlertKeys(
  rows: readonly WhaleAlertRow[],
  minUsd: number = WHALE_ALERT_MIN_USD,
): string[] {
  const keys: string[] = [];
  for (const row of rows) {
    const key = whaleAlertKey(row, minUsd);
    if (key) keys.push(key);
  }
  return keys;
}

/** UKMTO 경보 id → 세션 키 */
export function ukmtoAlertKeys(incidents: readonly { id?: string | null }[]): string[] {
  const keys: string[] = [];
  for (const incident of incidents) {
    const id = (incident.id ?? "").trim();
    if (id) keys.push(`ukmto:${id}`);
  }
  return keys;
}

/** 7700 일반 비상 코드를 보내는 항공기의 hex만 — 7600·7500은 기존 경보 경로가 따로 다룬다 */
export function squawk7700Keys(
  aircraft: readonly { hex?: string | null; squawk?: string | null }[],
): string[] {
  const keys: string[] = [];
  for (const ac of aircraft) {
    const hex = (ac.hex ?? "").trim().toLowerCase();
    if (!hex) continue;
    if (normalizeSquawk(ac.squawk) !== "7700") continue;
    keys.push(`squawk7700:${hex}`);
  }
  return keys;
}
