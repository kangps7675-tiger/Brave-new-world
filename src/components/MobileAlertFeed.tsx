"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useNewsStreamContext } from "@/components/BottomIntelStack";
import { EventMarketReactionCard } from "@/components/EventMarketReactionCard";
import { CounterfactualInvestCard } from "@/components/CounterfactualInvestCard";
import { useLocale } from "@/contexts/LocaleContext";
import { theaterLabel } from "@/lib/uiStrings";
import type { NewsStreamItem, NewsTheater } from "@/lib/news/types";
import type { ViewerMode } from "@/lib/viewPackages";
import { viewerModeFromPackages } from "@/lib/viewPackages";
import {
  RETRO_COPY,
  buildRetroInsight,
  formatRetroNewsSource,
  formatRetroSignalLine,
  retroKindLabel,
  retroRelationOf,
} from "@/lib/retroactiveFollowup";
import {
  EMPTY_RETRO_ENTRIES,
  getRetroFollowupEntries,
  hydrateRetroFollowup,
  subscribeRetroFollowup,
} from "@/lib/retroactiveFollowupStore";

type MobileAlertFeedProps = {
  onClose: () => void;
  viewerMode?: ViewerMode;
  /** 후속 교차확인 카드에서 선행 신호 자리로 지구본을 옮긴다 */
  onGoTo?: (lat: number, lng: number) => void;
};

/** 화면에 한 번에 보여줄 최대 기사 수 (오래된 건 굳이 다 안 당겨옴) */
const MAX_ITEMS = 14;
/** 전장 그룹당 표시할 기사 수 */
const MAX_ITEMS_PER_THEATER = 4;

function ageMinutesOf(item: NewsStreamItem): number {
  const ts = new Date(item.pubDate).getTime();
  if (!Number.isFinite(ts)) return 0;
  return Math.max(0, (Date.now() - ts) / 60_000);
}

/**
 * 모바일 전용 속보+반응 바텀시트 — 지구본을 가리지 않고 "같이" 볼 수 있도록,
 * 화면을 다 덮지 않고 하단에서 절반 정도만 올라오는 시트로 뜬다(지구본은 위쪽에 계속 보임).
 * 최근 검증 기사를 전장별로 묶어서, 각 전장 헤더에 "이 사건 이후" 종목 반응
 * (EventMarketReactionCard)을 같이 보여준다. 데이터는 이미 떠 있는 NewsStreamContext를
 * 그대로 읽으므로 추가 폴링·호출이 없다.
 */
