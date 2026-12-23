import { esc } from "../emailLinkCard";
import { a } from "../emailTheme";
import { formatProbabilityPercent } from "../polymarket/format";
import { whaleMoney } from "../polymarket/spikeTrigger";
import type { PolymarketMarket, PolymarketWhalesPayload } from "../polymarket/types";
import { announcementDayMs, ANNOUNCEMENT_CALENDAR } from "../announcementCalendar";
import { MAJOR_SCHEDULES } from "../../data/majorSchedules";
import { scheduleSection, type MailMetric } from "../emailLayout";
import {
  buildLeadLagSignals,
  deltaPpLabel,
  evaluateLeadLagForMarkets,
  type LeadLagSignal,
} from "../marketLeadLag";
import {
  buildTraderIntel,
  EMPTY_TRADER_RAW,
  type TraderAnomaly,
  type TraderDispatch,
  type TraderIntel,
  type TraderIntelRaw,
  type TraderMover,
} from "./traderBrief";

/**
 * 개장 전 트레이더 노트 — 아침 한 통의 맨 앞에 붙는 **5초 스캔 트레이더 터미널 메일**(2026-12-20).
 *
 * 기존 장문 브리핑 앞에 별도 양피지처럼 얹히던 트레이더 브리핑을, 맨 위 요약 표부터 읽히는
 * 한 장짜리 터미널 노트로 바꾼다. 새 유료 API는 쓰지 않는다 — 이미 아침 메일에 쓰던 무료 읽기
 * 응답(폴리마켓·칼시·해협 통과량·EU 가스·전력·매크로 데스크·국채 입찰·공식 원문)과
 * 공개 시세(`/api/stock-tickers`)만으로 만든다.
 *
 * 읽는 순서
 *  00 · 5-SECOND READ      시차 괴리 Top 3 · 어젯밤 고래 베팅 · 구조적 노출 자산(원유·가스·반도체/TSMC·방산·환율)
 *  00b · 1-LINE CROSS-CHECK 물리 신호(해협·가스·전력·공문) ↔ 예측시장 1줄 + 앱 마켓 딥링크 (직접 인과 미확인)
 *  01 · 24시간 급변       확률이 가장 크게 움직인 3건과 이유 한 줄
 *  02 · 선행 물리·매크로   해협 통과량·EU 가스·전력 도매가·순유동성·MOVE·국채 입찰
 *  03 · 1차 공식 원문 A4   원문 링크는 요금제와 관계없이 모두에게 열려 있다
 *  리스크 캘린더          오늘 일정(+Signal 이상: 앞으로 7일, 월요일 주간판은 지난주 시차 괴리 Top 3)
 *  AI 교차검증 1줄        플랜·언어별 공용 캐시로 하루 한 번만 생성(Pro 이상)
 *  심층 보고서            논문형 6단 보고서 요약·전문/PDF 링크
 *  내 데스크(Desk)        찍어둔 자산·거점 신호 + 협상 타결·제재 완화 시 반대 방향 시나리오
 *
 * 지키는 것
 *  - 숫자는 받은 값만 쓴다. 못 받은 칸은 「받지 못함」, 받았는데 비었으면 「없음」으로 가른다.
 *  - 어느 신호가 가격을 움직였다고 단정하지 않는다 — 「직접 인과 미확인」을 문장마다 둔다.
 *  - 플랜은 어느 절을 싣는지만 정한다. 가격·결제 문구는 메일에 쓰지 않는다.
 * 순수 함수만 둔다(워커·테스트 공용).
 */

export type TraderMailPlan = "free" | "signal" | "pro" | "desk";
export const TRADER_MAIL_PLANS: readonly TraderMailPlan[] = ["free", "signal", "pro", "desk"];

/** 저장된 값 → 플랜. 모르는 값이나 빈 값은 free 로 둔다 */
export function normalizeTraderMailPlan(raw: unknown): TraderMailPlan {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return (TRADER_MAIL_PLANS as readonly string[]).includes(value) ? (value as TraderMailPlan) : "free";
}

/** plan 이 required 이상인가 — free < signal < pro < desk */
export function traderPlanAtLeast(plan: TraderMailPlan, required: TraderMailPlan): boolean {
  return TRADER_MAIL_PLANS.indexOf(plan) >= TRADER_MAIL_PLANS.indexOf(required);
}

/** 찍어둔 자산·거점 문자열 → 토큰 목록(쉼표·공백 구분, 중복 제거) */
export function parseWatchlist(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,\s]+/) : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const token = String(item ?? "").trim().slice(0, 40);
    if (!token) continue;
    const key = token.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(token);
  }
  return out.slice(0, 20);
}

export type TerminalSectionState = "ok" | "empty" | "unavailable";

export type LeadLagRow = {
  marketId: string;
  question: string;
  probability: number;
  /** 24시간 변동(%p) */
  deltaPp: number;
  state: "muted" | "priced-in";
  badge: string;
  insight: string;
  signalLabel: string;
  signalDetail: string;
  signalSource: string;
  signalKind: string;
  signalCount: number;
  /** 앱의 그 마켓 화면을 바로 여는 주소 */
  deepLink: string;
  marketUrl: string;
};

export type WhaleBetRow = {
  marketId: string;
  question: string;
  side: "buy" | "sell";
  outcome: string;
  usd: number;
  usdText: string;
  walletShort: string;
  at: string;
};

export type ExposedAssetId = "oil" | "gas" | "semis" | "defense" | "fx";

export type ExposedAssetRow = {
  id: ExposedAssetId;
  label: string;
  symbol: string;
  tickerLabel: string | null;
  price: number | null;
  changePercent: number | null;
  changeText: string | null;
};

/** 구조적으로 노출되는 자산 다섯 묶음 — 원유 · 가스 · 반도체/TSMC · 방산 · 환율 */
export const EXPOSED_ASSET_GROUPS: ReadonlyArray<{
  id: ExposedAssetId;
  symbol: string;
  ko: string;
  en: string;
}> = [
  { id: "oil", symbol: "CL=F", ko: "원유 WTI", en: "Oil (WTI)" },
  { id: "gas", symbol: "NG=F", ko: "가스", en: "Gas" },
  { id: "semis", symbol: "TSM", ko: "반도체/TSMC", en: "Semis/TSMC" },
  { id: "defense", symbol: "ITA", ko: "방산", en: "Defense" },
  { id: "fx", symbol: "KRW=X", ko: "환율", en: "FX" },
];

export type CrossCheckRow = {
  signalLabel: string;
  signalKind: string;
  marketId: string;
  question: string;
  deltaPp: number;
  deltaText: string;
  state: "muted" | "priced-in";
  deepLink: string;
};

export type CalendarRow = {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  dateLabel: string;
  daysAway: number;
  /** 분류 라벨 — 금리 결정 · 물가 · 고용 · 선거 · 의회 */
  category: string;
  title: string;
  detail: string;
  /** 관전 포인트 1문장 — 이 일정에서 무엇을 볼지 */
  watch: string;
  sourceUrl: string | null;
};

export type TraderDeepReportRef = {
  id: string;
  label: string;
  date: string;
  summary: string;
  url: string;
  /** 인쇄용(PDF 저장) 주소 */
  pdfUrl: string | null;
};

export type SensorSummary = {
  /** 위성 열점(FIRMS) 시설 반경 이상 건수 */
  thermal: number | null;
  /** 시설 반경 지진 이상 건수 */
  seismic: number | null;
  /** GPS 재밍 급증 권역 수 */
  gpsSurgeCount: number | null;
  /** 급증 권역 이름(최대 2곳) */
  gpsSurgeZones: string[];
  state: TerminalSectionState;
};

export type TraderTerminalIntel = {
  lang: "ko" | "en";
  now: number;
  publicBase: string;
  leadLag: LeadLagRow[];
  leadLagState: TerminalSectionState;
  whaleBets: WhaleBetRow[];
  whaleState: TerminalSectionState;
  assets: ExposedAssetRow[];
  assetsState: TerminalSectionState;
  crossCheck: CrossCheckRow | null;
  crossCheckState: TerminalSectionState;
  riskCalendar: { today: CalendarRow[]; week: CalendarRow[]; state: TerminalSectionState; weeklyEdition: boolean };
  reversal: string[];
  /** 물리 센서 스냅샷 — 열점(FIRMS)·시설 반경 지진·GPS 재밍 급증(1줄 근거 대조에 붙는다) */
  sensors: SensorSummary;
  /** 기존 01~03 절(급변·물리/매크로·공식 원문 A4) — 같은 빌더를 그대로 쓴다 */
  trader: TraderIntel;
};

