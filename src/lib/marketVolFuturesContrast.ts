/**
 * 옵션 변동성(^OVX·^GVZ·^VIX) ↔ 선물(CL=F·BZ=F·GC=F·ES=F·NQ=F) 괴리와
 * 물리 신호(위성 열점·해상 경보·전력/BGP 이상) 동반 여부를 나란히 놓는 순수 판정 모듈.
 *
 * 지키는 것
 *  - 매수·매도·추천·방향 예측 문구를 만들지 않는다. 임계치를 넘었는지와 실제 등락률만 적는다.
 *  - Yahoo Finance 무료 시세는 전일 대비 등락률이며 지연될 수 있다. 기준일(asOf)과
 *    미국 정규장 휴장 상태를 함께 돌려준다. 값이 묵었으면(stale) 등락률을 0으로 꾸미지 않고 미확인으로 둔다.
 *  - 물리 신호는 세 묶음(위성 열점·해상 경보·전력/BGP 이상)에서 「관측·관측 없음·미확인」을 가른다.
 *    응답을 못 받은 센서는 0건이 아니라 미확인이다.
 *  - 동시 관측은 인과가 아니다. 문장은 사실을 나란히 놓기만 한다.
 *
 * 순수 함수만 둔다(React·네트워크 없음). 화면은
 * `src/components/globe/markets/VolFuturesContrastPanel.tsx`, 훅은 `src/hooks/useVolFuturesContrast.ts`다.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";
import { quoteStatusOf, type QuoteStatus } from "@/lib/quoteStatus";

/* ── 임계치 (사람이 정한 시작값) ───────────────────────────── */

/** 변동성 지수가 이 값(%) 이상 오르면 「급등」으로 센다 */
export const VOL_SURGE_PCT = 5;
/** 변동성 지수가 이 값(%) 이하로 내리면 「하락」으로 센다 */
export const VOL_EASE_PCT = -5;
/** 선물 등락률의 절댓값이 이 값(%) 이상이면 「반응」으로 센다 */
export const FUTURES_MOVE_PCT = 1;
/** 해상 경보(UKMTO)를 셀 때 보는 최근 시간 */
export const PHYSICAL_MARITIME_WINDOW_HOURS = 48;
/** 물리 신호 묶음 수 — 화면의 「n/3」와 같은 값 */
export const PHYSICAL_GROUP_COUNT = 3;

/* ── 축 정의 ───────────────────────────────────────────────── */

export type VolFuturesAxisId = "oil" | "gold" | "index";

export type VolFuturesAxisDef = {
  id: VolFuturesAxisId;
  /** 변동성 지수 — Yahoo 심볼 */
  volSymbol: string;
  /** 대조할 선물 — Yahoo 심볼 */
  futuresSymbols: readonly string[];
  labelKo: string;
  labelEn: string;
};

export const VOL_FUTURES_AXES: readonly VolFuturesAxisDef[] = [
  { id: "oil", volSymbol: "^OVX", futuresSymbols: ["CL=F", "BZ=F"], labelKo: "원유", labelEn: "Crude oil" },
  { id: "gold", volSymbol: "^GVZ", futuresSymbols: ["GC=F"], labelKo: "금", labelEn: "Gold" },
  { id: "index", volSymbol: "^VIX", futuresSymbols: ["ES=F", "NQ=F"], labelKo: "지수", labelEn: "Equities" },
];

export function volFuturesAxisLabel(id: VolFuturesAxisId, lang: LabelLanguage): string {
  const def = VOL_FUTURES_AXES.find((axis) => axis.id === id);
  if (!def) return id;
  return lang === "en" ? def.labelEn : def.labelKo;
}

/* ── 축 판정 ───────────────────────────────────────────────── */

export type VolFuturesState =
  | "vol-leads"
  | "both-move"
  | "futures-move"
  | "both-calm"
  | "vol-eases"
  | "unknown";

export type VolFuturesUnknownReason =
  | "vol-missing"
  | "vol-stale"
  | "futures-missing"
  | "futures-stale";

