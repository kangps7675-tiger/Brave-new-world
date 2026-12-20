"use client";

import { createPortal } from "react-dom";
import { ParchmentLetter } from "@/components/ParchmentLetter";
import { useTr } from "@/hooks/useTr";
import { useLocalizedTextMap } from "@/hooks/useLocalizedTextMap";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { splitLiveuaTitleBody } from "@/lib/liveuamap/peelTitleUrls";
import { stripRawUrls } from "@/lib/parchmentText";
import { ParchmentSourceButton } from "@/components/ParchmentSourceButton";
import { liveuaEventOriginNote, liveuaEventSourceLabel } from "@/lib/liveuamap/sourceLabel";
import { provenanceLines } from "@/lib/provenance";
import { stackSourceName, type StackItem } from "@/lib/incidentStack/build";
import { Z, zc } from "@/lib/uiStack";
import { MobileVerdictBadge } from "@/components/mobile/MobileVerdictBadge";
import { flashVerdictHint } from "@/lib/news/flashVerdict";
import { PolymarketCaseMatch } from "@/components/globe/polymarket/PolymarketCaseMatch";
import { GeoVerifySection } from "@/components/globe/GeoVerifySection";
import type { PolymarketMarket } from "@/lib/polymarket/types";

type Props = {
  lang: LabelLanguage;
  items: StackItem[];
  index: number;
  onIndexChange: (next: number) => void;
  onDismiss: () => void;
  /** 일반 지도에서 그 위치로 */
  onGoToLocation: (item: StackItem) => void;
  /** 위성(세슘)으로 보기 */
  /** 이 사건과 맞는 예측 마켓을 도크에서 열기 */
  onOpenPolymarket?: (market: PolymarketMarket) => void;
};

const SOURCE_LABEL: Record<StackItem["source"], { ko: string; en: string }> = {
  ukmto: { ko: "UKMTO(영국 해군 해상무역작전센터)", en: "UKMTO (UK Royal Navy)" },
  liveua: { ko: "Liveuamap", en: "Liveuamap" },
  nga: { ko: "미 NGA 항행안전 방송", en: "US NGA maritime safety broadcast" },
  case: { ko: "내 케이스", en: "My case" },
  newfeeds: { ko: "NewFeeds", en: "NewFeeds" },
  rss: { ko: "뉴스(RSS)", en: "News (RSS)" },
};

