/**
 * 전장 사건 상세 카드 데이터 — 「드론 피격 · 공습·포격 · 교전」.
 *
 * 2026-12-27 필성 지시:
 *  · 클릭하면 flyTo 없이 상세 카드 — 머리말 · 일시 · 지역 · 실제 사건 요약 · 공식 출처 링크.
 *  · 「드론에 관한 것들도 같이 나오는거야」 — 원본 데이터에 실제로 있는 드론 관련 세부만 표시.
 *  · 원본에 없는 필드는 절대 추측/지어내지 말고 생략하거나 「미확인」으로 표기(극단적 팩트주의).
 *
 * 순수 계산만 둔다(React·DOM 없음).
 */

import type { ConflictEventHtmlMarker } from "@/lib/conflictEvents/buildLayer";
import { CONFLICT_CATEGORY_LABEL, CONFLICT_THEATER_LABEL } from "@/lib/conflictEvents/categoryKeywords";
import { confidenceLabel } from "@/lib/conflictEvents/confidence";
import type { EuropeDroneIncidentHtmlMarker, RussiaStrikeIncidentHtmlMarker } from "@/components/globe/types";
import { DRONE_INCIDENT_KIND_LABEL } from "@/data/europeDroneIncursionSeed";
import { RUSSIA_STRIKE_KIND_LABEL } from "@/data/russiaStrikeIncidentsSeed";
import { warEventHeading } from "@/lib/warEventMarker";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsSpotItem } from "@/lib/newsSpotCluster";

export type WarEventFact = {
  labelKo: string;
  labelEn: string;
  valueKo: string;
  valueEn: string;
};

export type WarEventSourceLink = {
  name: string;
  url: string | null;
  occurredAt: string | null;
  title: string | null;
};

export type WarEventDetail = {
  id: string;
  /** 머리말 — 드론 피격 / 공습·포격 / 교전 / 전장 사건 */
  headingKo: string;
  headingEn: string;
  /** 사건 유형 코드(드론·공습 등) */
  category: string;
  titleKo: string;
  titleEn: string;
  regionKo: string | null;
  regionEn: string | null;
  occurredAt: string | null;
  bodyKo: string;
  bodyEn: string;
  facts: WarEventFact[];
  sources: WarEventSourceLink[];
  lat: number;
  lng: number;
  /** 이 사건이 드론 피격 유형인가 — 카드에서 「드론 세부」를 강조 */
  isDrone: boolean;
};

function fmtTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

/** 통합 전장 이벤트(보도 클러스터) → 상세 카드 */
export function warEventDetailFromCluster(
  marker: ConflictEventHtmlMarker,
  lang: LabelLanguage,
): WarEventDetail {
  void lang;
  const heading = warEventHeading(marker.category);
  const cat = CONFLICT_CATEGORY_LABEL[marker.category] ?? { ko: marker.category, en: marker.category };
  const theater =
    marker.theater && CONFLICT_THEATER_LABEL[marker.theater]
      ? CONFLICT_THEATER_LABEL[marker.theater]
      : null;
  const n = marker.sources.length;
  const facts: WarEventFact[] = [
    {
      labelKo: "사건 유형",
      labelEn: "Event type",
      valueKo: cat.ko,
      valueEn: cat.en,
    },
    {
      labelKo: "전장",
      labelEn: "Theater",
      valueKo: theater ? theater.ko : "미분류",
      valueEn: theater ? theater.en : "Unclassified",
    },
    {
      labelKo: "보도 출처",
      labelEn: "Sources",
      valueKo: n > 0 ? `${n}곳` : "미확인",
      valueEn: n > 0 ? `${n} source${n === 1 ? "" : "s"}` : "Unconfirmed",
    },
    {
      labelKo: "신뢰도",
      labelEn: "Confidence",
      valueKo: confidenceLabel(marker.confidence, "ko"),
      valueEn: confidenceLabel(marker.confidence, "en"),
    },
    {
      labelKo: "최초 확인",
      labelEn: "First seen",
      valueKo: fmtTime(marker.firstSeenAt) ?? "미확인",
      valueEn: fmtTime(marker.firstSeenAt) ?? "Unconfirmed",
    },
    {
      labelKo: "마지막 확인",
      labelEn: "Last confirmed",
      valueKo: fmtTime(marker.lastConfirmedAt) ?? "미확인",
      valueEn: fmtTime(marker.lastConfirmedAt) ?? "Unconfirmed",
    },
  ];
  // 드론 사건이면 원본 데이터에 드론 세부 필드가 있는지만 확인한다 — 없으면 「미확인」으로 솔직히
  if (marker.category === "drone") {
    facts.push(
      {
        labelKo: "드론 기종",
        labelEn: "Drone model",
        valueKo: "미확인 (원본에 기종 미기재)",
        valueEn: "Unconfirmed (not in source)",
      },
      {
        labelKo: "발사 수 · 요격 수",
        labelEn: "Launched · intercepted",
        valueKo: "미확인 (원본에 수치 없음)",
        valueEn: "Unconfirmed (no counts in source)",
      },
    );
  }
  return {
    id: `war-event-${marker.clusterId}`,
    headingKo: heading.ko,
    headingEn: heading.en,
    category: marker.category,
    titleKo: marker.titleKo,
    titleEn: marker.titleEn,
    regionKo: theater?.ko ?? null,
    regionEn: theater?.en ?? null,
    occurredAt: marker.lastConfirmedAt || marker.firstSeenAt || null,
    bodyKo: marker.bodyKo,
    bodyEn: marker.bodyEn,
    facts,
    sources: marker.sources.map((s) => ({
      name: s.name,
      url: s.url,
      occurredAt: s.occurredAt,
      title: s.title,
    })),
    lat: marker.lat,
    lng: marker.lng,
    isDrone: marker.category === "drone",
  };
}

