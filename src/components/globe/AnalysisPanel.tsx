"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { DisputeArea, DisputeOverview, StaticPoint } from "@/data/geoTypes";
import { US_CARRIER_STATUS_COLORS, US_CARRIER_STATUS_LABELS } from "@/data/usCarriers";
import type { UsCarrier } from "@/data/usCarriers";
import { openCarrierDossier } from "@/lib/carrierDossierStore";
import {
  US_CARRIER_DECK_CLASS_LABELS,
  US_CARRIER_FULL_LOAD,
  usCarrierDeckClass,
} from "@/data/usCarrierDeckSilhouette";
import {
  FOREIGN_CARRIER_CLASS_KIND_LABELS,
  FOREIGN_CARRIER_LOCATION_BADGE,
  FOREIGN_CARRIER_PALETTES,
} from "@/data/foreignCarrierMeta";
import { isFreshEvent, TIER_LABELS } from "@/data/eventTiers";
import { useLocale } from "@/contexts/LocaleContext";
import { getDisputeHatchStyle, isCombatHazard } from "@/lib/disputeHatch";
import {
  disputeCategoryLabel,
  hatchStyleLabelLocalized,
  staticKindLabel,
  tensionLabel,
} from "@/lib/hoverLabels";
import { infraStaticCalloutFor, infraStaticFactRows } from "@/lib/infraStaticCallout";
import { milAircraftIconSvg } from "@/lib/milAircraftIcon";
import { classifyMilAircraft, milAircraftRoleLabel } from "@/lib/milAircraftKind";
import {
  classifyGovCommandAircraft,
  govCommandRoleBadge,
} from "@/lib/govCommandAircraft";
import { aisDisplayTypeLabel } from "@/lib/aisVesselClass";
import { ukraineControlStatusLabel } from "@/lib/ukraineSettlementLabels";
import { nationalityForAircraft, nationalityFromMmsi } from "@/lib/entityNationality";
import type { AnalysisSelection } from "@/components/globe/types";
import type { MilitaryAircraft } from "@/data/geoTypes";
import { Metric } from "@/components/globe/Metric";
import { formatDateTime, hostFromUrl } from "@/components/globe/formatters";
import {
  reconCountryLabel,
  reconDisclaimer,
  reconSensorLabel,
} from "@/lib/reconSatellites";
import { reconCountryAccent } from "@/lib/reconSatellitePropagate";
import { LogisticsStressCard } from "@/components/LogisticsStressCard";
import { AisShadowCrossObservationCard } from "@/components/globe/AisShadowCrossObservationCard";
import { CountryEconomicRiskCard } from "@/components/CountryEconomicRiskCard";
import { stressForChokepoint, type ChokepointAisObservation } from "@/lib/chokepointStressForUi";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { coordsFromAnalysisSelection } from "@/lib/selectionNewsCoords";
import { newsAboutVessel, usableVesselKey, type NewsRef } from "@/lib/news/vesselNews";
import { fetchShipPhotos, type ShipPhoto } from "@/lib/shipPhoto";
import {
  carrierEvidenceDisplay,
  type CarrierEvidenceDisplay,
} from "@/lib/maritime/navalEvidenceValidator";

function chokepointTitle(point: StaticPoint, lang: LabelLanguage): string {
  if (lang === "en") {
    const en = point.meta?.nameEn;
    return typeof en === "string" && en.trim() ? en : point.name;
  }
  return point.name;
}

function formatViinaDate(value: string | null | undefined) {
  if (!value || !/^\d{8}$/.test(value)) return value || "N/A";
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

function hatchStyleLabel(style: string, dispute?: DisputeArea, lang: "ko" | "en" = "ko") {
  return hatchStyleLabelLocalized(style, lang, Boolean(dispute && isCombatHazard(dispute)));
}

function getTensionLabel(tension: DisputeArea["tension"], lang: "ko" | "en" = "ko") {
  return tensionLabel(tension, lang);
}

function formatCategories(categories: DisputeArea["categories"], lang: "ko" | "en" = "ko") {
  return categories.map((category) => disputeCategoryLabel(category, lang)).join(" · ");
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-cv-text3">{label}</dt>
      <dd className="break-words text-cv-text2">{value}</dd>
    </div>
  );
}

/** 항모 위치 근거 — 출처 등급 배지 + 30일 초과 노후 경고 + 미검증 사유 */
function CarrierEvidenceLine({ evidence }: { evidence: CarrierEvidenceDisplay }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1" data-carrier-evidence>
      <span
        data-carrier-evidence-tier
        className="inline-flex rounded-[2px] border border-cv-line px-2 py-0.5 font-mono text-micro font-semibold uppercase tracking-wider text-cv-text2"
      >
        {evidence.tierLabel}
      </span>
      {evidence.staleLabel ? (
        <span data-carrier-evidence-stale className="text-micro font-semibold text-cv-warn">
          {evidence.staleLabel}
        </span>
      ) : null}
      {evidence.missingLabel ? (
        <span data-carrier-evidence-missing className="text-micro text-cv-text3">
          {evidence.missingLabel}
        </span>
      ) : null}
    </div>
  );
}

/** 함선 패널의 [심층 OSINT 보고서 ↗] CTA — 눌리면 양피지 카니우 보고서 창이 열린다 */
function CarrierDossierCta({ carrier, lang }: { carrier: UsCarrier; lang: "ko" | "en" }) {
  const en = lang === "en";
  return (
    <button
      type="button"
      onClick={() => openCarrierDossier(carrier)}
      data-carrier-osint-cta="analysis-panel"
      className="w-full rounded-[2px] border border-cv-warn/60 bg-cv-warn/10 px-3 py-2 text-left font-mono text-caption font-semibold text-cv-text transition hover:border-cv-warn hover:bg-cv-warn/20 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
    >
      {en ? "In-depth OSINT dossier ↗" : "심층 OSINT 보고서 ↗"}
      <span className="mt-0.5 block text-micro font-normal leading-snug text-cv-text2">
        {en
          ? "Specs · published formation · timeline · crisis history · related items — public sources only"
          : "제원 · 기준 편제 · 타임라인 · 위기 이력 · 연관 항목 — 공개 출처만"}
      </span>
    </button>
  );
}

