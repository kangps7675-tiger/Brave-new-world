import {
  formatAisMatchParagraph,
  matchIncidentToAis,
} from "@/lib/vesselIncidentMatch";
import type { AisVessel, TransportPath } from "@/data/geoTypes";

/**
 * UKMTO 사건 → 「검은 동그라미 빗금 박스」.
 *
 * 기존 dispute-zone(외곽선)/conflict-hatch(빗금) kind를 그대로 재사용한다.
 * GlobeDashboard의 pathColor 콜백이 `path.accentColor`를 최우선으로 쓰기 때문에
 * (air-raid-focus 포커스 박스와 동일 패턴) 신규 Layer/Source 없이 바로 렌더된다.
 *
 * 원(circle) 모양은 다각형 근사가 아니라 실제 단위원-직선 교차 계산으로 클리핑한다
 * (정규화 좌표 u,v ∈ [-1,1], u²+v²=1인 단위원 안에서 X자 빗금 직선을 교차시킨 뒤
 *  lat/lng로 환산 — 사각 박스 클리핑이었던 disputeHatch.ts의 hatchLines()와 다른 방식).
 */

export type UkmtoHatchIncident = {
  id: string;
  lat: number;
  lng: number;
  incidentTypeName: string;
  pinColour?: string | null;
  place?: string | null;
};

/** /api/ukmto 응답 항목 — 지도 렌더링 + 상세 텍스트 표시에 필요한 필드 전부 */
export type UkmtoIncidentPoint = {
  id: string;
  incidentNumber: number | null;
  incidentTypeName: string;
  pinColour: string | null;
  lat: number;
  lng: number;
  region: string | null;
  place: string | null;
  vesselName: string | null;
  vesselType: string | null;
  detail: string | null;
  utcDateOfIncident: string | null;
  /** UKMTO가 발표(게시)한 시각 */
  utcDateCreated?: string | null;
  /** 우리가 처음 확인한 시각 (새 사건만) */
  firstSeenAt?: string | null;
  /** 우리가 마지막으로 확인한 시각 */
  ingestedAt?: string | null;
  /**
   * 원천 좌표가 육지(예: #248 알제리 사하라)여서 detail·place로 해상 좌표를 복원한 경우.
   * 지도 핀은 복원한 lat·lng에 찍힌다(maritimeAlertCoords.ts).
   */
  coordRepaired?: boolean;
  /** 복원 전 원천 좌표 — 카드에 작게 표시한다 */
  rawLat?: number;
  rawLng?: number;
  /** 정말 복원할 수 없어 지도 핀만 숨긴다(목록·원문은 그대로) */
  pinHidden?: boolean;
};

/** 사건 유형별 기준 강도(0~1) — 1이 가장 진한 검정, 0에 가까울수록 흰색 */
const TYPE_SEVERITY: Record<string, number> = {
  Hijack: 1,
  Boarding: 0.95,
  Attack: 0.85,
  "Suspicious Activity": 0.45,
  Advisory: 0.2,
};

/** UKMTO 사건 유형 — KO UI용 표시명 (원문 EN 키 유지) */
const UKMTO_TYPE_LABEL_KO: Record<string, string> = {
  Hijack: "납치·하이재킹",
  Boarding: "무단 승선",
  Attack: "공격",
  "Suspicious Activity": "수상한 활동",
  Advisory: "주의보",
  Robbery: "강도",
  Theft: "절도",
  Kidnap: "납치",
  Piracy: "해적 행위",
  "Fired Upon": "피격",
  Approach: "접근",
  "Attempted Boarding": "승선 시도",
  "Sea Robbery": "해상 강도",
};

export function localizeUkmtoIncidentType(
  typeName: string | null | undefined,
  lang: "ko" | "en",
): string {
  const raw = typeName?.trim() || "";
  if (!raw) return lang === "en" ? "Maritime alert" : "해상 경보";
  if (lang === "en") return raw;
  return UKMTO_TYPE_LABEL_KO[raw] || UKMTO_TYPE_LABEL_KO[raw.replace(/\s+/g, " ")] || raw;
}

