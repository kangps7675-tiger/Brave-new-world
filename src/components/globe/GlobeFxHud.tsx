"use client";

import { memo, useEffect, useState } from "react";
import { noteConfirmedUpgrade, refreshGlobeFxRecent, useGlobeFxStats, type GlobeFxStats } from "@/lib/globeFx/bus";
import { readAutoCamera, writeAutoCamera } from "@/lib/globeFx/autoCamera";
import { heatTier, type HeatTier } from "@/lib/globeFx/model";
import { LiveAgo } from "@/components/globe/LiveAgo";
import { zc } from "@/lib/uiStack";
import { subscribeVerdictUpgrades } from "@/lib/verdictUpgradeStore";

const TIER_COLOR: Record<HeatTier, string> = { calm: "#a8a8a8", warm: "#ff9a3d", hot: "#ff4d3d" };

export function GlobeFxHudView({
  stats,
  en,
  autoCamera = false,
  onToggleCamera,
}: {
  stats: GlobeFxStats;
  en: boolean;
  autoCamera?: boolean;
  onToggleCamera?: () => void;
}) {
  if (stats.total === 0) return null;
  const tier = heatTier(stats.recent);
  const color = TIER_COLOR[tier];
  return (
    <div
      data-globe-fx-hud
      data-heat={tier}
      data-floating-obstacle="globe-fx-hud"
      role="status"
      aria-live="off"
      className={`pointer-events-none fixed left-[4.5rem] top-14 flex items-center gap-3 rounded-[2px] border bg-cv-bg px-2.5 py-1 font-mono text-micro tabular-nums text-cv-text ${zc("mapControl")}`}
      style={{ borderColor: color }}
    >
      <span data-globe-fx-live-dot aria-hidden className="cv-live-dot h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      <span className="font-semibold tracking-wider" style={{ color }}>
        LIVE
      </span>
      <span className="text-cv-text-3">{en ? "Last 10 min" : "최근 10분"}</span>
      <span key={stats.recent} data-globe-fx-recent className="cv-legend-roll text-sm font-semibold" style={{ color }}>
        {stats.recent}
      </span>
      <span className="text-cv-text-3">{en ? "flashes" : "속보"}</span>
      <span className="text-cv-text-3">|</span>
      <span className="text-cv-text-3">{en ? "Upgraded to confirmed" : "확인으로 오름"}</span>
      <span key={`c${stats.confirmedUp}`} data-globe-fx-confirmed className="cv-legend-roll text-sm font-semibold text-cv-text">
        {stats.confirmedUp}
      </span>
      {stats.lastAt > 0 ? (
        <>
          <span className="text-cv-text-3">|</span>
          <span className="text-cv-text-3">{en ? "Last flash" : "마지막 수신"}</span>
          <LiveAgo at={stats.lastAt} en={en} className="text-cv-text" />
        </>
      ) : null}
      {onToggleCamera ? (
        <button
          type="button"
          onClick={onToggleCamera}
          aria-pressed={autoCamera}
          data-globe-fx-camera={autoCamera ? "on" : "off"}
          title={
            en
              ? "When a top-severity flash arrives, the globe moves closer for a few seconds, then returns. Off by default."
              : "경보급 속보가 오면 지구본이 몇 초 다가갔다 돌아옵니다. 기본은 꺼짐입니다."
          }
          className="pointer-events-auto h-5 rounded-[2px] border border-cv-line px-1.5 text-cv-text-2 hover:text-cv-text"
        >
          {en ? "Auto camera" : "자동 카메라"} {autoCamera ? (en ? "on" : "켬") : en ? "off" : "끔"}
        </button>
      ) : null}
    </div>
  );
}

/**
 * 속보가 들어올 때마다 숫자가 톡 튀는 작은 카운터. 이 화면을 연 뒤 받은 건수만 센다(지난 기록이 아니다).
 * 스토어 스냅샷이 바뀔 때와 5초마다만 다시 그려진다.
 */
export const GlobeFxHud = memo(function GlobeFxHud({ en }: { en: boolean }) {
  const stats = useGlobeFxStats();
  const [autoCamera, setAutoCamera] = useState(false);
  useEffect(() => {
    setAutoCamera(readAutoCamera());
  }, []);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) refreshGlobeFxRecent();
    }, 5_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(
    () =>
      subscribeVerdictUpgrades((upgrade) => {
        if (upgrade.to === "confirmed") noteConfirmedUpgrade();
      }),
    [],
  );
  return (
    <GlobeFxHudView
      stats={stats}
      en={en}
      autoCamera={autoCamera}
      onToggleCamera={() => {
        const next = !autoCamera;
        writeAutoCamera(next);
        setAutoCamera(next);
      }}
    />
  );
});
