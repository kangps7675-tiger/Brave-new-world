"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useKoreaBriefData } from "@/components/korea/useKoreaBriefData";
import { buildKoreaBrief } from "@/lib/insight/koreaBrief";
import { EXPORT_CONTROL_CARD } from "@/lib/insight/koreaCard";

const PAPER = "#F5EFE4";
const INK = "#141310";
const BODY = "#3A3327";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";

function clock(t: number | null): string {
  if (!t) return "";
  return new Date(t).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export type MobileCountryTabProps = {
  en: boolean;
};

/**
 * 내 나라 칸 — 사건이 한국에 무엇을 바꾸는지 한 줄씩 먼저 보여 주고, 전체 브리핑으로 보낸다.
 * 데스크톱의 /korea 브리핑과 같은 데이터(`useKoreaBriefData`)를 쓰므로 숫자와 문장이 갈라지지 않는다.
 */
export function MobileCountryTab({ en }: MobileCountryTabProps) {
  const data = useKoreaBriefData();
  const brief = useMemo(
    () => buildKoreaBrief({ news: data.news, docs: data.docs, now: data.now }),
    [data.news, data.docs, data.now],
  );

  const rows = useMemo(
    () => [
      {
        id: "economy",
        label: "경제 · 수출통제·제재",
        line: EXPORT_CONTROL_CARD.exposure[0]?.text ?? "",
      },
      ...brief.sections.map((s) => ({
        id: s.id,
        label: s.title,
        line: s.news.length
          ? s.implication
            ? `${s.news[0]!.title} ▸ 한국에는: ${s.implication.title}`
            : s.news[0]!.title
          : "최근 72시간 새 소식 없음",
      })),
      {
        id: "diplomacy",
        label: "외교·공식 문서",
        line: brief.diplomacy.docs.length
          ? `공식 문서 ${brief.diplomacy.docs.length}건 · ${brief.diplomacy.docs[0]!.title}`
          : "받아 둔 공식 문서 없음",
      },
    ],
    [brief],
  );

  const failedParts = [data.failed.news ? "뉴스" : null, data.failed.docs ? "공식 문서" : null].filter(
    Boolean,
  );

  return (
    <div className="h-full overflow-y-auto px-3 pb-4 pt-2.5" data-mobile-country-tab>
      <div className="flex items-baseline gap-2">
        <p className="text-micro" style={{ color: MUTED }}>
          {data.fetchedAt
            ? `마지막 갱신 ${clock(data.fetchedAt)} · 5분마다`
            : data.loading
              ? "불러오는 중"
              : "아직 받지 못했습니다"}
        </p>
        <button
          type="button"
          onClick={data.refresh}
          disabled={data.loading}
          className="tap-target ml-auto shrink-0 rounded-sm border px-2 py-0.5 text-micro font-semibold"
          style={{ borderColor: RULE, color: INK }}
        >
          새로고침
        </button>
      </div>

      {en ? (
        <p className="mt-2 rounded-sm border px-2 py-1.5 text-micro leading-relaxed" style={{ borderColor: RULE, color: MUTED }}>
          The Korea brief is written in Korean for now.
        </p>
      ) : null}

      {failedParts.length > 0 ? (
        <p className="mt-2 text-micro" style={{ color: "#8E2A20" }} role="status">
          {failedParts.join("·")}을(를) 이번에 받지 못했습니다. 마지막으로 받은 내용입니다.
        </p>
      ) : null}

      <ol className="mt-2.5 space-y-2" data-mobile-country-rows>
        {rows.map((r, i) => (
          <li key={r.id}>
            <Link
              href={`/korea#${r.id}`}
              className="block rounded-sm border px-3 py-2"
              style={{ borderColor: RULE, background: "#FBF6EA", color: INK }}
            >
              <span className="flex items-baseline gap-1.5">
                <span className="font-mono text-micro tabular-nums" style={{ color: MUTED }}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 truncate text-caption font-bold">{r.label}</span>
              </span>
              <span className="mt-1 block line-clamp-3 font-parchment text-meta leading-relaxed" style={{ color: BODY }}>
                {r.line}
              </span>
            </Link>
          </li>
        ))}
      </ol>

      <Link
        href="/korea"
        className="mt-3 flex items-center justify-between rounded-sm border-2 px-3 py-2.5 text-caption font-bold"
        style={{ borderColor: INK, background: PAPER, color: INK }}
        data-mobile-country-full
      >
        <span>한국 시사점 브리핑 전체 보기</span>
        <span aria-hidden>→</span>
      </Link>

      <p className="mt-2.5 text-micro leading-relaxed" style={{ color: MUTED }}>
        시사점은 우리 해석이며 검수 전입니다. 기사 사진은 그 기사의 대표 사진이고 현장 사진으로 확인된
        것은 아닙니다.
      </p>
    </div>
  );
}

export default MobileCountryTab;
