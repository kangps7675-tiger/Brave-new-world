/**
 * UKMTO 공식 공문 A4 모달의 표시 값 — 순수 코드.
 *
 * 「검증된 것만, 없는 필드는 미확인」 규칙:
 *  - 값이 비었거나 해석할 수 없으면 지어내지 않고 「미확인」으로 적는다
 *  - 원문 본문(detail)은 한 글자도 바꾸지 않고 그대로 싣는다
 *  - 원문 링크는 실제 http(s) 주소가 있을 때만 돌려준다
 */

import {
  localizeUkmtoIncidentType,
  localizeUkmtoPlaceText,
  type UkmtoIncidentPoint,
} from "@/lib/ukmtoHatch";
import { safeHttpUrl } from "@/lib/safeHttpUrl";

export type UkmtoA4Lang = "ko" | "en";

export type UkmtoA4SpecField = {
  key: string;
  label: string;
  value: string;
  /** 값 아래에 작게 붙는 사실 메모 (예: 좌표 보정) */
  note?: string | null;
};

function unconfirmed(lang: UkmtoA4Lang): string {
  return lang === "en" ? "Unconfirmed" : "미확인";
}

/** ISO/UTC 문자열을 「YYYY-MM-DD HH:MM UTC」로. 해석 불가면 원문 그대로, 비면 null */
export function formatUkmtoUtc(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return raw;
  return `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** 위경도 표기 — 유한한 숫자일 때만, 아니면 null */
export function formatUkmtoLatLng(lat: number | null | undefined, lng: number | null | undefined): string | null {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

/**
 * UKMTO 원문으로 나가는 링크 — 피드 항목에 실제 http(s) 주소가 들어 있을 때만.
 * 지금 라이브 피드에는 URL 필드가 없으므로 보통 null이고, 그때는 링크를 그리지 않는다.
 */
export function resolveUkmtoOfficialUrl(incident: UkmtoIncidentPoint): string | null {
  const extra = incident as UkmtoIncidentPoint & {
    url?: unknown;
    sourceUrl?: unknown;
    link?: unknown;
  };
  const raw =
    (typeof extra.url === "string" && extra.url) ||
    (typeof extra.sourceUrl === "string" && extra.sourceUrl) ||
    (typeof extra.link === "string" && extra.link) ||
    "";
  return safeHttpUrl(raw);
}

export type UkmtoA4HeaderModel = {
  /** 사건 참조 번호 — 없으면 null (화면에서 「미확인」) */
  ref: string | null;
  /** 피드가 준 실제 유형 값 (예: Attack) — 번역하지 않는다 */
  typeRaw: string;
  /** 읽기용 유형 (한국어 화면에서만 다를 수 있다) */
  typeLabel: string;
  issuedUtc: string | null;
  occurredUtc: string | null;
};

export function buildUkmtoA4Header(incident: UkmtoIncidentPoint, lang: UkmtoA4Lang): UkmtoA4HeaderModel {
  const num =
    incident.incidentNumber != null && Number.isFinite(incident.incidentNumber)
      ? String(incident.incidentNumber)
      : null;
  const typeRaw = incident.incidentTypeName?.trim() || unconfirmed(lang);
  return {
    ref: num,
    typeRaw,
    typeLabel: localizeUkmtoIncidentType(incident.incidentTypeName, lang),
    issuedUtc: formatUkmtoUtc(incident.utcDateCreated),
    occurredUtc: formatUkmtoUtc(incident.utcDateOfIncident),
  };
}

export function buildUkmtoA4SpecRows(
  incident: UkmtoIncidentPoint,
  lang: UkmtoA4Lang,
): UkmtoA4SpecField[] {
  const none = unconfirmed(lang);

  const placeRaw = [incident.place?.trim(), incident.region?.trim()].filter(
    (v, i, arr): v is string => Boolean(v) && arr.indexOf(v) === i,
  );
  const place =
    placeRaw.length > 0
      ? lang === "ko"
        ? placeRaw.map((p) => localizeUkmtoPlaceText(p, "ko")).join(" · ")
        : placeRaw.join(" · ")
      : none;

  const latlng = formatUkmtoLatLng(incident.lat, incident.lng);
  const coordNote = incident.coordRepaired
    ? lang === "en"
      ? `Source coordinates (${incident.rawLat}, ${incident.rawLng}) fell on land; the sea position was restored from the detail text.`
      : `원천 좌표(위도 ${incident.rawLat}, 경도 ${incident.rawLng})가 육지로 들어와, 상세 문구의 위치대로 해상 좌표를 보정했습니다.`
    : null;

  const vesselName = incident.vesselName?.trim() || null;
  const vesselType = incident.vesselType?.trim() || null;
  const vesselValue =
    vesselName || vesselType
      ? [vesselName ?? none, vesselType].filter(Boolean).join(" · ")
      : lang === "en"
        ? "Unconfirmed — UKMTO withholds vessel names"
        : "미확인 — UKMTO는 선박명을 공개하지 않습니다";

  const asOfRaw = incident.ingestedAt?.trim() || incident.firstSeenAt?.trim() || incident.utcDateCreated?.trim() || null;

  return [
    { key: "area", label: lang === "en" ? "AREA" : "해역", value: place },
    {
      key: "position",
      label: lang === "en" ? "POSITION (LAT, LNG)" : "좌표 (위도, 경도)",
      value: latlng ?? none,
      note: coordNote,
    },
    { key: "vessel", label: lang === "en" ? "VESSEL / STATUS" : "선박 / 상태", value: vesselValue },
    {
      key: "pin",
      label: lang === "en" ? "PIN COLOUR" : "표식",
      value: incident.pinColour?.trim() || none,
    },
    {
      key: "asOf",
      label: lang === "en" ? "AS OF" : "기준 시각",
      value: formatUkmtoUtc(asOfRaw) ?? none,
    },
    {
      key: "source",
      label: lang === "en" ? "SOURCE" : "출처",
      value: "UKMTO (UK Royal Navy)",
    },
  ];
}

/** 원문 본문 — 가공하지 않은 detail 그대로. 없으면 null */
export function rawUkmtoDetail(incident: UkmtoIncidentPoint): string | null {
  const raw = incident.detail?.trim();
  return raw ? raw : null;
}