/** 흔한 해역·지명 표시용 — 없으면 원문 유지 */
const UKMTO_PLACE_KO: Array<[RegExp, string]> = [
  [/\bGulf of Aden\b/gi, "아덴만"],
  // Oman보다 먼저 — 뒤에 두면 "Gulf of Oman"이 "Gulf of 오만"이 된다
  [/\bGulf of Oman\b/gi, "오만만"],
  [/Gulf of\s+오만/g, "오만만"],
  [/\bRed Sea\b/gi, "홍해"],
  [/\bBab el[\s-]?Mandeb\b/gi, "바브엘만데브"],
  [/\bStrait of Hormuz\b/gi, "호르무즈 해협"],
  [/\bPersian Gulf\b/gi, "페르시아만"],
  [/\bArabian Gulf\b/gi, "아라비아만"],
  [/\bArabian Sea\b/gi, "아라비아해"],
  [/\bIndian Ocean\b/gi, "인도양"],
  [/\bSomalia\b/gi, "소말리아"],
  [/\bYemen\b/gi, "예멘"],
  [/\bOman\b/gi, "오만"],
  [/\bDjibouti\b/gi, "지부티"],
  [/\bOff\b/gi, "앞바다"],
];

/** 방위가 앞에 붙은 해역 — 「Southern Red Sea」가 「Southern 홍해」처럼 반한글로 깨지지 않게 통째로 옮긴다 */
const UKMTO_AREA_KO: Record<string, string> = {
  "red sea": "홍해",
  "gulf of aden": "아덴만",
  "gulf of oman": "오만만",
  "persian gulf": "페르시아만",
  "arabian gulf": "아라비아만",
  "arabian sea": "아라비아해",
  "indian ocean": "인도양",
};
const UKMTO_DIR_KO: Record<string, string> = {
  southern: "남부",
  northern: "북부",
  central: "중부",
  eastern: "동부",
  western: "서부",
};
const UKMTO_QUALIFIED_PLACE_RE =
  /\b(Southern|Northern|Central|Eastern|Western)\s+(Red Sea|Gulf of Aden|Gulf of Oman|Persian Gulf|Arabian Gulf|Arabian Sea|Indian Ocean)\b/gi;

export function localizeUkmtoPlaceText(
  text: string | null | undefined,
  lang: "ko" | "en",
): string {
  const raw = text?.trim() || "";
  if (!raw || lang === "en") return raw;
  let out = raw.replace(
    UKMTO_QUALIFIED_PLACE_RE,
    (_m, dir: string, area: string) => `${UKMTO_AREA_KO[area.toLowerCase()] ?? area} ${UKMTO_DIR_KO[dir.toLowerCase()] ?? dir}`,
  );
  for (const [re, ko] of UKMTO_PLACE_KO) out = out.replace(re, ko);
  return out.replace(/\s{2,}/g, " ").trim();
}

export function ukmtoIncidentSeverity(
  incident: Pick<UkmtoHatchIncident, "incidentTypeName" | "pinColour">,
): number {
  const base = TYPE_SEVERITY[incident.incidentTypeName] ?? 0.5;
  const pinBoost = incident.pinColour === "Red" ? 0.12 : 0;
  return Math.max(0.08, Math.min(1, base + pinBoost));
}

/** 강도 1(검정) → 0(흰색) 그레이스케일 */
function grayColor(severity: number, alpha: number): string {
  const g = Math.round(255 * (1 - severity));
  return `rgba(${g}, ${g}, ${g}, ${alpha})`;
}

/** 반경(도) — air-raid-focus와 비슷한 시·군 스케일 */
const RADIUS_DEG = 0.4;
const CIRCLE_SEGMENTS = 28;
/** 이 줌까지는 기본 반경, 그 위로는 줌인할수록 지리 반경을 더 빨리 줄인다 */
const SHRINK_FROM_ZOOM = 3;
/** 줌 +1마다 지리 반경이 2^-1.5배 — 지리 반경이 2^-1이면 화면 크기는 그대로이므로 화면에서도 작아진다 */
const SHRINK_PER_ZOOM = 1.5;
const MIN_RADIUS_DEG = 0.004;

/** 줌인할수록 작아지는 반경(도). 0.5줌 단위로 양자화해 줌 중 매 프레임 재생성을 피한다. */
export function ukmtoRadiusDegForZoom(zoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= SHRINK_FROM_ZOOM) return RADIUS_DEG;
  const q = Math.round(zoom * 2) / 2;
  return Math.max(MIN_RADIUS_DEG, RADIUS_DEG * 2 ** (-SHRINK_PER_ZOOM * (q - SHRINK_FROM_ZOOM)));
}

function lngRadiusFor(lat: number, radiusDeg: number): number {
  // 위도 보정 — 고위도일수록 경도 1도 폭이 좁아지므로 화면상 원에 가깝게 늘려줌
  return radiusDeg / Math.max(0.15, Math.cos((lat * Math.PI) / 180));
}

