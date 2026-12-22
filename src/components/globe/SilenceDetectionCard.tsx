"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  SILENCE_BOARD_NOTE,
  SILENCE_BOARD_TITLE,
  SILENCE_EXCLUDED_LABEL,
  SILENCE_NO_BASELINE_LABEL,
  SILENCE_NORMAL_LABEL,
  SILENCE_OBSERVATION_NOTE,
  formatSilenceDropPct,
  formatSilenceLastSeen,
  formatSilenceValue,
  type SilenceBoard,
  type SilenceSignalView,
} from "@/lib/silenceDetection";

/**
 * 상황실 요약 탭의 「침묵 감지」 카드 — 평시 대비 신호 급감/미수신 '관측 사실'만 보여 준다.
 *
 * - 정적 카드다(새 애니메이션 없음). 데스크톱·모바일 공통으로 같은 마크업을 쓴다.
 * - 수집기 장애·stale 신호는 절대 침묵 줄에 서지 않는다(「수집 상태 확인 불가 · 침묵 판정 제외」).
 * - 기준선이 없는 신호는 「기준선 미확보」로만 남긴다.
 * - 침묵 줄에는 현재 값·평시 기준치·마지막 관측 시각·출처를 함께 적는다.
 */

const TONE = {
  amber: "#f59e0b",
  cyan: "#22d3ee",
  slate: "#94a3b8",
  green: "#34d399",
} as const;

function sourceLabel(url: string | null, en: boolean): string {
  try {
    if (!url) return "";
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return en ? "source" : "출처";
  }
}

