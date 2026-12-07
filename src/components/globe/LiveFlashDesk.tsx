"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StackItem } from "@/lib/incidentStack/build";
import { isMajorConfirmedStrike } from "@/lib/liveuamap/majorStrike";
import { classifyRegionalPosture } from "@/lib/liveuamap/regionalPosture";
import type { NewsStreamItem } from "@/lib/news/types";
import type { AisVessel, CountryFeature, FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { TelegramAlert } from "@/lib/telegramAlerts";
import { useTr } from "@/hooks/useTr";
import type { FrontMap } from "@/lib/crossCheck/witnessFeeds";
import { NewDocView, NewDocsNavGroup, useNewOfficialDocs } from "@/components/globe/NewDocsDesk";
import { DiplomacyNavGroup, DiplomacyThreadView, useDiplomacyThreads } from "@/components/globe/DiplomacyThreads";
import { nearbyItems } from "@/lib/flashNeon";
import { findRelatedPhoto } from "@/lib/news/relatedPhoto";
import { fetchShipPhotos } from "@/lib/shipPhoto";
import { ParchmentDossier } from "@/components/globe/ParchmentDossier";
import { zc } from "@/lib/uiStack";

export type DeskCategory = "flash" | "ship" | "strike" | "posture" | "front" | "exercise" | "charge" | "closure";

export function deskCategory(item: StackItem, isShip: boolean): DeskCategory {
  if (isShip) return "ship";
  if (item.source === "rss" || item.source === "newfeeds") return "flash";
  const ev = item.liveua;
  if (ev && isMajorConfirmedStrike(ev)) return "strike";
  const posture = classifyRegionalPosture(
    ev ?? { title: item.title, body: item.detail ?? "", titleKo: "", bodyKo: "", tags: [], lat: item.lat, lng: item.lng },
  );
  if (posture?.kind === "exercise" || posture?.kind === "charge" || posture?.kind === "closure") return posture.kind;
  if (posture) return "posture";
  return "front";
}

export const DESK_CATEGORY_ORDER: readonly DeskCategory[] = ["strike", "flash", "ship", "charge", "exercise", "closure", "posture", "front"];

const CAT_LABEL: Record<DeskCategory, { ko: string; en: string; cls: string }> = {
  flash: { ko: "속보", en: "Flash", cls: "bg-red-500/30 text-red-100" },
  ship: { ko: "선박", en: "Ship", cls: "bg-orange-500/25 text-orange-100" },
  strike: { ko: "타격", en: "Strike", cls: "bg-rose-500/30 text-rose-100" },
  charge: { ko: "기소", en: "Charge", cls: "bg-violet-500/25 text-violet-100" },
  exercise: { ko: "훈련", en: "Exercise", cls: "bg-teal-500/25 text-teal-100" },
  closure: { ko: "폐쇄·항의", en: "Closure", cls: "bg-yellow-500/25 text-yellow-100" },
  posture: { ko: "정세", en: "Posture", cls: "bg-sky-500/25 text-sky-100" },
  front: { ko: "전선", en: "Front", cls: "bg-amber-500/25 text-amber-100" },
};

function ago(at: number, now: number, en: boolean): string {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return en ? "just now" : "방금";
  if (m < 60) return en ? `${m}m ago` : `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 48) return en ? `${h}h ago` : `${h}시간 전`;
  return en ? `${Math.round(h / 24)}d ago` : `${Math.round(h / 24)}일 전`;
}

function photosOf(item: StackItem): string[] {
  const ev = item.liveua;
  return ev?.imageUrls?.length ? ev.imageUrls : ev?.imageUrl ? [ev.imageUrl] : [];
}

type Props = {
  lang: LabelLanguage;
  /** 최신순으로 합친 전 사건 (선박 + 전선 + 정세) */
  items: StackItem[];
  shipIds: ReadonlySet<string>;
  selectedId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  onGoToLocation: (item: StackItem) => void;
  /** RSS 뉴스 풀 — 속보에 사진이 없을 때 같은 사건 기사의 사진을 레퍼런스와 함께 붙인다 */
  newsPool?: readonly NewsStreamItem[];
  /** 받아 둔 선박 위치. 선박 사건의 둘째 칸이 이걸로 맞음·어긋남을 찍는다. */
  vessels?: readonly AisVessel[] | null;
  fires?: readonly FirmsFire[] | null;
  /** 지구본이 이미 받아 둔 NAVAREA in-force 경보 — 사건 파일의 주변 신호 칸 */
  navarea?: readonly NavareaFeaturePoint[] | null;
  /** 뷰포트 국가 폴리곤 — 사건 좌표가 속한 나라를 찾는 데 쓴다 */
  countries?: readonly CountryFeature[] | null;
  aircraft?: readonly MilitaryAircraft[] | null;
  posts?: readonly TelegramAlert[] | null;
  front?: FrontMap;
  /** 위성 모드에서는 지구본이 보이도록 좁게 */
  narrow?: boolean;
  /** 폰: 위치로 가기·위성으로 보기 뒤에 창을 접어 지도를 보여 준다 */
  collapseOnAction?: boolean;
};

/**
 * 실시간 속보 데스크 — 왼쪽은 사건 목록(최신순·분류), 오른쪽은 그 사건의 **양피지 사건 파일**.
 *
 * 사건 파일(ParchmentDossier)이 제목·좌표·상태, 사진·영상, 대조표, 원문 보관함을 모두 들고 있다.
 * 이 파일은 목록·이전/다음·접기만 맡는다. 데스크톱에서는 오른쪽 패널(지구본은 왼쪽에 그대로),
 * 폰에서는 화면을 채우는 시트다.
 */
export function LiveFlashDesk({
  lang,
  items,
  shipIds,
  selectedId,
  onSelect,
  onClose,
  onGoToLocation,
  newsPool = [],
  vessels,
  fires,
  navarea,
  countries,
  aircraft,
  posts,
  front,
  narrow = false,
  collapseOnAction = false,
}: Props) {
  const en = lang === "en";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  // 카테고리별로 묶고(타격 → 선박 → 정세 → 전선), 각 묶음 안은 최신순. 이전/다음·방향키도 이 순서를 따른다.
  const { sorted, groups } = useMemo(() => {
    const byTime = [...items].sort((a, b) => b.at - a.at);
    const gs = DESK_CATEGORY_ORDER.map((cat) => ({
      cat,
      items: byTime.filter((i) => deskCategory(i, shipIds.has(i.id)) === cat),
    })).filter((g) => g.items.length > 0);
    return { sorted: gs.flatMap((g) => g.items), groups: gs };
  }, [items, shipIds]);
  // 창을 연 시점에 이미 있던 건은 NEW가 아니다
  const baseline = useRef<Set<string> | null>(null);
  if (baseline.current === null) baseline.current = new Set(items.map((i) => i.id));
  const idx = Math.max(0, sorted.findIndex((i) => i.id === selectedId));
  const item = sorted[idx];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown" && sorted[idx + 1]) onSelect(sorted[idx + 1]!.id);
      if (e.key === "ArrowUp" && sorted[idx - 1]) onSelect(sorted[idx - 1]!.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [idx, sorted, onClose, onSelect]);

  const [minimized, setMinimized] = useState(false);
  const [shipPhotos, setShipPhotos] = useState<string[]>([]);
  const own = item ? photosOf(item) : [];
  useEffect(() => {
    setShipPhotos([]);
    if (!item || own.length > 0) return;
    const name = item.vesselName?.trim();
    if (!name) return;
    const ac = new AbortController();
    void fetchShipPhotos(name, ac.signal).then((p) => {
      if (!ac.signal.aborted) setShipPhotos(p.map((x) => x.url));
    });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  const related = useMemo(
    () =>
      item && own.length === 0
        ? findRelatedPhoto(
            { text: `${item.title} ${item.liveua?.title ?? ""} ${item.liveua?.body ?? ""} ${item.detail ?? ""}`, at: item.at },
            newsPool,
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item?.id, own.length, newsPool],
  );

  // 외교·협상 가닥: 왼쪽 목록에서 고르면 오른쪽에 사건 파일 대신 시간순 양측 성명을 보여 준다.
  const diplomacyThreads = useDiplomacyThreads();
  const [threadId, setThreadId] = useState<string | null>(null);
  // 신규 공식 문서: 왼쪽 목록에서 고르면 오른쪽에 사건 파일 대신 문서(제목·요약·원문)를 보여 준다.
  const newDocs = useNewOfficialDocs();
  const [docId, setDocId] = useState<string | null>(null);
  useEffect(() => {
    setThreadId(null);
    setDocId(null);
  }, [item?.id]);
  const openThread = diplomacyThreads.find((t) => t.id === threadId) ?? null;
  const openDoc = newDocs.find((d) => d.id === docId) ?? null;
  const selectThread = (id: string) => {
    setDocId(null);
    setThreadId(id);
  };
  const selectDoc = (id: string) => {
    setThreadId(null);
    setDocId(id);
  };

  const tr = useTr(
    [
      ...sorted.map((i) => i.title),
      item?.liveua?.titleKo?.trim() || item?.liveua?.title || "",
    ],
    lang,
  );

  if (!item) return null;

  const cat = deskCategory(item, shipIds.has(item.id));
  const photos = own.length > 0 ? own : related ? [related.imageUrl] : shipPhotos;
  // 원 보도의 사진이 아닌 것은 사진 위에 직접 적는다. 캡션만으로는 현장 사진으로 읽히기 쉽다.
  const photoWarning =
    own.length === 0 && photos.length > 0
      ? related
        ? en
          ? "Article image · not verified as on-site"
          : "기사 참고 사진 · 현장 직접 확인 아님"
        : en
          ? "Reference photo of the vessel · not from the incident"
          : "선박 참고 사진 · 사건 현장 아님"
      : null;
  // 사진 출처·시각은 그 사진을 실제로 실은 곳을 적는다(원 게시물이 아니므로 사건 시각을 쓰지 않는다).
  const photoCredit = own.length === 0 && related ? related.outlet : null;
  const photoAt = own.length === 0 && related ? related.articleAt : null;
  // 기사 사진은 원 주소를 그대로 참조하는 링크 미리보기로만 보여 준다(다시 올리지 않는다).
  const photoKind: "original" | "article" | "vessel" = own.length > 0 ? "original" : related ? "article" : "vessel";
  const photoArticleUrl = own.length === 0 && related ? related.articleUrl : null;
  const nearby = nearbyItems(item, sorted, now);

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className={`pointer-events-auto fixed inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-md border border-[#6b4a22]/60 bg-[#f3e6c8] px-3 py-2 text-left text-micro font-semibold text-[#2a1c0a] shadow-2xl sm:left-auto sm:right-3 sm:w-80 ${zc("alert")}`}
        aria-label={en ? "Open case file" : "사건 파일 열기"}
      >
        <span className="min-w-0 truncate">
          <span className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-rose-600" aria-hidden />
          {tr(item.title)}
        </span>
        <span aria-hidden>▴</span>
      </button>
    );
  }

  return (
    <aside
      className={`flash-desk-enter pointer-events-auto fixed inset-x-0 bottom-0 top-12 flex flex-col overflow-hidden rounded-t-lg border border-[#6b4a22]/55 bg-[#F5EFE4] text-[#141310] shadow-2xl sm:inset-x-auto sm:bottom-2 sm:right-3 sm:top-16 sm:rounded-md sm:flex-row ${narrow ? "sm:w-[min(44rem,72vw)]" : "sm:w-[min(52rem,calc(100vw-1.5rem))]"} ${zc("alert")}`}
      aria-label={en ? "Live flash desk" : "실시간 속보 데스크"}
      data-live-flash-desk
    >
      <nav
        className="flex max-h-28 shrink-0 gap-1 overflow-auto border-b border-[#6b4a22]/30 bg-[#E9DFCC] p-1.5 sm:max-h-none sm:w-56 sm:flex-col sm:border-b-0 sm:border-r"
        aria-label={en ? "Latest flashes" : "최신 속보 목록"}
      >
        <p className="hidden items-center gap-1.5 px-1 pb-1 text-micro font-semibold sm:flex">
          <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" aria-hidden />
          {en ? "LIVE · by category" : "실시간 · 분류별"}
          <span className="ml-auto tabular-nums text-[#5c4020]/75">{sorted.length}</span>
        </p>
        {groups.map((g) => (
          <div key={g.cat} className="flex shrink-0 gap-1 sm:flex-col">
            <p className="flex shrink-0 items-center gap-1 px-1 pt-1 text-micro font-semibold sm:sticky sm:top-0 sm:z-10 sm:bg-[#E9DFCC]">
              <span className={`rounded-sm px-1 ${CAT_LABEL[g.cat].cls} bg-[#2a1c0a]`}>
                {en ? CAT_LABEL[g.cat].en : CAT_LABEL[g.cat].ko}
              </span>
              <span className="tabular-nums text-[#5c4020]/75">{g.items.length}</span>
            </p>
            {g.items.map((it) => {
              const c = g.cat;
              const thumb = photosOf(it)[0];
              const isNew = !baseline.current!.has(it.id);
              const on = it.id === item.id;
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => onSelect(it.id)}
                  aria-current={on}
                  className={`flex w-44 shrink-0 gap-1.5 rounded-sm border p-1 text-left sm:w-full ${
                    on ? "border-[#6b4a22] bg-[#F7F2E7]" : "border-transparent hover:bg-[#F1EADA]"
                  }`}
                >
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumb} alt="" className="h-12 w-12 shrink-0 rounded-sm object-cover" />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-sm bg-[#DCD2C0] text-micro text-[#5c4020]/60">
                      {en ? "no photo" : "사진 없음"}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-micro">
                      <span className={`rounded-sm px-1 ${CAT_LABEL[c].cls} bg-[#2a1c0a]`}>
                        {en ? CAT_LABEL[c].en : CAT_LABEL[c].ko}
                      </span>
                      {isNew ? <span className="rounded-sm bg-rose-600 px-1 text-white">NEW</span> : null}
                      <span className="ml-auto tabular-nums text-[#5c4020]/75">{ago(it.at, now, en)}</span>
                    </span>
                    <span className="line-clamp-2 text-micro font-medium leading-snug">{tr(it.title)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        ))}
        <NewDocsNavGroup docs={newDocs} en={en} selectedId={openDoc?.id ?? null} onSelect={selectDoc} />
        <DiplomacyNavGroup threads={diplomacyThreads} en={en} selectedId={openThread?.id ?? null} onSelect={selectThread} />
      </nav>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {openThread ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <DiplomacyThreadView thread={openThread} en={en} onBack={() => setThreadId(null)} />
          </div>
        ) : openDoc ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <NewDocView doc={openDoc} en={en} newsPool={newsPool} onBack={() => setDocId(null)} />
          </div>
        ) : (
          <ParchmentDossier
            key={item.id}
            en={en}
            item={item}
            place={cat}
            newsPool={newsPool}
            photos={photos}
            photoWarning={photoWarning}
            photoCredit={photoCredit}
            photoAt={photoAt}
            photoKind={photos.length > 0 ? photoKind : "original"}
            photoArticleUrl={photoArticleUrl}
            vessels={vessels}
            fires={fires}
            navarea={navarea}
            countries={countries}
            aircraft={aircraft}
            posts={posts}
            front={front}
            nearby={nearby}
            onSelect={onSelect}
            onClose={onClose}
            onMinimize={() => setMinimized(true)}
            onGoToLocation={() => {
              onGoToLocation(item);
              if (collapseOnAction) setMinimized(true);
            }}
            nav={{
              index: idx,
              total: sorted.length,
              onPrev: () => {
                if (sorted[idx - 1]) onSelect(sorted[idx - 1]!.id);
              },
              onNext: () => {
                if (sorted[idx + 1]) onSelect(sorted[idx + 1]!.id);
              },
            }}
          />
        )}
      </div>
    </aside>
  );
}