function circleOutlinePoints(lat: number, lng: number, radiusDeg: number): { lat: number; lng: number }[] {
  const lngRadius = lngRadiusFor(lat, radiusDeg);
  const points: { lat: number; lng: number }[] = [];
  for (let i = 0; i <= CIRCLE_SEGMENTS; i++) {
    const theta = (i / CIRCLE_SEGMENTS) * Math.PI * 2;
    points.push({
      lat: lat + radiusDeg * Math.sin(theta),
      lng: lng + lngRadius * Math.cos(theta),
    });
  }
  return points;
}

/**
 * 원 내부로 클리핑된 X(크로스) 빗금.
 * 정규화 단위원 좌표(u,v)에서 "/" 는 u-v=c, "\" 는 u+v=c 직선.
 * 둘 다 u²+v²=1 대입 시 2u²-2cu+(c²-1)=0 → u=(c±√(2-c²))/2 로 동일한 형태.
 * |c|>√2 면 원과 안 만나므로 스킵.
 */
function circleHatchSegments(lat: number, lng: number, radiusDeg: number): { lat: number; lng: number }[][] {
  const lngRadius = lngRadiusFor(lat, radiusDeg);
  const lines: { lat: number; lng: number }[][] = [];
  const step = 0.36;

  for (let c = -1.42; c <= 1.42; c += step) {
    const disc = 2 - c * c;
    if (disc <= 0.0001) continue;
    const sq = Math.sqrt(disc);

    // "/" 방향: u - v = c
    {
      const u1 = (c + sq) / 2;
      const v1 = u1 - c;
      const u2 = (c - sq) / 2;
      const v2 = u2 - c;
      lines.push([
        { lat: lat + v1 * radiusDeg, lng: lng + u1 * lngRadius },
        { lat: lat + v2 * radiusDeg, lng: lng + u2 * lngRadius },
      ]);
    }
    // "\" 방향: u + v = c
    {
      const u1 = (c + sq) / 2;
      const v1 = c - u1;
      const u2 = (c - sq) / 2;
      const v2 = c - u2;
      lines.push([
        { lat: lat + v1 * radiusDeg, lng: lng + u1 * lngRadius },
        { lat: lat + v2 * radiusDeg, lng: lng + u2 * lngRadius },
      ]);
    }
  }
  return lines;
}

function makePath(
  id: string,
  name: string | null,
  points: { lat: number; lng: number }[],
  kind: TransportPath["kind"],
  accentColor: string,
): TransportPath {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return {
    id,
    kind,
    name,
    scalerank: 1,
    lengthKm: null,
    accentColor,
    bbox: {
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
      minLng: Math.min(...lngs),
      maxLng: Math.max(...lngs),
    },
    points,
  };
}

export function ukmtoIncidentToHatchPaths(
  incident: UkmtoHatchIncident,
  radiusDeg: number = RADIUS_DEG,
): TransportPath[] {
  if (!Number.isFinite(incident.lat) || !Number.isFinite(incident.lng)) return [];
  const severity = ukmtoIncidentSeverity(incident);
  const outlineColor = grayColor(severity, 0.92);
  const hatchColor = grayColor(severity, Math.max(0.35, severity * 0.75));
  const label = incident.place || incident.incidentTypeName;

  const outline = makePath(
    `ukmto-zone-${incident.id}`,
    label,
    circleOutlinePoints(incident.lat, incident.lng, radiusDeg),
    "dispute-zone",
    outlineColor,
  );

  const hatches = circleHatchSegments(incident.lat, incident.lng, radiusDeg).map((segment, i) =>
    makePath(`ukmto-hatch-${incident.id}-${i}`, label, segment, "conflict-hatch", hatchColor),
  );

  return [outline, ...hatches];
}

export function isUkmtoHatchPath(path: TransportPath): boolean {
  return path.id.startsWith("ukmto-zone-") || path.id.startsWith("ukmto-hatch-");
}

/**
 * path.id → 사건 id. 외곽선 `ukmto-zone-${id}`, 빗금 `ukmto-hatch-${id}-${i}`.
 */
export function ukmtoIncidentIdFromPath(path: { id: string }): string | null {
  if (path.id.startsWith("ukmto-zone-")) return path.id.slice("ukmto-zone-".length);
  if (path.id.startsWith("ukmto-hatch-")) {
    const rest = path.id.slice("ukmto-hatch-".length);
    const lastDash = rest.lastIndexOf("-");
    if (lastDash === -1) return rest;
    const suffix = rest.slice(lastDash + 1);
    return /^\d+$/.test(suffix) ? rest.slice(0, lastDash) : rest;
  }
  return null;
}

