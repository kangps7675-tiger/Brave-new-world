"use client";

import { memo, useCallback, useSyncExternalStore } from "react";
import { formatLiveAgo, subscribeLiveAgoTick } from "@/lib/liveDesk/liveAgo";

/**
 * 「12초 전」처럼 초 단위로 흐르는 시간. 글자가 바뀔 때만 이 조각만 다시 그린다.
 * 모든 표시가 같은 1초 시계를 구독하지만 읽은 글자가 같으면 다시 그리지 않는다(1분 넘은 표시는 분마다 한 번).
 */
function LiveAgoImpl({ at, en, className }: { at: number; en: boolean; className?: string }) {
  const subscribe = useCallback((cb: () => void) => subscribeLiveAgoTick(cb), []);
  const snapshot = useCallback(() => formatLiveAgo(at, Date.now(), en), [at, en]);
  const text = useSyncExternalStore(subscribe, snapshot, () => formatLiveAgo(at, at, en));
  return (
    <span className={className} data-live-ago>
      {text}
    </span>
  );
}

export const LiveAgo = memo(LiveAgoImpl);
