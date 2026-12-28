"use client";

import { landingCopy } from "@/components/landing/landingCopy";
import { useLandingLanguage } from "@/lib/landingLanguage";

/**
 * 히어로 오른쪽 「터미널 · 3모드」 카드 — 2026-12-28 A안(`인프라, 분쟁, 시장. 한 화면에.`).
 *
 * 예전 히어로 오른쪽의 사건 파일 예시 카드를 대신한다. 1 인프라 · 2 분쟁 · 3 시장이
 * 같은 터미널에서 키 하나로 이어진다는 것과, 각 화면에 실제로 들어 있는 것만 한 줄씩 적는다.
 * 숫자는 `landingCopy.modes`에서 오고, `landingCopy.test.ts`가 코드의 실제 수와 맞는지 검사한다.
 */
export function LandingModesPreview() {
  const lang = useLandingLanguage();
  const copy = landingCopy(lang);
  const modes = copy.modes;
  const mono = "font-mono";

  return (
    <aside aria-label={modes.previewAria} className="relative">
      <div className="absolute -inset-x-3 -top-3 hidden h-full border border-cv-hairline/40 sm:block" aria-hidden="true" />
      <div className="relative border border-cv-hairline bg-[#0B0D0F]/90 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.9)]">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <span className="absolute -left-px -top-px h-2 w-2 border-l border-t border-cv-neon/45" />
          <span className="absolute -right-px -top-px h-2 w-2 border-r border-t border-cv-neon/45" />
          <span className="absolute -bottom-px -left-px h-2 w-2 border-b border-l border-cv-neon/45" />
          <span className="absolute -bottom-px -right-px h-2 w-2 border-b border-r border-cv-neon/45" />
        </div>

        <div className="flex items-center justify-between border-b border-cv-hairline/70 px-4 py-2.5">
          <span className={`${mono} text-micro uppercase tracking-[0.2em] text-cv-text/55`}>{modes.previewTitle}</span>
          <span className={`${mono} text-micro uppercase tracking-[0.16em] text-cv-neon`}>{copy.hero.badgeBeta}</span>
        </div>

        <ol className="divide-y divide-cv-hairline/50">
          {modes.items.map((mode) => (
            <li key={mode.key} className="flex items-start gap-3 px-4 py-3.5">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center border border-cv-neon/50 bg-cv-neon/10 ${mono} text-meta font-semibold tabular-nums text-cv-neon`}
              >
                {mode.key}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-body font-medium text-cv-text">{mode.label}</span>
                  <span className={`${mono} text-micro uppercase tracking-[0.14em] text-cv-text/55`}>{mode.tag}</span>
                </div>
                <p className="mt-1 text-caption leading-relaxed text-cv-text/55">{mode.line}</p>
              </div>
            </li>
          ))}
        </ol>

        <p
          className={`border-t border-cv-hairline/60 px-4 py-2.5 ${mono} text-micro uppercase leading-relaxed tracking-[0.12em] text-cv-text/55`}
        >
          {modes.previewFoot}
        </p>
      </div>
    </aside>
  );
}
