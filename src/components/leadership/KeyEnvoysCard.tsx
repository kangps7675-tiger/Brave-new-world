"use client";

import { useMemo } from "react";
import {
  KEY_ENVOYS,
  KEY_ENVOYS_AS_OF,
  KEY_ENVOY_FRONT_LABEL,
  KEY_ENVOY_KIND_LABEL,
  KEY_ENVOY_SIDE_LABEL,
  type KeyEnvoy,
} from "@/data/keyEnvoys";
import {
  ENVOY_TRAIL_EMPTY_LABEL,
  buildEnvoyTrails,
  envoyDateLabel,
  type EnvoyTrailRow,
} from "@/lib/keyEnvoys/trail";
import type { LeadershipFeedItem } from "@/lib/leadership/types";

/**
 * 「비공식 특사 · 핵심 협상 창구」 섹션.
 *
 * 공식 직급표가 아니라 정상과 맞닿아 협상을 움직이는 특사·협상 대표의 공개 보도를 모은다.
 * 정적 다크 터미널 패널 하나로 그리고, 새 애니메이션은 두지 않는다.
 * 자료는 `src/data/keyEnvoys.ts`(공개 검증 시드)와 화면이 이미 받은 속보·공식문서뿐이다.
 * 매칭이 0건이면 지어내지 않고 "최근 수신된 공개 보도 없음"으로 비운다.
 */

type Lang = "ko" | "en";
type FeedState = "loading" | "ok" | "failed";

function pick(lang: Lang, ko: string, en: string): string {
  return lang === "ko" ? ko : en;
}

function frontsLabel(envoy: KeyEnvoy, lang: Lang): string {
  return envoy.fronts.map((front) => KEY_ENVOY_FRONT_LABEL[front][lang]).join(" · ");
}

function trailStateText(feedState: FeedState, lang: Lang): string {
  if (feedState === "loading") {
    return pick(lang, "공개 보도를 받는 중입니다.", "Loading public reports.");
  }
  if (feedState === "failed") {
    return pick(lang, "공개 보도를 받지 못해 확인하지 못했습니다.", "Public reports did not load.");
  }
  return ENVOY_TRAIL_EMPTY_LABEL[lang];
}

