"use client";

import { useMemo } from "react";
import { FlashVideoChips } from "@/components/globe/FlashVideoChips";
import { useThinkTankVideos } from "@/hooks/useThinkTankVideos";
import { pickThinkTankVideos } from "@/lib/news/thinkTankVideoMatch";

/**
 * 싱크탱크 글·연례 보고서 창에 붙는 «같은 기관 공식 채널 영상» 칸. 후보가 없으면 아무것도 그리지 않는다.
 * 제목이 글과 비슷한 영상이 있으면 그것을, 없으면 그 채널의 최신 영상을 붙이고 어느 쪽인지 문구로 밝힌다.
 * 영상이 이 글·보고서를 해설한다는 보장은 없다. 재생은 눌렀을 때만 하고 영상은 저장하지 않는다.
 */
export function OrgVideoStrip({
  org,
  title,
  at,
  en,
  className,
}: {
  org: string | null | undefined;
  title?: string | null;
  /** 글 발행 시각(epoch ms). 없으면 최신 영상만 붙인다 */
  at?: number | null;
  en: boolean;
  className?: string;
}) {
  const pool = useThinkTankVideos(Boolean(org));
  const pick = useMemo(() => pickThinkTankVideos({ org, title, at }, pool), [org, title, at, pool]);
  if (!pick) return null;
  const note =
    pick.kind === "similar"
      ? {
          ko: "같은 기관 채널의 영상 · 제목이 글과 비슷하며 이 글을 해설하는 영상인지는 확인되지 않았습니다",
          en: "Video from the same institution's channel · title resembles this piece; not confirmed to discuss it",
        }
      : {
          ko: "같은 기관 공식 채널의 최신 영상 · 이 글과 관련 있는지는 확인되지 않았습니다",
          en: "Latest video from the same institution's channel · not confirmed to relate to this piece",
        };
  return (
    <div className={className} data-org-video-strip={pick.kind}>
      <FlashVideoChips videos={pick.videos} en={en} tone="parchment" note={note} />
    </div>
  );
}
