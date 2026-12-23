import { esc } from "../emailLinkCard";
import { a } from "../emailTheme";
import { formatProbabilityPercent } from "../polymarket/format";
import { relativeTime, resolveSpikeTrigger } from "../polymarket/spikeTrigger";
import type {
  PolymarketEvidencePayload,
  PolymarketMarket,
  PolymarketWhalesPayload,
} from "../polymarket/types";
import { PORTWATCH_CHOKE_LABEL } from "../portWatch";
import type { OfficialRecord } from "../officialRecords";
import { a4DeepLink } from "../officialRecordDeepLink";

/**
 * 트레이더 인텔리전스 브리핑 — 매일 아침 메일의 맨 앞에 붙는 세 칸(2026-12-19).
 *
 *   01 · POLYMARKET / KALSHI — 24h TOP MOVERS
 *        확률이 가장 크게 움직인 3건. %p 변화와 「왜 움직였나」 한 줄(최근 보도 → 큰손 → 원인 미확인).
 *   02 · PHYSICAL & MACRO
 *        해협 통과량(IMF PortWatch) · EU 가스 저장고(GIE) · 영국·독일 전력 도매가(Elexon·SMARD) ·
 *        미 연준 순유동성·MOVE·하이일드 OAS · 미 국채 입찰. 자료가 없는 칸은 숫자를 지어내지 않고 비운다.
 *   03 · OFFICIAL DISPATCH · A4
 *        국방부·재무부(OFAC)·산업안보국(BIS)·유엔 안보리·IAEA 1등급 원문. 제목을 누르면 CrossCheckGlobe
 *        터미널이 그 문서의 A4 전보를 바로 연다(`/?enter=1&record=<id>`).
 *   CTA · 실시간 호가창·고래 알림 터미널 열기 (`/?enter=1`)
 *
 * 순수 함수만 둔다(워커·테스트 공용). 받아 온 응답의 모양이 어긋나면 그 칸만 unavailable로 남긴다.
 * 숫자는 받은 값만 쓴다 — 못 받았으면 「자료 없음/받지 못함」이고 0이나 추정치를 채우지 않는다.
 */

export type TraderLang = "ko" | "en";

export type TraderMoverCause = {
  kind: "news" | "whale" | "unknown";
  /** 한 줄 이유 — 예: "The Guardian · 3시간 전 — Zelenskyy says ..." */
  text: string;
};

export type TraderMover = {
  id: string;
  question: string;
  url: string;
  /** 0~1 Yes 확률 */
  probability: number;
  /** 24시간 변화(0~1 비율, 부호 있음) — 화면에는 %p로 적는다 */
  change24h: number;
  volume24h: number | null;
  daysToClose: number | null;
  cause: TraderMoverCause;
  /** Kalshi 짝이 있으면 두 거래소 확률 차이(%p) */
  kalshi: { spreadPp: number; kalshiProbability: number; url: string } | null;
};

export type TraderAnomaly = {
  id: string;
  /** 짧은 항목 이름 — 예: "호르무즈 통항" */
  label: string;
  /** 핵심 수치 — 예: "+41.0%" */
  value: string;
  /** 한 줄 해설 (출처 기관 이름은 source에 따로) */
  detail: string;
  /** 공식 기관 이름 — FRED·AGSI+ 같은 API 약어가 아니라 기관 이름을 쓴다 */
  source: string;
  tone: "alert" | "normal";
  url: string | null;
};

export type TraderDispatch = {
  id: string;
  /** 짧은 배지 — BIS · OFAC · DoD · UN · IAEA */
  badge: string;
  agency: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  sourceUrl: string;
  /** CrossCheckGlobe 터미널에서 그 문서의 A4 전보를 여는 주소 */
  a4Url: string;
  urgent: boolean;
};

export type SectionState = "ok" | "empty" | "unavailable";

export type TraderIntel = {
  lang: TraderLang;
  now: number;
  publicBase: string;
  movers: TraderMover[];
  moversState: SectionState;
  anomalies: TraderAnomaly[];
  anomaliesState: SectionState;
  dispatches: TraderDispatch[];
  dispatchesState: SectionState;
};

/** 사이트 읽기 API에서 받아 온 원응답 묶음 — 판(ko/en)마다 다시 부르지 않고 한 번만 받는다 */
export type TraderIntelRaw = {
  polymarket: unknown;
  kalshi: unknown;
  evidence: Record<string, { evidence: unknown; whales: unknown }>;
  portwatch: unknown;
  euGas: unknown;
  powerGrid: unknown;
  treasury: unknown;
  dollarLiquidity: unknown;
  macroDesk: unknown;
  officialRecords: unknown;
};

export const EMPTY_TRADER_RAW: TraderIntelRaw = {
  polymarket: null,
  kalshi: null,
  evidence: {},
  portwatch: null,
  euGas: null,
  powerGrid: null,
  treasury: null,
  dollarLiquidity: null,
  macroDesk: null,
  officialRecords: null,
};

/* ───────────────────────── 공통 ───────────────────────── */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const num = (v: unknown): number | null => (isNum(v) ? v : null);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const signed = (v: number, digits: number) => `${v > 0 ? "+" : ""}${v.toFixed(digits)}`;