/** 유럽 드론 피격(시드 + GDELT) → 상세 카드 */
export function warEventDetailFromEuropeDrone(
  incident: EuropeDroneIncidentHtmlMarker,
  lang: LabelLanguage,
): WarEventDetail {
  const heading = warEventHeading("drone");
  const kind = DRONE_INCIDENT_KIND_LABEL[incident.kind] ?? { ko: incident.kind, en: incident.kind };
  const occurred =
    fmtTime(incident.occurredAt ?? null) ??
    (lang === "en" ? incident.dateEn ?? "Unconfirmed" : incident.dateKo ?? "미확인");
  const facts: WarEventFact[] = [
    {
      labelKo: "사건 유형",
      labelEn: "Event type",
      valueKo: kind.ko,
      valueEn: kind.en,
    },
    {
      labelKo: "일시",
      labelEn: "When",
      valueKo: occurred,
      valueEn: occurred,
    },
    {
      labelKo: "지역",
      labelEn: "Region",
      valueKo: incident.titleKo,
      valueEn: incident.titleEn,
    },
    // 아래는 원본에 수치가 있을 때만 실제 값을 싣는다 — 없으면 「미확인」
    ...(typeof incident.droneCount === "number"
      ? [
          {
            labelKo: "드론 수",
            labelEn: "Drones",
            valueKo: `${incident.droneCount}기`,
            valueEn: `${incident.droneCount}`,
          },
        ]
      : [
          {
            labelKo: "드론 수 · 기종",
            labelEn: "Drone count · model",
            valueKo: "미확인 (원본에 기종·수치 미기재)",
            valueEn: "Unconfirmed (model/count not in source)",
          },
        ]),
  ];
  const sources: WarEventSourceLink[] = [];
  if (incident.sourceUrl) {
    sources.push({
      name: incident.provenance === "live-only" && incident.gdeltSourceUrl ? "GDELT" : "원문 출처",
      url: incident.sourceUrl,
      occurredAt: incident.occurredAt ?? null,
      title: lang === "en" ? incident.titleEn : incident.titleKo,
    });
  }
  if (incident.gdeltSourceUrl && incident.gdeltSourceUrl !== incident.sourceUrl) {
    sources.push({
      name: "GDELT",
      url: incident.gdeltSourceUrl,
      occurredAt: incident.occurredAt ?? null,
      title: lang === "en" ? incident.titleEn : incident.titleKo,
    });
  }
  return {
    id: `war-event-${incident.id}`,
    headingKo: heading.ko,
    headingEn: heading.en,
    category: "drone",
    titleKo: incident.titleKo,
    titleEn: incident.titleEn,
    regionKo: incident.titleKo,
    regionEn: incident.titleEn,
    occurredAt: incident.occurredAt ?? null,
    bodyKo: incident.bodyKo,
    bodyEn: incident.bodyEn,
    facts,
    sources,
    lat: incident.lat,
    lng: incident.lng,
    isDrone: true,
  };
}

/**
 * 우크라 → 러시아(점령지 포함) 본토 타격(공개 보도 앵커 + GDELT 최신 속보) → 상세 카드.
 * 러시아는 실시간 방공 경보를 공개하지 않으므로 궤적·탄착은 「미확인」으로 둔다.
 * 시드 앵커만 남은 경우(라이브 GDELT 없음)는 「앵커만 (최근 24h GDELT 없음)」으로 솔직하게 표시한다.
 */
