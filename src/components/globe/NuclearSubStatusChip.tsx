"use client";

/**
 * 3대 핵잠 공개 확인 상태 칩 — 지구본 아래에 조용히 붙는다.
 *
 * 최근 72시간 공개 확인이 없으면 있는 척하지 않고 빈 상태를 그대로 적는다:
 * 「최근 72시간 공개 확인된 핵잠 기항/통과 없음」.
 * 공식 문서·뉴스를 읽지 못했을 때는 「없음」으로 단정하지 않고 확인 불가라고 적는다.
 */

import { useNuclearSubWatch } from "@/hooks/useNuclearSubWatch";
import { nuclearSubStatusText } from "@/lib/nuclearSubWatch";

export function NuclearSubStatusChip({
  show,
  lang = "ko",
}: {
  show: boolean;
  lang?: "ko" | "en";
}) {
  const { loaded, complete, visible, records } = useNuclearSubWatch(show);
  if (!show || !loaded) return null;

  const text = nuclearSubStatusText({
    loaded,
    complete,
    visibleCount: visible.length,
    archivedCount: records.length,
    lang,
  });
  if (!text) return null;

  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-28 z-10 mx-auto flex w-fit max-w-[92vw] justify-center px-2 md:inset-x-auto md:bottom-4 md:left-3 md:mx-0 md:justify-start md:px-0"
      data-nuclear-sub-status
    >
      <div className="rounded-[3px] border border-white/15 bg-slate-950/85 px-2.5 py-1 font-mono text-micro leading-snug text-white/75 backdrop-blur-sm">
        {text}
      </div>
    </div>
  );
}
