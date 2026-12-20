/**
 * 실물 선행신호 ↔ 시장 반응 시차(Lead-Lag) 레이더 — 순수 계산.
 *
 * 예측시장 질문에 걸리는 «실물·거시·공식» 신호를 받아 온 피드에서만 세고,
 * 그 신호가 걸린 마켓의 24시간 변동이 아직 작은지(잠잠) 이미 같이 움직였는지(동반 반응)를 가른다.
 *
 * 지키는 것
 *  - 신호 개수는 지금 받아 온 피드에서 실제로 기준을 넘은 항목만 센다. 못 받은 피드는 0건이 아니라 빠진다.
 *  - 어느 신호가 가격을 움직였다고 단정하지 않는다. 문장은 «신호의 사실»과 «마켓의 24시간 변동»을
 *    나란히 놓는 데서 끝난다. 이유는 화면에 적은 숫자에서 읽는 몫이다.
 *  - 마켓과 신호의 연결은 지역·주체 핵심어가 실제로 겹칠 때만 한다. 「제재」처럼 일반 행위어만
 *    겹치는 연결은 버린다.
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import type { OfficialRecord } from "@/lib/officialRecords";
import { PORTWATCH_CHOKE_LABEL } from "@/lib/portWatch";
import { closeState } from "@/lib/polymarket/markets";
import {
  computeBaselineFromMean,
  computeSignalBaseline,
  type SignalBaseline,
} from "@/lib/signalBaseline";
import {
  hasVariant,
  isActionId,
  isSubjectId,
  matchKeywordIds,
  signalTheaterIds,
  subjectById,
} from "@/lib/polymarket/keywords";
import { prepareMarket, type MarketSignal } from "@/lib/polymarket/newsLinks";
import type { PolymarketMarket } from "@/lib/polymarket/types";

export type LeadLagLang = "ko" | "en";

export type LeadLagSignalKind = "chokepoint" | "energy" | "power" | "dispatch" | "frontline" | "macro" | "treasury";

export type LeadLagSignal = {
  id: string;
  kind: LeadLagSignalKind;
  /** 마켓 핵심어와 맞춰 볼 주체·행위 id */
  tags: string[];
  /** 주체 id만 (속보 매칭에 쓴다) */
  subjects: string[];
  /** 격화 행위 id만 (속보 매칭에 쓴다) */
  actions: string[];
  /** 지역 핵심어가 없는 거시·재무 신호를 질문 글과 맞출 때 쓰는 말 */
  terms: string[];
  /** 짧은 배지 — 「호르무즈 통항 −23.5%」 */
  label: string;
  /** 출처·기준일까지 적은 사실 한 줄 */
  detail: string;
  /** 인사이트 문장 앞에 붙는 사실 문장 — 「호르무즈 통항 7일 평균이 …입니다.」 */
  statement: string;
  source: string;
  /** epoch ms. 날짜만 있는 자료는 그날 00:00 UTC */
  at: number | null;
  tone: "alert" | "normal";
  /** 클수록 앞에 세운다 */
  weight: number;
  url: string | null;
  recordId?: string;
  /** 공식 문서 배지 — BIS · OFAC · DoD · DSCA · UN · IAEA */
  badge?: string;
  /**
   * 평시 대비 배수 — 해협 통과량은 30일 평균(포트워치 baselineAvg) 대비 최근 7일 평균,
   * 매크로 지표는 같은 계열의 지난 관측(history) 대비 현재 값. 없으면 null/undefined.
   */
  baseline?: SignalBaseline | null;
};

/** 이보다 덜 움직인 마켓은 «아직 잠잠»으로 본다(%p). 기존 「잠잠한 사안」 기준과 같다 */
export const LEADLAG_MUTED_PP = 2;
/** 24시간 거래대금이 이보다 작으면 잠잠한 게 아니라 거래가 없는 것이라 뺀다(달러) */
export const LEADLAG_MIN_VOLUME = 20_000;
/** 속보(전선)·정찰을 «지금»으로 볼 창(시간) */
export const LEADLAG_NEWS_WINDOW_HOURS = 6;
/** 1차 공식 문서를 «지금»으로 볼 창(일) */
export const LEADLAG_DISPATCH_WINDOW_DAYS = 7;
/** 해협 통과량이 기준선 대비 이만큼(%) 넘게 달라지면 신호 */
export const LEADLAG_CHOKEPOINT_MIN_PCT = 8;
/** 전력 도매가 24시간 변동이 이만큼(%) 넘으면 신호 */
export const LEADLAG_POWER_MIN_PCT = 20;
/** EU 가스 저장고 충전율이 이보다 낮으면 신호 */
export const LEADLAG_GAS_LOW_FILL = 30;
/** EU 가스 저장고 전일 변화가 이만큼(%p) 이하로 빠지면 신호 */
export const LEADLAG_GAS_DROP_PP = -0.5;
/** 연준 순유동성 주간 변화가 이만큼($ tn) 이상일 때만 신호로 센다 */
export const LEADLAG_MACRO_MIN_WEEKLY_TN = 0.05;
/** 한 마켓에 붙이는 신호 상한 */
export const LEADLAG_MAX_MATCHES = 4;

/** 「미국」「트럼프」만 겹치는 것은 사안 연결로 보지 않는다 — 뉴욕발 모든 문서가 붙는다 */
const GENERIC_SUBJECTS = new Set(["united-states", "trump"]);

const HOUR = 3_600_000;
const DAY = 86_400_000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const num = (v: unknown): number | null => (isNum(v) ? v : null);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

function signed(value: number, digits: number): string {
  const body = Math.abs(value).toFixed(digits);
  if (value > 0) return `+${body}`;
  if (value < 0) return `−${body}`;
  return digits > 0 ? (0).toFixed(digits) : "0";
}

export function deltaPpLabel(pp: number, en: boolean): string {
  const abs = Math.abs(pp);
  const text = Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  if (pp >= 0) return `+${text}${en ? "pp" : "%p"}`;
  return `−${text}${en ? "pp" : "%p"}`;
}