export function MobileAlertFeed({ onClose, viewerMode: viewerModeProp, onGoTo }: MobileAlertFeedProps) {
  // 후속 교차확인 — 선행 신호와 뒤늦게 뜬 후속 속보가 맞은 기록(발동한 것만)
  const retroEntries = useSyncExternalStore(
    subscribeRetroFollowup,
    getRetroFollowupEntries,
    () => EMPTY_RETRO_ENTRIES,
  );
  useEffect(() => {
    hydrateRetroFollowup();
  }, []);
  const retroFired = useMemo(
    () =>
      retroEntries
        .filter((entry) => entry.status === "fired" && entry.firedNews != null)
        .sort((a, b) => (b.firedAt ?? 0) - (a.firedAt ?? 0))
        .slice(0, 6),
    [retroEntries],
  );
  const retroNow = Date.now();
  const { payload, viewPackages, preferEconomyNews, localizedTitle } = useNewsStreamContext();
  const { lang } = useLocale();
  const viewerMode: ViewerMode =
    viewerModeProp ??
    (preferEconomyNews ? "economy" : viewerModeFromPackages(viewPackages));
  const isEconomy = viewerMode === "economy";

  const groups = useMemo(() => {
    const items = (payload?.verified ?? [])
      .slice()
      .sort((a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime())
      .slice(0, MAX_ITEMS);

    const byTheater = new Map<NewsTheater, NewsStreamItem[]>();
    for (const item of items) {
      const list = byTheater.get(item.theater) ?? [];
      list.push(item);
      byTheater.set(item.theater, list);
    }
    return Array.from(byTheater.entries()).map(([theater, list]) => ({
      theater,
      items: list,
      ageMinutes: ageMinutesOf(list[0]),
    }));
  }, [payload]);

  return (
    <div
      className="cv-compact-only pointer-events-auto fixed inset-x-0 bottom-0 z-[600] flex max-h-[55vh] flex-col rounded-t-2xl border-t border-sky-300/20 bg-[#050b18]/97 shadow-2xl"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      role="dialog"
      aria-modal="false"
      aria-label={lang === "en" ? "Alerts" : "알림"}
    >
      <div className="flex shrink-0 justify-center pt-2">
        <span className="h-1 w-9 rounded-full bg-white/15" aria-hidden />
      </div>

      <div className="flex shrink-0 items-center justify-between border-b border-sky-200/10 px-3.5 py-2.5">
        <p className="text-meta font-semibold uppercase tracking-[0.16em] text-sky-100/85">
          {lang === "en" ? "Alerts" : "알림"}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label={lang === "en" ? "Close" : "닫기"}
          className="tap-target flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-body text-sky-200/70 transition hover:bg-white/5 hover:text-sky-50"
        >
          ✕
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {/* 후속 교차확인 — 언젠가 떴던 선행 신호와 방금 뜬 후속 속보를 나란히. 인과는 단정하지 않는다 */}
        {retroFired.length > 0 ? (
          <div className="border-b border-teal-400/20 px-3 py-2" data-retro-inbox-section>
            <p className="pb-1.5 text-meta font-semibold uppercase tracking-[0.14em] text-teal-200/85">
              {RETRO_COPY.badge[lang === "en" ? "en" : "ko"]}
            </p>
            <ul className="space-y-2">
              {retroFired.map((entry) => {
                const news = entry.firedNews;
                if (!news) return null;
                const en = lang === "en";
                const relation = retroRelationOf(entry);
                const hasCoords = entry.lat != null && entry.lng != null;
                const insight = buildRetroInsight(entry, news, en);
                return (
                  <li
                    key={entry.id}
                    data-retro-inbox-card
                    className="rounded-lg border border-teal-400/30 bg-teal-400/[0.06] px-2.5 py-2"
                  >
                    <p className="text-micro font-semibold uppercase tracking-[0.08em] text-teal-200/85">
                      {en ? retroKindLabel(entry, true) : retroKindLabel(entry, false)}
                    </p>
                    <div className="mt-1 grid grid-cols-1 gap-1">
                      <p className="text-caption leading-snug text-slate-200" data-retro-inbox-signal>
                        <span className="mr-1 rounded-[2px] bg-teal-400/15 px-1 font-mono text-micro font-bold text-teal-200">
                          {RETRO_COPY.signalLabel[en ? "en" : "ko"]}
                        </span>
                        {formatRetroSignalLine(entry, retroNow, en)}
                      </p>
                      <p className="text-caption leading-snug text-slate-100" data-retro-inbox-news>
                        <span className="mr-1 rounded-[2px] bg-teal-400/15 px-1 font-mono text-micro font-bold text-teal-200">
                          {RETRO_COPY.newsLabel[en ? "en" : "ko"]}
                        </span>
                        {news.title}
                        <span className="mt-0.5 block font-mono text-micro text-slate-400">
                          {formatRetroNewsSource(news, retroNow, en)}
                        </span>
                      </p>
                    </div>
                    <p className="mt-1 text-micro font-semibold leading-snug text-teal-200" data-retro-inbox-relation>
                      {RETRO_COPY.relation[relation][en ? "en" : "ko"]}
                    </p>
                    {insight ? (
                      <p className="mt-0.5 text-caption leading-snug text-teal-50/90" data-retro-inbox-insight>
                        {insight}
                      </p>
                    ) : null}
                    <p className="text-micro leading-snug text-slate-400" data-retro-inbox-caveat>
                      {RETRO_COPY.caveat[en ? "en" : "ko"]}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {hasCoords && onGoTo ? (
                        <button
                          type="button"
                          onClick={() => {
                            onGoTo(entry.lat as number, entry.lng as number);
                            onClose();
                          }}
                          className="font-mono text-micro font-bold text-amber-200 underline-offset-2 hover:underline"
                          data-retro-inbox-goto
                        >
                          {RETRO_COPY.openCrossCheck[en ? "en" : "ko"]} →
                        </button>
                      ) : null}
                      {news.url ? (
                        <a
                          href={news.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-micro font-bold text-amber-200 underline-offset-2 hover:underline"
                        >
                          {RETRO_COPY.openOriginal[en ? "en" : "ko"]} ↗
                        </a>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {payload?.hero ? (
          <div
            className={`border-b px-0 pb-1 ${
              isEconomy ? "border-emerald-400/15" : "border-amber-400/15"
            }`}
          >
            <div className="px-3 pb-1 pt-1">
              <span
                className={`text-micro font-semibold uppercase tracking-[0.14em] ${
                  isEconomy ? "text-emerald-200/80" : "text-amber-200/80"
                }`}
              >
                {isEconomy
                  ? lang === "en"
                    ? "Markets ↔ Timeline"
                    : "시장 ↔ 타임테이블"
                  : lang === "en"
                    ? "War ↔ Markets"
                    : "전쟁 ↔ 이익"}
              </span>
            </div>
            {!isEconomy ? (
              <EventMarketReactionCard
                theater={payload.hero.theater}
                ageMinutes={payload.hero.ageMinutes}
                prominent
              />
            ) : null}
            <CounterfactualInvestCard
              theater={payload.hero.theater}
              ageMinutes={payload.hero.ageMinutes}
              viewerMode={viewerMode}
              prominent
            />
          </div>
        ) : null}

        {groups.length === 0 ? (
          <p className="px-3 py-8 text-center text-caption text-slate-500">
            {lang === "en" ? "No recent alerts." : "최근 알림이 없습니다."}
          </p>
        ) : (
          groups.map((group, index) => (
            <div key={group.theater} className="border-b border-white/5 last:border-b-0">
              <div className="px-3 pb-1 pt-2.5">
                <span className="text-meta font-semibold text-sky-200/80">
                  {theaterLabel(group.theater, lang)}
                </span>
              </div>
              {!isEconomy ? (
                <EventMarketReactionCard
                  theater={group.theater}
                  ageMinutes={group.ageMinutes}
                  prominent={index === 0}
                />
              ) : null}
              <ul className="px-2 py-1.5">
                {group.items.slice(0, MAX_ITEMS_PER_THEATER).map((item) => (
                  <li key={item.id}>
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-lg px-1.5 py-1.5 text-caption leading-snug text-slate-200 transition hover:bg-white/5"
                    >
                      {localizedTitle(item)}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