function PanelHeader({
  eyebrow,
  title,
  badge,
  onClose,
  footer,
}: {
  eyebrow: string;
  title: string;
  badge: string;
  onClose?: () => void;
  footer?: ReactNode;
}) {
  const { t } = useLocale();
  return (
    <header className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{eyebrow}</p>
          <h2 className="mt-2 text-2xl font-semibold text-cv-text">{title}</h2>
          <span className="mt-3 inline-flex rounded-[2px] border border-cv-line/70 bg-cv-layer px-3 py-1 font-mono text-micro uppercase tracking-wider text-cv-text2">
            {badge}
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t("ariaCloseInfoPanel")}
            className="rounded-[2px] border border-cv-line/70 px-2 py-1 font-mono text-micro text-cv-text2 transition hover:border-cv-focus hover:bg-cv-focus/15 hover:text-cv-text focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
          >
            ✕
          </button>
        )}
      </div>
      {footer}
    </header>
  );
}

function RelatedNewsButton({
  lang,
  onClick,
}: {
  lang: LabelLanguage;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-[2px] border border-cv-warn/50 bg-cv-warn/10 px-3 py-2 text-left font-mono text-caption text-cv-warn transition hover:border-cv-warn hover:bg-cv-warn/20 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
    >
      {lang === "en" ? "Related news →" : "관련 뉴스 보기 →"}
    </button>
  );
}

type AircraftEnrichment = {
  photoUrl: string | null;
  photoLink: string | null;
  originIata: string | null;
  originName: string | null;
  destIata: string | null;
  destName: string | null;
  loading: boolean;
};

const EMPTY_ENRICHMENT: AircraftEnrichment = {
  photoUrl: null,
  photoLink: null,
  originIata: null,
  originName: null,
  destIata: null,
  destName: null,
  loading: false,
};

/**
 * 선택된 항공기의 사진(planespotters.net)·목적지(경로조회) — 클릭 시에만,
 * hex가 바뀔 때만 새로 조회한다(위치 갱신마다 재조회하지 않음). best-effort:
 * 실패·미보유 시 조용히 N/A로 남는다.
 */
