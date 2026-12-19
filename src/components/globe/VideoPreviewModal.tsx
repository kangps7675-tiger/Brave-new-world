"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import {
  INTEL_VIDEO_GLYPH,
  INTEL_VIDEO_LABEL,
  youtubeEmbedUrl,
  type IntelVideo,
} from "@/data/intelVideos";

/**
 * 상황실・첩보전 카드의 영상 미리보기 창.
 *
 * 지키는 것
 *  - 클립은 `<video controls preload="none">`으로만 재생한다. 창을 열기 전까지 바이트를 받지 않는다.
 *  - YouTube는 클릭 전에는 포스터와 재생 버튼만 두고, 버튼을 누른 뒤에만
 *    youtube-nocookie.com 임베드를 불러온다. 임베드가 막히면 원본 YouTube 링크로 연다.
 *  - 라이선스・저작자・원문 링크를 창 안에 그대로 적는다.
 *  - 부모 창(상황실・첩보전)이 zc("gate")=800 층이므로 이 창은 alert(900) 층에 띄운다. 토스트(1000) 아래.
 */

const TERM = {
  bg: "#02040a",
  panel: "#0f172a",
  raised: "#1e293b",
  line: "#334155",
  amber: "#f59e0b",
  cyan: "#22d3ee",
  red: "#f87171",
} as const;

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function kindLabel(video: IntelVideo, en: boolean): string {
  if (video.kind === "youtube") {
    return en ? "Official agency YouTube · click to load" : "공식 기관 YouTube · 클릭 시 임베드 로드";
  }
  return en ? "Public domain / CC clip · click to play" : "퍼블릭 도메인 · CC 클립 · 클릭 시 재생";
}

export type VideoPreviewModalProps = {
  video: IntelVideo | null;
  en: boolean;
  onClose: () => void;
};

