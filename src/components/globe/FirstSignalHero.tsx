"use client";

import { useMemo } from "react";
import { useLeadLagSignals } from "@/hooks/useLeadLagSignals";
import type { LeadLagNewsItem } from "@/lib/marketLeadLag";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  FIRST_SIGNAL_EMPTY,
  FIRST_SIGNAL_EMPTY_NOTE,
  FIRST_SIGNAL_KICKER,
  pickFirstSignalHero,
  type FirstSignalHeroModel,
  type FirstSignalLivePriority,
  type HeroSignalFocus,
} from "@/lib/firstSignalHero";

/**
 * 첫 화면 「핵심 선행 신호 히어로」 — 지구본 위(desktop/tablet)와 폰 사건 탭 맨 위에 선다.
 *
 * 새 방문자가 접속하고 3초 안에 «지금 뉴스보다 먼저 튄 신호 1건»을 보도록,
 * 실제로 수집한 선행 피드(`useLeadLagSignals`)에서 가장 무거운 신호 하나만 적는다.
 * 수집된 신호가 없으면 문장을 지어내지 않고 「현재 최신 급변 신호 감시 중」으로만 적는다.
 *
 * 「지구본에서 보기」는 신호 주체의 좌표(`focus`)로 지구본을 옮긴다. 좌표가 없는 신호(거시·국채)는
 * 버튼을 달지 않는다.
 */

/** 폰 변형 — 앱 껍데기와 같은 IBM Carbon + 블룸버그 터미널 팔레트(2026-12-21) */
const MT_BG = "#02040a";
const MT_PANEL = "#0f172a";
const MT_LINE = "#334155";
const MT_TEXT = "#f1f5f9";
const MT_TEXT2 = "#cbd5e1";
const MT_TEXT3 = "#94a3b8";
const MT_AMBER = "#f59e0b";

export type FirstSignalHeroVariant = "globe" | "mobile";

export type FirstSignalHeroViewProps = {
  model: FirstSignalHeroModel | null;
  en: boolean;
  variant?: FirstSignalHeroVariant;
  /** 지금 들어온 실시간 시그널(물리 이상치·예측시장 급등락·트리거) — 있으면 정적 선행 피드보다 먼저 뜬다 */
  livePriority?: FirstSignalLivePriority | null;
  /** 좌표가 있는 신호를 눌렀을 때 — 지구본은 그 좌표로 날아가고, 폰은 지도 탭에서 그 자리를 보여 준다 */
  onGoToSignal?: (model: FirstSignalHeroModel) => void;
  onGoToLive?: (focus: HeroSignalFocus) => void;
};

function metaLine(model: FirstSignalHeroModel): string {
  return [model.source, model.ageLabel].filter((part): part is string => Boolean(part)).join(" · ");
}

