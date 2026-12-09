/**
 * 새 속보가 들어온 자리에 한 번 퍼지는 고리(ping)의 규칙 — 순수 코드. 그리는 일은 MapGlobeView가 맡는다.
 *
 * 지구본이 시끄러워지지 않게 지키는 것
 *  - 새로 들어온 것만: 처음 받은 목록은 기준선이라 울리지 않는다.
 *  - 최근(fresh)인 것만. 오래된 사건이 뒤늦게 목록에 끼어도 울리지 않는다.
 *  - 한 번에 하나씩, 간격을 두고(GAP). 몰려 들어오면 대기는 QUEUE_MAX까지만 두고 나머지는 버린다 — 점은 이미 지도에 있다.
 *  - 고리는 알림일 뿐 판정이 아니다. 색은 점의 색(분류)을 따르고, 확인 여부는 사건 파일과 콜아웃의 판정 칩이 말한다.
 */
export const PING_LIFE_MS = 2_600;
export const PING_GAP_MS = 700;
export const PING_QUEUE_MAX = 6;

export type PingPoint = { id: string; lat: number; lng: number; color: string; fresh: 0 | 1 };

export function createPingTracker() {
  let known: Set<string> | null = null;
  let queue: PingPoint[] = [];
  let lastAt = Number.NEGATIVE_INFINITY;

  return {
    ingest(points: readonly PingPoint[]) {
      if (known === null) {
        known = new Set(points.map((p) => p.id));
        return;
      }
      for (const p of points) {
        if (known.has(p.id)) continue;
        known.add(p.id);
        if (p.fresh !== 1) continue;
        if (queue.length < PING_QUEUE_MAX) queue.push(p);
      }
    },
    /** 지금 울릴 차례인 점. 간격이 안 지났거나 대기가 없으면 null */
    take(now: number): PingPoint | null {
      if (queue.length === 0 || now - lastAt < PING_GAP_MS) return null;
      lastAt = now;
      return queue.shift() ?? null;
    },
    /** 숨김 탭 등 — 쌓인 대기를 버린다. 돌아왔을 때 한꺼번에 울리지 않게 */
    clear() {
      queue = [];
    },
    pending() {
      return queue.length;
    },
  };
}

/** 고리의 한 프레임. age는 울린 뒤 지난 ms. 수명이 끝나면 null */
export function ringFrame(age: number): { radius: number; opacity: number } | null {
  if (age < 0 || age >= PING_LIFE_MS) return null;
  const t = age / PING_LIFE_MS;
  const ease = 1 - (1 - t) ** 3;
  return { radius: 5 + 27 * ease, opacity: 0.85 * (1 - t) ** 1.5 };
}
