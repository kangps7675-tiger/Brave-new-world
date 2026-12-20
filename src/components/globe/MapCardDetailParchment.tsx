"use client";

import { ParchmentLetter } from "@/components/ParchmentLetter";
import { ParchmentSourceButton } from "@/components/ParchmentSourceButton";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { MapCardDetail } from "@/lib/mapCardDetail";

/**
 * 지도 카드의 상세 창 — 「먼저 날아간 뒤 멈추고 창이 열리는」 시퀀스가 마지막에 띄우는 종이 한 장.
 *
 * 5대양 해양활동·에너지 시설 지진·열점 이상·인터넷 차단·BGP 경보처럼 지도 위 좌표를 가진
 * 카드를 누르면, 지구본이 그 자리로 날아가 착지하고 타겟 펄스를 두른 뒤 이 창이 열린다.
 *
 * 문구는 각 패널이 이미 쓰는 사실 라벨을 그대로 싣는다. 원문 링크는 http(s) 주소일 때만 단다.
 */
export function MapCardDetailParchment({
  detail,
  lang,
  onDismiss,
}: {
  detail: MapCardDetail;
  lang: LabelLanguage;
  onDismiss: () => void;
}) {
  const en = lang === "en";
  const sourceUrl = safeHttpUrl(detail.sourceUrl);
  const links = (detail.links ?? [])
    .map((link) => ({ label: link.label, href: safeHttpUrl(link.url) }))
    .filter((link): link is { label: string; href: string } => Boolean(link.href));
  const quote = detail.quote?.original?.trim()
    ? {
        original: detail.quote.original.trim(),
        translation: detail.quote.translation?.trim() || null,
      }
    : null;

  const bodyExtra = (
    <div className="space-y-3" data-map-card-detail-rows>
      {detail.rows.length > 0 ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-sm border border-[#6b4a22]/30 bg-[#f0e3c6]/70 px-3 py-2.5 text-meta">
          {detail.rows.map((row) => (
            <div key={`${row.label}:${row.value}`} className="contents">
              <dt className="whitespace-nowrap text-[#5c4020]/80">{row.label}</dt>
              <dd className="min-w-0 break-words text-[#2f2114]">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {quote ? (
        <figure className="rounded-sm border-l-2 border-[#6b4a22]/45 pl-3 text-meta leading-relaxed text-[#3f2e1c]">
          <blockquote className="break-words font-mono text-micro leading-relaxed">
            {quote.original}
          </blockquote>
          {quote.translation ? (
            <figcaption className="mt-1 text-meta leading-relaxed text-[#5a4428]">
              <span className="text-[#5c4020]/70">{en ? "Translation" : "번역"}</span>
              {" · "}
              {quote.translation}
            </figcaption>
          ) : null}
        </figure>
      ) : null}

      {links.length > 0 ? (
        <div data-map-card-detail-links className="space-y-1.5">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-[#5c4020]/80">
            {en ? `Verified sources · ${links.length}` : `확인된 출처 · ${links.length}`}
          </p>
          <ul className="space-y-1">
            {links.map((link) => (
              <li key={link.href} className="flex flex-wrap items-center gap-2 text-meta">
                <span className="min-w-0 flex-1 break-words text-[#3f2e1c]">{link.label}</span>
                <ParchmentSourceButton href={link.href} en={en} tone="parchment" source="map-link" />
              </li>
            ))}
          </ul>
        </div>
      ) : sourceUrl ? (
        <div className="flex flex-wrap items-center gap-2 text-meta">
          {detail.sourceLabel ? (
            <span className="font-semibold text-[#5a3a12]" data-map-card-detail-source-label>
              {detail.sourceLabel}
            </span>
          ) : null}
          <ParchmentSourceButton href={sourceUrl} en={en} tone="parchment" source="map" />
        </div>
      ) : null}
    </div>
  );

  return (
    <ParchmentLetter
      lang={lang}
      title={`${detail.kicker}\n${detail.title}`}
      paragraphs={detail.paragraphs}
      ctaLabel={en ? "Understood" : "확인"}
      onContinue={onDismiss}
      playBreakingDispatch
      playUnfoldSound
      newsFlashFont
      typewriter={false}
      blackInk
      titleId="map-card-detail-title"
      zIndexClass="z-[900]"
      bodyExtra={bodyExtra}
    />
  );
}
