import trade from "./trade.json";
import sanctions from "./sanctions.json";
import security from "./security.json";
import energy from "./energy.json";
import diplomacy from "./diplomacy.json";
import industry from "./industry.json";

/**
 * 한국 연결 지도 — 한국이 다른 나라와 어떻게 엮여 있는지를 출처·기준 시점과 함께 적어 둔 표.
 * 인사이트 카드(「그래서 한국에는 무엇이 달라지나」)가 쓰는 유일한 재료다. 카드는 이 표에 없는 연결이나 수치를 쓰지 않는다.
 *
 * 값은 조사 때 직접 연 출처에서만 가져왔고, 확인하지 못한 항목은 추정으로 채우지 않고 value: null · unverified로 남겼다.
 * - verified: 정부·조약기구 등 공식 출처에서 나온 값
 * - secondary: 보도·연구기관·민간 조사기관이 전한 값
 * - unverified: 아직 못 찾았다. 카드에 쓸 수 없다
 * 파일을 고칠 때는 값을 바꾸는 것과 같이 asOf·sources.retrievedAt을 새로 확인한 날로 고친다.
 */

export type LinkChannel = "trade" | "sanctions" | "security" | "energy" | "diplomacy" | "industry";
export type LinkConfidence = "verified" | "secondary" | "unverified";

export type LinkSource = { name: string; url: string; retrievedAt: string };

export type LinkEntry = {
  id: string;
  channel: LinkChannel;
  labelKo: string;
  labelEn: string;
  /** 숫자·문장·묶음 값. 확인 못 했으면 null */
  value: unknown;
  unit: string;
  /** 값이 가리키는 기간이나 날짜(조사한 날이 아니다) */
  asOf: string;
  note: string;
  sources: LinkSource[];
  confidence: LinkConfidence;
  /** 이 값을 다시 확인해야 하는 주기(일) */
  refreshDays: number;
};

export const LINK_CHANNELS: readonly LinkChannel[] = ["trade", "sanctions", "security", "energy", "diplomacy", "industry"];

export const KOREA_LINK_MAP: readonly LinkEntry[] = [
  ...(trade as LinkEntry[]),
  ...(sanctions as LinkEntry[]),
  ...(security as LinkEntry[]),
  ...(energy as LinkEntry[]),
  ...(diplomacy as LinkEntry[]),
  ...(industry as LinkEntry[]),
];

const BY_ID = new Map(KOREA_LINK_MAP.map((e) => [e.id, e]));

export function linkEntry(id: string): LinkEntry | undefined {
  return BY_ID.get(id);
}

/** 카드에 쓸 수 있는 항목: 값이 있고, 출처가 있고, 확인 못 한 항목이 아니다 */
export function isUsableForCard(e: LinkEntry): boolean {
  return e.value != null && e.confidence !== "unverified" && e.sources.length > 0;
}

export function usableEntries(channel?: LinkChannel): LinkEntry[] {
  return KOREA_LINK_MAP.filter((e) => isUsableForCard(e) && (channel == null || e.channel === channel));
}

/** 마지막으로 확인한 날(출처 중 가장 오래된 확인일 기준)로부터 refreshDays가 지났으면 낡은 값이다 */
export function isStale(e: LinkEntry, now: number): boolean {
  if (e.sources.length === 0) return true;
  const oldest = Math.min(...e.sources.map((s) => Date.parse(s.retrievedAt)));
  if (!Number.isFinite(oldest)) return true;
  return now - oldest > e.refreshDays * 86_400_000;
}

export type ChannelCoverage = Record<LinkConfidence, number> & { total: number };

/** 갈래별로 확인된 값이 얼마나 되는지(카드가 어디까지 쓸 수 있는지의 현황) */
export function channelCoverage(): Record<LinkChannel, ChannelCoverage> {
  const out = Object.fromEntries(
    LINK_CHANNELS.map((c) => [c, { verified: 0, secondary: 0, unverified: 0, total: 0 }]),
  ) as Record<LinkChannel, ChannelCoverage>;
  for (const e of KOREA_LINK_MAP) {
    out[e.channel][e.confidence] += 1;
    out[e.channel].total += 1;
  }
  return out;
}
