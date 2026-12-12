"use client";

import { useMemo } from "react";
import { LiveuaFlashDock } from "@/components/globe/LiveuaFlashDock";
import { useLiveuaObserveFeed } from "@/components/globe/hooks/useLiveuaObserveFeed";
import { UkraineAirRaidPanel } from "@/components/UkraineAirRaidPanel";
import { useNeptunStream } from "@/hooks/useNeptunStream";

/** 속보함에 올리는 최근 범위와 상한 */
const BREAKING_WINDOW_MS = 24 * 60 * 60 * 1000;
const BREAKING_MAX = 30;

/**
 * 우크라이나 채널의 실시간 칸(공습 경보, 속보).
 *
 * 지구본이 쓰는 훅과 컴포넌트를 그대로 가져다 쓴다. 같은 피드를 같은 방식으로 읽으므로 두 화면의 내용이 어긋나지 않고,
 * 이 칸을 위해 새로 만든 목록·경보 UI는 없다.
 */
export function UkraineLiveSections() {
  const neptun = useNeptunStream(true);
  const feed = useLiveuaObserveFeed({ pollFeed: true, koreanFallback: true });

  const events = useMemo(() => {
    const since = Date.now() - BREAKING_WINDOW_MS;
    return feed.liveuaEvents
      .filter((ev) => ev.regionId === "ukraine" && Date.parse(ev.publishedAt) >= since)
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, BREAKING_MAX);
  }, [feed.liveuaEvents]);
  const unread = events.filter((ev) => !feed.liveuaReadIds.has(ev.id)).length;

  return (
    <>
      <section className="mt-10" aria-labelledby="ua-airraid">
        <h2 id="ua-airraid" className="text-lg font-semibold text-white">
          공습 경보
        </h2>
        <p className="mt-1 text-sm text-white/55">지금 경보가 발령된 지역입니다. 지구본의 경보 칸과 같은 자료를 씁니다.</p>
        <div className="mt-3 flex">
          <UkraineAirRaidPanel
            alerts={neptun.alerts}
            live={neptun.live}
            liveStatus={neptun.status}
            error={neptun.error}
            lang="ko"
          />
        </div>
      </section>

      <section className="mt-10" aria-labelledby="ua-breaking">
        <h2 id="ua-breaking" className="text-lg font-semibold text-white">
          최근 24시간 속보
        </h2>
        <p className="mt-1 text-sm text-white/55">
          우크라이나로 분류된 속보를 최신순으로 모았습니다. 항목을 누르면 원 게시물이 새 탭에서 열립니다.
        </p>
        <div className="mt-3">
          {events.length === 0 ? (
            <p className="text-sm text-white/45">최근 24시간 안에 들어온 속보가 없거나 아직 불러오지 못했습니다.</p>
          ) : (
            <LiveuaFlashDock
              lang="ko"
              chrome="bare"
              events={events}
              unreadCount={unread}
              readIds={feed.liveuaReadIds}
              onMarkAllRead={feed.markAllLiveuaRead}
              onOpen={(index) => {
                const ev = events[index];
                if (!ev) return;
                feed.markLiveuaRead(ev.id);
                if (ev.sourceUrl) window.open(ev.sourceUrl, "_blank", "noopener,noreferrer");
              }}
            />
          )}
        </div>
      </section>
    </>
  );
}