export type TraderTerminalRaw = TraderIntelRaw & {
  /** `/api/stock-tickers` 원응답 — 없으면 null */
  stockTickers: unknown;
  /** 상위 급변 마켓의 큰손 체결 — marketId → `/api/polymarket/whales` 원응답 */
  topWhales: Record<string, unknown>;
  /** `/api/layers/energy-anomalies` 원응답 — 열점·시설 반경 지진 */
  energyAnomalies?: unknown;
  /** `/api/gps-jam` 원응답 — 재밍 급증 권역 */
  gpsJam?: unknown;
};

export const EMPTY_TRADER_TERMINAL_RAW: TraderTerminalRaw = {
  ...EMPTY_TRADER_RAW,
  stockTickers: null,
  topWhales: {},
  energyAnomalies: null,
  gpsJam: null,
};

/* ───────────────────────── 공통 ───────────────────────── */

const H = 3_600_000;
const DAY = 86_400_000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const num = (v: unknown): number | null => (isNum(v) ? v : null);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

function shortText(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}

function signedPct(value: number, digits = 1): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`;
}

/** 한국시간 날짜 키(YYYY-MM-DD) — 07:30 KST 아침 발송은 UTC로 전날이다 */
export function kstDateKey(now: number): string {
  return new Date(now + 9 * H).toISOString().slice(0, 10);
}

function kstWeekday(now: number): number {
  return new Date(now + 9 * H).getUTCDay();
}

function kstDateLabel(date: string, lang: "ko" | "en"): string {
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(ms)) return date;
  const d = new Date(ms);
  if (lang === "en") {
    const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
    return `${mon} ${d.getUTCDate()}`;
  }
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
}

/* ───────────────────────── 딥링크 ───────────────────────── */

/** 예측시장 딥링크 — 앱이 그 마켓을 연다 (`?enter=1&market=<id>`) */
export function marketDeepLink(publicBase: string, marketId: string): string {
  const base = publicBase.replace(/\/+$/, "");
  return `${base}/?enter=1&market=${encodeURIComponent(marketId)}`;
}

/** 심층 보고서 딥링크 — 앱의 심층 보고 화면을 연다. print=1 이면 인쇄용 */
export function deepReportDeepLink(publicBase: string, options: { print?: boolean } = {}): string {
  const base = publicBase.replace(/\/+$/, "");
  return `${base}/?enter=1&deep=1${options.print ? "&print=1" : ""}`;
}

/* ───────────────────────── 00 · 시차 괴리 ───────────────────────── */

function leadLagRows(
  raw: TraderIntelRaw,
  opts: { lang: "ko" | "en"; now: number; publicBase: string },
): { rows: LeadLagRow[]; state: TerminalSectionState } {
  const pm = isObj(raw.polymarket) ? (raw.polymarket as { markets?: unknown }) : null;
  const marketsRaw = pm && Array.isArray(pm.markets) ? (pm.markets as PolymarketMarket[]).filter(isObj) : null;
  if (!marketsRaw) return { rows: [], state: "unavailable" };
  const signals = buildLeadLagSignals(
    {
      portwatch: raw.portwatch,
      euGas: raw.euGas,
      powerGrid: raw.powerGrid,
      macroDesk: raw.macroDesk,
      dollarLiquidity: raw.dollarLiquidity,
      treasury: raw.treasury,
      officialRecords: raw.officialRecords,
    },
    { now: opts.now, lang: opts.lang },
  );
  const top = evaluateLeadLagForMarkets(marketsRaw, signals, opts.now, opts.lang, 3);
  const base = opts.publicBase;
  const rows: LeadLagRow[] = top.map((row) => {
    const signal: LeadLagSignal | undefined = row.signals[0];
    return {
      marketId: row.market.id,
      question: row.market.question,
      probability: row.market.probability,
      deltaPp: row.deltaPp,
      state: row.state,
      badge: row.badge,
      insight: row.insight,
      signalLabel: signal?.label ?? (opts.lang === "ko" ? "선행 신호" : "Lead signal"),
      signalDetail: signal?.detail ?? "",
      signalSource: signal?.source ?? "",
      signalKind: signal?.kind ?? "",
      signalCount: row.count,
      deepLink: marketDeepLink(base, row.market.id),
      marketUrl: row.market.url,
    };
  });
  return { rows, state: rows.length > 0 ? "ok" : "empty" };
}

/* ───────────────────────── 00 · 어젯밤 고래 베팅 ───────────────────────── */

const WHALE_WINDOW_MS = 24 * H;

function shortWallet(trade: { alias?: string | null; wallet?: string }): string {
  const alias = str(trade.alias);
  if (alias) return shortText(alias, 18);
  const wallet = str(trade.wallet);
  if (!wallet) return "—";
  return wallet.length > 12 ? `${wallet.slice(0, 6)}…${wallet.slice(-4)}` : wallet;
}

function whaleBetRows(
  raw: TraderTerminalRaw,
  opts: { lang: "ko" | "en"; now: number },
): { rows: WhaleBetRow[]; state: TerminalSectionState } {
  const pm = isObj(raw.polymarket) ? (raw.polymarket as { markets?: unknown }) : null;
  const marketsRaw = pm && Array.isArray(pm.markets) ? (pm.markets as PolymarketMarket[]).filter(isObj) : [];
  const questionById = new Map(marketsRaw.map((m) => [m.id, m.question]));

  // 상위 급변 마켓의 큰손 응답을 합친다 — 응답을 아예 못 받았으면 unavailable
  const payloads: Array<{ marketId: string; payload: PolymarketWhalesPayload }> = [];
  let attempted = 0;
  for (const [marketId, value] of Object.entries(raw.topWhales ?? {})) {
    if (value == null) continue;
    if (!isObj(value)) continue;
    const payload = value as unknown as PolymarketWhalesPayload;
    if (payload.ok !== true || !Array.isArray(payload.trades)) continue;
    attempted += 1;
    payloads.push({ marketId, payload });
  }
  if (payloads.length === 0 && attempted === 0) {
    // topWhales 가 비어 있으면 기존 evidence 응답의 whales 라도 본다
    for (const [marketId, ev] of Object.entries(raw.evidence ?? {})) {
      const w = ev && isObj(ev.whales) ? (ev.whales as unknown as PolymarketWhalesPayload) : null;
      if (!w || w.ok !== true || !Array.isArray(w.trades)) continue;
      payloads.push({ marketId, payload: w });
    }
  }
  if (payloads.length === 0) return { rows: [], state: attempted > 0 ? "empty" : "unavailable" };

  const since = opts.now - WHALE_WINDOW_MS;
  const rows: WhaleBetRow[] = [];
  for (const { marketId, payload } of payloads) {
    for (const trade of payload.trades) {
      if (!isObj(trade)) continue;
      const usd = num(trade.usd);
      if (usd === null || usd <= 0) continue;
      const at = str(trade.at);
      const ts = Date.parse(at);
      if (Number.isFinite(ts)) {
        if (ts < since || ts > opts.now + 5 * 60_000) continue;
      }
      const side = trade.side === "sell" ? "sell" : "buy";
      rows.push({
        marketId,
        question: questionById.get(marketId) ?? (opts.lang === "ko" ? "시장" : "Market"),
        side,
        outcome: str(trade.outcome) || "Yes",
        usd,
        usdText: whaleMoney(usd, opts.lang === "en"),
        walletShort: shortWallet(trade as { alias?: string | null; wallet?: string }),
        at,
      });
    }
  }
  rows.sort((x, y) => y.usd - x.usd);
  const seen = new Set<string>();
  const top: WhaleBetRow[] = [];
  for (const row of rows) {
    const key = `${row.marketId}:${row.side}:${row.outcome}:${row.walletShort}:${row.usd}`;
    if (seen.has(key)) continue;
    seen.add(key);
    top.push(row);
    if (top.length >= 3) break;
  }
  return { rows: top, state: top.length > 0 ? "ok" : "empty" };
}

/* ───────────────────────── 00 · 구조적 노출 자산 ───────────────────────── */

type TickerLike = { symbol?: unknown; label?: unknown; price?: unknown; changePercent?: unknown };

function exposedAssetRows(raw: TraderTerminalRaw, lang: "ko" | "en"): { rows: ExposedAssetRow[]; state: TerminalSectionState } {
  const payload = raw.stockTickers;
  const list = isObj(payload) && Array.isArray(payload.tickers) ? (payload.tickers as TickerLike[]) : null;
  const bySymbol = new Map<string, TickerLike>();
  if (list) {
    for (const item of list) {
      if (!isObj(item)) continue;
      const symbol = str(item.symbol);
      if (symbol) bySymbol.set(symbol.toUpperCase(), item);
    }
  }
  let found = 0;
  const rows: ExposedAssetRow[] = EXPOSED_ASSET_GROUPS.map((group) => {
    const item = bySymbol.get(group.symbol.toUpperCase());
    const change = item ? num(item.changePercent) : null;
    const price = item ? num(item.price) : null;
    if (item && (change !== null || price !== null)) found += 1;
    return {
      id: group.id,
      label: lang === "ko" ? group.ko : group.en,
      symbol: group.symbol,
      tickerLabel: item ? str(item.label) || null : null,
      price,
      changePercent: change,
      changeText: change === null ? null : signedPct(change, 1),
    };
  });
  if (!list) return { rows, state: "unavailable" };
  return { rows, state: found > 0 ? "ok" : "empty" };
}

/* ───────────────────────── 물리 센서 스냅샷(열점·지진·GPS) ───────────────────────── */

function parseSensorSummary(raw: TraderTerminalRaw): SensorSummary {
  const energy = isObj(raw.energyAnomalies) ? raw.energyAnomalies : null;
  const anomalies = energy && Array.isArray(energy.anomalies) ? energy.anomalies.filter(isObj) : null;
  const gps = isObj(raw.gpsJam) ? raw.gpsJam : null;
  const surge = gps && Array.isArray(gps.surgeZones) ? gps.surgeZones.filter(isObj) : null;
  if (!anomalies && !surge) {
    return { thermal: null, seismic: null, gpsSurgeCount: null, gpsSurgeZones: [], state: "unavailable" };
  }
  let thermal = 0;
  let seismic = 0;
  if (anomalies) {
    for (const item of anomalies) {
      if (item.kind === "thermal") thermal += 1;
      else if (item.kind === "seismic") seismic += 1;
    }
  }
  const zones = surge
    ? surge
        .map((z) => str(z.nameEn) || str(z.name) || str(z.id))
        .filter(Boolean)
        .slice(0, 2)
    : [];
  const gpsSurgeCount = surge ? surge.length : null;
  const hasAny = (anomalies?.length ?? 0) > 0 || (surge?.length ?? 0) > 0;
  return {
    thermal: anomalies ? thermal : null,
    seismic: anomalies ? seismic : null,
    gpsSurgeCount,
    gpsSurgeZones: zones,
    state: hasAny ? "ok" : "empty",
  };
}

/* ───────────────────────── 리스크 캘린더 ───────────────────────── */

/** 일정 분류와 관전 포인트 1문장 — 숫자가 아니라 「무엇을 볼지」만 적는다 */
const CAL_META: Record<string, { ko: { cat: string; watch: string }; en: { cat: string; watch: string } }> = {
  fomc: {
    ko: { cat: "금리 결정", watch: "결정문과 기자회견이 다음 회의 금리 경로에 어떤 신호를 주는지" },
    en: { cat: "Rate decision", watch: "What the statement and press conference signal for the next rate move" },
  },
  cpi: {
    ko: { cat: "물가", watch: "근원 물가의 방향이 금리 경로 기대를 바꾸는지" },
    en: { cat: "Inflation", watch: "Whether core inflation shifts rate-path expectations" },
  },
  nfp: {
    ko: { cat: "고용", watch: "고용 증가와 실업률이 금리 인하 기대에 주는 신호" },
    en: { cat: "Jobs", watch: "What payrolls and unemployment signal for rate-cut expectations" },
  },
  pce: {
    ko: { cat: "물가", watch: "연준이 보는 물가 지표가 2% 목표로 향하는지" },
    en: { cat: "Inflation", watch: "Whether the Fed's preferred inflation gauge moves toward the 2% target" },
  },
  ecb: {
    ko: { cat: "금리 결정", watch: "유로 지역 금리 결정과 에너지·성장 전망에 대한 발언" },
    en: { cat: "Rate decision", watch: "The euro-area rate decision and comments on energy and growth" },
  },
  boj: {
    ko: { cat: "금리 결정", watch: "일본 금리 정상화 속도와 엔화·국채 금리 반응" },
    en: { cat: "Rate decision", watch: "The pace of BOJ normalisation and the yen/JGB yield reaction" },
  },
  opec: {
    ko: { cat: "원자재", watch: "감산·증산 합의가 유가와 해운 리스크 프리미엄에 주는 영향" },
    en: { cat: "Energy", watch: "How supply decisions affect oil and shipping risk premium" },
  },
  election: {
    ko: { cat: "선거", watch: "결과가 정권·정책 방향과 지정학 리스크를 바꾸는지" },
    en: { cat: "Election", watch: "Whether the result changes policy direction and geopolitical risk" },
  },
  congress: {
    ko: { cat: "의회", watch: "회의에서 나오는 정책·법안 신호" },
    en: { cat: "Congress", watch: "Policy and legislative signals from the session" },
  },
  parliament: {
    ko: { cat: "의회", watch: "회의에서 나오는 정책·법안 신호" },
    en: { cat: "Parliament", watch: "Policy and legislative signals from the session" },
  },
};

function calMeta(kind: string, lang: "ko" | "en"): { cat: string; watch: string } {
  const entry = CAL_META[kind];
  if (entry) return entry[lang];
  return lang === "ko"
    ? { cat: "일정", watch: "이 일정이 관련 자산과 예측시장 확률에 반영되는지" }
    : { cat: "Calendar", watch: "Whether the event shows up in related assets and prediction-market odds" };
}

/** 오늘과 앞으로 7일의 거시 발표(공식 일정)와 주요 정치 일정 — 새 API 없이 앱이 가진 일정표만 쓴다 */
export function buildRiskCalendar(
  now: number,
  lang: "ko" | "en",
): { today: CalendarRow[]; week: CalendarRow[]; state: TerminalSectionState; weeklyEdition: boolean } {
  const todayKey = kstDateKey(now);
  const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
  const ko = lang === "ko";
  const items: CalendarRow[] = [];

  for (const ev of ANNOUNCEMENT_CALENDAR) {
    const ms = announcementDayMs(ev.date);
    if (!Number.isFinite(ms)) continue;
    const daysAway = Math.round((ms - todayMs) / DAY);
    if (daysAway < 0 || daysAway > 7) continue;
    const meta = calMeta(ev.kind, lang);
    items.push({
      id: ev.id,
      date: ev.date,
      dateLabel: kstDateLabel(ev.date, lang),
      daysAway,
      category: meta.cat,
      title: ko ? ev.label.ko : ev.label.en,
      detail: daysAway === 0 ? (ko ? "오늘" : "Today") : ko ? `${daysAway}일 뒤` : `in ${daysAway}d`,
      watch: meta.watch,
      sourceUrl: null,
    });
  }

  for (const sched of MAJOR_SCHEDULES) {
    if (sched.precision !== "day" && sched.precision !== "range") continue;
    const ms = Date.parse(`${sched.start}T00:00:00Z`);
    if (!Number.isFinite(ms)) continue;
    const daysAway = Math.round((ms - todayMs) / DAY);
    if (daysAway < 0 || daysAway > 7) continue;
    const meta = calMeta(sched.kind, lang);
    items.push({
      id: sched.id,
      date: sched.start,
      dateLabel: kstDateLabel(sched.start, lang),
      daysAway,
      category: meta.cat,
      title: ko ? sched.titleKo : sched.titleEn,
      detail:
        daysAway === 0
          ? ko
            ? "오늘"
            : "Today"
          : ko
            ? `${daysAway}일 뒤`
            : `in ${daysAway}d`,
      watch: meta.watch,
      sourceUrl: /^https?:\/\//i.test(sched.sourceUrl) ? sched.sourceUrl : null,
    });
  }

  items.sort((x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id));
  const today = items.filter((i) => i.daysAway === 0);
  const week = items.filter((i) => i.daysAway > 0 && i.daysAway <= 7);
  return {
    today,
    week,
    state: items.length > 0 ? "ok" : "empty",
    weeklyEdition: kstWeekday(now) === 1,
  };
}

/* ───────────────────────── 대체 일정 칸(트레이더 노트가 없을 때) ───────────────────────── */

/**
 * 오늘·이번 주 주요 일정만 따로 그린다 — 트레이더 자료를 전부 못 받은 날에도
 * 브리핑 메일에 「주요 일정」 칸이 비지 않게 한다. 날짜·분류 라벨 + 굵은 제목 + 관전 포인트 1문장.
 */
export function renderScheduleFromCalendar(now: number, lang: "ko" | "en"): { html: string; text: string } {
  const cal = buildRiskCalendar(now, lang);
  if (cal.state !== "ok") return { html: "", text: "" };
  const ko = lang === "ko";
  const toItem = (row: CalendarRow) => ({
    dateLabel: `${row.dateLabel} · ${row.detail}`,
    category: row.category,
    title: row.title,
    watch: row.watch,
    href: row.sourceUrl ?? undefined,
  });
  const watchLabel = ko ? "관전 포인트" : "Watch";
  const html: string[] = [];
  const text: string[] = [];
  const block = (heading: string, rows: CalendarRow[]) => {
    if (rows.length === 0) return;
    html.push(scheduleSection(heading, rows.map(toItem), { watchLabel }));
    text.push(`■ ${heading}`);
    for (const row of rows) {
      text.push(`- ${row.dateLabel} · ${row.category} · ${row.title} (${row.detail}) — ${watchLabel}: ${row.watch}${row.sourceUrl ? ` ${row.sourceUrl}` : ""}`);
    }
  };
  block(ko ? "오늘 주요 일정" : "Today's schedule", cal.today);
  block(ko ? "이번 주 주요 일정" : "This week's schedule", cal.week);
  return { html: html.join(""), text: text.join("\n") };
}

/* ───────────────────────── 핵심 지표 4칸 ───────────────────────── */

/**
 * 상단 핵심 지표 4칸 스트립 — 구조적 노출 자산에서 실제 시세가 있는 네 칸을 고른다.
 * 우선순위: 원유(WTI) · 반도체/TSMC · 방산 · 환율. 그 값이 없으면 가스로 메우고,
 * 그래도 없으면 「자료 없음」으로 둔다(숫자를 지어내지 않는다).
 */
export function terminalMetrics(intel: TraderTerminalIntel, lang: "ko" | "en" = intel.lang): MailMetric[] {
  const order: ExposedAssetId[] = ["oil", "semis", "defense", "fx", "gas"];
  const byId = new Map(intel.assets.map((row) => [row.id, row]));
  const picked = order.map((id) => byId.get(id)).filter((x): x is ExposedAssetRow => Boolean(x));
  const four = picked.slice(0, 4);
  return four.map((asset) => {
    const value =
      asset.price !== null
        ? asset.symbol === "KRW=X"
          ? `${asset.price.toLocaleString("en-US", { maximumFractionDigits: 1 })}원`
          : `$${asset.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
        : lang === "ko"
          ? "자료 없음"
          : "no data";
    return {
      label: asset.label,
      value,
      change: asset.changeText,
      direction:
        asset.changePercent === null ? null : asset.changePercent >= 0 ? "up" : "down",
    };
  });
}

