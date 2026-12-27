"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import { DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { SIGNAL_DESK_TITLE } from "@/lib/news/breakingFeed";

type Props = {
  lang: LabelLanguage;
  /** 수신함에 쌓인 사건 수 */
  total: number;
  /** 그중 아직 열지 않은(또는 새로 들어온) 사건 수 — 0이면 숫자 배지를 달지 않는다 */
  fresh: number;
  onOpen: () => void;
};

/**
 * 수신함 재열기 버튼 — ×로 닫아도 우측 컨트롤 스택 맨 위에 남는다.
 *
 * 수신함이 열려 있을 때는 스스로 사라진다(같은 일을 하는 버튼 두 개를 두지 않는다).
 * 새 사건 수는 빨간 숫자로, 전체 수는 흐린 숫자로 — 닫아 둔 동안에도 무엇이 쌓이는지 보인다.
 */
export function DeskInboxToggle({ lang, total, fresh, onOpen }: Props) {
  const en = lang === "en";
  // 이름 변경 — 옛 속보수신함은 이제 핵심 시그널만 모은 「시그널 데스크」(2026-12-21)
  const label = en ? SIGNAL_DESK_TITLE.en : SIGNAL_DESK_TITLE.ko;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="pointer-events-auto flex w-fit max-w-[min(20rem,84vw)] self-end items-center gap-2 rounded-[2px] border border-cv-amber/45 bg-cv-termBg px-2.5 py-1.5 text-left shadow-[0_8px_20px_rgba(0,0,0,0.55)] transition hover:border-cv-amber/80 hover:bg-cv-termPanel"
      aria-label={
        en
          ? `Open signal desk${total > 0 ? `, ${total} items` : ""}`
          : `시그널 데스크 열기${total > 0 ? `, ${total}건` : ""}`
      }
      data-desk-inbox-toggle
    >
      <span aria-hidden className="text-cv-amberText">
        ▤
      </span>
      <span className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-amberText">
        {label}
      </span>
      {fresh > 0 ? (
        <span
          className={`${DESK_NUM} rounded-[2px] bg-cv-down px-1 text-micro font-bold leading-[1.3] text-white`}
          aria-hidden
        >
          {fresh}
        </span>
      ) : null}
      <span className={`${DESK_NUM} text-micro text-cv-termMuted`} aria-hidden>
        {total}
      </span>
      <span aria-hidden className="text-cv-amberText">
        ›
      </span>
    </button>
  );
}
