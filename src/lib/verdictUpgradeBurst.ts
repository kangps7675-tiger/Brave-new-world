import type { UpgradeTier } from "@/lib/alertVoice";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import type { VerdictFlip } from "@/lib/news/verdictFlip";

/**
 * 판정 승급 연출 — 속보 배지가 단독 보도·자료 없음에서 유력으로, 유력에서 확인으로 올라간 순간을 알린다.
 *
 * 이 모듈은 계산만 한다(어떤 승급을 띄울지, 얼마나 세게, 링이 지금 얼마나 퍼졌는지).
 * 판정 자체는 `flashVerdictFor`가, 「달라졌다」는 감지는 `verdictFlip`이 이미 한다. 여기서는 그 결과를 받아
 * 올라간 것만 고른다. 내려간 것(확인 → 유력)은 연출하지 않는다.
 *
 * 말하는 범위: 「이 브라우저가 그 승급을 처음 본 시각」까지다. 승급이 실제로 일어난 시각이 아니라,
 * 화면이 열려 있는 동안 판정이 바뀐 것을 감지한 시각이다. 화면을 닫고 있던 사이의 승급은 연출하지 않는다.
 */

/** 판정 순위 — 높을수록 독립 근거가 많다 */
export const VERDICT_RANK: Readonly<Record<FlashVerdict, number>> = {
  nodata: 0,
  solo: 1,
  likely: 2,
  confirmed: 3,
};

/** 감지한 지 이만큼 지난 승급은 연출하지 않는다. 화면을 다시 연 직후 옛 승급이 터지지 않게 한다 (시작값) */
export const UPGRADE_FRESH_MS = 20_000;

/** 한 번에 줄 세우는 연출 수 상한. 넘치면 가장 높은 판정부터 남긴다 (시작값) */
export const UPGRADE_QUEUE_MAX = 3;

/** 「N분 만에」를 말하는 최대 간격. 이보다 길면 시간을 말하지 않는다 (시작값) */
export const UPGRADE_SINCE_MAX_MS = 6 * 3_600_000;

export type VerdictUpgrade = {
  id: string;
  title: string;
  from: FlashVerdict;
  to: FlashVerdict;
  tier: UpgradeTier;
  lat: number | null;
  lng: number | null;
  /** 속보가 올라온 뒤 승급을 감지하기까지의 간격(ms). 알 수 없으면 null */
  sinceMs: number | null;
  /** 승급을 감지한 시각 (epoch ms) */
  at: number;
};

export function isVerdictUpgrade(from: FlashVerdict, to: FlashVerdict): boolean {
  return VERDICT_RANK[to] > VERDICT_RANK[from];
}

/** 확인까지 올라가면 크게, 유력까지면 보통으로 */
export function upgradeTier(to: FlashVerdict): UpgradeTier {
  return to === "confirmed" ? "big" : "up";
}

/** 한 번 띄운 승급을 다시 띄우지 않게 하는 열쇠 */
export function upgradeKey(id: string, to: FlashVerdict): string {
  return `${id}\u0000${to}`;
}

type DeskItemLike = { id: string; title: string; at: number; lat?: number; lng?: number };

/**
 * 이번에 감지된 판정 변경 중 띄울 승급을 고른다.
 * 조건: 순위가 올랐고, 감지한 지 `UPGRADE_FRESH_MS` 안이고, 아직 띄운 적이 없다.
 * 많으면 높은 판정, 같으면 먼저 감지한 순으로 `UPGRADE_QUEUE_MAX`건까지.
 */
export function pickVerdictUpgrades(
  flips: ReadonlyMap<string, VerdictFlip>,
  items: readonly DeskItemLike[],
  done: ReadonlySet<string>,
  nowMs: number,
): VerdictUpgrade[] {
  if (flips.size === 0) return [];
  const byId = new Map(items.map((it) => [it.id, it] as const));
  const out: VerdictUpgrade[] = [];
  for (const [id, flip] of flips) {
    if (!isVerdictUpgrade(flip.from, flip.to)) continue;
    if (nowMs - flip.observedAt > UPGRADE_FRESH_MS || flip.observedAt > nowMs + 1_000) continue;
    if (done.has(upgradeKey(id, flip.to))) continue;
    const item = byId.get(id);
    if (!item) continue;
    const gap = flip.observedAt - item.at;
    const lat = Number.isFinite(item.lat) ? (item.lat as number) : null;
    const lng = Number.isFinite(item.lng) ? (item.lng as number) : null;
    out.push({
      id,
      title: item.title,
      from: flip.from,
      to: flip.to,
      tier: upgradeTier(flip.to),
      lat: lat != null && lng != null ? lat : null,
      lng: lat != null && lng != null ? lng : null,
      sinceMs: Number.isFinite(gap) && gap > 0 && gap <= UPGRADE_SINCE_MAX_MS ? gap : null,
      at: flip.observedAt,
    });
  }
  out.sort((a, b) => VERDICT_RANK[b.to] - VERDICT_RANK[a.to] || a.at - b.at);
  return out.slice(0, UPGRADE_QUEUE_MAX);
}

/** 「3분 12초」·「45초」·「2시간 5분」 */
export function formatUpgradeSince(ms: number, en: boolean): string {
  const total = Math.max(1, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return en ? `${h}h ${m}m` : `${h}시간 ${m}분`;
  if (m > 0) return en ? `${m}m ${s}s` : `${m}분 ${s}초`;
  return en ? `${s}s` : `${s}초`;
}

/** 도장 카드가 화면에 머무는 시간 (ms, 시작값) */
export const STAMP_MS: Readonly<Record<UpgradeTier, number>> = { up: 2_400, big: 3_200 };

/** 지구본 링이 다 퍼지는 데 걸리는 시간 (ms, 시작값) */
export const RING_TOTAL_MS: Readonly<Record<UpgradeTier, number>> = { up: 1_700, big: 2_300 };

const RING_COUNT: Readonly<Record<UpgradeTier, number>> = { up: 2, big: 4 };
const RING_GAP_MS = 190;
const RING_LIFE_MS = 1_300;
const RING_MAX_PX: Readonly<Record<UpgradeTier, number>> = { up: 96, big: 170 };

export type BurstRing = {
  /** 반지름(px) */
  r: number;
  /** 윤곽선 불투명도 0~1 */
  a: number;
  /** 안쪽 칠 불투명도 0~1 — 처음 한 번 번쩍이는 중심 */
  f: number;
  /** 윤곽선 굵기(px) */
  w: number;
};

/** 경과 시간에서 지금 살아 있는 링들. 시작 전·끝난 링은 담지 않는다 */
export function burstRings(elapsedMs: number, tier: UpgradeTier): BurstRing[] {
  const out: BurstRing[] = [];
  if (!(elapsedMs >= 0) || elapsedMs > RING_TOTAL_MS[tier]) return out;
  for (let i = 0; i < RING_COUNT[tier]; i += 1) {
    const t = (elapsedMs - i * RING_GAP_MS) / RING_LIFE_MS;
    if (t < 0 || t >= 1) continue;
    const ease = 1 - (1 - t) ** 3;
    out.push({
      r: 10 + (RING_MAX_PX[tier] - 10) * ease,
      a: (1 - t) ** 1.4 * 0.95,
      f: i === 0 ? Math.max(0, 1 - t * 3.2) * 0.55 : 0,
      w: 3.2 - 2 * t,
    });
  }
  return out;
}
