"use client";

import { brandName } from "@/lib/brand";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { useDialog } from "@/hooks/useDialog";
import { t } from "@/lib/uiStrings";
import { zc } from "@/lib/uiStack";
import { LineIcon, type LineIconName } from "@/components/ui/LineIcon";

/** 언어 직후 목적(Job) — ViewerMode id와 맞추되 ask/browse는 별도 */
export type PurposeJobId = "maritime" | "conflict" | "economy" | "ask" | "browse";

type PurposeJobOverlayProps = {
  lang: LabelLanguage;
  onSelect: (job: PurposeJobId) => void;
  /** 메뉴에서 다시 연 경우 — 닫기(X) 허용 */
  allowDismiss?: boolean;
  onDismiss?: () => void;
};

const JOBS: Array<{
  id: Exclude<PurposeJobId, "browse">;
  icon: LineIconName;
  titleKey: "purposeJobConflict" | "purposeJobEconomy" | "purposeJobAsk";
  hintKey:
    | "purposeJobConflictHint"
    | "purposeJobEconomyHint"
    | "purposeJobAskHint";
}> = [
  {
    id: "conflict",
    icon: "conflict",
    titleKey: "purposeJobConflict",
    hintKey: "purposeJobConflictHint",
  },
  {
    id: "economy",
    icon: "trend",
    titleKey: "purposeJobEconomy",
    hintKey: "purposeJobEconomyHint",
  },
  {
    id: "ask",
    icon: "chat",
    titleKey: "purposeJobAsk",
    hintKey: "purposeJobAskHint",
  },
];

/**
 * LanguageGate 직후 — 「무엇을 볼까요」목적 카드.
 * 패키지/모드 피커가 아니라 유저 Jobs 문장.
 */
export function PurposeJobOverlay({
  lang,
  onSelect,
  allowDismiss = false,
  onDismiss,
}: PurposeJobOverlayProps) {
  const dialogRef = useDialog<HTMLDivElement>({
    open: true,
    closeOnEscape: allowDismiss,
    onClose: allowDismiss ? onDismiss : undefined,
  });

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className={`fixed inset-0 ${zc("gate")} flex items-center justify-center overflow-y-auto bg-[#02040a]/92 p-4 outline-none`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="purpose-job-title"
    >
      <div className="relative my-auto w-full max-w-lg rounded-2xl border border-sky-400/20 bg-[#0a1428]/95 p-5 shadow-2xl sm:p-7">
        {allowDismiss && onDismiss ? (
          <button
            type="button"
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-slate-200"
            aria-label={lang === "en" ? "Close" : "닫기"}
            onClick={onDismiss}
          >
            ×
          </button>
        ) : null}

        <p className="text-left text-meta font-medium tracking-[0.28em] text-sky-200/60">
          {brandName(lang)}
        </p>
        <h1
          id="purpose-job-title"
          className="mt-3 text-left text-xl font-semibold text-slate-50 sm:text-2xl"
        >
          {t("purposeJobTitle", lang)}
        </h1>
        <p className="mt-1.5 text-left text-sm text-slate-400">
          {t("purposeJobSubtitle", lang)}
        </p>

        {/* 해운 위험 — 랜딩이 약속한 화면이라 맨 위 넓은 카드로 */}
        <button
          type="button"
          onClick={() => onSelect("maritime")}
          className="mt-5 flex w-full flex-col items-start gap-1 rounded-xl border border-amber-300/40 bg-amber-400/[0.08] px-3.5 py-3 text-left transition hover:border-amber-300/70 hover:bg-amber-400/15"
        >
          <span className="text-amber-200" aria-hidden>
            <LineIcon name="anchor" size={22} />
          </span>
          <span className="text-sm font-semibold text-slate-50">{t("purposeJobMaritime", lang)}</span>
          <span className="text-caption leading-snug text-slate-300">{t("purposeJobMaritimeHint", lang)}</span>
        </button>

        {/* LTR: 전선 → 3D → 시장 → 묻기 (grid는 좌→우·위→아래) */}
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {JOBS.map((job) => (
            <button
              key={job.id}
              type="button"
              onClick={() => onSelect(job.id)}
              className="flex flex-col items-start gap-1 rounded-xl border border-sky-300/15 bg-white/[0.03] px-3.5 py-3 text-left transition hover:border-sky-300/35 hover:bg-sky-400/10"
            >
              <span className="text-sky-100" aria-hidden>
                <LineIcon name={job.icon} size={22} />
              </span>
              <span className="text-sm font-semibold text-slate-50">
                {t(job.titleKey, lang)}
              </span>
              <span className="text-caption leading-snug text-slate-400">
                {t(job.hintKey, lang)}
              </span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onSelect("browse")}
          className="mt-4 w-full rounded-xl border border-transparent py-2.5 text-left text-sm text-slate-400 transition hover:border-white/10 hover:bg-white/[0.03] hover:text-slate-200 sm:text-center"
        >
          {t("purposeJobBrowse", lang)}
        </button>

        {/* 첫 진입 1줄 안내 — 라이트 모드(저사양) 입구를 알려 준다 */}
        <p
          className="mt-3 text-center text-caption leading-snug text-slate-500"
          data-purpose-job-lite-hint
        >
          {t("purposeJobLiteHint", lang)}
        </p>
      </div>
    </div>
  );
}
