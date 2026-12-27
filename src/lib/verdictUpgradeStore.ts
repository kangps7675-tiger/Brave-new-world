import type { VerdictUpgrade } from "@/lib/verdictUpgradeBurst";

/**
 * 판정 승급을 알리는 작은 구독 저장소. 속보 데스크가 승급을 감지해 넣고,
 * 도장 카드와 지구본 링이 각자 받아 그린다. 컴포넌트 밖에 두어 서로를 props로 엮지 않는다.
 * 구독자가 없을 때 들어온 승급은 버린다 — 나중에 화면이 뜬 뒤 옛 승급이 터지면 안 된다.
 */

type Listener = (upgrade: VerdictUpgrade) => void;

const listeners = new Set<Listener>();

export function subscribeVerdictUpgrades(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitVerdictUpgrades(upgrades: readonly VerdictUpgrade[]): void {
  for (const upgrade of upgrades) {
    for (const listener of [...listeners]) {
      try {
        listener(upgrade);
      } catch {
        /* 한 구독자의 오류가 다른 구독자의 연출을 막지 않는다 */
      }
    }
  }
}
