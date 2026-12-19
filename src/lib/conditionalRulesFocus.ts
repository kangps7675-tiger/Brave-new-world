/**
 * 교차 조건 경보 패널 열기 요청 — Flash 배너(«교차 조건 경보»)를 누르면 시장 보드를 열고
 * 그 안의 조건 패널로 시선을 보낸다. GlobeDashboard가 구독해 시장 보드 상태를 켠다.
 */

export type ConditionalRulesPanelRequest = { nonce: number; ruleId: string | null };

let request: ConditionalRulesPanelRequest | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function openConditionalRulesPanel(ruleId: string | null = null, now: number = Date.now()): void {
  request = { nonce: now, ruleId };
  emit();
}

export function getConditionalRulesPanelRequest(): ConditionalRulesPanelRequest | null {
  return request;
}

export function subscribeConditionalRulesPanel(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetConditionalRulesPanel(): void {
  request = null;
  listeners.clear();
}
