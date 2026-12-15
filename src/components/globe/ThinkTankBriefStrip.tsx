"use client";

import type { NewsStreamItem } from "@/lib/news/types";
import {
  INTEL_BRIEF_STRIP_LABEL,
  intelBriefKindLabel,
  intelOrgLongName,
  intelOrgName,
  pickLatestIntelBriefs,
} from "@/lib/intel/thinkTankSignal";

/** 속보 데스크와 같은 종이·잉크 */
const INK = "#141310";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const BRIEF_INK = "#2E5A78";

function ageLabel(pubDate: string, en: boolean): string {
  const at = Date.parse(pubDate);
  if (!Number.isFinite(at)) return "";
  const m = Math.max(0, Math.round((Date.now() - at) / 60_000));
  if (m < 1) return en ? "just now" : "방금";
  if (m < 60) return en ? `${m}m ago` : `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 48) return en ? `${h}h ago` : `${h}시간 전`;
  return en ? `${Math.round(h / 24)}d ago` : `${Math.round(h / 24)}일 전`;
}

/**
 * 속보 목록 맨 위의 「싱크탱크·정보 브리핑」 줄.
 *
 * 연구소 보고서와 의회 정보위 청문은 기사처럼 빠르게 쏟아지지 않아 목록 아래로 밀린다. 그런데 주한미군
 * 태세·중국 군 개혁·북러 이동처럼 국내 매체가 며칠 늦게 따라오는 사안을 먼저 짚는 곳이 여기다.
 * 기관과 주소가 확인된 건만 올리고, 제목·기관·시각·원문 링크 말고는 아무것도 덧붙이지 않는다.
 */
export function ThinkTankBriefStrip({
  items,
  en,
}: {
  items: readonly NewsStreamItem[];
  en: boolean;
}) {
  const picks = pickLatestIntelBriefs(items, { limit: 4 });
  if (picks.length === 0) return null;

  return (
    <section
      className="border-b px-3 py-2"
      style={{ borderColor: RULE, background: "#FBF6EA" }}
      aria-label={en ? INTEL_BRIEF_STRIP_LABEL.en : INTEL_BRIEF_STRIP_LABEL.ko}
      data-intel-brief-strip
    >
      <p
        className="flex items-baseline gap-1.5 font-mono text-micro uppercase tracking-[0.12em]"
        style={{ color: MUTED }}
      >
        <span aria-hidden className="h-[6px] w-[6px] shrink-0" style={{ background: BRIEF_INK }} />
        <span style={{ color: INK }}>{en ? INTEL_BRIEF_STRIP_LABEL.en : INTEL_BRIEF_STRIP_LABEL.ko}</span>
        <span className="tabular-nums">{picks.length}</span>
      </p>
      <ul className="mt-1.5 space-y-1.5">
        {picks.map(({ item, signal }) => {
          const title = (en ? item.title : item.titleKo?.trim() || item.title) ?? "";
          const kind = intelBriefKindLabel(signal.org.kind, en ? "en" : "ko");
          const age = ageLabel(item.pubDate, en);
          return (
            <li key={item.id}>
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start gap-1.5"
                title={
                  en
                    ? `${intelOrgLongName(signal.org, "en")} · opens in a new tab`
                    : `${intelOrgLongName(signal.org, "ko")} · 새 탭에서 열기`
                }
                data-intel-brief-row={signal.org.id}
              >
                <span
                  className="mt-[1px] shrink-0 border px-1 font-mono text-micro font-bold leading-[1.45]"
                  style={{ borderColor: BRIEF_INK, color: BRIEF_INK }}
                >
                  {intelOrgName(signal.org, en ? "en" : "ko")}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className="line-clamp-2 block font-sans text-caption font-semibold leading-[1.4] group-hover:underline"
                    style={{ color: INK }}
                  >
                    {title}
                  </span>
                  <span className="mt-0.5 block font-mono text-micro leading-none" style={{ color: FAINT }}>
                    {kind}
                    {age ? ` · ${age}` : ""}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