export type VolFuturesQuote = {
  symbol: string;
  /** 전일 대비 등락률(%). 값이 없거나 묵었으면 null */
  changePercent: number | null;
  asOf: string | null;
  stale: boolean;
  /** 등락률을 읽지 못했나(시세 없음 또는 묵은 값) */
  missing: boolean;
  /** 장 상태(실시간·15분 지연·휴장 …). 항목에 메타가 없으면 null */
  status: QuoteStatus | null;
};

export type VolFuturesAxisEvaluation = {
  axis: VolFuturesAxisDef;
  vol: VolFuturesQuote;
  futures: VolFuturesQuote[];
  /** 사용 가능한 선물 등락률의 평균 — 없으면 null */
  futuresAvgChangePercent: number | null;
  /** 사용 가능한 선물의 |등락률| 최댓값 — 없으면 null */
  futuresMaxAbsChangePercent: number | null;
  /** 변동성 등락률 − 선물 평균 (퍼센트포인트). 둘 중 하나라도 없으면 null */
  divergencePp: number | null;
  state: VolFuturesState;
  unknownReason: VolFuturesUnknownReason | null;
  /** 이 축에서 읽은 값들의 가장 늦은 기준일 YYYY-MM-DD */
  asOf: string | null;
};

const STATE_PRIORITY: Record<VolFuturesState, number> = {
  "vol-leads": 0,
  "both-move": 1,
  "futures-move": 2,
  "vol-eases": 3,
  "both-calm": 4,
  unknown: 5,
};

export function volFuturesStatePriority(state: VolFuturesState): number {
  return STATE_PRIORITY[state];
}

export function volFuturesStateLabel(state: VolFuturesState, lang: LabelLanguage): string {
  const en = lang === "en";
  switch (state) {
    case "vol-leads":
      return en ? "Options volatility leads · futures flat" : "옵션 변동성 선행 · 선물 보합";
    case "both-move":
      return en ? "Volatility and futures both move" : "변동성·선물 동반 반응";
    case "futures-move":
      return en ? "Futures move · no volatility spike" : "선물 반응 · 변동성 급등 없음";
    case "vol-eases":
      return en ? "Options volatility eases · futures flat" : "옵션 변동성 하락 · 선물 보합";
    case "both-calm":
      return en ? "Both flat" : "둘 다 보합";
    default:
      return en ? "No data · unconfirmed" : "자료 없음 · 미확인";
  }
}

export function volFuturesUnknownReasonLabel(reason: VolFuturesUnknownReason, lang: LabelLanguage): string {
  const en = lang === "en";
  switch (reason) {
    case "vol-stale":
      return en ? "Volatility index quote is stale" : "변동성 지수 값이 묵음";
    case "vol-missing":
      return en ? "No volatility index quote" : "변동성 지수 시세 없음";
    case "futures-stale":
      return en ? "Futures quote is stale" : "선물 값이 묵음";
    default:
      return en ? "No futures quote" : "선물 시세 없음";
  }
}

function round1(value: number): number {
  // 0에서 먼 쪽으로 반올림한다 — -0.45 → -0.5 (Math.round는 -0.4로 간다)
  return (Math.sign(value) * Math.round(Math.abs(value) * 10 + 1e-9)) / 10;
}

function toQuote(symbol: string, bySymbol: ReadonlyMap<string, StockTickerItem>): VolFuturesQuote {
  const item = bySymbol.get(symbol);
  const stale = Boolean(item?.stale);
  const readable = Boolean(
    item && !stale && typeof item.changePercent === "number" && Number.isFinite(item.changePercent),
  );
  return {
    symbol,
    changePercent: readable ? (item!.changePercent as number) : null,
    asOf: item?.asOf ?? null,
    stale,
    missing: !readable,
    status: item
      ? quoteStatusOf({
          symbol,
          quoteSource: item.quoteSource,
          marketState: item.marketState,
          exchangeDataDelayedBy: item.exchangeDataDelayedBy,
          quoteTime: item.quoteTime,
        })
      : null,
  };
}

function validAsOf(values: Array<string | null | undefined>): string | null {
  let best: string | null = null;
  for (const raw of values) {
    if (!raw) continue;
    const day = raw.trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    if (!best || day > best) best = day;
  }
  return best;
}

