"use client";

import { useRef } from "react";
import type { CSSProperties } from "react";
import { usePaperFlyOnUnmount } from "@/hooks/usePaperFlyOnUnmount";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import { formatCauseSource } from "@/lib/flashBanner";
import { z, zc } from "@/lib/uiStack";
import { PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_PAPER, PM_RULE } from "@/components/globe/polymarket/paper";
import type { PolymarketSpikeAlert } from "@/components/globe/polymarket/usePolymarketSpikeAlerts";
import type { SpikeTriggerLine } from "@/lib/polymarket/spikeTrigger";
import { LineIcon } from "@/components/ui/LineIcon";
import { BaselineChip } from "@/components/globe/BaselineChip";
import {
  surgeGaugeAria,
  surgeGaugeFraction,
  surgeGaugeThresholdFraction,
} from "@/lib/polymarket/surgeGauge";

/**
 * 급등·급락 알림 카드 — 화면 위쪽 가운데에 떠오른다.
 *
 * 왼쪽 독과 오른쪽 도크는 화면 가장자리를 쓰고 있고, 아래쪽은 폰에서 인텔 피드가 덮는다.
 * 가운데 위는 지도 위 하늘 자리라 어느 것과도 겹치지 않는다.
 *
 * 카드는 10초 뒤 스스로 사라진다. 마우스를 올리거나 포커스를 두면 그동안은 남는다.
 * 누르면 그 마켓의 그래프 창이 열린다.
 *
 * 「번쩍」 — 급변은 숫자만 바뀌는 일이라 예전 카드는 눈에 잘 걸리지 않았다.
 * 지금은 카드가 스프링처럼 튀어나오고, 테두리 밖으로 네온 빛이 숨을 쉰다. 맨 윗줄은
 * 급등·급락 배지가 색으로 오르내린다. 모션 줄이기면 셋 다 멈추고 색만 남는다.
 *
 * 질문 아래 한 줄은 «왜 움직였나»다. 카드가 뜬 뒤에 따로 읽어 오므로(usePolymarketSpikeTrigger)
 * 카드가 뜨는 속도는 그대로다. 읽는 동안에는 «원인 확인 중»이 남는다.
 *
 * 층은 panel — 지도·팝오버 위로 뜬다. 큰 예측시장 창이 열려 있으면 카드 묶음을 아예
 * 띄우지 않는다(shouldShowSpikeCardStack).
 */

function windowLabel(windowMs: number, en: boolean): string {
  const minutes = Math.max(1, Math.round(windowMs / 60_000));
  return en ? `in ${minutes} min` : `${minutes}분 만에`;
}

/** 기준값이 언제 것인지 — «이전»만 적으면 어느 시점의 값과 비교했는지 알 수 없다 */
function agoLabel(windowMs: number, en: boolean): string {
  const minutes = Math.max(1, Math.round(windowMs / 60_000));
  return en ? `${minutes} min ago` : `${minutes}분 전`;
}

/**
 * 급변 카드 묶음을 화면에 띄울지.
 *
 * 큰 예측시장 창(호가창·예측 시장·매크로 데스크)이 열려 있으면 카드를 겹쳐 띄우지 않는다.
 * 창이 목록과 실시간 확률을 이미 보여 주고, 화면 가운데 카드 세 장이 쌓이면 차트·목록·
 * 선행 신호를 가린다(2026-12-22 점검). 창을 닫은 뒤 카드 수명(10초)이 남았으면 다시 뜬다.
 */
export function shouldShowSpikeCardStack(input: { dialogOpen: boolean; alertCount: number }): boolean {
  return !input.dialogOpen && input.alertCount > 0;
}

