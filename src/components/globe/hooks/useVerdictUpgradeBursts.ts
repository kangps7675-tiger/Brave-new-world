"use client";

import { useEffect, useRef } from "react";
import type { VerdictFlip } from "@/lib/news/verdictFlip";
import { pickVerdictUpgrades, upgradeKey } from "@/lib/verdictUpgradeBurst";
import { emitVerdictUpgrades } from "@/lib/verdictUpgradeStore";

const DONE_KEY = "cv-verdict-upgrade-done";
const DONE_KEEP = 200;

function readDone(): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(DONE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

function writeDone(done: Set<string>) {
  try {
    window.sessionStorage.setItem(DONE_KEY, JSON.stringify([...done].slice(-DONE_KEEP)));
  } catch {
    /* 저장이 막혀도 연출은 한 번 뜬다. 같은 탭에서 다시 마운트될 때만 중복될 수 있다 */
  }
}

/**
 * 속보 데스크가 감지한 판정 변경 가운데 올라간 것을 연출 저장소로 보낸다.
 * 한 번 띄운 승급(사건 + 새 판정)은 탭 세션 동안 다시 띄우지 않는다.
 * 숨은 탭에서는 띄우지 않는다. 돌아왔을 때 이미 지난 연출이 한꺼번에 터지지 않게 하려는 것이다.
 */
export function useVerdictUpgradeBursts(
  flips: ReadonlyMap<string, VerdictFlip>,
  items: readonly { id: string; title: string; at: number; lat?: number; lng?: number }[],
  enabled: boolean,
): void {
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    if (!enabled || flips.size === 0 || typeof document === "undefined" || document.hidden) return;
    const done = readDone();
    const picked = pickVerdictUpgrades(flips, itemsRef.current, done, Date.now());
    if (picked.length === 0) return;
    for (const upgrade of picked) done.add(upgradeKey(upgrade.id, upgrade.to));
    writeDone(done);
    emitVerdictUpgrades(picked);
  }, [flips, enabled]);
}
