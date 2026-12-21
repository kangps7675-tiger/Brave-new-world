"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import type { CountryFeature, FirmsFire } from "@/data/geoTypes";
import type { StackItem } from "@/lib/incidentStack/build";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { useFlashPhysical } from "@/lib/news/flashPhysicalStore";
import { flashVerdictLabel, type FlashVerdict } from "@/lib/news/flashVerdict";
import { FLASH_CATEGORY_META, type FlashCategory } from "@/lib/liveDesk/flashCategory";
import { useTr } from "@/hooks/useTr";
import {
  MOBILE_FEED_CATEGORIES,
  MOBILE_FEED_FILTERS,
  MOBILE_FEED_LIMIT,
  filterMobileFeedByCategory,
  mobileFeedCategoryCounts,
  mobileFeedCounts,
  mobileFeedEmptyText,
  mobileFeedPaneLabel,
  mobileFeedRowFrom,
  mobileFeedUtcStamp,
  visibleMobileFeedRows,
  type MobileFeedCategory,
  type MobileFeedFilter,
  type MobileFeedPane,
  type MobileFeedRow,
} from "@/lib/mobileFeed/feedModel";
import { useWatchlist } from "@/lib/mobileApp/useWatchlist";
import { haptic } from "@/lib/mobileApp/haptics";
import { MobileFeedSkeleton } from "@/components/mobile/MobileFeedSkeleton";
import { MobileCardPhoto } from "@/components/mobile/MobileCardPhoto";
import { MobileVerdictBadge } from "@/components/mobile/MobileVerdictBadge";
import { mobileCardPhotos, type MobileCardPhoto as CardPhoto } from "@/lib/mobileFeed/cardPhoto";
import { useIodaOutages } from "@/components/globe/hooks/useIodaOutages";
import { quickCrossAxisStates } from "@/lib/dossierCrossVerify";
import { assessEscalation, type EscalationAssessment } from "@/lib/intel/escalationAssessment";
import { IntelEscalationBadge } from "@/components/globe/IntelEscalationBadge";

import { MT } from "@/components/mobile/mobileTerminal";

const INK = MT.text;
const MUTED = MT.text3;
const RULE = MT.line;
const PAPER = MT.bg;

/** 목록 카드에 사진을 붙일 때 기사 풀을 훑는 횟수 — 아래쪽 카드는 원 게시물 사진만 본다 */
const PHOTO_SEARCHES = 10;

/**
 * 세게 보여야 하는 카드의 왼쪽 색 — 단독 보도, 확전 3단계, 핵·전략.
 * 나머지 카드는 양피지 테두리 그대로 두어 이 셋만 눈에 걸린다.
 */
function strongAccent(verdict: FlashVerdict, intel?: EscalationAssessment | null): string | null {
  if (intel?.kind === "nuclear") return MT.down;
  if (intel && intel.level === 3) return "#fb923c";
  if (verdict === "solo") return MT.down;
  return null;
}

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
  return <MobileVerdictBadge verdict={verdict} count={count} en={en} place="feed" tone="terminal" />;
}