export function warEventDetailFromRussiaStrike(
  incident: RussiaStrikeIncidentHtmlMarker,
  lang: LabelLanguage,
): WarEventDetail {
  const kind = RUSSIA_STRIKE_KIND_LABEL[incident.kind] ?? { ko: incident.kind, en: incident.kind };
  const occurred = fmtTime(incident.occurredAt ?? null);
  const basisKo =
    incident.provenance === "live-only"
      ? "GDELT 속보 매칭 (라이브)"
      : incident.provenance === "seed-source"
        ? "시드 앵커에 1차 출처"
        : "앵커만 (최근 24h GDELT 없음)";
  const basisEn =
    incident.provenance === "live-only"
      ? "GDELT headline match (live)"
      : incident.provenance === "seed-source"
        ? "Primary source on seed anchor"
        : "Anchor only (no fresh GDELT in 24 h)";
  const facts: WarEventFact[] = [
    { labelKo: "사건 유형", labelEn: "Event type", valueKo: kind.ko, valueEn: kind.en },
    { labelKo: "지역", labelEn: "Location", valueKo: incident.titleKo, valueEn: incident.titleEn },
    {
      labelKo: "일시",
      labelEn: "When",
      valueKo: occurred ?? "미확인 (원본에 시각 없음)",
      valueEn: occurred ?? "Unconfirmed (no time in source)",
    },
    { labelKo: "표시 근거", labelEn: "Basis", valueKo: basisKo, valueEn: basisEn },
    {
      labelKo: "궤적 · 탄착",
      labelEn: "Trajectory · impact",
      valueKo: "미확인 (러시아는 실시간 방공 경보를 공개하지 않음)",
      valueEn: "Unconfirmed (Russia publishes no live air-defence feed)",
    },
  ];
  const sources: WarEventSourceLink[] = [];
  if (incident.gdeltSourceUrl) {
    sources.push({
      name: "GDELT",
      url: incident.gdeltSourceUrl,
      occurredAt: incident.occurredAt ?? null,
      title: lang === "en" ? incident.titleEn : incident.titleKo,
    });
  }
  return {
    id: `war-event-${incident.id}`,
    headingKo: "우크라 → 러시아 타격",
    headingEn: "Ukraine → Russia strike",
    category: incident.kind,
    titleKo: incident.titleKo,
    titleEn: incident.titleEn,
    regionKo: incident.titleKo,
    regionEn: incident.titleEn,
    occurredAt: incident.occurredAt ?? null,
    bodyKo: `${incident.bodyKo} · 보도 · 미확인`,
    bodyEn: `${incident.bodyEn} · reported · unverified`,
    facts,
    sources,
    lat: incident.lat,
    lng: incident.lng,
    isDrone: incident.kind === "drone",
  };
}

/**
 * 전장 사건 마커의 원형 숫자 배지(겹친 출처 수 N) → 우측 사이드바 목록 N개.
 * 배지 숫자(marker.sources.length)와 목록 길이가 **정확히 같다** — 거르거나 더하지 않는다.
 * 각 행: 유형 머리말 · 시각 · 제목 · 출처 이름/링크. 원본에 없는 값은 null(지어내지 않음).
 */
export function conflictClusterSourceItems(
  marker: ConflictEventHtmlMarker,
  en: boolean,
): NewsSpotItem[] {
  const heading = warEventHeading(marker.category);
  const headingText = en ? heading.en : heading.ko;
  const fallbackAt = Date.parse(marker.lastConfirmedAt || marker.firstSeenAt);
  const ms = (iso: string | null | undefined): number => {
    const t = iso ? Date.parse(iso) : Number.NaN;
    return Number.isFinite(t) ? t : Number.isFinite(fallbackAt) ? fallbackAt : Date.now();
  };
  return marker.sources.map((s) => ({
    id: `${marker.clusterId}:${s.id}`,
    heading: headingText,
    title: s.title || (en ? "(untitled)" : "(제목 없음)"),
    at: ms(s.occurredAt),
    place: s.channel,
    source: s.name,
    verdict: null,
    verdictKey: null,
    independentCount: null,
    vetted: false,
    tier: typeof s.trustTier === "number" && Number.isFinite(s.trustTier) ? s.trustTier : null,
    url: s.url,
    hasCoords: true,
  }));
}