/** 방향별 네온 색 — 카드 테두리와 배지, 바깥 빛이 모두 이 둘을 쓴다 */
export const SPIKE_NEON: Record<"spike" | "drop", { edge: string; soft: string }> = {
  spike: { edge: "#22C55E", soft: "rgba(16,185,129,0.6)" },
  drop: { edge: "#F43F5E", soft: "rgba(239,68,68,0.6)" },
};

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
  // 시간이 다 되거나 ×로 닫으면 예측 시장 칩으로 날아간다. 눌러서 창을 연 경우는 창이 칩 옆에서 열리므로 날리지 않는다
  const paperRef = useRef<HTMLElement>(null);
  const openedRef = useRef(false);
  usePaperFlyOnUnmount(paperRef, { targets: ["[data-polymarket-nav-chip] button"], zIndex: z("panel") }, openedRef);
  const up = alert.move.direction === "spike";
  const neon = SPIKE_NEON[up ? "spike" : "drop"];
  const accent = neon.edge;
  const deltaText = formatChangePoints(alert.move.delta);
  const label = up ? (en ? "SURGE" : "급등") : en ? "DROP" : "급락";
  // 예측시장 급변 게이지 — 알림이 들고 있는 실제 움직임 폭(move.delta)만 쓴다
  const gaugeFraction = surgeGaugeFraction(alert.move.delta);
  const gaugeThreshold = surgeGaugeThresholdFraction();
  /** 연관 속보의 발행처·시각 — 값이 없으면 그 줄을 그리지 않는다 */
  const causeSource = alert.cause ? formatCauseSource(alert.cause, alert.shownAt, lang) : "";

  return (
    <article
      ref={paperRef}
      role="alert"
      data-ui-dismiss
      data-polymarket-spike-card={alert.move.direction}
      aria-label={`${alert.market.question} ${label} ${deltaText}`}
      className={`spike-card-pop spike-card-glow pointer-events-auto w-[min(23rem,calc(100vw-1.5rem))] overflow-hidden border-[3px] shadow-2xl ${zc("panel")}`}
      style={
        {
          "--spike-edge": neon.edge,
          "--spike-soft": neon.soft,
          background: PM_PAPER,
          borderColor: accent,
          color: PM_INK,
        } as CSSProperties
      }
      onMouseEnter={onHold}
      onMouseLeave={onRelease}
      onFocus={onHold}
      onBlur={onRelease}
    >
      <div className="flex items-center gap-1.5 border-b px-2.5 py-1 font-mono text-micro" style={{ borderColor: PM_RULE }}>
        {/* 배지 — 방향과 폭을 색 하나로 먼저 읽힌다 */}
        <span
          data-polymarket-spike-badge
          className="spike-badge-flash inline-flex shrink-0 items-center gap-1 px-2 py-1 text-meta font-extrabold uppercase leading-none tracking-[0.1em]"
          style={{ background: accent, color: up ? "#052e1b" : "#2b0710" }}
        >
          <span aria-hidden>{up ? "▲" : "▼"}</span>
          <LineIcon name="bolt" size={14} />
          {label}
        </span>
        <span className="font-mono text-caption font-extrabold tabular-nums" style={{ color: accent }}>
          {deltaText}
        </span>
        <span className="ml-auto shrink-0 tabular-nums" style={{ color: PM_FAINT }}>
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

      {/* 예측시장 급변 게이지 — 실제 움직임 폭(move.delta)만 쓴다. 문턱 3%p·가득 10%p는 시작값 */}
      <div
        data-pm-surge-gauge={alert.move.direction}
        role="img"
        aria-label={surgeGaugeAria(alert.move.delta, en)}
        title={surgeGaugeAria(alert.move.delta, en)}
        className="relative mx-2.5 mb-1 mt-1.5 h-1.5 overflow-hidden rounded-sm"
        style={{ background: "rgba(15, 23, 42, 0.12)" }}
      >
        <span
          className="spike-gauge-fill block h-full"
          style={{ width: `${Math.round(gaugeFraction * 100)}%`, background: accent }}
        />
        <span
          aria-hidden
          data-pm-surge-gauge-threshold
          className="absolute top-0 h-full w-px"
          style={{ left: `${Math.round(gaugeThreshold * 100)}%`, background: "rgba(15, 23, 42, 0.55)" }}
        />
      </div>

      <button
        type="button"
        onClick={() => {
          openedRef.current = true;
          onOpen();
        }}
        className="block w-full px-2.5 py-2 text-left hover:bg-black/[0.03]">
        <p className="line-clamp-2 text-meta leading-snug" style={{ color: PM_INK }}>
          {alert.market.question}
        </p>
        {/*
          «왜 튀었나» — 확률이 움직였다는 사실만으로는 그 폭의 뜻을 모른다.
          보도가 있었는지, 큰손이 움직였는지, 확인했는데 아무것도 없었는지를 한 줄로 못 박는다.
          확인 못 한 것은 «원인 미확인 (근거 응답 없음)»로 남긴다 — 지어내지 않는다.

          수신함 속보 중에 이 마켓과 같은 주체·사안을 다룬 글이 있으면 그것을 먼저 적는다
          (`alert.cause`). 「속보 뜸」만으로는 어느 기사인지가 남지 않아서, 읽는 사람이 다시
          기사를 찾아 나서야 했다. 원인이라고 쓰지는 않는다 — 같은 사안을 다룬 «연관 속보»다.
        */}
        {alert.cause ? (
          <div
            className="mt-1.5 flex items-start gap-1.5 border-l-2 pl-1.5"
            style={{ borderColor: accent }}
            data-polymarket-spike-cause
          >
            <span
              aria-hidden
              className="mt-[1px] shrink-0 px-1 font-mono text-micro font-extrabold leading-[1.3]"
              style={{ background: accent, color: up ? "#052e1b" : "#2b0710" }}
            >
              {en ? "NEWS" : "속보"}
            </span>
            <span className="min-w-0 flex-1 leading-snug" data-polymarket-spike-cause-text>
              <span className="line-clamp-2 font-sans text-caption font-bold" style={{ color: PM_INK }}>
                {alert.cause.title}
              </span>
              {causeSource ? (
                <span className="mt-0.5 block font-mono text-micro" style={{ color: PM_MUTED }}>
                  {causeSource}
                </span>
              ) : null}
            </span>
          </div>
        ) : (
          <div
            className="mt-1.5 flex items-start gap-1.5 border-l-2 pl-1.5"
            style={{ borderColor: accent }}
            data-polymarket-spike-why
          >
            <span
              aria-hidden
              className="mt-[1px] shrink-0 px-1 font-mono text-micro font-extrabold leading-[1.3]"
              style={{ background: accent, color: up ? "#052e1b" : "#2b0710" }}
            >
              {en ? "WHY" : "왜"}
            </span>
            <span
              className="min-w-0 flex-1 font-sans text-caption font-bold leading-snug"
              style={{ color: trigger.kind === "unknown" || trigger.kind === "checking" ? PM_MUTED : PM_INK }}
              data-polymarket-spike-trigger={trigger.kind}
            >
              {trigger.text}
            </span>
          </div>
        )}
        {alert.baseline === undefined ? (
          <div
            className="mt-1.5 font-mono text-micro"
            style={{ color: PM_MUTED }}
            data-polymarket-spike-baseline="checking"
          >
            {en ? "Checking baseline…" : "기준선 확인 중…"}
          </div>
        ) : alert.baseline ? (
          <div className="mt-1.5" data-polymarket-spike-baseline>
            <BaselineChip baseline={alert.baseline} lang={lang} variant="paper" />
          </div>
        ) : null}
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-xl font-semibold tabular-nums">{formatProbabilityPercent(alert.move.to)}</span>
          <span className="font-mono text-micro tabular-nums" style={{ color: PM_FAINT }} data-polymarket-spike-from>
            {en
              ? `${formatProbabilityPercent(alert.move.from)} · ${agoLabel(alert.move.windowMs, true)}`
              : `${agoLabel(alert.move.windowMs, false)} ${formatProbabilityPercent(alert.move.from)}`}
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
            className="inline-block h-2.5 w-4 rounded-[1px] border"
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
