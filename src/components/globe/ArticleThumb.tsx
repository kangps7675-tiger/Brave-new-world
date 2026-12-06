"use client";

import { useState } from "react";

/**
 * 기사 RSS가 준 대표 사진 썸네일. 사진은 그 기사의 것이고 이 사건의 현장 사진으로 확인된 것이 아니다.
 * 불러오지 못하면 자리를 비운다(깨진 그림을 보이지 않는다).
 */
export function ArticleThumb({ src, href }: { src?: string; href?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed || !/^https?:\/\//i.test(src)) return null;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-14 w-20 shrink-0 rounded-sm bg-black/70 object-cover"
      data-article-thumb
    />
  );
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true" className="shrink-0">
      {img}
    </a>
  ) : (
    img
  );
}