/** 순수 표현 — 테스트는 이 컴포넌트를 정적으로 그려 본다 */
export function FirstSignalHeroView({
  model,
  en,
  variant = "globe",
  livePriority = null,
  onGoToSignal,
  onGoToLive,
}: FirstSignalHeroViewProps) {
  const lang = en ? "en" : "ko";
  const kicker = FIRST_SIGNAL_KICKER[lang];
  const emptyText = FIRST_SIGNAL_EMPTY[lang];
  const emptyNote = FIRST_SIGNAL_EMPTY_NOTE[lang];
  const live = livePriority;
  const hasSignal = Boolean(live || model);
  const kindLabel = live ? live.kindLabel : model?.kindLabel ?? "";
  const mainLabel = live ? live.label : model?.label ?? "";
  const mainDetail = live ? [live.detail, live.ageLabel].filter(Boolean).join(" · ") : model?.detail ?? "";
  const mainMeta = live ? (en ? "Live signal" : "실시간 시그널") : model ? metaLine(model) : "";
  const canGo = Boolean((live?.focus && onGoToLive) || (model?.focus && onGoToSignal));
  const handleGo = () => {
    if (live?.focus && onGoToLive) onGoToLive(live.focus);
    else if (model) onGoToSignal?.(model);
  };

  const goLabel = variant === "mobile"
    ? en ? "Show on map →" : "지도에서 보기 →"
    : en ? "Show on globe →" : "지구본에서 보기 →";

  if (variant === "mobile") {
    return (
      <section
        data-first-signal-hero="mobile"
        data-first-signal-state={hasSignal ? "signal" : "empty"}
        data-first-signal-kind={live ? live.kind : model?.signal.kind}
        data-first-signal-live={live?.kind}
        aria-label={en ? "Lead signal" : "핵심 선행 신호"}
        className="border-b px-3 py-2.5"
        style={{
          borderColor: MT_LINE,
          borderLeft: hasSignal ? `3px solid ${MT_AMBER}` : undefined,
          background: hasSignal ? MT_PANEL : MT_BG,
        }}
      >
        <div className="flex items-baseline gap-1.5">
          <span
            aria-hidden
            className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ background: hasSignal ? MT_AMBER : MT_TEXT3 }}
          />
          <span
            className="shrink-0 font-mono text-micro font-bold uppercase tracking-[0.16em]"
            style={{ color: MT_AMBER }}
          >
            {kicker}
          </span>
          {hasSignal ? (
            <span className="min-w-0 truncate font-mono text-micro" style={{ color: MT_TEXT3 }} data-first-signal-kind-label>
              {kindLabel}
            </span>
          ) : null}
        </div>

        {hasSignal ? (
          <>
            <p className="mt-1 text-body font-bold leading-snug" style={{ color: MT_TEXT }} data-first-signal-label>
              {mainLabel}
            </p>
            <p className="mt-0.5 font-mono text-micro leading-snug tabular-nums" style={{ color: MT_TEXT2 }} data-first-signal-meta>
              {mainMeta}
            </p>
            {mainDetail ? (
              <p className="mt-0.5 text-micro leading-snug" style={{ color: MT_TEXT3 }} data-first-signal-detail>
                {mainDetail}
              </p>
            ) : null}
            {canGo ? (
              <button
                type="button"
                onClick={handleGo}
                data-first-signal-go-to="map"
                aria-label={
                  en ? `Show ${mainLabel} on the map` : `${mainLabel} 지도에서 보기`
                }
                className="mt-2 inline-flex min-h-[36px] items-center rounded-[2px] border px-2.5 py-1 font-mono text-micro font-bold transition-colors active:opacity-80 motion-reduce:transition-none"
                style={{ borderColor: MT_AMBER, background: MT_AMBER, color: MT_BG }}
              >
                {goLabel}
              </button>
            ) : null}
          </>
        ) : (
          <>
            <p className="mt-1 text-body font-bold leading-snug" style={{ color: MT_TEXT }} data-first-signal-empty>
              {emptyText}
            </p>
            <p className="mt-0.5 text-micro leading-snug" style={{ color: MT_TEXT3 }}>
              {emptyNote}
            </p>
          </>
        )}
      </section>
    );
  }

  // 지구본 위 — 터미널 띠. 한 줄에 가깝게 두고 라벨·출처·경과 시간만 적는다
  return (
    <aside
      data-first-signal-hero="globe"
      data-first-signal-state={hasSignal ? "signal" : "empty"}
      data-first-signal-kind={live ? live.kind : model?.signal.kind}
      data-first-signal-live={live?.kind}
      role="status"
      aria-live="polite"
      aria-label={en ? "Lead signal" : "핵심 선행 신호"}
      className={`pointer-events-auto flex w-full max-w-[34rem] overflow-hidden rounded-[2px] border text-cv-termText shadow-[0_10px_28px_rgba(0,0,0,0.55)] ${
        hasSignal ? "items-stretch border-cv-amber/55 bg-cv-termBg/95" : "items-center border-cv-termLine bg-cv-termBg/92 px-2.5 py-1.5"
      }`}
    >
      {hasSignal ? (
        <>
          <span aria-hidden className="w-[3px] shrink-0 bg-cv-amber" />
          <div className="min-w-0 flex-1 px-2.5 py-1.5">
            <div className="flex items-baseline gap-2">
              <span
                className="shrink-0 font-mono text-micro font-bold uppercase leading-none tracking-[0.12em] text-cv-amberText"
              >
                {kicker}
              </span>
              <span className="min-w-0 truncate font-mono text-micro leading-none text-cv-termMuted" data-first-signal-kind-label>
                {kindLabel}
              </span>
            </div>
            <p className="mt-1 truncate text-body font-bold leading-tight text-cv-termText" data-first-signal-label>
              {mainLabel}
            </p>
            <p className="mt-0.5 truncate font-mono text-micro leading-snug text-cv-termMuted" data-first-signal-meta>
              {mainMeta}
              {mainDetail ? <span className="text-cv-termText3"> · {mainDetail}</span> : null}
            </p>
          </div>
          {canGo ? (
            <button
              type="button"
              onClick={handleGo}
              data-first-signal-go-to="globe"
              aria-label={en ? `Show ${mainLabel} on the globe` : `${mainLabel} 지구본에서 보기`}
              className="shrink-0 self-center border-l border-cv-termLine px-3 py-2 font-mono text-micro font-bold uppercase tracking-[0.06em] text-cv-amberText transition hover:bg-cv-amber/10 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber motion-reduce:transition-none"
            >
              {goLabel}
            </button>
          ) : null}
        </>
      ) : (
        <>
          <span aria-hidden className="mr-2 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-cv-amber" />
          <span className="shrink-0 font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-amberText">
            {kicker}
          </span>
          <span className="ml-2 min-w-0 truncate text-caption font-semibold text-cv-termText2" data-first-signal-empty>
            {emptyText}
          </span>
        </>
      )}
    </aside>
  );
}

export function FirstSignalHero({
  lang,
  news,
  variant = "globe",
  enabled = true,
  livePriority = null,
  onGoToSignal,
  onGoToLive,
}: {
  lang: LabelLanguage;
  /** 속보(전선 격화) 신호 원료 — 지구본이 이미 들고 있는 속보 목록을 그대로 넘긴다 */
  news?: readonly LeadLagNewsItem[];
  variant?: FirstSignalHeroVariant;
  /** 첫 화면이 뜨기 전(랜딩 막·게이트)에는 피드를 부르지 않는다 */
  enabled?: boolean;
  /** 실시간 물리 이상치·예측시장 급등락·트리거 — 정적 선행 피드보다 먼저 뜬다 */
  livePriority?: FirstSignalLivePriority | null;
  onGoToSignal?: (model: FirstSignalHeroModel) => void;
  onGoToLive?: (focus: HeroSignalFocus) => void;
}) {
  const en = lang === "en";
  const lead = useLeadLagSignals({ enabled, lang, news });
  const model = useMemo(
    () =>
      enabled
        ? pickFirstSignalHero(lead.signals, { now: lead.now, lang: en ? "en" : "ko" })
        : null,
    [enabled, lead.signals, lead.now, en],
  );
  return (
    <FirstSignalHeroView
      model={model}
      en={en}
      variant={variant}
      livePriority={enabled ? livePriority : null}
      onGoToSignal={onGoToSignal}
      onGoToLive={onGoToLive}
    />
  );
}
