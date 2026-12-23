"use client";

import { withTranslationHeldMark } from "@/lib/newfeedsI18n";
import { useEffect, useMemo, useState } from "react";
import { IncidentMiniMap } from "@/components/globe/IncidentMiniMap";
import { deskCategory, type DeskCategory } from "@/components/globe/LiveFlashDesk";
import { useLocalizedTextMap } from "@/hooks/useLocalizedTextMap";
import { useTr } from "@/hooks/useTr";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { hasStackLocation, stackSourceName, type StackItem } from "@/lib/incidentStack/build";
import { isMajorConfirmedStrike } from "@/lib/liveuamap/majorStrike";
import { classifyRegionalPosture } from "@/lib/liveuamap/regionalPosture";
import { splitLiveuaTitleBody } from "@/lib/liveuamap/peelTitleUrls";
import { stripRawUrls } from "@/lib/parchmentText";
import { ParchmentSourceButton } from "@/components/ParchmentSourceButton";
import { findRelatedPhoto } from "@/lib/news/relatedPhoto";
import { newsAboutVessel, type NewsRef } from "@/lib/news/vesselNews";
import { capexContextFor } from "@/lib/capexContext";
import { CapexContextRow } from "@/components/CapexContextRow";
import type { NewsStreamItem } from "@/lib/news/types";
import { fetchShipPhotos } from "@/lib/shipPhoto";
import { formatBaselineMultiple } from "@/lib/signalBaseline";
import { physicalMovesFromItems } from "@/lib/liveDesk/signalBoard";
import {
  selectTraderTriggers,
  traderTriggerKindLabel,
  traderTriggerStateLabel,
} from "@/lib/traderGeopoliticalTriggers";
import {
  ALLIANCE_GREYZONE_BADGE,
  ALLIANCE_GREYZONE_PHASE_LABEL,
  pickAllianceGreyzoneSignals,
} from "@/lib/allianceGreyzoneSignals";

const CAT: Record<DeskCategory, { ko: string; en: string; cls: string }> = {
  flash: { ko: "속보", en: "Flash", cls: "bg-red-500/30 text-red-100" },
  ship: { ko: "선박", en: "Ship", cls: "bg-orange-500/25 text-orange-100" },
  strike: { ko: "타격", en: "Strike", cls: "bg-rose-500/30 text-rose-100" },
  charge: { ko: "기소", en: "Charge", cls: "bg-violet-500/25 text-violet-100" },
  exercise: { ko: "훈련", en: "Exercise", cls: "bg-teal-500/25 text-teal-100" },
  closure: { ko: "폐쇄·항의", en: "Closure", cls: "bg-yellow-500/25 text-yellow-100" },
  posture: { ko: "정세", en: "Posture", cls: "bg-sky-500/25 text-sky-100" },
  front: { ko: "전선", en: "Front", cls: "bg-amber-500/25 text-amber-100" },
};
type Filter = "all" | DeskCategory;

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
  items: StackItem[];
  shipIds: ReadonlySet<string>;
  newsPool: readonly NewsStreamItem[];
  newsRefs: readonly NewsRef[];
};

