"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import type { CountryFeature, FirmsFire } from "@/data/geoTypes";
import type { StackItem } from "@/lib/incidentStack/build";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { flashVerdictLabel, type FlashVerdict } from "@/lib/news/flashVerdict";
import { useTr } from "@/hooks/useTr";
import {
  MOBILE_FEED_FILTERS,
  MOBILE_FEED_LIMIT,
  mobileFeedCounts,
  mobileFeedEmptyText,
  mobileFeedPaneLabel,
  mobileFeedRowFrom,
  mobileFeedUtcStamp,
  visibleMobileFeedRows,
  type MobileFeedFilter,
  type MobileFeedPane,
  type MobileFeedRow,
} from "@/lib/mobileFeed/feedModel";
import { useWatchlist } from "@/lib/mobileApp/useWatchlist";
import { haptic } from "@/lib/mobileApp/haptics";
import { MobileFeedSkeleton } from "@/components/mobile/MobileFeedSkeleton";
import { useIodaOutages } from "@/components/globe/hooks/useIodaOutages";
import { quickCrossAxisStates } from "@/lib/dossierCrossVerify";
import { assessEscalation, type EscalationAssessment } from "@/lib/intel/escalationAssessment";
import { IntelEscalationBadge } from "@/components/globe/IntelEscalationBadge";

const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";
const PAPER = "#F5EFE4";
const PAPER_RAIL = "#E9DFCC";

/** 사건 파일(ParchmentDossier)의 상태 칸과 같은 색 — 한 화면에서 같은 말은 같은 색 */
const STATUS_STYLE: Record<FlashVerdict, { bg: string; fg: string }> = {
  confirmed: { bg: "#1F4630", fg: "#F2EFE6" },
  likely: { bg: "#8A5A12", fg: "#FBF3E2" },
  solo: { bg: "#5E4E3A", fg: "#F2EFE6" },
  nodata: { bg: "#6B6459", fg: "#F2EFE6" },
};

function ago(at: number, now: number, en: boolean): string {
  if (!Number.isFinite(at)) return "—";
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return en ? "just now" : "방금";
  if (m < 60) return en ? `${m}m ago` : `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 48) return en ? `${h}h ago` : `${h}시간 전`;
  return en ? `${Math.round(h / 24)}d ago` : `${Math.round(h / 24)}일 전`;
}

function StatusBadge({ verdict, count, en }: { verdict: FlashVerdict; count: number; en: boolean }) {
  const s = STATUS_STYLE[verdict];
  const label = flashVerdictLabel(verdict, en ? "en" : "ko");
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-sm px-1.5 py-0.5 text-micro font-semibold"
      style={{ background: s.bg, color: s.fg }}
      data-mobile-feed-status={verdict}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: s.fg, opacity: 0.85 }} />
      {verdict === "nodata" ? label : `${label} · ${count}`}
    </span>
  );
}

/** 별표(지켜보기) 단추 — 카드를 여는 단추와 겹치지 않게 카드 위에 따로 얹는다 */
function WatchStar({
  id,
  watched,
  en,
  onToggle,
}: {
  id: string;
  watched: boolean;
  en: boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onToggle(id)}
      aria-pressed={watched}
      aria-label={
        watched
          ? en
            ? "Stop watching this case"
            : "이 사건 지켜보기 그만두기"
          : en
            ? "Watch this case"
            : "이 사건 지켜보기"
      }
      data-mobile-feed-watch={id}
      className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-sm border text-caption"
      style={{
        borderColor: watched ? INK : RULE,
        background: watched ? INK : "rgba(245,239,228,0.9)",
        color: watched ? PAPER : MUTED,
      }}
    >
      {watched ? "★" : "☆"}
    </button>
  );
}

function FeedCard({
  row,
  title,
  now,
  en,
  intel,
  onOpen,
  watched = false,
  onToggleWatch,
}: {
  row: MobileFeedRow;
  title: string;
  now: number;
  en: boolean;
  intel?: EscalationAssessment | null;
  onOpen: (id: string) => void;
  watched?: boolean;
  onToggleWatch?: (id: string) => void;
}) {
  const sourceText =
    row.sourceCount > 0
      ? en
        ? `${row.sourceCount} source${row.sourceCount > 1 ? "s" : ""}`
        : `출처 ${row.sourceCount}곳`
      : en
        ? "No independent source"
        : "출처 없음";
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => onOpen(row.id)}
        data-mobile-feed-card
        data-mobile-feed-id={row.id}
        className={`w-full rounded-sm border px-3 py-2.5 text-left transition-colors hover:bg-[#F1EADA] active:bg-[#EDE4D2] motion-reduce:transition-none ${onToggleWatch ? "pr-9" : ""}`}
        style={{ borderColor: RULE, background: "#F7F2E7", color: INK }}
        aria-label={en ? `Open case file: ${title}` : `사건 파일 열기: ${title}`}
      >
      <span className="flex flex-wrap items-center gap-1.5">
        <StatusBadge verdict={row.verdict} count={row.sourceCount} en={en} />
        {intel ? <IntelEscalationBadge assessment={intel} en={en} /> : null}
        <span className="ml-auto shrink-0 font-mono text-micro tabular-nums" style={{ color: MUTED }}>
          {mobileFeedUtcStamp(row.at)}
        </span>
      </span>
      <span className="mt-1 block text-caption font-semibold leading-snug">{title}</span>
      <span className="mt-0.5 flex items-center gap-1.5 text-micro" style={{ color: MUTED }}>
        <span className="min-w-0 truncate">{row.place}</span>
        <span aria-hidden>·</span>
        <span className="shrink-0 tabular-nums">{ago(row.at, now, en)}</span>
      </span>
      {row.summary ? (
        <span className="mt-1 block line-clamp-2 text-meta leading-relaxed" style={{ color: "#3A3327" }}>
          {row.summary}
        </span>
      ) : null}
      <span className="mt-1.5 flex items-center gap-1.5 text-micro" style={{ color: MUTED }}>
        <span className="tabular-nums">{sourceText}</span>
        {row.docCount > 0 ? (
          <>
            <span aria-hidden>·</span>
            <span className="tabular-nums">{en ? `${row.docCount} document${row.docCount > 1 ? "s" : ""}` : `문서 ${row.docCount}건`}</span>
          </>
        ) : null}
        <span className="ml-auto font-semibold" style={{ color: INK }}>
          {en ? "Case file →" : "사건 파일 →"}
        </span>
      </span>
      </button>
      {onToggleWatch ? (
        <WatchStar id={row.id} watched={watched} en={en} onToggle={onToggleWatch} />
      ) : null}
    </div>
  );
}

