"use client";

import { useMemo } from "react";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  ALLIED_NUCLEAR_CAVEAT,
  ALLIED_NUCLEAR_COUNTRIES,
  ALLIED_NUCLEAR_STAGE_LABEL,
  ALLIED_NUCLEAR_TITLE,
  ALLIED_NUCLEAR_TOPIC_LABEL,
  ALLIED_NUCLEAR_VERIFIED_AT,
  alliedNuclearItemCount,
  pickAlliedNuclearNews,
  type AlliedNuclearStage,
} from "@/lib/alliedNuclear";
import { DESK_HAIRLINE, DESK_NUM, DeskPanelHeader } from "@/components/globe/desk/DeskPanel";

const STAGE_TONE: Record<AlliedNuclearStage, string> = {
  debate: "border-cv-termLine/70 bg-cv-termPanel/60 text-cv-text2",
  signal: "border-cv-amberText/60 bg-cv-amberText/10 text-cv-amberText",
  threshold: "border-cv-down/60 bg-cv-down/10 text-cv-down",
};

function pubLabel(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return `${new Date(ms).toISOString().slice(0, 10)}`;
}

/**
 * 우측 도크 「리포트」 탭의 동맹국 핵 임계·핵확산 도미노 감시.
 *
 * 정적 검증 데이터(한국·일본·폴란드·독일/EU·사우디·대만)를 그대로 그리고,
 * 모든 항목 아래에 2026-12-20에 직접 열어 확인한 원문 링크를 건다.
 * "추구 확정"이 아니라 논의·시그널·임계점이며 직접 인과는 미확인이라고 머리에서 밝힌다.
 * 최신 보도(`items`)는 공개 RSS 제목 가운데 동맹국 핵 낱말이 맞는 것만 최신순으로 고른다.
 */
