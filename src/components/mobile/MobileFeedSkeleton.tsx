"use client";

import { MT } from "@/components/mobile/mobileTerminal";

const CARD = MT.panel;
const RULE = MT.line;
const MUTED = MT.text3;
const BAR = MT.raised;

export type MobileFeedSkeletonProps = {
  en: boolean;
  /** 빈 카드 몇 장을 그릴지 */
  rows?: number;
};

/**
 * 속보를 아직 못 받았을 때 세우는 터미널 카드 골격.
 *
 * `/api/news-stream`은 처음 열 때 10~20초 걸린다. 그동안 빈 목록 문구(「아직 사건이
 * 없습니다」)를 띄우면 사건이 하나도 없는 서비스처럼 보이므로, 오는 중이라는 것과
 * 대략 얼마나 걸리는지를 카드 자리 위에 적는다. 화면 읽기 프로그램에는 이 문단만 읽힌다.
 */
export function MobileFeedSkeleton({ en, rows = 3 }: MobileFeedSkeletonProps) {
  return (
    <div role="status" aria-live="polite" data-mobile-feed-loading>
      <p className="flex items-center gap-1.5 font-mono text-micro font-semibold" style={{ color: MUTED }}>
        <span
          aria-hidden
          className="inline-block h-1.5 w-1.5 animate-pulse rounded-full motion-reduce:animate-none"
          style={{ background: MT.amber }}
        />
        {en ? "Loading the latest dispatches…" : "속보를 불러오는 중…"}
      </p>

      <ul className="mt-2 space-y-2" aria-hidden>
        {Array.from({ length: Math.max(1, rows) }).map((_, index) => (
          <li
            key={index}
            className="rounded-[2px] border px-3 py-2.5"
            style={{ borderColor: RULE, background: CARD }}
          >
            <span className="flex items-center gap-1.5">
              <span className="h-4 w-16 rounded-[2px]" style={{ background: BAR }} />
              <span className="ml-auto h-3 w-10 rounded-[2px]" style={{ background: BAR }} />
            </span>
            <span className="mt-2 block h-3.5 w-[92%] rounded-[2px]" style={{ background: BAR }} />
            <span className="mt-1.5 block h-3 w-[64%] rounded-[2px]" style={{ background: BAR }} />
          </li>
        ))}
      </ul>

      <p className="mt-2 px-0.5 text-micro leading-relaxed" style={{ color: MUTED }}>
        {en
          ? "The first load can take 10–20 seconds. Cards fill in as soon as the news arrives."
          : "처음 열 때는 10~20초 걸릴 수 있습니다. 속보가 오면 바로 카드가 채워집니다."}
      </p>
    </div>
  );
}

export default MobileFeedSkeleton;
