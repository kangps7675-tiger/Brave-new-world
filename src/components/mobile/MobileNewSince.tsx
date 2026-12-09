"use client";

import { useEffect, useMemo, useState } from "react";
import { newSince, readLastVisit, writeLastVisit } from "@/lib/mobileApp/lastVisit";

const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function ago(ms: number, en: boolean): string {
  const h = Math.max(1, Math.round(ms / 3_600_000));
  if (h < 24) return en ? `${h}h ago` : `${h}시간 전`;
  const d = Math.round(h / 24);
  return en ? `${d}d ago` : `${d}일 전`;
}

/** 이 열람(페이지 로드) 동안 기준선은 하나다. 탭을 오가며 다시 마운트돼도 흔들리지 않는다 */
let sessionBaseline: number | null | undefined;
let sessionDismissed = false;

function ensureSession(): number | null {
  if (sessionBaseline !== undefined) return sessionBaseline;
  sessionBaseline = readLastVisit(storage());
  const stamp = () => writeLastVisit(storage(), Date.now());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") stamp();
  });
  window.addEventListener("pagehide", stamp);
  // 첫 방문은 기준선이 없으니 지금으로 한 번 적어 둔다 — 다음 방문부터 센다
  if (sessionBaseline === null) stamp();
  return sessionBaseline;
}

/**
 * 「지난번 이후 새 사건 N건」 한 줄. 첫 방문이나 새 사건이 없으면 아무것도 그리지 않는다.
 * 기준선은 이 열람에서 한 번 읽고, 화면을 떠날 때 지금으로 갱신한다(규칙은 lib/mobileApp/lastVisit).
 */
export function MobileNewSince({ items, en }: { items: readonly { at: number }[]; en: boolean }) {
  const [baseline, setBaseline] = useState<number | null | undefined>(undefined);
  const [dismissed, setDismissed] = useState(sessionDismissed);

  useEffect(() => {
    setBaseline(ensureSession());
  }, []);

  const found = useMemo(
    () => (baseline === undefined ? null : newSince(items, baseline, Date.now())),
    [items, baseline],
  );
  if (!found || dismissed) return null;
  return (
    <div
      className="flex items-center gap-2 border-b px-3 py-1.5"
      style={{ borderColor: RULE, color: INK }}
      role="status"
      data-mobile-new-since
    >
      <p className="min-w-0 flex-1 text-micro leading-snug">
        <span className="font-bold">
          {en ? `${found.count}${found.capped ? "+" : ""} new case(s)` : `새 사건 ${found.count}${found.capped ? "+" : ""}건`}
        </span>
        <span style={{ color: MUTED }}>
          {en ? ` since your last visit (${ago(Date.now() - found.since, true)})` : ` · 지난 방문(${ago(Date.now() - found.since, false)}) 이후`}
        </span>
      </p>
      <button
        type="button"
        onClick={() => {
          sessionDismissed = true;
          setDismissed(true);
        }}
        className="tap-target text-micro"
        style={{ color: MUTED }}
        aria-label={en ? "Dismiss" : "닫기"}
      >
        ×
      </button>
    </div>
  );
}