function useAircraftEnrichment(ac: MilitaryAircraft | null): AircraftEnrichment {
  const [state, setState] = useState<AircraftEnrichment>(EMPTY_ENRICHMENT);

  useEffect(() => {
    if (!ac || !ac.hex) {
      setState(EMPTY_ENRICHMENT);
      return;
    }
    let cancelled = false;
    setState({ ...EMPTY_ENRICHMENT, loading: true });

    const hex = ac.hex;
    const reg = ac.registration || "";
    const callsign = ac.callsign || "";
    const lat = ac.lat;
    const lng = ac.lng;

    const photoReq = fetch(
      `/api/aircraft-photo?hex=${encodeURIComponent(hex)}${reg ? `&reg=${encodeURIComponent(reg)}` : ""}`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    const routeReq = callsign
      ? fetch(
          `/api/aircraft-route?callsign=${encodeURIComponent(callsign)}&lat=${lat}&lng=${lng}`,
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      : Promise.resolve(null);

    Promise.all([photoReq, routeReq]).then(([photo, route]) => {
      if (cancelled) return;
      setState({
        photoUrl: photo?.photoUrl ?? null,
        photoLink: photo?.link ?? null,
        originIata: route?.originIata ?? null,
        originName: route?.originName ?? null,
        destIata: route?.destIata ?? null,
        destName: route?.destName ?? null,
        loading: false,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [ac?.hex]);

  return state;
}

export function AnalysisPanel({
  selection,
  onClose,
  ukraineControlDate,
  ukraineRuCellCount,
  disputeOverview,
  ukmtoIncidents = [],
  aisByChokeId = {},
  onOpenRelatedNews,
  newsPool = [],
}: {
  selection: AnalysisSelection;
  onClose: () => void;
  ukraineControlDate?: string | null;
  ukraineRuCellCount?: number;
  disputeOverview?: DisputeOverview | null;
  /** 초크포인트 물류 스트레스 A급 신호 */
  ukmtoIncidents?: UkmtoIncidentPoint[];
  /** PortWatch B급 통과량 관측 */
  aisByChokeId?: Record<string, ChokepointAisObservation>;
  onOpenRelatedNews?: (coords: { lat: number; lng: number }) => void;
  /** 선박·군용기 관련 기사 후보 (RSS + liveuamap) */
  newsPool?: readonly NewsRef[];
}) {
  const { lang, t } = useLocale();
  const labelLangTop: LabelLanguage = lang === "en" ? "en" : "ko";
  const newsCoords = coordsFromAnalysisSelection(selection);
  // Rules of Hooks — selection.kind 분기 이전에 무조건 호출. mil이 아니면 ac는 null.
  const enrichAc = selection.kind === "mil" ? selection.item : null;
  const aircraftEnrichment = useAircraftEnrichment(enrichAc);
  const newsFooter =
    onOpenRelatedNews && newsCoords ? (
      <RelatedNewsButton
        lang={labelLangTop}
        onClick={() => onOpenRelatedNews(newsCoords)}
      />
    ) : null;
  if (selection.kind === "chokepoint") {
    const point = selection.item;
    const labelLang: LabelLanguage = lang === "en" ? "en" : "ko";
    const title = chokepointTitle(point, labelLang);
    const stress = stressForChokepoint(
      point,
      ukmtoIncidents,
      aisByChokeId[point.id] ?? null,
    );
    const riskNote = point.meta?.riskNote;
    const throughput = point.meta?.throughput;
    const relatedTickers = point.meta?.relatedTickers;
    return (
      <div className="flex flex-col gap-4">
        <PanelHeader
          eyebrow={labelLang === "en" ? "Maritime chokepoint" : "해상 초크포인트"}
          title={title}
          badge={labelLang === "en" ? "Logistics stress" : "물류 스트레스"}
          onClose={onClose}
          footer={newsFooter}
        />
        <LogisticsStressCard title={title} stress={stress} lang={labelLang} />
        <AisShadowCrossObservationCard chokeId={point.id} lang={labelLang} />
        {(typeof riskNote === "string" && riskNote) ||
        (typeof throughput === "string" && throughput) ||
        (typeof relatedTickers === "string" && relatedTickers) ? (
          <section className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4">
            <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
              {labelLang === "en" ? "Atlas note" : "아틀라스 메모"}
            </p>
            <dl className="mt-3 space-y-3 text-sm leading-6 text-cv-text2">
              {typeof riskNote === "string" && riskNote ? (
                <MetaRow
                  label={labelLang === "en" ? "Risk" : "리스크"}
                  value={riskNote}
                />
              ) : null}
              {typeof throughput === "string" && throughput ? (
                <MetaRow
                  label={labelLang === "en" ? "Throughput" : "통항"}
                  value={throughput}
                />
              ) : null}
              {typeof relatedTickers === "string" && relatedTickers ? (
                <MetaRow
                  label={labelLang === "en" ? "Related" : "관련 티커"}
                  value={relatedTickers}
                />
              ) : null}
            </dl>
          </section>
        ) : null}
      </div>
    );
  }
  if (selection.kind === "war-event") {
    const detail = selection.item;
    const en = lang === "en";
    const heading = en ? detail.headingEn : detail.headingKo;
    const title = en ? detail.titleEn : detail.titleKo;
    const region = en ? detail.regionEn : detail.regionKo;
    const body = en ? detail.bodyEn : detail.bodyKo;
    const fmt = (iso: string | null) => {
      if (!iso) return en ? "Unconfirmed" : "미확인";
      const ms = Date.parse(iso);
      if (!Number.isFinite(ms)) return iso;
      return new Date(ms).toISOString().replace("T", " ").slice(0, 16) + " UTC";
    };
    return (
      <div className="flex flex-col gap-4" data-war-event-detail={detail.category}>
        <PanelHeader
          eyebrow={en ? "War event" : "전장 사건"}
          title={title}
          badge={heading}
          onClose={onClose}
          footer={newsFooter}
        />
        <section
          className={`rounded-[3px] border p-4 ${
            detail.isDrone
              ? "border-[#9b1120]/50 bg-[#9b1120]/10"
              : "border-cv-line/70 bg-cv-bg"
          }`}
        >
          <p
            data-war-event-heading
            className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2"
          >
            {heading}
          </p>
          <p data-war-event-summary className="mt-2 text-sm leading-6 text-cv-text2">
            {body}
          </p>
        </section>
        <section className="grid grid-cols-2 gap-3">
          <Metric label={en ? "When" : "일시"} value={fmt(detail.occurredAt)} />
          <Metric label={en ? "Region" : "지역"} value={region || (en ? "Unclassified" : "미분류")} />
        </section>
        <section className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
            {detail.isDrone ? (en ? "Drone details" : "드론 세부") : en ? "Facts" : "사실"}
          </p>
          <dl className="mt-3 space-y-3 text-sm leading-6 text-cv-text2">
            {detail.facts.map((f) => (
              <MetaRow key={f.labelEn} label={en ? f.labelEn : f.labelKo} value={en ? f.valueEn : f.valueKo} />
            ))}
          </dl>
        </section>
        <section className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
            {en ? "Sources" : "출처"}
            {detail.sources.length > 0 ? ` · ${detail.sources.length}` : ""}
          </p>
          {detail.sources.length > 0 ? (
            <ul className="mt-3 space-y-3" data-war-event-sources>
              {detail.sources.map((s, i) => (
                <li key={`${s.name}-${i}`} data-war-event-source={s.name} className="text-sm leading-6">
                  <p className="text-cv-text2">
                    <span className="font-mono text-micro text-cv-text3">{s.name}</span>
                    {s.occurredAt ? (
                      <span className="ml-2 font-mono text-micro tabular-nums text-cv-text3">
                        {fmt(s.occurredAt)}
                      </span>
                    ) : null}
                  </p>
                  {s.title ? <p className="mt-0.5 text-cv-text">{s.title}</p> : null}
                  {s.url ? (
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-war-event-source-link
                      className="mt-0.5 inline-block font-mono text-micro text-cv-focus underline-offset-2 hover:underline"
                    >
                      {en ? "Official / original source ↗" : "출처 링크 ↗"}
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm leading-6 text-cv-text2">
              {en ? "No source URL in the original data." : "원본 데이터에 출처 링크가 없습니다."}
            </p>
          )}
        </section>
        <p className="mt-auto text-xs leading-5 text-cv-text3">
          {en
            ? "Fields not present in the source are shown as Unconfirmed — never guessed. Satellite heat (FIRMS) does not prove a strike."
            : "원본에 없는 항목은 「미확인」으로 표기합니다 — 추측하지 않습니다. 위성 열감지(FIRMS)는 폭격의 증거가 아닙니다."}
        </p>
      </div>
    );
  }
  if (selection.kind === "static-infra") {
    const point = selection.item;
    const labelLang: LabelLanguage = lang === "en" ? "en" : "ko";
    const title = chokepointTitle(point, labelLang);
    const kind = point.kind;
    /**
     * 정유시설·대형 댐 — 커서 옆 카드와 같은 정보(한 줄 의미·국가·유형·능력·출처)를
     * 제자리 상세 카드로 보여 준다. 카메라 비행 없이 열린다(useMapInteractionHandlers).
     */
    const infraCallout = infraStaticCalloutFor(point, labelLang);
    const infraRows = infraStaticFactRows(point, labelLang);
    const eyebrow = infraCallout
      ? staticKindLabel(kind, labelLang)
      : kind === "airport"
        ? labelLang === "en"
          ? "Airport"
          : "공항"
        : kind === "port"
          ? labelLang === "en"
            ? "Port"
            : "항구"
          : labelLang === "en"
            ? "Fixed infrastructure"
            : "고정 인프라";
    const note =
      typeof point.meta?.riskNote === "string"
        ? point.meta.riskNote
        : typeof point.meta?.crinkCategory === "string"
          ? String(point.meta.crinkCategory)
          : null;
    return (
      <div className="flex flex-col gap-4" data-static-infra-detail={kind}>
        <PanelHeader eyebrow={eyebrow} title={title} badge={eyebrow} onClose={onClose} footer={newsFooter} />
        <section className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4">
          {infraCallout?.why ? (
            <p
              data-infra-detail-why
              className="mb-3 text-sm font-medium leading-6 text-cv-text"
            >
              {infraCallout.why}
            </p>
          ) : null}
          <dl className="space-y-3 text-sm leading-6 text-cv-text2">
            <MetaRow
              label={labelLang === "en" ? "Coordinates" : "좌표"}
              value={`${point.lat.toFixed(3)}, ${point.lng.toFixed(3)}`}
            />
            {infraRows.map((row) => (
              <MetaRow key={row.label} label={row.label} value={row.value} />
            ))}
            {note ? (
              <MetaRow
                label={labelLang === "en" ? "Note" : "메모"}
                value={note}
              />
            ) : null}
            {typeof point.meta?.region === "string" && point.meta.region ? (
              <MetaRow
                label={labelLang === "en" ? "Region" : "지역"}
                value={String(point.meta.region)}
              />
            ) : null}
          </dl>
          {infraCallout?.source ? (
            <p
              data-infra-detail-source
              className="mt-3 border-t border-cv-line/60 pt-2 font-mono text-micro leading-snug text-cv-text3"
            >
              {labelLang === "en" ? "Source: " : "출처: "}
              {infraCallout.source}
            </p>
          ) : null}
        </section>
      </div>
    );
  }
  if (selection.kind === "country") {
    const country = selection.item;
    const labelLang: LabelLanguage = lang === "en" ? "en" : "ko";
    return (
      <div className="flex min-h-full flex-col gap-4">
        <PanelHeader
          eyebrow="Natural Earth Country"
          title={country.name}
          badge={country.isoA3 || "ISO 없음"}
          onClose={onClose}
          footer={newsFooter}
        />
        <section className="grid grid-cols-2 gap-3">
          <Metric label="대륙" value={country.continent || "N/A"} />
          <Metric label="인구" value={country.population?.toLocaleString() || "N/A"} />
          <Metric label="Lat" value={country.center.lat.toString()} />
          <Metric label="Lng" value={country.center.lng.toString()} />
        </section>
        <section className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4 text-sm leading-6 text-cv-text2">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{t("analysisOriginalName")}</p>
          <p className="mt-3">{country.nameLong}</p>
        </section>
        <div className="mt-auto">
          <CountryEconomicRiskCard iso3={country.isoA3} lang={labelLang} />
        </div>
      </div>
    );
  }

  if (selection.kind === "us-carrier") {
    const carrier = selection.item;
    if (carrier.foreign) {
      const foreign = carrier.foreign;
      const en = lang === "en";
      const palette = FOREIGN_CARRIER_PALETTES[foreign.country];
      const classKind = FOREIGN_CARRIER_CLASS_KIND_LABELS[foreign.classKind];
      const evidence = carrierEvidenceDisplay(carrier, en ? "en" : "ko");
      return (
        <div className="flex flex-col gap-4">
          <PanelHeader
            eyebrow={en ? palette.operatorEn : palette.operatorKo}
            title={en ? foreign.nameEn : foreign.nameKo}
            badge={`${carrier.hull} · ${en ? classKind.en : classKind.ko}`}
            onClose={onClose}
            footer={newsFooter}
          />
          <CarrierDossierCta carrier={carrier} lang={en ? "en" : "ko"} />
          <CarrierEvidenceLine evidence={evidence} />
          <section
            className="rounded-[3px] border p-4"
            style={{
              borderColor: `${palette.stroke}66`,
              backgroundColor: `${palette.stroke}14`,
            }}
          >
            <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
              {en ? "Status" : "상태"}
            </p>
            <p className="mt-2 text-sm font-medium text-cv-text">
              {en ? foreign.statusLabelEn : foreign.statusLabelKo}
            </p>
            <p className="mt-2 text-sm leading-6 text-cv-text2">
              {en ? foreign.locationEn : carrier.location}
            </p>
            <p className="mt-1 font-mono text-micro text-cv-text3">
              {en ? FOREIGN_CARRIER_LOCATION_BADGE.en : FOREIGN_CARRIER_LOCATION_BADGE.ko}
            </p>
          </section>
          <section className="grid grid-cols-2 gap-3">
            <Metric
              label={en ? "Class" : "함급"}
              value={en ? foreign.classNameEn : foreign.className}
            />
            <Metric
              label={en ? "Full load" : "만재배수량"}
              value={en ? foreign.displacementEn : foreign.displacementKo}
            />
            <Metric label={en ? "As of" : "기준 시각"} value={foreign.asOf} />
            <Metric label="Lat" value={carrier.lat.toFixed(2)} />
            <Metric label="Lng" value={carrier.lng.toFixed(2)} />
          </section>
          <section className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4 text-sm leading-6 text-cv-text2">
            <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
              {en ? "Notes" : "메모"}
            </p>
            <p className="mt-3">{carrier.notes}</p>
            <p className="mt-3 text-caption leading-5">
              <span className="text-cv-text3">{en ? "Source: " : "출처: "}</span>
              <a
                href={foreign.evidenceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all underline-offset-2 hover:underline"
              >
                {foreign.evidenceUrl}
              </a>
            </p>
          </section>
        </div>
      );
    }
    const statusColor = US_CARRIER_STATUS_COLORS[carrier.status];
    const operational = carrier.status === "deployed";
    const en = lang === "en";
    const deckClass = usCarrierDeckClass(carrier);
    const classLabel = US_CARRIER_DECK_CLASS_LABELS[deckClass][en ? "en" : "ko"];
    const fullLoad = US_CARRIER_FULL_LOAD[deckClass][en ? "en" : "ko"];
    const evidence = carrierEvidenceDisplay(carrier, en ? "en" : "ko");
    return (
      <div className="flex flex-col gap-4">
        <PanelHeader
          eyebrow="US Navy Carrier"
          title={carrier.name}
          badge={carrier.hull}
          onClose={onClose}
          footer={newsFooter}
        />
        <CarrierDossierCta carrier={carrier} lang={lang === "en" ? "en" : "ko"} />
        <CarrierEvidenceLine evidence={evidence} />
        <section
          className="rounded-[3px] border p-4"
          style={{
            borderColor: `${statusColor}66`,
            backgroundColor: `${statusColor}14`,
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{t("analysisStatus")}</p>
            {operational ? (
              <span className="rounded-[2px] border border-cv-danger/50 bg-cv-danger/10 px-2 py-0.5 font-mono text-micro font-semibold uppercase tracking-wider text-cv-danger">
                작전중
              </span>
            ) : null}
          </div>
          <p className="mt-2 text-sm font-medium text-cv-text">
            {US_CARRIER_STATUS_LABELS[carrier.status]}
          </p>
          <p className="mt-2 text-sm leading-6 text-cv-text2">{carrier.location}</p>
        </section>
        <section className="grid grid-cols-2 gap-3">
          <Metric label={en ? "Class" : "함급"} value={classLabel} />
          <Metric label={en ? "Full load" : "만재배수량"} value={fullLoad} />
          <Metric label="Air Wing" value={carrier.airwing} />
          <Metric label="Lat" value={carrier.lat.toFixed(2)} />
          <Metric label="Lng" value={carrier.lng.toFixed(2)} />
        </section>
        <section className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4 text-sm leading-6 text-cv-text2">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">Notes</p>
          <p className="mt-3">{carrier.notes}</p>
        </section>
      </div>
    );
  }

  if (selection.kind === "recon-sat") {
    const sat = selection.item;
    const langKey = lang === "en" ? "en" : "ko";
    const accent = reconCountryAccent(sat.country);
    const country = reconCountryLabel(sat.country, langKey);
    const sensor = reconSensorLabel(sat.sensor, langKey);
    const family = langKey === "en" ? sat.familyEn : sat.familyKo;
    return (
      <div className="flex flex-col gap-4">
        <PanelHeader
          eyebrow={langKey === "en" ? "Recon / surveillance sat" : "정찰·감시 위성"}
          title={sat.name}
          badge={`${country} · ${sensor}`}
          onClose={onClose}
          footer={newsFooter}
        />
        <section
          className="rounded-[3px] border p-4"
          style={{ borderColor: `${accent}55`, backgroundColor: `${accent}12` }}
        >
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
            {langKey === "en" ? "Family (inferred)" : "계열(추정)"}
          </p>
          <p className="mt-2 text-sm leading-6 text-cv-text">{family}</p>
          <p className="mt-3 text-sm leading-6 text-cv-text2">
            {langKey === "en"
              ? "Passing overhead → theoretical horizon footprint (not an imaging tasking)."
              : "이 상공을 지남 → 이론상 가시권(촬영 임무가 아님)."}
          </p>
        </section>
        <section className="grid grid-cols-2 gap-3">
          <Metric label={langKey === "en" ? "Altitude" : "고도"} value={`${sat.altKm.toFixed(0)} km`} />
          <Metric label={langKey === "en" ? "Horizon≈" : "가시권≈"} value={`${sat.horizonDeg.toFixed(1)}°`} />
          <Metric label="Lat" value={sat.lat.toFixed(2)} />
          <Metric label="Lng" value={sat.lng.toFixed(2)} />
        </section>
        <section className="rounded-[3px] border border-cv-warn/50 bg-cv-warn/10 p-4 text-caption leading-5 text-cv-text2">
          {reconDisclaimer(langKey)}
        </section>
        <p className="text-micro leading-4 text-cv-text3">
          Orbital elements: CelesTrak (T.S. Kelso) · SGP4 in-browser
        </p>
      </div>
    );
  }

  if (selection.kind === "ukraine-control") {
    const zone = selection.item;
    return (
      <div className="flex flex-col gap-4">
        <PanelHeader
          eyebrow="VIINA Territorial Control"
          title={zone.name}
          badge={ukraineControlStatusLabel(zone.controlStatus)}
          onClose={onClose}
          footer={newsFooter}
        />
        <section className="rounded-[3px] border border-cv-danger/50 bg-cv-danger/10 p-4">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{t("analysisSituation")}</p>
          <p className="mt-3 text-sm leading-6 text-cv-text2">
            VIINA 거주지 단위 영토 통제 데이터입니다. 화면 렌더링 전용이며 원본 데이터는 공개 API로
            제공되지 않습니다 (ODbL Produced Work).
          </p>
        </section>
        <section className="grid grid-cols-2 gap-3">
          <Metric label="RU 셀" value={`${(ukraineRuCellCount ?? 0).toLocaleString()}곳`} />
          <Metric label="기준일" value={formatViinaDate(ukraineControlDate ?? null)} />
          <Metric label="Lat" value={zone.center.lat.toFixed(2)} />
          <Metric label="Lng" value={zone.center.lng.toFixed(2)} />
        </section>
      </div>
    );
  }

  if (selection.kind === "dispute") {
    const area = selection.item;
    return (
      <div className="flex flex-col gap-4">
        <PanelHeader
          eyebrow="Natural Earth Disputed Area"
          title={area.name}
          badge={formatCategories(area.categories)}
          onClose={onClose}
          footer={newsFooter}
        />
        {disputeOverview?.overviewKo && (
          <section className="rounded-[3px] border border-cv-warn/40 bg-cv-warn/10 p-4">
            <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{t("analysisRegionOverview")}</p>
            <p className="mt-3 text-sm leading-6 text-cv-text2">{disputeOverview.overviewKo}</p>
            {disputeOverview.parties.length > 0 && (
              <p className="mt-3 text-xs text-cv-text3">
                관련 당사자: {disputeOverview.parties.join(" · ")}
              </p>
            )}
            {disputeOverview.updatedAt && (
              <p className="mt-1 text-micro text-cv-text3">갱신 {disputeOverview.updatedAt}</p>
            )}
          </section>
        )}
        <section className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
            {disputeOverview ? "원본 메모" : "설명"}
          </p>
          <p className="mt-3 text-sm leading-6 text-cv-text2">
            {area.note || "Natural Earth 원본에 별도 메모가 없습니다."}
          </p>
        </section>
        <section className="grid grid-cols-2 gap-3">
          <Metric label="긴장도" value={getTensionLabel(area.tension)} />
          <Metric
            label="빗금 패턴"
            value={hatchStyleLabel(getDisputeHatchStyle(area), area)}
          />
          <Metric label="GDELT 매칭" value={`${area.matchedEventCount}건`} />
          <Metric label="관리 주체" value={area.admin || "N/A"} />
        </section>
        <p className="mt-auto text-xs leading-5 text-cv-text3">
          빗금 상자에 마우스를 올리면 요약이 뜨고, 누르면 이 패널이 열립니다. 색과 무늬의 뜻은 지도 아래 범례에 있습니다.
        </p>
      </div>
    );
  }

  if (selection.kind === "conflict-zone") {
    const zone = selection.item;
    return (
      <div className="flex flex-col gap-4">
        <PanelHeader
          eyebrow="AI War Zone (Demo)"
          title={zone.name}
          badge={getTensionLabel(zone.tension)}
          onClose={onClose}
          footer={newsFooter}
        />
        <section className="rounded-[3px] border border-cv-danger/40 bg-cv-danger/10 p-4">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{t("analysisAiWarZone")}</p>
          <p className="mt-3 text-sm leading-6 text-cv-text2">
            {zone.aiSummary ||
              "외부 AI API 없음 · 분쟁 구역 + GDELT 전투 뉴스 밀도 휴리스틱 데모입니다."}
          </p>
        </section>
        <section className="grid grid-cols-2 gap-3">
          <Metric label="긴장도" value={getTensionLabel(zone.tension)} />
          <Metric
            label="AI 신뢰도"
            value={typeof zone.aiScore === "number" ? `${zone.aiScore}%` : "데모"}
          />
          <Metric label="이벤트" value={`${zone.eventCount.toLocaleString()}건`} />
          <Metric label="탐지" value={zone.detectedBy === "ai-demo" ? "로컬 휴리스틱" : "—"} />
          <Metric label="Lat" value={zone.center.lat.toFixed(2)} />
          <Metric label="Lng" value={zone.center.lng.toFixed(2)} />
        </section>
      </div>
    );
  }

  if (selection.kind === "ais") {
    const vessel = selection.item;
    const categoryLabel =
      vessel.category === "military"
        ? "군용"
        : vessel.category === "commercial"
          ? "민간"
          : "기타";
    const typeLabel =
      aisDisplayTypeLabel(vessel, lang) ||
      vessel.shipTypeLabel ||
      (vessel.shipType != null ? String(vessel.shipType) : "N/A");
    const nationality = nationalityFromMmsi(vessel.mmsi);
    const nationalityValue =
      lang === "en"
        ? `${nationality.flag ?? ""} ${nationality.nameEn}`.trim()
        : `${nationality.flag ?? ""} ${nationality.nameKo}`.trim();
    return (
      <div className="flex flex-col gap-4">
        <PanelHeader
          eyebrow={`AIS · ${categoryLabel}`}
          title={vessel.shipName || `MMSI ${vessel.mmsi}`}
          badge={typeLabel || "AIS"}
          onClose={onClose}
          footer={newsFooter}
        />
        <section className="grid grid-cols-2 gap-3">
          <Metric label="MMSI" value={vessel.mmsi} />
          <Metric label="유형" value={typeLabel} />
          <Metric label={lang === "en" ? "Flag" : "국적"} value={nationalityValue} />
          <Metric
            label="SOG"
            value={vessel.speedOverGround === null ? "N/A" : `${vessel.speedOverGround} kn`}
          />
          <Metric
            label="COG"
            value={vessel.courseOverGround === null ? "N/A" : vessel.courseOverGround.toString()}
          />
          <Metric
            label="Heading"
            value={vessel.trueHeading === null ? "N/A" : vessel.trueHeading.toString()}
          />
          <Metric label="구분" value={categoryLabel} />
        </section>
        <VesselPhotoBlock name={vessel.shipName} lang={lang} />
        <VesselNewsBlock names={[vessel.shipName]} pool={newsPool} lang={lang} />
        <section className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{t("analysisLivePosition")}</p>
          <dl className="mt-3 space-y-3 text-sm leading-6 text-cv-text2">
            <MetaRow label="좌표" value={`${vessel.lat}, ${vessel.lng}`} />
            <MetaRow label="수신 시각" value={vessel.timestamp || "N/A"} />
          </dl>
        </section>
        <p className="mt-auto text-xs leading-5 text-cv-text3">
          출처: MarineTraffic · AIS. 지정학 창은 군용, 지경학 창은 민간(화물·탱커·여객)을 표시합니다.
        </p>
      </div>
    );
  }

  if (selection.kind === "mil") {
    const ac = selection.item;
    const kind = classifyMilAircraft(ac);
    const isCivil = selection.traffic === "civil";
    // E-4B · VC-25 · Il-96PU 처럼 기종·콜사인만으로 가려지는 정부 지휘기·전용기 — 특별 배지
    const govCommand = isCivil
      ? null
      : classifyGovCommandAircraft({ type: ac.type, callsign: ac.callsign });
    const fmt = (v: number | null | undefined, suffix = "") =>
      v == null || !Number.isFinite(v) ? "N/A" : `${v}${suffix}`;
    const flags = ac.dbFlags ?? 0;
    const flagBits = [
      (flags & 1) === 1 ? "military" : null,
      (flags & 2) === 2 ? "interesting" : null,
      (flags & 4) === 4 ? "PIA" : null,
      (flags & 8) === 8 ? "LADD" : null,
    ].filter(Boolean);
    const nationality = nationalityForAircraft(ac.registration);
    const openSkyCountry = ac.originCountry?.trim() || null;
    const nationalityValue =
      nationality.code != null
        ? lang === "en"
          ? `${nationality.flag ?? ""} ${nationality.nameEn}`.trim()
          : `${nationality.flag ?? ""} ${nationality.nameKo}`.trim()
        : openSkyCountry ||
          (lang === "en" ? nationality.nameEn : nationality.nameKo);
    const routeValue =
      aircraftEnrichment.originIata || aircraftEnrichment.destIata
        ? `${aircraftEnrichment.originIata || "?"} → ${aircraftEnrichment.destIata || "?"}`
        : aircraftEnrichment.loading
          ? (lang === "en" ? "Looking up…" : "조회 중…")
          : "N/A";
    const fromOpenSky = Boolean(openSkyCountry) || ac.positionSource != null;
    return (
      <div className="flex flex-col gap-4">
        <PanelHeader
          eyebrow={
            isCivil
              ? fromOpenSky
                ? lang === "en"
                  ? "Aircraft tracking (OpenSky) · Civilian"
                  : "항공기 실시간 항적(OpenSky) · 민항기"
                : lang === "en"
                  ? "Aircraft tracking (ADS-B) · Civilian"
                  : "항공기 실시간 항적(ADS-B) · 민항기"
              : lang === "en"
                ? "Aircraft tracking (ADS-B) · Military"
                : "항공기 실시간 항적(ADS-B) · 군용"
          }
          title={ac.callsign || ac.hex.toUpperCase()}
          badge={
            govCommand
              ? `${milAircraftRoleLabel(kind, "ko")} · ${govCommand.label}`
              : milAircraftRoleLabel(kind, "ko")
          }
          onClose={onClose}
          footer={newsFooter}
        />
        {aircraftEnrichment.photoUrl ? (
          <a
            href={aircraftEnrichment.photoLink || undefined}
            target="_blank"
            rel="noreferrer"
            className="block overflow-hidden rounded-[3px] border border-cv-line/70 bg-cv-bg"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={aircraftEnrichment.photoUrl}
              alt={ac.registration || ac.hex}
              className="h-40 w-full object-cover"
              loading="lazy"
            />
            <p className="px-3 py-1.5 text-micro text-cv-text3">
              {lang === "en" ? "Photo · planespotters.net" : "사진 출처 · planespotters.net"}
            </p>
          </a>
        ) : null}
        <section
          className={`flex items-center gap-3 rounded-[3px] border px-3 py-2 text-sm text-cv-text2 ${
            isCivil
              ? "border-cv-info/50 bg-cv-info/10"
              : "border-cv-danger/50 bg-cv-danger/10"
          }`}
        >
          <span
            className="inline-block shrink-0"
            style={{ width: 36, height: 36 }}
            dangerouslySetInnerHTML={{
              __html: milAircraftIconSvg(kind.role, { width: 36, height: 36 }, {
                palette: isCivil ? "civil" : "military",
                cssSize: 36,
              }),
            }}
          />
          <span>
            {milAircraftRoleLabel(kind, "ko")}
            {ac.type ? ` · ${ac.type}` : ""}
            <span className="mt-0.5 block text-micro text-cv-text3">
              {isCivil
                ? fromOpenSky
                  ? "민간 운항 · 항공기 실시간 항적(OpenSky / ADS-B)"
                  : "민간 운항 · 군용(dbFlags&1) 제외 · 출처 ADS-B"
                : "탑다운 실루엣 · 출처 ADS-B"}
            </span>
          </span>
        </section>
        {govCommand ? (
          <section
            data-gov-command-badge={govCommand.class}
            data-gov-command-role={govCommand.role}
            className="rounded-[3px] border border-cv-warn/60 bg-cv-warn/10 p-3 text-sm text-cv-text2"
          >
            <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-warn">
              {lang === "en" ? "Government command · VIP aircraft" : "정부 지휘기 · 정부 전용기"}
            </p>
            <p className="mt-1 text-sm font-semibold text-cv-text">
              {lang === "en" ? govCommand.label : govCommand.labelKo}
              <span
                data-gov-command-role-badge
                className="ml-2 inline-block rounded-[2px] border border-cv-warn/60 px-1.5 py-0.5 font-mono text-micro text-cv-warn"
              >
                {govCommandRoleBadge(govCommand, lang)}
              </span>
            </p>
            <p className="mt-1 text-micro leading-relaxed text-cv-text3">
              {lang === "en" ? "Basis" : "분류 근거"}: {" "}
              {govCommand.evidence.map((ev) => ev.rule).join(" · ")}
              {govCommand.confidence === "callsign_only"
                ? lang === "en"
                  ? " (callsign only — not confirmed by aircraft type)"
                  : " (콜사인만으로 분류 — 기종 미확인)"
                : ""}
            </p>
            <p className="mt-1 text-micro leading-relaxed text-cv-text3">
              {lang === "en"
                ? "Classified from the aircraft type and callsign only. This does not establish the aircraft's mission."
                : "기종·콜사인만으로 가려낸 분류입니다. 기체의 임무를 단정하지 않습니다."}
            </p>
          </section>
        ) : null}
        {ac.emergency ? (
          <section className="rounded-[3px] border border-cv-danger/50 bg-cv-danger/10 p-3 text-sm text-cv-text2">
            Emergency: {ac.emergency}
          </section>
        ) : null}
        {ac.acasAdvisory ? (
          <section className="rounded-[3px] border border-cv-warn/50 bg-cv-warn/10 p-3 text-sm text-cv-text2">
            ACAS RA: {ac.acasAdvisory}
          </section>
        ) : null}
        <section className="grid grid-cols-2 gap-3">
          <Metric label="ICAO hex" value={ac.hex.toUpperCase()} />
          <Metric label="등록" value={ac.registration || "N/A"} />
          <Metric label={lang === "en" ? "Flag" : "국적"} value={nationalityValue} />
          <Metric
            label={lang === "en" ? "Origin country" : "등록국(항공기 실시간 항적)"}
            value={openSkyCountry || "N/A"}
          />
          <Metric label={lang === "en" ? "Route" : "출발→도착"} value={routeValue} />
          <Metric label="기종 (t)" value={ac.type || "N/A"} />
          <Metric label="Category" value={ac.category || "N/A"} />
          <Metric
            label={lang === "en" ? "On ground" : "지상"}
            value={
              ac.onGround == null ? "N/A" : ac.onGround ? (lang === "en" ? "Yes" : "예") : lang === "en" ? "No" : "아니오"
            }
          />
          <Metric label="고도 baro" value={fmt(ac.altitude, " ft")} />
          <Metric label="고도 geom" value={fmt(ac.altitudeGeom, " ft")} />
          <Metric label="GS" value={fmt(ac.groundSpeed, " kn")} />
          <Metric label="IAS" value={fmt(ac.indicatedAirspeed, " kn")} />
          <Metric label="TAS" value={fmt(ac.trueAirspeed, " kn")} />
          <Metric label="Mach" value={fmt(ac.mach)} />
          <Metric label="Track" value={fmt(ac.track != null ? Math.round(ac.track) : null, "°")} />
          <Metric
            label="True HDG"
            value={fmt(ac.trueHeading != null ? Math.round(ac.trueHeading) : null, "°")}
          />
          <Metric
            label="Mag HDG"
            value={fmt(ac.magHeading != null ? Math.round(ac.magHeading) : null, "°")}
          />
          <Metric label="수직속도" value={fmt(ac.baroRate, " fpm")} />
          <Metric label="스쿼크" value={ac.squawk || "N/A"} />
          <Metric
            label="Wind"
            value={
              ac.windSpeed != null
                ? `${ac.windSpeed} kn @ ${ac.windDirection ?? "?"}°`
                : "N/A"
            }
          />
        </section>
        {!isCivil ? (
          <VesselNewsBlock names={[ac.callsign, ac.registration]} pool={newsPool} lang={lang} />
        ) : null}
        <section className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{t("analysisDetail")}</p>
          <dl className="mt-3 space-y-3 text-sm leading-6 text-cv-text2">
            <MetaRow label="좌표" value={`${ac.lat.toFixed(4)}, ${ac.lng.toFixed(4)}`} />
            <MetaRow
              label="dbFlags"
              value={flagBits.length ? flagBits.join(", ") : String(ac.dbFlags ?? "N/A")}
            />
            <MetaRow
              label="Position source"
              value={
                ac.positionSource == null
                  ? "N/A"
                  : ({ 0: "ADS-B", 1: "ASTERIX", 2: "MLAT", 3: "FLARM" } as Record<
                      number,
                      string
                    >)[ac.positionSource] ?? String(ac.positionSource)
              }
            />
            <MetaRow label="Nav MCP alt" value={fmt(ac.navAltitudeMcp, " ft")} />
            <MetaRow
              label="Nav modes"
              value={ac.navModes?.length ? ac.navModes.join(", ") : "N/A"}
            />
            <MetaRow label="Seen" value={ac.seen != null ? `${ac.seen.toFixed(1)} s` : "N/A"} />
            <MetaRow
              label="Seen pos"
              value={ac.seenPos != null ? `${ac.seenPos.toFixed(1)} s` : "N/A"}
            />
            <MetaRow label="RSSI" value={fmt(ac.rssi)} />
            <MetaRow label="수신" value={ac.timestamp || "N/A"} />
          </dl>
        </section>
      </div>
    );
  }

  if (selection.kind !== "event") return null;

  const event = selection.item;
  const tier = event.eventTier ? TIER_LABELS[event.eventTier] : "미분류";
  const fresh = isFreshEvent(event);

  return (
    <div className="flex flex-col gap-4">
      <PanelHeader
        eyebrow={tier}
        title={`Event ${event.globalEventId}`}
        badge={fresh ? "최신 속보" : tier}
        onClose={onClose}
        footer={newsFooter}
      />
      <section className="grid grid-cols-2 gap-3">
        <Metric label="분류" value={tier} />
        <Metric label="Event Date" value={event.eventDate || "N/A"} />
        <Metric label="Country" value={event.country || "N/A"} />
        <Metric label="Goldstein" value={event.goldsteinScale?.toString() || "N/A"} />
      </section>
      <section className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4">
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{t("analysisEventMeta")}</p>
        <dl className="mt-3 space-y-3 text-sm leading-6 text-cv-text2">
          <MetaRow label="좌표" value={`${event.lat}, ${event.lng}`} />
          <MetaRow label="카테고리" value={event.category} />
          {(event.actor1Country || event.actor2Country) && (
            <MetaRow
              label="행위자"
              value={`${event.actor1Country || "?"} ↔ ${event.actor2Country || "?"}`}
            />
          )}
          <MetaRow label="수집 시각" value={event.createdAt ? formatDateTime(event.createdAt) : "N/A"} />
          <MetaRow label="출처 호스트" value={hostFromUrl(event.sourceUrl)} />
        </dl>
      </section>
      <section className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4">
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{t("analysisSourceLink")}</p>
        {event.sourceUrl ? (
          <a
            href={event.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-3 block break-all rounded-[2px] border border-cv-line/70 bg-cv-bg p-3 text-sm leading-6 text-cv-ok transition hover:border-cv-ok"
          >
            {event.sourceUrl}
          </a>
        ) : (
          <p className="mt-3 text-sm text-cv-text3">{t("analysisNoSourceUrl")}</p>
        )}
      </section>
      <p className="mt-auto text-xs leading-5 text-cv-text3">
        mock AI 요약은 제거했습니다. 실제 3줄 요약은 화이트리스트 뉴스/LLM 파이프라인을 붙인 뒤 다시 추가하는 영역입니다.
      </p>
    </div>
  );
}


/** 선박명으로 찾은 참고 사진 (위키미디어 커먼즈) — 이름이 쓸 만할 때만 */
function VesselPhotoBlock({ name, lang }: { name: string | null | undefined; lang: string }) {
  const [photo, setPhoto] = useState<ShipPhoto | null>(null);
  const key = usableVesselKey(name);
  useEffect(() => {
    setPhoto(null);
    if (!key || !name) return;
    const ac = new AbortController();
    void fetchShipPhotos(name, ac.signal).then((p) => {
      if (!ac.signal.aborted) setPhoto(p[0] ?? null);
    });
    return () => ac.abort();
  }, [key, name]);
  if (!photo) return null;
  return (
    <a
      href={photo.pageUrl}
      target="_blank"
      rel="noreferrer"
      className="block overflow-hidden rounded-[3px] border border-cv-line/70 bg-cv-bg"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.url} alt={name ?? ""} className="h-40 w-full object-cover" loading="lazy" />
      <p className="px-3 py-1.5 text-micro text-cv-text3">
        {lang === "en" ? "Reference photo · Wikimedia Commons" : "참고 사진 · 위키미디어 커먼즈"}
        {photo.artist ? ` · ${photo.artist}` : ""}
        {photo.license ? ` (${photo.license})` : ""}
      </p>
    </a>
  );
}

/** 이름이 제목에 나온 관련 기사 몇 건 — 없으면 아무것도 그리지 않는다 */
function VesselNewsBlock({
  names,
  pool,
  lang,
}: {
  names: ReadonlyArray<string | null | undefined>;
  pool: readonly NewsRef[];
  lang: string;
}) {
  const hits = useMemo(() => newsAboutVessel(names, pool), [names, pool]);
  if (hits.length === 0) return null;
  return (
    <section className="rounded-[3px] border border-cv-warn/50 bg-cv-warn/10 p-4">
      <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
        {lang === "en" ? "Related reports" : "관련 기사"}
      </p>
      <ul className="mt-2 space-y-2 text-sm leading-5 text-cv-text2">
        {hits.map((h) => (
          <li key={h.link}>
            <a href={h.link} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
              {h.title}
            </a>
            <span className="ml-1 text-micro text-cv-text3">
              {h.source} · {new Date(h.at).toISOString().slice(0, 10)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