export function evaluateVolFuturesAxis(
  axis: VolFuturesAxisDef,
  tickers: readonly StockTickerItem[],
): VolFuturesAxisEvaluation {
  const bySymbol = new Map(tickers.map((item) => [item.symbol, item]));
  const vol = toQuote(axis.volSymbol, bySymbol);
  const futures = axis.futuresSymbols.map((symbol) => toQuote(symbol, bySymbol));
  const usableFutures = futures.filter((quote) => quote.changePercent != null);
  const asOf = validAsOf([vol.asOf, ...futures.map((quote) => quote.asOf)]);

  const base = {
    axis,
    vol,
    futures,
    asOf,
  };

  if (vol.changePercent == null) {
    return {
      ...base,
      futuresAvgChangePercent: null,
      futuresMaxAbsChangePercent: null,
      divergencePp: null,
      state: "unknown",
      unknownReason: vol.stale ? "vol-stale" : "vol-missing",
    };
  }
  if (usableFutures.length === 0) {
    return {
      ...base,
      futuresAvgChangePercent: null,
      futuresMaxAbsChangePercent: null,
      divergencePp: null,
      state: "unknown",
      unknownReason: futures.some((quote) => quote.stale) ? "futures-stale" : "futures-missing",
    };
  }

  const changes = usableFutures.map((quote) => quote.changePercent as number);
  const avg = changes.reduce((sum, value) => sum + value, 0) / changes.length;
  const maxAbs = Math.max(...changes.map((value) => Math.abs(value)));
  const volChange = vol.changePercent;
  const surged = volChange >= VOL_SURGE_PCT;
  const eased = volChange <= VOL_EASE_PCT;
  const futuresMoved = maxAbs >= FUTURES_MOVE_PCT;

  let state: VolFuturesState;
  if (surged) state = futuresMoved ? "both-move" : "vol-leads";
  else if (eased) state = futuresMoved ? "futures-move" : "vol-eases";
  else state = futuresMoved ? "futures-move" : "both-calm";

  return {
    ...base,
    futuresAvgChangePercent: round1(avg),
    futuresMaxAbsChangePercent: round1(maxAbs),
    divergencePp: round1(volChange - avg),
    state,
    unknownReason: null,
  };
}

/* ── 미국 정규장 상태 ──────────────────────────────────────── */

export type UsMarketSessionState = "open" | "closed-weekend" | "closed-off-hours" | "unknown";

function nyParts(atMs: number): { weekday: string; minutes: number } | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(atMs));
    const weekday = parts.find((part) => part.type === "weekday")?.value ?? "";
    const hour = Number(parts.find((part) => part.type === "hour")?.value ?? NaN);
    const minute = Number(parts.find((part) => part.type === "minute")?.value ?? NaN);
    if (!weekday || !Number.isFinite(hour) || !Number.isFinite(minute)) return null;
    return { weekday, minutes: hour * 60 + minute };
  } catch {
    return null;
  }
}

/** 미국 동부 기준 정규장(09:30–16:00) 개장 여부. 주말이면 주말 휴장으로 적는다. */
export function usMarketSession(nowMs: number): UsMarketSessionState {
  if (!Number.isFinite(nowMs)) return "unknown";
  const parts = nyParts(nowMs);
  if (!parts) return "unknown";
  if (parts.weekday === "Sat" || parts.weekday === "Sun") return "closed-weekend";
  if (parts.minutes >= 9 * 60 + 30 && parts.minutes < 16 * 60) return "open";
  return "closed-off-hours";
}

export function usMarketSessionLabel(state: UsMarketSessionState, lang: LabelLanguage): string {
  const en = lang === "en";
  switch (state) {
    case "open":
      return en ? "US cash session hours (09:30–16:00 ET)" : "미국 정규장 시간대(09:30–16:00 ET)";
    case "closed-weekend":
      return en ? "US cash session closed · weekend" : "미국 정규장 주말 휴장";
    case "closed-off-hours":
      return en ? "US cash session closed · off-hours" : "미국 정규장 시간 밖";
    default:
      return en ? "Market session unconfirmed" : "시장 상태 미확인";
  }
}

/* ── 물리 신호 동반 여부 ───────────────────────────────────── */

