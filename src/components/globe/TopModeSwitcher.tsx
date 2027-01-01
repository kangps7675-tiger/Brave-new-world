"use client";

import { useMemo } from "react";
import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import {
  GLOBE_MODES,
  GLOBE_MODE_GROUPS,
  detectGlobeMode,
  globeModeToast,
  type GlobeModeId,
} from "@/lib/globeModes";
import { pushGlobeModeNotice } from "@/lib/globeModeNotice";
import { InfraSubTabs } from "@/components/globe/InfraSubTabs";
import { DEFAULT_INFRA_SUB_TAB, type InfraSubTabId } from "@/lib/infraSubTabs";

/**
 * 상단에 늘 앉아 있는 4모드 스위처 — `1 시장 · 2 예측 | 3 전황 · 4 인프라`.
 *
 * 「모드 선택 ▸」 드롭다운 안에만 있으면 지금 어떤 창인지 알 수 없다는 지시(2027-01-01
 * 「상단 4모드 스위처 고정」)로, 네 모드를 한 줄로 꺼내 두고 지금 모드의 1줄 부제를 아래에 붙인다.
 * 레이어를 맞추는 일은 부모(`onSelectMode` → `applyGlobeModePreset`)가 하고, 이 컴포넌트는 고르기만 한다.
 * 모드 3의 한국어 이름은 사용자가 확정한 `전황`이다(내부 id `tactical` 은 그대로).
 *
 * `4 인프라`(observe)가 활성이면 그 바로 아래에 서브 탭 3종(`케이블·에너지` 기본 | `해상·항로` | `함께 보기`)이
 * 선다(2027-01-01 지시). 다른 모드에서는 그리지 않는다 — 상단 4모드 바는 그대로 4개다.
 */
const MODE_NAME: Record<GlobeModeId, { ko: string; en: string }> = {
  trader: { ko: "시장", en: "Markets" },
  prediction: { ko: "예측", en: "Prediction" },
  tactical: { ko: "전황", en: "Conflict" },
  observe: { ko: "인프라", en: "Infra" },
};

const MODE_SUBTITLE: Record<GlobeModeId, { ko: string; en: string }> = {
  trader: { ko: "시장 가격·차트·속보", en: "Market prices, charts & flash" },
  prediction: { ko: "폴리마켓·칼시 확률 지도", en: "Polymarket · Kalshi odds map" },
  tactical: { ko: "전선·교전·타격 실시간", en: "Front lines, strikes, live" },
  observe: { ko: "해저케이블·에너지·시설 OSINT", en: "Cables, energy & facilities OSINT" },
};

/** 모드 번호 + 이름 한 줄 — 예: `3 전황` */
export function topModeOptionLabel(id: GlobeModeId, lang: LabelLanguage): string {
  const def = GLOBE_MODES[id];
  return `${def.hotkey} ${MODE_NAME[id][lang === "en" ? "en" : "ko"]}`;
}

/** 지금 모드의 1줄 부제 — 모드가 없으면(직접 맞춘 레이어) 그 사실을 적는다 */
export function topModeSubtitle(id: GlobeModeId | null, lang: LabelLanguage): string {
  const en = lang === "en";
  if (!id) {
    return en ? "Custom layers — adjusted with the layer chips" : "직접 맞춘 레이어 — 아래 레이어 칩으로 조정 중";
  }
  const name = topModeOptionLabel(id, lang);
  const sub = MODE_SUBTITLE[id][en ? "en" : "ko"];
  return en ? `Now · ${name} — ${sub}` : `지금 창 · ${name} — ${sub}`;
}

export function TopModeSwitcher({
  lang,
  prefs,
  selectedMode = null,
  onSelectMode,
  compact = false,
  infraSubTab = DEFAULT_INFRA_SUB_TAB,
  onSelectInfraSubTab,
}: {
  lang: LabelLanguage;
  /** 지금 레이어 값 — 활성 모드 판별에 쓴다 */
  prefs: Partial<LayerPrefs>;
  /** 레이어 값과 별개로 지금 고른 모드가 있을 때(시장·예측 보드가 열려 있으면 그 모드) */
  selectedMode?: GlobeModeId | null;
  onSelectMode: (mode: GlobeModeId) => void;
  compact?: boolean;
  /** `4 인프라` 안쪽 서브 탭 지금 값 — 기본 `케이블·에너지` */
  infraSubTab?: InfraSubTabId;
  /** 서브 탭을 고르면 부른다(프리셋 적용은 부모 몫). 없으면 `4 인프라`에서도 서브 탭 줄을 그리지 않는다 */
  onSelectInfraSubTab?: (tab: InfraSubTabId) => void;
}) {
  const en = lang === "en";
  const activeMode = useMemo(() => selectedMode ?? detectGlobeMode(prefs), [prefs, selectedMode]);

  return (
    <div
      data-top-mode-switcher
      data-active-globe-mode={activeMode ?? "custom"}
      className="flex min-w-0 flex-col items-center gap-0.5"
    >
      <div
        role="group"
        aria-label={en ? "View mode — 1 to 4" : "화면 모드 — 1번에서 4번"}
        className="pointer-events-auto flex items-center gap-0.5 rounded-[2px] border border-cv-termLine bg-cv-termBg/95 px-0.5 py-0.5 shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
      >
        {GLOBE_MODE_GROUPS.map((group, groupIndex) => (
          <span key={group.id} className="flex items-center gap-0.5">
            {groupIndex > 0 ? (
              <span
                aria-hidden
                data-top-mode-divider={group.id}
                className="mx-0.5 h-4 w-px shrink-0 bg-cv-termLine"
              />
            ) : null}
            {group.ids.map((id) => {
              const active = activeMode === id;
              const def = GLOBE_MODES[id];
              const name = MODE_NAME[id][en ? "en" : "ko"];
              const sub = MODE_SUBTITLE[id][en ? "en" : "ko"];
              return (
                <button
                  key={id}
                  type="button"
                  data-top-mode-option={id}
                  data-mode-group={group.id}
                  aria-pressed={active}
                  title={`${topModeOptionLabel(id, lang)} — ${sub}`}
                  onClick={() => {
                    if (activeMode !== id) {
                      pushGlobeModeNotice({ ko: globeModeToast(id, "ko"), en: globeModeToast(id, "en") });
                    }
                    onSelectMode(id);
                  }}
                  className={`flex h-6 shrink-0 items-center gap-1 rounded-[2px] border px-1.5 font-mono text-micro font-semibold tracking-wide transition motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
                    active
                      ? "border-cv-amber/60 bg-cv-amber/15 text-cv-amberText"
                      : "border-transparent text-cv-termMuted hover:border-cv-termLine hover:bg-cv-termPanel hover:text-cv-termText"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${active ? def.dotClass : "bg-cv-termLine"}`}
                  />
                  <span aria-hidden className="tabular-nums opacity-70">
                    {def.hotkey}
                  </span>
                  <span className="whitespace-nowrap">{name}</span>
                </button>
              );
            })}
          </span>
        ))}
      </div>
      {compact ? null : (
        <p
          data-top-mode-subtitle
          className="max-w-[min(32rem,calc(100vw-20rem))] truncate text-center font-mono text-micro leading-none text-cv-termMuted"
        >
          {topModeSubtitle(activeMode, lang)}
        </p>
      )}
      {activeMode === "observe" && onSelectInfraSubTab ? (
        <InfraSubTabs
          lang={lang}
          active={infraSubTab}
          onSelect={onSelectInfraSubTab}
          compact={compact}
        />
      ) : null}
    </div>
  );
}
