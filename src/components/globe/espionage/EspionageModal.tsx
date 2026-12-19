"use client";

import { useEffect, useMemo, useState } from "react";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { classifyPrimaryRecordUrl } from "@/lib/primaryRecordSource";
import { PrimaryRecordBadge } from "@/components/ui/PrimaryRecordBadge";
import {
  ESPIONAGE_AGENCIES,
  ESPIONAGE_AS_OF,
  ESPIONAGE_BLOCS,
  ESPIONAGE_CATEGORIES,
  agenciesOfBloc,
  agencyAbbrLine,
  blocById,
  cardsForScope,
  cardsOfAgency,
  categoryById,
  chiefLabel,
  findEspionageAgency,
  findEspionageCard,
  findEspionageHub,
  type EspionageAgency,
  type EspionageBlocId,
  type EspionageCard,
  type EspionageCategoryId,
  type EspionagePhoto,
} from "@/data/espionageBlocs";
import {
  INTEL_VIDEO_LABEL,
  countVideosForEspionageCard,
  intelVideosForEspionageCard,
  type IntelVideo,
} from "@/data/intelVideos";
import { VideoCountBadge, VideoPreviewModal, VideoThumb } from "@/components/globe/VideoPreviewModal";

/** Figma Terminal 팔레트 — 다른 터미널 HUD 부품과 같은 값. 진영 강조색만 따로 둔다 */
const TERM = {
  bg: "#02040a",
  panel: "#0f172a",
  raised: "#1e293b",
  line: "#334155",
  amber: "#f59e0b",
  cyan: "#22d3ee",
  red: "#f87171",
} as const;

type BlocScope = EspionageBlocId | "all";
type CategoryScope = EspionageCategoryId | "all";
type DetailTarget = { kind: "card"; id: string } | { kind: "agency"; id: string } | null;

/** 전체 보기에서 진영당 기본으로 펼쳐 두는 카드 수 */
const LANE_PREVIEW = 4;

function FallbackFrame({ label }: { label: string }) {
  const short = label.length > 28 ? `${label.slice(0, 27)}…` : label;
  return (
    <div
      className="flex h-full w-full items-center justify-center bg-cv-termPanel"
      role="img"
      aria-label={`${label} (사진 대체 판)`}
      data-espionage-image-fallback
    >
      <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden>
        <rect x="6" y="6" width="308" height="168" fill={TERM.bg} stroke={TERM.line} strokeWidth="1.5" />
        <rect x="16" y="16" width="288" height="148" fill={TERM.panel} stroke={TERM.raised} />
        <line x1="16" y1="48" x2="304" y2="48" stroke={TERM.line} />
        <line x1="16" y1="138" x2="304" y2="138" stroke={TERM.line} />
        <text x="24" y="37" fill={TERM.amber} fontFamily="monospace" fontSize="12" letterSpacing="1.5">
          PHOTO FRAME
        </text>
        <text x="24" y="86" fill="#94a3b8" fontFamily="monospace" fontSize="11">
          {short}
        </text>
        <text x="24" y="156" fill={TERM.cyan} fontFamily="monospace" fontSize="9" letterSpacing="1">
          WIKIMEDIA COMMONS
        </text>
      </svg>
    </div>
  );
}

function EspionagePhotoImg({
  photo,
  en,
  eager = false,
}: {
  photo: EspionagePhoto;
  en: boolean;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <FallbackFrame label={photo.alt[en ? "en" : "ko"]} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photo.src}
      alt={photo.alt[en ? "en" : "ko"]}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover"
      data-espionage-photo
    />
  );
}

function CategoryChip({ category, en }: { category: EspionageCategoryId; en: boolean }) {
  const cat = categoryById(category);
  return (
    <span className="rounded-[2px] border border-cv-termLine bg-cv-termBg/90 px-1.5 py-0.5 font-mono text-micro leading-none text-cv-termText">
      {cat.label[en ? "en" : "ko"]}
    </span>
  );
}

