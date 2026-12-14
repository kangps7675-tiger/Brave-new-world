"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import { zc } from "@/lib/uiStack";
import { PM_ALERT, PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_OK, PM_PAPER, PM_RULE } from "@/components/globe/polymarket/paper";
import type { PolymarketSpikeAlert } from "@/components/globe/polymarket/usePolymarketSpikeAlerts";
import type { SpikeTriggerLine } from "@/lib/polymarket/spikeTrigger";

/**
 * 급등·급락 알림 카드 — 화면 위쪽 가운데에 떠오른다.
 *
 * 왼쪽 독과 오른쪽 도크는 화면 가장자리를 쓰고 있고, 아래쪽은 폰에서 인텔 피드가 덮는다.
 * 가운데 위는 지도 위 하늘 자리라 어느 것과도 겹치지 않는다.
 *
 * 카드는 10초 뒤 스스로 사라진다. 마우스를 올리거나 포커스를 두면 그동안은 남는다.
 * 누르면 그 마켓의 그래프 창이 열린다.
 *
 * 질문 아래 한 줄은 «왜 움직였나»다. 카드가 뜬 뒤에 따로 읽어 오므로(usePolymarketSpikeTrigger)
 * 카드가 뜨는 속도는 그대로다. 읽는 동안에는 «원인 확인 중»이 남는다.
 *
 * 층은 panel — 지도·팝오버 위로 뜨지만, 무엇을 읽고 있든 열어 둔 창은 가린다.
 */

function windowLabel(windowMs: number, en: boolean): string {
  const minutes = Math.max(1, Math.round(windowMs / 60_000));
  return en ? `${minutes} min` : `${minutes}분`;
}

export type PolymarketSpikeCardProps = {
  lang: LabelLanguage;
  alert: PolymarketSpikeAlert;
  autoOpen: boolean;
  onToggleAutoOpen: () => void;
  onOpen: () => void;
  onClose: () => void;
  onHold: () => void;
  onRelease: () => void;
  /** «왜 움직였나» 한 줄 — 조회가 도는 동안에는 checking */
  trigger: SpikeTriggerLine;
};

export function PolymarketSpikeCard({
  lang,
  alert,
  autoOpen,
  onToggleAutoOpen,
  onOpen,
  onClose,
  onHold,
  onRelease,
  trigger,
}: PolymarketSpikeCardProps) {
  const en = lang === "en";
  const up = alert.move.direction === "spike";
  const accent = up ? PM_OK : PM_ALERT;
  const deltaText = formatChangePoints(alert.move.delta);
  const label = up ? (en ? "Spike" : "급등") : en ? "Drop" : "급락";

  return (
    <article
      role="alert"
      data-ui-dismiss
      data-polymarket-spike-card={alert.move.direction}
      aria-label={`${alert.market.question} ${label} ${deltaText}`}
      className={`flash-card-arrive pointer-events-auto w-[min(23rem,calc(100vw-1.5rem))] overflow-hidden border shadow-2xl backdrop-blur-md ${zc("panel")}`}
      style={{ background: PM_PAPER, borderColor: accent, color: PM_INK }}
      onMouseEnter={onHold}
      onMouseLeave={onRelease}
      onFocus={onHold}
      onBlur={onRelease}
    >
      <div className="flex items-center gap-1.5 border-b px-2.5 py-1 font-mono text-micro" style={{ borderColor: PM_RULE }}>
        <span aria-hidden style={{ color: accent }}>
          {up ? "▲" : "▼"}
        </span>
        <span className="font-semibold" style={{ color: accent }}>
          {label}
        </span>
        <span className="tabular-nums" style={{ color: accent }}>
          {deltaText}
        </span>
        <span className="ml-auto tabular-nums" style={{ color: PM_FAINT }}>
          {windowLabel(alert.move.windowMs, en)}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={en ? "Close alert" : "알림 닫기"}
          className="px-1.5 py-0.5 leading-none hover:opacity-70"
          style={{ color: PM_MUTED }}
        >
          ✕
        </button>
      </div>

      <button type="button" onClick={onOpen} className="block w-full px-2.5 py-2 text-left hover:bg-black/[0.03]">
        <p className="line-clamp-2 text-meta leading-snug" style={{ color: PM_INK }}>
          {alert.market.question}
        </p>
        <p
          className="mt-0.5 truncate text-micro leading-snug"
          style={{ color: trigger.kind === "whale" ? PM_BODY : PM_FAINT }}
          data-polymarket-spike-trigger={trigger.kind}
        >
          {trigger.text}
        </p>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-xl font-semibold tabular-nums">{formatProbabilityPercent(alert.move.to)}</span>
          <span className="font-mono text-micro tabular-nums" style={{ color: PM_FAINT }}>
            {en ? `from ${formatProbabilityPercent(alert.move.from)}` : `이전 ${formatProbabilityPercent(alert.move.from)}`}
          </span>
          <span className="ml-auto font-mono text-micro" style={{ color: PM_BODY }}>
            {en ? "Open chart →" : "그래프 열기 →"}
          </span>
        </div>
      </button>

      <div className="flex items-center gap-1.5 border-t px-2.5 py-1" style={{ borderColor: PM_RULE }}>
        <button
          type="button"
          role="switch"
          aria-checked={autoOpen}
          onClick={onToggleAutoOpen}
          className="flex items-center gap-1.5 font-mono text-micro"
          style={{ color: autoOpen ? PM_INK : PM_MUTED }}
        >
          <span
            aria-hidden
            className="inline-block h-2.5 w-4 rounded-full border"
            style={{
              borderColor: autoOpen ? accent : PM_RULE,
              background: autoOpen ? accent : "transparent",
            }}
          />
          {en ? "Auto-open chart" : "급변 시 창 바로 열기"}
        </button>
        <span className="ml-auto font-mono text-micro" style={{ color: PM_FAINT }}>
          Polymarket
        </span>
      </div>
    </article>
  );
}