/** 폰 첫 화면 — 실시간 속보 피드(최신순·사진·분류) + 사건 상세(근거·관련 기사·2D 위치 지도). 3D 지구본은 쓰지 않는다. */
export function MobileLiveFeed({ lang, items, shipIds, newsPool, newsRefs }: Props) {
  const en = lang === "en";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const sorted = useMemo(() => [...items].sort((a, b) => b.at - a.at), [items]);
  /** 물리 이상치(평시 대비 배수) · 선행 트리거 · 회색지대/동맹 조항 — 기사 피드보다 먼저 스캔한다 */
  const physical = useMemo(() => physicalMovesFromItems(sorted, 3), [sorted]);
  const triggers = useMemo(() => selectTraderTriggers(newsPool, { now, limit: 3 }), [newsPool, now]);
  const greyzone = useMemo(() => pickAllianceGreyzoneSignals(newsPool, 2), [newsPool]);
  const signalIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of physical) set.add(p.id);
    for (const t of triggers) set.add(t.item.id);
    for (const g of greyzone) set.add(g.id);
    return set;
  }, [physical, triggers, greyzone]);
  const rows = useMemo(
    () =>
      sorted
        .map((it) => ({ it, cat: deskCategory(it, shipIds.has(it.id)) }))
        // 시그널 카드가 있으면 피드 맨 위로 — 기사 제목에 묻히지 않게
        .sort((a, b) => Number(signalIds.has(b.it.id)) - Number(signalIds.has(a.it.id)) || b.it.at - a.it.at),
    [sorted, shipIds, signalIds],
  );
  const shown = filter === "all" ? rows : rows.filter((r) => r.cat === filter);
  const tr = useTr(shown.map((r) => r.it.title), lang);
  const open = openId ? rows.find((r) => r.it.id === openId) : null;

  if (open) {
    return (
      <FeedDetail
        lang={lang}
        item={open.it}
        cat={open.cat}
        all={sorted}
        newsPool={newsPool}
        newsRefs={newsRefs}
        now={now}
        onBack={() => setOpenId(null)}
      />
    );
  }

  const chip = (id: Filter, label: string) => (
    <button
      key={id}
      type="button"
      onClick={() => setFilter(id)}
      aria-pressed={filter === id}
      className={`shrink-0 rounded-full border px-3 py-1 text-meta ${
        filter === id ? "border-sky-300/60 bg-sky-500/20 text-sky-50" : "border-white/15 text-slate-300"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="mt-3 space-y-2.5">
      {/* 핵심 시그널 스캔 — 배수·선행 트리거·동맹 조항 신호를 기사 피드보다 먼저 */}
      {physical.length > 0 || triggers.length > 0 || greyzone.length > 0 ? (
        <section
          aria-label={en ? "Signal scan" : "시그널 스캔"}
          data-mobile-feed-signal-scan
          className="space-y-1 rounded-xl border border-amber-300/25 bg-amber-400/[0.06] px-2.5 py-2"
        >
          <p className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-amber-200/90">
            {en ? "Signal scan · flashes before the feed" : "시그널 스캔 · 기사 피드보다 먼저"}
          </p>
          {physical.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => setOpenId(row.id)}
              className="flex w-full items-baseline gap-1.5 text-left"
              data-mobile-feed-signal="physical"
            >
              <span className="shrink-0 rounded-sm bg-rose-500/25 px-1 font-mono text-micro font-bold tabular-nums text-rose-100">
                {formatBaselineMultiple(row.multiple)}
              </span>
              <span className="min-w-0 flex-1 truncate text-micro text-slate-100">{row.title}</span>
              <span aria-hidden className="text-micro text-amber-200">
                →
              </span>
            </button>
          ))}
          {triggers.map((t) => (
            <button
              key={t.item.id}
              type="button"
              onClick={() => setOpenId(t.item.id)}
              className="flex w-full items-baseline gap-1.5 text-left"
              data-mobile-feed-signal="trigger"
              data-mobile-feed-trigger-kind={t.kind}
            >
              <span className="shrink-0 rounded-sm border border-amber-300/40 px-1 font-mono text-micro font-bold text-amber-100">
                {en ? "TRIGGER" : "트리거"} · {traderTriggerKindLabel(t.kind, en ? "en" : "ko")}
              </span>
              <span className="shrink-0 font-mono text-micro text-amber-200/80">
                {traderTriggerStateLabel(t.state, en ? "en" : "ko")}
              </span>
              <span className="min-w-0 flex-1 truncate text-micro text-slate-100">
                {t.item.titleKo?.trim() || withTranslationHeldMark(t.item.title, en ? "en" : "ko", t.item.translationHeld)}
              </span>
            </button>
          ))}
          {greyzone.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setOpenId(g.id)}
              className="flex w-full items-baseline gap-1.5 text-left"
              data-mobile-feed-signal="greyzone"
              data-mobile-feed-greyzone-kind={g.signal.kind}
            >
              <span className="shrink-0 rounded-sm border border-cyan-300/40 px-1 font-mono text-micro font-bold text-cyan-100">
                {en ? ALLIANCE_GREYZONE_PHASE_LABEL[g.signal.phase].en : ALLIANCE_GREYZONE_PHASE_LABEL[g.signal.phase].ko}
              </span>
              <span className="shrink-0 font-mono text-micro text-slate-400">
                {en ? ALLIANCE_GREYZONE_BADGE[g.signal.kind].en : ALLIANCE_GREYZONE_BADGE[g.signal.kind].ko}
              </span>
              <span className="min-w-0 flex-1 truncate text-micro text-slate-100">
                {en ? g.titleEn : g.titleKo}
              </span>
            </button>
          ))}
        </section>
      ) : null}
      <div className="flex items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2">
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-400" aria-hidden />
        <p className="text-[12.5px] text-slate-200">
          <span className="font-semibold text-rose-100">{en ? "LIVE" : "실시간 속보"}</span>
          {" · "}
          {en ? `${rows.length} incidents, newest first` : `${rows.length}건 · 최신순`}
        </p>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {chip("all", en ? "All" : "전체")}
        {(Object.keys(CAT) as DeskCategory[]).map((c) => chip(c, en ? CAT[c].en : CAT[c].ko))}
      </div>
      {shown.length === 0 ? (
        <p className="py-8 text-center text-meta text-slate-500">{en ? "No incidents yet." : "아직 속보가 없습니다."}</p>
      ) : (
        <ul className="space-y-2">
          {shown.map(({ it, cat }) => {
            const thumb = photosOf(it)[0];
            return (
              <li key={it.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(it.id)}
                  className="flex w-full gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-left active:bg-white/[0.08]"
                >
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumb} alt="" className="h-16 w-20 shrink-0 rounded-md object-cover" loading="lazy" />
                  ) : (
                    <span className="flex h-16 w-20 shrink-0 items-center justify-center rounded-md bg-white/[0.06] text-micro text-slate-500">
                      {en ? "no photo" : "사진 없음"}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-micro">
                      <span className={`rounded px-1.5 py-0.5 ${CAT[cat].cls}`}>{en ? CAT[cat].en : CAT[cat].ko}</span>
                      <span className="tabular-nums text-slate-400">{ago(it.at, now, en)}</span>
                      <span className="truncate text-slate-500">{it.place}</span>
                    </span>
                    <span className="mt-1 line-clamp-3 block text-caption font-medium leading-snug text-slate-100">
                      {tr(it.title)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function FeedDetail({
  lang,
  item,
  cat,
  all,
  newsPool,
  newsRefs,
  now,
  onBack,
}: {
  lang: LabelLanguage;
  item: StackItem;
  cat: DeskCategory;
  all: StackItem[];
  newsPool: readonly NewsStreamItem[];
  newsRefs: readonly NewsRef[];
  now: number;
  onBack: () => void;
}) {
  const en = lang === "en";
  const ev = item.liveua;
  const own = photosOf(item);
  const [shipPhotos, setShipPhotos] = useState<string[]>([]);
  const [photoIdx, setPhotoIdx] = useState(0);
  useEffect(() => {
    setShipPhotos([]);
    setPhotoIdx(0);
    const name = item.vesselName?.trim();
    if (own.length > 0 || !name) return;
    const ac = new AbortController();
    void fetchShipPhotos(name, ac.signal).then((p) => {
      if (!ac.signal.aborted) setShipPhotos(p.map((x) => x.url));
    });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  const related = useMemo(
    () =>
      own.length === 0
        ? findRelatedPhoto(
            { text: `${item.title} ${ev?.title ?? ""} ${ev?.body ?? ""} ${item.detail ?? ""}`, at: item.at },
            newsPool,
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, own.length, newsPool],
  );
  const photos = own.length > 0 ? own : related ? [related.imageUrl] : shipPhotos;

  const peeled = ev
    ? splitLiveuaTitleBody(
        en ? ev.title : ev.titleKo?.trim() || ev.title,
        en ? ev.body : ev.bodyKo?.trim() || ev.body,
        ev.sourceUrl,
      )
    : null;
  const strike = ev ? isMajorConfirmedStrike(ev) : null;
  const posture = ev ? classifyRegionalPosture(ev) : null;
  const basis = strike
    ? strike.facilityName
      ? [en ? strike.facilityName.en : strike.facilityName.ko]
      : strike.evidence
    : (posture?.evidence ?? []);
  const detailMap = useLocalizedTextMap(
    !ev && item.detail ? [{ key: item.id, text: item.detail }] : [],
    en ? "en" : "ko",
  );
  const rawBody = peeled ? peeled.body : (detailMap.get(item.id) ?? item.detail ?? "").trim();
  const news = useMemo(
    () => newsAboutVessel([item.vesselName], newsRefs),
    [item.vesselName, newsRefs],
  );
  const tr = useTr([item.title, peeled?.title, rawBody, related?.articleTitle, ...basis, ...news.map((n) => n.title)], lang);
  const title = stripRawUrls(tr(peeled ? peeled.title : item.title));
  const body = stripRawUrls(tr(rawBody));
  const sourceHref = item.url || ev?.sourceUrl || peeled?.sourceUrl || null;
  const shown = photos[Math.min(photoIdx, Math.max(0, photos.length - 1))];
  const kindLabel = en ? CAT[cat].en : CAT[cat].ko;
  /** 국책·전략 투자 속보면 동일 산업군 참고 상장사·대표 거점을 붙인다(투자 권유 아님) */
  const capexCtx = useMemo(
    () =>
      capexContextFor(item.title || item.titleEn || "", body || item.detail || null) ??
      (item.titleEn && item.titleEn !== item.title
        ? capexContextFor(item.titleEn, body || item.detail || null)
        : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, item.title, item.titleEn, body, item.detail],
  );

  return (
    <div className="mt-3 space-y-3 pb-4">
      <button
        type="button"
        onClick={onBack}
        className="tap-target rounded-lg border border-white/15 px-3 py-1.5 text-meta text-slate-200"
      >
        ← {en ? "Back to feed" : "속보 목록"}
      </button>
      <p className="flex items-center gap-2 text-micro">
        <span className={`rounded px-1.5 py-0.5 ${CAT[cat].cls}`}>{kindLabel}</span>
        <span className="tabular-nums text-slate-400">{ago(item.at, now, en)}</span>
        <span className="text-slate-500">{item.place}</span>
      </p>

      {ev?.videoUrl ? (
        <video
          className="aspect-video w-full rounded-lg bg-black object-contain"
          src={ev.videoUrl}
          poster={photos[0]}
          controls
          muted
          playsInline
          preload="metadata"
        />
      ) : shown ? (
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown} alt="" className="max-h-64 w-full rounded-lg bg-black object-contain" />
          {photos.length > 1 ? (
            <div className="mt-1 flex gap-1 overflow-x-auto">
              {photos.map((src, i) => (
                <button key={src} type="button" onClick={() => setPhotoIdx(i)} aria-label={`${i + 1}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt=""
                    className={`h-12 w-16 rounded object-cover ${i === photoIdx ? "ring-2 ring-sky-300" : "opacity-60"}`}
                  />
                </button>
              ))}
            </div>
          ) : null}
          <p className="mt-1 text-micro text-slate-500">
            {own.length === 0 && related ? (
              <>
                {en ? "Related photo · " : "연관 사진 · "}
                <a href={related.articleUrl} target="_blank" rel="noopener noreferrer" className="underline">
                  {related.outlet}: {tr(related.articleTitle)}
                </a>
                {en ? " (not from the scene itself)" : " (현장 사진이 아닐 수 있음)"}
              </>
            ) : ev ? (
              en ? "Photos come from the original posts cited by Liveuamap." : "사진은 Liveuamap이 인용한 원 게시물의 것입니다."
            ) : en ? (
              "Reference photo of the named vessel (Wikimedia Commons)."
            ) : (
              "선박명으로 찾은 참고 사진(위키미디어) — 사건 현장 사진이 아닙니다."
            )}
          </p>
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-white/15 px-3 py-5 text-center text-meta text-slate-500">
          {en ? "No photo attached to the original report." : "원 보도에 첨부된 사진이 없습니다."}
        </p>
      )}

      <h2 className="text-body font-semibold leading-snug text-slate-50">{title}</h2>
      {body ? <p className="whitespace-pre-line text-caption leading-relaxed text-slate-300">{body}</p> : null}
      {capexCtx ? (
        <div data-mobile-capex-context>
          <CapexContextRow
            lang={en ? "en" : "ko"}
            context={capexCtx}
            tone="terminal"
            maxTickers={5}
            showFocus
          />
        </div>
      ) : null}

      {basis.length > 0 ? (
        <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2">
          <p className="text-micro font-semibold text-slate-400">
            {strike ? (en ? "Why it's flagged" : "큰 타격으로 본 근거") : en ? "Matched wording" : "걸린 표현"}
          </p>
          <p className="text-meta text-slate-200">{basis.map(tr).join(" · ")}</p>
        </div>
      ) : null}

      <IncidentMiniMap item={item} others={all} lang={en ? "en" : "ko"} kindLabel={kindLabel} />

      {news.length > 0 ? (
        <div className="rounded-lg border border-amber-400/25 bg-amber-500/[0.06] px-3 py-2">
          <p className="text-micro font-semibold text-amber-200/80">{en ? "Related reports" : "관련 기사"}</p>
          <ul className="mt-1 space-y-1.5">
            {news.map((n) => (
              <li key={n.link} className="text-meta text-slate-200">
                <a href={n.link} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
                  {tr(n.title)}
                </a>
                <span className="ml-1 text-micro text-slate-500">{n.source}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-micro tabular-nums text-slate-500">
        {en ? "Source" : "출처"}: {stackSourceName(item)} · {new Date(item.at).toISOString().slice(0, 16).replace("T", " ")} UTC ·{" "}
        {hasStackLocation(item) ? `${item.lat.toFixed(3)}, ${item.lng.toFixed(3)}` : null}
      </p>
      {sourceHref ? (
        <div className="mt-2">
          <ParchmentSourceButton href={sourceHref} en={en} tone="mobile-dark" source="mobile" />
        </div>
      ) : null}
    </div>
  );
}