/** 카드 하나 — 사진 위에 분류·날짜, 아래에 제목·요약·기관·거점 */
function EspionagePhotoCard({
  card,
  en,
  onOpen,
}: {
  card: EspionageCard;
  en: boolean;
  onOpen: (id: string) => void;
}) {
  const lang = en ? "en" : "ko";
  const bloc = blocById(card.bloc);
  const videoCount = countVideosForEspionageCard(card.id);
  return (
    <button
      type="button"
      data-espionage-card={card.id}
      onClick={() => onOpen(card.id)}
      className="group flex flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termPanel text-left transition hover:border-cv-amber/60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-cv-termLine bg-cv-termBg">
        <EspionagePhotoImg photo={card.photo} en={en} />
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/85 to-transparent" />
        <span aria-hidden className="absolute left-2 top-2 h-1.5 w-7" style={{ background: bloc.accent }} />
        <span className="absolute bottom-2 left-2">
          <CategoryChip category={card.category} en={en} />
        </span>
        <span className="absolute bottom-2 right-2 font-mono text-micro text-white/80">{card.date}</span>
        {videoCount > 0 ? (
          <span className="absolute right-2 top-2">
            <VideoCountBadge count={videoCount} en={en} />
          </span>
        ) : null}
      </div>
      <div className="flex grow flex-col gap-1.5 p-3">
        <p className="font-mono text-micro uppercase leading-none" style={{ color: bloc.accent }}>
          {bloc.short[lang]}
        </p>
        <h4 className="text-body font-semibold leading-snug text-cv-termText group-hover:text-cv-amberText">
          {card.title[lang]}
        </h4>
        <p className="line-clamp-3 text-micro leading-relaxed text-cv-termText2">{card.summary[lang]}</p>
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-cv-termLine/70 pt-2 font-mono text-micro text-cv-termMuted">
          <span className="truncate">{agencyAbbrLine(card)}</span>
          <span className="shrink-0">{card.globe.label[lang]}</span>
        </div>
      </div>
    </button>
  );
}

function SourceLink({ url, label, org, date, en }: { url: string; label: string; org: string; date?: string; en: boolean }) {
  const href = safeHttpUrl(url);
  // 정부 기관·검찰·법원 공식 원문(DOJ·CISA·MI5·SIS 등)에만 스탬프를 단다 — BBC·통신·현지 매체는 그대로 둔다.
  // 배지는 링크(anchor) 안의 span이라 누르면 같은 원문 링크가 열린다.
  const record = classifyPrimaryRecordUrl(url);
  const inner = (
    <>
      {record ? (
        <PrimaryRecordBadge
          en={en}
          issuer={org}
          tone="dark"
          size="sm"
          authority={record.authority}
          className="mb-1"
        />
      ) : null}
      <span className="block text-meta font-semibold leading-snug text-cv-termText">{label}</span>
      <span className="mt-0.5 block font-mono text-micro text-cv-termMuted">
        {org}
        {date ? ` · ${date}` : ""}
      </span>
    </>
  );
  if (!href) {
    return <div className="border-t border-cv-termLine/70 py-1.5">{inner}</div>;
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="block border-t border-cv-termLine/70 py-1.5 transition hover:bg-cv-amber/10 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
    >
      {inner}
    </a>
  );
}

