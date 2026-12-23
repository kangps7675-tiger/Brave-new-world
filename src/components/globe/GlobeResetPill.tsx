"use client";

import { z } from "@/lib/uiStack";
import { LineIcon } from "@/components/ui/LineIcon";

type Props = {
  en: boolean;
  onReset: () => void;
};

/**
 * 사건 파일을 닫은 뒤 — 전체 지구본으로 돌아가는 작은 단추.
 *
 * 닫을 때 카메라를 억지로 빼지 않기로 했으므로(hooks/useFlyThenOpen이 데려온 자리에 그대로 둔다)
 * 돌아갈 길을 하나 남긴다. 누르면 부드럽게 전역 궤도(entryOrbitCamera)로 물러난다.
 * 지구 전체를 보고 있으면 이 단추는 뜨지 않는다 — GlobeDashboard가 그 판단을 한다.
 */
export function GlobeResetPill({ en, onReset }: Props) {
  return (
    <div
      className="pointer-events-none fixed left-3"
      style={{
        bottom: "calc(var(--bottom-intel-stack-clearance, 3.5rem) + env(safe-area-inset-bottom, 0px))",
        zIndex: z("mapControl"),
      }}
    >
      <button
        type="button"
        onClick={onReset}
        className="pointer-events-auto flex items-center gap-1.5 rounded-[2px] border border-cv-line/70 bg-cv-bg px-2.5 py-1.5 font-mono text-meta font-semibold leading-none text-cv-text shadow-lg transition hover:border-cv-focus hover:bg-cv-focus/15 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
      >
        <LineIcon name="globe" />
        {en ? "Whole globe" : "전체 지구본 보기"}
      </button>
    </div>
  );
}