function shortTitle(title: string, max: number): string {
  const text = title.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

/* ───────────────────────── 해협 통과량 ───────────────────────── */

/** 앱 초크 id → 마켓 핵심어와 맞출 주체 id. 넓은 무대(middle-east)는 넣지 않는다 */
export const CHOKEPOINT_SIGNAL_TAGS: Record<string, readonly string[]> = {
  "choke-hormuz": ["hormuz", "iran", "oman", "qatar", "uae", "saudi", "iraq"],
  "choke-suez": ["suez", "egypt", "red-sea"],
  "choke-bab-el-mandeb": ["bab-el-mandeb", "red-sea", "yemen", "houthi"],
  "choke-malacca": ["malaysia", "singapore", "indonesia"],
  "choke-taiwan": ["taiwan-strait", "taiwan", "china"],
  "choke-panama": ["panama-canal", "venezuela"],
  "choke-bosporus": ["bosporus", "turkey", "russia", "ukraine"],
  "choke-gibraltar": ["gibraltar", "spain"],
  "choke-good-hope": ["south-africa"],
};

function chokepointSignals(portwatch: unknown, lang: LeadLagLang): LeadLagSignal[] {
  if (!isObj(portwatch) || !isObj(portwatch.transits)) return [];
  const ko = lang === "ko";
  const out: LeadLagSignal[] = [];
  for (const [id, raw] of Object.entries(portwatch.transits)) {
    if (!isObj(raw)) continue;
    const changePct = num(raw.changePct);
    if (changePct === null) continue;
    if (Math.abs(changePct) < LEADLAG_CHOKEPOINT_MIN_PCT) continue;
    const name = PORTWATCH_CHOKE_LABEL[id]
      ? PORTWATCH_CHOKE_LABEL[id][ko ? "ko" : "en"]
      : id.replace(/^choke-/, "");
    const recent = num(raw.recentAvg);
    const baselineAvg = num(raw.baselineAvg);
    const latestDate = str(raw.latestDate) || null;
    const avgText = recent !== null ? recent.toFixed(1) : null;
    const baseText = baselineAvg !== null ? baselineAvg.toFixed(1) : null;
    // 평시 대비 배수 — 최근 7일 일평균 ÷ 30일 평균(포트워치 baselineAvg)
    const baseline: SignalBaseline | null =
      recent !== null && baselineAvg !== null
        ? computeBaselineFromMean({
            current: recent,
            mean: baselineAvg,
            sampleCount: 30,
            windowDays: 30,
            minSamples: 7,
          })
        : null;
    const detail = ko
      ? `최근 7일 일평균 ${avgText ?? "—"}척 · 기준선 ${baseText ?? "—"}척 대비 ${signed(changePct, 1)}%${latestDate ? ` (${latestDate} 기준)` : ""}`
      : `7-day average ${avgText ?? "—"} ships/day vs baseline ${baseText ?? "—"} (${signed(changePct, 1)}%)${latestDate ? ` as of ${latestDate}` : ""}`;
    const statement = ko
      ? `${name} 통항 7일 평균이 기준선 ${baseText ?? "—"}척 대비 ${signed(changePct, 1)}%${avgText ? `(${avgText}척)` : ""}입니다.`
      : `${name} 7-day transit average is ${signed(changePct, 1)}% versus its baseline of ${baseText ?? "—"} ships/day${avgText ? ` (${avgText} now)` : ""}.`;
    out.push({
      id: `chokepoint:${id}`,
      kind: "chokepoint",
      tags: [...(CHOKEPOINT_SIGNAL_TAGS[id] ?? [])],
      subjects: [...(CHOKEPOINT_SIGNAL_TAGS[id] ?? [])],
      actions: [],
      terms: [],
      label: ko ? `${name} 통항 ${signed(changePct, 1)}%` : `${name} transits ${signed(changePct, 1)}%`,
      detail,
      statement,
      source: "IMF PortWatch",
      at: latestDate ? Date.parse(`${latestDate}T00:00:00Z`) : null,
      tone: Math.abs(changePct) >= 15 ? "alert" : "normal",
      weight: Math.abs(changePct),
      url: null,
      baseline,
    });
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, 4);
}

/* ───────────────────────── EU 가스 저장고 ───────────────────────── */

const EU_GAS_TAGS = ["europe", "germany", "france", "italy", "netherlands"];

function euGasSignals(euGas: unknown, lang: LeadLagLang): LeadLagSignal[] {
  if (!isObj(euGas) || euGas.ok !== true) return [];
  const eu = isObj(euGas.eu) ? euGas.eu : null;
  if (!eu || eu.ok !== true) return [];
  const fillPct = num(eu.fillPct);
  if (fillPct === null) return [];
  const change = num(eu.fillChangePctPt);
  const net = num(eu.netWithdrawalGwhD);
  const gasDay = str(eu.gasDay) || str(euGas.gasDay) || null;
  const low = fillPct < LEADLAG_GAS_LOW_FILL;
  const dropping = change !== null && change <= LEADLAG_GAS_DROP_PP;
  if (!low && !dropping) return [];
  const ko = lang === "ko";
  const twh = net !== null ? (Math.abs(net) / 1000).toFixed(1) : null;
  const parts: string[] = [];
  if (change !== null) parts.push(ko ? `전일 ${signed(change, 2)}%p` : `day change ${signed(change, 2)}%p`);
  if (net !== null && twh !== null) {
    parts.push(
      ko
        ? `순${net >= 0 ? "인출" : "주입"} ${twh} TWh/일`
        : `net ${net >= 0 ? "withdrawal" : "injection"} ${twh} TWh/d`,
    );
  }
  const statementParts: string[] = [];
  if (change !== null) {
    if (ko) {
      statementParts.push(
        change < 0
          ? `EU 가스 저장고가 ${fillPct.toFixed(1)}%로 전일 대비 ${signed(change, 2)}%p 빠졌습니다.`
          : change > 0
            ? `EU 가스 저장고가 ${fillPct.toFixed(1)}%로 전일 대비 ${signed(change, 2)}%p 올랐습니다.`
            : `EU 가스 저장고가 ${fillPct.toFixed(1)}%로 전일과 같습니다.`,
      );
    } else {
      statementParts.push(
        `EU gas storage sits at ${fillPct.toFixed(1)}%, ${signed(change, 2)}pp ${change < 0 ? "lower" : change > 0 ? "higher" : "flat"} than the prior day.`,
      );
    }
  } else {
    statementParts.push(ko ? `EU 가스 저장고가 ${fillPct.toFixed(1)}%입니다.` : `EU gas storage sits at ${fillPct.toFixed(1)}%.`);
  }
  return [
    {
      id: "energy:eu-gas",
      kind: "energy",
      tags: [...EU_GAS_TAGS],
      subjects: [...EU_GAS_TAGS],
      actions: [],
      terms: [],
      label: ko
        ? `EU 가스 저장고 ${fillPct.toFixed(1)}%${change !== null ? ` (${signed(change, 2)}%p)` : ""}`
        : `EU gas storage ${fillPct.toFixed(1)}%${change !== null ? ` (${signed(change, 2)}pp)` : ""}`,
      detail: `${parts.join(" · ")}${gasDay ? (ko ? ` (${gasDay} 기준)` : ` as of ${gasDay}`) : ""}`,
      statement: statementParts.join(" "),
      source: "Gas Infrastructure Europe (GIE)",
      at: gasDay ? Date.parse(`${gasDay}T00:00:00Z`) : null,
      tone: "alert",
      weight: 12 + Math.abs(change ?? 0) * 5 + (low ? LEADLAG_GAS_LOW_FILL - fillPct : 0),
      url: null,
    },
  ];
}

/* ───────────────────────── 영국·독일 전력 도매가 ───────────────────────── */

const POWER_ALERT_LABEL: Record<string, { ko: string; en: string }> = {
  spike: { ko: "급등", en: "spike" },
  jump: { ko: "급변", en: "jump" },
  negative: { ko: "음의 가격", en: "negative" },
};

function powerGridSignals(powerGrid: unknown, lang: LeadLagLang): LeadLagSignal[] {
  if (!isObj(powerGrid) || powerGrid.ok !== true || !Array.isArray(powerGrid.markets)) return [];
  const ko = lang === "ko";
  const out: LeadLagSignal[] = [];
  for (const raw of powerGrid.markets) {
    if (!isObj(raw)) continue;
    const id = str(raw.id);
    const price = num(raw.price);
    if (!id || price === null) continue;
    const pct = num(raw.change24hPct);
    const alerts = Array.isArray(raw.alerts) ? raw.alerts.filter((x): x is string => typeof x === "string") : [];
    if (alerts.length === 0 && !(pct !== null && Math.abs(pct) >= LEADLAG_POWER_MIN_PCT)) continue;
    const unit = str(raw.unit) || "";
    const high = num(raw.high24h);
    const low = num(raw.low24h);
    const nameKo = str(raw.nameKo) || str(raw.nameEn) || id;
    const nameEn = str(raw.nameEn) || str(raw.nameKo) || id;
    const name = ko ? nameKo : nameEn;
    const alertLabels = alerts
      .map((x) => (ko ? POWER_ALERT_LABEL[x]?.ko ?? x : POWER_ALERT_LABEL[x]?.en ?? x))
      .join(", ");
    const currency = unit.startsWith("£") ? "£" : unit.startsWith("€") ? "€" : "";
    const unitBody = unit.replace(/^[£€]/, "");
    const priceText = `${currency}${price.toFixed(2)}${unitBody}`;
    const detailParts: string[] = [];
    if (pct !== null) detailParts.push(ko ? `24시간 ${signed(pct, 1)}%` : `24h ${signed(pct, 1)}%`);
    if (high !== null && low !== null) {
      detailParts.push(ko ? `당일 ${low.toFixed(2)}–${high.toFixed(2)}` : `day range ${low.toFixed(2)}–${high.toFixed(2)}`);
    }
    if (alertLabels) detailParts.push(ko ? `경보 ${alertLabels}` : `alert ${alertLabels}`);
    const source = id === "uk" ? "Elexon BMRS" : id === "de" ? "Bundesnetzagentur SMARD" : str(raw.sourceName) || "power exchange";
    const statement =
      pct !== null
        ? ko
          ? `${name} 전력 도매가가 ${priceText}로 24시간 ${signed(pct, 1)}% ${pct >= 0 ? "올랐습니다" : "내렸습니다"}.`
          : `${name} wholesale power price is ${priceText}, ${signed(pct, 1)}% over 24 hours.`
        : ko
          ? `${name} 전력 도매가가 ${priceText}로 경보(${alertLabels}) 상태입니다.`
          : `${name} wholesale power price is ${priceText}, with an alert (${alertLabels}).`;
    const tags = id === "uk" ? ["united-kingdom", "europe"] : id === "de" ? ["germany", "europe"] : ["europe"];
    const at = Date.parse(str(raw.observedAt) || "");
    out.push({
      id: `power:${id}`,
      kind: "power",
      tags,
      subjects: tags,
      actions: [],
      terms: [],
      label: ko
        ? `${name} 전력 도매가 ${priceText}${pct !== null ? ` (${signed(pct, 1)}%)` : ""}`
        : `${nameEn} power ${priceText}${pct !== null ? ` (${signed(pct, 1)}%)` : ""}`,
      detail: detailParts.join(" · "),
      statement,
      source,
      at: Number.isFinite(at) ? at : null,
      tone: "alert",
      weight: (pct !== null ? Math.abs(pct) : LEADLAG_POWER_MIN_PCT) + alerts.length * 5,
      url: str(raw.sourceUrl) || null,
    });
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, 2);
}

/* ───────────────────────── 1차 공식 문서 (A4) ───────────────────────── */

const DISPATCH_KEY_BADGES = new Set(["BIS", "OFAC", "DoD", "DSCA", "UN", "IAEA"]);

export function dispatchBadgeOf(r: OfficialRecord): string {
  if (r.bisExportControl?.matched) return "BIS";
  if (r.sourceId === "unsc") return "UN";
  if (r.sourceId === "iaea") return "IAEA";
  if (r.sourceId === "dod" || r.sourceId === "dod-contracts") return "DoD";
  if (r.sourceId === "dsca") return "DSCA";
  if (r.sourceId === "ofac" || /ofac|foreign assets control/i.test(`${r.agency} ${r.title} ${r.source}`)) return "OFAC";
  if (r.sourceId === "sec") return "SEC";
  return "FR";
}

const DISPATCH_BADGE_TAGS: Record<string, readonly string[]> = {
  BIS: ["export-control", "bis", "sanctions"],
  OFAC: ["sanctions", "ofac"],
  DoD: ["defense", "dod"],
  DSCA: ["defense", "arms-sales", "dsca"],
  UN: ["un", "sanctions", "nuclear"],
  IAEA: ["iaea", "nuclear"],
};

const DISPATCH_AGENCY_KO: Record<string, string> = {
  BIS: "미 상무부 산업안보국(BIS)",
  OFAC: "미 재무부 해외자산통제국(OFAC)",
  DoD: "미 국방부",
  DSCA: "미 국방안보협력국(DSCA)",
  UN: "유엔 안전보장이사회",
  IAEA: "국제원자력기구(IAEA)",
};

const DISPATCH_AGENCY_EN: Record<string, string> = {
  BIS: "the U.S. Commerce Department's BIS",
  OFAC: "the U.S. Treasury's OFAC",
  DoD: "the U.S. DoD",
  DSCA: "the U.S. DSCA",
  UN: "the UN Security Council",
  IAEA: "the IAEA",
};

/** ISO2 국가 코드 → 마켓 핵심어 주체 id (물리 신호의 지역→자산 연결도 같은 표를 쓴다) */
export const COUNTRY_SUBJECT_IDS: Record<string, string> = {
  IR: "iran",
  IL: "israel",
  PS: "palestine",
  LB: "lebanon",
  SY: "syria",
  YE: "yemen",
  SA: "saudi",
  AE: "uae",
  QA: "qatar",
  KW: "kuwait",
  IQ: "iraq",
  TR: "turkey",
  EG: "egypt",
  JO: "jordan",
  BH: "bahrain",
  OM: "oman",
  UA: "ukraine",
  RU: "russia",
  BY: "belarus",
  CN: "china",
  TW: "taiwan",
  KP: "north-korea",
  KR: "south-korea",
  JP: "japan",
  IN: "india",
  PK: "pakistan",
  AF: "afghanistan",
  VE: "venezuela",
  CU: "cuba",
  MX: "mexico",
  CA: "canada",
  BR: "brazil",
  AR: "argentina",
  CL: "chile",
  CO: "colombia",
  GB: "united-kingdom",
  DE: "germany",
  FR: "france",
  IT: "italy",
  ES: "spain",
  NL: "netherlands",
  PL: "poland",
  SD: "sudan",
  LY: "libya",
  NG: "nigeria",
  KE: "kenya",
  ET: "ethiopia",
  SO: "somalia",
  AU: "australia",
  NZ: "new-zealand",
  PH: "philippines",
  VN: "vietnam",
  TH: "thailand",
  ID: "indonesia",
  MY: "malaysia",
  SG: "singapore",
  MM: "myanmar",
  BD: "bangladesh",
  LK: "sri-lanka",
  GE: "georgia",
  AM: "armenia",
  AZ: "azerbaijan",
  KZ: "kazakhstan",
};

/** 문서에서 마켓 핵심어와 맞출 주체 id를 모은다 — 본문 핵심어 + 국가 코드 + 배지 */
export function dispatchRecordTags(record: OfficialRecord, badge: string): { tags: string[]; subjects: string[] } {
  const text = `${record.title} ${record.summary ?? ""} ${record.excerpt ?? ""} ${record.agency ?? ""}`;
  const tags = new Set<string>(matchKeywordIds(text));
  for (const code of Array.isArray(record.countries) ? record.countries : []) {
    const mapped = COUNTRY_SUBJECT_IDS[code];
    if (mapped) tags.add(mapped);
  }
  for (const tag of DISPATCH_BADGE_TAGS[badge] ?? []) tags.add(tag);
  const all = [...tags];
  return { tags: all, subjects: all.filter((id) => isSubjectId(id)) };
}

function officialRecordList(raw: unknown): OfficialRecord[] | null {
  if (Array.isArray(raw)) return raw.filter((x): x is OfficialRecord => isObj(x));
  if (isObj(raw) && Array.isArray(raw.records)) {
    return raw.records.filter((x): x is OfficialRecord => isObj(x));
  }
  return null;
}

function dispatchSignals(officialRecords: unknown, now: number, lang: LeadLagLang): LeadLagSignal[] {
  const ko = lang === "ko";
  const records = officialRecordList(officialRecords);
  if (!records) return [];
  const since = now - LEADLAG_DISPATCH_WINDOW_DAYS * DAY;
  const rows: LeadLagSignal[] = [];
  const seen = new Set<string>();
  for (const r of records) {
    if (!r || r.tier !== 1 || !/^https?:\/\//i.test(r.sourceUrl ?? "")) continue;
    const badge = dispatchBadgeOf(r);
    if (!DISPATCH_KEY_BADGES.has(badge)) continue;
    const ts = Date.parse(r.publishedAt ?? "");
    if (!Number.isFinite(ts) || ts < since || ts > now + HOUR) continue;
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    const { tags, subjects } = dispatchRecordTags(r, badge);
    const date = r.publishedAt.slice(0, 10);
    const title = shortTitle(r.title, 60);
    const agencyKo = DISPATCH_AGENCY_KO[badge] ?? r.agency ?? r.source;
    const agencyEn = DISPATCH_AGENCY_EN[badge] ?? r.agency ?? r.source;
    const statement = ko
      ? `${agencyKo}가 ${date}에 「${title}」 문서를 냈습니다.`
      : `${agencyEn.charAt(0).toUpperCase()}${agencyEn.slice(1)} published “${title}” on ${date}.`;
    rows.push({
      id: `dispatch:${r.id}`,
      kind: "dispatch",
      tags,
      subjects,
      actions: tags.filter((id) => isActionId(id)),
      terms: [],
      label: `[${badge}] ${shortTitle(r.title, 48)}`,
      detail: `${r.agency || r.source} · ${date}${r.urgent ? (ko ? " · 긴급" : " · urgent") : ""}`,
      statement,
      source: r.agency || r.source,
      at: ts,
      tone: r.urgent === true ? "alert" : "normal",
      // 2026-12-21 — 오래된 공식 보도자료가 실시간 실물 신호를 덮지 않게 기준 무게를 낮춘다.
      weight: (r.urgent === true ? 26 : 14) + (badge === "BIS" ? 8 : badge === "DSCA" || badge === "DoD" ? 4 : 0),
      url: r.sourceUrl,
      recordId: r.id,
      badge,
    });
  }
  return rows.sort((a, b) => b.weight - a.weight || (b.at ?? 0) - (a.at ?? 0)).slice(0, 12);
}

/* ───────────────────────── 거시·재무 신호 ───────────────────────── */

const MACRO_TERMS = [
  "federal reserve",
  "fed",
  "interest rate",
  "rate cut",
  "rate hike",
  "inflation",
  "recession",
  "liquidity",
  "dollar",
];
const TREASURY_TERMS = ["treasury", "auction", "bond", "yield", "debt ceiling"];

type MacroSeries = {
  ok?: boolean;
  sourceId?: string;
  value?: number | null;
  weeklyChange?: number | null;
  date?: string | null;
  /** 지난 관측 시계열 — /api/macro-desk가 함께 보낸다 */
  history?: unknown;
  stats?: unknown;
};

/**
 * 매크로 계열의 지난 관측(history) → 평시 대비 배수.
 * 마지막 점(현재 값)은 기준선 표본에서 빼고, 표본이 7개 미만이면 collecting.
 */
function macroSeriesBaseline(series: MacroSeries | undefined, current: number | null): SignalBaseline | null {
  if (!series || current === null) return null;
  const rawHistory = Array.isArray(series.history) ? series.history : [];
  const points = rawHistory
    .filter(isObj)
    .map((p) => ({ date: str(p.date), value: num(p.value) }))
    .filter((p): p is { date: string; value: number } => p.date !== "" && p.value !== null)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const latestDate = points.length > 0 ? points[points.length - 1]!.date : null;
  const samples = points.filter((p) => p.date !== latestDate).map((p) => p.value);
  const stats = isObj(series.stats) ? series.stats : null;
  const windowParam = stats ? num(stats.windowDays) : null;
  const windowDays = windowParam !== null && windowParam > 0 ? Math.round(windowParam) : 90;
  return computeSignalBaseline({ current, samples, windowDays, minSamples: 7 });
}

function macroSeriesOf(macroDesk: unknown, indicatorId: string): MacroSeries[] {
  if (!isObj(macroDesk) || !Array.isArray(macroDesk.indicators)) return [];
  const ind = macroDesk.indicators.find((x) => isObj(x) && x.id === indicatorId);
  if (!isObj(ind) || !Array.isArray(ind.series)) return [];
  return ind.series.filter(isObj) as MacroSeries[];
}

function macroSignals(macroDesk: unknown, dollarLiquidity: unknown, lang: LeadLagLang): LeadLagSignal[] {
  const ko = lang === "ko";
  const out: LeadLagSignal[] = [];
  const liquidity = macroSeriesOf(macroDesk, "liquidity");
  const net = liquidity.find((s) => s.sourceId === "derived-net-liquidity" && s.ok !== false) ?? liquidity[0];
  const weekly = net ? num(net.weeklyChange) : null;
  if (net && isNum(net.value) && weekly !== null && Math.abs(weekly) >= LEADLAG_MACRO_MIN_WEEKLY_TN) {
    const value = net.value;
    const date = str(net.date) || null;
    const statement = ko
      ? `연준 순유동성이 주간 ${Math.abs(weekly).toFixed(2)}조 달러 ${weekly < 0 ? "줄어" : "늘어"} ${value.toFixed(2)}조 달러입니다${date ? `(${date} 기준)` : ""}.`
      : `Fed net liquidity is $${value.toFixed(2)}T, ${weekly < 0 ? "down" : "up"} $${Math.abs(weekly).toFixed(2)}T on the week${date ? ` (as of ${date})` : ""}.`;
    out.push({
      id: "macro:net-liquidity",
      kind: "macro",
      tags: [],
      subjects: [],
      actions: [],
      terms: [...MACRO_TERMS],
      label: ko
        ? `연준 순유동성 주간 ${weekly >= 0 ? "+" : "−"}$${Math.abs(weekly).toFixed(2)}T`
        : `Fed net liquidity ${weekly >= 0 ? "+" : "−"}$${Math.abs(weekly).toFixed(2)}T w/w`,
      detail: ko
        ? `순유동성 $${value.toFixed(2)}T · 연준 총자산 − 미 재무부 TGA − 뉴욕 연은 ON RRP${date ? ` (${date} 기준)` : ""}`
        : `Net liquidity $${value.toFixed(2)}T · Fed assets − Treasury TGA − NY Fed ON RRP${date ? ` as of ${date}` : ""}`,
      statement,
      source: ko ? "미 연방준비제도 · 미 재무부 · 뉴욕 연방준비은행" : "Federal Reserve · U.S. Treasury · FRB New York",
      at: date ? Date.parse(`${date}T00:00:00Z`) : null,
      tone: weekly < 0 ? "alert" : "normal",
      weight: Math.abs(weekly) * 100,
      url: null,
      baseline: macroSeriesBaseline(net, value),
    });
  } else if (isObj(dollarLiquidity) && dollarLiquidity.ok === true && isObj(dollarLiquidity.net) && dollarLiquidity.net.ok === true) {
    const drain = num(dollarLiquidity.net.weeklyDrainBn);
    if (drain !== null && Math.abs(drain) >= 50) {
      const statement = ko
        ? `달러 유동성이 주간 $${Math.abs(drain).toFixed(1)}B ${drain >= 0 ? "흡수됐습니다" : "공급됐습니다"}(TGA·ON RRP 기준).`
        : `Dollar liquidity ${drain >= 0 ? "drained" : "supplied"} $${Math.abs(drain).toFixed(1)}B over the week (TGA · ON RRP).`;
      out.push({
        id: "macro:dollar-liquidity",
        kind: "macro",
        tags: [],
        subjects: [],
        actions: [],
        terms: [...MACRO_TERMS],
        label: ko
          ? `달러 유동성 주간 ${drain >= 0 ? "흡수" : "공급"} $${Math.abs(drain).toFixed(1)}B`
          : `Dollar liquidity ${drain >= 0 ? "drain" : "supply"} $${Math.abs(drain).toFixed(1)}B w/w`,
        detail: ko ? "미 재무부 TGA · 뉴욕 연은 ON RRP" : "U.S. Treasury TGA · NY Fed ON RRP",
        statement,
        source: ko ? "미 재무부 · 뉴욕 연방준비은행" : "U.S. Treasury · FRB New York",
        at: null,
        tone: drain >= 0 ? "alert" : "normal",
        weight: Math.abs(drain) / 10,
        url: null,
      });
    }
  }

  const risk = macroSeriesOf(macroDesk, "risk");
  const move = risk.find((s) => s.sourceId === "yahoo-move" && s.ok !== false);
  if (move && isNum(move.value) && move.value >= 110) {
    const week = num(move.weeklyChange);
    const date = str(move.date) || null;
    out.push({
      id: "macro:move",
      kind: "macro",
      tags: [],
      subjects: [],
      actions: [],
      terms: [...MACRO_TERMS],
      label: ko ? `채권 변동성 MOVE ${move.value.toFixed(1)}` : `Bond volatility MOVE ${move.value.toFixed(1)}`,
      detail: ko
        ? `주간 ${week !== null ? `${signed(week, 1)} 포인트` : "—"} · 스트레스 경계 110${date ? ` (${date} 기준)` : ""}`
        : `weekly ${week !== null ? `${signed(week, 1)} pt` : "—"} · stress line 110${date ? ` as of ${date}` : ""}`,
      statement: ko
        ? `채권 변동성 MOVE가 ${move.value.toFixed(1)}로 스트레스 경계 110을 넘었습니다.`
        : `The bond volatility index MOVE is ${move.value.toFixed(1)}, above the 110 stress line.`,
      source: ko ? "ICE BofA MOVE 지수 · 세인트루이스 연방준비은행" : "ICE BofA MOVE Index · Federal Reserve Bank of St. Louis",
      at: date ? Date.parse(`${date}T00:00:00Z`) : null,
      tone: "alert",
      weight: 20 + (move.value - 110),
      url: null,
      baseline: macroSeriesBaseline(move, move.value),
    });
  }
  const hy = risk.find((s) => s.sourceId === "fred-hy-oas" && s.ok !== false);
  if (hy && isNum(hy.value) && hy.value >= 4) {
    const date = str(hy.date) || null;
    out.push({
      id: "macro:hy-oas",
      kind: "macro",
      tags: [],
      subjects: [],
      actions: [],
      terms: [...MACRO_TERMS],
      label: ko ? `하이일드 OAS ${hy.value.toFixed(2)}%` : `High-yield OAS ${hy.value.toFixed(2)}%`,
      detail: ko
        ? `스트레스 경계 4.0%${date ? ` · ${date} 기준` : ""}`
        : `stress line 4.0%${date ? ` · as of ${date}` : ""}`,
      statement: ko
        ? `미국 하이일드 채권 스프레드(OAS)가 ${hy.value.toFixed(2)}%로 스트레스 경계 4.0%를 넘었습니다.`
        : `The U.S. high-yield OAS spread is ${hy.value.toFixed(2)}%, above the 4.0% stress line.`,
      source: ko ? "세인트루이스 연방준비은행 (FRED)" : "Federal Reserve Bank of St. Louis (FRED)",
      at: date ? Date.parse(`${date}T00:00:00Z`) : null,
      tone: "alert",
      weight: 20 + (hy.value - 4) * 10,
      url: null,
      baseline: macroSeriesBaseline(hy, hy.value),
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

function treasurySignals(treasury: unknown, lang: LeadLagLang): LeadLagSignal[] {
  if (!isObj(treasury) || treasury.ok !== true || !Array.isArray(treasury.auctions)) return [];
  const ko = lang === "ko";
  const weak = (treasury.auctions as unknown[])
    .filter(isObj)
    .map((x) => x as TreasuryAuction)
    .filter((x) => x.weakDemand === true && isNum(x.bidToCover));
  return weak.slice(0, 2).map((x) => {
    const term = str(x.termId);
    const btc = x.bidToCover as number;
    const prev = num(x.previousBidToCover);
    const chg = num(x.bidToCoverChange);
    const hy = num(x.highYieldPct);
    const date = str(x.auctionDate);
    const parts: string[] = [];
    if (prev !== null) parts.push(ko ? `직전 ${prev.toFixed(2)}배 대비 ${chg !== null ? signed(chg, 2) : "—"}` : `vs prior ${prev.toFixed(2)}x (${chg !== null ? signed(chg, 2) : "—"})`);
    if (hy !== null) parts.push(ko ? `낙찰금리 ${hy.toFixed(3)}%` : `high yield ${hy.toFixed(3)}%`);
    if (date) parts.push(ko ? `${date} 입찰` : `auctioned ${date}`);
    return {
      id: `treasury:${term}`,
      kind: "treasury" as const,
      tags: [],
      subjects: [],
      actions: [],
      terms: [...TREASURY_TERMS],
      label: ko ? `미 국채 ${term} 입찰 약한 수요` : `U.S. ${term} auction weak demand`,
      detail: parts.join(" · "),
      statement: ko
        ? `미 국채 ${term} 입찰의 응찰배율이 ${btc.toFixed(2)}배${prev !== null ? `로 직전 ${prev.toFixed(2)}배보다 낮은` : "로"} 약한 수요였습니다.`
        : `The U.S. ${term} Treasury auction drew weak demand at a ${btc.toFixed(2)}x bid-to-cover${prev !== null ? `, below the prior ${prev.toFixed(2)}x` : ""}.`,
      source: ko ? "미 재무부" : "U.S. Department of the Treasury",
      at: date ? Date.parse(`${date}T00:00:00Z`) : null,
      tone: "alert" as const,
      weight: 25,
      url: str(x.sourceUrl) || null,
    };
  });
}

/* ───────────────────────── 속보(전선 격화) 신호 ───────────────────────── */

/** 격화 쪽 행위만 전선 속보로 친다 */
export const ESCALATION_ACTIONS: ReadonlySet<string> = new Set([
  "strike",
  "attack",
  "invade",
  "blockade",
  "sanctions",
  "closure",
  "airspace",
  "missile",
  "drone",
  "cyber",
  "troops",
  "drill",
  "military-action",
  "nuclear",
  "regime-fall",
]);

export type LeadLagNewsItem = {
  id?: string;
  title: string;
  /** epoch ms */
  at: number;
  source: string | null;
  /** 제목·본문·원문을 합친 매칭 글 */
  text?: string;
};

function ageLabel(at: number, now: number, en: boolean): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 1) return en ? "just now" : "방금";
  if (minutes < 60) return en ? `${minutes}m ago` : `${minutes}분 전`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return en ? `${hours}h ago` : `${hours}시간 전`;
  const days = Math.round(hours / 24);
  return en ? `${days}d ago` : `${days}일 전`;
}

function frontlineSignals(news: readonly LeadLagNewsItem[] | undefined, now: number, lang: LeadLagLang): LeadLagSignal[] {
  if (!news || news.length === 0) return [];
  const ko = lang === "ko";
  const since = now - LEADLAG_NEWS_WINDOW_HOURS * HOUR;
  const out: LeadLagSignal[] = [];
  for (const item of news) {
    if (!item || !Number.isFinite(item.at) || item.at < since || item.at > now + 10 * 60_000) continue;
    const title = (item.title ?? "").trim();
    if (!title) continue;
    const text = item.text && item.text.trim() ? item.text : title;
    const ids = matchKeywordIds(text);
    const subjects = ids.filter((id) => isSubjectId(id));
    const actions = ids.filter((id) => ESCALATION_ACTIONS.has(id));
    if (subjects.length === 0 || actions.length === 0) continue;
    const source = item.source ? item.source.trim() : null;
    const age = ageLabel(item.at, now, !ko);
    const short = shortTitle(title, 64);
    const statement = ko
      ? `${source ?? "속보"}가 ${age}에 「${short}」를 보도했습니다.`
      : `${source ?? "A report"} carried “${short}” ${age}.`;
    const recency = Math.max(0, 1 - (now - item.at) / (LEADLAG_NEWS_WINDOW_HOURS * HOUR));
    out.push({
      id: `frontline:${item.id ?? `${item.at}:${title.slice(0, 24)}`}`,
      kind: "frontline",
      tags: ids,
      subjects,
      actions,
      terms: [],
      label: `${source ?? (ko ? "속보" : "Report")} · ${shortTitle(title, 44)}`,
      detail: `${source ?? (ko ? "출처 미상" : "source unknown")} · ${age}`,
      statement,
      source: source ?? (ko ? "속보" : "Report"),
      at: item.at,
      tone: "alert",
      weight: 18 + actions.length * 4 + recency * 8,
      url: null,
    });
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, 8);
}

/* ───────────────────────── 원응답 → 신호 ───────────────────────── */

export type LeadLagRaw = {
  portwatch: unknown;
  euGas: unknown;
  powerGrid: unknown;
  macroDesk: unknown;
  dollarLiquidity: unknown;
  treasury: unknown;
  officialRecords: unknown;
};

export const EMPTY_LEADLAG_RAW: LeadLagRaw = {
  portwatch: null,
  euGas: null,
  powerGrid: null,
  macroDesk: null,
  dollarLiquidity: null,
  treasury: null,
  officialRecords: null,
};

export type BuildLeadLagArgs = {
  now: number;
  lang: LeadLagLang;
  news?: readonly LeadLagNewsItem[];
};

export function buildLeadLagSignals(raw: LeadLagRaw, { now, lang, news }: BuildLeadLagArgs): LeadLagSignal[] {
  const physical: LeadLagSignal[] = [
    ...chokepointSignals(raw.portwatch, lang),
    ...euGasSignals(raw.euGas, lang),
    ...powerGridSignals(raw.powerGrid, lang),
    ...macroSignals(raw.macroDesk, raw.dollarLiquidity, lang),
    ...treasurySignals(raw.treasury, lang),
    ...dispatchSignals(raw.officialRecords, now, lang),
  ];
  const all = [...physical, ...frontlineSignals(news, now, lang)];
  const seen = new Set<string>();
  const out: LeadLagSignal[] = [];
  for (const sig of all.sort((a, b) => b.weight - a.weight || (b.at ?? 0) - (a.at ?? 0))) {
    if (seen.has(sig.id)) continue;
    seen.add(sig.id);
    out.push(sig);
  }
  return out;
}

/* ───────────────────────── 마켓 매칭 ───────────────────────── */

export type MarketLeadLagState = "muted" | "priced-in";

export type MarketLeadLag = {
  market: PolymarketMarket;
  /** 24시간 변동(%p) */
  deltaPp: number;
  state: MarketLeadLagState;
  signals: LeadLagSignal[];
  count: number;
  /** 「선행신호 2건 · 시장 +1.1%p」 / 「동반 반응 · 시장 +6.4%p」 */
  badge: string;
  /** 숫자에서 바로 읽히는 사실 두 문장 */
  insight: string;
};

export type PreparedMarketTags = { ids: Set<string>; lower: string; signal: MarketSignal };

export function prepareMarketTags(market: PolymarketMarket): PreparedMarketTags {
  const { signal } = prepareMarket(market);
  const ids = new Set<string>(signal.ids);
  for (const id of Array.isArray(market.keywordIds) ? market.keywordIds : []) ids.add(id);
  if (market.theater) for (const id of signalTheaterIds(market.theater)) ids.add(id);
  const lower = `${market.question ?? ""} ${market.eventTitle ?? ""} ${market.tags ?? ""}`.toLowerCase();
  return { ids, lower, signal };
}

/** 신호 하나가 이 마켓에 «사안으로» 걸리는가 */
export function signalMatchesMarketPrepared(sig: LeadLagSignal, prepared: PreparedMarketTags): boolean {
  const { ids, lower } = prepared;
  if (sig.kind === "frontline") {
    const subjectHit = sig.subjects.some((id) => !GENERIC_SUBJECTS.has(id) && ids.has(id));
    const actionHit = sig.actions.some((id) => ids.has(id));
    return subjectHit && actionHit;
  }
  if (sig.kind === "dispatch" || sig.kind === "chokepoint" || sig.kind === "energy" || sig.kind === "power") {
    // 지역·주체가 실제로 겹쳐야 한다. 「제재」 같은 행위어만 겹치는 연결은 버린다
    return sig.subjects.some((id) => !GENERIC_SUBJECTS.has(id) && ids.has(id));
  }
  // 거시·재무 신호는 지역 주체가 없어 질문 글의 말로 맞춘다
  return sig.terms.some((term) => hasVariant(lower, term));
}

export function marketMatchesSignal(market: PolymarketMarket, sig: LeadLagSignal): boolean {
  return signalMatchesMarketPrepared(sig, prepareMarketTags(market));
}

/** 공식 문서 한 건이 이 마켓에 사안으로 걸리는가 — 주체 핵심어가 실제로 겹쳐야 한다 */
export function dispatchRecordMatchesMarket(market: PolymarketMarket, record: OfficialRecord): boolean {
  const badge = dispatchBadgeOf(record);
  const { subjects } = dispatchRecordTags(record, badge);
  const prepared = prepareMarketTags(market);
  return subjects.some((id) => !GENERIC_SUBJECTS.has(id) && prepared.ids.has(id));
}

export function signalsForMarket(
  market: PolymarketMarket,
  signals: readonly LeadLagSignal[],
  max: number = LEADLAG_MAX_MATCHES,
): LeadLagSignal[] {
  if (max <= 0) return [];
  const prepared = prepareMarketTags(market);
  const matched: Array<{ sig: LeadLagSignal; index: number }> = [];
  signals.forEach((sig, index) => {
    if (signalMatchesMarketPrepared(sig, prepared)) matched.push({ sig, index });
  });
  matched.sort((a, b) => b.sig.weight - a.sig.weight || (b.sig.at ?? 0) - (a.sig.at ?? 0) || a.index - b.index);
  return matched.slice(0, max).map((x) => x.sig);
}

export function isLeadLagMarketCandidate(market: PolymarketMarket, now: number): boolean {
  if (typeof market.change24h !== "number" || !Number.isFinite(market.change24h)) return false;
  if (typeof market.volume24h !== "number" || !Number.isFinite(market.volume24h)) return false;
  if (market.volume24h < LEADLAG_MIN_VOLUME) return false;
  if (closeState(market.endDate, now) === "passed") return false;
  return true;
}

function marketTagName(id: string, lang: LeadLagLang): string {
  const subject = subjectById(id);
  if (subject) return lang === "ko" ? subject.ko : subject.en;
  return id;
}

/** 매칭된 신호의 주체 id 하나 — 문서·속보 태그 순서에서 처음 잡힌 것 */
export function primarySubjectOf(sig: LeadLagSignal): string | null {
  for (const id of [...sig.subjects, ...sig.tags]) {
    if (isSubjectId(id) && !GENERIC_SUBJECTS.has(id)) return id;
  }
  return null;
}

export function leadLagBadge(state: MarketLeadLagState, count: number, deltaPp: number, en: boolean): string {
  const delta = deltaPpLabel(deltaPp, en);
  if (en) {
    return state === "muted"
      ? `${count} lead signal${count === 1 ? "" : "s"} · market ${delta}`
      : `Moving together · market ${delta}`;
  }
  return state === "muted" ? `선행신호 ${count}건 · 시장 ${delta}` : `동반 반응 · 시장 ${delta}`;
}

export function buildLeadLagInsight(
  primary: LeadLagSignal,
  count: number,
  deltaPp: number,
  state: MarketLeadLagState,
  lang: LeadLagLang,
): string {
  const en = lang === "en";
  const delta = deltaPpLabel(deltaPp, en);
  const more =
    count > 1
      ? en
        ? `${count - 1} more matched signal${count - 1 === 1 ? "" : "s"}. `
        : `걸린 선행신호는 모두 ${count}건입니다. `
      : "";
  if (en) {
    return state === "muted"
      ? `${primary.statement} ${more}This market moved only ${delta} in 24h.`
      : `${primary.statement} ${more}This market moved ${delta} in 24h.`;
  }
  return state === "muted"
    ? `${primary.statement} ${more}이 마켓은 24시간 ${delta}로 거의 제자리였습니다.`
    : `${primary.statement} ${more}이 마켓은 24시간 ${delta} 움직였습니다.`;
}

export function evaluateLeadLagForMarket(
  market: PolymarketMarket,
  signals: readonly LeadLagSignal[],
  now: number,
  lang: LeadLagLang,
): MarketLeadLag | null {
  if (!isLeadLagMarketCandidate(market, now)) return null;
  const matched = signalsForMarket(market, signals);
  if (matched.length === 0) return null;
  const deltaPp = Math.round((market.change24h as number) * 1000) / 10;
  const state: MarketLeadLagState = Math.abs(deltaPp) < LEADLAG_MUTED_PP ? "muted" : "priced-in";
  const en = lang === "en";
  return {
    market,
    deltaPp,
    state,
    signals: matched,
    count: matched.length,
    badge: leadLagBadge(state, matched.length, deltaPp, en),
    insight: buildLeadLagInsight(matched[0]!, matched.length, deltaPp, state, lang),
  };
}

/**
 * 여러 마켓을 평가해 레이더에 세울 순서로 돌려준다.
 * «잠잠한데 신호는 걸린» 쪽을 먼저, 같으면 신호가 많은 쪽·무거운 쪽·거래가 큰 쪽.
 */
export function evaluateLeadLagForMarkets(
  markets: readonly PolymarketMarket[],
  signals: readonly LeadLagSignal[],
  now: number,
  lang: LeadLagLang,
  max = 3,
): MarketLeadLag[] {
  if (max <= 0 || signals.length === 0) return [];
  const out: Array<MarketLeadLag & { weight: number }> = [];
  for (const market of markets) {
    const row = evaluateLeadLagForMarket(market, signals, now, lang);
    if (row) out.push({ ...row, weight: row.signals.reduce((sum, sig) => sum + sig.weight, 0) });
  }
  out.sort(
    (a, b) =>
      (a.state === b.state ? 0 : a.state === "muted" ? -1 : 1) ||
      b.count - a.count ||
      b.weight - a.weight ||
      (b.market.volume24h ?? 0) - (a.market.volume24h ?? 0) ||
      (a.market.id < b.market.id ? -1 : a.market.id > b.market.id ? 1 : 0),
  );
  return out.slice(0, max).map((row) => ({
    market: row.market,
    deltaPp: row.deltaPp,
    state: row.state,
    signals: row.signals,
    count: row.count,
    badge: row.badge,
    insight: row.insight,
  }));
}

export function leadLagByMarketId(
  markets: readonly PolymarketMarket[],
  signals: readonly LeadLagSignal[],
  now: number,
  lang: LeadLagLang,
): Map<string, MarketLeadLag> {
  const map = new Map<string, MarketLeadLag>();
  if (signals.length === 0) return map;
  for (const market of markets) {
    const row = evaluateLeadLagForMarket(market, signals, now, lang);
    if (row) map.set(market.id, row);
  }
  return map;
}

export { marketTagName };