export type PhysicalSignalSourceId = "firms" | "ukmto" | "navarea" | "powerGrid" | "bgp";
export type PhysicalSignalGroupId = "fires" | "maritime" | "powerBgp";
export type PhysicalSignalState = "observed" | "clear" | "unavailable";

export type PhysicalSignalSource = {
  id: PhysicalSignalSourceId;
  state: PhysicalSignalState;
  count: number;
};

export type PhysicalSignalGroup = {
  id: PhysicalSignalGroupId;
  state: PhysicalSignalState;
  count: number;
  /** 이 묶음에서 응답을 못 받은 센서 수 */
  unavailableSources: number;
  sources: PhysicalSignalSource[];
};

export type PhysicalSignalPresence = {
  groups: PhysicalSignalGroup[];
  observedGroups: number;
  clearGroups: number;
  unavailableGroups: number;
  /** 관측된 묶음의 항목 수 합 */
  observedItems: number;
  totalGroups: number;
};

/** 응답 원문에서 이 판정에 쓰는 필드만 구조적으로 받는다 */
export type FirmsFiresPayloadLike = {
  fires?: unknown[];
  waiting?: boolean;
  stub?: boolean;
  error?: string;
};

export type UkmtoPayloadLike = {
  incidents?: Array<{ utcDateOfIncident?: string | null; utcDateCreated?: string | null }>;
  error?: string;
};

export type NavareaPayloadLike = {
  features?: unknown[];
  dataAsOf?: string | null;
  error?: string;
};

export type PowerGridPayloadLike = {
  ok?: boolean;
  markets?: Array<{ alerts?: string[] }>;
};

export type BgpRoutingPayloadLike = {
  ok?: boolean;
  alertCount?: number;
  countries?: Array<{ alerts?: string[] }>;
};

export type PhysicalSignalPayloads = {
  firms: FirmsFiresPayloadLike | null;
  ukmto: UkmtoPayloadLike | null;
  navarea: NavareaPayloadLike | null;
  powerGrid: PowerGridPayloadLike | null;
  bgp: BgpRoutingPayloadLike | null;
};

export function emptyPhysicalSignalPayloads(): PhysicalSignalPayloads {
  return { firms: null, ukmto: null, navarea: null, powerGrid: null, bgp: null };
}

export function physicalGroupLabel(id: PhysicalSignalGroupId, lang: LabelLanguage): string {
  const en = lang === "en";
  switch (id) {
    case "fires":
      return en ? "Satellite heat spots" : "위성 열점";
    case "maritime":
      return en ? "Maritime alerts" : "해상 경보";
    default:
      return en ? "Power / BGP anomalies" : "전력·BGP 이상";
  }
}

export function physicalSourceLabel(id: PhysicalSignalSourceId, lang: LabelLanguage): string {
  const en = lang === "en";
  switch (id) {
    case "firms":
      return "NASA FIRMS";
    case "ukmto":
      return "UKMTO";
    case "navarea":
      return "NAVAREA";
    case "powerGrid":
      return en ? "Power auction prices" : "전력 도매가";
    default:
      return en ? "BGP routing" : "BGP 라우팅";
  }
}

export function physicalStateLabel(state: PhysicalSignalState, lang: LabelLanguage): string {
  const en = lang === "en";
  if (state === "observed") return en ? "Observed" : "관측";
  if (state === "clear") return en ? "None observed" : "관측 없음";
  return en ? "Unconfirmed" : "미확인";
}

const HOUR_MS = 3_600_000;

