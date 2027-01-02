"use client";

import { useState } from "react";
import {
  OFFICIAL_VIDEO_BADGE,
  OFFICIAL_VIDEO_LOCATION_WITHHELD,
  OFFICIAL_VIDEO_PUBLIC_DOMAIN_LABEL,
  OFFICIAL_VIDEO_RELATED_NOTE,
  officialVideoDateLabel,
  officialVideoDurationLabel,
  parseOfficialVideo,
  type OfficialVideo,
} from "@/lib/officialVideo/officialVideo";

/**
 * 공식 공개(Public Domain) 영상 — 배지와 컷인 플레이어.
 *
 * - `parseOfficialVideo`를 통과한 DVIDS 공식 영상만 그린다. 값이 없거나 검사를 못 넘으면
 *   **아무것도 그리지 않는다**(빈 상자·가짜 클립 없음).
 * - 플레이어는 무음(`muted`) · `playsInline` · `preload="metadata"`(포스터만 먼저)로 뜬다.
 *   사용자가 ▶ 를 누르면 재생되고 소리는 직접 켠다.
 * - 공개 문안이 위치를 밝히지 않았으면 「위치 미공개」를 단다. 좌표를 지어 넣지 않는다.
 * - 실제 재생이 시작되면 `onPlay` 를 올려 준다 — 쇼릴이 정류장을 넘기지 않고 기다리는 데 쓴다.
 */

const TONE = {
  terminal: {
    box: "border-cv-amber/50 bg-[#0b1018]",
    title: "text-cv-text",
    meta: "text-cv-termMuted",
    note: "text-cv-termMuted",
    link: "text-cv-amberText",
  },
  parchment: {
    box: "border-[#C9A227] bg-[#FBF7EE]",
    title: "text-[#141310]",
    meta: "text-[#665E50]",
    note: "text-[#665E50]",
    link: "text-[#7A5B10]",
  },
} as const;

export function OfficialVideoBadge({
  en,
  video,
  className = "",
}: {
  en: boolean;
  video: OfficialVideo | null | undefined;
  className?: string;
}) {
  const v = parseOfficialVideo(video);
  if (!v) return null;
  return (
    <span
      data-official-video-badge
      data-official-video-id={v.dvidsId}
      title={
        en
          ? `Official public-domain video · DVIDS ${v.dvidsId} · VIRIN ${v.virin}`
          : `공식 공개 영상 · DVIDS ${v.dvidsId} · VIRIN ${v.virin}`
      }
      className={`inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-[#f5b14c] bg-[#f5b14c]/15 px-1.5 py-[2px] font-mono text-micro font-bold leading-none tracking-[0.02em] text-[#ffd591] ${className}`}
    >
      <span aria-hidden="true">▶</span>
      {en ? OFFICIAL_VIDEO_BADGE.en : OFFICIAL_VIDEO_BADGE.ko}
      <span aria-hidden="true" className="text-micro font-semibold text-[#f5b14c]">
        · PUBLIC DOMAIN
      </span>
    </span>
  );
}

export type OfficialVideoCutInProps = {
  en: boolean;
  video: OfficialVideo | null | undefined;
  /** terminal = 어두운 속보·쇼릴, parchment = 양피지 사건 파일 */
  tone?: "terminal" | "parchment";
  /** prominent = 상세 모달·쇼릴(맨 위 크게), compact = 카드 안(작게) */
  size?: "compact" | "prominent";
  onPlay?: () => void;
  onPause?: () => void;
  onEnded?: () => void;
  className?: string;
};