/** 카드가 속보 뉴스인지 피격·전술 전보인지 — 「전체」로 볼 때만 카드에 붙는 작은 갈래 표시 */
function CategoryTag({ category, en }: { category: FlashCategory; en: boolean }) {
  const meta = FLASH_CATEGORY_META[category];
  const news = category === "news";
  return (
    <span
      className="rounded-[2px] border px-1 py-0.5 font-mono text-micro font-semibold leading-none"
      style={{
        borderColor: news ? "rgba(56,189,248,0.55)" : "rgba(245,158,11,0.55)",
        color: news ? MT.info : MT.amber,
        background: news ? MT.infoWash : MT.amberWash,
      }}
      data-mobile-feed-cat={category}
    >
      {en ? meta.tabEn : meta.tabKo}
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
      className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-[2px] border text-caption active:bg-cv-termLine/40 motion-reduce:transition-none"
      style={{
        borderColor: watched ? "rgba(245,158,11,0.7)" : "rgba(51,65,85,0.9)",
        background: watched ? MT.amber : "rgba(15,23,42,0.92)",
        color: watched ? MT.bg : MUTED,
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
  photo,
  onOpen,
  watched = false,
  onToggleWatch,
  showCategory = false,
}: {
  row: MobileFeedRow;
  title: string;
  now: number;
  en: boolean;
  intel?: EscalationAssessment | null;
  photo?: CardPhoto | null;
  onOpen: (id: string) => void;
  watched?: boolean;
  onToggleWatch?: (id: string) => void;
  showCategory?: boolean;
}) {
  const sourceText =
    row.sourceCount > 0
      ? en
        ? `${row.sourceCount} source${row.sourceCount > 1 ? "s" : ""}`
        : `출처 ${row.sourceCount}곳`
      : en
        ? "No independent source"
        : "출처 없음";
  const accent = strongAccent(row.verdict, intel);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => onOpen(row.id)}
        data-mobile-feed-card
        data-mobile-feed-id={row.id}
        data-mobile-feed-strong={accent ? "1" : undefined}
        className={`w-full overflow-hidden rounded-[2px] border px-3 py-2.5 text-left transition-colors hover:bg-cv-termRaised/60 active:bg-cv-termLine/40 motion-reduce:transition-none ${onToggleWatch ? "pr-12" : ""}`}
        style={{
          borderColor: accent ?? RULE,
          borderLeftWidth: accent ? 3 : 1,
          background: MT.panel,
          color: INK,
        }}
        aria-label={en ? `Open case file: ${title}` : `사건 파일 열기: ${title}`}
      >
      {photo ? (
        <MobileCardPhoto
          photo={photo}
          en={en}
          className={`-ml-3 -mt-2.5 mb-2 ${onToggleWatch ? "-mr-12" : "-mr-3"}`}
        />
      ) : null}
      <span className="flex flex-wrap items-center gap-1.5">
        <StatusBadge verdict={row.verdict} count={row.sourceCount} en={en} />
        {showCategory && row.category ? <CategoryTag category={row.category} en={en} /> : null}
        {intel ? <IntelEscalationBadge assessment={intel} en={en} tone="terminal" /> : null}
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
        <span className="mt-1 block line-clamp-2 text-meta leading-relaxed" style={{ color: MT.text2 }}>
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
  photo,
  onOpen,
  watched = false,
  onToggleWatch,
  showCategory = false,
}: {
  row: MobileFeedRow;
  title: string;
  now: number;
  en: boolean;
  intel?: EscalationAssessment | null;
  photo?: CardPhoto | null;
  onOpen: (id: string) => void;
  watched?: boolean;
  onToggleWatch?: (id: string) => void;
  showCategory?: boolean;
}) {
  const sourceText =
    row.sourceCount > 0
      ? en
        ? `${row.sourceCount} source${row.sourceCount > 1 ? "s" : ""}`
        : `출처 ${row.sourceCount}곳`
      : en
        ? "No independent source"
        : "출처 없음";
  const accent = strongAccent(row.verdict, intel);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => onOpen(row.id)}
        data-mobile-feed-hero
        data-mobile-feed-id={row.id}
        data-mobile-feed-strong={accent ? "1" : undefined}
        className={`w-full overflow-hidden rounded-[2px] border px-3 pb-3 pt-2.5 text-left transition-colors hover:bg-cv-termRaised/60 active:bg-cv-termLine/40 motion-reduce:transition-none ${onToggleWatch ? "pr-12" : ""}`}
        style={{ borderColor: "rgba(245,158,11,0.65)", borderLeftWidth: 3, background: MT.panel, color: INK }}
        aria-label={en ? `Open this case file first: ${title}` : `먼저 볼 사건 파일 열기: ${title}`}
      >
      {photo ? (
        <MobileCardPhoto
          photo={photo}
          en={en}
          ratio="wide"
          className={`-ml-3 -mt-2.5 mb-2 ${onToggleWatch ? "-mr-12" : "-mr-3"}`}
        />
      ) : null}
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
        {showCategory && row.category ? <CategoryTag category={row.category} en={en} /> : null}
        {intel ? <IntelEscalationBadge assessment={intel} en={en} tone="terminal" /> : null}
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
      <span className="mt-1.5 block text-body font-bold leading-snug tracking-[-0.01em]">
        {title}
      </span>
      {row.summary ? (
        <span className="mt-1 block line-clamp-3 text-meta leading-relaxed" style={{ color: MT.text2 }}>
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
  /** 처음 열리는 갈래 — 전체·속보 뉴스·피격·전술 전보. 기본은 전체 */
  initialCategory?: MobileFeedCategory;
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
  initialCategory = "all",
}: MobileEventFeedProps) {
  const en = lang === "en";
  const [filter, setFilter] = useState<MobileFeedFilter>("all");
  /** 속보 갈래 — 전체 / 속보 뉴스 / 피격·전술 전보. 전보가 뉴스를 밀어내지 않게 따로 거른다 */
  const [category, setCategory] = useState<MobileFeedCategory>(initialCategory);
  const [now, setNow] = useState(() => Date.now());
  const watchApi = useWatchlist();
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const physical = useFlashPhysical(items);

  const rows = useMemo<MobileFeedRow[]>(() => {
    // 화면에 놓을 상한만큼만 센다 — 확인 상태 계산(독립 매체 대조)이 사건마다 기사 풀을 훑기 때문이다
    const newest = [...items].sort((a, b) => (Number.isFinite(b.at) ? b.at : 0) - (Number.isFinite(a.at) ? a.at : 0)).slice(0, MOBILE_FEED_LIMIT);
    const out: MobileFeedRow[] = [];
    for (const item of newest) {
      const verdict = flashVerdictFor(item, newsPool, undefined, physical);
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
  }, [items, newsPool, en, physical]);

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

  const catCounts = useMemo(() => mobileFeedCategoryCounts(rows), [rows]);
  const catRows = useMemo(() => filterMobileFeedByCategory(rows, category), [rows, category]);
  const counts = useMemo(() => mobileFeedCounts(catRows), [catRows]);
  const shown = useMemo(() => visibleMobileFeedRows(catRows, filter), [catRows, filter]);

  /**
   * 카드 사진 — 위쪽 카드부터 찾는다. 기사 풀을 훑는 탐색은 몇 번으로 제한하고
   * 아래쪽 카드는 원 게시물 사진만 붙는다(스크롤해 내려가도 첫 화면이 느려지지 않게).
   */
  const photoById = useMemo(() => {
    const head = shown.slice(0, PHOTO_SEARCHES + 6);
    const byId = new Map(items.map((item) => [item.id, item]));
    const picked = head
      .map((row) => byId.get(row.id))
      .filter((item): item is StackItem => Boolean(item));
    return mobileCardPhotos(picked, newsPool, PHOTO_SEARCHES);
  }, [shown, items, newsPool]);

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
  const empty =
    rows.length > 0 && catRows.length === 0 && category !== "all"
      ? category === "news"
        ? {
            title: en ? "No news flashes in the current pool" : "지금 받은 사건 가운데 뉴스가 없습니다",
            note: en
              ? "Strike and tactical dispatches are in the other tab."
              : "피격·전술 전보 탭에서 전보를 볼 수 있습니다.",
          }
        : {
            title: en ? "No strike or tactical dispatches right now" : "지금은 피격·전술 전보가 없습니다",
            note: en ? "News flashes are in the other tab." : "속보 뉴스 탭에서 뉴스를 볼 수 있습니다.",
          }
      : mobileFeedEmptyText(filter, en);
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
        className="shrink-0 rounded-[2px] border px-2.5 py-1.5 font-mono text-micro font-semibold transition-colors motion-reduce:transition-none"
        style={{
          borderColor: on ? "rgba(245,158,11,0.7)" : RULE,
          background: on ? MT.amberWash : "transparent",
          color: on ? MT.amber : MUTED,
        }}
      >
        {label}
        <span className="ml-1 tabular-nums opacity-80">{counts[id]}</span>
      </button>
    );
  };

  /** 갈래 칩 — 속보 뉴스와 피격·전술 전보를 간판처럼 가른다(확인 상태 칩보다 위에 선다) */
  const catChip = (id: MobileFeedCategory) => {
    const on = category === id;
    const meta = FLASH_CATEGORY_META[id];
    return (
      <button
        key={id}
        type="button"
        onClick={() => setCategory(id)}
        aria-pressed={on}
        title={en ? meta.hintEn : meta.hintKo}
        data-mobile-feed-cat-tab={id}
        data-mobile-feed-cat-count={catCounts[id]}
        className="shrink-0 whitespace-nowrap rounded-[2px] border px-2 py-1.5 font-mono text-micro font-semibold transition-colors motion-reduce:transition-none"
        style={{
          borderColor: on ? "rgba(245,158,11,0.7)" : RULE,
          background: on ? MT.amberWash : "transparent",
          color: on ? MT.amber : MUTED,
        }}
      >
        {en ? meta.tabEn : meta.tabKo}
        <span className="ml-1 tabular-nums opacity-80">{catCounts[id]}</span>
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
      data-feed-count={catCounts.all}
      data-feed-loading={showLoading ? "1" : undefined}
      data-feed-scroll={embedded ? "page" : "self"}
    >
      <header
        className="pointer-events-auto shrink-0 border-b px-3 pb-2 pt-2"
        style={{ borderColor: RULE, background: overMap ? "rgba(15,23,42,0.94)" : MT.panel }}
      >
        <div className="flex items-center gap-2">
          <p className="min-w-0 truncate font-mono text-micro font-semibold uppercase tracking-[0.12em]">
            {en ? "Event feed" : "사건 피드"}
            <span className="ml-1.5 font-normal tabular-nums" style={{ color: MUTED }}>
              {showLoading ? "…" : catCounts.all}
            </span>
          </p>
          <div
            role="group"
            aria-label={en ? "Switch between feed and map" : "피드와 지도 전환"}
            className={`ml-auto flex shrink-0 items-center rounded-[2px] border p-0.5 ${showPaneToggle ? "" : "hidden"}`}
            style={{ borderColor: INK, background: overMap ? PAPER : MT.bg }}
          >
            <button
              type="button"
              onClick={() => onPaneChange("feed")}
              aria-pressed={pane === "feed"}
              data-mobile-feed-toggle="feed"
              className="rounded-[2px] px-2.5 py-1 font-mono text-micro font-semibold"
              style={{ background: pane === "feed" ? MT.amber : "transparent", color: pane === "feed" ? MT.bg : INK }}
            >
              {mobileFeedPaneLabel("feed", surface, en)}
            </button>
            <button
              type="button"
              onClick={() => onPaneChange("map")}
              aria-pressed={pane === "map"}
              data-mobile-feed-toggle="map"
              className="rounded-[2px] px-2.5 py-1 font-mono text-micro font-semibold"
              style={{ background: pane === "map" ? MT.amber : "transparent", color: pane === "map" ? MT.bg : INK }}
            >
              {mapLabel}
            </button>
          </div>
        </div>

        {pane === "feed" ? (
          <>
            {/* 갈래 — 속보 뉴스와 피격·전술 전보. 전보가 뉴스를 밀어내지 않게 간판처럼 가른다 */}
            <div
              className="mt-2 flex gap-1 overflow-x-auto pb-0.5"
              role="group"
              aria-label={en ? "Flash categories" : "속보 분류"}
              data-mobile-feed-cats
            >
              {MOBILE_FEED_CATEGORIES.map(catChip)}
            </div>
            <div className="mt-1.5 flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label={en ? "Filter by evidence status" : "확인 상태로 거르기"}>
              {MOBILE_FEED_FILTERS.map((id) =>
                chip(
                  id,
                  id === "all" ? (en ? "All" : "전체") : flashVerdictLabel(id, en ? "en" : "ko"),
                ),
              )}
            </div>
          </>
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
            <div className="rounded-[2px] border border-dashed px-3 py-6" style={{ borderColor: RULE, background: MT.panel }}>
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
                  photo={photoById.get(shown[0].id) ?? null}
                  onOpen={onOpen}
                  watched={watchedFn(shown[0].id)}
                  onToggleWatch={toggleFn}
                  showCategory={category === "all"}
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
                      photo={photoById.get(row.id) ?? null}
                      onOpen={onOpen}
                      watched={watchedFn(row.id)}
                      onToggleWatch={toggleFn}
                      showCategory={category === "all"}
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
