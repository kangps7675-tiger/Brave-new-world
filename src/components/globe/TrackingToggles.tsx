"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";

type Props = {
  lang: LabelLanguage;
  vesselsOn: boolean;
  aircraftOn: boolean;
  onVesselsChange: (next: boolean) => void;
  onAircraftChange: (next: boolean) => void;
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
    "pointer-events-auto flex cursor-pointer select-none items-center gap-1.5 px-2 py-1 font-mono text-micro uppercase tracking-wider text-amber-100/80 transition hover:text-amber-50 has-[:checked]:text-amber-50";
  const box = "h-3 w-3 cursor-pointer accent-amber-400";
  return (
    <div
      className="pointer-events-auto flex w-fit shrink-0 flex-col divide-y divide-amber-600/20 self-end overflow-hidden rounded-[3px] border border-amber-600/30 bg-[#0d0a06]/94 backdrop-blur-md"
      role="group"
      aria-label={en ? "Position tracking" : "위치 추적"}
    >
      <label className={row}>
        <input
          type="checkbox"
          className={box}
          checked={vesselsOn}
          onChange={(e) => onVesselsChange(e.target.checked)}
        />
        {en ? "Vessels" : "선박 AIS"}
      </label>
      <label className={row}>
        <input
          type="checkbox"
          className={box}
          checked={aircraftOn}
          onChange={(e) => onAircraftChange(e.target.checked)}
        />
        {en ? "Aircraft" : "항공기"}
      </label>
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
