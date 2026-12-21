"use client";

import { safeFeedMediaUrl } from "@/lib/officialDocs/media";

/**
 * 공식 문서에 붙은 발행처 제공 사진·영상을 안전하게 보여 준다.
 *
 * - 주소는 https만 쓰고, 피드가 직접 준 주소만 통과시킨다(`safeFeedMediaUrl`).
 * - 사진은 미리보기로, 영상은 직접 파일(mp4·webm 등)이면 <video>로, 임베드 주소(YouTube 등)는
 *   링크로만 연다 — 외부 스크립트·iframe은 불러오지 않는다.
 * - 미디어가 없으면 아무것도 그리지 않는다(기존처럼 발표문만 나온다).
 */
const DIRECT_VIDEO_RE = /\.(?:mp4|m4v|webm|mov)(?:$|[?#])/i;

export function DocMediaPreview({
  url,
  type,
  thumbUrl,
  en,
  tone = "parchment",
}: {
  url?: string | null;
  type?: string | null;
  thumbUrl?: string | null;
  en: boolean;
  tone?: "parchment" | "dark";
}) {
  const mediaUrl = safeFeedMediaUrl(url);
  if (!mediaUrl) return null;
  const thumb = safeFeedMediaUrl(thumbUrl);
  const isVideo = type === "video" || DIRECT_VIDEO_RE.test(mediaUrl);
  const captionClass = tone === "dark" ? "text-micro text-cv-text3" : "text-micro text-[#5c4020]/75";
  const linkClass = tone === "dark" ? "text-micro text-cv-focus underline" : "text-micro text-[#4a2e10] underline";

  if (!isVideo) {
    return (
      <figure className="mt-2" data-doc-media="image">
        <a href={mediaUrl} target="_blank" rel="noopener noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={mediaUrl}
            alt={en ? "Official photo released with this document" : "이 발표문과 함께 발행처가 공개한 공식 사진"}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="max-h-64 w-full rounded-sm bg-black/80 object-contain"
          />
        </a>
        <figcaption className={`mt-0.5 ${captionClass}`}>
          {en ? "Official photo from the publisher's feed. Rights belong to the publisher. " : "발행처 피드가 함께 보낸 공식 사진입니다. 권리는 발행 기관에 있습니다. "}
          <a href={mediaUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {en ? "Open ↗" : "원본 열기 ↗"}
          </a>
        </figcaption>
      </figure>
    );
  }

  if (DIRECT_VIDEO_RE.test(mediaUrl)) {
    return (
      <figure className="mt-2" data-doc-media="video">
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <video
          controls
          preload="none"
          poster={thumb ?? undefined}
          className="max-h-64 w-full rounded-sm bg-black"
        >
          <source src={mediaUrl} />
        </video>
        <figcaption className={`mt-0.5 ${captionClass}`}>
          {en ? "Official video from the publisher's feed. Rights belong to the publisher. " : "발행처 피드가 함께 보낸 공식 영상입니다. 권리는 발행 기관에 있습니다. "}
          <a href={mediaUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {en ? "Open ↗" : "원본 열기 ↗"}
          </a>
        </figcaption>
      </figure>
    );
  }

  // 임베드 영상(YouTube 등) — iframe을 불러오지 않고 썸네일과 링크만 둔다
  return (
    <figure className="mt-2" data-doc-media="video-link">
      {thumb ? (
        <a href={mediaUrl} target="_blank" rel="noopener noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={thumb}
            alt={en ? "Official video thumbnail" : "공식 영상 썸네일"}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="max-h-64 w-full rounded-sm bg-black/80 object-contain"
          />
        </a>
      ) : null}
      <figcaption className={`mt-0.5 ${captionClass}`}>
        <a href={mediaUrl} target="_blank" rel="noopener noreferrer" className={linkClass} data-doc-media-link>
          {en ? "Watch the official video ↗" : "공식 영상 열기 ↗"}
        </a>
      </figcaption>
    </figure>
  );
}