/* ───────────────────────── 반전 시나리오(Desk) ───────────────────────── */

function buildReversalScenario(
  leadLag: readonly LeadLagRow[],
  assets: readonly ExposedAssetRow[],
  anomalies: readonly TraderAnomaly[],
  lang: "ko" | "en",
): string[] {
  const ko = lang === "ko";
  const out: string[] = [];
  const top = leadLag[0];
  if (top) {
    out.push(
      ko
        ? `협상 타결·제재 완화 신호가 나오면 「${shortText(top.question, 70)}」 확률의 괴리가 줄고, 지금 반영된 지정학 프리미엄이 되돌려질 수 있습니다 — 반대 방향 시나리오(예측 아님).`
        : `If talks or sanctions relief land, the divergence on "${shortText(top.question, 70)}" could narrow and the geopolitical premium priced in now could unwind — opposite-direction scenario, not a forecast.`,
    );
  }
  const movedAsset = [...assets]
    .filter((row) => row.changePercent !== null)
    .sort((x, y) => Math.abs(y.changePercent ?? 0) - Math.abs(x.changePercent ?? 0))[0];
  if (movedAsset && movedAsset.changePercent !== null && Math.abs(movedAsset.changePercent) >= 0.5) {
    out.push(
      ko
        ? `${movedAsset.label}(${movedAsset.symbol}) ${movedAsset.changeText} — 완화 국면에서 이 움직임이 되돌려지는지 먼저 확인합니다.`
        : `${movedAsset.label} (${movedAsset.symbol}) ${movedAsset.changeText} — in a de-escalation, check first whether this move reverses.`,
    );
  }
  const topAnomaly = anomalies[0];
  if (topAnomaly && out.length < 2) {
    out.push(
      ko
        ? `${topAnomaly.label} ${topAnomaly.value}(${topAnomaly.source}) — 이 신호가 완화되면 ${top ? "위 마켓의 괴리" : "관련 자산의 프리미엄"}가 먼저 줄 수 있습니다.`
        : `${topAnomaly.label} ${topAnomaly.value} (${topAnomaly.source}) — if this eases, the premium can shrink first.`,
    );
  }
  return out.slice(0, 2);
}

