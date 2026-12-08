"use client";

import {
  MOBILE_APP_TABS,
  mobileAppTabHint,
  mobileAppTabLabel,
  type MobileAppTab,
} from "@/lib/mobileApp/tabs";

const PAPER = "#F5EFE4";
const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";

/** 탭 네 칸의 그림 — 선으로만 그려 글자가 작아도 무엇인지 알아보게 한다 */
function TabGlyph({ tab, active }: { tab: MobileAppTab; active: boolean }) {
  const stroke = active ? INK : MUTED;
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke,
    strokeWidth: active ? 2 : 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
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
  if (tab === "country") {
    return (
      <svg {...common}>
        <path d="M12 21s6.5-6.1 6.5-11a6.5 6.5 0 1 0-13 0C5.5 14.9 12 21 12 21Z" />
        <circle cx="12" cy="10" r="2.4" />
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
};

/**
 * 폰 화면 하단에 늘 붙는 네 칸 탭.
 * 홈 인디케이터가 있는 기기에서 마지막 칸이 잘리지 않도록 safe-area 여백을 스스로 갖는다.
 */
export function MobileAppTabBar({
  tab,
  onTabChange,
  en,
  moreBadge = 0,
  eventsBadge = 0,
}: MobileAppTabBarProps) {
  return (
    <nav
      aria-label={en ? "Main tabs" : "주요 탭"}
      data-mobile-app-tabs
      data-tab={tab}
      className="shrink-0 border-t"
      style={{ borderColor: RULE, background: PAPER }}
    >
      <ul
        className="grid grid-cols-4"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {MOBILE_APP_TABS.map((id) => {
          const active = id === tab;
          return (
            <li key={id} className="min-w-0">
              <button
                type="button"
                onClick={() => onTabChange(id)}
                aria-current={active ? "page" : undefined}
                aria-label={`${mobileAppTabLabel(id, en)}. ${mobileAppTabHint(id, en)}`}
                data-mobile-app-tab={id}
                className="tap-target flex min-h-[3rem] w-full flex-col items-center justify-center gap-0.5 px-1 pb-1 pt-1.5"
                style={{ color: active ? INK : MUTED }}
              >
                <span className="relative">
                  <TabGlyph tab={id} active={active} />
                  {id === "more" && moreBadge > 0 ? (
                    <span
                      className="absolute -right-2 -top-1 rounded-full px-1 text-micro font-bold leading-4 tabular-nums"
                      style={{ background: "#B8443A", color: PAPER }}
                    >
                      {moreBadge > 9 ? "9+" : moreBadge}
                    </span>
                  ) : null}
                  {id === "events" && eventsBadge > 0 ? (
                    <span
                      className="absolute -right-2 -top-1 rounded-full px-1 text-micro font-bold leading-4 tabular-nums"
                      style={{ background: "#8A5A12", color: PAPER }}
                      data-mobile-events-badge
                    >
                      {eventsBadge > 9 ? "9+" : eventsBadge}
                    </span>
                  ) : null}
                </span>
                <span
                  className="max-w-full truncate text-micro"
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
