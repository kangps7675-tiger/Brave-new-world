"use client";

import { useState } from "react";
import type { VideoNewsItem } from "@/lib/news/videoTypes";

/**
 * 속보 카드에 붙는 «관련 영상 후보» 칩. 썸네일만 보이다가 눌렀을 때 그 영상 하나만 재생한다.
 * 영상은 방송사가 올린 유튜브 영상이고 우리는 저장하지 않는다. 제목이 같은 사건처럼 읽혀 붙였을 뿐,
 * 사건 현장을 찍은 영상이라는 뜻은 아니다. 문구에도 그렇게 적는다.
 */
export function FlashVideoChips({ videos, en }: { videos: readonly VideoNewsItem[]; en: boolean }) {
  const [playingId, setPlayingId] = useState<string | null>(null);
  if (!videos.length) return null;
  const playing = videos.find((v) => v.videoId === playingId) ?? null;
  return (
    <div className="pb-2 pl-3.5 pr-1.5" data-flash-video-row>
      <p className="mb-1 font-mono text-micro leading-snug text-cv-termMuted" data-flash-video-note>
        {en
          ? "Possibly related broadcast video · matched by title, not confirmed as footage of this event"
          : "관련 영상 후보 · 제목이 비슷한 방송 영상이며 이 사건의 현장 영상인지는 확인되지 않았습니다"}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {videos.map((v) => (
          <button
            key={v.videoId}
            type="button"
            onClick={() => setPlayingId((cur) => (cur === v.videoId ? null : v.videoId))}
            aria-pressed={playingId === v.videoId}
            aria-label={en ? `Play video: ${v.title}` : `영상 재생: ${v.title}`}
            title={v.title}
            className="flex max-w-full items-center gap-1.5 border border-cv-termLine bg-cv-termPanel p-1 text-left transition-colors hover:border-cv-amber/60"
            data-flash-video-chip={v.videoId}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={v.thumbnailUrl}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-9 w-16 shrink-0 bg-black object-cover"
            />
            <span className="min-w-0">
              <span className="block truncate font-mono text-micro font-semibold text-cv-termText">
                {playingId === v.videoId ? (en ? "Close ▴" : "닫기 ▴") : en ? "Play ▶" : "재생 ▶"} · {v.source}
              </span>
              <span className="line-clamp-1 block text-micro leading-snug text-cv-termMuted">{v.title}</span>
            </span>
          </button>
        ))}
      </div>
      {playing ? (
        <div className="mt-1.5 aspect-video w-full max-w-md bg-black" data-flash-video-player>
          <iframe
            title={playing.title}
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(playing.videoId)}?autoplay=1&rel=0`}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="h-full w-full border-0"
          />
        </div>
      ) : null}
    </div>
  );
}