/* ───────────────────────── 원응답 → 터미널 인텔 ───────────────────────── */

export function buildTraderTerminalIntel(
  raw: TraderTerminalRaw,
  opts: { lang: "ko" | "en"; now: number; publicBase: string },
): TraderTerminalIntel {
  const { lang, now, publicBase } = opts;
  const trader = buildTraderIntel(raw, { lang, now, publicBase });
  const lead = leadLagRows(raw, opts);
  const whales = whaleBetRows(raw, opts);
  const assets = exposedAssetRows(raw, lang);
  const calendar = buildRiskCalendar(now, lang);
  const sensors = parseSensorSummary(raw);
  const primary = lead.rows[0] ?? null;
  const crossCheck: CrossCheckRow | null = primary
    ? {
        signalLabel: primary.signalLabel,
        signalKind: primary.signalKind,
        marketId: primary.marketId,
        question: primary.question,
        deltaPp: primary.deltaPp,
        deltaText: deltaPpLabel(primary.deltaPp, lang === "en"),
        state: primary.state,
        deepLink: primary.deepLink,
      }
    : null;
  const reversal = buildReversalScenario(lead.rows, assets.rows, trader.anomalies, lang);

  return {
    lang,
    now,
    publicBase,
    leadLag: lead.rows,
    leadLagState: lead.state,
    whaleBets: whales.rows,
    whaleState: whales.state,
    assets: assets.rows,
    assetsState: assets.state,
    crossCheck,
    crossCheckState: crossCheck ? "ok" : lead.state,
    riskCalendar: calendar,
    sensors,
    reversal,
    trader,
  };
}

/* ───────────────────────── AI 1줄 요약 폴백 ───────────────────────── */

/**
 * 모델을 못 부르거나 캐시가 비었을 때 쓰는 규칙 1줄 — 숫자는 인텔에 있는 값만 쓴다.
 * 「직접 인과 미확인」을 빼지 않는다.
 */
export function fallbackTraderSummary(
  intel: TraderTerminalIntel,
  _plan: TraderMailPlan,
  lang: "ko" | "en",
): string {
  const ko = lang === "ko";
  const top = intel.leadLag[0];
  if (top) {
    return ko
      ? `${top.signalLabel} 신호가 걸린 「${shortText(top.question, 60)}」은 24시간 ${deltaPpLabel(top.deltaPp, false)} — 선행신호 ${top.signalCount}건. 직접 인과 미확인.`
      : `"${shortText(top.question, 60)}" has ${top.signalCount} matched lead signal(s) and moved ${deltaPpLabel(top.deltaPp, true)} in 24h. No direct causation verified.`;
  }
  const anomaly = intel.trader.anomalies[0];
  if (anomaly) {
    return ko
      ? `${anomaly.label} ${anomaly.value} — ${anomaly.source}. 직접 인과 미확인.`
      : `${anomaly.label} ${anomaly.value} — ${anomaly.source}. No direct causation verified.`;
  }
  const mover = intel.trader.movers[0];
  if (mover) {
    return ko
      ? `「${shortText(mover.question, 60)}」가 24시간 ${deltaPpLabel(Math.round(mover.change24h * 1000) / 10, false)} 움직였습니다. 이유: ${mover.cause.text}`
      : `"${shortText(mover.question, 60)}" moved ${deltaPpLabel(Math.round(mover.change24h * 1000) / 10, true)} in 24h. Why: ${mover.cause.text}`;
  }
  return ko
    ? "오늘은 기준을 넘는 시차 괴리·물리 신호가 없습니다. 직접 인과 미확인."
    : "No lead-lag divergence or physical signal crossed the threshold today. No direct causation verified.";
}

/* ───────────────────────── 렌더링 ───────────────────────── */

export type TraderTerminalRenderOptions = {
  plan?: TraderMailPlan;
  lang?: "ko" | "en";
  publicBase?: string;
  now?: number;
  /** 공용 캐시에서 온 1줄 교차 인사이트 — 없으면 규칙 폴백 */
  aiSummary?: string | null;
  deepReports?: readonly TraderDeepReportRef[];
  /** Desk — 찍어둔 자산·거점 목록 */
  watchlist?: readonly string[];
};

