import type { LabelLanguage } from "@/lib/layerPrefs";
import type {
  OfficialAxis,
  PhysicalAxis,
  PolymarketGap,
  PressAxis,
} from "@/lib/polymarket/types";
import { questionPolarity } from "@/lib/polymarket/polarity";

/**
 * 시장 vs 현장 괴리 — 확률이 움직인 방향과 현장 지표가 가리키는 방향이 엇갈릴 때만 표시한다.
 *
 * 판정에 쓰는 숫자는 셋뿐이다.
 *   - 확률의 24시간 변동(0~1 비율)과 질문의 방향(Yes가 격화인지 완화인지)
 *   - 48시간 보도 흐름(협상·외교 건수 vs 격화 건수)
 *   - 7일 전선 언급의 직전 대비 증감률
 *
 * 어느 하나라도 비어 있으면 괴리라고 단정하지 않는다(`unknown`). 현장 신호가 약한데
 * 방향만 달라도 괴리라고 부르지 않는다 — 그건 아직 근거가 아니라 잡음이다.
 * 매수·매도·저평가·고평가 같은 판단은 쓰지 않는다. 엇박자 사실만 적는다.
 */

/** 확률이 방향을 말할 만큼 움직였는지 (2%p) */
const MOVE_FLOOR = 0.02;
/** 현장 신호가 방향을 말할 만큼 쌓였는지 — 보도 3건 이상, 전선 증감 15% 이상 */
const PRESS_MIN_ITEMS = 3;
const PHYSICAL_MIN_PCT = 15;
/** 시장이 멈춰 있는데 현장만 크게 움직였다고 부를 기준 (25%) */
const FIELD_ONLY_MIN_PCT = 25;

type Side = "escalation" | "easing";

function pctPoints(ratio: number): string {
  return `${Math.abs(ratio * 100).toFixed(1).replace(/\.0$/, "")}%p`;
}