function parseIncidentMs(incident: { utcDateOfIncident?: string | null; utcDateCreated?: string | null }): number | null {
  const raw = incident.utcDateOfIncident?.trim() || incident.utcDateCreated?.trim() || "";
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function source(id: PhysicalSignalSourceId, state: PhysicalSignalState, count = 0): PhysicalSignalSource {
  return { id, state, count: state === "observed" ? count : 0 };
}

function isRecentIncident(
  incident: { utcDateOfIncident?: string | null; utcDateCreated?: string | null },
  nowMs: number,
): boolean {
  const ms = parseIncidentMs(incident);
  if (ms == null) return false;
  const windowMs = PHYSICAL_MARITIME_WINDOW_HOURS * HOUR_MS;
  // 날짜만 적힌 값(YYYY-MM-DD)은 UTC 0시로 읽히므로 하루 앞선 값까지 받아 준다
  return ms >= nowMs - windowMs && ms <= nowMs + 24 * HOUR_MS;
}

function readFirms(payload: FirmsFiresPayloadLike | null): PhysicalSignalSource {
  if (!payload || payload.error || payload.waiting || payload.stub || !Array.isArray(payload.fires)) {
    return source("firms", "unavailable");
  }
  const count = payload.fires.length;
  return count > 0 ? source("firms", "observed", count) : source("firms", "clear");
}

function readUkmto(payload: UkmtoPayloadLike | null, nowMs: number): PhysicalSignalSource {
  if (!payload || payload.error || !Array.isArray(payload.incidents)) {
    return source("ukmto", "unavailable");
  }
  const count = payload.incidents.filter((incident) => isRecentIncident(incident, nowMs)).length;
  return count > 0 ? source("ukmto", "observed", count) : source("ukmto", "clear");
}

function readNavarea(payload: NavareaPayloadLike | null): PhysicalSignalSource {
  // 실패 폴백 응답에는 dataAsOf 키가 없다 — 빈 목록과 「못 받음」을 가른다
  if (
    !payload ||
    payload.error ||
    !Array.isArray(payload.features) ||
    !Object.prototype.hasOwnProperty.call(payload, "dataAsOf")
  ) {
    return source("navarea", "unavailable");
  }
  const count = payload.features.length;
  return count > 0 ? source("navarea", "observed", count) : source("navarea", "clear");
}

function readPowerGrid(payload: PowerGridPayloadLike | null): PhysicalSignalSource {
  if (!payload || payload.ok !== true || !Array.isArray(payload.markets)) {
    return source("powerGrid", "unavailable");
  }
  let count = 0;
  for (const market of payload.markets) {
    if (Array.isArray(market?.alerts)) count += market.alerts.length;
  }
  return count > 0 ? source("powerGrid", "observed", count) : source("powerGrid", "clear");
}

function readBgp(payload: BgpRoutingPayloadLike | null): PhysicalSignalSource {
  if (!payload || payload.ok !== true) return source("bgp", "unavailable");
  let count: number | null = null;
  if (typeof payload.alertCount === "number" && Number.isFinite(payload.alertCount)) {
    count = payload.alertCount;
  } else if (Array.isArray(payload.countries)) {
    count = payload.countries.reduce(
      (sum, country) => sum + (Array.isArray(country?.alerts) ? country.alerts.length : 0),
      0,
    );
  }
  if (count == null) return source("bgp", "unavailable");
  return count > 0 ? source("bgp", "observed", count) : source("bgp", "clear");
}

function makeGroup(id: PhysicalSignalGroupId, sources: PhysicalSignalSource[]): PhysicalSignalGroup {
  const available = sources.filter((item) => item.state !== "unavailable");
  const unavailableSources = sources.length - available.length;
  if (available.length === 0) {
    return { id, state: "unavailable", count: 0, unavailableSources, sources };
  }
  const count = available.reduce((sum, item) => sum + item.count, 0);
  return {
    id,
    state: count > 0 ? "observed" : "clear",
    count,
    unavailableSources,
    sources,
  };
}

/** 응답 묶음에서 세 물리 신호 묶음의 「관측·관측 없음·미확인」과 항목 수를 센다. */
export function buildPhysicalSignalPresence(
  payloads: PhysicalSignalPayloads,
  nowMs: number,
): PhysicalSignalPresence {
  const firms = readFirms(payloads.firms);
  const ukmto = readUkmto(payloads.ukmto, nowMs);
  const navarea = readNavarea(payloads.navarea);
  const powerGrid = readPowerGrid(payloads.powerGrid);
  const bgp = readBgp(payloads.bgp);

  const groups = [
    makeGroup("fires", [firms]),
    makeGroup("maritime", [ukmto, navarea]),
    makeGroup("powerBgp", [powerGrid, bgp]),
  ];

  const observedGroups = groups.filter((group) => group.state === "observed").length;
  const clearGroups = groups.filter((group) => group.state === "clear").length;
  const unavailableGroups = groups.filter((group) => group.state === "unavailable").length;
  const observedItems = groups
    .filter((group) => group.state === "observed")
    .reduce((sum, group) => sum + group.count, 0);

  return {
    groups,
    observedGroups,
    clearGroups,
    unavailableGroups,
    observedItems,
    totalGroups: groups.length,
  };
}

export function emptyPhysicalSignalPresence(): PhysicalSignalPresence {
  return buildPhysicalSignalPresence(emptyPhysicalSignalPayloads(), 0);
}

/* ── 전체 모델 ─────────────────────────────────────────────── */

export type VolFuturesContrast = {
  axes: VolFuturesAxisEvaluation[];
  /** 모든 축에서 읽은 값들의 가장 늦은 기준일 YYYY-MM-DD */
  asOf: string | null;
  /** 미국 정규장 상태 */
  session: UsMarketSessionState;
  physical: PhysicalSignalPresence;
  /** 판정 기준 시각(epoch ms) */
  evaluatedAt: number;
};

export function buildVolFuturesContrast(
  tickers: readonly StockTickerItem[],
  args: { now: number; physical?: PhysicalSignalPresence | null },
): VolFuturesContrast {
  const now = Number.isFinite(args.now) ? args.now : Date.now();
  const axes = VOL_FUTURES_AXES.map((axis) => evaluateVolFuturesAxis(axis, tickers));
  return {
    axes,
    asOf: validAsOf(axes.map((axis) => axis.asOf)),
    session: usMarketSession(now),
    physical: args.physical ?? emptyPhysicalSignalPresence(),
    evaluatedAt: now,
  };
}

/* ── 대조 요약 ─────────────────────────────────────────────── */

export type ContrastVerdict =
  | "co-observed"
  | "market-only"
  | "physical-only"
  | "quiet"
  | "unconfirmed";

export type VolFuturesContrastSummary = {
  leadingAxes: VolFuturesAxisId[];
  coMoveAxes: VolFuturesAxisId[];
  futuresMoveAxes: VolFuturesAxisId[];
  easedAxes: VolFuturesAxisId[];
  calmAxes: VolFuturesAxisId[];
  unknownAxes: VolFuturesAxisId[];
  /** 시장 쪽에서 임계치를 넘은 축이 있나 */
  marketReacted: boolean;
  physicalObserved: number;
  physicalClear: number;
  physicalUnavailable: number;
  physicalObservedItems: number;
  verdict: ContrastVerdict;
};

export function summarizeVolFuturesContrast(model: VolFuturesContrast): VolFuturesContrastSummary {
  const ids = (state: VolFuturesState) =>
    model.axes.filter((axis) => axis.state === state).map((axis) => axis.axis.id);
  const leadingAxes = ids("vol-leads");
  const coMoveAxes = ids("both-move");
  const futuresMoveAxes = ids("futures-move");
  const easedAxes = ids("vol-eases");
  const calmAxes = ids("both-calm");
  const unknownAxes = ids("unknown");
  const marketReacted = leadingAxes.length + coMoveAxes.length + futuresMoveAxes.length > 0;
  const physical = model.physical;

  let verdict: ContrastVerdict;
  if (physical.observedGroups > 0) {
    verdict = marketReacted ? "co-observed" : "physical-only";
  } else if (physical.unavailableGroups > 0) {
    verdict = "unconfirmed";
  } else {
    verdict = marketReacted ? "market-only" : "quiet";
  }

  return {
    leadingAxes,
    coMoveAxes,
    futuresMoveAxes,
    easedAxes,
    calmAxes,
    unknownAxes,
    marketReacted,
    physicalObserved: physical.observedGroups,
    physicalClear: physical.clearGroups,
    physicalUnavailable: physical.unavailableGroups,
    physicalObservedItems: physical.observedItems,
    verdict,
  };
}

export function contrastVerdictLabel(verdict: ContrastVerdict, lang: LabelLanguage): string {
  const en = lang === "en";
  switch (verdict) {
    case "co-observed":
      return en ? "Market move + physical signal observed" : "시장 반응 + 물리 신호 관측";
    case "market-only":
      return en ? "Market only · no physical signal observed" : "시장만 반응 · 물리 신호 관측 없음";
    case "physical-only":
      return en ? "Physical signal only · no market reaction" : "물리 신호만 관측 · 시장 반응 없음";
    case "quiet":
      return en ? "Market and physical signals both quiet" : "시장·물리 신호 모두 잠잠";
    default:
      return en ? "Comparison unconfirmed · data missing" : "대조 미확인 · 자료 부족";
  }
}

function joinAxisNames(ids: VolFuturesAxisId[], lang: LabelLanguage): string {
  return ids.map((id) => volFuturesAxisLabel(id, lang)).join(lang === "en" ? ", " : "·");
}

/**
 * 한 줄 대조 문장 — 시장 쪽 상태와 물리 신호 관측 수를 나란히 적는다.
 * 인과를 말하지 않는다. 「옵션 변동성 선행 · 선물 보합(원유) · 물리 신호 1/3항목 관측(5건)」 꼴.
 */
export function volFuturesContrastHeadline(model: VolFuturesContrast, lang: LabelLanguage): string {
  const en = lang === "en";
  const summary = summarizeVolFuturesContrast(model);
  const parts: string[] = [];

  if (summary.leadingAxes.length > 0) {
    parts.push(
      en
        ? `Options volatility leads · futures flat (${joinAxisNames(summary.leadingAxes, lang)})`
        : `옵션 변동성 선행 · 선물 보합(${joinAxisNames(summary.leadingAxes, lang)})`,
    );
  }
  if (summary.coMoveAxes.length > 0) {
    parts.push(
      en
        ? `Volatility and futures both move (${joinAxisNames(summary.coMoveAxes, lang)})`
        : `변동성·선물 동반 반응(${joinAxisNames(summary.coMoveAxes, lang)})`,
    );
  }
  if (summary.futuresMoveAxes.length > 0) {
    parts.push(
      en
        ? `Futures move · no volatility spike (${joinAxisNames(summary.futuresMoveAxes, lang)})`
        : `선물 반응 · 변동성 급등 없음(${joinAxisNames(summary.futuresMoveAxes, lang)})`,
    );
  }
  if (parts.length === 0) {
    if (summary.easedAxes.length > 0) {
      parts.push(
        en
          ? `Options volatility eases · futures flat (${joinAxisNames(summary.easedAxes, lang)})`
          : `옵션 변동성 하락 · 선물 보합(${joinAxisNames(summary.easedAxes, lang)})`,
      );
    }
    if (summary.calmAxes.length > 0) {
      parts.push(
        en
          ? `Both flat (${joinAxisNames(summary.calmAxes, lang)})`
          : `둘 다 보합(${joinAxisNames(summary.calmAxes, lang)})`,
      );
    }
  }
  if (parts.length === 0) {
    parts.push(en ? "Not enough data to classify" : "판정 자료 부족");
  }

  const physical = model.physical;
  if (physical.observedGroups > 0) {
    parts.push(
      en
        ? `physical signals observed in ${physical.observedGroups}/${physical.totalGroups} groups (${physical.observedItems})`
        : `물리 신호 ${physical.observedGroups}/${physical.totalGroups}항목 관측(${physical.observedItems}건)`,
    );
  } else if (physical.unavailableGroups >= physical.totalGroups) {
    parts.push(en ? "physical signals unconfirmed" : "물리 신호 미확인");
  } else if (physical.unavailableGroups > 0) {
    parts.push(
      en
        ? "no physical signal observed (some feeds unconfirmed)"
        : "물리 신호 관측 없음(일부 미확인)",
    );
  } else {
    parts.push(en ? "no physical signal observed" : "물리 신호 관측 없음");
  }

  return parts.join(" · ");
}

/** 판정 기준 문장 — 임계치가 사람이 정한 시작값임을 밝힌다. */
export function volFuturesThresholdNote(lang: LabelLanguage): string {
  return lang === "en"
    ? `Volatility index +${VOL_SURGE_PCT}% or more counts as a spike and a futures move of ±${FUTURES_MOVE_PCT}% or more counts as a reaction. The thresholds are human-set starting values, not predictions.`
    : `변동성 지수 +${VOL_SURGE_PCT}% 이상을 급등, 선물 등락 ±${FUTURES_MOVE_PCT}% 이상을 반응으로 셉니다. 기준값은 사람이 정한 시작값이며 예측이 아닙니다.`;
}