function TrailList({ rows, lang }: { rows: readonly EnvoyTrailRow[]; lang: Lang }) {
  return (
    <ul className="mt-1.5 space-y-1.5">
      {rows.map((row) => (
        <li key={`${row.kind}-${row.id}-${row.url}`} data-envoy-trail-url={row.url} className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-1.5 font-mono text-micro text-cv-termMuted">
            <span className="rounded-[2px] border border-cv-termLine px-1 text-cv-termText3">
              {row.kind === "doc" ? pick(lang, "문서", "Doc") : pick(lang, "속보", "News")}
            </span>
            <span>{row.source}</span>
            <span aria-hidden="true">·</span>
            <span>{envoyDateLabel(row.at, lang)}</span>
          </span>
          <a
            href={row.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 block break-words text-micro leading-snug text-cv-termText2 underline decoration-cv-termLine underline-offset-2 hover:text-cv-amberText"
          >
            {row.title}
          </a>
        </li>
      ))}
    </ul>
  );
}

function EnvoyCard({
  envoy,
  trail,
  lang,
  feedState,
}: {
  envoy: KeyEnvoy;
  trail: readonly EnvoyTrailRow[];
  lang: Lang;
  feedState: FeedState;
}) {
  const kind = KEY_ENVOY_KIND_LABEL[envoy.kind];
  const kindClass =
    envoy.kind === "unofficial"
      ? "border-cv-amber/55 bg-cv-amber/15 text-cv-amberText"
      : "border-cv-termLine bg-cv-termRaised text-cv-termText2";
  const officialTitle = lang === "ko" ? envoy.officialTitleKo : envoy.officialTitleEn;
  const negotiationRole = lang === "ko" ? envoy.negotiationRoleKo : envoy.negotiationRoleEn;
  const note = lang === "ko" ? envoy.noteKo : envoy.noteEn;

  return (
    <li
      data-envoy-id={envoy.id}
      data-envoy-kind={envoy.kind}
      className="flex min-w-0 flex-col rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-micro uppercase tracking-[0.1em] text-cv-termMuted">
            {KEY_ENVOY_SIDE_LABEL[envoy.side][lang]}
            <span aria-hidden="true"> · </span>
            {frontsLabel(envoy, lang)}
          </p>
          <p className="mt-0.5 break-words text-body font-bold leading-snug text-cv-termText">
            {lang === "ko" ? envoy.nameKo : envoy.nameEn}
          </p>
          {lang === "ko" ? (
            <p className="break-words font-mono text-micro text-cv-termText3">{envoy.nameEn}</p>
          ) : null}
        </div>
        <span
          data-envoy-badge
          className={`shrink-0 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold ${kindClass}`}
        >
          {kind[lang]}
        </span>
      </div>

      <dl className="mt-2.5 space-y-1.5 border-t border-cv-termLine/70 pt-2.5">
        <div>
          <dt className="font-mono text-micro text-cv-termMuted">
            {pick(lang, "공식 직함", "Official title")}
          </dt>
          <dd className="break-words text-micro leading-snug text-cv-termText2">{officialTitle}</dd>
        </div>
        <div>
          <dt className="font-mono text-micro text-cv-termMuted">
            {pick(lang, "실제 협상 역할(공개 보도 기준)", "Negotiation role (public reporting)")}
          </dt>
          <dd className="break-words text-micro leading-snug text-cv-termText2">{negotiationRole}</dd>
        </div>
        {note ? (
          <div>
            <dt className="font-mono text-micro text-cv-termMuted">{pick(lang, "참고", "Note")}</dt>
            <dd className="break-words text-micro leading-snug text-cv-termText3">{note}</dd>
          </div>
        ) : null}
      </dl>

      <div className="mt-2.5 border-t border-cv-termLine/70 pt-2">
        <p className="font-mono text-micro text-cv-termMuted">
          {pick(lang, "출처 귀속", "Sources")}
          <span aria-hidden="true"> · </span>
          {pick(lang, "기준", "as of")} {envoy.asOf}
        </p>
        <ul className="mt-1 flex flex-wrap gap-x-2 gap-y-1">
          {envoy.sources.map((source) => (
            <li key={source.url}>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                title={source.title}
                className="text-micro text-cv-termText3 underline decoration-cv-termLine underline-offset-2 hover:text-cv-amberText"
              >
                {source.outlet} · {envoyDateLabel(source.date, lang)}
              </a>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-2.5 border-t border-cv-termLine/70 pt-2">
        <p className="font-mono text-micro text-cv-termMuted">
          {pick(lang, "최근 공개 보도", "Recent public reports")}
          {trail.length > 0 ? (
            <span className="text-cv-termText3">
              <span aria-hidden="true"> · </span>
              {pick(lang, `${trail.length}건`, `${trail.length}`)}
            </span>
          ) : null}
        </p>
        {trail.length > 0 ? (
          <TrailList rows={trail} lang={lang} />
        ) : (
          <p data-envoy-trail-empty className="mt-1 text-micro leading-snug text-cv-termText3">
            {trailStateText(feedState, lang)}
          </p>
        )}
      </div>
    </li>
  );
}

export function KeyEnvoysCard({
  lang,
  items,
  feedState = "ok",
  envoys = KEY_ENVOYS,
}: {
  lang: Lang;
  items: readonly LeadershipFeedItem[];
  /** 속보·공식문서 수신 상태. 못 받았으면 "없다"고 단정하지 않는다 */
  feedState?: FeedState;
  envoys?: readonly KeyEnvoy[];
}) {
  const trails = useMemo(() => buildEnvoyTrails(envoys, items), [envoys, items]);

  return (
    <section
      data-key-envoys-section
      aria-labelledby="key-envoys-title"
      className="rounded-[3px] border border-cv-termLine bg-cv-termBg p-4 text-cv-termText sm:p-5"
    >
      <p className="font-mono text-micro font-semibold uppercase tracking-[0.14em] text-cv-amberText">
        KEY ENVOYS · BACKCHANNELS
      </p>
      <h2 id="key-envoys-title" className="mt-1 text-body font-bold tracking-tight text-cv-termText">
        {pick(lang, "비공식 특사 · 핵심 협상 창구", "Key envoys & backchannels")}
      </h2>
      <p className="mt-1.5 max-w-[760px] text-micro leading-relaxed text-cv-termText3">
        {pick(
          lang,
          "공식 직급표가 아니라 정상과 맞닿아 협상을 움직이는 특사와 협상 대표를 모았습니다. 공식 직함과 실제 협상 역할(공개 보도 기준)을 나눠 적고, 속보·공식문서 제목에 이름이나 별칭이 나온 최근 보도만 붙입니다.",
          "Unofficial envoys and lead negotiators who deal directly with heads of state. Official titles and negotiation roles (as reported publicly) are kept separate, and recent items appear only when a news or official-document headline names the person or an alias.",
        )}
      </p>
      <p className="mt-1 font-mono text-micro text-cv-termMuted">
        {pick(
          lang,
          `기준일 ${KEY_ENVOYS_AS_OF} · ${envoys.length}명 · 출처는 카드마다 표기`,
          `As of ${KEY_ENVOYS_AS_OF} · ${envoys.length} people · sources on each card`,
        )}
      </p>

      <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        {envoys.map((envoy) => (
          <EnvoyCard
            key={envoy.id}
            envoy={envoy}
            trail={trails[envoy.id] ?? []}
            lang={lang}
            feedState={feedState}
          />
        ))}
      </ul>

      <p className="mt-3 text-micro leading-snug text-cv-termMuted">
        {pick(
          lang,
          "최근 공개 보도는 화면이 받은 속보와 공식문서 제목에서만 결정론적으로 찾습니다. 0건은 공개 보도가 없다는 뜻이 아니라, 지금 받은 자료에서 확인되지 않았다는 뜻입니다.",
          "Recent reports are matched deterministically against the headlines of the news and official documents the screen already loads. Zero matches means no headline in the current feed names the person, not that no reporting exists.",
        )}
      </p>
    </section>
  );
}

export default KeyEnvoysCard;