function signedPctPoints(ratio: number): string {
  const pct = ratio * 100;
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1).replace(/\.0$/, "")}%p`;
}

function evidenceSide(physical: PhysicalAxis, press: PressAxis): Side | null {
  let escalation = 0;
  let easing = 0;
  if (press.lead === "escalation") escalation += 1;
  if (press.lead === "diplomacy") easing += 1;
  if (physical.trend === "rising") escalation += 1;
  if (physical.trend === "easing") easing += 1;
  if (escalation === easing) return null;
  return escalation > easing ? "escalation" : "easing";
}

function pressStrong(press: PressAxis): boolean {
  return press.status === "ok" && press.total >= PRESS_MIN_ITEMS && press.lead !== "both" && press.lead !== "none";
}

function physicalStrong(physical: PhysicalAxis): boolean {
  return (
    physical.status === "ok" &&
    physical.changePct != null &&
    Math.abs(physical.changePct) >= PHYSICAL_MIN_PCT &&
    (physical.trend === "rising" || physical.trend === "easing")
  );
}

function fieldQuiet(official: OfficialAxis, physical: PhysicalAxis, press: PressAxis): boolean {
  return press.total === 0 && physical.status === "none" && official.docCount === 0;
}

export function detectGap(input: {
  lang: LabelLanguage;
  question: string;
  probability: number | null;
  change24h: number | null;
  official: OfficialAxis;
  physical: PhysicalAxis;
  press: PressAxis;
  /** 근거 표를 일부라도 못 읽었으면 «현장 신호 0건»이라고 단정하지 않는다 */
  sourcesUnavailable?: boolean;
}): PolymarketGap {
  const en = input.lang === "en";
  const { official, physical, press, change24h } = input;
  const none: PolymarketGap = { kind: "none", detected: false, headline: "", summary: "", basis: [] };
  const unknown = (summary: string, basis: string[]): PolymarketGap => ({
    kind: "unknown",
    detected: false,
    headline: en ? "Divergence: not enough to judge" : "괴리 판정 보류",
    summary,
    basis,
  });

  const basis: string[] = [];
  if (input.probability == null) {
    return unknown(
      en ? "No live probability yet, so the market side cannot be compared." : "확률을 아직 받지 못해 시장 쪽과 견줄 수 없습니다.",
      [],
    );
  }
  basis.push(`${en ? "price" : "확률"} ${(input.probability * 100).toFixed(1).replace(/\.0$/, "")}%`);
  if (change24h == null) {
    basis.push(en ? "24h change not reported" : "24시간 변동 없음");
    return unknown(
      en
        ? "No 24-hour change is reported for this market, so there is no direction to compare."
        : "이 마켓의 24시간 변동이 보고되지 않아 방향을 견줄 수 없습니다.",
      basis,
    );
  }
  basis.push(`${en ? "24h" : "24시간"} ${signedPctPoints(change24h)}`);

  const polarity = questionPolarity(input.question);
  const moved = Math.abs(change24h) >= MOVE_FLOOR;

  // 시장이 멈춰 있는 경우 — 현장만 크게 움직였을 때만 괴리로 부른다
  if (!moved) {
    if (physicalStrong(physical) && Math.abs(physical.changePct ?? 0) >= FIELD_ONLY_MIN_PCT) {
      const dir = physical.trend === "rising" ? (en ? "rising" : "늘었습니다") : en ? "easing" : "줄었습니다";
      return {
        kind: "field-only",
        detected: true,
        headline: en ? "Divergence · field moved first" : "괴리 포착 · 현장만 움직임",
        summary: en
          ? `The market has barely moved over 24 hours (${signedPctPoints(change24h)}), while front-line mentions are ${dir} ${Math.abs(physical.changePct ?? 0)}% on the days before.`
          : `24시간 확률은 거의 그대로인데(${signedPctPoints(change24h)}), 최근 7일 전선 언급은 그 전보다 ${Math.abs(physical.changePct ?? 0)}% ${dir}.`,
        basis,
      };
    }
    return none;
  }

  const marketSide: Side | null =
    polarity === "unknown" ? null : polarity === "escalation" ? (change24h > 0 ? "escalation" : "easing") : change24h > 0 ? "easing" : "escalation";
  if (marketSide == null) {
    basis.push(en ? "question direction unclear" : "질문 방향 미상");
    return unknown(
      en
        ? "The question does not clearly read as escalation or de-escalation, so a direction cannot be compared."
        : "질문이 격화·완화 중 어느 쪽인지 갈리지 않아 방향을 견줄 수 없습니다.",
      basis,
    );
  }

  const dirWord = (side: Side) =>
    side === "escalation" ? (en ? "escalation" : "격화") : en ? "de-escalation" : "완화";
  basis.push(en ? `market moved toward ${dirWord(marketSide)}` : `시장은 ${dirWord(marketSide)} 쪽`);

  // 현장이 조용한데 시장만 움직였다
  if (fieldQuiet(official, physical, press)) {
    if (input.sourcesUnavailable) {
      return unknown(
        en
          ? "The market moved, but the evidence tables could not all be read on this request, so a divergence is not claimed."
          : "시장은 움직였지만 이번 요청에서 근거 표를 다 읽지 못해 괴리라고 단정하지 않았습니다.",
        [...basis, en ? "evidence source unavailable" : "근거 표 읽기 실패"],
      );
    }
    return {
      kind: "market-only",
      detected: true,
      headline: en ? "Divergence · market only" : "괴리 포착 · 시장만 움직임",
      summary: en
        ? `The market moved ${pctPoints(change24h)} toward ${dirWord(marketSide)} in 24 hours, while no matching press, front-line or official signal came in.`
        : `24시간에 확률이 ${pctPoints(change24h)} ${dirWord(marketSide)} 쪽으로 움직였는데, 맞는 보도·전선·공식문서 신호는 없습니다.`,
      basis: [...basis, en ? "field signals 0" : "현장 신호 0건"],
    };
  }

  if (pressStrong(press)) basis.push(en ? `press ${press.diplomacy} diplomacy / ${press.escalation} escalation` : `보도 협상·외교 ${press.diplomacy}건 / 격화 ${press.escalation}건`);
  if (physicalStrong(physical)) basis.push(en ? `front-line ${physical.changePct}%` : `전선 ${physical.changePct}%`);

  const fieldSide = evidenceSide(physical, press);
  const strong = pressStrong(press) || physicalStrong(physical);
  if (!strong || fieldSide == null) {
    basis.push(en ? "field signal too thin to call" : "현장 신호가 약해 판정 보류");
    return unknown(
      en
        ? "The market moved, but the field signals are too thin to call a divergence yet."
        : "시장은 움직였지만 현장 신호가 아직 약해 괴리라고 부를 수 없습니다.",
      basis,
    );
  }

  if (fieldSide === marketSide) return none;

  const parts = [
    en
      ? `The market moved ${pctPoints(change24h)} toward ${dirWord(marketSide)} over 24 hours`
      : `24시간에 확률이 ${pctPoints(change24h)} ${dirWord(marketSide)} 쪽으로 움직였는데`,
  ];
  if (pressStrong(press)) {
    parts.push(
      en
        ? `press flow points to ${dirWord(fieldSide)} (${press.diplomacy} diplomacy / ${press.escalation} escalation in ${press.windowHours}h).`
        : `최근 ${press.windowHours}시간 보도는 ${dirWord(fieldSide)} 쪽입니다(협상·외교 ${press.diplomacy}건 / 격화 ${press.escalation}건).`,
    );
  } else if (physical.changePct != null) {
    parts.push(
      en
        ? `front-line mentions over seven days point to ${dirWord(fieldSide)} (${physical.changePct > 0 ? "+" : ""}${physical.changePct}%).`
        : `최근 7일 전선 언급은 그 전보다 ${physical.changePct > 0 ? "+" : ""}${physical.changePct}%로 ${dirWord(fieldSide)} 쪽입니다.`,
    );
  }
  return {
    kind: "opposite",
    detected: true,
    headline: en ? "Divergence detected" : "괴리 포착",
    summary: parts.join(en ? " " : " "),
    basis,
  };
}
