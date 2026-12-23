import { matchKeywordIds } from "@/lib/polymarket/keywords";

/**
 * 질문이 Yes일 때 어느 쪽(격화/완화)을 뜻하는지.
 * 성격이 섞였거나(휴전 협상 중 공습) 어느 쪽도 아니면 unknown.
 *
 * evidence(결론)와 gap(괴리)이 같은 기준을 쓰도록 한 곳에 둔다.
 */
const ESCALATION_IDS = [
  "strike",
  "attack",
  "invade",
  "blockade",
  "sanctions",
  "closure",
  "airspace",
  "missile",
  "drone",
  "troops",
  "drill",
  "regime-fall",
  "military-action",
  "nuclear",
];

const EASING_IDS = ["ceasefire", "talks", "summit", "peace-deal", "agreement", "join", "reopen"];

export function questionPolarity(question: string): "escalation" | "easing" | "unknown" {
  const ids = matchKeywordIds(question.toLowerCase());
  const escalation = ids.some((id) => ESCALATION_IDS.includes(id));
  const easing = ids.some((id) => EASING_IDS.includes(id));
  if (escalation && !easing) return "escalation";
  if (easing && !escalation) return "easing";
  return "unknown";
}
