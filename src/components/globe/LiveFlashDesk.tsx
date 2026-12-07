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
import { useDialog } from "@/hooks/useDialog";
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

/** 이 시간 안에 들어온 속보에 NEW 표시를 단다 (지나면 저절로 사라진다) */
const NEW_WINDOW_MS = 30 * 60_000;
/** 수신함에 카드가 쌓일 때 위쪽 카드부터 차례로 내려앉는 간격 */
const ARRIVE_STAGGER_MS = 70;
const ARRIVE_STAGGER_MAX = 6;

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
  /** 고른 사건 — 없으면 수신함 목록만 보여 준다 */
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** 수신함까지 닫는다 */
  onClose: () => void;
  /** 사건 파일에서 수신함으로 돌아간다(선택만 풀고 목록은 남긴다) */
  onBackToInbox: () => void;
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
 * 실시간 속보 데스크.
 *
 * 두 상태로 나뉜다.
 *  - 수신함(사건 미선택): 지구본 오른쪽에 게임 수신함처럼 사건 카드가 위에서 아래로 쌓이는 목록.
 *  - 브리핑(사건 선택): 화면을 가득 채우는 양피지 사건 파일 — 사진·영상, 사건 위치 미니맵,
 *    위성 전/후, 쟁점별 검증표, 주변 신호, 전파 타임라인, 원문 보관함이 넓은 2단으로 펼쳐진다.
 *
 * 사건 파일의 「목록으로」나 닫기(Escape)를 누르면 다시 수신함+지구본으로 돌아온다.
 */