export function OfficialVideoCutIn({
  en,
  video,
  tone = "terminal",
  size = "compact",
  onPlay,
  onPause,
  onEnded,
  className = "",
}: OfficialVideoCutInProps) {
  const [failed, setFailed] = useState(false);
  const v = parseOfficialVideo(video);
  if (!v) return null;
  const t = TONE[tone];
  const prominent = size === "prominent";
  const title = en ? v.title : v.titleKo || v.title;
  const date = officialVideoDateLabel(v.date);
  const duration = officialVideoDurationLabel(v.durationSec);

  return (
    <section
      data-official-video-cut-in
      data-official-video-id={v.dvidsId}
      data-official-video-size={size}
      data-official-video-location={v.locationReleased ? "released" : "withheld"}
      aria-label={en ? "Official public-domain video" : "공식 공개 영상"}
      className={`rounded-[2px] border p-1.5 ${t.box} ${prominent ? "sm:p-2" : ""} ${className}`}
    >
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <span
          data-official-video-pill
          className="inline-flex items-center gap-1 rounded-[2px] border border-[#f5b14c] bg-[#f5b14c]/15 px-1.5 py-[2px] font-mono text-micro font-bold leading-none text-[#ffd591]"
        >
          <span aria-hidden="true">▶</span>
          {en ? OFFICIAL_VIDEO_BADGE.en : OFFICIAL_VIDEO_BADGE.ko}
        </span>
        <span
          data-official-video-license
          className="rounded-[2px] border border-[#f5b14c]/60 px-1.5 py-[2px] font-mono text-micro font-bold leading-none tracking-[0.04em] text-[#f5b14c]"
        >
          {OFFICIAL_VIDEO_PUBLIC_DOMAIN_LABEL}
        </span>
        {!v.locationReleased ? (
          <span
            data-official-video-location-badge
            title={v.locationLabel ? (en ? `Official release: ${v.locationLabel}` : `공개 문안: ${v.locationLabel}`) : undefined}
            className="rounded-[2px] border border-red-400/60 bg-red-500/10 px-1.5 py-[2px] font-mono text-micro font-bold leading-none text-red-300"
          >
            {en ? OFFICIAL_VIDEO_LOCATION_WITHHELD.en : OFFICIAL_VIDEO_LOCATION_WITHHELD.ko}
          </span>
        ) : null}
        {duration ? (
          <span className="ml-auto font-mono text-micro tabular-nums text-[#f5b14c]">{duration}</span>
        ) : null}
      </div>

      {failed ? (
        <p data-official-video-failed className={`mt-1.5 font-sans text-micro leading-snug ${t.meta}`}>
          {en
            ? "The video stream could not be loaded here. Open the official DVIDS page instead."
            : "영상 스트림을 불러오지 못했습니다. DVIDS 원문에서 볼 수 있습니다."}
        </p>
      ) : (
        <video
          data-official-video-player
          data-official-video-muted="1"
          className={`mt-1.5 block w-full bg-black ${prominent ? "aspect-video max-h-[52vh] object-contain" : "aspect-video"}`}
          src={v.videoUrl}
          poster={v.posterUrl}
          controls
          muted
          playsInline
          preload="metadata"
          onPlay={onPlay}
          onPause={onPause}
          onEnded={onEnded}
          onError={() => setFailed(true)}
        />
      )}

      <p
        data-official-video-title
        className={`mt-1 break-words ${prominent ? "font-sans text-body" : "text-meta"} font-bold leading-snug ${t.title}`}
      >
        {title}
      </p>
      <p data-official-video-meta className={`mt-0.5 break-words font-mono text-micro leading-snug ${t.meta}`}>
        {v.credit} · VIRIN {v.virin} · {date}
      </p>
      <p data-official-video-note className={`mt-0.5 break-words font-sans text-micro leading-snug ${t.note}`}>
        {en ? OFFICIAL_VIDEO_RELATED_NOTE.en : OFFICIAL_VIDEO_RELATED_NOTE.ko}
      </p>
      <a
        data-official-video-source-link
        href={v.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`mt-0.5 inline-block font-mono text-micro font-semibold underline-offset-2 hover:underline ${t.link}`}
      >
        {en ? "DVIDS official page ↗" : "DVIDS 공식 원문 ↗"}
      </a>
    </section>
  );
}
