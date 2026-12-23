"use client";

import { useEffect, useId, useState } from "react";
import { IntelBriefingPanel } from "@/components/intel/IntelBriefingPanel";
import { useIntelWatch } from "@/components/intel/useIntelWatch";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import { SITUATION_BUCKETS, type SituationBucket } from "@/lib/intel/situationSummary";
import { zc } from "@/lib/uiStack";

const BUCKET_LABEL: Record<SituationBucket, { ko: string; en: string; short: { ko: string; en: string } }> = {
  diplomatic: { ko: "외교·수사", en: "Diplomatic", short: { ko: "외교", en: "Diplo" } },
  local: { ko: "국지 교전", en: "Local clashes", short: { ko: "교전", en: "Clash" } },
  infrastructure: { ko: "인프라·항로", en: "Infrastructure", short: { ko: "인프라", en: "Infra" } },
  nuclear: { ko: "핵·전략", en: "Nuclear", short: { ko: "핵", en: "Nuclear" } },
};

/**
 * 상단 상황 알약 — 어두운 유리 한 줄.
 *
 * 전에는 베이지 종이 상자가 검색창 아래에 통째로 놓여 위쪽을 네 줄로 밀어냈다(2026-12-14).
 * 여기서는 「외교 3 · 교전 5 · 인프라 2」처럼 개수만 한 줄로 두고, 누르면 같은 정보 브리핑 판이
 * 아래로 펼쳐진다. 판은 바 아래에 떠서 크롬 높이를 바꾸지 않는다(지구본이 밀리지 않는다).
 *
 * 개수는 확전 계단(외교 → 국지 교전 → 인프라·항로, 핵·전략은 따로)별 사건 수다.
 * 숫자를 하나로 접지 않는 이유는 그대로다 — 세계를 한 숫자로 줄이면 읽을 것이 없어진다.
 */
export function SituationPill({
  lang,
  items,
  newsPool,
  updatedAt,
  onOpenCase,
  onFlyTo,
}: {
  lang: "ko" | "en";
  items: readonly StackItem[];
  newsPool: readonly NewsStreamItem[];
  /** 사건 자료를 마지막으로 받은 시각 — 지금은 개수만 보여 준다(비교용으로 남겨 둔다) */
  updatedAt: string | null;
  onOpenCase: (id: string) => void;
  /** 주시 신호의 위치를 누르면 지구본을 그 자리로 보낸다 */
  onFlyTo?: (lat: number, lng: number) => void;
}) {
  const en = lang === "en";
  const watch = useIntelWatch(items, newsPool);
  void updatedAt;
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const counts = watch.summary.counts;
  const total = watch.summary.total;
  const top = watch.theaters[0] ?? null;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <section className="pointer-events-auto relative" aria-label={en ? "Situation summary" : "상황 요약"} data-intel-summary-desk>
      <button
        type="button"
        id="situation-pill-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        data-situation-pill
        className={`flex items-center gap-2 whitespace-nowrap rounded-[2px] border px-2.5 py-1 font-mono text-meta shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition ${
          open
            ? "border-cv-amber/70 bg-cv-termBg text-cv-termText"
            : "border-cv-termLine bg-cv-termBg/95 text-cv-termText hover:border-cv-amber/50"
        }`}
      >
        <span className="font-bold uppercase tracking-[0.08em] text-cv-amberText">{en ? "Situation" : "상황"}</span>
        {SITUATION_BUCKETS.map((bucket) => (
          <span
            key={bucket}
            className="flex items-baseline gap-0.5 tabular-nums"
            data-situation-bucket={bucket}
            title={`${en ? BUCKET_LABEL[bucket].en : BUCKET_LABEL[bucket].ko} ${counts[bucket]}${en ? "" : "건"}`}
          >
            <span className="text-cv-termMuted">{en ? BUCKET_LABEL[bucket].short.en : BUCKET_LABEL[bucket].short.ko}</span>
            <span className="font-semibold">{counts[bucket]}</span>
          </span>
        ))}
        {total === 0 ? <span className="text-cv-termMuted">{en ? "no case yet" : "아직 사건 없음"}</span> : null}
        {top?.changed ? (
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{ background: "rgb(var(--cv-amber))" }}
            title={en ? `Indications: ${top.label.en} ${top.levelLabel.en}` : `징후 평가: ${top.label.ko} ${top.levelLabel.ko}`}
            aria-hidden
          />
        ) : null}
        <span aria-hidden className="text-micro text-cv-amberText">
          {open ? "▴" : "▾"}
        </span>
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          data-situation-window
          aria-label={en ? "Intelligence briefing" : "정보 브리핑"}
          className={`absolute right-0 top-full ${zc("panel")} mt-1 max-h-[min(70vh,40rem)] w-[min(44rem,calc(100vw-2rem))] overflow-y-auto rounded-[2px] border border-cv-termLine bg-cv-termBg p-2 text-cv-termText shadow-[0_18px_48px_rgba(0,0,0,0.7)]`}
        >
          <IntelBriefingPanel
            watch={watch}
            en={en}
            tone="terminal"
            onFlyTo={
              onFlyTo
                ? (lat, lng) => {
                    setOpen(false);
                    onFlyTo(lat, lng);
                  }
                : undefined
            }
            onOpenCase={(id) => {
              setOpen(false);
              onOpenCase(id);
            }}
          />
        </div>
      ) : null}
    </section>
  );
}