function HeroCard({
  row,
  title,
  now,
  en,
  intel,
  onOpen,
  watched = false,
  onToggleWatch,
}: {
  row: MobileFeedRow;
  title: string;
  now: number;
  en: boolean;
  intel?: EscalationAssessment | null;
  onOpen: (id: string) => void;
  watched?: boolean;
  onToggleWatch?: (id: string) => void;
}) {
  const sourceText =
    row.sourceCount > 0
      ? en
        ? `${row.sourceCount} source${row.sourceCount > 1 ? "s" : ""}`
        : `출처 ${row.sourceCount}곳`
      : en
        ? "No independent source"
        : "출처 없음";
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => onOpen(row.id)}
        data-mobile-feed-hero
        data-mobile-feed-id={row.id}
        className={`w-full rounded-sm border-2 px-3 pb-3 pt-2.5 text-left transition-colors hover:bg-[#F1EADA] active:bg-[#EDE4D2] motion-reduce:transition-none ${onToggleWatch ? "pr-9" : ""}`}
        style={{ borderColor: INK, background: "#FBF6EA", color: INK }}
        aria-label={en ? `Open this case file first: ${title}` : `먼저 볼 사건 파일 열기: ${title}`}
      >
      <span className="flex items-center gap-1.5">
        <span className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
          {en ? "Start here" : "먼저 볼 사건"}
        </span>
        <span className="ml-auto shrink-0 font-mono text-micro tabular-nums" style={{ color: MUTED }}>
          {mobileFeedUtcStamp(row.at)}
        </span>
      </span>
      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <StatusBadge verdict={row.verdict} count={row.sourceCount} en={en} />
        {intel ? <IntelEscalationBadge assessment={intel} en={en} /> : null}
        <span className="min-w-0 truncate text-micro" style={{ color: MUTED }}>
          {row.place}
        </span>
        <span aria-hidden className="shrink-0 text-micro" style={{ color: MUTED }}>
          ·
        </span>
        <span className="shrink-0 text-micro tabular-nums" style={{ color: MUTED }}>
          {ago(row.at, now, en)}
        </span>
      </span>
      <span className="mt-1.5 block font-sans text-body font-bold leading-snug tracking-[-0.01em]">
        {title}
      </span>
      {row.summary ? (
        <span className="mt-1 block line-clamp-3 font-parchment text-meta leading-relaxed" style={{ color: "#3A3327" }}>
          {row.summary}
        </span>
      ) : null}
      <span className="mt-2 flex items-center gap-1.5 text-micro" style={{ color: MUTED }}>
        <span className="tabular-nums">{sourceText}</span>
        {row.docCount > 0 ? (
          <>
            <span aria-hidden>·</span>
            <span className="tabular-nums">
              {en ? `${row.docCount} document${row.docCount > 1 ? "s" : ""}` : `문서 ${row.docCount}건`}
            </span>
          </>
        ) : null}
        <span className="ml-auto font-semibold" style={{ color: INK }}>
          {en ? "Open case file →" : "사건 파일 열기 →"}
        </span>
      </span>
      </button>
      {onToggleWatch ? (
        <WatchStar id={row.id} watched={watched} en={en} onToggle={onToggleWatch} />
      ) : null}
    </div>
  );
}