/** 선박 사건 스택의 한 건을 큰 양피지로 — 일반 속보 양피지와 같은 모양, 이전·다음으로 넘긴다. */
export function StackItemParchment({
  lang,
  items,
  index,
  onIndexChange,
  onDismiss,
  onGoToLocation,
  onOpenPolymarket,
}: Props) {
  const item = items[index];
  const en = lang === "en";
  // UKMTO 본문은 영어 원문 — 한글 모드에서는 번역해서 보여 준다
  const translated = useLocalizedTextMap(
    item && item.source !== "liveua" && item.source !== "case" && item.detail
      ? [{ key: item.id, text: item.detail }]
      : [],
    en ? "en" : "ko",
  );
  const trEv = item?.liveua;
  const trPeel = trEv
    ? splitLiveuaTitleBody(trEv.titleKo?.trim() || trEv.title, trEv.bodyKo?.trim() || trEv.body, trEv.sourceUrl)
    : null;
  const tr = useTr([item?.title, trPeel?.title, trPeel?.body], lang);
  if (!item) return null;

  const ev = item.liveua;
  let title = item.title;
  let body = "";
  let sourceHref: string | null = null;
  if (ev) {
    const rawTitle = en ? ev.title : ev.titleKo?.trim() || ev.title;
    const rawBody = en ? ev.body : ev.bodyKo?.trim() || ev.body;
    const peeled = splitLiveuaTitleBody(rawTitle, rawBody, ev.sourceUrl);
    // peeled.body 끝에는 주소가 다시 붙어 있다 — 양피지에는 글자로 싣지 않는다
    title = stripRawUrls(tr(peeled.title));
    body = stripRawUrls(tr(peeled.body));
    // 제목·본문에서 걷어 낸 주소가 있으면 그 주소로, 없으면 원 이벤트 주소로 연다
    sourceHref = peeled.sourceUrl || item.url || null;
  } else {
    body = stripRawUrls(translated.get(item.id) ?? item.detail ?? "");
    title = stripRawUrls(tr(title));
    sourceHref = item.url || null;
  }

  const when = new Date(item.at).toISOString().slice(0, 16).replace("T", " ");
  const meta = [item.place, `${when} UTC`].filter(Boolean).join(" · ");
  // 좌표가 없는 속보(예: mapa.ua 야간 집계)는 NaN을 찍지 않고 자리를 비운다
  const coordinate = Number.isFinite(item.lat) && Number.isFinite(item.lng)
    ? `${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}`
    : null;
  const originNote = ev ? liveuaEventOriginNote(ev, lang) : null;
  const sourceName = ev
    ? liveuaEventSourceLabel(ev, lang)
    : item.sourceLabel ?? (en ? SOURCE_LABEL[item.source].en : SOURCE_LABEL[item.source].ko);
  const sourceLine = en
    ? `Source: ${sourceName}${coordinate ? ` · ${coordinate}` : ""}`
    : `출처: ${sourceName}${coordinate ? ` · ${coordinate}` : ""}`;
  const note =
    item.source === "ukmto"
      ? en
        ? "UKMTO withholds vessel names."
        : "UKMTO는 선박명을 공개하지 않습니다."
      : originNote;

  const timeLines = item.times
    ? provenanceLines(item.times, stackSourceName(item), en ? "en" : "ko")
    : [];
  const multi = items.length > 1;
  const btn =
    "rounded-sm border border-[#6b4a22]/40 bg-[#efe0bc]/95 px-2.5 py-0.5 text-micro text-[#3d2a12] hover:bg-[#e8d6a8] disabled:opacity-40";

  const bodyExtra = (
    <div className="space-y-3 text-[#2a1c0a] border-t border-[#6b4a22]/25 pt-3">
      {item.flameVerdict ? (
        <section aria-label={en ? "Verification" : "확인 상태"} data-flame-verdict={item.flameVerdict} className="space-y-1">
          <MobileVerdictBadge verdict={item.flameVerdict} en={en} size="md" />
          <p className="text-micro text-[#3d2a12]">{flashVerdictHint(item.flameVerdict, en ? "en" : "ko")}</p>
          {item.flameUkmtoBacked ? (
            <p className="text-micro text-[#5c4020]/90">
              {en
                ? "A UKMTO attack warning for the same place and time counts as likely at least."
                : "같은 곳·같은 시간의 UKMTO 공격 경보가 있어 유력 이상으로 칩니다."}
            </p>
          ) : null}
        </section>
      ) : null}
      {multi ? (
        <section
          aria-label={en ? "Incident deck" : "사건 넘기기"}
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <p className="text-micro font-semibold text-[#5c4020]/90">
            {en ? `Incident ${index + 1} of ${items.length}` : `사건 ${index + 1} / ${items.length}`}
          </p>
          <div className="flex gap-1.5">
            <button type="button" className={btn} disabled={index <= 0} onClick={() => onIndexChange(index - 1)}>
              {en ? "Previous" : "이전"}
            </button>
            <button
              type="button"
              className={btn}
              disabled={index >= items.length - 1}
              onClick={() => onIndexChange(index + 1)}
            >
              {en ? "Next" : "다음"}
            </button>
          </div>
        </section>
      ) : null}
      {timeLines.length > 0 ? (
        <section aria-label={en ? "Timeline" : "시각"}>
          <p className="text-micro font-semibold uppercase tracking-wide text-[#5c4020]/90">
            {en ? "Timeline" : "시각"}
          </p>
          <dl className="mt-1 space-y-0.5 text-micro text-[#3d2a12]">
            {timeLines.map((l) => (
              <div key={l.label} className="flex flex-wrap gap-x-2">
                <dt className="font-semibold text-[#5c4020]/90">{l.label}</dt>
                <dd className="tabular-nums">{l.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      <GeoVerifySection item={item} lang={en ? "en" : "ko"} />
      <section className="flex flex-wrap items-center gap-2">
        <ParchmentSourceButton href={sourceHref} en={en} tone="parchment" source="stack" />
        {note ? <p className="text-micro text-[#5c4020]/75">{note}</p> : null}
      </section>
      <PolymarketCaseMatch lang={lang} text={`${title} ${body}`} onOpen={onOpenPolymarket} />
    </div>
  );

  const chrome =
    typeof document !== "undefined"
      ? createPortal(
          <div className="pointer-events-none fixed inset-0" style={{ zIndex: Z.alert + 1 }}>
            <button
              type="button"
              className="pointer-events-auto absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-sm border border-[#6b4a22]/45 bg-[#f3e6c8]/95 text-lg leading-none text-[#3d2a12] shadow sm:right-6 sm:top-6"
              aria-label={en ? "Close" : "닫기"}
              onClick={onDismiss}
            >
              ×
            </button>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <ParchmentLetter
        key={item.id}
        lang={lang}
        title={title}
        paragraphs={[meta, body].filter((p): p is string => Boolean(p))}
        signOff={sourceLine}
        ctaLabel={en ? "Close" : "닫기"}
        onContinue={onDismiss}
        playUnfoldSound
        playBreakingDispatch
        typewriter={false}
        newsFlashFont
        blackInk
        titleId="stack-item-title"
        zIndexClass={zc("alert")}
        galleryImageUrls={ev?.imageUrls ?? (ev?.imageUrl ? [ev.imageUrl] : [])}
        galleryCaption={
          ev?.imageUrls?.length || ev?.imageUrl
            ? en
              ? "Photos are from the original posts cited by Liveuamap; rights belong to their owners. Click for the original."
              : "사진은 Liveuamap이 인용한 원 게시물(텔레그램·X 등)의 것으로, 권리는 원 소유자에게 있습니다. 누르면 원본이 열립니다."
            : undefined
        }
        leadVideoUrl={ev?.videoUrl}
        secondaryCtaLabel={
          Number.isFinite(item.lat) && Number.isFinite(item.lng)
            ? en
              ? "Go to location"
              : "위치로 가기"
            : undefined
        }
        onSecondaryCta={() => onGoToLocation(item)}
        bodyExtra={bodyExtra}
      />
      {chrome}
    </>
  );
}