function fmtVolume(usd: number | null): string | null {
  if (!isNum(usd) || usd <= 0) return null;
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(1)}M`;
  if (usd >= 1_000) return `$${(usd / 1_000).toFixed(1)}K`;
  return `$${Math.round(usd)}`;
}

/* ───────────────────────── 01 · 예측시장 급변 ───────────────────────── */

/** 급변 후보로 볼 최소 24시간 거래대금(달러) — 거래가 없는 잔잔한 마켓의 %p 흔들림을 걷어 낸다 */
export const MOVER_MIN_VOLUME_USD = 5_000;

/** 확률이 가장 크게 움직인 마켓 상위 N (기본 3). 값이 있는 것만, |변화| 내림차순·거래대금 순. */
export function pickTopMovers(markets: readonly PolymarketMarket[], limit = 3): PolymarketMarket[] {
  return markets
    .filter((m) => {
      if (!isNum(m.change24h) || m.change24h === 0) return false;
      if (!isNum(m.probability) || m.probability <= 0.02 || m.probability >= 0.98) return false;
      if (isNum(m.daysToClose) && m.daysToClose <= 0) return false;
      if (!isNum(m.volume24h) || m.volume24h < MOVER_MIN_VOLUME_USD) return false;
      return true;
    })
    .sort((x, y) => Math.abs(y.change24h ?? 0) - Math.abs(x.change24h ?? 0) || (y.volume24h ?? 0) - (x.volume24h ?? 0))
    .slice(0, Math.max(0, limit));
}

type PressItem = { title: string; titleKo: string | null; source: string; at: string };

/** 근거 응답에서 가장 최근 보도 한 건 — 「넓혀 셈(fallback)」은 이유로 세지 않는다 */
export function newestPressItem(evidence: PolymarketEvidencePayload | null, now: number): PressItem | null {
  const press = evidence?.press;
  if (!press || press.match === "fallback") return null;
  const hours = isNum(press.windowHours) && press.windowHours > 0 ? press.windowHours : 48;
  const windowMs = hours * 3_600_000;
  const items: Array<{ title?: unknown; titleKo?: unknown; source?: unknown; at?: unknown }> = Array.isArray(press.items) && press.items.length > 0
    ? press.items
    : Array.isArray(press.samples)
      ? press.samples
      : [];
  let best: PressItem | null = null;
  let bestTs = -Infinity;
  for (const it of items) {
    const title = str(it.title);
    if (!title) continue;
    const at = str(it.at);
    const ts = Date.parse(at);
    if (Number.isFinite(ts)) {
      if (ts > now + 5 * 60_000) continue;
      if (now - ts > windowMs) continue;
      if (ts <= bestTs) continue;
      bestTs = ts;
      best = { title, titleKo: str(it.titleKo) || null, source: str(it.source), at };
    } else if (!best) {
      best = { title, titleKo: str(it.titleKo) || null, source: str(it.source), at };
    }
  }
  return best;
}

/**
 * 급변 이유 한 줄.
 *  - 보도가 맞으면: `The Guardian · 3시간 전 — <제목>` (한국어 판은 번역 제목이 있으면 그것)
 *  - 보도가 없고 30분 안 큰손 체결이 있으면: 기존 급변 카드 문구(`큰손 $5만 매수 · 뉴스 아직 없음`)
 *  - 확인했는데 없으면: `원인 미확인 (관련 보도·큰손 없음)` / 응답을 못 받았으면 `원인 미확인 (근거 응답 없음)`
 */
export function causeForMover(
  evidence: PolymarketEvidencePayload | null,
  whales: PolymarketWhalesPayload | null,
  now: number,
  lang: TraderLang,
): TraderMoverCause {
  const line = resolveSpikeTrigger({ evidence, whales, now, lang });
  if (line.kind === "news") {
    const item = newestPressItem(evidence, now);
    if (item) {
      const raw = lang === "ko" ? item.titleKo || item.title : item.title;
      const title = raw.replace(/\s+/g, " ").trim();
      const short = title.length > 96 ? `${title.slice(0, 93).trimEnd()}…` : title;
      const meta = [item.source, relativeTime(item.at, now, lang === "en")].filter(Boolean).join(" · ");
      return { kind: "news", text: meta ? `${meta} — ${short}` : short };
    }
  }
  return { kind: line.kind === "whale" ? "whale" : "unknown", text: line.text };
}

/* ───────────────────────── 02 · 선행 물리·매크로 신호 ───────────────────────── */

function formatChokeName(id: string, lang: TraderLang): string {
  const label = PORTWATCH_CHOKE_LABEL[id];
  if (!label) return id.replace(/^choke-/, "");
  return lang === "ko" ? label.ko : label.en;
}

const POWER_ALERT_LABEL: Record<string, { ko: string; en: string }> = {
  spike: { ko: "급등", en: "spike" },
  jump: { ko: "급변", en: "jump" },
  negative: { ko: "음의 가격", en: "negative" },
};

/** 해협 통과량 — 최근 7일 일평균이 기준선 대비 ±8% 넘게 움직인 곳을 큰 순서로 최대 2곳 */
function chokepointAnomalies(portwatch: unknown, lang: TraderLang, base: string): TraderAnomaly[] {
  const transits = isObj(portwatch) && isObj(portwatch.transits) ? portwatch.transits : null;
  if (!transits) return [];
  const rows: Array<{ id: string; changePct: number; recentAvg: number | null; baselineAvg: number | null; latestDate: string | null }> = [];
  for (const [id, raw] of Object.entries(transits)) {
    if (!isObj(raw)) continue;
    const changePct = num(raw.changePct);
    if (changePct === null) continue;
    rows.push({
      id,
      changePct,
      recentAvg: num(raw.recentAvg),
      baselineAvg: num(raw.baselineAvg),
      latestDate: str(raw.latestDate) || null,
    });
  }
  return rows
    .filter((r) => Math.abs(r.changePct) >= 8)
    .sort((x, y) => Math.abs(y.changePct) - Math.abs(x.changePct))
    .slice(0, 2)
    .map((r) => {
      const name = formatChokeName(r.id, lang);
      const ko = lang === "ko";
      const avg = r.recentAvg !== null ? r.recentAvg.toFixed(1) : "—";
      const baseline = r.baselineAvg !== null ? r.baselineAvg.toFixed(1) : "—";
      return {
        id: `chokepoint:${r.id}`,
        label: ko ? `${name} 통항` : `${name} transits`,
        value: `${signed(r.changePct, 1)}%`,
        detail: ko
          ? `최근 7일 일평균 ${avg}척 · 평소 기준선 ${baseline}척${r.latestDate ? ` (${r.latestDate} 기준)` : ""}`
          : `7-day average ${avg} ships/day vs baseline ${baseline}${r.latestDate ? ` (as of ${r.latestDate})` : ""}`,
        source: "IMF PortWatch",
        tone: Math.abs(r.changePct) >= 15 ? "alert" : "normal",
        url: `${base}/chokepoints`,
      } satisfies TraderAnomaly;
    });
}

/** EU 가스 저장고 — 충전율과 전일 변화, 순인출·순주입 */
function euGasAnomaly(euGas: unknown, lang: TraderLang, base: string): TraderAnomaly[] {
  if (!isObj(euGas) || euGas.ok !== true) return [];
  const eu = isObj(euGas.eu) ? euGas.eu : null;
  if (!eu || eu.ok !== true) return [];
  const fillPct = num(eu.fillPct);
  if (fillPct === null) return [];
  const change = num(eu.fillChangePctPt);
  const net = num(eu.netWithdrawalGwhD);
  const gasDay = str(eu.gasDay) || str(euGas.gasDay);
  const ko = lang === "ko";
  const parts: string[] = [];
  if (change !== null) parts.push(ko ? `전일 ${signed(change, 2)}%p` : `day change ${signed(change, 2)}%p`);
  if (net !== null) {
    const twh = Math.abs(net / 1000).toFixed(1);
    parts.push(ko ? `순${net >= 0 ? "인출" : "주입"} ${twh} TWh/일` : `net ${net >= 0 ? "withdrawal" : "injection"} ${twh} TWh/d`);
  }
  return [
    {
      id: "eu-gas",
      label: ko ? "EU 가스 저장고" : "EU gas storage",
      value: `${fillPct.toFixed(1)}%`,
      detail: `${parts.join(" · ")}${gasDay ? (ko ? ` (${gasDay} 기준)` : ` (as of ${gasDay})`) : ""}`,
      source: "Gas Infrastructure Europe (GIE)",
      tone: fillPct < 30 || (change !== null && change <= -0.5) ? "alert" : "normal",
      url: `${base}/chokepoints`,
    },
  ];
}

/** 영국·독일 전력 도매가 — 경보가 났거나 24시간 변동이 20%를 넘은 시장 */
function powerGridAnomalies(powerGrid: unknown, lang: TraderLang): TraderAnomaly[] {
  if (!isObj(powerGrid) || powerGrid.ok !== true || !Array.isArray(powerGrid.markets)) return [];
  const ko = lang === "ko";
  const out: TraderAnomaly[] = [];
  for (const raw of powerGrid.markets) {
    if (!isObj(raw)) continue;
    const id = str(raw.id);
    const price = num(raw.price);
    if (!id || price === null) continue;
    const pct = num(raw.change24hPct);
    const alerts = Array.isArray(raw.alerts) ? raw.alerts.filter((x): x is string => typeof x === "string") : [];
    const notable = alerts.length > 0 || (pct !== null && Math.abs(pct) >= 20);
    if (!notable) continue;
    const unit = str(raw.unit) || "";
    const high = num(raw.high24h);
    const low = num(raw.low24h);
    const nameKo = str(raw.nameKo) || id;
    const nameEn = str(raw.nameEn) || id;
    const alertLabels = alerts.map((x) => (ko ? POWER_ALERT_LABEL[x]?.ko ?? x : POWER_ALERT_LABEL[x]?.en ?? x)).join(", ");
    const parts: string[] = [];
    if (pct !== null) parts.push(ko ? `24시간 ${signed(pct, 1)}%` : `24h ${signed(pct, 1)}%`);
    if (high !== null && low !== null) parts.push(ko ? `당일 ${low.toFixed(2)}–${high.toFixed(2)}` : `day range ${low.toFixed(2)}–${high.toFixed(2)}`);
    if (alertLabels) parts.push(ko ? `경보 ${alertLabels}` : `alert ${alertLabels}`);
    out.push({
      id: `power:${id}`,
      label: ko ? `${nameKo} 전력 도매가` : `${nameEn} power price`,
      value: `${unit.startsWith("£") ? "£" : unit.startsWith("€") ? "€" : ""}${price.toFixed(2)}${unit.replace(/^[£€]/, "") ? `/${unit.replace(/^[£€]\//, "")}` : ""}`,
      detail: parts.join(" · "),
      source: id === "uk" ? "Elexon BMRS" : id === "de" ? "Bundesnetzagentur SMARD" : str(raw.sourceName) || "power exchange",
      tone: "alert",
      url: str(raw.sourceUrl) || null,
    });
  }
  return out.slice(0, 2);
}

type MacroSeries = {
  ok?: boolean;
  sourceId?: string;
  value?: number | null;
  change?: number | null;
  weeklyChange?: number | null;
  date?: string | null;
};

function macroSeriesOf(macroDesk: unknown, indicatorId: string): MacroSeries[] {
  if (!isObj(macroDesk) || !Array.isArray(macroDesk.indicators)) return [];
  const ind = macroDesk.indicators.find((x) => isObj(x) && x.id === indicatorId);
  if (!isObj(ind) || !Array.isArray(ind.series)) return [];
  return ind.series.filter(isObj) as MacroSeries[];
}

/** 미 연준 순유동성(WALCL − TGA − ON RRP) · MOVE · 하이일드 OAS — 기관 매크로 데스크 응답에서 */
function macroAnomalies(macroDesk: unknown, dollarLiquidity: unknown, lang: TraderLang): TraderAnomaly[] {
  const ko = lang === "ko";
  const out: TraderAnomaly[] = [];
  const liquidity = macroSeriesOf(macroDesk, "liquidity");
  const net = liquidity.find((s) => s.sourceId === "derived-net-liquidity" && s.ok !== false) ?? liquidity[0];
  if (net && isNum(net.value)) {
    const weekly = num(net.weeklyChange);
    const detailParts: string[] = [];
    if (weekly !== null) detailParts.push(ko ? `주간 ${signed(weekly, 2)}조 달러` : `weekly ${signed(weekly, 2)} tn`);
    detailParts.push(ko ? "연준 총자산 − 미 재무부 TGA − 뉴욕 연은 ON RRP" : "Fed total assets − Treasury TGA − NY Fed ON RRP");
    if (str(net.date)) detailParts.push(ko ? `(${str(net.date)} 기준)` : `(as of ${str(net.date)})`);
    out.push({
      id: "us-net-liquidity",
      label: ko ? "미 연준 순유동성" : "Fed net liquidity",
      value: `$${net.value.toFixed(2)}T`,
      detail: detailParts.join(" · "),
      source: ko ? "미 연방준비제도 · 미 재무부 · 뉴욕 연방준비은행" : "Federal Reserve · U.S. Treasury · FRB New York",
      tone: "normal",
      url: null,
    });
  } else if (isObj(dollarLiquidity) && dollarLiquidity.ok === true && isObj(dollarLiquidity.net) && dollarLiquidity.net.ok === true) {
    // 기관 매크로 데스크를 못 읽은 날 — 미 재무부 TGA·뉴욕 연은 ON RRP만이라도 사실대로 적는다
    const weeklyDrain = num(dollarLiquidity.net.weeklyDrainBn);
    const tga = isObj(dollarLiquidity.tga) ? dollarLiquidity.tga : null;
    const rrp = isObj(dollarLiquidity.rrp) ? dollarLiquidity.rrp : null;
    if (weeklyDrain !== null) {
      out.push({
        id: "us-dollar-liquidity",
        label: ko ? "달러 유동성 (TGA · ON RRP)" : "Dollar liquidity (TGA · ON RRP)",
        value: ko ? `주간 ${weeklyDrain >= 0 ? "흡수" : "공급"} $${Math.abs(weeklyDrain).toFixed(1)}B` : `weekly ${weeklyDrain >= 0 ? "drain" : "supply"} $${Math.abs(weeklyDrain).toFixed(1)}B`,
        detail: [
          tga && isNum(tga.value) ? `TGA $${tga.value.toFixed(1)}B` : null,
          rrp && isNum(rrp.value) ? `ON RRP $${rrp.value.toFixed(1)}B` : null,
        ]
          .filter(Boolean)
          .join(" · "),
        source: ko ? "미 재무부 · 뉴욕 연방준비은행" : "U.S. Treasury · FRB New York",
        tone: "normal",
        url: null,
      });
    }
  }

  const risk = macroSeriesOf(macroDesk, "risk");
  const move = risk.find((s) => s.sourceId === "yahoo-move" && s.ok !== false);
  const hy = risk.find((s) => s.sourceId === "fred-hy-oas" && s.ok !== false);
  if (move && isNum(move.value)) {
    const parts: string[] = [];
    const wk = num(move.weeklyChange);
    if (wk !== null) parts.push(ko ? `주간 ${signed(wk, 1)} 포인트` : `weekly ${signed(wk, 1)} pt`);
    if (hy && isNum(hy.value)) parts.push(ko ? `하이일드 OAS ${hy.value.toFixed(2)}%` : `high-yield OAS ${hy.value.toFixed(2)}%`);
    if (str(move.date)) parts.push(ko ? `(${str(move.date)} 기준)` : `(as of ${str(move.date)})`);
    out.push({
      id: "bond-move",
      label: ko ? "채권 변동성 MOVE" : "Bond volatility (MOVE)",
      value: move.value.toFixed(1),
      detail: parts.join(" · "),
      source: ko ? "ICE BofA MOVE 지수 · 세인트루이스 연방준비은행" : "ICE BofA MOVE Index · Federal Reserve Bank of St. Louis",
      tone: move.value >= 110 ? "alert" : "normal",
      url: null,
    });
  }
  return out;
}

type TreasuryAuction = {
  termId?: string;
  auctionDate?: string;
  bidToCover?: number | null;
  previousBidToCover?: number | null;
  bidToCoverChange?: number | null;
  weakDemand?: boolean;
  highYieldPct?: number | null;
  sourceUrl?: string;
};

/** 미 국채 입찰 — 약한 수요(응찰배율 기준 미달)가 난 만기를 먼저, 없으면 가장 최근 입찰 하나 */
function treasuryAnomalies(treasury: unknown, lang: TraderLang): TraderAnomaly[] {
  if (!isObj(treasury) || treasury.ok !== true || !Array.isArray(treasury.auctions)) return [];
  const ko = lang === "ko";
  const auctions = (treasury.auctions as unknown[]).filter(isObj) as TreasuryAuction[];
  if (auctions.length === 0) return [];
  const weak = auctions.filter((x) => x.weakDemand === true && isNum(x.bidToCover));
  const picked: TreasuryAuction[] = weak.length > 0 ? weak.slice(0, 2) : [...auctions].filter((x) => isNum(x.bidToCover)).sort((x, y) => str(y.auctionDate).localeCompare(str(x.auctionDate))).slice(0, 1);
  return picked.map((x) => {
    const term = str(x.termId);
    const btc = isNum(x.bidToCover) ? x.bidToCover.toFixed(2) : "—";
    const prev = isNum(x.previousBidToCover) ? x.previousBidToCover.toFixed(2) : null;
    const chg = num(x.bidToCoverChange);
    const hy = num(x.highYieldPct);
    const parts: string[] = [];
    if (prev !== null) parts.push(ko ? `직전 ${prev}배 대비 ${chg !== null ? signed(chg, 2) : "—"}` : `vs prior ${prev}x (${chg !== null ? signed(chg, 2) : "—"})`);
    if (x.weakDemand === true) parts.push(ko ? "약한 수요" : "weak demand");
    if (hy !== null) parts.push(ko ? `낙찰금리 ${hy.toFixed(3)}%` : `high yield ${hy.toFixed(3)}%`);
    if (str(x.auctionDate)) parts.push(ko ? `${str(x.auctionDate)} 입찰` : `auctioned ${str(x.auctionDate)}`);
    return {
      id: `treasury:${term}`,
      label: ko ? `미 국채 ${term} 입찰` : `U.S. ${term} Treasury auction`,
      value: ko ? `응찰배율 ${btc}배` : `bid-to-cover ${btc}x`,
      detail: parts.join(" · "),
      source: ko ? "미 재무부" : "U.S. Department of the Treasury",
      tone: x.weakDemand === true ? "alert" : "normal",
      url: str(x.sourceUrl) || null,
    } satisfies TraderAnomaly;
  });
}

/** 선행 물리·매크로 신호 — 읽은 원응답에서 사실만 골라 순서대로 세운다 */
export function buildAnomalies(raw: Pick<TraderIntelRaw, "portwatch" | "euGas" | "powerGrid" | "treasury" | "dollarLiquidity" | "macroDesk">, lang: TraderLang, publicBase: string): { rows: TraderAnomaly[]; state: SectionState } {
  const base = publicBase.replace(/\/+$/, "");
  // 「받았는가」는 응답 모양을 보고 가른다 — 정체 모를 객체를 받았을 때 「이상 없음」이라고 하지 않는다
  const readable = (v: unknown) => isObj(v) && (isObj(v.transits) || typeof v.ok === "boolean" || Array.isArray(v.indicators));
  const anyPayload = [raw.portwatch, raw.euGas, raw.powerGrid, raw.treasury, raw.dollarLiquidity, raw.macroDesk].some(readable);
  const rows: TraderAnomaly[] = [
    ...chokepointAnomalies(raw.portwatch, lang, base),
    ...euGasAnomaly(raw.euGas, lang, base),
    ...powerGridAnomalies(raw.powerGrid, lang),
    ...macroAnomalies(raw.macroDesk, raw.dollarLiquidity, lang),
    ...treasuryAnomalies(raw.treasury, lang),
  ];
  if (rows.length > 0) return { rows, state: "ok" };
  return { rows, state: anyPayload ? "empty" : "unavailable" };
}

/* ───────────────────────── 03 · 1차 공식 원문 (A4) ───────────────────────── */

const DISPATCH_KEY_BADGES = ["BIS", "OFAC", "DoD", "UN", "IAEA"] as const;

/** 1등급 공식 원문을 어느 기관 배지로 보여 줄지 — BIS는 연방관보 문서에 붙은 수출통제 판별로 가른다 */
export function dispatchBadgeOf(r: OfficialRecord): string {
  if (r.bisExportControl?.matched) return "BIS";
  if (r.sourceId === "unsc") return "UN";
  if (r.sourceId === "iaea") return "IAEA";
  if (r.sourceId === "dod" || r.sourceId === "dod-contracts") return "DoD";
  if (r.sourceId === "ofac" || /ofac|foreign assets control/i.test(`${r.agency} ${r.title} ${r.source}`)) return "OFAC";
  if (r.sourceId === "dsca") return "DSCA";
  if (r.sourceId === "sec") return "SEC";
  return "FR";
}

const DISPATCH_WINDOW_DAYS = 7;

/** 최근 7일 1등급 원문에서 DoD·OFAC·BIS·UN·IAEA를 고르게 하나씩, 남는 자리는 최신·급한 순으로 채운다 */
export function pickDispatches(records: readonly OfficialRecord[], now: number, publicBase: string, limit = 6): { rows: TraderDispatch[]; state: SectionState } {
  if (!Array.isArray(records)) return { rows: [], state: "unavailable" };
  const since = now - DISPATCH_WINDOW_DAYS * 86_400_000;
  const recent = records
    .filter((r) => r && r.tier === 1 && /^https?:\/\//i.test(r.sourceUrl ?? ""))
    .map((r) => ({ r, ts: Date.parse(r.publishedAt ?? "") }))
    .filter((x) => Number.isFinite(x.ts) && x.ts >= since && x.ts <= now + 3_600_000)
    .sort((x, y) => y.ts - x.ts);
  if (recent.length === 0) return { rows: [], state: "empty" };

  const ranked = recent
    .map((x, idx) => ({ ...x, idx, badge: dispatchBadgeOf(x.r) }))
    .sort((x, y) => {
      const rank = (badge: string, urgent: boolean | undefined) => (badge === "BIS" ? 0 : urgent ? 1 : badge === "FR" ? 3 : 2);
      return rank(x.badge, x.r.urgent) - rank(y.badge, y.r.urgent) || y.ts - x.ts || x.idx - y.idx;
    });

  const base = publicBase.replace(/\/+$/, "");
  const chosen: typeof ranked = [];
  const taken = new Set<string>();
  // 기관별로 하나씩 먼저 — 한 기관 문서가 목록을 다 차지하지 않게
  for (const badge of DISPATCH_KEY_BADGES) {
    const hit = ranked.find((x) => x.badge === badge && !taken.has(x.r.id));
    if (hit) {
      chosen.push(hit);
      taken.add(hit.r.id);
    }
  }
  for (const x of ranked) {
    if (chosen.length >= limit) break;
    if (taken.has(x.r.id)) continue;
    chosen.push(x);
    taken.add(x.r.id);
  }

  const rows = chosen.slice(0, limit).map((x) => ({
    id: x.r.id,
    badge: x.badge,
    agency: x.r.agency || x.r.source,
    title: x.r.title,
    date: x.r.publishedAt.slice(0, 10),
    sourceUrl: x.r.sourceUrl,
    a4Url: a4DeepLink(base, x.r.id),
    urgent: x.r.urgent === true,
  }));
  return { rows, state: "ok" };
}

/* ───────────────────────── 원응답 → 인텔 ───────────────────────── */

type PolymarketPayloadLike = { markets?: unknown };
type KalshiPayloadLike = { matches?: unknown };
type OfficialRecordsLike = { records?: unknown };

type KalshiMatch = { polymarketId?: unknown; spreadPp?: unknown; kalshiProbability?: unknown; url?: unknown };

export function buildTraderIntel(raw: TraderIntelRaw, opts: { lang: TraderLang; now: number; publicBase: string }): TraderIntel {
  const { lang, now, publicBase } = opts;

  // 01) 예측시장 급변
  const pm = isObj(raw.polymarket) ? (raw.polymarket as PolymarketPayloadLike) : null;
  const markets = pm && Array.isArray(pm.markets) ? (pm.markets as PolymarketMarket[]).filter(isObj) : null;
  let movers: TraderMover[] = [];
  let moversState: SectionState = "unavailable";
  if (markets) {
    const top = pickTopMovers(markets, 3);
    const km = isObj(raw.kalshi) ? (raw.kalshi as KalshiPayloadLike) : null;
    const matches = km && Array.isArray(km.matches) ? (km.matches as KalshiMatch[]).filter(isObj) : [];
    movers = top.map((m) => {
      const evRaw = raw.evidence[m.id];
      const evidence = evRaw && isObj(evRaw.evidence) ? (evRaw.evidence as PolymarketEvidencePayload) : null;
      const whales = evRaw && isObj(evRaw.whales) ? (evRaw.whales as PolymarketWhalesPayload) : null;
      const match = matches.find((x) => String(x.polymarketId ?? "") === m.id);
      const spreadPp = match ? num(match.spreadPp) : null;
      const kalshiP = match ? num(match.kalshiProbability) : null;
      return {
        id: m.id,
        question: m.question,
        url: m.url,
        probability: m.probability,
        change24h: m.change24h ?? 0,
        volume24h: num(m.volume24h),
        daysToClose: num(m.daysToClose),
        cause: causeForMover(evidence, whales, now, lang),
        kalshi:
          match && spreadPp !== null && kalshiP !== null && /^https?:\/\//i.test(str(match.url))
            ? { spreadPp, kalshiProbability: kalshiP, url: str(match.url) }
            : null,
      } satisfies TraderMover;
    });
    moversState = movers.length > 0 ? "ok" : "empty";
  }

  // 02) 선행 물리·매크로 신호
  const anomalies = buildAnomalies(raw, lang, publicBase);

  // 03) 1차 공식 원문
  const rec = isObj(raw.officialRecords) ? (raw.officialRecords as OfficialRecordsLike) : null;
  const records = rec && Array.isArray(rec.records) ? (rec.records as OfficialRecord[]) : null;
  const dispatches = records ? pickDispatches(records, now, publicBase) : { rows: [], state: "unavailable" as SectionState };

  return {
    lang,
    now,
    publicBase,
    movers,
    moversState,
    anomalies: anomalies.rows,
    anomaliesState: anomalies.state,
    dispatches: dispatches.rows,
    dispatchesState: dispatches.state,
  };
}

/* ───────────────────────── 렌더링 ───────────────────────── */

const COPY = {
  ko: {
    kicker: "TRADER INTELLIGENCE BRIEF",
    heading: "오늘의 트레이더 브리핑",
    note: "지난 24시간 — 예측시장 급변, 선행 물리·매크로 신호, 1차 공식 원문",
    s1k: "01 · POLYMARKET / KALSHI",
    s1t: "예측시장 24시간 급변 상위 3",
    s2k: "02 · PHYSICAL & MACRO",
    s2t: "선행 물리·매크로 신호",
    s3k: "03 · OFFICIAL DISPATCH · A4",
    s3t: "1차 공식 원문 전보",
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
    cta: "실시간 호가창·고래 알림 터미널 열기 →",
    ctaSub: "예측시장 호가창·큰손 체결·A4 공식 원문은 CrossCheckGlobe 터미널에서 실시간으로 열립니다.",
    openTerminal: "터미널 열기",
  },
  en: {
    kicker: "TRADER INTELLIGENCE BRIEF",
    heading: "Today's Trader Brief",
    note: "Last 24 hours — prediction-market moves, leading physical & macro signals, first-party official dispatches",
    s1k: "01 · POLYMARKET / KALSHI",
    s1t: "24-hour top movers",
    s2k: "02 · PHYSICAL & MACRO",
    s2t: "Leading physical & macro signals",
    s3k: "03 · OFFICIAL DISPATCH · A4",
    s3t: "First-party official dispatches",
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
    cta: "Open the live terminal — order book & whale alerts →",
    ctaSub: "Live order books, whale fills and the A4 official record open in the CrossCheckGlobe terminal.",
    openTerminal: "Open terminal",
  },
} as const;

function quietLine(text: string): string {
  return `<p ${a("quiet")}>${esc(text)}</p>`;
}

/**
 * 트레이더 브리핑 한 통을 HTML·텍스트로 만든다.
 * 세 칸이 모두 「받지 못함」이면 null — 그날은 예전 브리핑 본문만 나간다(빈 껍데기를 얹지 않는다).
 */
export function renderTraderBrief(intel: TraderIntel, publicBase: string): { text: string; html: string } | null {
  const c = COPY[intel.lang];
  const base = publicBase.replace(/\/+$/, "");
  const terminalUrl = `${base}/?enter=1`;
  const allDown =
    intel.moversState === "unavailable" &&
    intel.anomaliesState === "unavailable" &&
    intel.dispatchesState === "unavailable";
  if (allDown) return null;

  const html: string[] = [];
  const text: string[] = [];

  // 머리말
  html.push(
    `<div ${a("tHead")}>` +
      `<p ${a("tKicker")}>${esc(c.kicker)}</p>` +
      `<div ${a("tTitle")}>${esc(c.heading)}</div>` +
      `<p ${a("tNote")}>${esc(c.note)}</p>` +
      `</div>`,
  );
  text.push(`${c.kicker} — ${c.heading}`, c.note, "");

  // 01 · 예측시장
  html.push(
    `<div ${a("tSection")}><p ${a("tKicker")}>${esc(c.s1k)}</p><div ${a("tSectionTitle")}>${esc(c.s1t)}</div></div>`,
  );
  text.push(`■ ${c.s1k} — ${c.s1t}`);
  if (intel.moversState === "ok") {
    intel.movers.forEach((m, i) => {
      const up = m.change24h >= 0;
      const delta = `${up ? "▲" : "▼"} ${signed(m.change24h * 100, 1)}%p`;
      const deltaStyle = up ? a("deltaUp") : a("deltaDown");
      const topLine =
        `<span ${deltaStyle}>${esc(delta)}</span> · <strong>${esc(formatProbabilityPercent(m.probability))}</strong>` +
        (m.volume24h !== null ? ` · ${esc(fmtVolume(m.volume24h) ?? "")} ${esc(c.vol)}` : "") +
        (m.daysToClose !== null ? ` · ${esc(c.daysLeft(m.daysToClose))}` : "");
      const kalshiLine = m.kalshi
        ? `<p ${a("moverMeta")}>${esc(c.kalshi)} ${esc(formatProbabilityPercent(m.kalshi.kalshiProbability))} · ${esc(signed(m.kalshi.spreadPp, 1))}%p — <a href="${esc(m.kalshi.url)}" ${a("moverQLink")}>${esc(c.kalshi)} ↗</a></p>`
        : "";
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
        `   ${signed(m.change24h * 100, 1)}%p · ${formatProbabilityPercent(m.probability)}${m.volume24h !== null ? ` · ${fmtVolume(m.volume24h)}` : ""}${m.daysToClose !== null ? ` · ${c.daysLeft(m.daysToClose)}` : ""}`,
        `   ${c.cause}: ${m.cause.text}`,
        ...(m.kalshi ? [`   ${c.kalshi}: ${formatProbabilityPercent(m.kalshi.kalshiProbability)} (${signed(m.kalshi.spreadPp, 1)}%p) ${m.kalshi.url}`] : []),
        `   ${m.url}`,
      );
    });
  } else if (intel.moversState === "empty") {
    html.push(quietLine(c.moversEmpty));
    text.push(c.moversEmpty);
  } else {
    html.push(quietLine(c.moversDown));
    text.push(c.moversDown);
  }

  // 02 · 물리·매크로
  html.push(
    `<div ${a("tSection")}><p ${a("tKickerCyan")}>${esc(c.s2k)}</p><div ${a("tSectionTitle")}>${esc(c.s2t)}</div></div>`,
  );
  text.push("", `■ ${c.s2k} — ${c.s2t}`);
  if (intel.anomaliesState === "ok") {
    for (const row of intel.anomalies) {
      html.push(
        `<div ${a("anomRow")}>` +
          `<p ${a("anomTop")}><span ${a("anomLabel")}>${esc(row.label)}</span> <span ${a("anomValue")}>${esc(row.value)}</span></p>` +
          `<p ${a("anomDetail")}>${esc(row.detail)}</p>` +
          `<p ${a("anomSrc")}>${esc(row.source)}${row.url ? ` · <a href="${esc(row.url)}" ${a("anomSrc")}>${esc(c.openTerminal)} ↗</a>` : ""}</p>` +
          `</div>`,
      );
      text.push(`- ${row.label}: ${row.value} — ${row.detail} (${row.source})${row.url ? ` ${row.url}` : ""}`);
    }
  } else if (intel.anomaliesState === "empty") {
    html.push(quietLine(c.anomaliesEmpty));
    text.push(c.anomaliesEmpty);
  } else {
    html.push(quietLine(c.anomaliesDown));
    text.push(c.anomaliesDown);
  }

  // 03 · 공식 원문 A4
  html.push(
    `<div ${a("tSection")}><p ${a("tKicker")}>${esc(c.s3k)}</p><div ${a("tSectionTitle")}>${esc(c.s3t)}</div></div>`,
  );
  text.push("", `■ ${c.s3k} — ${c.s3t}`);
  if (intel.dispatchesState === "ok") {
    for (const d of intel.dispatches) {
      html.push(
        `<div ${a("dispRow")}>` +
          `<p ${a("dispMeta")}><span ${a("dispBadge")}>${esc(d.badge)}</span><span ${a("dispAgency")}>${esc(d.agency)} · ${esc(d.date)}</span></p>` +
          `<p ${a("dispTitle")}><a href="${esc(d.a4Url)}" ${a("dispLink")}>${esc(d.title)}</a></p>` +
          `<p ${a("dispMeta")}><a href="${esc(d.sourceUrl)}" ${a("dispAgency")}>${esc(c.sourceLink)}</a> · <a href="${esc(d.a4Url)}" ${a("dispA4")}>${esc(c.a4Link)}</a></p>` +
          `</div>`,
      );
      text.push(`- [${d.badge}] ${d.title} (${d.agency} · ${d.date})`, `  ${c.sourceLink} ${d.sourceUrl}`, `  ${c.a4Link} ${d.a4Url}`);
    }
  } else if (intel.dispatchesState === "empty") {
    html.push(quietLine(c.dispatchesEmpty));
    text.push(c.dispatchesEmpty);
  } else {
    html.push(quietLine(c.dispatchesDown));
    text.push(c.dispatchesDown);
  }

  // CTA — 실시간 터미널
  html.push(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" ${a("ctaWrap")}>` +
      `<a href="${esc(terminalUrl)}" ${a("cta")}>${esc(c.cta)}</a></td></tr></table>` +
      `<p ${a("ctaSub")}>${esc(c.ctaSub)}</p>`,
  );
  text.push("", `${c.cta}`, terminalUrl);

  return { text: text.join("\n"), html: html.join("") };
}