const COPY = {
  ko: {
    kicker: "PRE-MARKET TRADER NOTE",
    heading: "개장 전 트레이더 노트",
    note: "5초 요약 → 근거 1줄 → 리스크 일정. 지난 24시간, 시장이 열리기 전에 볼 것만.",
    summaryTitle: "5-SECOND READ · 5초 요약",
    llLabel: "시차 괴리 TOP 3 · LEAD-LAG DIVERGENCE",
    llEmpty: "기준(해협 ±8%·전력 ±20%·거래대금 $20K)을 넘는 시차 괴리 없음.",
    llDown: "예측시장·물리 자료를 받지 못해 이 줄을 비웠습니다.",
    whaleLabel: "어젯밤 고래 베팅 · WHALE BETS",
    whaleEmpty: "지난 24시간 상위 마켓의 큰손 체결이 없습니다.",
    whaleDown: "큰손 체결 자료를 받지 못해 이 줄을 비웠습니다.",
    assetLabel: "구조적 노출 자산 · OIL · GAS · SEMIS/TSMC · DEFENSE · FX",
    assetEmpty: "기준 종목 시세를 받지 못했습니다.",
    assetDown: "시세 자료를 받지 못해 이 줄을 비웠습니다.",
    assetMissing: "자료 없음",
    crossKicker: "PHYSICAL ↔ PREDICTION MARKET · 1줄 근거 대조",
    crossLine: (signal: string, question: string, delta: string) => `${signal} ↔ 「${question}」 — 시장 24시간 ${delta}`,
    crossNote: "직접 인과 미확인 — 같은 시점에 함께 관측된 사실만 적습니다. 물리 신호가 이 마켓을 움직였다는 뜻이 아닙니다.",
    crossOpen: "앱에서 이 마켓 열기 →",
    crossEmpty: "오늘은 물리 신호와 예측시장을 나란히 놓을 만한 시차 괴리가 없습니다.",
    crossDown: "근거를 받지 못해 이 줄을 비웠습니다.",
    sensorKicker: "PHYSICAL SENSORS · 열점(FIRMS) · 시설 반경 지진 · GPS 재밍",
    sensorLine: (thermal: string, seismic: string, gps: string, zones: string) =>
      `열점 ${thermal}곳 · 지진 ${seismic}건 · GPS 재밍 급증 ${gps}곳${zones ? ` (${zones})` : ""}`,
    sensorEmpty: "열점·시설 반경 지진·GPS 재밍 급증 신호 없음.",
    sensorDown: "열점·GPS 센서 자료를 받지 못해 이 줄을 비웠습니다.",
    s1k: "01 · POLYMARKET / KALSHI",
    s1t: "예측시장 24시간 급변 상위 3",
    s2k: "02 · PHYSICAL & MACRO",
    s2t: "선행 물리·매크로 신호",
    s3k: "03 · OFFICIAL DISPATCH · A4",
    s3t: "1차 공식 원문 전보",
    s3note: "원문 링크는 요금제와 관계없이 모두 무료입니다.",
    cause: "이유",
    kalshi: "Kalshi",
    vol: "거래대금",
    daysLeft: (n: number) => `마감 ${n}일 전`,
    moversEmpty: "최근 24시간 안에 거래대금 기준(≥$5K)을 넘고 확률이 2~98% 사이에서 움직인 급변 마켓이 없습니다.",
    moversDown: "예측시장 자료를 받지 못해 이 칸을 비웠습니다.",
    anomaliesEmpty: "받아 온 자료에서 기준을 넘는 이상 신호가 없습니다.",
    anomaliesDown: "물리·거시 자료를 받지 못해 이 칸을 비웠습니다.",
    dispatchesEmpty: "최근 7일 안에 새 1등급 공식 원문이 없습니다.",
    dispatchesDown: "공식 원문을 받지 못해 이 칸을 비웠습니다.",
    sourceLink: "원문 출처 ↗",
    a4Link: "CrossCheckGlobe에서 A4로 열기 →",
    calKicker: "RISK CALENDAR · 다음 주 시장을 흔들 일정",
    calWeekKicker: "WEEKLY RISK CALENDAR · 다음 주 일정 + 지난주 시차 괴리 TOP 3",
    calToday: "오늘",
    calWeek: "앞으로 7일",
    calEmpty: "오늘과 앞으로 7일 안에 확인된 주요 발표·일정이 없습니다.",
    calLastWeek: "지난주 시차 괴리 TOP 3",
    aiKicker: "AI CROSS-CHECK · 1줄 교차 인사이트",
    aiNote: "근거로 준 숫자만 사용 · 직접 인과 미확인 · 매매 권유 아님",
    deepKicker: "DEEP REPORT · 논문형 6단 심층보고서",
    deepOpen: "전문 보기 →",
    deepPdf: "PDF로 저장(인쇄) →",
    deskKicker: "MY DESK · 찍어둔 자산·거점",
    deskNoWatchlist: "찍어둔 자산·거점이 아직 없습니다.",
    deskNoSignal: "찍어둔 자산·거점에서 오늘 기준을 넘는 신호가 없습니다.",
    deskReversal: "REVERSAL SCENARIO · 협상·완화 시 반대 방향 리스크",
    deskReversalEmpty: "오늘 반전 시나리오를 세울 신호가 없습니다.",
    cta: "실시간 호가창·고래 알림 터미널 열기 →",
    ctaSub: "예측시장 호가창·큰손 체결·A4 공식 원문은 CrossCheckGlobe 터미널에서 실시간으로 열립니다.",
    openTerminal: "터미널 열기",
    sideBuy: "매수",
    sideSell: "매도",
  },
  en: {
    kicker: "PRE-MARKET TRADER NOTE",
    heading: "Pre-market Trader Note",
    note: "5-second read → one-line cross-check → risk calendar. Last 24 hours, before the open.",
    summaryTitle: "5-SECOND READ",
    llLabel: "LEAD-LAG DIVERGENCE · TOP 3",
    llEmpty: "No lead-lag divergence above the thresholds (chokepoints ±8%, power ±20%, volume $20K).",
    llDown: "Prediction-market and physical feeds were unavailable — line left blank.",
    whaleLabel: "LAST NIGHT'S WHALE BETS",
    whaleEmpty: "No whale fills in the top markets in the last 24 hours.",
    whaleDown: "Whale-fill data was unavailable — line left blank.",
    assetLabel: "STRUCTURALLY EXPOSED ASSETS · OIL · GAS · SEMIS/TSMC · DEFENSE · FX",
    assetEmpty: "Reference tickers were not available.",
    assetDown: "Price data was unavailable — line left blank.",
    assetMissing: "no data",
    crossKicker: "PHYSICAL ↔ PREDICTION MARKET · ONE-LINE CROSS-CHECK",
    crossLine: (signal: string, question: string, delta: string) => `${signal} ↔ "${question}" — market 24h ${delta}`,
    crossNote: "No direct causation verified — these two facts were observed at the same time; the physical signal is not shown to have moved this market.",
    crossOpen: "Open this market in the app →",
    crossEmpty: "No lead-lag gap worth putting side by side today.",
    crossDown: "Underlying data was unavailable — line left blank.",
    sensorKicker: "PHYSICAL SENSORS · THERMAL (FIRMS) · FACILITY QUAKES · GPS JAMMING",
    sensorLine: (thermal: string, seismic: string, gps: string, zones: string) =>
      `Thermal anomalies ${thermal} · quakes near facilities ${seismic} · GPS jamming surges ${gps}${zones ? ` (${zones})` : ""}`,
    sensorEmpty: "No thermal anomaly, facility quake or GPS jamming surge signal.",
    sensorDown: "Thermal and GPS sensor data was unavailable — line left blank.",
    s1k: "01 · POLYMARKET / KALSHI",
    s1t: "24-hour top movers",
    s2k: "02 · PHYSICAL & MACRO",
    s2t: "Leading physical & macro signals",
    s3k: "03 · OFFICIAL DISPATCH · A4",
    s3t: "First-party official dispatches",
    s3note: "Primary-source links are free on every plan.",
    cause: "Why",
    kalshi: "Kalshi",
    vol: "volume",
    daysLeft: (n: number) => `${n}d left`,
    moversEmpty: "No market moved more than the floor (≥$5K volume, probability 2–98%) in the last 24 hours.",
    moversDown: "Prediction-market data was unavailable for this send — section left blank.",
    anomaliesEmpty: "No signal in the feeds crossed the alert threshold today.",
    anomaliesDown: "Physical and macro feeds were unavailable for this send — section left blank.",
    dispatchesEmpty: "No new tier-1 official record in the last 7 days.",
    dispatchesDown: "Official records were unavailable for this send — section left blank.",
    sourceLink: "Source ↗",
    a4Link: "Open on A4 in CrossCheckGlobe →",
    calKicker: "RISK CALENDAR · WHAT MOVES THE MARKET NEXT",
    calWeekKicker: "WEEKLY RISK CALENDAR · NEXT WEEK + LAST WEEK'S LEAD-LAG TOP 3",
    calToday: "Today",
    calWeek: "Next 7 days",
    calEmpty: "No confirmed major release or official date in the next 7 days.",
    calLastWeek: "Last week's lead-lag top 3",
    aiKicker: "AI CROSS-CHECK · ONE-LINE INSIGHT",
    aiNote: "Only figures supplied as evidence · no direct causation verified · not trade advice",
    deepKicker: "DEEP REPORT · 6-SECTION PAPER FORMAT",
    deepOpen: "Read the full report →",
    deepPdf: "Save as PDF (print) →",
    deskKicker: "MY DESK · WATCHED ASSETS & CHOKEPOINTS",
    deskNoWatchlist: "No watched assets or chokepoints yet.",
    deskNoSignal: "No watched asset or chokepoint crossed a threshold today.",
    deskReversal: "REVERSAL SCENARIO · OPPOSITE-DIRECTION RISK IF TALKS OR RELIEF LAND",
    deskReversalEmpty: "No signal to build a reversal scenario today.",
    cta: "Open the live terminal — order book & whale alerts →",
    ctaSub: "Live order books, whale fills and the A4 official record open in the CrossCheckGlobe terminal.",
    openTerminal: "Open terminal",
    sideBuy: "Buy",
    sideSell: "Sell",
  },
} as const;

