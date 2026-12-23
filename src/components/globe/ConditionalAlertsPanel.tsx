"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  BETA_FUNNEL,
  getBetaFunnelServerSnapshot,
  getBetaFunnelSnapshot,
  openProEarlyBirdModal,
  subscribeBetaFunnel,
} from "@/lib/betaFunnel";
import {
  cooldownEndsAt,
  createConditionalRule,
  DEFAULT_RULE_COOLDOWN_MS,
  describeLeg,
  evaluateConditionalRule,
  FREE_RULE_LIMIT,
  ruleFromPreset,
  CONDITIONAL_RULE_PRESETS,
  type ConditionalAlertFeed,
  type ConditionalPreset,
  type ConditionalRule,
  type ConditionalRuleLeg,
  type ConditionalRuleStatus,
} from "@/lib/conditionalAlertRules";
import {
  getConditionalFeedServerSnapshot,
  getConditionalFeedSnapshot,
  subscribeConditionalFeed,
} from "@/lib/conditionalAlertFeedStore";
import {
  addConditionalRule,
  getConditionalRulesServerSnapshot,
  getConditionalRulesSnapshot,
  removeConditionalRule,
  setConditionalRuleEnabled,
  subscribeConditionalRules,
} from "@/lib/conditionalRulesStore";
import { DESK_HAIRLINE, DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { ConditionalAlertsDeliveryPanel } from "@/components/globe/ConditionalAlertsDeliveryPanel";
import { LineIcon } from "@/components/ui/LineIcon";
import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 교차 조건 경보 패널 — 시장 보드 안의 「IF-THEN-PING」 칸.
 *
 * 트레이더가 하루에 지켜보는 조합을 한 줄로 세워 두면, 그 조합이 맞선 순간 Flash 배너가
 * 화면에 선다. 여기서는 규칙을 만들고, 지금 값으로 판정한 상태를 나란히 보여 준다.
 *
 * - 프리셋 셋(호르무즈·무기수출·EU 가스)을 한 번에 켤 수 있다.
 * - 직접 만들기는 드롭다운 세 줄(조건 A + 조건 B)이다. 조건 하나짜리도 된다.
 * - 각 규칙 옆에 지금 받은 값을 그대로 적는다. 받지 못한 값은 「자료 없음」이고,
 *   그때 규칙은 발동하지 않는다(«안 맞았다»와 «모른다»를 같은 글자로 쓰지 않는다).
 * - 무료는 규칙 두 개까지다. 더 만들려면 프로 안내를 띄운다 — 이미 만든 규칙은 잠그지 않는다.
 */

const STATUS_TEXT: Record<ConditionalRuleStatus, { ko: string; en: string; tone: string }> = {
  waiting: { ko: "대기 중", en: "Waiting", tone: "text-cv-termMuted" },
  met: { ko: "조건 충족", en: "Met", tone: "text-cv-amberText" },
  resting: { ko: "쉬는 중", en: "Resting", tone: "text-cv-info" },
  fired: { ko: "발동됨", en: "Fired", tone: "text-cv-amberText" },
  unknown: { ko: "미확인", en: "No data", tone: "text-cv-warn" },
  off: { ko: "꺼짐", en: "Off", tone: "text-cv-termMuted" },
};

/* ── 만들기 목록 ─────────────────────────────────────────────── */

export type ConditionalLegKind = ConditionalRuleLeg["kind"];

export const LEG_KIND_OPTIONS: readonly { id: ConditionalLegKind; ko: string; en: string }[] = [
  { id: "market", ko: "예측시장 확률", en: "Market probability" },
  { id: "strait", ko: "해협 통항", en: "Chokepoint transit" },
  { id: "power", ko: "전력 도매가", en: "Power price" },
  { id: "gas", ko: "EU 가스 충전율", en: "EU gas fill" },
  { id: "macro", ko: "매크로 지표", en: "Macro series" },
  { id: "asset", ko: "자산 등락", en: "Asset move" },
  { id: "dispatch", ko: "공식 공고", en: "Official notice" },
];

export const STRAIT_SUBJECTS = [
  { id: "hormuz", ko: "호르무즈", en: "Hormuz" },
  { id: "bab-el-mandeb", ko: "바브엘만데브·홍해", en: "Bab el-Mandeb" },
  { id: "suez", ko: "수에즈", en: "Suez" },
  { id: "malacca", ko: "믈라카", en: "Malacca" },
] as const;

export const POWER_SUBJECTS = [
  { id: "uk", ko: "영국", en: "UK" },
  { id: "de", ko: "독일", en: "Germany" },
] as const;

export const GAS_SUBJECTS = [
  { id: "eu", ko: "EU 전체", en: "EU" },
  { id: "DE", ko: "독일", en: "Germany" },
  { id: "IT", ko: "이탈리아", en: "Italy" },
  { id: "FR", ko: "프랑스", en: "France" },
  { id: "NL", ko: "네덜란드", en: "Netherlands" },
] as const;

export const MACRO_SUBJECTS = [
  { id: "move", ko: "^MOVE 채권 변동성", en: "^MOVE bond volatility" },
  { id: "net_liquidity", ko: "연준 순유동성", en: "Fed net liquidity" },
] as const;

export const ASSET_SUBJECTS = [
  {
    id: "defense",
    ko: "방산 6종",
    en: "Defense 6",
    symbols: ["ITA", "LMT", "RTX", "NOC", "GD", "012450.KS"],
  },
  { id: "drone", ko: "드론·우주 4종", en: "Drone & space 4", symbols: ["AVAV", "KTOS", "PLTR", "RKLB"] },
  { id: "cyber", ko: "사이버보안 2종", en: "Cyber 2", symbols: ["CRWD", "PANW"] },
  { id: "uranium", ko: "우라늄·희토류 3종", en: "Uranium & rare earth 3", symbols: ["CCJ", "URA", "MP"] },
  { id: "rates", ko: "채권·신용 3종", en: "Rates & credit 3", symbols: ["TLT", "TIP", "HYG"] },
  { id: "banks", ko: "은행·유동성 2종", en: "Banks & liquidity 2", symbols: ["KRE", "GS"] },
  { id: "freight", ko: "운임·비료 2종", en: "Freight & fertilizer 2", symbols: ["BDRY", "MOS"] },
  { id: "china-tech", ko: "중국 전략기업 7종", en: "China strategic 7", symbols: ["BABA", "BIDU", "0700.HK", "0981.HK", "1211.HK", "0883.HK", "FXI"] },
  { id: "nuclear-power", ko: "원전·SMR 4종", en: "Nuclear & SMR 4", symbols: ["CEG", "VST", "SMR", "BWXT"] },
  { id: "shipbuilding", ko: "조선·해양방산 3종", en: "Shipbuilding 3", symbols: ["HII", "329180.KS", "042660.KS"] },
  { id: "grid-infra", ko: "전력망·데이터센터 4종", en: "Grid & data centres 4", symbols: ["GEV", "ETN", "PWR", "VRT"] },
  { id: "minerals", ko: "LNG·리튬·구리 3종", en: "LNG, lithium, copper 3", symbols: ["LNG", "ALB", "FCX"] },
  { id: "comms", ko: "위성·광네트워크 2종", en: "Satellite & optical 2", symbols: ["IRDM", "CIEN"] },
  { id: "defense-eu", ko: "유럽 방산 2종", en: "Europe defense 2", symbols: ["RHM.DE", "BA.L"] },
  { id: "semis-kr", ko: "AI 메모리·장비 3종", en: "AI memory & equipment 3", symbols: ["005930.KS", "000660.KS", "LRCX"] },
  { id: "gold", ko: "금 선물", en: "Gold futures", symbols: ["GC=F"] },
  { id: "wti", ko: "WTI 선물", en: "WTI futures", symbols: ["CL=F"] },
  { id: "vix", ko: "VIX", en: "VIX", symbols: ["^VIX"] },
  { id: "dollar", ko: "달러 인덱스", en: "Dollar index", symbols: ["DX-Y.NYB"] },
] as const;

export const DISPATCH_SUBJECTS = [
  { id: "arms", ko: "미 무기수출 공고", en: "US arms sales notice" },
  { id: "bis", ko: "BIS 수출통제", en: "BIS export controls" },
  { id: "ofac", ko: "OFAC 제재", en: "OFAC sanctions" },
  { id: "any", ko: "1차 공식 공고 전체", en: "Any primary notice" },
] as const;

export type ConditionOption = { id: string; ko: string; en: string };

/** 갈래 종류와 대상에 따라 달라지는 조건 목록 */
export function conditionOptionsFor(kind: ConditionalLegKind, subject: string): ConditionOption[] {
  switch (kind) {
    case "market":
      return [
        { id: "p75+", ko: "≥ 75%", en: "≥ 75%" },
        { id: "p65+", ko: "≥ 65%", en: "≥ 65%" },
        { id: "p55+", ko: "≥ 55%", en: "≥ 55%" },
        { id: "p45-", ko: "≤ 45%", en: "≤ 45%" },
        { id: "p35-", ko: "≤ 35%", en: "≤ 35%" },
      ];
    case "strait":
      return [
        { id: "t-20", ko: "≤ −20%", en: "≤ −20%" },
        { id: "t-10", ko: "≤ −10%", en: "≤ −10%" },
        { id: "t+10", ko: "≥ +10%", en: "≥ +10%" },
      ];
    case "power":
      return [
        { id: "price150+", ko: "≥ 150/MWh", en: "≥ 150/MWh" },
        { id: "price200+", ko: "≥ 200/MWh", en: "≥ 200/MWh" },
        { id: "price80-", ko: "≤ 80/MWh", en: "≤ 80/MWh" },
        { id: "chg25+", ko: "24시간 ≥ +25%", en: "24h ≥ +25%" },
        { id: "chg25-", ko: "24시간 ≤ −25%", en: "24h ≤ −25%" },
      ];
    case "gas":
      return [
        { id: "fill50-", ko: "≤ 50%", en: "≤ 50%" },
        { id: "fill40-", ko: "≤ 40%", en: "≤ 40%" },
        { id: "fill30-", ko: "≤ 30%", en: "≤ 30%" },
        { id: "day-1", ko: "전일 대비 ≤ −1.0%p", en: "Day change ≤ −1.0%p" },
      ];
    case "macro":
      return subject === "net_liquidity"
        ? [
            { id: "5.8-", ko: "≤ $5.80T", en: "≤ $5.80T" },
            { id: "5.5-", ko: "≤ $5.50T", en: "≤ $5.50T" },
            { id: "6.0+", ko: "≥ $6.00T", en: "≥ $6.00T" },
          ]
        : [
            { id: "110+", ko: "≥ 110", en: "≥ 110" },
            { id: "100+", ko: "≥ 100", en: "≥ 100" },
            { id: "90-", ko: "≤ 90", en: "≤ 90" },
          ];
    case "asset":
      return [
        { id: "p3+", ko: "전일 대비 ≥ +3%", en: "Day change ≥ +3%" },
        { id: "p5+", ko: "전일 대비 ≥ +5%", en: "Day change ≥ +5%" },
        { id: "p3-", ko: "전일 대비 ≤ −3%", en: "Day change ≤ −3%" },
      ];
    case "dispatch":
      return [
        { id: "h24", ko: "최근 24시간", en: "Last 24h" },
        { id: "h48", ko: "최근 48시간", en: "Last 48h" },
        { id: "h72", ko: "최근 72시간", en: "Last 72h" },
      ];
    default:
      return [];
  }
}

/** 대상 목록 — 마켓만 지금 받은 목록에서 만든다 */
export function subjectOptionsFor(
  kind: ConditionalLegKind,
  feed: ConditionalAlertFeed,
): readonly { id: string; ko: string; en: string }[] {
  switch (kind) {
    case "market":
      return feed.markets.slice(0, 14).map((market) => ({
        id: market.id,
        ko: market.question,
        en: market.question,
      }));
    case "strait":
      return STRAIT_SUBJECTS;
    case "power":
      return POWER_SUBJECTS;
    case "gas":
      return GAS_SUBJECTS;
    case "macro":
      return MACRO_SUBJECTS;
    case "asset":
      return ASSET_SUBJECTS.map(({ id, ko, en }) => ({ id, ko, en }));
    case "dispatch":
      return DISPATCH_SUBJECTS;
    default:
      return [];
  }
}

/** 고른 갈래 하나를 규칙 조건으로 — 알 수 없는 조합이면 null */
export function buildConditionalLeg(
  kind: ConditionalLegKind,
  subject: string,
  conditionId: string,
  feed: ConditionalAlertFeed,
): ConditionalRuleLeg | null {
  switch (kind) {
    case "market": {
      const market = feed.markets.find((row) => row.id === subject);
      if (!market) return null;
      const map: Record<string, { op: ">=" | "<="; pct: number }> = {
        "p75+": { op: ">=", pct: 75 },
        "p65+": { op: ">=", pct: 65 },
        "p55+": { op: ">=", pct: 55 },
        "p45-": { op: "<=", pct: 45 },
        "p35-": { op: "<=", pct: 35 },
      };
      const pick = map[conditionId];
      if (!pick) return null;
      return {
        kind: "market",
        marketId: market.id,
        marketQuestion: market.question,
        keywords: [],
        op: pick.op,
        thresholdPct: pick.pct,
      };
    }
    case "strait": {
      const map: Record<string, number> = { "t-20": -20, "t-10": -10, "t+10": 10 };
      const pct = map[conditionId];
      if (pct == null) return null;
      return { kind: "strait", straitId: subject, op: conditionId === "t+10" ? ">=" : "<=", thresholdPct: pct };
    }
    case "power": {
      if (subject !== "uk" && subject !== "de") return null;
      const map: Record<string, { measure: "price" | "change24hPct"; op: ">=" | "<="; threshold: number }> = {
        "price150+": { measure: "price", op: ">=", threshold: 150 },
        "price200+": { measure: "price", op: ">=", threshold: 200 },
        "price80-": { measure: "price", op: "<=", threshold: 80 },
        "chg25+": { measure: "change24hPct", op: ">=", threshold: 25 },
        "chg25-": { measure: "change24hPct", op: "<=", threshold: -25 },
      };
      const pick = map[conditionId];
      if (!pick) return null;
      return { kind: "power", market: subject, ...pick };
    }
    case "gas": {
      if (subject !== "eu" && subject !== "DE" && subject !== "IT" && subject !== "FR" && subject !== "NL") {
        return null;
      }
      const map: Record<string, { measure: "fillPct" | "fillChangePctPt"; op: ">=" | "<="; threshold: number }> = {
        "fill50-": { measure: "fillPct", op: "<=", threshold: 50 },
        "fill40-": { measure: "fillPct", op: "<=", threshold: 40 },
        "fill30-": { measure: "fillPct", op: "<=", threshold: 30 },
        "day-1": { measure: "fillChangePctPt", op: "<=", threshold: -1 },
      };
      const pick = map[conditionId];
      if (!pick) return null;
      return { kind: "gas", scope: subject, ...pick };
    }
    case "macro": {
      if (subject !== "move" && subject !== "net_liquidity") return null;
      const map: Record<string, { op: ">=" | "<="; threshold: number }> = {
        "110+": { op: ">=", threshold: 110 },
        "100+": { op: ">=", threshold: 100 },
        "90-": { op: "<=", threshold: 90 },
        "5.8-": { op: "<=", threshold: 5.8 },
        "5.5-": { op: "<=", threshold: 5.5 },
        "6.0+": { op: ">=", threshold: 6 },
      };
      const pick = map[conditionId];
      if (!pick) return null;
      return { kind: "macro", series: subject, ...pick };
    }
    case "asset": {
      const group = ASSET_SUBJECTS.find((row) => row.id === subject);
      if (!group) return null;
      const map: Record<string, { op: ">=" | "<="; thresholdPct: number }> = {
        "p3+": { op: ">=", thresholdPct: 3 },
        "p5+": { op: ">=", thresholdPct: 5 },
        "p3-": { op: "<=", thresholdPct: -3 },
      };
      const pick = map[conditionId];
      if (!pick) return null;
      return { kind: "asset", symbols: [...group.symbols], ...pick };
    }
    case "dispatch": {
      if (subject !== "arms" && subject !== "bis" && subject !== "ofac" && subject !== "any") return null;
      const hours = conditionId === "h24" ? 24 : conditionId === "h48" ? 48 : conditionId === "h72" ? 72 : null;
      if (hours == null) return null;
      return { kind: "dispatch", topic: subject, maxAgeHours: hours };
    }
    default:
      return null;
  }
}

/* ── 화면 ─────────────────────────────────────────────────────── */

function restingLine(rule: ConditionalRule, now: number, en: boolean): string | null {
  const ends = cooldownEndsAt(rule);
  if (ends == null) return null;
  const minutes = Math.max(0, Math.ceil((ends - now) / 60_000));
  return en ? `${minutes}m until it can fire again` : `${minutes}분 뒤 다시 알림`;
}

export function ConditionalAlertsView({
  lang,
  rules,
  feed,
  proPreview,
  now,
  onCreatePreset,
  onCreateRule,
  onToggleRule,
  onRemoveRule,
  onOpenPro,
  deliverySlot,
}: {
  lang: LabelLanguage;
  rules: readonly ConditionalRule[];
  feed: ConditionalAlertFeed;
  proPreview: boolean;
  now: number;
  onCreatePreset: (preset: ConditionalPreset) => void;
  onCreateRule: (input: { label: string; legs: [ConditionalRuleLeg, ConditionalRuleLeg?]; cooldownMs: number }) => void;
  onToggleRule: (id: string, enabled: boolean) => void;
  onRemoveRule: (id: string) => void;
  onOpenPro: () => void;
  /** 「창 닫아도 알림 받기」 칸 — 저장소와 붙은 패널이 넣고, SSR 테스트는 비워 둔다 */
  deliverySlot?: ReactNode;
}) {
  const en = lang === "en";
  const limit = proPreview ? Number.POSITIVE_INFINITY : FREE_RULE_LIMIT;
  const limitReached = rules.length >= limit;
  const atFreeLimit = !proPreview && rules.length >= FREE_RULE_LIMIT;
  const [builderOpen, setBuilderOpen] = useState(false);
  const [kindA, setKindA] = useState<ConditionalLegKind>("strait");
  const [subjectA, setSubjectA] = useState("hormuz");
  const [condA, setCondA] = useState("t-20");
  const [useB, setUseB] = useState(false);
  const [kindB, setKindB] = useState<ConditionalLegKind>("market");
  const [subjectB, setSubjectB] = useState("");
  const [condB, setCondB] = useState("p55+");
  const [cooldown, setCooldown] = useState<"cooldown" | "once">("cooldown");
  const [name, setName] = useState("");

  const evaluations = useMemo(
    () => new Map(rules.map((rule) => [rule.id, evaluateConditionalRule(rule, feed, now)])),
    [rules, feed, now],
  );

  const subjectsA = subjectOptionsFor(kindA, feed);
  const subjectsB = subjectOptionsFor(kindB, feed);
  const condsA = conditionOptionsFor(kindA, subjectA);
  const condsB = conditionOptionsFor(kindB, subjectB);

  /** 종류를 바꾸면 대상·조건을 그 종류의 첫 값으로 맞춘다 */
  const switchKind = (which: "A" | "B", kind: ConditionalLegKind) => {
    const subjects = subjectOptionsFor(kind, feed);
    const firstSubject = subjects[0]?.id ?? "";
    const firstCond = conditionOptionsFor(kind, firstSubject)[0]?.id ?? "";
    if (which === "A") {
      setKindA(kind);
      setSubjectA(firstSubject);
      setCondA(firstCond);
    } else {
      setKindB(kind);
      setSubjectB(firstSubject);
      setCondB(firstCond);
    }
  };

  const legA = buildConditionalLeg(kindA, subjectA, condA, feed);
  const legB = useB ? buildConditionalLeg(kindB, subjectB, condB, feed) : null;
  const canCreate = legA != null && (!useB || legB != null) && !limitReached;
  const previewLabel = [legA, legB]
    .filter((leg): leg is ConditionalRuleLeg => leg != null)
    .map((leg) => describeLeg(leg, en ? "en" : "ko"))
    .join(en ? " and " : " 그리고 ");

  const fire = () => {
    if (!canCreate || !legA) return;
    onCreateRule({
      label: name.trim() || previewLabel.slice(0, 60) || (en ? "Condition alert" : "조건 경보"),
      legs: legB ? [legA, legB] : [legA],
      cooldownMs: cooldown === "once" ? 0 : DEFAULT_RULE_COOLDOWN_MS,
    });
    setName("");
    setBuilderOpen(false);
  };

  const selectClass =
    "w-full rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-1 font-mono text-micro text-cv-termText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber";

  return (
    <section
      data-conditional-alerts
      aria-label={en ? "Cross-condition alerts — If this, then ping" : "교차 조건 경보 — 이러면 알림"}
      className={`border-t ${DESK_HAIRLINE}`}
    >
      <div className="flex items-center gap-1.5 bg-cv-termPanel px-2.5 py-1">
        <LineIcon name="bolt" size={12} />
        <span className={`min-w-0 flex-1 truncate ${DESK_LABEL}`}>
          {en ? "Cross-condition alerts" : "교차 조건 경보"}
        </span>
        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>
          {rules.length}
          {Number.isFinite(limit) ? `/${limit}` : ""}
        </span>
      </div>

      {/* 프리셋 — 한 번에 켜는 세 조합 */}
      <div className="flex flex-wrap gap-1 px-2.5 py-1.5" data-conditional-presets>
        {CONDITIONAL_RULE_PRESETS.map((preset) => {
          const active = rules.some((rule) => rule.presetId === preset.id);
          const blocked = active || limitReached;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={blocked}
              onClick={() => onCreatePreset(preset)}
              aria-pressed={active}
              title={en ? preset.noteEn : preset.noteKo}
              className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-micro leading-tight transition ${
                active
                  ? "border-cv-amber/60 bg-cv-amber/10 text-cv-amberText"
                  : blocked
                    ? "border-cv-termLine/50 text-cv-termMuted"
                    : "border-cv-termLine text-cv-text2 hover:border-cv-amber/60 hover:text-cv-amberText"
              }`}
            >
              {active ? (en ? "On · " : "켜짐 · ") : "+ "}
              {en ? preset.labelEn : preset.labelKo}
            </button>
          );
        })}
      </div>

      {deliverySlot}

      {rules.length === 0 ? (
        <p className="px-2.5 pb-2 font-mono text-micro leading-snug text-cv-termMuted" data-conditional-empty>
          {en
            ? "No rule yet. Pick a preset above or build one below. Nothing is filled in until both legs have live data."
            : "아직 규칙이 없습니다. 위 프리셋을 켜거나 아래에서 직접 만드세요. 두 갈래 값이 모두 있을 때만 발동합니다."}
        </p>
      ) : (
        <ul className="divide-y divide-cv-termLine/40" data-conditional-rule-list>
          {rules.map((rule) => {
            const evaluation = evaluations.get(rule.id);
            const status = evaluation?.status ?? "waiting";
            const statusText = STATUS_TEXT[status];
            const resting = status === "resting" ? restingLine(rule, now, en) : null;
            return (
              <li key={rule.id} className="px-2.5 py-2" data-conditional-rule={rule.id} data-rule-status={status}>
                <div className="flex items-start gap-1.5">
                  <span className="min-w-0 flex-1 text-caption font-semibold leading-snug text-cv-termText">
                    {rule.label}
                  </span>
                  <span
                    className={`shrink-0 font-mono text-micro font-bold uppercase tracking-[0.08em] ${statusText.tone}`}
                    data-rule-status-text
                  >
                    {en ? statusText.en : statusText.ko}
                  </span>
                </div>
                <ul className="mt-1 space-y-0.5" data-conditional-legs>
                  {evaluation?.legs.map((leg) => (
                    <li
                      key={`${rule.id}:${leg.legIndex}`}
                      className="flex items-baseline gap-1 font-mono text-micro leading-snug"
                      data-leg-met={leg.met == null ? "unknown" : leg.met ? "1" : "0"}
                    >
                      <span className="shrink-0 text-cv-termMuted">{leg.legIndex === 0 ? "A" : "B"}</span>
                      <span className="min-w-0 flex-1 text-cv-text2">{en ? leg.conditionEn : leg.conditionKo}</span>
                      <span
                        className={`shrink-0 tabular-nums ${
                          leg.met == null
                            ? "text-cv-warn"
                            : leg.met
                              ? "text-cv-ok"
                              : "text-cv-termText"
                        }`}
                      >
                        {leg.met == null
                          ? en
                            ? "no data"
                            : "자료 없음"
                          : (en ? leg.currentEn : leg.currentKo) ?? "—"}
                      </span>
                    </li>
                  ))}
                </ul>
                {resting ? (
                  <p className="mt-0.5 font-mono text-micro text-cv-info" data-rule-resting>
                    {resting}
                  </p>
                ) : null}
                <div className="mt-1 flex items-center gap-1.5 font-mono text-micro">
                  <button
                    type="button"
                    onClick={() => onToggleRule(rule.id, !rule.enabled)}
                    className="rounded-[2px] border border-cv-termLine px-1.5 py-0.5 text-cv-text2 transition hover:border-cv-amber/60 hover:text-cv-amberText"
                    data-rule-toggle
                  >
                    {rule.enabled ? (en ? "Pause" : "끄기") : en ? "Turn on" : "켜기"}
                  </button>
                  <span className="text-cv-termMuted">
                    {rule.cooldownMs > 0
                      ? en
                        ? `${Math.round(rule.cooldownMs / 3_600_000)}h cooldown`
                        : `${Math.round(rule.cooldownMs / 3_600_000)}시간 쉼`
                      : en
                        ? "one shot"
                        : "한 번만"}
                  </span>
                  {rule.triggerCount > 0 ? (
                    <span className="text-cv-termMuted">
                      {en ? `${rule.triggerCount} fired` : `${rule.triggerCount}회 발동`}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onRemoveRule(rule.id)}
                    aria-label={en ? "Delete this rule" : "이 규칙 지우기"}
                    className="ml-auto rounded-[2px] border border-cv-termLine px-1.5 py-0.5 text-cv-termMuted transition hover:border-cv-down/60 hover:text-cv-down"
                    data-rule-remove
                  >
                    ✕
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* 직접 만들기 */}
      <div className="border-t border-cv-termLine/40 px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => setBuilderOpen((prev) => !prev)}
          aria-expanded={builderOpen}
          disabled={limitReached && !builderOpen}
          className="w-full rounded-[2px] border border-cv-termLine px-1.5 py-1 text-left font-mono text-micro text-cv-text2 transition hover:border-cv-amber/60 hover:text-cv-amberText disabled:cursor-not-allowed disabled:text-cv-termMuted"
          data-conditional-builder-toggle
        >
          {builderOpen ? (en ? "Close builder ▴" : "만들기 접기 ▴") : en ? "Build a rule ▾" : "직접 만들기 ▾"}
        </button>

        {builderOpen ? (
          <div className="mt-1.5 space-y-1.5 rounded-[2px] border border-cv-termLine/70 bg-cv-termPanel/40 p-1.5" data-conditional-builder>
            <div className="space-y-1">
              <p className="font-mono text-micro uppercase tracking-[0.1em] text-cv-termMuted">
                {en ? "Condition A" : "조건 A"}
              </p>
              <select
                aria-label={en ? "Condition A kind" : "조건 A 종류"}
                className={selectClass}
                value={kindA}
                onChange={(event) => switchKind("A", event.target.value as ConditionalLegKind)}
                data-builder-kind-a
              >
                {LEG_KIND_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {en ? option.en : option.ko}
                  </option>
                ))}
              </select>
              <select
                aria-label={en ? "Condition A subject" : "조건 A 대상"}
                className={selectClass}
                value={subjectsA.some((row) => row.id === subjectA) ? subjectA : (subjectsA[0]?.id ?? "")}
                onChange={(event) => {
                  const next = event.target.value;
                  setSubjectA(next);
                  const first = conditionOptionsFor(kindA, next)[0]?.id;
                  if (first) setCondA(first);
                }}
                data-builder-subject-a
              >
                {subjectsA.length === 0 ? (
                  <option value="">{en ? "No market loaded yet" : "마켓 목록을 받는 중"}</option>
                ) : (
                  subjectsA.map((option) => (
                    <option key={option.id} value={option.id}>
                      {en ? option.en : option.ko}
                    </option>
                  ))
                )}
              </select>
              <select
                aria-label={en ? "Condition A threshold" : "조건 A 기준"}
                className={selectClass}
                value={condsA.some((row) => row.id === condA) ? condA : (condsA[0]?.id ?? "")}
                onChange={(event) => setCondA(event.target.value)}
                data-builder-cond-a
              >
                {condsA.map((option) => (
                  <option key={option.id} value={option.id}>
                    {en ? option.en : option.ko}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-1.5 font-mono text-micro text-cv-text2">
              <input
                type="checkbox"
                checked={useB}
                onChange={(event) => setUseB(event.target.checked)}
                data-builder-use-b
              />
              {en ? "AND condition B" : "그리고 조건 B (AND)"}
            </label>

            {useB ? (
              <div className="space-y-1" data-conditional-builder-b>
                <select
                  aria-label={en ? "Condition B kind" : "조건 B 종류"}
                  className={selectClass}
                  value={kindB}
                  onChange={(event) => switchKind("B", event.target.value as ConditionalLegKind)}
                >
                  {LEG_KIND_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {en ? option.en : option.ko}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={en ? "Condition B subject" : "조건 B 대상"}
                  className={selectClass}
                  value={subjectsB.some((row) => row.id === subjectB) ? subjectB : (subjectsB[0]?.id ?? "")}
                  onChange={(event) => {
                    const next = event.target.value;
                    setSubjectB(next);
                    const first = conditionOptionsFor(kindB, next)[0]?.id;
                    if (first) setCondB(first);
                  }}
                >
                  {subjectsB.length === 0 ? (
                    <option value="">{en ? "No market loaded yet" : "마켓 목록을 받는 중"}</option>
                  ) : (
                    subjectsB.map((option) => (
                      <option key={option.id} value={option.id}>
                        {en ? option.en : option.ko}
                      </option>
                    ))
                  )}
                </select>
                <select
                  aria-label={en ? "Condition B threshold" : "조건 B 기준"}
                  className={selectClass}
                  value={condsB.some((row) => row.id === condB) ? condB : (condsB[0]?.id ?? "")}
                  onChange={(event) => setCondB(event.target.value)}
                >
                  {condsB.map((option) => (
                    <option key={option.id} value={option.id}>
                      {en ? option.en : option.ko}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="flex gap-1">
              <select
                aria-label={en ? "After firing" : "발동 뒤"}
                className={selectClass}
                value={cooldown}
                onChange={(event) => setCooldown(event.target.value as "cooldown" | "once")}
                data-builder-cooldown
              >
                <option value="cooldown">{en ? "Rest 4 hours, then again" : "4시간 쉬고 다시"}</option>
                <option value="once">{en ? "Fire once and stop" : "한 번만 발동"}</option>
              </select>
            </div>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60}
              placeholder={en ? "Name (optional)" : "이름 (선택)"}
              aria-label={en ? "Rule name" : "규칙 이름"}
              className={selectClass}
              data-builder-name
            />

            <p className="font-mono text-micro leading-snug text-cv-termMuted" data-builder-preview>
              {previewLabel || (en ? "Pick both conditions." : "조건을 고르면 문장이 여기에 표시됩니다.")}
            </p>

            <button
              type="button"
              onClick={fire}
              disabled={!canCreate}
              className="w-full rounded-[2px] border border-cv-amber/70 bg-cv-amber/15 px-2 py-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-amberText transition hover:border-cv-amber hover:bg-cv-amber/25 disabled:cursor-not-allowed disabled:border-cv-termLine disabled:bg-transparent disabled:text-cv-termMuted"
              data-builder-create
            >
              {en ? "Turn alert on" : "알림 켜기"}
            </button>
          </div>
        ) : null}
      </div>

      {atFreeLimit ? (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-cv-termLine/40 px-2.5 py-1.5" data-conditional-limit>
          <p className="min-w-0 flex-1 font-mono text-micro leading-snug text-cv-termMuted">
            {en
              ? `Free plan holds ${FREE_RULE_LIMIT} rules. The beta Pro plan removes the limit.`
              : `무료는 규칙 ${FREE_RULE_LIMIT}개까지입니다. 베타 Pro는 제한이 없습니다.`}
          </p>
          <button
            type="button"
            onClick={onOpenPro}
            className="shrink-0 rounded-[2px] border border-cv-amber/70 bg-cv-amber/15 px-1.5 py-0.5 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-amberText transition hover:border-cv-amber hover:bg-cv-amber/25"
            data-conditional-open-pro
          >
            {en ? `PRO $${BETA_FUNNEL.earlyBirdPriceUsd}/mo →` : `PRO $${BETA_FUNNEL.earlyBirdPriceUsd}/월 →`}
          </button>
        </div>
      ) : null}

      <p className={`border-t ${DESK_HAIRLINE} px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted`}>
        {en
          ? "Values come as-is from Polymarket, IMF PortWatch, Elexon/SMARD, GIE AGSI+, FRED, Yahoo and Federal Register/DSCA. A met rule pings once per cooldown, not on every poll. Not a trade instruction."
          : "값은 Polymarket·IMF PortWatch·Elexon·SMARD·GIE·FRED·Yahoo·연방관보/DSCA에서 받은 그대로입니다. 조건이 맞아도 쉬는 시간에 한 번만 울립니다. 매매 지시가 아닙니다."}
      </p>
    </section>
  );
}

/** 저장소와 붙은 패널 — 시장 보드 안에 한 줄로 마운트한다 */
export function ConditionalAlertsPanel({ lang }: { lang: LabelLanguage }) {
  const rules = useSyncExternalStore(
    subscribeConditionalRules,
    getConditionalRulesSnapshot,
    getConditionalRulesServerSnapshot,
  );
  const feedSnapshot = useSyncExternalStore(
    subscribeConditionalFeed,
    getConditionalFeedSnapshot,
    getConditionalFeedServerSnapshot,
  );
  const funnel = useSyncExternalStore(
    subscribeBetaFunnel,
    getBetaFunnelSnapshot,
    getBetaFunnelServerSnapshot,
  );
  /** 쉬는 시간 남은 분이 줄어드는 것을 보여 주려고 1분마다 다시 그린다 */
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <ConditionalAlertsView
      lang={lang}
      rules={rules}
      feed={feedSnapshot.feed}
      proPreview={funnel.previewUnlocked}
      now={now}
      onCreatePreset={(preset) => {
        const rule = ruleFromPreset(preset);
        addConditionalRule(rule, funnel.previewUnlocked);
      }}
      onCreateRule={(input) => {
        const rule = createConditionalRule({
          label: input.label,
          legs: input.legs,
          cooldownMs: input.cooldownMs,
        });
        addConditionalRule(rule, funnel.previewUnlocked);
      }}
      onToggleRule={(id, enabled) => setConditionalRuleEnabled(id, enabled)}
      onRemoveRule={(id) => removeConditionalRule(id)}
      onOpenPro={() => openProEarlyBirdModal()}
      deliverySlot={<ConditionalAlertsDeliveryPanel rules={rules} lang={lang} />}
    />
  );
}