export function AlliedNuclearWatchPanel({
  en,
  items = [],
  compact = false,
}: {
  en: boolean;
  items?: readonly NewsStreamItem[];
  compact?: boolean;
}) {
  const liveNews = useMemo(() => pickAlliedNuclearNews(items, 4), [items]);
  const totalItems = alliedNuclearItemCount();
  const totalSources = useMemo(
    () => new Set(ALLIED_NUCLEAR_COUNTRIES.flatMap((c) => c.items.flatMap((item) => item.sources.map((s) => s.url)))).size,
    [],
  );

  return (
    <section
      aria-label={en ? ALLIED_NUCLEAR_TITLE.en : ALLIED_NUCLEAR_TITLE.ko}
      data-allied-nuclear-panel
      className={`w-full ${compact ? "text-micro" : ""}`}
    >
      <DeskPanelHeader
        label={en ? "Allied nuclear threshold" : "동맹국 핵 임계 감시"}
        right={
          en
            ? `${ALLIED_NUCLEAR_COUNTRIES.length} countries · ${totalItems} items`
            : `${ALLIED_NUCLEAR_COUNTRIES.length}개국 · ${totalItems}개 항목`
        }
        live
      />

      <div className={`border-b ${DESK_HAIRLINE} px-2.5 py-1.5`} data-allied-nuclear-caveat>
        <p className="text-micro leading-snug text-cv-termMuted">
          {en ? ALLIED_NUCLEAR_CAVEAT.en : ALLIED_NUCLEAR_CAVEAT.ko}
        </p>
        <p className={`mt-0.5 text-micro text-cv-termMuted ${DESK_NUM}`} data-allied-nuclear-verified>
          {en
            ? `Sources verified ${ALLIED_NUCLEAR_VERIFIED_AT} · ${totalSources} original links · no paid API`
            : `원문 확인일 ${ALLIED_NUCLEAR_VERIFIED_AT} · 원문 링크 ${totalSources}개 · 추가 유료 API 없음`}
        </p>
      </div>

      <div data-allied-nuclear-countries>
        {ALLIED_NUCLEAR_COUNTRIES.map((country) => (
          <section
            key={country.id}
            className={`border-b ${DESK_HAIRLINE}`}
            data-allied-country={country.id}
          >
            <header className="flex items-baseline gap-1.5 bg-cv-termPanel/40 px-2.5 py-1">
              <span className={`font-mono text-micro font-semibold text-cv-amberText ${DESK_NUM}`}>
                {country.iso2}
              </span>
              <h4 className="min-w-0 flex-1 truncate text-meta font-semibold text-cv-termText">
                {en ? country.nameEn : country.nameKo}
              </h4>
              <span className={`text-micro text-cv-termMuted ${DESK_NUM}`}>
                {country.items.length}
                {en ? "" : "개"}
              </span>
            </header>
            <p className="px-2.5 pt-1 text-micro leading-snug text-cv-termMuted">
              {en ? country.watchNoteEn : country.watchNoteKo}
            </p>
            <ul className="px-2.5 pb-2 pt-1">
              {country.items.map((item) => (
                <li
                  key={item.id}
                  className="py-1.5"
                  data-allied-item={item.id}
                  data-allied-stage={item.stage}
                >
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className={`shrink-0 border px-1 font-mono text-micro font-semibold leading-tight ${STAGE_TONE[item.stage]}`}
                    >
                      {en
                        ? ALLIED_NUCLEAR_STAGE_LABEL[item.stage].en
                        : ALLIED_NUCLEAR_STAGE_LABEL[item.stage].ko}
                    </span>
                    <span className="min-w-0 flex-1 text-meta font-semibold leading-snug text-cv-termText">
                      {en ? item.titleEn : item.titleKo}
                    </span>
                  </div>
                  <p className="mt-0.5 text-micro leading-relaxed text-cv-text2">
                    {en ? item.summaryEn : item.summaryKo}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    {item.topics.slice(0, 3).map((topic) => (
                      <span key={topic} className="font-mono text-micro text-cv-termMuted">
                        {en ? ALLIED_NUCLEAR_TOPIC_LABEL[topic].en : ALLIED_NUCLEAR_TOPIC_LABEL[topic].ko}
                      </span>
                    ))}
                  </div>
                  <ul className="mt-1 flex flex-col gap-0.5" data-allied-sources>
                    {item.sources.map((source) => (
                      <li key={source.id} className="text-micro leading-snug" title={en ? source.noteEn : source.noteKo}>
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="break-all font-mono text-micro text-cv-amberText underline decoration-1 underline-offset-2 hover:text-amber-300"
                          data-allied-source={source.id}
                        >
                          {source.publisher}
                          {source.publishedAt ? ` · ${source.publishedAt}` : ""} ↗
                        </a>
                        <span className="ml-1 text-cv-termMuted">{en ? source.noteEn : source.noteKo}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {liveNews.length > 0 ? (
        <div className={`border-t ${DESK_HAIRLINE} px-2.5 py-1.5`} data-allied-live-news>
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-cv-amberText">
            {en ? "Latest matching reports" : "최신 관련 보도"}
          </p>
          <ul className="mt-1 space-y-1">
            {liveNews.map((row) => (
              <li key={row.id} className="flex items-baseline gap-1.5 text-micro leading-snug">
                <span className="shrink-0 font-mono text-cv-termMuted">{row.source}</span>
                <a
                  href={row.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 flex-1 text-cv-termText underline decoration-1 underline-offset-2 hover:text-cv-amberText"
                  data-allied-news-link
                >
                  {en ? row.title : row.titleKo || row.title}
                </a>
                <span className={`shrink-0 font-mono text-cv-termMuted ${DESK_NUM}`}>
                  {pubLabel(row.pubDate)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-micro leading-snug text-cv-termMuted">
            {en
              ? "Headlines are matched by keyword only. Matching does not confirm a link to the watch entries above."
              : "제목의 낱말만 맞춰 고른 보도입니다. 제목이 맞았다고 위 감시 항목과의 인과가 확인된 것은 아닙니다."}
          </p>
        </div>
      ) : null}

      <p className={`border-t ${DESK_HAIRLINE} px-2.5 py-1.5 text-micro leading-snug text-cv-termMuted`}>
        {en
          ? "Official government, legislature and research-institute originals only. Every entry opens the original in a new tab."
          : "정부·의회·연구기관 원문만 실었습니다. 항목마다 링크를 누르면 원문이 새 탭에서 열립니다."}
      </p>
    </section>
  );
}
