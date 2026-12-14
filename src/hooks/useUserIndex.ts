"use client";

import { useEffect, useState } from "react";
import { readIndex, subscribeIndex, type IndexEntry } from "@/lib/userIndexStore";

/**
 * 내 색인함의 지금 값 — 다른 창에서 바뀌어도 따라온다.
 *
 * 첫 렌더는 빈 배열이다(서버에는 localStorage가 없다). 화면이 뜬 뒤 한 번 읽고,
 * 그다음부터는 저장소가 알려 줄 때만 다시 읽는다. 항목이 수십 건 규모라 전체를 다시 읽어도 된다.
 */
export function useUserIndex(): IndexEntry[] {
  const [entries, setEntries] = useState<IndexEntry[]>([]);
  useEffect(() => {
    const sync = () => setEntries(readIndex().entries);
    sync();
    return subscribeIndex(sync);
  }, []);
  return entries;
}
