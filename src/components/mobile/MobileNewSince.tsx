"use client";

import { useMemo, useState } from "react";
import { newSince } from "@/lib/mobileApp/lastVisit";
import { flashVerdictLabel } from "@/lib/news/flashVerdict";
import { WARNING_THEATER_LABEL, warningChangeText } from "@/lib/intel/theaterWarnings";
import type { VerdictChange, TheaterChangeSince } from "@/lib/intel/situationSummary";
import { MT } from "@/components/mobile/mobileTerminal";

const INK = MT.text;
const MUTED = MT.text3;
const RULE = MT.line;
const WARM = MT.amber;

function ago(ms: number, en: boolean): string {
  const h = Math.max(1, Math.round(ms / 3_600_000));
  if (h < 24) return en ? `${h}h ago` : `${h}시간 전`;
  const d = Math.round(h / 24);
  return en ? `${d}d ago` : `${d}일 전`;
}

/** 이 열람 동안 한 번 닫으면 탭을 오가도 다시 뜨지 않는다 */
let sessionDismissed = false;

/**
 * 「지난 확인 이후 변화」 — 새 속보 수, 판정이 바뀐 사건, 징후 단계가 바뀐 전장.
 * 기준선(지난 확인 시각과 그때 본 판정)은 `components/intel/visitSession`이 이 열람 동안 고정한다.
 * 첫 방문이거나 바뀐 것이 없으면 아무것도 그리지 않는다.
 */
export function MobileNewSince({
  items,
  en,
  baseline,
  verdictChanges,
  theaterChanges,
  onOpen,
  embedded = false,
}: {
  items: readonly { at: number }[];
  en: boolean;
  /** 지난 확인 시각. 첫 방문이면 null, 아직 못 읽었으면 undefined */
  baseline: number | null | undefined;
  verdictChanges: readonly VerdictChange[];
  theaterChanges: readonly TheaterChangeSince[];
  onOpen?: (id: string) => void;
  /** 상황 요약 바 바로 아래에 붙일 때: 테두리와 닫기 단추 없이 한 덩어리로 보인다 */
  embedded?: boolean;
}) {
  const [dismissed, setDismissed] = useState(sessionDismissed);

  const found = useMemo(
    () => (baseline === undefined ? null : newSince(items, baseline, Date.now())),
    [items, baseline],
  );
  if (dismissed || baseline === undefined || baseline === null) return null;
  if (!found && verdictChanges.length === 0 && theaterChanges.length === 0) return null;
  const since = found?.since ?? baseline;
  return (
    <div
      className={embedded ? "pt-1" : "border-b px-3 py-1.5"}
      style={{ borderColor: RULE, color: INK }}
      role="status"
      data-mobile-new-since
    >
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 font-mono text-micro font-bold leading-snug tabular-nums">
          {en ? `Since your last check (${ago(Date.now() - since, true)})` : `지난 확인(${ago(Date.now() - since, false)}) 이후 변화`}
        </p>
        {embedded ? null : (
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
        )}
      </div>
      <ul className="mt-0.5 space-y-0.5 text-micro leading-snug">
        {found ? (
          <li data-mobile-new-since-count className="font-mono tabular-nums" style={{ color: MT.text2 }}>
            {en ? `${found.count}${found.capped ? "+" : ""} new report(s)` : `새 속보 ${found.count}${found.capped ? "+" : ""}건`}
          </li>
        ) : null}
        {theaterChanges.map(({ theater, change }) => (
          <li key={theater} data-mobile-new-since-theater>
            <span className="font-semibold" style={{ color: WARM }}>
              {en ? "Indication step" : "징후 단계"}
            </span>{" "}
            {en ? WARNING_THEATER_LABEL[theater].en : WARNING_THEATER_LABEL[theater].ko} {warningChangeText(change, en)}
          </li>
        ))}
        {verdictChanges.slice(0, 3).map((c) => (
          <li key={c.id} className="flex items-center gap-1" data-mobile-new-since-verdict={c.id}>
            <span className="shrink-0 font-semibold" style={{ color: WARM }}>
              {en ? "Status" : "판정"} {flashVerdictLabel(c.from, en ? "en" : "ko")} → {flashVerdictLabel(c.to, en ? "en" : "ko")}
            </span>
            {onOpen ? (
              <button
                type="button"
                onClick={() => onOpen(c.id)}
                className="flex min-h-[44px] min-w-0 items-center truncate text-left underline decoration-dotted underline-offset-2"
              >
                {c.title}
              </button>
            ) : (
              <span className="min-w-0 truncate">{c.title}</span>
            )}
          </li>
        ))}
        {verdictChanges.length > 3 ? (
          <li style={{ color: MUTED }}>
            {en ? `${verdictChanges.length - 3} more status changes` : `판정이 바뀐 사건 ${verdictChanges.length - 3}건 더`}
          </li>
        ) : null}
      </ul>
    </div>
  );
}
