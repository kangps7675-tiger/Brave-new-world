"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import { DESK_NUM } from "@/components/globe/desk/DeskPanel";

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
  // 안에는 타격·외교·정세·해상 속보가 다 들어간다 — 선박만 담는 창이 아니다
  const label = en ? "Live flashes" : "속보 수신함";
  return (
    <button
      type="button"
      onClick={onOpen}
      className="pointer-events-auto flex w-fit max-w-[min(20rem,84vw)] items-center gap-2 rounded-[2px] border border-cv-amber/45 bg-cv-termBg px-2.5 py-1.5 text-left shadow-[0_8px_20px_rgba(0,0,0,0.55)] transition hover:border-cv-amber/80 hover:bg-cv-termPanel"
      aria-label={
        en
          ? `Open live flashes${total > 0 ? `, ${total} items` : ""}`
          : `속보 수신함 열기${total > 0 ? `, ${total}건` : ""}`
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