export function VideoPreviewModal({ video, en, onClose }: VideoPreviewModalProps) {
  const open = video !== null;
  const [playing, setPlaying] = useState(false);
  const dialogRef = useDialog<HTMLDivElement>({
    open,
    onClose,
    initialFocus: "[data-video-close]",
  });

  useEffect(() => {
    setPlaying(false);
  }, [video?.id]);

  if (!video) return null;
  const lang = en ? "en" : "ko";
  const isYouTube = video.kind === "youtube";
  const dateLine = [video.org, video.date, video.durationSec ? formatDuration(video.durationSec) : null]
    .filter(Boolean)
    .join(" · ");

  const content = (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black/85 p-2 sm:p-4 ${zc("alert")}`}
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget) return;
        event.stopPropagation();
        onClose();
      }}
      data-video-preview-backdrop
      data-video-id={video.id}
      data-video-kind={video.kind}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="video-preview-title"
        tabIndex={-1}
        data-video-preview
        className="flex max-h-[94dvh] w-full max-w-[62rem] flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_24px_64px_rgba(0,0,0,0.85)] outline-none"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-cv-termLine bg-cv-termPanel px-3 py-2 sm:px-4">
          <div className="min-w-0">
            <p className="font-mono text-micro uppercase tracking-[0.12em]" style={{ color: TERM.cyan }}>
              {INTEL_VIDEO_GLYPH} {kindLabel(video, en)}
            </p>
            <h3 id="video-preview-title" className="mt-0.5 text-body font-semibold leading-snug text-cv-termText">
              {video.title[lang]}
            </h3>
          </div>
          <button
            type="button"
            data-video-close
            onClick={onClose}
            aria-label={en ? "Close video (Esc)" : "영상 창 닫기 (Esc)"}
            className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            ✕ ESC
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {isYouTube ? (
            <div className="relative aspect-video w-full overflow-hidden border border-cv-termLine bg-black">
              {playing && video.youtubeId ? (
                <iframe
                  data-video-youtube-frame
                  src={youtubeEmbedUrl(video.youtubeId, true)}
                  title={video.title[lang]}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={video.posterUrl}
                    alt={video.title[lang]}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={(event) => {
                      event.currentTarget.style.visibility = "hidden";
                    }}
                    className="h-full w-full object-cover opacity-85"
                    data-video-poster
                  />
                  <button
                    type="button"
                    data-video-youtube-play
                    onClick={() => setPlaying(true)}
                    aria-label={en ? "Play YouTube embed" : "YouTube 임베드로 재생"}
                    className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/35 text-cv-termText transition hover:bg-black/20 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
                  >
                    <span className="inline-flex items-center gap-2 rounded-[2px] border border-cv-amber bg-cv-termBg/90 px-3 py-1.5 font-mono text-micro font-semibold text-cv-amberText">
                      ▶ {en ? "Play on YouTube" : "YouTube에서 재생"}
                    </span>
                    <span className="font-mono text-micro text-cv-termText2">
                      {en ? "Embed loads only after this click." : "누르기 전에는 임베드를 불러오지 않습니다."}
                    </span>
                  </button>
                </>
              )}
            </div>
          ) : video.videoUrl ? (
            <div className="overflow-hidden border border-cv-termLine bg-black">
              <video
                data-video-element
                className="aspect-video w-full bg-black object-contain"
                src={video.videoUrl}
                poster={video.posterUrl}
                controls
                playsInline
                preload="none"
              />
            </div>
          ) : (
            <p className="border border-cv-termLine bg-cv-termPanel px-3 py-4 text-meta text-cv-termText2">
              {en ? "No playable clip URL is registered." : "등록된 재생 주소가 없습니다."}
            </p>
          )}

          <p className="mt-2 text-meta leading-relaxed text-cv-termText2">{video.note[lang]}</p>

          <dl className="mt-2 grid gap-1 border-t border-cv-termLine pt-2 font-mono text-micro text-cv-termMuted sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-3">
            <dt className="uppercase tracking-[0.08em]">{en ? "SOURCE" : "출처"}</dt>
            <dd className="text-cv-termText2">{dateLine}</dd>
            <dt className="uppercase tracking-[0.08em]">{en ? "LICENSE" : "라이선스"}</dt>
            <dd className="text-cv-termText2">
              {video.license} · {video.credit}
            </dd>
            <dt className="uppercase tracking-[0.08em]">{en ? "CHECKED" : "확인일"}</dt>
            <dd className="text-cv-termText2">{video.verifiedAt}</dd>
          </dl>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a
              href={video.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-video-source
              className="rounded-[2px] border border-cv-amber/60 bg-cv-amber/10 px-2.5 py-1 font-mono text-micro font-semibold text-cv-amberText transition hover:bg-cv-amber/20 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              {isYouTube
                ? en
                  ? "Open on YouTube ↗"
                  : "YouTube에서 열기 ↗"
                : en
                  ? "Source file page ↗"
                  : "원본 파일 문서 열기 ↗"}
            </a>
            {isYouTube ? (
              <span className="font-mono text-micro text-cv-termMuted">
                {en
                  ? "Embed may be blocked by the channel; the link above always works."
                  : "채널이 임베드를 막아 두면 위 링크로 열립니다."}
              </span>
            ) : (
              <span className="font-mono text-micro text-cv-termMuted">
                {en
                  ? "Streamed from the source archive; not rehosted on our server."
                  : "원본 아카이브에서 바로 받아 재생합니다. 우리 서버에 다시 올리지 않습니다."}
              </span>
            )}
          </div>
        </div>

        <footer className="shrink-0 border-t border-cv-termLine bg-cv-termPanel px-3 py-1.5 font-mono text-micro leading-snug text-cv-termMuted sm:px-4">
          {en
            ? "Verified 2026-12-20: clip HTTP 200 + video/webm, or official YouTube channel check. No autoplay."
            : "2026-12-20 확인: 클립은 HTTP 200 + video/webm, YouTube는 공식 채널 확인. 자동재생 없음."}
        </footer>
      </div>
    </div>
  );

  if (typeof document === "undefined") return content;
  return createPortal(content, document.body);
}

/** 카드・상세 안에 놓는 영상 썸네일 단추. onPlay가 없으면 원본 링크로 연다 */
export function VideoThumb({
  video,
  en,
  onPlay,
}: {
  video: IntelVideo;
  en: boolean;
  onPlay?: (video: IntelVideo) => void;
}) {
  const lang = en ? "en" : "ko";
  const inner = (
    <>
      <span className="relative block aspect-video w-full overflow-hidden border-b border-cv-termLine bg-cv-termBg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={video.posterUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-80 transition group-hover:opacity-100"
          data-video-thumb-poster={video.id}
        />
        <span aria-hidden className="absolute inset-0 flex items-center justify-center">
          <span className="rounded-[2px] border border-cv-amber bg-cv-termBg/85 px-2 py-0.5 font-mono text-micro font-semibold text-cv-amberText">
            ▶ {video.kind === "youtube" ? "YouTube" : en ? "Clip" : "클립"}
          </span>
        </span>
        {video.durationSec ? (
          <span className="absolute bottom-1 right-1 rounded-[2px] bg-black/75 px-1 font-mono text-micro tabular-nums text-cv-termText2">
            {formatDuration(video.durationSec)}
          </span>
        ) : null}
      </span>
      <span className="block p-2 text-left">
        <span className="block truncate font-mono text-micro uppercase tracking-[0.06em]" style={{ color: TERM.cyan }}>
          {video.org}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-micro font-semibold leading-snug text-cv-termText group-hover:text-cv-amberText">
          {video.title[lang]}
        </span>
        <span className="mt-0.5 block truncate font-mono text-micro text-cv-termMuted">{video.license}</span>
      </span>
    </>
  );
  const cls =
    "group flex w-full flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termPanel text-left transition hover:border-cv-amber/60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber";
  if (onPlay) {
    return (
      <button type="button" data-video-card={video.id} onClick={() => onPlay(video)} className={cls}>
        {inner}
      </button>
    );
  }
  return (
    <a href={video.sourceUrl} target="_blank" rel="noopener noreferrer" data-video-card={video.id} className={cls}>
      {inner}
    </a>
  );
}

/** 카드 사진 위에 얹는 영상 N 배지 (정적 표시) */
export function VideoCountBadge({ count, en }: { count: number; en: boolean }) {
  if (count <= 0) return null;
  return (
    <span
      data-video-badge
      className="inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
      style={{ borderColor: TERM.amber, color: TERM.amber, background: "rgba(2,4,10,0.82)" }}
    >
      {en ? `${INTEL_VIDEO_LABEL.en} ${count}` : `${INTEL_VIDEO_LABEL.ko} ${count}`}
    </span>
  );
}

export const VIDEO_PREVIEW_LABEL = INTEL_VIDEO_LABEL;
