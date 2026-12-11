"use client";

import { useState } from "react";
import type { MobileCardPhoto as CardPhoto } from "@/lib/mobileFeed/cardPhoto";

const PAPER_WARM = "#E9DFCC";

/**
 * 사건 카드 맨 위의 사진 한 장 — 기사 사진이거나 원 게시물 사진.
 *
 * 폰에서 카드가 작아 사진을 살짝만 넣으면 아무것도 안 보인다. 그래서 카드 폭을 꽉 채우고
 * 와이드 비율(목록 16:7, 오늘 3장·대표 카드 16:9)로 크게 앉힌다. 사진이 없으면 이 칸을
 * 아예 그리지 않으므로 빈 상자가 생기지 않는다.
 *
 * 원 주소만 참조한다(저장·재배포 없음). 언론사가 다른 곳의 참조를 막으면(핫링크 차단)
 * 그 카드의 사진 칸만 접히고 글은 그대로 남는다.
 */
export function MobileCardPhoto({
  photo,
  en,
  ratio = "feed",
  className = "",
}: {
  photo: CardPhoto;
  en: boolean;
  /** feed = 목록 카드(16:7), wide = 대표·오늘 카드(16:9) */
  ratio?: "feed" | "wide";
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;

  const caption =
    photo.kind === "article"
      ? `${photo.outlet ? `${photo.outlet} · ` : ""}${en ? "article photo" : "기사 참고 사진"}`
      : en
        ? "original post photo"
        : "원 게시물 사진";
  const longNote =
    photo.kind === "article"
      ? en
        ? "Article photo · not verified as on-site"
        : "기사 참고 사진 · 현장 직접 확인 아님"
      : en
        ? "Photo posted with the original report"
        : "원 보도에 붙은 사진";

  return (
    <span
      className={`relative block w-full overflow-hidden bg-[#E9DFCC] ${className}`}
      style={{ aspectRatio: ratio === "wide" ? "16 / 9" : "16 / 7", background: PAPER_WARM }}
      data-mobile-card-photo={photo.kind}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photo.url}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        title={longNote}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <span
        className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 px-2 pb-1 pt-4"
        style={{ background: "linear-gradient(to top, rgba(10,12,16,0.72), rgba(10,12,16,0))" }}
      >
        <span className="min-w-0 truncate font-mono text-micro leading-none text-[#F5EFE4]/95">
          {caption}
        </span>
      </span>
    </span>
  );
}

export default MobileCardPhoto;
