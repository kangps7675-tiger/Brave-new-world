"use client";

import { useEffect, useRef, useState } from "react";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import { recordFlashVerdicts, type VerdictFlip } from "@/lib/news/verdictFlip";

const EMPTY: ReadonlyMap<string, VerdictFlip> = new Map();

/**
 * 화면에 있는 사건들의 판정을 localStorage에 기록하고, 실제로 달라진 사건만 돌려준다.
 *
 * 기록은 마운트 뒤(useEffect)에 한다 — 서버가 그린 HTML에는 배지가 없다가 첫 프레임 뒤에 붙는다.
 * 렌더 중에 저장소를 건드리면 하이드레이션 때 서버 HTML과 어긋나기 때문이다.
 * 목록이 갱신될 때만 다시 계산한다(카드 수십 장 × 기사 묶음 비교를 매 렌더에 돌리지 않게).
 */
export function useVerdictFlips(
  entries: readonly { id: string; verdict: FlashVerdict }[],
): ReadonlyMap<string, VerdictFlip> {
  const [flips, setFlips] = useState<ReadonlyMap<string, VerdictFlip>>(EMPTY);
  const latest = useRef(entries);
  latest.current = entries;
  const signature = entries.map((e) => `${e.id}\u0000${e.verdict}`).join("\u0001");

  useEffect(() => {
    const next = recordFlashVerdicts(latest.current);
    setFlips(next.size === 0 ? EMPTY : new Map(next));
  }, [signature]);

  return flips;
}
