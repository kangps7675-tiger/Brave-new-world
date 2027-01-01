"use client";

import { memo, useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import { LineIcon } from "@/components/ui/LineIcon";
import { zc } from "@/lib/uiStack";
import type { MarketBellEvent } from "@/lib/marketBell";
import { useFirstVisitTourActive } from "@/lib/firstVisitTourState";

/**
 * 장 시작·마감 벨 — PC 데스크톱 전용.
 *
 *  - `MarketBellSwitch`: 3키 트레이더 월 머리의 방송 스위치 옆에 두는 작은 벨 토글.
 *    기본 ON, `localStorage`(`cv-market-bell-pref-v1`)에 기억한다. 모바일(compact · 모바일 UA ·
 *    좁은 화면)이면 아예 그리지 않는다.
 *  - `MarketBellToast`: 정각이 되면 잠깐 뜨는 짧은 배지 — 「NYSE 개장」·「KRX 마감」.
 *    방송이 재생 중일 때도 이 배지만 조용히 뜨고 소리는 나지 않는다. 누르면 닫힌다.
 *    모션 줄이기(`motion-reduce`)에서는 전환 효과 없이 정적으로 뜬다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

export const MarketBellSwitch = memo(function MarketBellSwitch({
  lang,
  compact,
  hidden = false,
  enabled,
  onToggle,
}: {
  lang: LabelLanguage;
  compact: boolean;
  hidden?: boolean;
  enabled: boolean;
  onToggle: () => void;
}) {
  const en = lang === "en";
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    setBlocked(isMobileAudioBlocked());
  }, []);

  // 모바일(compact · 좁은 화면 · 터치 · 모바일 UA)에서는 벨 UI 자체를 그리지 않는다
  if (compact || blocked || hidden) return null;

  return (
    <button
      type="button"
      data-market-bell-switch
      data-market-bell-on={enabled ? "1" : "0"}
      aria-pressed={enabled}
      aria-label={
        enabled
          ? en
            ? "Turn market open and close bells off"
            : "장 시작·마감 벨 끄기"
          : en
            ? "Turn market open and close bells on"
            : "장 시작·마감 벨 켜기"
      }
      title={
        en
          ? "Market open/close bell — NYSE · KRX · TSE · LSE · desktop only. Silent while the live TV is playing."
          : "장 시작·마감 벨 · NYSE · KRX · TSE · LSE · PC 전용 · 방송 재생 중에는 소리 없이 배지만"
      }
      onClick={onToggle}
      className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-1 font-mono text-micro font-bold leading-none transition motion-reduce:transition-none ${FOCUS_RING} ${
        enabled
          ? "border-cv-amber/70 bg-cv-amber/15 text-cv-amberText"
          : "border-cv-termLine bg-cv-termPanel text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText"
      }`}
    >
      <span aria-hidden className="inline-flex items-center leading-none">
        <LineIcon name="bell" size={14} />
      </span>
      <span>{en ? "Bell" : "벨"}</span>
      <span data-market-bell-state>{enabled ? (en ? "ON" : "켬") : en ? "OFF" : "끔"}</span>
    </button>
  );
});

export const MarketBellToast = memo(function MarketBellToast({
  lang,
  events,
  onDismiss,
}: {
  lang: LabelLanguage;
  events: readonly MarketBellEvent[];
  onDismiss: () => void;
}) {
  const en = lang === "en";
  /** 첫 방문 투어 중에는 같은 상단 가운데 자리(z 1000)라 배지를 내린다 — 투어가 끝나면 다시 뜬다 */
  const firstVisitTourActive = useFirstVisitTourActive();
  if (events.length === 0 || firstVisitTourActive) return null;
  const text = events.map((event) => (en ? event.labelEn : event.labelKo)).join(" · ");
  return (
    <div
      role="status"
      aria-live="polite"
      data-market-bell-toast
      className={`pointer-events-none fixed left-1/2 top-3 flex -translate-x-1/2 ${zc("toast")}`}
    >
      <button
        type="button"
        data-market-bell-toast-dismiss
        onClick={onDismiss}
        title={en ? "Dismiss" : "닫기"}
        className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-[2px] border border-cv-amber/70 bg-cv-termBg/95 px-3 py-1.5 font-mono text-meta font-bold leading-none tracking-[0.04em] text-cv-amberText shadow-[0_8px_24px_rgba(0,0,0,0.55)] transition-opacity motion-reduce:transition-none ${FOCUS_RING}`}
      >
        <span aria-hidden className="inline-flex items-center leading-none">
          <LineIcon name="bell" size={14} />
        </span>
        <span data-market-bell-toast-text>{text}</span>
      </button>
    </div>
  );
});