function ObservedRow({ view, lang }: { view: SilenceSignalView; lang: LabelLanguage }) {
  const en = lang === "en";
  const host = sourceLabel(view.sourceUrl, en);
  return (
    <li
      data-silence-row={view.id}
      data-silence-verdict={view.verdict}
      data-silence-feed={view.feedState}
      className="border-b border-cv-termLine/50 py-1.5 last:border-b-0"
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-micro font-semibold leading-tight text-cv-termText">{view.label[lang]}</span>
        <span
          className="rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
          style={{ borderColor: TONE.amber, color: TONE.amber, background: "rgba(2,4,10,0.6)" }}
        >
          {view.verdictDetail[lang]}
        </span>
        <span className="font-mono text-micro leading-none text-cv-termMuted">{view.source}</span>
      </div>
      <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termText2">
        {en ? "now " : "현재 "}
        {formatSilenceValue(view.current, view.unit, lang)} · {en ? "baseline " : "평시 "}
        {formatSilenceValue(view.baseline, view.unit, lang)} · {formatSilenceDropPct(view.dropPct)} ·{" "}
        {formatSilenceLastSeen(view.lastSeenAt, lang)}
        {view.sourceUrl ? (
          <>
            {" · "}
            <a
              href={view.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-1 underline-offset-2 hover:text-cv-amberText"
            >
              {host || (en ? "source" : "출처")} ↗
            </a>
          </>
        ) : null}
      </p>
      {view.baselineNote ? (
        <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted">{view.baselineNote[lang]}</p>
      ) : null}
    </li>
  );
}

function QuietRow({ view, lang, tone }: { view: SilenceSignalView; lang: LabelLanguage; tone: string }) {
  return (
    <li
      data-silence-row={view.id}
      data-silence-verdict={view.verdict}
      data-silence-feed={view.feedState}
      className="flex flex-wrap items-baseline gap-x-1.5 font-mono text-micro leading-snug"
    >
      <span className="text-cv-termText2">{view.label[lang]}</span>
      <span style={{ color: tone }}>{view.statusLabel[lang]}</span>
      <span className="text-cv-termMuted">{view.verdictDetail[lang]}</span>
    </li>
  );
}

export function SilenceDetectionCard({
  board,
  loading = false,
  lang,
}: {
  board: SilenceBoard;
  loading?: boolean;
  lang: LabelLanguage;
}) {
  const en = lang === "en";
  const c = board.counts;
  const showLoading = loading && c.total === 0 && !board.requestFailed;
  const noSignals = c.total === 0 && !showLoading;

  return (
    <section
      data-crink-silence
      aria-label={SILENCE_BOARD_TITLE[lang]}
      className="rounded-[2px] border border-cv-termLine bg-cv-termBg p-3"
    >
      <div className="flex flex-wrap items-baseline gap-2">
        <h3
          className="font-mono text-caption font-semibold uppercase tracking-[0.06em]"
          style={{ color: TONE.amber }}
        >
          {SILENCE_BOARD_TITLE[lang]}
        </h3>
        <span className="font-mono text-micro text-cv-termMuted" data-silence-counts>
          {en
            ? `observed ${c.silent} · baseline missing ${c.baselineMissing} · excluded ${c.excluded} · normal ${c.normal}`
            : `관측 ${c.silent} · 기준선 미확보 ${c.baselineMissing} · 제외 ${c.excluded} · 평시 ${c.normal}`}
        </span>
      </div>
      <p className="mt-1 font-mono text-micro leading-relaxed text-cv-termText2">{SILENCE_BOARD_NOTE[lang]}</p>

      {showLoading ? (
        <p data-silence-loading className="mt-2 font-mono text-micro leading-relaxed text-cv-termMuted">
          {en ? "Checking collection status…" : "수집 상태 확인 중…"}
        </p>
      ) : null}

      {noSignals ? (
        <p
          data-silence-empty
          className="mt-2 font-mono text-micro leading-relaxed"
          style={{ color: TONE.slate }}
        >
          {SILENCE_EXCLUDED_LABEL[lang]}
        </p>
      ) : null}

      {board.observed.length > 0 ? (
        <div className="mt-2" data-silence-observed>
          <p
            className="mb-1 font-mono text-micro font-semibold uppercase tracking-[0.08em]"
            style={{ color: TONE.amber }}
          >
            {en ? "Observed · silence / sharp drop" : "관측 · 침묵/급감"}
          </p>
          <p data-silence-note className="mb-1.5 font-mono text-micro leading-relaxed" style={{ color: TONE.amber }}>
            {SILENCE_OBSERVATION_NOTE[lang]}
          </p>
          <ul className="divide-y divide-cv-termLine/40">
            {board.observed.map((view) => (
              <ObservedRow key={view.id} view={view} lang={lang} />
            ))}
          </ul>
        </div>
      ) : null}

      {!showLoading && !noSignals && board.observed.length === 0 ? (
        <p data-silence-none className="mt-2 font-mono text-micro leading-relaxed" style={{ color: TONE.green }}>
          {en
            ? "No silence / sharp drop observed within the baseline threshold."
            : "기준선 임계 안 — 관측된 침묵/급감 신호 없음."}
        </p>
      ) : null}

      {board.baselineMissing.length > 0 ? (
        <div className="mt-2" data-silence-baseline-missing>
          <p
            className="mb-1 font-mono text-micro font-semibold uppercase tracking-[0.08em]"
            style={{ color: TONE.cyan }}
          >
            {SILENCE_NO_BASELINE_LABEL[lang]}
          </p>
          <ul className="space-y-0.5">
            {board.baselineMissing.map((view) => (
              <QuietRow key={view.id} view={view} lang={lang} tone={TONE.cyan} />
            ))}
          </ul>
        </div>
      ) : null}

      {board.excluded.length > 0 ? (
        <div className="mt-2" data-silence-excluded>
          <p className="mb-1 font-mono text-micro font-semibold uppercase tracking-[0.08em]" style={{ color: TONE.slate }}>
            {SILENCE_EXCLUDED_LABEL[lang]}
          </p>
          <ul className="space-y-0.5">
            {board.excluded.map((view) => (
              <QuietRow key={view.id} view={view} lang={lang} tone={TONE.slate} />
            ))}
          </ul>
        </div>
      ) : null}

      {board.normal.length > 0 ? (
        <p data-silence-normal className="mt-2 font-mono text-micro leading-relaxed text-cv-termMuted">
          {SILENCE_NORMAL_LABEL[lang]} {board.normal.length} · {board.normal.map((v) => v.label[lang]).join(" / ")}
        </p>
      ) : null}
    </section>
  );
}