export type MobileEventFeedProps = {
  lang: LabelLanguage;
  /** 최신순으로 합친 사건 (선박 + 전선 + 속보) — 정렬은 이 컴포넌트가 한다 */
  items: readonly StackItem[];
  /** 확인 상태(독립 매체 수)를 세는 기사 풀 */
  newsPool?: readonly NewsStreamItem[];
  /** 위성 열점 — 카드의 점등 축 계산에만 쓴다. 없으면 미확인 */
  fires?: readonly FirmsFire[] | null;
  /** 사건 좌표가 속한 나라 판별 — 통신 축 계산에만 쓴다 */
  countries?: readonly CountryFeature[] | null;
  /** 피드 / 지도(지구본) 중 지금 칸 */
  pane: MobileFeedPane;
  onPaneChange: (pane: MobileFeedPane) => void;
  /** 지도 칸이 무엇인지 — 지구본이 있는 화면은 globe, 폰은 2D map */
  surface?: "globe" | "map";
  /** 지도 칸에 그릴 것 (폰의 2D 지도). 없으면 지구본이 드러난다 */
  mapNode?: ReactNode;
  /** 카드를 눌렀을 때 — 양피지 사건 파일을 연다 */
  onOpen: (id: string) => void;
  /** 피드/지도 전환 알약을 그릴지. 폰 앱 탭이 있으면 끈다 */
  showPaneToggle?: boolean;
  /** 맨 위 한 장을 오늘 대표 사건으로 크게 그린다 */
  featureFirst?: boolean;
  /** 카드마다 별표(지켜보기)를 얹는다. 없으면 예전과 똑같이 그린다 */
  isWatched?: (id: string) => boolean;
  onToggleWatch?: (id: string) => void;
  /**
   * 아직 첫 속보를 받기 전(`newsStreamPayload === null`).
   * 목록이 비어 있을 때 「아직 사건이 없습니다」 대신 종이 카드 골격을 보여준다.
   */
  loading?: boolean;
  /**
   * 부모 화면이 이미 세로로 스크롤한다(폰 사건 탭). 안쪽에 스크롤 상자를 또 만들면
   * 높이가 눌려 목록이 0px가 되므로, 이때는 목록을 자연스러운 길이로 펼친다.
   */
  embedded?: boolean;
  className?: string;
};

/**
 * 모바일 첫 화면 — 양피지 사건 카드 피드.
 *
 * 폰·좁은 화면에서는 3D 지구본 위 작은 점을 정확히 누르게 하지 않는다. 최근 사건을
 * 종이 카드로 최신순으로 놓고, 카드를 누르면 그 사건의 양피지 사건 파일(대조표·원문 보관함)이
 * 바로 열린다. 위의 `피드 / 지구본` 알약으로 언제든 지도로 넘어갈 수 있다.
 *
 * 카드에는 제목, 지역·UTC 시각, 확인 상태 배지(확인·유력·자료 없음 + 독립 매체 수),
 * 한두 줄 요약, 출처·문서 수가 들어간다.
 */
