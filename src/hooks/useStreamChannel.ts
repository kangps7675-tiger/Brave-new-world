"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  IDLE_STREAM_SNAPSHOT,
  type StreamChannel,
  type StreamSnapshot,
} from "@/lib/realtime/streamBus";

/**
 * 중앙 실시간 스트림 버스 구독 훅.
 *
 * `enabled`가 참일 때만 채널을 구독한다 — 거짓이면 구독을 풀고,
 * 그 채널의 마지막 구독자가 사라지면 버스가 타이머를 즉시 해제한다.
 * 버스가 「변경 없음」이라 알리지 않으면 같은 스냅샷 객체가 그대로 남아
 * 이 훅을 쓰는 컴포넌트는 다시 그려지지 않는다.
 */
export function useStreamChannel<T>(
  channel: StreamChannel<T> | null,
  enabled = true,
): StreamSnapshot<T> {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!channel || !enabled) return () => undefined;
      return channel.subscribe(onStoreChange);
    },
    [channel, enabled],
  );
  const getSnapshot = useCallback(
    () =>
      channel && enabled
        ? channel.getSnapshot()
        : (IDLE_STREAM_SNAPSHOT as StreamSnapshot<T>),
    [channel, enabled],
  );
  const getServerSnapshot = useCallback(
    () => IDLE_STREAM_SNAPSHOT as StreamSnapshot<T>,
    [],
  );
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