export function findUkmtoIncident(
  incidents: UkmtoIncidentPoint[],
  path: { id: string },
): UkmtoIncidentPoint | null {
  const id = ukmtoIncidentIdFromPath(path);
  if (!id) return null;
  return incidents.find((i) => i.id === id) ?? null;
}

export type UkmtoBriefingContent = {
  title: string;
  paragraphs: string[];
  lat: number;
  lng: number;
  incidentId: string;
};

export function buildUkmtoBriefingContent(
  incident: UkmtoIncidentPoint,
  lang: "ko" | "en",
  /** 현재 수신 중인 AIS — 있으면 선박 교차 대조 문단을 붙인다 (비어 있으면 생략) */
  aisVessels?: AisVessel[],
): UkmtoBriefingContent {
  const content = buildUkmtoBriefingBase(incident, lang);
  if (!aisVessels || aisVessels.length === 0) return content;
  const matches = matchIncidentToAis(
    {
      id: incident.id,
      lat: incident.lat,
      lng: incident.lng,
      vesselName: incident.vesselName,
      vesselType: incident.vesselType,
      utcDateOfIncident: incident.utcDateOfIncident,
    },
    aisVessels,
  );
  const paragraphs = [...content.paragraphs];
  // 선박 줄(2번째) 바로 뒤에 붙인다
  paragraphs.splice(2, 0, formatAisMatchParagraph(matches, lang, aisVessels.length));
  return { ...content, paragraphs };
}

function buildUkmtoBriefingBase(
  incident: UkmtoIncidentPoint,
  lang: "ko" | "en",
): UkmtoBriefingContent {
  const placeRaw =
    incident.place?.trim() ||
    incident.region?.trim() ||
    "";
  const place =
    localizeUkmtoPlaceText(placeRaw, lang) ||
    (lang === "en" ? "Reported location" : "보고 위치");
  const typeName = localizeUkmtoIncidentType(incident.incidentTypeName, lang);
  const vessel =
    [incident.vesselName, incident.vesselType].filter(Boolean).join(" · ") || null;
  const when = incident.utcDateOfIncident?.trim() || null;
  const detailRaw = incident.detail?.trim() || null;
  const detail =
    detailRaw && lang === "ko"
      ? localizeUkmtoPlaceText(detailRaw, "ko")
      : detailRaw;
  const num =
    incident.incidentNumber != null && Number.isFinite(incident.incidentNumber)
      ? String(incident.incidentNumber)
      : null;

  if (lang === "en") {
    return {
      title: `UKMTO · ${typeName}`,
      paragraphs: [
        `UKMTO maritime alert · ${typeName} near ${place}.`,
        vessel ? `Vessel: ${vessel}.` : "Vessel identity not confirmed in this feed.",
        when ? `UTC time of incident: ${when}.` : "Incident time not stated.",
        detail ||
          "Treat as an advisory signal from UKMTO reporting; verify against primary sources before operational use.",
        ...(incident.coordRepaired
          ? [`Source coordinates (${incident.rawLat}, ${incident.rawLng}) fell on land; the map pin is placed at the sea position read from this detail line.`]
          : []),
        num ? `UKMTO incident № ${num}.` : "Incident number not assigned in this feed.",
      ],
      lat: incident.lat,
      lng: incident.lng,
      incidentId: incident.id,
    };
  }

  return {
    title: `UKMTO · ${typeName}`,
    paragraphs: [
      `UKMTO 해상 경보 · ${place} 인근 ${typeName}.`,
      vessel ? `선박: ${vessel}.` : "선박 신원은 이 피드만으로 확정되지 않습니다.",
      when ? `사건 시각(UTC): ${when}.` : "사건 시각은 명시되지 않았습니다.",
      detail ||
        "UKMTO 보고 신호로 취급하고, 작전에 쓰기 전 1차 출처로 교차확인하세요.",
      ...(incident.coordRepaired
        ? [`원천 좌표(위도 ${incident.rawLat}, 경도 ${incident.rawLng})가 육지로 잘못 들어와, 상세 문구의 위치대로 해상 좌표를 보정해 지도에 찍었습니다.`]
        : []),
      num ? `UKMTO 사건 번호 ${num}.` : "사건 번호는 이 피드에 없습니다.",
    ],
    lat: incident.lat,
    lng: incident.lng,
    incidentId: incident.id,
  };
}
