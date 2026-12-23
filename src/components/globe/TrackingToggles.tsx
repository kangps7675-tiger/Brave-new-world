"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";

type Props = {
  lang: LabelLanguage;
  /**
   * 선박·항공기 줄은 2026-12-15에 지구본 아래 「레이어 칩」으로 나갔다.
   * 같은 스위치가 두 곳에 서면 서로 다른 순간의 값을 보여 주게 되므로 여기서는 받지 않는다.
   * (값을 넘기면 그때만 줄이 살아난다 — 다른 화면이 재사용할 수 있게 남겨 둔다.)
   */
  vesselsOn?: boolean;
  aircraftOn?: boolean;
  onVesselsChange?: (next: boolean) => void;
  onAircraftChange?: (next: boolean) => void;
  /** 새 속보가 오면 지구본에 자동으로 알림을 띄울지 */
  breakingOn?: boolean;
  onBreakingChange?: (next: boolean) => void;
};

/**
 * 지정학 지도 우상단 — 선박(AIS)·항공기(ADS-B) 위치 추적 켜고 끄기.
 *
 * `shrink-0` 은 필수다. 이 상자는 우측 도크와 같은 flex 기둥에 있는데,
 * 도크 칸을 펼쳐 내용이 길어지면 기둥이 모자란 높이를 자식들에게 나눠 물린다.
 * 이 상자는 `overflow-hidden` 이라 줄어든 만큼 그대로 잘려서
 * 「속보 알림」 줄이 잘리거나 상자 아래 테두리에 파묻혀 보였다(2026-12-11).
 * 세 줄은 늘 온전히 보여야 하고, 모자란 높이는 스크롤되는 도크가 가져간다.
 */
export function TrackingToggles({
  lang,
  vesselsOn,
  aircraftOn,
  onVesselsChange,
  onAircraftChange,
  breakingOn,
  onBreakingChange,
}: Props) {
  const en = lang === "en";
  const row =
    "pointer-events-auto flex cursor-pointer select-none items-center gap-1.5 px-2 py-1 font-mono text-micro uppercase tracking-[0.08em] text-cv-termMuted transition hover:text-cv-termText has-[:checked]:text-cv-amberText";
  const box = "h-3 w-3 cursor-pointer accent-cv-amber";
  return (
    <div
      className="pointer-events-auto flex w-fit shrink-0 flex-col divide-y divide-cv-termLine self-end overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_8px_20px_rgba(0,0,0,0.5)]"
      role="group"
      aria-label={en ? "Position tracking" : "위치 추적"}
    >
      {onVesselsChange ? (
        <label className={row}>
          <input
            type="checkbox"
            className={box}
            checked={vesselsOn}
            onChange={(e) => onVesselsChange(e.target.checked)}
          />
          {en ? "Vessels" : "선박 AIS"}
        </label>
      ) : null}
      {onAircraftChange ? (
        <label className={row}>
          <input
            type="checkbox"
            className={box}
            checked={aircraftOn}
            onChange={(e) => onAircraftChange(e.target.checked)}
          />
          {en ? "Aircraft" : "항공기"}
        </label>
      ) : null}
      {onBreakingChange ? (
        <label className={row}>
          <input
            type="checkbox"
            className={box}
            checked={breakingOn ?? true}
            onChange={(e) => onBreakingChange(e.target.checked)}
          />
          {en ? "Breaking alerts" : "속보 알림"}
        </label>
      ) : null}
    </div>
  );
}
