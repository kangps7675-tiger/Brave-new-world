"use client";

import { useCallback, useEffect, useState } from "react";
import {
  countRead,
  countReadToday,
  emptyProgress,
  isRead,
  loadProgress,
  markRead,
  markUnread,
  saveProgress,
  type ReadProgress,
} from "@/lib/mobileApp/deepReportProgress";

/**
 * 심층 보고서 읽음 진도 — 기기 안(localStorage)에만 남는다.
 * 처음 그릴 때는 빈 기록으로 시작하고, 화면이 뜬 뒤 저장된 기록을 읽는다(서버 렌더와 어긋나지 않게).
 */
export function useDeepReportProgress() {
  const [progress, setProgress] = useState<ReadProgress>(() => emptyProgress());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setProgress(loadProgress());
    setReady(true);
  }, []);

  /** 기록이 바뀔 때마다 저장 — 첫 로드 직후의 빈 기록도 그대로 써도 무해하다 */
  useEffect(() => {
    if (!ready) return;
    saveProgress(progress);
  }, [progress, ready]);

  const toggle = useCallback((key: string) => {
    setProgress((prev) => (isRead(prev, key) ? markUnread(prev, key) : markRead(prev, key)));
  }, []);

  const mark = useCallback((key: string) => {
    setProgress((prev) => (isRead(prev, key) ? prev : markRead(prev, key)));
  }, []);

  const read = useCallback((key: string) => isRead(progress, key), [progress]);
  const countIn = useCallback((keys: readonly string[]) => countRead(progress, keys), [progress]);

  return {
    ready,
    toggle,
    mark,
    read,
    countIn,
    today: countReadToday(progress),
    total: countRead(progress),
  };
}