export function LiveFlashDesk({
  lang,
  items,
  shipIds,
  selectedId,
  onSelect,
  onClose,
  onBackToInbox,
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

  // 카테고리별로 묶고(타격 → 선박 → 정세 → 전선), 각 묶음 안은 최신순. 이전/다음·방향키도 이 순서뿐 아니라
  // 수신함 카드 순서도 이 순서를 따른다.
  const { sorted, groups } = useMemo(() => {
    const byTime = [...items].sort((a, b) => b.at - a.at);
    const gs = DESK_CATEGORY_ORDER.map((cat) => ({
      cat,
      items: byTime.filter((i) => deskCategory(i, shipIds.has(i.id)) === cat),
    })).filter((g) => g.items.length > 0);
    return { sorted: gs.flatMap((g) => g.items), groups: gs };
  }, [items, shipIds]);

  const idx = selectedId == null ? -1 : sorted.findIndex((i) => i.id === selectedId);
  const item = idx >= 0 ? sorted[idx] : undefined;

  /**
   * 새 카드가 들어온 순간을 잡아 도착 모션을 건다.
   * 처음 열 때는 목록 위쪽 카드들이 차례로, 그 뒤에는 새로 들어온 id만 위에서 미끄러져 내려온다.
   * (id별로 한 번만 붙으므로 다시 정렬돼도 애니메이션이 되풀이되지 않는다)
   */
  const [arriveDelay, setArriveDelay] = useState<ReadonlyMap<string, number>>(() => new Map());
  const knownIdsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = sorted.map((i) => i.id);
    const prev = knownIdsRef.current;
    knownIdsRef.current = new Set(ids);
    if (prev === null) {
      const first = new Map<string, number>();
      sorted.slice(0, ARRIVE_STAGGER_MAX).forEach((it, i) => first.set(it.id, i * ARRIVE_STAGGER_MS));
      setArriveDelay(first);
      return;
    }
    const added = ids.filter((id) => !prev.has(id));
    if (added.length === 0) return;
    setArriveDelay((cur) => {
      const next = new Map(cur);
      added.forEach((id, i) => next.set(id, Math.min(i, ARRIVE_STAGGER_MAX - 1) * ARRIVE_STAGGER_MS));
      return next;
    });
  }, [sorted]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (item) onBackToInbox();
        else onClose();
        return;
      }
      if (item && e.key === "ArrowDown" && sorted[idx + 1]) onSelect(sorted[idx + 1]!.id);
      if (item && e.key === "ArrowUp" && sorted[idx - 1]) onSelect(sorted[idx - 1]!.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [idx, item, sorted, onBackToInbox, onClose, onSelect]);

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

  // 외교·협상 가닥: 목록에서 고르면 오른쪽에 사건 파일 대신 시간순 양측 성명을 보여 준다.
  const diplomacyThreads = useDiplomacyThreads();
  const [threadId, setThreadId] = useState<string | null>(null);
  // 신규 공식 문서: 목록에서 고르면 사건 파일 대신 문서(제목·요약·원문)를 보여 준다.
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

  const newCount = useMemo(() => sorted.filter((i) => now - i.at <= NEW_WINDOW_MS).length, [sorted, now]);

  /** 브리핑은 화면을 덮는 모달 — 열리면 초점을 안으로 가두고, 닫히면 원래 자리로 돌려준다 */
  const briefingRef = useDialog<HTMLDivElement>({ open: Boolean(item), onClose: onBackToInbox });

  /** 사건 파일 — 고른 사건이 있을 때만 만든다 */
  const dossier = item
    ? (() => {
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
        if (openThread) {
          return (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <DiplomacyThreadView thread={openThread} en={en} onBack={() => setThreadId(null)} />
            </div>
          );
        }
        if (openDoc) {
          return (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <NewDocView doc={openDoc} en={en} newsPool={newsPool} onBack={() => setDocId(null)} />
            </div>
          );
        }
        return (
          <ParchmentDossier
            key={item.id}
            wide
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
            onBack={onBackToInbox}
            onClose={onBackToInbox}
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
        );
      })()
    : null;

  if (minimized && item) {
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
    <>
      {/* 수신함 — 지구본 오른쪽에 붙는 사건 목록. 카드는 새 소식부터 위에서 쌓인다. */}
      <aside
        className={`flash-desk-enter pointer-events-auto fixed inset-x-0 bottom-0 top-12 flex flex-col overflow-hidden rounded-t-lg border border-[#6b4a22]/55 bg-[#F5EFE4] text-[#141310] shadow-2xl sm:inset-x-auto sm:bottom-2 sm:right-3 sm:top-16 sm:rounded-md ${narrow ? "sm:w-[19rem]" : "sm:w-[22rem]"} ${item ? "invisible" : ""} ${zc("alert")}`}
        aria-hidden={item ? true : undefined}
        aria-label={en ? "Live flash desk" : "실시간 속보 데스크"}
        data-live-flash-desk
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-[#6b4a22]/30 bg-[#E9DFCC] px-3 py-2">
          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-600" aria-hidden />
          <p className="text-meta font-bold leading-none">{en ? "Live flashes" : "실시간 속보"}</p>
          <span className="rounded-sm bg-[#2a1c0a] px-1.5 py-0.5 text-micro font-semibold tabular-nums text-[#F1E8D6]">
            {sorted.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? "Close the desk" : "속보 데스크 닫기"}
            className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-[#6b4a22]/40 text-caption leading-none hover:bg-[#DCD2C0]"
          >
            ×
          </button>
        </header>

        {/* 처음 온 사람이 카드를 누르면 무엇이 열리는지 한 줄로 알려 준다 */}
        <p className="flex shrink-0 items-start gap-1.5 border-b border-[#6b4a22]/25 bg-[#F3EAD8] px-3 py-1.5 text-micro leading-snug text-[#4A3A22]">
          <span aria-hidden className="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#8A7A5C]" />
          <span className="min-w-0 flex-1">
            {en ? "Click any event to open its primary-source dossier" : "사건을 누르면 1차 근거 검증표가 열립니다"}
          </span>
          {newCount > 0 ? (
            <span className="shrink-0 rounded-full bg-rose-600 px-1.5 py-0.5 text-micro font-bold tabular-nums text-white">
              {en ? `NEW ${newCount}` : `새 속보 ${newCount}`}
            </span>
          ) : null}
        </p>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 pt-1" aria-label={en ? "Latest flashes" : "최신 속보 목록"}>
          {groups.map((g) => (
            <div key={g.cat} className="mt-2 first:mt-0">
              <p className="sticky top-0 z-10 flex items-center gap-1.5 bg-[#EFE5D2] px-1 py-1 text-micro font-semibold">
                <span className={`rounded-sm px-1 ${CAT_LABEL[g.cat].cls}`} style={{ background: "#2a1c0a" }}>
                  {en ? CAT_LABEL[g.cat].en : CAT_LABEL[g.cat].ko}
                </span>
                <span className="tabular-nums text-[#5c4020]/75">{g.items.length}</span>
              </p>
              <div className="mt-1 space-y-1.5">
                {g.items.map((it) => {
                  const c = g.cat;
                  const thumb = photosOf(it)[0];
                  const fresh = now - it.at <= NEW_WINDOW_MS;
                  const delay = arriveDelay.get(it.id);
                  const on = it.id === item?.id;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => onSelect(it.id)}
                      aria-current={on}
                      data-flash-card
                      className={`relative flex w-full gap-2.5 rounded-sm border p-2 text-left transition-colors ${
                        delay != null ? "flash-card-arrive" : ""
                      } ${
                        on
                          ? "border-[#6b4a22] bg-[#FCF7EC] shadow-[inset_3px_0_0_#6b4a22]"
                          : fresh
                            ? "border-rose-400/70 bg-[#FBF6EA] hover:border-[#8a6a3f] hover:bg-[#F7EFDD]"
                            : "border-[#C9BCA4] bg-[#FBF6EA] hover:border-[#8a6a3f] hover:bg-[#F7EFDD]"
                      }`}
                      style={delay != null ? { animationDelay: `${delay}ms` } : undefined}
                    >
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumb}
                          alt=""
                          className="h-14 w-14 shrink-0 rounded-sm border object-cover"
                          style={{ borderColor: "#C9BCA4", background: "#DCD2C0" }}
                        />
                      ) : (
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-sm border border-[#C9BCA4] bg-[#DCD2C0] px-1 text-center text-micro leading-tight text-[#5c4020]/70">
                          {en ? "No photo" : "사진 없음"}
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1 text-micro">
                          <span className={`rounded-sm px-1 ${CAT_LABEL[c].cls}`} style={{ background: "#2a1c0a" }}>
                            {en ? CAT_LABEL[c].en : CAT_LABEL[c].ko}
                          </span>
                          {fresh ? (
                            <span className="rounded-sm bg-rose-600 px-1 text-micro font-bold leading-tight text-white">
                              NEW
                            </span>
                          ) : null}
                          <span className="ml-auto shrink-0 tabular-nums text-[#5c4020]/80">{ago(it.at, now, en)}</span>
                        </span>
                        <span className="mt-1 line-clamp-2 block text-caption font-semibold leading-snug text-[#141310]">
                          {tr(it.title)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <NewDocsNavGroup docs={newDocs} en={en} selectedId={openDoc?.id ?? null} onSelect={selectDoc} />
          <DiplomacyNavGroup threads={diplomacyThreads} en={en} selectedId={openThread?.id ?? null} onSelect={selectThread} />
        </div>
      </aside>

      {/* 브리핑 — 사건을 누르면 화면을 가득 채우는 양피지 사건 파일 */}
      {item ? (
        <div
          ref={briefingRef}
          tabIndex={-1}
          className={`pointer-events-auto fixed inset-0 flex items-stretch bg-[#0b0a08]/60 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] outline-none sm:p-3 ${zc("alert")}`}
          role="dialog"
          aria-modal="true"
          aria-label={en ? "Event briefing" : "사건 브리핑"}
          data-desk-briefing
        >
          <div className="mx-auto flex h-full min-h-0 w-full max-w-[96rem] flex-col overflow-hidden border border-[#6b4a22]/60 bg-[#F5EFE4] shadow-2xl sm:rounded-md">
            {dossier}
          </div>
        </div>
      ) : null}
    </>
  );
}