/** 카드 상세 — 왼쪽 큰 사진, 오른쪽 확인된 사실과 미확인 경계. 아래에 1차 근거와 거점 이동 */
export function EspionageCardDetail({
  card,
  en,
  onBack,
  onOpenAgency,
  onOpenCard,
  onFlyTo,
  onPlayVideo,
  onClose,
  showBack = true,
}: {
  card: EspionageCard;
  en: boolean;
  onBack: () => void;
  onOpenAgency: (id: string) => void;
  onOpenCard: (id: string) => void;
  onFlyTo?: (lat: number, lng: number) => void;
  /** 영상 단추를 누르면 VideoPreviewModal을 연다. 없으면 원본 링크로 연다 */
  onPlayVideo?: (video: IntelVideo) => void;
  onClose: () => void;
  showBack?: boolean;
}) {
  const lang = en ? "en" : "ko";
  const bloc = blocById(card.bloc);
  const hub = findEspionageHub(card.hubId);
  const videos = intelVideosForEspionageCard(card.id);
  const related = ESPIONAGE_AGENCIES.filter((agency) => card.agencies.includes(agency.id));
  const relatedCards = cardsForScope("all", "all").filter(
    (other) =>
      other.id !== card.id &&
      (other.agencies.some((id) => card.agencies.includes(id)) ||
        (Boolean(card.hubId) && other.hubId === card.hubId)),
  );
  return (
    <article data-espionage-detail={card.id} className="px-4 py-4 sm:px-6 sm:py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {showBack ? (
          <button
            type="button"
            data-espionage-back
            onClick={onBack}
            className="rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2.5 py-1 font-mono text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            {en ? "← Back to cards" : "← 카드 목록으로"}
          </button>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-micro">
          <span
            className="rounded-[2px] border px-1.5 py-0.5 leading-none"
            style={{ borderColor: bloc.accent, color: bloc.accent }}
          >
            {bloc.label[lang]}
          </span>
          <CategoryChip category={card.category} en={en} />
          <span className="text-cv-termMuted">{card.date}</span>
        </div>
      </div>

      <h3 className="mt-3 max-w-[70rem] text-lg font-semibold leading-snug text-cv-termText md:text-2xl">
        {card.title[lang]}
      </h3>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <figure className="overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termPanel">
          <div className="aspect-[16/9] w-full overflow-hidden bg-cv-termBg">
            <EspionagePhotoImg photo={card.photo} en={en} eager />
          </div>
          <figcaption className="border-t border-cv-termLine px-3 py-2 text-micro leading-snug text-cv-termMuted">
            {card.photo.license} ·{" "}
            <a
              href={card.photo.pageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-cv-termLine underline-offset-2 hover:text-cv-amberText"
            >
              Wikimedia Commons
            </a>{" "}
            · {card.photo.credit}
          </figcaption>
        </figure>

        <div className="flex min-w-0 flex-col gap-3">
          <p className="text-caption leading-relaxed text-cv-termText">{card.summary[lang]}</p>

          <dl className="grid gap-2 border-t border-cv-termLine pt-2 sm:grid-cols-2">
            <div>
              <dt className="font-mono text-micro uppercase text-cv-termMuted">
                {en ? "AGENCIES" : "소속 기관"}
              </dt>
              <dd className="mt-1 flex flex-wrap gap-1">
                {related.map((agency) => (
                  <button
                    key={agency.id}
                    type="button"
                    data-espionage-open-agency={agency.id}
                    onClick={() => onOpenAgency(agency.id)}
                    className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-0.5 font-mono text-micro text-cv-termText transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
                  >
                    {agency.abbr} · {chiefLabel(agency, en)}
                  </button>
                ))}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-micro uppercase text-cv-termMuted">
                {en ? "HUB" : "관련 거점"}
              </dt>
              <dd className="mt-1 text-meta leading-snug text-cv-termText">
                {hub ? hub.name[lang] : card.globe.label[lang]}
              </dd>
            </div>
          </dl>

          <section
            data-espionage-verified
            className="border-l-2 bg-cv-termPanel/70 px-3 py-2"
            style={{ borderColor: TERM.cyan }}
          >
            <p className="font-mono text-micro font-semibold uppercase" style={{ color: TERM.cyan }}>
              {en ? "CONFIRMED · ON THE RECORD" : "확인된 사실"}
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {card.verified.map((item) => (
                <li key={item.en} className="flex gap-1.5 text-meta leading-relaxed text-cv-termText">
                  <span aria-hidden className="mt-1 shrink-0 font-mono text-micro" style={{ color: TERM.cyan }}>
                    ✓
                  </span>
                  <span>{item[lang]}</span>
                </li>
              ))}
            </ul>
          </section>

          <section
            data-espionage-unverified
            className="border-l-2 bg-cv-termBg/70 px-3 py-2"
            style={{ borderColor: TERM.amber }}
          >
            <p className="font-mono text-micro font-semibold uppercase text-cv-amberText">
              {en ? "UNCONFIRMED · BOUNDARY" : "미확인 · 경계"}
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {card.unverified.map((item) => (
                <li key={item.en} className="flex gap-1.5 text-meta leading-relaxed text-cv-termText2">
                  <span aria-hidden className="mt-1 shrink-0 font-mono text-micro text-cv-amberText">
                    !
                  </span>
                  <span>{item[lang]}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {videos.length > 0 ? (
        <section
          data-espionage-videos={card.id}
          className="mt-4 border-t border-cv-termLine/70 pt-3"
          aria-label={en ? "Related videos" : "관련 영상"}
        >
          <p className="font-mono text-micro font-semibold uppercase text-cv-termMuted">
            {en ? `VIDEO (${videos.length})` : `관련 영상 (${videos.length})`}
          </p>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {videos.map((v) => (
              <VideoThumb key={v.id} video={v} en={en} onPlay={onPlayVideo} />
            ))}
          </div>
        </section>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section data-espionage-sources aria-label={en ? "Primary sources" : "공개 1차 근거"}>
          <p className="font-mono text-micro font-semibold uppercase text-cv-termMuted">
            {en ? "PRIMARY SOURCES" : "공개 1차 근거"}
          </p>
          <div className="mt-1">
            {card.sources.map((source) => (
              <SourceLink
                key={source.url}
                url={source.url}
                label={source.label[lang]}
                org={source.org}
                date={source.date}
                en={en}
              />
            ))}
          </div>
        </section>

        <section
          data-espionage-globe={card.id}
          className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3"
          aria-label={en ? "Hub and globe link" : "관련 거점과 지구본 이동"}
        >
          <p className="font-mono text-micro font-semibold uppercase text-cv-termMuted">
            {en ? "HUB · MOVE THE GLOBE" : "관련 거점 · 지구본에서 보기"}
          </p>
          <p className="mt-1 text-body font-semibold leading-snug text-cv-termText">
            {hub ? hub.name[lang] : card.globe.label[lang]}
          </p>
          {hub?.country ? (
            <p className="font-mono text-micro text-cv-termMuted">{hub.country[lang]}</p>
          ) : null}
          {hub ? <p className="mt-1 text-micro leading-relaxed text-cv-termText2">{hub.note[lang]}</p> : null}
          <p className="mt-1 font-mono text-micro text-cv-termMuted">
            {card.globe.label[lang]} · {card.globe.lat.toFixed(3)}, {card.globe.lng.toFixed(3)}
          </p>
          <button
            type="button"
            data-espionage-flyto
            disabled={!onFlyTo}
            onClick={() => {
              if (!onFlyTo) return;
              onFlyTo(card.globe.lat, card.globe.lng);
              onClose();
            }}
            className="mt-2 w-full rounded-[2px] border border-cv-amber/60 bg-cv-amber/10 px-2.5 py-1.5 font-mono text-micro font-semibold text-cv-amberText transition hover:bg-cv-amber/20 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            {en ? "Show this place on the globe" : "지구본에서 이 위치 보기"}
          </button>
        </section>
      </div>

      {relatedCards.length > 0 ? (
        <section className="mt-4 border-t border-cv-termLine/70 pt-3" aria-label={en ? "Related cards" : "같은 기관·거점의 다른 카드"}>
          <p className="font-mono text-micro font-semibold uppercase text-cv-termMuted">
            {en ? "RELATED CARDS" : "같은 기관·거점의 다른 카드"}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {relatedCards.map((other) => (
              <button
                key={other.id}
                type="button"
                data-espionage-related={other.id}
                onClick={() => onOpenCard(other.id)}
                className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 text-left text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
              >
                {other.title[lang]}
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </article>
  );
}

/** 기관 상세 — 수장·역할·근거 링크와 이 기관이 붙은 카드 */
export function EspionageAgencyDetail({
  agency,
  en,
  onBack,
  onOpenCard,
}: {
  agency: EspionageAgency;
  en: boolean;
  onBack: () => void;
  onOpenCard: (id: string) => void;
}) {
  const lang = en ? "en" : "ko";
  const bloc = blocById(agency.bloc);
  const related = cardsOfAgency(agency.id);
  const chiefUrl = safeHttpUrl(agency.chiefSourceUrl);
  const chiefRecord = classifyPrimaryRecordUrl(agency.chiefSourceUrl);
  return (
    <article data-espionage-agency={agency.id} className="px-4 py-4 sm:px-6 sm:py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-espionage-back
          onClick={onBack}
          className="rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2.5 py-1 font-mono text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
        >
          {en ? "← Back to cards" : "← 카드 목록으로"}
        </button>
        <span
          className="rounded-[2px] border px-1.5 py-0.5 font-mono text-micro leading-none"
          style={{ borderColor: bloc.accent, color: bloc.accent }}
        >
          {bloc.label[lang]}
        </span>
      </div>

      <p className="mt-4 font-mono text-micro uppercase tracking-wide" style={{ color: bloc.accent }}>
        {agency.country[lang]}
      </p>
      <h3 className="mt-1 text-xl font-semibold leading-tight text-cv-termText md:text-2xl">
        {agency.abbr} · {agency.name[lang]}
      </h3>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <section className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3">
          <p className="font-mono text-micro font-semibold uppercase text-cv-termMuted">
            {en ? "CURRENT CHIEF" : "현직 수장"}
          </p>
          {agency.chief ? (
            <>
              <p className="mt-1 text-body font-semibold text-cv-termText">{agency.chief}</p>
              {agency.chiefSince ? (
                <p className="font-mono text-micro text-cv-termMuted">
                  {en ? "In post since " : "취임 "}
                  {agency.chiefSince}
                </p>
              ) : null}
            </>
          ) : (
            <p className="mt-1 text-body font-semibold text-cv-amberText">
              {en ? "Unconfirmed — not named publicly" : "미확인 — 공개되지 않음"}
            </p>
          )}
          {agency.chiefNote ? (
            <p className="mt-1.5 text-micro leading-relaxed text-cv-termText2">{agency.chiefNote[lang]}</p>
          ) : null}
          {chiefUrl ? (
            <div className="mt-2 flex flex-col items-start gap-1">
              {chiefRecord ? (
                <PrimaryRecordBadge
                  en={en}
                  issuer={chiefRecord.issuer}
                  href={chiefUrl}
                  tone="dark"
                  size="sm"
                  authority={chiefRecord.authority}
                />
              ) : null}
              <a
                href={chiefUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block font-mono text-micro text-cv-amberText underline decoration-cv-termLine underline-offset-2 hover:text-cv-termText"
              >
                {en ? "Source" : "근거 원문"}
              </a>
            </div>
          ) : null}
        </section>

        <section className="rounded-[2px] border border-cv-termLine bg-cv-termPanel p-3">
          <p className="font-mono text-micro font-semibold uppercase text-cv-termMuted">
            {en ? "ROLE" : "임무"}
          </p>
          <p className="mt-1 text-meta leading-relaxed text-cv-termText">{agency.role[lang]}</p>
          {agency.note ? (
            <p className="mt-1.5 text-micro leading-relaxed text-cv-termText2">{agency.note[lang]}</p>
          ) : null}
        </section>
      </div>

      <section className="mt-4 border-t border-cv-termLine pt-3">
        <p className="font-mono text-micro font-semibold uppercase text-cv-termMuted">
          {en ? `CARDS LINKED TO THIS SERVICE (${related.length})` : `이 기관이 붙은 카드 (${related.length})`}
        </p>
        <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
          {related.map((card) => (
            <button
              key={card.id}
              type="button"
              data-espionage-open-card={card.id}
              onClick={() => onOpenCard(card.id)}
              className="flex flex-col gap-0.5 rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2.5 py-2 text-left transition hover:border-cv-amber/60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              <span className="font-mono text-micro text-cv-termMuted">
                {categoryById(card.category).label[lang]} · {card.date}
              </span>
              <span className="text-meta font-semibold leading-snug text-cv-termText">
                {card.title[lang]}
              </span>
            </button>
          ))}
        </div>
      </section>
    </article>
  );
}

export type EspionageModalProps = {
  open: boolean;
  onClose: () => void;
  lang: LabelLanguage;
  /** 관련 거점을 눌렀을 때 지구본을 그 좌표로 옮긴다 */
  onFlyTo?: (lat: number, lng: number) => void;
  /** 상황실 동향 카드에서 연결해 열 때 바로 펼칠 사건 카드 id */
  initialCardId?: string | null;
  /** 같은 방식으로 바로 펼칠 기관 id */
  initialAgencyId?: string | null;
};

const chipBase =
  "rounded-[2px] border px-2 py-1 font-mono text-micro leading-none transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber";

/**
 * 「첩보전」 — 3대 진영(서방 · 중립지대 · 반서방) 정보기관 상황판.
 *
 * 기본으로 거의 전체 화면에 가깝게 열리고, 오른쪽 위 ⛶ 버튼으로 브라우저 가장자리까지 펼친다.
 * 위쪽 진영 스위치와 한 줄 필터 칩으로 3대 진영을 함께 거르고, 사진 카드(16:9)를 누르면
 * 확인된 사실·미확인 경계·1차 근거·지구본 이동이 큰 화면으로 펼쳐진다.
 */
export function EspionageModal({ open, onClose, lang, onFlyTo, initialCardId = null, initialAgencyId = null }: EspionageModalProps) {
  const en = lang === "en";
  const langKey = en ? "en" : "ko";
  const [video, setVideo] = useState<IntelVideo | null>(null);
  const dialogRef = useDialog<HTMLDivElement>({
    open,
    onClose,
    initialFocus: "[data-espionage-close]",
    // 영상 미리보기 창이 위에 떠 있는 동안에는 Esc·Tab 을 영상 창에 넘긴다
    closeOnEscape: video === null,
    trapFocus: video === null,
  });
  const [bloc, setBloc] = useState<BlocScope>("all");
  const [category, setCategory] = useState<CategoryScope>("all");
  const [expanded, setExpanded] = useState<Partial<Record<EspionageBlocId, boolean>>>({});
  const [detail, setDetail] = useState<DetailTarget>(() =>
    initialCardId ? { kind: "card", id: initialCardId } : initialAgencyId ? { kind: "agency", id: initialAgencyId } : null,
  );
  useEffect(() => {
    if (!open) return;
    if (initialCardId) setDetail({ kind: "card", id: initialCardId });
    else if (initialAgencyId) setDetail({ kind: "agency", id: initialAgencyId });
  }, [open, initialCardId, initialAgencyId]);
  const [fullscreen, setFullscreen] = useState(false);
  const [videoOnly, setVideoOnly] = useState(false);

  const baseScoped = useMemo(() => cardsForScope(bloc, category), [bloc, category]);
  const scoped = useMemo(
    () => (videoOnly ? baseScoped.filter((card) => countVideosForEspionageCard(card.id) > 0) : baseScoped),
    [baseScoped, videoOnly],
  );
  const videoCardCount = useMemo(
    () => cardsForScope(bloc, "all").filter((card) => countVideosForEspionageCard(card.id) > 0).length,
    [bloc],
  );
  const blocCounts = useMemo(
    () => ({
      all: ESPIONAGE_CATEGORIES.length ? cardsForScope("all", "all").length : 0,
      west: cardsForScope("west", "all").length,
      neutral: cardsForScope("neutral", "all").length,
      antiwest: cardsForScope("antiwest", "all").length,
    }),
    [],
  );
  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryScope, number> = {
      all: cardsForScope(bloc, "all").length,
      counterintel: 0,
      cyber: 0,
      mediation: 0,
      verify: 0,
    };
    for (const cat of ESPIONAGE_CATEGORIES) counts[cat.id] = cardsForScope(bloc, cat.id).length;
    return counts;
  }, [bloc]);

  if (!open) return null;

  const detailCard = detail?.kind === "card" ? findEspionageCard(detail.id) : null;
  const detailAgency = detail?.kind === "agency" ? findEspionageAgency(detail.id) : null;

  const openCard = (id: string) => setDetail({ kind: "card", id });
  const openAgency = (id: string) => setDetail({ kind: "agency", id });
  const backToList = () => setDetail(null);

  const renderLane = (blocId: EspionageBlocId, cards: EspionageCard[], forceAll: boolean) => {
    const blocDef = blocById(blocId);
    const roster = agenciesOfBloc(blocId);
    const limit = forceAll ? cards.length : LANE_PREVIEW;
    const visible = cards.slice(0, limit);
    const rest = cards.length - visible.length;
    const isExpanded = Boolean(expanded[blocId]);
    const shown = isExpanded ? cards : visible;
    return (
      <section
        key={blocId}
        data-espionage-lane={blocId}
        className="border-b border-cv-termLine/60 px-4 py-4 last:border-b-0 sm:px-6 sm:py-5"
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <span aria-hidden className="mt-1 h-8 w-[3px] shrink-0" style={{ background: blocDef.accent }} />
          <div className="min-w-0">
            <p className="font-mono text-micro uppercase tracking-wide" style={{ color: blocDef.accent }}>
              {blocDef.short.en} · {roster.length} {en ? "AGENCIES" : "개 기관"} · {cards.length}{" "}
              {en ? "CARDS" : "장"}
            </p>
            <h3 className="mt-0.5 text-base font-semibold leading-tight text-cv-termText">
              {blocDef.label[langKey]}
            </h3>
            <p className="mt-1 max-w-[70rem] text-micro leading-relaxed text-cv-termMuted">
              {blocDef.summary[langKey]}
            </p>
          </div>
        </div>

        <div
          data-espionage-roster={blocId}
          className="mt-2.5 flex flex-wrap gap-1"
          aria-label={en ? `${blocDef.label.en} agencies` : `${blocDef.label.ko} 기관 명부`}
        >
          {roster.map((agency) => (
            <button
              key={agency.id}
              type="button"
              data-espionage-agency-chip={agency.id}
              onClick={() => openAgency(agency.id)}
              className="flex items-center gap-1.5 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              <span aria-hidden className="h-1.5 w-1.5 shrink-0" style={{ background: blocDef.accent }} />
              <span className="font-semibold text-cv-termText">{agency.abbr}</span>
              <span className={agency.chief ? "text-cv-termMuted" : "text-cv-amberText"}>
                {chiefLabel(agency, en)}
              </span>
            </button>
          ))}
        </div>

        {cards.length === 0 ? (
          <p className="mt-4 rounded-[2px] border border-dashed border-cv-termLine px-3 py-4 text-meta text-cv-termMuted">
            {en ? "No cards match this filter in this bloc." : "이 진영에는 고른 조건에 맞는 카드가 없습니다."}
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {shown.map((card) => (
              <EspionagePhotoCard key={card.id} card={card} en={en} onOpen={openCard} />
            ))}
          </div>
        )}

        {!forceAll && rest > 0 ? (
          <button
            type="button"
            data-espionage-more={blocId}
            onClick={() => setExpanded((cur) => ({ ...cur, [blocId]: !cur[blocId] }))}
            className={`${chipBase} mt-3 border-cv-termLine bg-cv-termPanel text-cv-termText2 hover:border-cv-amber/60 hover:text-cv-amberText`}
            aria-expanded={isExpanded}
          >
            {isExpanded
              ? en
                ? `Show fewer (${rest} hidden)`
                : `접기 (${rest}장 숨김)`
              : en
                ? `Show more (${rest} more)`
                : `더 보기 (${rest}장)`}
          </button>
        ) : null}
      </section>
    );
  };

  return (
    <div
      className={`fixed inset-0 flex items-stretch justify-center bg-black/80 ${zc("gate")} ${
        fullscreen ? "p-0" : "p-1 sm:p-2 md:p-3"
      }`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-espionage-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="espionage-modal-title"
        tabIndex={-1}
        data-espionage-modal
        data-espionage-fullscreen-state={fullscreen ? "on" : "off"}
        className={`mx-auto flex h-full min-h-0 w-full flex-col overflow-hidden border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_24px_64px_rgba(0,0,0,0.75)] outline-none ${
          fullscreen ? "max-w-none rounded-none border-0" : "max-w-[120rem] rounded-[2px]"
        }`}
      >
        <header className="shrink-0 border-b border-cv-termLine bg-cv-termPanel">
          <div className="flex items-start justify-between gap-3 px-3 py-2.5 sm:px-4 sm:py-3">
            <div className="min-w-0">
              <p className="font-mono text-micro uppercase tracking-wide" style={{ color: TERM.cyan }}>
                ESPIONAGE · THREE BLOCS · AS OF {ESPIONAGE_AS_OF}
              </p>
              <h2
                id="espionage-modal-title"
                className="mt-0.5 text-xl font-semibold leading-tight text-cv-termText md:text-2xl"
              >
                {en ? "Espionage" : "첩보전"}
              </h2>
              <p className="mt-1 max-w-[64rem] text-micro leading-snug text-cv-termMuted">
                {en
                  ? "Western, swing-mediator and adversary services face off on one wall. Only public records and verified photos are used; charges are kept apart from verdicts."
                  : "서방·중립지대·반서방 정보기관이 한 화면에서 맞붙는 구도입니다. 공개 문서와 검증된 사진만 쓰고, 기소 내용은 판결과 나눠 적습니다."}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                data-espionage-fullscreen-toggle
                aria-pressed={fullscreen}
                onClick={() => setFullscreen((v) => !v)}
                className={`${chipBase} border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60 hover:text-cv-amberText`}
                aria-label={en ? "Toggle full screen" : "전체화면 토글"}
              >
                {fullscreen ? (en ? "⛶ Windowed" : "⛶ 창 크기로") : en ? "⛶ Full screen" : "⛶ 전체화면"}
              </button>
              <button
                type="button"
                data-espionage-close
                onClick={onClose}
                aria-label={en ? "Close the espionage desk" : "첩보전 창 닫기"}
                className={`${chipBase} border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60 hover:text-cv-amberText`}
              >
                {en ? "ESC · Close" : "ESC · 닫기"}
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-cv-termLine/70 px-3 py-2 sm:px-4">
            {/* 진영 스위치 — 전체 · 서방 · 중립지대 · 반서방 */}
            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label={en ? "Choose a bloc" : "진영 고르기"}
              data-espionage-bloc-switch
            >
              <button
                type="button"
                data-espionage-bloc="all"
                aria-pressed={bloc === "all"}
                onClick={() => {
                  setBloc("all");
                  setDetail(null);
                }}
                className={`${chipBase} ${
                  bloc === "all"
                    ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                    : "border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60"
                }`}
              >
                {en ? "All" : "전체"} {blocCounts.all}
              </button>
              {ESPIONAGE_BLOCS.map((b) => {
                const active = bloc === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    data-espionage-bloc={b.id}
                    aria-pressed={active}
                    onClick={() => {
                      setBloc(b.id);
                      setDetail(null);
                    }}
                    className={`${chipBase} inline-flex items-center gap-1.5 ${
                      active
                        ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                        : "border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60"
                    }`}
                  >
                    <span aria-hidden className="h-2 w-2" style={{ background: b.accent }} />
                    {b.short[langKey]} {blocCounts[b.id]}
                  </button>
                );
              })}
            </div>

            {/* 한 줄 필터 칩 — 3대 진영을 동시에 거른다 */}
            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label={en ? "Filter by category" : "분류로 거르기"}
              data-espionage-filter-row
            >
              <button
                type="button"
                data-espionage-filter="all"
                aria-pressed={category === "all"}
                onClick={() => {
                  setCategory("all");
                  setDetail(null);
                }}
                className={`${chipBase} ${
                  category === "all"
                    ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                    : "border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60"
                }`}
              >
                {en ? "All" : "전체"} {categoryCounts.all}
              </button>
              {ESPIONAGE_CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-espionage-filter={cat.id}
                    aria-pressed={active}
                    title={cat.hint[langKey]}
                    onClick={() => {
                      setCategory(cat.id);
                      setDetail(null);
                    }}
                    className={`${chipBase} ${
                      active
                        ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                        : "border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60"
                    }`}
                  >
                    {cat.label[langKey]} {categoryCounts[cat.id]}
                  </button>
                );
              })}
              <button
                type="button"
                data-espionage-video-filter
                aria-pressed={videoOnly}
                onClick={() => {
                  setVideoOnly((v) => !v);
                  setDetail(null);
                }}
                className={`${chipBase} ${
                  videoOnly
                    ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                    : "border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60"
                }`}
              >
                {en ? INTEL_VIDEO_LABEL.en : INTEL_VIDEO_LABEL.ko} {videoCardCount}
              </button>
              <span className="ml-auto hidden font-mono text-micro text-cv-termMuted sm:inline">
                {en
                  ? `${scoped.length} cards shown`
                  : `${scoped.length}장 표시 중 · 카드를 누르면 크게 펼쳐집니다`}
              </span>
            </div>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto" data-espionage-body>
          {detailCard ? (
            <EspionageCardDetail
              card={detailCard}
              en={en}
              onBack={backToList}
              onOpenAgency={openAgency}
              onOpenCard={openCard}
              onFlyTo={onFlyTo}
              onPlayVideo={(v) => setVideo(v)}
              onClose={onClose}
            />
          ) : detailAgency ? (
            <EspionageAgencyDetail
              agency={detailAgency}
              en={en}
              onBack={backToList}
              onOpenCard={openCard}
            />
          ) : bloc === "all" ? (
            ESPIONAGE_BLOCS.map((b) =>
              renderLane(b.id, scoped.filter((card) => card.bloc === b.id), false),
            )
          ) : (
            renderLane(
              bloc,
              scoped.filter((card) => card.bloc === bloc),
              true,
            )
          )}
        </div>

        <footer className="shrink-0 border-t border-cv-termLine bg-cv-termPanel px-3 py-2 text-micro leading-snug text-cv-termMuted sm:px-4">
          {en
            ? "Photos and clips are Wikimedia Commons files checked for URL, licence and video/webm on 2026-12-20; YouTube videos are from official agency channels (UN, IAEA, NATO, Department of War). Public sources only; charges and investigations are not verdicts."
            : "사진과 클립은 2026-12-20에 주소·라이선스·video/webm 응답을 확인한 Wikimedia Commons 파일만 씁니다. YouTube 영상은 유엔·IAEA·NATO·미 전쟁부 공식 채널만 씁니다. 공개 자료만 싣고, 기소·수사 내용은 판결과 구분합니다."}
        </footer>
      </div>
      <VideoPreviewModal video={video} en={en} onClose={() => setVideo(null)} />
    </div>
  );
}
