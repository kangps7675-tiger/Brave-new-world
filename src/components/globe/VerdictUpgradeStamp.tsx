"use client";

import { useEffect, useRef, useState } from "react";
import { playVerdictUpgradeVoice } from "@/lib/arrivalSound";
import { deviceFitsExtras } from "@/lib/cloudAutoPolicy";
import { flashVerdictLabel } from "@/lib/news/flashVerdict";
import { zc } from "@/lib/uiStack";
import { STAMP_MS, formatUpgradeSince, type VerdictUpgrade } from "@/lib/verdictUpgradeBurst";
import { subscribeVerdictUpgrades } from "@/lib/verdictUpgradeStore";

/** 도장이 종이에 닿는 시각(ms) — 소리와 파문이 이 순간에 맞는다. CSS `cv-vup-slam`의 38%다 */
export const STAMP_IMPACT_MS = 200;

const TONE = {
  confirmed: { color: "#34d399", edge: "rgba(52, 211, 153, 0.55)" },
  likely: { color: "#f59e0b", edge: "rgba(245, 158, 11, 0.5)" },
} as const;

function toneOf(to: VerdictUpgrade["to"]) {
  return to === "confirmed" ? TONE.confirmed : TONE.likely;
}

/** 불꽃 각도 — 매번 같은 모양이 되도록 값을 고정한다. 서버·브라우저 렌더가 같아야 한다 */
function sparkSpecs(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    angle: Math.round((360 / count) * i + (i % 2 ? 7 : -5)),
    dist: 120 + ((i * 37) % 70),
    delay: (i % 3) * 25,
  }));
}

export function VerdictUpgradeStampView({
  upgrade,
  en,
  sparks,
}: {
  upgrade: VerdictUpgrade;
  en: boolean;
  /** 불꽃 수. 약한 기기는 줄인다 */
  sparks: number;
}) {
  const tone = toneOf(upgrade.to);
  const big = upgrade.tier === "big";
  const life = STAMP_MS[upgrade.tier];
  const fromLabel = flashVerdictLabel(upgrade.from, en ? "en" : "ko");
  const toLabel = flashVerdictLabel(upgrade.to, en ? "en" : "ko");
  const since =
    upgrade.sinceMs != null
      ? en
        ? `${formatUpgradeSince(upgrade.sinceMs, true)} after it was posted`
        : `올라온 지 ${formatUpgradeSince(upgrade.sinceMs, false)} 만에`
      : null;

  return (
    <div
      className={`cv-vup pointer-events-none fixed inset-0 ${zc("alert")}`}
      data-verdict-upgrade={upgrade.to}
      data-verdict-upgrade-tier={upgrade.tier}
      role="status"
      aria-live="polite"
      style={{ ["--vup-color" as string]: tone.color, ["--vup-edge" as string]: tone.edge, ["--vup-life" as string]: `${life}ms` }}
    >
      {big ? <div className="cv-vup-edge" aria-hidden="true" /> : null}
      <div className="cv-vup-stage">
        <div className="cv-vup-shake">
          <div className="cv-vup-burst" aria-hidden="true">
            {(big ? [0, 1, 2] : [0, 1]).map((i) => (
              <span key={i} className="cv-vup-wave" style={{ animationDelay: `${STAMP_IMPACT_MS - 10 + i * 130}ms` }} />
            ))}
            {sparkSpecs(sparks).map((s, i) => (
              <span
                key={i}
                className="cv-vup-spark"
                style={{
                  ["--a" as string]: `${s.angle}deg`,
                  ["--d" as string]: `${s.dist}px`,
                  animationDelay: `${STAMP_IMPACT_MS + s.delay}ms`,
                }}
              />
            ))}
          </div>
          <div className="cv-vup-card">
            <div className="cv-vup-stamp" lang={en ? "en" : "ko"}>
              <span className="cv-vup-word">{toLabel}</span>
              <span className="cv-vup-kicker">{en ? "VERDICT UP" : "판정 상향"}</span>
            </div>
            <p className="cv-vup-title">{upgrade.title}</p>
            <p className="cv-vup-meta">
              <span>
                {fromLabel} → <strong>{toLabel}</strong>
              </span>
              {since ? <span>{since}</span> : null}
            </p>
            <p className="cv-vup-note">
              {en ? "Counts independent outlets. This is not a ruling on whether the report is true." : "독립 매체 수로 센 판정이며, 보도가 사실이라는 뜻은 아닙니다."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 판정이 올라간 순간의 도장 연출. 속보 데스크가 승급을 감지하면(`useVerdictUpgradeBursts`) 한 건씩 줄 세워 띄운다.
 * 소리는 도장이 닿는 순간에 맞춘다. 모션 줄이기에서는 파문·불꽃·흔들림이 빠지고 카드만 잠깐 뜬다(CSS).
 */
export function VerdictUpgradeStamp({ en, enabled = true }: { en: boolean; enabled?: boolean }) {
  const [current, setCurrent] = useState<VerdictUpgrade | null>(null);
  const [sparks, setSparks] = useState(14);
  const queueRef = useRef<VerdictUpgrade[]>([]);
  const currentRef = useRef<VerdictUpgrade | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    if (!enabled) return;
    setSparks(deviceFitsExtras() ? 14 : 6);

    const clear = () => {
      for (const t of timersRef.current) window.clearTimeout(t);
      timersRef.current = [];
    };
    const next = () => {
      const upgrade = queueRef.current.shift() ?? null;
      currentRef.current = upgrade;
      setCurrent(upgrade);
      if (!upgrade) return;
      timersRef.current.push(window.setTimeout(() => void playVerdictUpgradeVoice(upgrade.tier), STAMP_IMPACT_MS - 20));
      timersRef.current.push(window.setTimeout(next, STAMP_MS[upgrade.tier]));
    };
    const unsubscribe = subscribeVerdictUpgrades((upgrade) => {
      queueRef.current.push(upgrade);
      if (!currentRef.current) next();
    });
    return () => {
      unsubscribe();
      clear();
      queueRef.current = [];
      currentRef.current = null;
      setCurrent(null);
    };
  }, [enabled]);

  if (!enabled || !current) return null;
  return <VerdictUpgradeStampView key={`${current.id}:${current.to}:${current.at}`} upgrade={current} en={en} sparks={sparks} />;
}
