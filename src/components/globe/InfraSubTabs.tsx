"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  DEFAULT_INFRA_SUB_TAB,
  INFRA_SUB_TABS,
  type InfraSubTabId,
} from "@/lib/infraSubTabs";

/**
 * `4 인프라` 모드 안쪽 서브 탭 3종 — `케이블·에너지`(기본) | `해상·항로` | `함께 보기`.
 *
 * 2027-01-01 필성 지시 「1번이랑 2번은 항로랑 해저케이블이잖어 나눠져있는데. 저렇게 나눠진게 보기 멋짐」 —
 * 상단 4모드 스위처 바로 아래 한 줄로만 선다. `4 인프라`에 들어와 있을 때만 보이고
 * (부모 `TopModeSwitcher`가 그 조건을 정한다), 다른 모드(1 시장·2 예측·3 전황)에서는 그리지 않는다.
 *
 * 다크 글라스 한 줄 — 켜진 탭만 탭 색(케이블·에너지 구리/웜 앰버 · 해상·항로 실버/시안 블루)으로 강조한다.
 * 레이어를 맞추는 일은 부모(`onSelectInfraSubTab` → 대시보드)가 한다 — 이 컴포넌트는 고르기만 한다.
 */
export function InfraSubTabs({
  lang,
  active = DEFAULT_INFRA_SUB_TAB,
  onSelect,
  compact = false,
}: {
  lang: LabelLanguage;
  /** 지금 켜져 있는 서브 탭 — 기본은 `케이블·에너지` */
  active?: InfraSubTabId;
  onSelect: (tab: InfraSubTabId) => void;
  compact?: boolean;
}) {
  const en = lang === "en";
  return (
    <div
      data-infra-subtabs
      role="tablist"
      aria-label={en ? "Infra sub-view" : "인프라 세부 보기"}
      className={`pointer-events-auto flex items-center gap-0.5 rounded-[2px] border border-white/10 bg-[#050a14]/95 px-0.5 py-0.5 shadow-[0_6px_18px_rgba(0,0,0,0.45)] ${
        compact ? "max-w-[calc(100vw-1rem)]" : ""
      }`}
    >
      {INFRA_SUB_TABS.map((tab, index) => {
        const on = tab.id === active;
        return (
          <span key={tab.id} className="flex items-center">
            {index > 0 ? (
              <span aria-hidden className="mx-0.5 h-3.5 w-px shrink-0 bg-white/10" />
            ) : null}
            <button
              type="button"
              role="tab"
              data-infra-subtab={tab.id}
              aria-selected={on}
              data-infra-subtab-active={on ? "1" : "0"}
              title={en ? tab.hintEn : tab.hintKo}
              onClick={() => onSelect(tab.id)}
              className={`flex h-5 shrink-0 items-center gap-1 rounded-[2px] border px-1.5 font-mono text-micro font-semibold tracking-wide transition-colors duration-150 motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-0 focus-visible:outline-[#e3b34c] ${
                on ? "" : "border-transparent text-white/55 hover:border-white/15 hover:bg-white/5 hover:text-white/85"
              }`}
              style={
                on
                  ? {
                      borderColor: `${tab.accent}99`,
                      backgroundColor: `${tab.accent}22`,
                      color: tab.accent,
                      outlineColor: tab.accent,
                    }
                  : undefined
              }
            >
              <span
                aria-hidden
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: on ? tab.accent : "rgba(255,255,255,0.22)" }}
              />
              <span className="whitespace-nowrap">{en ? tab.en : tab.ko}</span>
            </button>
          </span>
        );
      })}
    </div>
  );
}