function fmtVolume(usd: number | null): string | null {
  if (!isNum(usd) || usd <= 0) return null;
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(1)}M`;
  if (usd >= 1_000) return `$${(usd / 1_000).toFixed(1)}K`;
  return `$${Math.round(usd)}`;
}

function quietLine(text: string): string {
  return `<p ${a("quiet")}>${esc(text)}</p>`;
}

/**
 * 개장 전 트레이더 노트 한 장을 HTML·텍스트로 만든다.
 * 핵심 자료(급변·물리/매크로·공식 원문)가 모두 「받지 못함」이고 일정도 비어 있으면 null —
 * 그날은 빈 껍데기를 붙이지 않는다.
 */
export function renderTraderTerminalMail(
  intel: TraderTerminalIntel,
  options: TraderTerminalRenderOptions = {},
): { text: string; html: string } | null {
  const lang: "ko" | "en" = options.lang ?? intel.lang;
  const plan: TraderMailPlan = options.plan ?? "free";
  const c = COPY[lang];
  const ko = lang === "ko";
  const base = (options.publicBase ?? intel.publicBase).replace(/\/+$/, "");
  const now = options.now ?? intel.now;
  const terminalUrl = `${base}/?enter=1`;

  const allDown =
    intel.trader.moversState === "unavailable" &&
    intel.trader.anomaliesState === "unavailable" &&
    intel.trader.dispatchesState === "unavailable" &&
    intel.leadLagState === "unavailable" &&
    intel.assetsState === "unavailable";
  if (allDown) return null;

  const html: string[] = [];
  const text: string[] = [];

  /* 머리말 */
  const dateLabel = kstDateLabel(kstDateKey(now), lang);
  html.push(
    `<div ${a("ttHead")}>` +
      `<p ${a("ttKicker")}>${esc(c.kicker)}</p>` +
      `<div ${a("ttTitle")}>${esc(c.heading)}</div>` +
      `<p ${a("ttNote")}>${esc(`${dateLabel} · ${c.note}`)}</p>` +
      `</div>`,
  );
  text.push(`${c.kicker} — ${c.heading}`, dateLabel, c.note, "");

  /* 00 · 5-second read */
  html.push(`<div ${a("ttSummary")} data-tt-summary>`);
  html.push(`<p ${a("ttSummaryLabel")}>${esc(c.summaryTitle)}</p>`);
  text.push(`■ ${c.summaryTitle}`);

  // ① 시차 괴리 Top 3
  html.push(`<div ${a("ttRow")} data-tt-leadlag><p ${a("ttRowLabel")}>${esc(c.llLabel)}</p>`);
  text.push(`- ${c.llLabel}`);
  if (intel.leadLagState === "ok") {
    intel.leadLag.forEach((row, i) => {
      const delta = deltaPpLabel(row.deltaPp, lang === "en");
      const tone = row.deltaPp >= 0 ? a("ttUp") : a("ttDown");
      const q = shortText(row.question, 84);
      html.push(
        `<p ${a("ttLine")}>` +
          `<span ${a("ttNum")}>${i + 1}</span> ` +
          `<a href="${esc(row.deepLink)}" ${a("ttLink")}>${esc(row.signalLabel)}</a>` +
          ` <span ${a("ttMuted")}>↔</span> ` +
          `<a href="${esc(row.deepLink)}" ${a("ttLink")}>${esc(q)}</a>` +
          ` <span ${tone}>${esc(delta)}</span>` +
          ` <span ${a("ttMuted")}>· ${esc(row.badge)} →</span>` +
          `</p>`,
      );
      text.push(`  ${i + 1}. ${row.signalLabel} ↔ ${row.question} (${delta} · ${row.badge})`, `     ${row.deepLink}`);
    });
  } else if (intel.leadLagState === "empty") {
    html.push(`<p ${a("ttLine")}>${esc(c.llEmpty)}</p>`);
    text.push(`  ${c.llEmpty}`);
  } else {
    html.push(`<p ${a("ttLine")}><span ${a("ttMuted")}>${esc(c.llDown)}</span></p>`);
    text.push(`  ${c.llDown}`);
  }
  html.push(`</div>`);

  // ② 어젯밤 고래 베팅
  html.push(`<div ${a("ttRow")} data-tt-whales><p ${a("ttRowLabel")}>${esc(c.whaleLabel)}</p>`);
  text.push(`- ${c.whaleLabel}`);
  if (intel.whaleState === "ok") {
    intel.whaleBets.forEach((bet) => {
      const tone = bet.side === "buy" ? a("ttUp") : a("ttDown");
      const sideText = bet.side === "buy" ? c.sideBuy : c.sideSell;
      html.push(
        `<p ${a("ttLine")}>` +
          `<span ${tone}>${esc(sideText)} ${esc(bet.outcome)} ${esc(bet.usdText)}</span>` +
          ` · ${esc(shortText(bet.question, 74))}` +
          ` <span ${a("ttMuted")}>· ${esc(bet.walletShort)}</span>` +
          `</p>`,
      );
      text.push(`  ${sideText} ${bet.outcome} ${bet.usdText} · ${bet.question} · ${bet.walletShort}`);
    });
  } else if (intel.whaleState === "empty") {
    html.push(`<p ${a("ttLine")}><span ${a("ttMuted")}>${esc(c.whaleEmpty)}</span></p>`);
    text.push(`  ${c.whaleEmpty}`);
  } else {
    html.push(`<p ${a("ttLine")}><span ${a("ttMuted")}>${esc(c.whaleDown)}</span></p>`);
    text.push(`  ${c.whaleDown}`);
  }
  html.push(`</div>`);

  // ③ 구조적 노출 자산
  html.push(`<div ${a("ttRow")} data-tt-assets><p ${a("ttRowLabel")}>${esc(c.assetLabel)}</p>`);
  text.push(`- ${c.assetLabel}`);
  if (intel.assetsState === "unavailable") {
    html.push(`<p ${a("ttLine")}><span ${a("ttMuted")}>${esc(c.assetDown)}</span></p>`);
    text.push(`  ${c.assetDown}`);
  } else if (intel.assetsState === "empty") {
    html.push(`<p ${a("ttLine")}><span ${a("ttMuted")}>${esc(c.assetEmpty)}</span></p>`);
    text.push(`  ${c.assetEmpty}`);
  } else {
    const chips = intel.assets.map((asset) => {
      if (asset.changeText === null) {
        return `<span ${a("ttMuted")}>${esc(asset.label)} ${esc(c.assetMissing)}</span>`;
      }
      const tone = (asset.changePercent ?? 0) >= 0 ? a("ttUp") : a("ttDown");
      return `${esc(asset.label)} <span ${tone}>${esc(asset.changeText)}</span>`;
    });
    html.push(`<p ${a("ttLine")}>${chips.join(` <span ${a("ttMuted")}>·</span> `)}</p>`);
    text.push(
      `  ${intel.assets
        .map((asset) => `${asset.label} ${asset.changeText ?? c.assetMissing}`)
        .join(" · ")}`,
    );
  }
  html.push(`</div>`);
  html.push(`</div>`);

  /* 00b · 중단 1줄 근거 대조 */
  html.push(`<div ${a("ttCross")} data-tt-crosscheck>`);
  html.push(`<p ${a("ttBoxTitle")}>${esc(c.crossKicker)}</p>`);
  text.push("", `■ ${c.crossKicker}`);
  if (intel.crossCheck) {
    const cc = intel.crossCheck;
    html.push(
      `<p ${a("ttCrossLine")}>${esc(c.crossLine(shortText(cc.signalLabel, 60), shortText(cc.question, 80), cc.deltaText))}</p>` +
        `<p ${a("ttCrossNote")}>${esc(c.crossNote)} <a href="${esc(cc.deepLink)}" ${a("ttCrossLink")}>${esc(c.crossOpen)}</a></p>`,
    );
    text.push(c.crossLine(cc.signalLabel, cc.question, cc.deltaText), c.crossNote, `${c.crossOpen} ${cc.deepLink}`);
  } else if (intel.crossCheckState === "empty") {
    html.push(quietLine(c.crossEmpty));
    text.push(c.crossEmpty);
  } else {
    html.push(quietLine(c.crossDown));
    text.push(c.crossDown);
  }
  // 물리 센서 스냅샷 — 열점·시설 반경 지진·GPS 재밍 (AIS 통항은 위 선행신호의 통항량)
  const sensors = intel.sensors;
  html.push(`<p ${a("ttCrossNote")} data-tt-sensors><span ${a("ttBoxTitle")}>${esc(c.sensorKicker)}</span><br>`);
  if (sensors.state === "unavailable") {
    html.push(`${esc(c.sensorDown)}</p>`);
    text.push(c.sensorDown);
  } else if (sensors.state === "empty") {
    html.push(`${esc(c.sensorEmpty)}</p>`);
    text.push(c.sensorEmpty);
  } else {
    const thermal = sensors.thermal === null ? "—" : String(sensors.thermal);
    const seismic = sensors.seismic === null ? "—" : String(sensors.seismic);
    const gps = sensors.gpsSurgeCount === null ? "—" : String(sensors.gpsSurgeCount);
    const line = c.sensorLine(thermal, seismic, gps, sensors.gpsSurgeZones.join(", "));
    html.push(`${esc(line)}</p>`);
    text.push(line);
  }
  html.push(`</div>`);

  /* 01 · 예측시장 급변 */
  html.push(
    `<div ${a("tSection")}><p ${a("tKicker")}>${esc(c.s1k)}</p><div ${a("tSectionTitle")}>${esc(c.s1t)}</div></div>`,
  );
  text.push("", `■ ${c.s1k} — ${c.s1t}`);
  if (intel.trader.moversState === "ok") {
    intel.trader.movers.forEach((m: TraderMover, i: number) => {
      const up = m.change24h >= 0;
      const delta = `${up ? "▲" : "▼"} ${deltaPpLabel(Math.round(m.change24h * 1000) / 10, lang === "en")}`;
      const deltaStyle = up ? a("deltaUp") : a("deltaDown");
      const deep = marketDeepLink(base, m.id);
      const topLine =
        `<span ${deltaStyle}>${esc(delta)}</span> · <strong>${esc(formatProbabilityPercent(m.probability))}</strong>` +
        (m.volume24h !== null ? ` · ${esc(fmtVolume(m.volume24h) ?? "")} ${esc(c.vol)}` : "") +
        (m.daysToClose !== null ? ` · ${esc(c.daysLeft(m.daysToClose))}` : "");
      const kalshiLine = m.kalshi
        ? `<p ${a("moverMeta")}>${esc(c.kalshi)} ${esc(formatProbabilityPercent(m.kalshi.kalshiProbability))} · ${esc(deltaPpLabel(m.kalshi.spreadPp, lang === "en"))} — <a href="${esc(m.kalshi.url)}" ${a("moverQLink")}>${esc(c.kalshi)} ↗</a></p>`
        : "";
      if (i === 0) {
        // 대표 헤드라인 1건 — 카테고리 라벨 + 큰 굵은 제목 + 3~4줄 요약 + 원문 / 터미널에서 보기 링크
        const leadLabel = ko ? "예측시장 급변 · 오늘의 대표 헤드라인" : "Prediction-market mover · today's lead";
        html.push(
          `<div ${a("headBlock")} data-mover-lead>` +
            `<div ${a("headLabel")}>${esc(leadLabel)}</div>` +
            `<div ${a("headTitle")}><a href="${esc(m.url)}" ${a("headTitleLink")}>${esc(m.question)}</a></div>` +
            `<p ${a("moverTop")}>${topLine}</p>` +
            `<p ${a("headSummary")}><strong>${esc(c.cause)}</strong> · ${esc(shortText(m.cause.text, 150))}</p>` +
            kalshiLine +
            `<p ${a("headLinks")}><a href="${esc(m.url)}" ${a("headLink")}>${esc(ko ? "원문 보기 ↗" : "Open original ↗")}</a><span ${a("headLinkSep")}>·</span>` +
            `<a href="${esc(deep)}" ${a("headLink")}>${esc(ko ? "터미널에서 보기 →" : "Open in terminal →")}</a></p>` +
            `</div>`,
        );
        text.push(
          `${i + 1}. ${m.question}`,
          `   ${delta} · ${formatProbabilityPercent(m.probability)}${m.volume24h !== null ? ` · ${fmtVolume(m.volume24h)}` : ""}${m.daysToClose !== null ? ` · ${c.daysLeft(m.daysToClose)}` : ""}`,
          `   ${c.cause}: ${m.cause.text}`,
          ...(m.kalshi ? [`   ${c.kalshi}: ${formatProbabilityPercent(m.kalshi.kalshiProbability)} (${deltaPpLabel(m.kalshi.spreadPp, lang === "en")}) ${m.kalshi.url}`] : []),
          `   ${m.url}`,
          `   ${ko ? "터미널에서 보기" : "Open in terminal"}: ${deep}`,
        );
        return;
      }
      html.push(
        `<div ${a("mover")}>` +
          `<p ${a("moverTop")}>${topLine}</p>` +
          `<p ${a("moverQ")}><a href="${esc(m.url)}" ${a("moverQLink")}>${esc(m.question)}</a></p>` +
          `<p ${a("moverCause")}><strong>${esc(c.cause)}</strong> · ${esc(m.cause.text)}</p>` +
          kalshiLine +
          `</div>`,
      );
      text.push(
        `${i + 1}. ${m.question}`,
        `   ${delta} · ${formatProbabilityPercent(m.probability)}${m.volume24h !== null ? ` · ${fmtVolume(m.volume24h)}` : ""}${m.daysToClose !== null ? ` · ${c.daysLeft(m.daysToClose)}` : ""}`,
        `   ${c.cause}: ${m.cause.text}`,
        ...(m.kalshi ? [`   ${c.kalshi}: ${formatProbabilityPercent(m.kalshi.kalshiProbability)} (${deltaPpLabel(m.kalshi.spreadPp, lang === "en")}) ${m.kalshi.url}`] : []),
        `   ${m.url}`,
      );
    });
  } else if (intel.trader.moversState === "empty") {
    html.push(quietLine(c.moversEmpty));
    text.push(c.moversEmpty);
  } else {
    html.push(quietLine(c.moversDown));
    text.push(c.moversDown);
  }

  /* 02 · 물리·매크로 */
  html.push(
    `<div ${a("tSection")}><p ${a("tKickerCyan")}>${esc(c.s2k)}</p><div ${a("tSectionTitle")}>${esc(c.s2t)}</div></div>`,
  );
  text.push("", `■ ${c.s2k} — ${c.s2t}`);
  if (intel.trader.anomaliesState === "ok") {
    for (const row of intel.trader.anomalies) {
      html.push(
        `<div ${a("anomRow")}>` +
          `<p ${a("anomTop")}><span ${a("anomLabel")}>${esc(row.label)}</span> <span ${a("anomValue")}>${esc(row.value)}</span></p>` +
          `<p ${a("anomDetail")}>${esc(row.detail)}</p>` +
          `<p ${a("anomSrc")}>${esc(row.source)}${row.url ? ` · <a href="${esc(row.url)}" ${a("anomSrc")}>${esc(c.openTerminal)} ↗</a>` : ""}</p>` +
          `</div>`,
      );
      text.push(`- ${row.label}: ${row.value} — ${row.detail} (${row.source})${row.url ? ` ${row.url}` : ""}`);
    }
  } else if (intel.trader.anomaliesState === "empty") {
    html.push(quietLine(c.anomaliesEmpty));
    text.push(c.anomaliesEmpty);
  } else {
    html.push(quietLine(c.anomaliesDown));
    text.push(c.anomaliesDown);
  }

  /* 03 · 공식 원문 A4 — 원문 링크는 모두에게 열려 있다 */
  html.push(
    `<div ${a("tSection")}><p ${a("tKicker")}>${esc(c.s3k)}</p><div ${a("tSectionTitle")}>${esc(c.s3t)}</div></div>`,
  );
  html.push(`<p ${a("note")}>${esc(c.s3note)}</p>`);
  text.push("", `■ ${c.s3k} — ${c.s3t}`, c.s3note);
  if (intel.trader.dispatchesState === "ok") {
    for (const d of intel.trader.dispatches as TraderDispatch[]) {
      html.push(
        `<div ${a("dispRow")}>` +
          `<p ${a("dispMeta")}><span ${a("dispBadge")}>${esc(d.badge)}</span><span ${a("dispAgency")}>${esc(d.agency)} · ${esc(d.date)}</span></p>` +
          `<p ${a("dispTitle")}><a href="${esc(d.a4Url)}" ${a("dispLink")}>${esc(d.title)}</a></p>` +
          `<p ${a("dispMeta")}><a href="${esc(d.sourceUrl)}" ${a("dispAgency")}>${esc(c.sourceLink)}</a> · <a href="${esc(d.a4Url)}" ${a("dispA4")}>${esc(c.a4Link)}</a></p>` +
          `</div>`,
      );
      text.push(`- [${d.badge}] ${d.title} (${d.agency} · ${d.date})`, `  ${c.sourceLink} ${d.sourceUrl}`, `  ${c.a4Link} ${d.a4Url}`);
    }
  } else if (intel.trader.dispatchesState === "empty") {
    html.push(quietLine(c.dispatchesEmpty));
    text.push(c.dispatchesEmpty);
  } else {
    html.push(quietLine(c.dispatchesDown));
    text.push(c.dispatchesDown);
  }

  /* 리스크 캘린더 — 오늘은 모두, 앞으로 7일과 주간 시차 괴리는 Signal 이상 */
  const calendar = intel.riskCalendar;
  const showWeek = traderPlanAtLeast(plan, "signal");
  const weeklyEdition = showWeek && calendar.weeklyEdition;
  const calendarTitle = weeklyEdition ? c.calWeekKicker : c.calKicker;
  html.push(
    `<div ${a("tSection")}><p ${a("tKickerCyan")}>${esc("RISK CALENDAR")}</p><div ${a("tSectionTitle")}>${esc(calendarTitle)}</div></div>`,
  );
  html.push(`<div data-tt-calendar>`);
  text.push("", `■ ${calendarTitle}`);
  if (weeklyEdition && intel.leadLagState === "ok") {
    html.push(`<div ${a("ttBox")}><p ${a("ttBoxTitle")}>${esc(c.calLastWeek)}</p>`);
    text.push(`- ${c.calLastWeek}`);
    intel.leadLag.forEach((row, i) => {
      html.push(
        `<p ${a("ttRowItem")}><span ${a("ttTag")}>${i + 1}</span>${esc(shortText(row.signalLabel, 48))} ↔ ${esc(shortText(row.question, 64))} · ${esc(deltaPpLabel(row.deltaPp, lang === "en"))}</p>`,
      );
      text.push(`  ${i + 1}. ${row.signalLabel} ↔ ${row.question} (${deltaPpLabel(row.deltaPp, lang === "en")})`);
    });
    html.push(`</div>`);
  }
  // 오늘·이번 주 주요 일정 — 날짜·분류 라벨 + 굵은 제목 + 관전 포인트 1문장
  const toSchedItem = (row: CalendarRow) => ({
    dateLabel: `${row.dateLabel} · ${row.detail}`,
    category: row.category,
    title: row.title,
    watch: row.watch,
    href: row.sourceUrl ?? undefined,
  });
  const calText = (row: CalendarRow) =>
    `- ${row.dateLabel} · ${row.category} · ${row.title} (${row.detail}) — ${ko ? "관전 포인트" : "Watch"}: ${row.watch}${row.sourceUrl ? ` ${row.sourceUrl}` : ""}`;

  if (calendar.today.length > 0) {
    html.push(scheduleSection(ko ? "오늘 주요 일정" : "Today's schedule", calendar.today.map(toSchedItem), { watchLabel: ko ? "관전 포인트" : "Watch" }));
    text.push(`  ${c.calToday}`);
    for (const row of calendar.today) text.push(calText(row));
  }
  if (showWeek && calendar.week.length > 0) {
    html.push(scheduleSection(ko ? "이번 주 주요 일정" : "This week's schedule", calendar.week.map(toSchedItem), { watchLabel: ko ? "관전 포인트" : "Watch" }));
    text.push(`  ${c.calWeek}`);
    for (const row of calendar.week) text.push(calText(row));
  }
  if (calendar.today.length === 0 && (!showWeek || calendar.week.length === 0)) {
    html.push(`<p ${a("ttRowItem")}>${esc(c.calEmpty)}</p>`);
    text.push(`  ${c.calEmpty}`);
  }
  html.push(`</div>`);

  /* AI 교차검증 1줄 — Pro 이상. 없으면 규칙 폴백 */
  if (traderPlanAtLeast(plan, "pro")) {
    const summary = (options.aiSummary ?? "").trim() || fallbackTraderSummary(intel, plan, lang);
    html.push(
      `<div ${a("ttBox")} data-tt-ai>` +
        `<p ${a("ttBoxTitle")}>${esc(c.aiKicker)}</p>` +
        `<p ${a("ttRowItem")}>${esc(summary)}</p>` +
        `<p ${a("ttCrossNote")}>${esc(c.aiNote)}</p>` +
        `</div>`,
    );
    text.push("", `■ ${c.aiKicker}`, summary, c.aiNote);
  }

  /* 심층 보고서 — 논문형 6단 요약·전문/PDF 링크 */
  const deepReports = options.deepReports ?? [];
  if (deepReports.length > 0) {
    html.push(`<div ${a("ttBox")} data-tt-deep><p ${a("ttBoxTitle")}>${esc(c.deepKicker)}</p>`);
    text.push("", `■ ${c.deepKicker}`);
    for (const report of deepReports) {
      html.push(
        `<p ${a("ttRowItem")}><strong>${esc(report.label)}</strong> <span ${a("where")}>· ${esc(report.date)}</span><br>${esc(report.summary)}</p>` +
          `<p ${a("ttRowItem")}><a href="${esc(report.url)}" ${a("ttCrossLink")}>${esc(c.deepOpen)}</a>` +
          (report.pdfUrl ? ` · <a href="${esc(report.pdfUrl)}" ${a("ttCrossLink")}>${esc(c.deepPdf)}</a>` : "") +
          `</p>`,
      );
      text.push(`- ${report.label} (${report.date})`, `  ${report.summary}`, `  ${c.deepOpen} ${report.url}${report.pdfUrl ? ` · ${c.deepPdf} ${report.pdfUrl}` : ""}`);
    }
    html.push(`</div>`);
  }

  /* Desk — 내 포지션 맞춤 + 반전 시나리오 */
  if (traderPlanAtLeast(plan, "desk")) {
    const watch = (options.watchlist ?? []).map((w) => String(w).trim()).filter(Boolean);
    const lines: string[] = [];
    for (const token of watch) {
      const lower = token.toLowerCase();
      const asset = intel.assets.find((row) => row.id === lower || row.symbol.toLowerCase() === lower);
      if (asset) {
        lines.push(`${asset.label} (${asset.symbol}) — ${asset.changeText ?? c.assetMissing}`);
        continue;
      }
      const lead = intel.leadLag.find(
        (row) =>
          row.signalLabel.toLowerCase().includes(lower) ||
          row.question.toLowerCase().includes(lower) ||
          row.signalKind.toLowerCase() === lower,
      );
      if (lead) {
        lines.push(`${lead.signalLabel} ↔ ${shortText(lead.question, 62)} · ${deltaPpLabel(lead.deltaPp, lang === "en")}`);
        continue;
      }
      const anomaly = intel.trader.anomalies.find(
        (row) => row.id.toLowerCase().includes(lower) || row.label.toLowerCase().includes(lower),
      );
      if (anomaly) lines.push(`${anomaly.label} ${anomaly.value} — ${anomaly.source}`);
    }
    html.push(`<div ${a("ttBox")} data-tt-desk><p ${a("ttBoxTitle")}>${esc(c.deskKicker)}</p>`);
    text.push("", `■ ${c.deskKicker}`);
    if (watch.length === 0) {
      html.push(`<p ${a("ttRowItem")}><span ${a("where")}>${esc(c.deskNoWatchlist)}</span></p>`);
      text.push(c.deskNoWatchlist);
    } else if (lines.length === 0) {
      html.push(`<p ${a("ttRowItem")}><span ${a("where")}>${esc(c.deskNoSignal)}</span></p>`);
      text.push(c.deskNoSignal);
    } else {
      for (const line of lines) {
        html.push(`<p ${a("ttRowItem")}>${esc(line)}</p>`);
        text.push(`- ${line}`);
      }
    }
    html.push(`<p ${a("ttBoxTitle")}>${esc(c.deskReversal)}</p>`);
    text.push(`  ${c.deskReversal}`);
    if (intel.reversal.length === 0) {
      html.push(`<p ${a("ttRowItem")}><span ${a("where")}>${esc(c.deskReversalEmpty)}</span></p>`);
      text.push(`  ${c.deskReversalEmpty}`);
    } else {
      for (const line of intel.reversal) {
        html.push(`<div ${a("ttScenario")}>${esc(line)}</div>`);
        text.push(`- ${line}`);
      }
    }
    html.push(`</div>`);
  }

  /* CTA — 실시간 터미널 */
  html.push(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" ${a("ctaWrap")}>` +
      `<a href="${esc(terminalUrl)}" ${a("cta")}>${esc(c.cta)}</a></td></tr></table>` +
      `<p ${a("ctaSub")}>${esc(c.ctaSub)}</p>`,
  );
  text.push("", c.cta, terminalUrl);

  return { text: text.join("\n"), html: html.join("") };
}

