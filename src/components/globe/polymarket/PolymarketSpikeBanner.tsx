"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import { zc } from "@/lib/uiStack";
import type { Spike } from "@/lib/polymarket/spike";

/**
 * 급변 알림 — 화면 가운데 위의 작은 직사각형.
 *
 * 이 배너는 절대 소리를 내지 않는다. 소리는 큰 분석 창을 열어 두고 그 마켓을 보고 있을 때만
 * 창 쪽에서 내고, 그때는 배너를 아예 띄우지 않는다. 지나가는 알림이 소리까지 내면
 * 화면을 보지 않는 사람에게는 그냥 소음이 된다.
 */

function pct(p: number): string {
  return `${(p * 100).toFixed(1).replace(/\.0$/, "")}%`;
}

function pp(delta: number): string {
  const p = Math.abs(delta) * 100;
  return `${p.toFixed(1).replace(/\.0$/, "")}%p`;
}

export function PolymarketSpikeBanner({
  lang,
  spike,
  question,
  onOpen,
  onClose,
}: {
  lang: LabelLanguage;
  spike: Spike;
  question: string;
  onOpen: () => void;
  onClose: () => void;
}) {
  const en = lang === "en";
  const up = spike.direction === "up";

  return (
    <div
      role="alert"
      data-ui-dismiss
      data-polymarket-spike
      className={`pointer-events-auto fixed left-1/2 top-16 w-[min(28rem,92vw)] -translate-x-1/2 rounded-[3px] border px-2.5 py-2 shadow-2xl backdrop-blur-md ${zc(
        "alert",
      )} ${up ? "border-emerald-400/45 bg-[#0b1410]/97" : "border-rose-400/45 bg-[#150b0b]/97"}`}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5 font-mono text-micro">
            <span className={up ? "text-emerald-200" : "text-rose-200"}>
              {up ? (en ? "SHARP RISE" : "급반등") : en ? "SHARP DROP" : "급하락"}
            </span>
            <span className={`${up ? "text-emerald-100/90" : "text-rose-100/90"} tabular-nums`}>
              {up ? "+" : "-"}
              {pp(spike.delta)}
            </span>
            <span className="text-amber-200/45">
              {pct(spike.from)} → {pct(spike.to)}
            </span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-micro leading-snug text-amber-50">{question}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpen}
            data-ui-dismiss
            className="rounded-[2px] border border-amber-500/50 px-1.5 py-0.5 font-mono text-micro text-amber-50 hover:bg-amber-500/20"
          >
            {en ? "Open" : "보러가기"}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? "Dismiss" : "닫기"}
            data-ui-dismiss
            className="rounded-[2px] px-1 py-0.5 font-mono text-micro text-amber-200/60 hover:text-amber-50"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