export function MobileEventFeed({
  lang,
  items,
  newsPool = [],
  fires,
  countries,
  pane,
  onPaneChange,
  surface = "globe",
  mapNode = null,
  onOpen,
  showPaneToggle = true,
  featureFirst = false,
  isWatched,
  onToggleWatch,
  loading = false,
  embedded = false,
  className = "",
}: MobileEventFeedProps) {
  const en = lang === "en";
  const [filter, setFilter] = useState<MobileFeedFilter>("all");
  const [now, setNow] = useState(() => Date.now());
  const watchApi = useWatchlist();
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const rows = useMemo<MobileFeedRow[]>(() => {
    // 화면에 놓을 상한만큼만 센다 — 확인 상태 계산(독립 매체 대조)이 사건마다 기사 풀을 훑기 때문이다
    const newest = [...items].sort((a, b) => (Number.isFinite(b.at) ? b.at : 0) - (Number.isFinite(a.at) ? a.at : 0)).slice(0, MOBILE_FEED_LIMIT);
    const out: MobileFeedRow[] = [];
    for (const item of newest) {
      const verdict = flashVerdictFor(item, newsPool);
      out.push(
        mobileFeedRowFrom(
          item,
          verdict.info.verdict,
          verdict.info.independentCount,
          verdict.docCount,
          en,
        ),
      );
    }
    return out;
  }, [items, newsPool, en]);

  /**
   * 카드의 2축 등급 — 확전 계단과 동시 점등. 목록에서 확인되는 축은 위성 열점·통신뿐이라
   * 나머지는 미확인으로 남기고 분모에 넣지 않는다.
   */
  const iodaOutages = useIodaOutages();
  const intelById = useMemo(() => {
    const out = new Map<string, EscalationAssessment>();
    const newest = [...items]
      .sort((a, b) => (Number.isFinite(b.at) ? b.at : 0) - (Number.isFinite(a.at) ? a.at : 0))
      .slice(0, MOBILE_FEED_LIMIT);
    for (const item of newest) {
      const states = quickCrossAxisStates({
        item,
        fires,
        outages: iodaOutages,
        countries,
        lang: en ? "en" : "ko",
      });
      out.set(
        item.id,
        assessEscalation({
          title: [item.title, item.titleEn].filter(Boolean).join(" "),
          body: item.detail ?? item.detailEn ?? item.liveua?.bodyKo ?? item.liveua?.body ?? null,
          signals: { heat: states.heat, network: states.network },
        }),
      );
    }
    return out;
  }, [items, fires, iodaOutages, countries, en]);

  const counts = useMemo(() => mobileFeedCounts(rows), [rows]);
  const shown = useMemo(() => visibleMobileFeedRows(rows, filter), [rows, filter]);

  /** 카드의 별표 — 별표를 달 때의 판정·문서 수를 함께 적어 둔다 */
  const toggleWatchRow = (id: string) => {
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    haptic("watch");
    watchApi.toggle(id, { verdict: row.verdict, docCount: row.docCount });
  };
  const watchedFn = isWatched ?? watchApi.isWatched;
  const toggleFn = onToggleWatch ?? toggleWatchRow;
  const tr = useTr(
    shown.map((r) => r.title),
    lang,
  );
  const empty = mobileFeedEmptyText(filter, en);
  const mapLabel = mobileFeedPaneLabel("map", surface, en);
  const overMap = pane === "map" && !mapNode;
  /** 아직 아무것도 못 받았다 — 빈 목록 문구가 아니라 「불러오는 중」을 세운다 */
  const showLoading = loading && rows.length === 0;

  const chip = (id: MobileFeedFilter, label: string) => {
    const on = filter === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => setFilter(id)}
        aria-pressed={on}
        data-mobile-feed-filter={id}
        className="shrink-0 rounded-full border px-2.5 py-1 text-micro font-semibold transition-colors motion-reduce:transition-none"
        style={{
          borderColor: on ? INK : RULE,
          background: on ? INK : "transparent",
          color: on ? PAPER : MUTED,
        }}
      >
        {label}
        <span className="ml-1 tabular-nums opacity-80">{counts[id]}</span>
      </button>
    );
  };

  return (
    <section
      className={`flex ${embedded ? "flex-col" : "h-full min-h-0 flex-col"} ${overMap ? "pointer-events-none" : ""} ${className}`}
      style={overMap ? undefined : { background: PAPER, color: INK }}
      aria-label={en ? "Event card feed" : "사건 카드 피드"}
      data-mobile-event-feed
      data-pane={pane}
      data-feed-count={counts.all}
      data-feed-loading={showLoading ? "1" : undefined}
      data-feed-scroll={embedded ? "page" : "self"}
    >
      <header
        className="pointer-events-auto shrink-0 border-b px-3 pb-2 pt-2"
        style={{ borderColor: RULE, background: overMap ? "rgba(245,239,228,0.94)" : PAPER }}
      >
        <div className="flex items-center gap-2">
          <p className="min-w-0 truncate text-caption font-semibold">
            {en ? "Event feed" : "사건 피드"}
            <span className="ml-1.5 font-normal tabular-nums" style={{ color: MUTED }}>
              {showLoading ? "…" : counts.all}
            </span>
          </p>
          <div
            role="group"
            aria-label={en ? "Switch between feed and map" : "피드와 지도 전환"}
            className={`ml-auto flex shrink-0 items-center rounded-full border p-0.5 ${showPaneToggle ? "" : "hidden"}`}
            style={{ borderColor: INK, background: overMap ? PAPER : PAPER_RAIL }}
          >
            <button
              type="button"
              onClick={() => onPaneChange("feed")}
              aria-pressed={pane === "feed"}
              data-mobile-feed-toggle="feed"
              className="rounded-full px-2.5 py-1 text-micro font-semibold"
              style={{ background: pane === "feed" ? INK : "transparent", color: pane === "feed" ? PAPER : INK }}
            >
              {mobileFeedPaneLabel("feed", surface, en)}
            </button>
            <button
              type="button"
              onClick={() => onPaneChange("map")}
              aria-pressed={pane === "map"}
              data-mobile-feed-toggle="map"
              className="rounded-full px-2.5 py-1 text-micro font-semibold"
              style={{ background: pane === "map" ? INK : "transparent", color: pane === "map" ? PAPER : INK }}
            >
              {mapLabel}
            </button>
          </div>
        </div>

        {pane === "feed" ? (
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label={en ? "Filter by evidence status" : "확인 상태로 거르기"}>
            {MOBILE_FEED_FILTERS.map((id) =>
              chip(
                id,
                id === "all" ? (en ? "All" : "전체") : flashVerdictLabel(id, en ? "en" : "ko"),
              ),
            )}
          </div>
        ) : overMap ? (
          <p className="mt-1 text-micro" style={{ color: MUTED }}>
            {en
              ? "Tap the pin to open its case file."
              : "지도 위 점을 누르면 그 사건의 사건 파일이 열립니다."}
          </p>
        ) : null}
      </header>

      {pane === "feed" ? (
        <div
          className={
            embedded
              ? "px-3 pb-6 pt-2.5"
              : "min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2.5"
          }
        >
          {showLoading ? (
            <MobileFeedSkeleton en={en} />
          ) : shown.length === 0 ? (
            <div className="rounded-sm border border-dashed px-3 py-6" style={{ borderColor: RULE }}>
              <p className="text-meta font-semibold">{empty.title}</p>
              <p className="mt-1 text-micro leading-relaxed" style={{ color: MUTED }}>
                {empty.note}
              </p>
            </div>
          ) : (
            <>
              {featureFirst && shown[0] ? (
                <HeroCard
                  row={shown[0]}
                  title={tr(shown[0].title)}
                  now={now}
                  en={en}
                  intel={intelById.get(shown[0].id) ?? null}
                  onOpen={onOpen}
                  watched={watchedFn(shown[0].id)}
                  onToggleWatch={toggleFn}
                />
              ) : null}
              <ul className={`space-y-2 ${featureFirst && shown[0] ? "mt-2" : ""}`}>
                {(featureFirst ? shown.slice(1) : shown).map((row) => (
                  <li key={row.id}>
                    <FeedCard
                      row={row}
                      title={tr(row.title)}
                      now={now}
                      en={en}
                      intel={intelById.get(row.id) ?? null}
                      onOpen={onOpen}
                      watched={watchedFn(row.id)}
                      onToggleWatch={toggleFn}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
          {showLoading ? null : (
            <p className="mt-2 px-0.5 text-micro leading-relaxed" style={{ color: MUTED }}>
              {en
                ? "The status badge counts independent outlets. The grade badge shows how far the event went and how many checked signals lit up. Neither rules on whether it is true."
                : "상태 배지는 독립 매체 수를, 등급 배지는 사건의 성격과 실제로 켜진 확인 축을 보여 줍니다. 사실인지 아닌지를 가린 판정은 아닙니다."}
            </p>
          )}
        </div>
      ) : mapNode ? (
        <div className="relative h-[min(58vh,30rem)] w-full">{mapNode}</div>
      ) : surface === "map" ? (
        <p className="px-3 py-4 text-micro" style={{ color: MUTED }}>
          {en ? "No event to place on the map yet." : "지도에 올릴 사건이 아직 없습니다."}
        </p>
      ) : null}
    </section>
  );
}

export default MobileEventFeed;
