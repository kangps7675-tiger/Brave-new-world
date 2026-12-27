/**
 * 3키 트레이딩 월 좌측 속보 — 새로 도착한 카드에만 흰색 깜빡임 → 적재 모션을 붙이는 계산.
 *
 * React 없이 동작하는 작은 컨트롤러다(타이머는 전역 setTimeout/clearTimeout — 브라우저·테스트 모두).
 *  - 첫 update() 호출은 **기준선**만 잡는다: 첫 마운트(초기 로드)에는 아무 카드도 깜빡이지 않는다.
 *  - 그 뒤 update()에서 처음 보는 id만 새 카드로 세어 잠깐 active에 담고,
 *    `clearMs`(기본 820ms — CSS `.cv-trader-card-arrive` 총 길이와 같다) 뒤 스스로 뺀다.
 *  - 한 번 본 id는 `takeFreshCardIds`가 계속 기억한다 — 정렬이 바뀌거나 목록에서 빠졌다 돌아와도 다시 깜빡이지 않는다.
 *  - 한 번에 여러 건이 쏟아질 때 도배되지 않게 상한(`max`, 기본 6장)까지만 깜빡인다.
 *  - destroy()가 남은 타이머를 모두 지운다(언마운트 cleanup).
 */

import { takeFreshCardIds } from "@/lib/liveDesk/cardBlink";

/** 흰 깜빡임 → 적재 모션이 끝나고 안정 상태로 돌아오는 시간. globals.css `.cv-trader-card-arrive`와 같은 값 */
export const TRADER_CARD_ARRIVE_MS = 820;

/** 한 번에 깜빡이는 새 카드 상한 — 첫 폴링에 수십 건이 들어와도 도배되지 않게 */
export const TRADER_CARD_ARRIVE_MAX = 6;

export type TraderCardArrivalOptions = {
  clearMs?: number;
  max?: number;
};

export type TraderCardArrival = {
  /** 지금 흰 깜빡임이 붙어 있는 카드 id */
  active(): ReadonlySet<string>;
  /** 화면에 그려진 카드 id 목록. 첫 호출은 기준선만 잡고 []를 돌려준다 */
  update(ids: readonly string[]): readonly string[];
  /** 남은 타이머 정리 */
  destroy(): void;
};

export function createTraderCardArrival(
  onChange: (active: ReadonlySet<string>) => void,
  { clearMs = TRADER_CARD_ARRIVE_MS, max = TRADER_CARD_ARRIVE_MAX }: TraderCardArrivalOptions = {},
): TraderCardArrival {
  /** 기준선(처음 본 id 집합) — 처음엔 null이라 첫 update가 기준선만 세운다 */
  let seen: Set<string> | null = null;
  const active = new Set<string>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const expire = (id: string) => {
    timers.delete(id);
    if (!active.delete(id)) return;
    onChange(new Set(active));
  };

  return {
    active: () => active,
    update(ids) {
      if (seen === null) {
        seen = new Set(ids);
        return [];
      }
      const fresh = takeFreshCardIds(seen, ids).slice(0, Math.max(0, max));
      if (fresh.length === 0) return [];
      for (const id of fresh) {
        const prev = timers.get(id);
        if (prev != null) clearTimeout(prev);
        active.add(id);
        timers.set(
          id,
          setTimeout(() => expire(id), clearMs),
        );
      }
      onChange(new Set(active));
      return fresh;
    },
    destroy() {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      active.clear();
    },
  };
}
