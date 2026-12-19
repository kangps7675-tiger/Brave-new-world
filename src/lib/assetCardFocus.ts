/**
 * 개별 자산 상세 카드 열기 요청 — Flash 배너(개별 자산 급등락·물리 신호의 참고 노출 자산)를
 * 누르면 시장 보드를 열고 그 안의 자산 상세 카드(차트·선행신호·시차 레이더가 있는 판)로 시선을 보낸다.
 *
 * `conditionalRulesFocus`와 같은 모양이다. GlobeDashboard가 구독해 시장 보드 상태를 켜고,
 * MarketMoversCard가 구독해 상세 카드로 열 심볼을 고른다.
 */

export type AssetCardRequest = { symbol: string; nonce: number };

let request: AssetCardRequest | null = null;
let seq = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function openAssetCard(symbol: string): void {
  const trimmed = symbol?.trim();
  if (!trimmed) return;
  seq += 1;
  request = { symbol: trimmed, nonce: seq };
  emit();
}

export function getAssetCardRequest(): AssetCardRequest | null {
  return request;
}

export function subscribeAssetCard(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetAssetCardRequest(): void {
  request = null;
  seq = 0;
  listeners.clear();
}
