"use client";

import {
  MOBILE_APP_TABS,
  mobileAppTabHint,
  mobileAppTabLabel,
  type MobileAppTab,
} from "@/lib/mobileApp/tabs";
import { MT } from "@/components/mobile/mobileTerminal";
import {
  predictionMarketPulseClass,
  type PredictionMarketPulseMode,
} from "@/lib/predictionMarketFlashPulse";

/** 탭 칸의 그림 — 선으로만 그려 글자가 작아도 무엇인지 알아보게 한다 */
function TabGlyph({ tab, active }: { tab: MobileAppTab; active: boolean }) {
  const stroke = active ? MT.amber : MT.text3;
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke,
    strokeWidth: active ? 2.1 : 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (tab === "alerts") {
    // 알림 종 — 증시·거시 알림창
    return (
      <svg {...common}>
        <path d="M6 17V11a6 6 0 1 1 12 0v6l1.5 2h-15Z" />
        <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
      </svg>
    );
  }
  if (tab === "events") {
    return (
      <svg {...common}>
        <rect x="4" y="3.5" width="16" height="17" rx="1.5" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </svg>
    );
  }
  if (tab === "map") {
    return (
      <svg {...common}>
        <path d="M9 4.5 3.5 6.8v12.7L9 17.2l6 2.3 5.5-2.3V4.5L15 6.8Z" />
        <path d="M9 4.5v12.7M15 6.8v12.7" />
      </svg>
    );
  }
  if (tab === "markets") {
    // 촛대 세 개 — 예측시장·자산 시세 화면
    return (
      <svg {...common}>
        <path d="M6.5 4v3M6.5 15v4M12 3v2.5M12 11v6M17.5 6v2.5M17.5 15v4" />
        <rect x="5" y="7" width="3" height="8" rx="0.6" />
        <rect x="10.5" y="5.5" width="3" height="5.5" rx="0.6" />
        <rect x="16" y="8.5" width="3" height="6.5" rx="0.6" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

export type MobileAppTabBarProps = {
  tab: MobileAppTab;
  onTabChange: (tab: MobileAppTab) => void;
  en: boolean;
  /** 더보기 칸에 붙는 숫자 — 새 공식 문서 수. 0이면 안 붙인다 */
  moreBadge?: number;
  /** 사건 칸에 붙는 숫자 — 별표 단 사건 중 판정이 바뀌거나 문서가 붙은 수 */
  eventsBadge?: number;
  /**
   * 「증시」 칸 깜빡임 — 시장 관련 Flash가 뜨면 잠깐 깜빡인다(2026-12-22, 필성 지시
   * "시장관련된건 예측시장이 깜빡깜빡"). `pulse`는 opacity 애니메이션, `static`은 모션 줄이기·
   * 저사양에서의 정지 점. 증시 탭을 보고 있으면 지워진다.
   */
  marketsPulse?: PredictionMarketPulseMode;
};

/**
 * 폰 화면 하단에 늘 붙는 다섯 칸 탭 — 알림 · 증시 · 사건 · 지도 · 더보기 (2026-12-21).
 *
 * 터미널 바(#0f172a)에 1px 헤어라인을 얹고, 켜진 칸은 위 2px 호박색 선과 호박색 글씨로 표시한다.
 * 홈 인디케이터가 있는 기기에서 마지막 칸이 잘리지 않도록 safe-area 여백을 스스로 갖는다.
 * 칸마다 최소 56px 높이를 두어 엄지로 한 번에 누르게 한다.
 */
export function MobileAppTabBar({
  tab,
  onTabChange,
  en,
  moreBadge = 0,
  eventsBadge = 0,
  marketsPulse = "none",
}: MobileAppTabBarProps) {
  return (
    <nav
      aria-label={en ? "Main tabs" : "주요 탭"}
      data-mobile-app-tabs
      data-tab={tab}
      className="shrink-0 border-t"
      style={{ borderColor: MT.line, background: MT.panel }}
    >
      <ul
        className="grid grid-cols-5"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {MOBILE_APP_TABS.map((id) => {
          const active = id === tab;
          // 시장 Flash가 뜬 동안 「증시」 칸만 깜빡인다(이미 보고 있는 중이면 호출 쪽이 none으로 내려준다)
          const pulseMode = id === "markets" && marketsPulse !== "none" ? marketsPulse : null;
          const pulseClass = pulseMode ? ` ${predictionMarketPulseClass(pulseMode)}` : "";
          return (
            <li key={id} className="min-w-0">
              <button
                type="button"
                onClick={() => onTabChange(id)}
                aria-current={active ? "page" : undefined}
                aria-label={`${mobileAppTabLabel(id, en)}. ${mobileAppTabHint(id, en)}`}
                data-mobile-app-tab={id}
                data-mobile-app-tab-active={active ? "1" : undefined}
                data-pm-flash-pulse={pulseMode ?? undefined}
                className={`relative flex min-h-[3.5rem] w-full flex-col items-center justify-center gap-1 px-1 pb-1.5 pt-2 transition-colors motion-reduce:transition-none ${
                  active ? "" : "active:bg-cv-termLine/40"
                }${pulseClass}`}
                style={{ color: active ? MT.amber : MT.muted, background: active ? MT.raised : "transparent" }}
              >
                {active ? (
                  <span
                    aria-hidden
                    className="absolute inset-x-2 top-0 h-[2px]"
                    style={{ background: MT.amber }}
                  />
                ) : null}
                <span className="relative">
                  <TabGlyph tab={id} active={active} />
                  {id === "more" && moreBadge > 0 ? (
                    <span
                      className="absolute -right-2.5 -top-1.5 rounded-[2px] px-1 font-mono text-micro font-bold leading-4 tabular-nums"
                      style={{ background: MT.down, color: MT.bg }}
                    >
                      {moreBadge > 9 ? "9+" : moreBadge}
                    </span>
                  ) : null}
                  {id === "events" && eventsBadge > 0 ? (
                    <span
                      className="absolute -right-2.5 -top-1.5 rounded-[2px] px-1 font-mono text-micro font-bold leading-4 tabular-nums"
                      style={{ background: MT.amber, color: MT.bg }}
                      data-mobile-events-badge
                    >
                      {eventsBadge > 9 ? "9+" : eventsBadge}
                    </span>
                  ) : null}
                </span>
                <span
                  className="max-w-full truncate text-micro leading-none"
                  style={{ fontWeight: active ? 700 : 500 }}
                >
                  {mobileAppTabLabel(id, en)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default MobileAppTabBar;
