/**
 * 속보 카드·표시줄의 「N초 전」 표시. 1분 안은 초 단위로 흐르고 그 뒤는 분 단위다.
 * 시계는 컴포넌트 밖 하나(1초 간격)뿐이고, 각 표시는 글자가 바뀔 때만 다시 그린다.
 * 그래서 카드 100장이 있어도 초마다 다시 그려지는 것은 1분 안의 몇 장뿐이다.
 */
export const LIVE_AGO_TICK_MS = 1000;

export function formatLiveAgo(at: number, now: number, en: boolean): string {
  const s = Math.max(0, Math.floor((now - at) / 1000));
  if (s < 5) return en ? "just now" : "방금";
  if (s < 60) return en ? `${s}s ago` : `${s}초 전`;
  const m = Math.floor(s / 60);
  if (m < 60) return en ? `${m}m ago` : `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 48) return en ? `${h}h ago` : `${h}시간 전`;
  const d = Math.floor(h / 24);
  return en ? `${d}d ago` : `${d}일 전`;
}

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

export function subscribeLiveAgoTick(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === null && typeof window !== "undefined") {
    timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      for (const l of [...listeners]) {
        try {
          l();
        } catch {
          /* 한 표시의 오류가 시계를 멈추지 않게 한다 */
        }
      }
    }, LIVE_AGO_TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}
