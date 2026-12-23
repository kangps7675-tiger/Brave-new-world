"use client";

import { MT } from "@/components/mobile/mobileTerminal";

export type MobileEventsSection = "signals" | "markets" | "fronts" | "today" | "feed";

/** 화면 안에서 바로 뛰어갈 구획의 id — MobileHomeView가 같은 값을 단다 */
export const MOBILE_EVENTS_SECTION_ID: Record<MobileEventsSection, string> = {
  signals: "mobile-sec-signals",
  markets: "mobile-sec-markets",
  fronts: "mobile-sec-fronts",
  today: "mobile-sec-today",
  feed: "mobile-sec-feed",
};

const ITEMS: readonly { id: MobileEventsSection; ko: string; en: string }[] = [
  { id: "signals", ko: "시그널", en: "Signals" },
  { id: "markets", ko: "시장·워치", en: "Markets" },
  { id: "fronts", ko: "전선", en: "Fronts" },
  { id: "today", ko: "오늘 3장", en: "3 cards" },
  { id: "feed", ko: "피드", en: "Feed" },
];

/**
 * 사건 탭 전용 「구획 바로가기」 띠 — 하단 탭 바 바로 위, 엄지가 닿는 자리에 둔다.
 *
 * 사건 탭은 위에서 아래로 시그널 → 시장·워치 → 전선 → 오늘 3장 → 피드가 길게 이어져
 * 한 번에 피드까지 내려가려면 손가락을 여러 번 밀어야 했다. 블룸버그 터미널의 펑션키처럼
 * 한 번에 그 구획으로 뛰게 해 스크롤 피로를 줄인다. 스크롤은 MobileHomeView가 맡는다.
 */
export function MobileEventsJumpBar({
  en,
  onJump,
  active = null,
}: {
  en: boolean;
  onJump: (section: MobileEventsSection) => void;
  /** 지금 화면 가운데에 걸린 구획 — 켜진 칸은 호박색 */
  active?: MobileEventsSection | null;
}) {
  return (
    <nav
      aria-label={en ? "Jump to a section" : "구획 바로가기"}
      data-mobile-events-jump-bar
      className="shrink-0 overflow-x-auto border-t [scrollbar-width:none]"
      style={{ borderColor: MT.line, background: MT.panel }}
    >
      <ul className="flex items-stretch gap-1 px-1.5">
        {ITEMS.map((item) => {
          const on = active === item.id;
          return (
            <li key={item.id} className="flex shrink-0 items-center">
              <button
                type="button"
                onClick={() => onJump(item.id)}
                data-mobile-events-jump={item.id}
                aria-current={on ? "true" : undefined}
                className={`flex min-h-[44px] items-center whitespace-nowrap rounded-[2px] px-2 font-mono text-micro font-semibold transition-colors motion-reduce:transition-none ${
                  on
                    ? "text-cv-amberText"
                    : "text-cv-termText3 active:bg-cv-termLine/40"
                }`}
              >
                {on ? (
                  <span aria-hidden className="mr-1" style={{ color: MT.amber }}>
                    ▸
                  </span>
                ) : null}
                {en ? item.en : item.ko}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default MobileEventsJumpBar;
