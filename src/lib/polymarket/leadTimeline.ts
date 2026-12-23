import type { LabelLanguage } from "@/lib/layerPrefs";
import type {
  PolymarketInflection,
  PolymarketPin,
  PolymarketWhaleTrade,
} from "@/lib/polymarket/types";

/**
 * 「언론보다 빨랐다」 타임라인 — 실제로 시각이 찍힌 것만 나란히 놓는다.
 *
 *   선행 신호(뉴스·공식문서·큰손 체결) → 확률 급변 → 뒤따른 확인 보도
 *
 * 시각은 원본 그대로 쓴다. 뉴스는 발행 시각(분), 공식문서는 발행일(날짜)까지만
 * 확인되므로 `precision`을 같이 돌려주고 화면이 그대로 적는다. 선행 신호가 없으면
 * 빈 줄을 만들지 않고 `hasLead: false`로 알린다 — 없는 선행을 지어내지 않는다.
 * 센서(화재·전선)는 일 단위 집계라 분 단위 시각이 없다. 그래서 이 타임라인에 넣지 않는다.
 */

export type LeadTimelineRow = {
  kind: "signal" | "move" | "confirm";
  /** ISO 8601 */
  at: string;
  precision: "minute" | "date";
  label: string;
  detail: string;
};

export type LeadTimeline = {
  rows: LeadTimelineRow[];
  /** 급변까지 선행 신호가 앞선 분. 선행이 없으면 null */
  leadMinutes: number | null;
  hasLead: boolean;
};

function isoOf(t: number): string {
  return new Date(t * 1000).toISOString();
}

function sourceName(item: { source: string; kind: string }): string {
  return item.kind === "official" ? "DOC" : item.source;
}

export function buildLeadTimeline(input: {
  lang: LabelLanguage;
  inflection: PolymarketInflection | null;
  /** 변곡점에 붙은 근거 — `history.pins`에서 고른 변곡점의 것 */
  items: readonly PolymarketPin["items"][number][];
  whales: readonly PolymarketWhaleTrade[];
  /** 급변 앞뒤로 볼 시간 폭(시간). history가 주는 windowHours와 같게 쓴다 */
  windowHours?: number;
  windowLabel?: string;
}): LeadTimeline {
  const en = input.lang === "en";
  const { inflection } = input;
  if (!inflection) return { rows: [], leadMinutes: null, hasLead: false };

  const moveAt = inflection.t * 1000;
  const span = (input.windowHours ?? 6) * 3_600_000;
  const from = moveAt - span;
  const to = moveAt + span;

  type Candidate = { kind: "signal" | "confirm"; ms: number; precision: "minute" | "date"; label: string; detail: string };
  const candidates: Candidate[] = [];

  for (const item of input.items) {
    const ms = Date.parse(item.at);
    if (!Number.isFinite(ms) || ms < from || ms > to) continue;
    const title = item.titleKo?.trim() || item.title;
    candidates.push({
      kind: ms <= moveAt ? "signal" : "confirm",
      ms,
      precision: item.timePrecision,
      label: title,
      detail: `${sourceName(item)}${item.timePrecision === "date" ? (en ? " · date only" : " · 발행일까지만") : ""}`,
    });
  }
  for (const trade of input.whales) {
    const ms = Date.parse(trade.at);
    if (!Number.isFinite(ms) || ms < from || ms > to) continue;
    candidates.push({
      kind: ms <= moveAt ? "signal" : "confirm",
      ms,
      precision: "minute",
      label: en
        ? `Whale ${trade.side.toUpperCase()} ${trade.outcome} · $${Math.round(trade.usd).toLocaleString("en-US")}`
        : `큰손 ${trade.side === "buy" ? "매수" : "매도"} ${trade.outcome} · $${Math.round(trade.usd).toLocaleString("ko-KR")}`,
      detail: trade.alias ?? `${trade.wallet.slice(0, 6)}…${trade.wallet.slice(-4)}`,
    });
  }

  // 선행은 «급변 직전에 가장 가까운 하나», 확인은 «급변 직후 가장 이른 하나».
  // 날짜만 확인된 공식문서는 시각을 지어내지 않는다 — 선행 판정에도 쓰지 않는다.
  const leads = candidates
    .filter((c) => c.kind === "signal" && c.precision === "minute")
    .sort((a, b) => b.ms - a.ms);
  const confirms = candidates.filter((c) => c.kind === "confirm").sort((a, b) => a.ms - b.ms);
  const lead = leads[0] ?? null;
  const confirm = confirms[0] ?? null;

  const rows: LeadTimelineRow[] = [];
  if (lead) {
    rows.push({
      kind: "signal",
      at: new Date(lead.ms).toISOString(),
      precision: "minute",
      label: en ? "Signal ahead of the move" : "급변 전 선행 신호",
      detail: lead.label,
    });
  }
  rows.push({
    kind: "move",
    at: isoOf(inflection.t),
    precision: "minute",
    label: en
      ? `Probability ${inflection.direction === "up" ? "jumped" : "fell"} ${Math.abs(inflection.delta * 100).toFixed(1)}%p`
      : `확률 ${inflection.direction === "up" ? "급등" : "급락"} ${Math.abs(inflection.delta * 100).toFixed(1)}%p`,
    detail: `${(inflection.from * 100).toFixed(1)}% → ${(inflection.to * 100).toFixed(1)}%${input.windowLabel ? ` · ${input.windowLabel}` : ""}`,
  });
  if (confirm) {
    rows.push({
      kind: "confirm",
      at: new Date(confirm.ms).toISOString(),
      precision: confirm.precision,
      label: en ? "Coverage after the move" : "급변 뒤 확인된 보도",
      detail: confirm.label,
    });
  }

  const leadMinutes = lead ? Math.max(0, Math.round((moveAt - lead.ms) / 60_000)) : null;
  return { rows, leadMinutes, hasLead: lead != null };
}
