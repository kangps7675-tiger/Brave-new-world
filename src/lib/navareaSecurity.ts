import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import {
  militaryZoneMetaLine,
  militaryZoneShapeSummary,
  militaryZoneWindowLabel,
  type MilitaryWarningZone,
} from "@/lib/militaryZonePolygons";
import { navalCountryLabel, navalKindLabel } from "@/lib/maritime/navalActivity";
import { classifyLaunchHazardText } from "@/lib/globalMissileWatch";
import {
  LAUNCH_HAZARD_DISCLAIMER,
  launchHazardAuthority,
  launchHazardCardTitle,
  launchHazardGeometryLabel,
  launchHazardWindowLabel,
  launchHazardWordingLabel,
  type LaunchHazardZone,
} from "@/lib/launchHazardZones";

/** 중·러 훈련 · 북한 미사일 등 안보 직결 NAVAREA */
export type NavareaSecurityKind = "exercise" | "missile" | "other-security";

/** 항행경보 상투 문구 — "VESSELS ARE ADVISED TO EXERCISE EXTREME CAUTION". 판정 전에 지운다. */
const EXERCISE_CAUTION_BOILERPLATE_RE = /\bEXERCISE\s+(?:(?:EXTREME|DUE|REASONABLE|GREAT)\s+)?CAUTION\b/gi;

/**
 * 훈련·사격 경보 표지.
 * `AMMUNITION`은 단독으로 보지 않는다 — "AMMUNITION DUMPING/REMOVAL" 같은 민간 정리·잔해 공고가
 * 군사훈련으로 분류됐다. 사격·훈련 문맥이 붙을 때(`AMMUNITION FIRING`, `LIVE AMMUNITION`)만 훈련으로 본다.
 */
const EXERCISE_RE =
  /\b(GUNNERY|GUN\s*FIRE|LIVE\s*FIRE|FIRING|EXERCISE|NAVAL\s*EXERCISE|MILITARY\s*EXERCISE|TORPEDO|ASW|ANTI[\s-]?SUBMARINE|GUNNERY\s*EXERCISE|LIVE\s+AMMUNITION|AMMUNITION\s+(?:FIRING|PRACTICE|EXERCISE|EXERCISES|TRAINING|TEST(?:S|ING)?))\b/i;

const MISSILE_RE =
  /\b(MISSILE|ROCKET|BALLISTIC|ICBM|IRBM|SRBM|SPACE\s*LAUNCH|LAUNCH\s*WINDOW|RE[\s-]?ENTRY|FALLING\s*OBJECT)\b/i;

export function classifyNavareaSecurity(
  feature: Pick<NavareaFeaturePoint, "description" | "areaHint">,
): NavareaSecurityKind | null {
  // 상투 문구를 먼저 지운다 — 이게 남으면 사고·기뢰·표류 경보가 전부 "훈련"이 된다.
  const blob = `${feature.areaHint}\n${feature.description}`.replace(EXERCISE_CAUTION_BOILERPLATE_RE, " ");
  // 글로벌 탄도미사일 · 발사체 낙하 · 재진입 · 위험구역 키워드(globalMissileWatch)까지 미사일 위험으로 본다.
  if (MISSILE_RE.test(blob) || classifyLaunchHazardText(blob) != null) return "missile";
  if (EXERCISE_RE.test(blob)) return "exercise";
  return null;
}

export function isSecurityCriticalNavarea(
  feature: Pick<NavareaFeaturePoint, "description" | "areaHint">,
): boolean {
  return classifyNavareaSecurity(feature) != null;
}

export type NavareaBriefingContent = {
  title: string;
  paragraphs: string[];
  lat: number;
  lng: number;
  featureId: string;
  kind: NavareaSecurityKind;
};

function featureCoords(feature: NavareaFeaturePoint): { lat: number; lng: number } | null {
  if (
    typeof feature.lat === "number" &&
    typeof feature.lng === "number" &&
    Number.isFinite(feature.lat) &&
    Number.isFinite(feature.lng)
  ) {
    return { lat: feature.lat, lng: feature.lng };
  }
  const g = feature.geometry;
  if (g.type === "Point") {
    const [lng, lat] = g.coordinates;
    if (typeof lat === "number" && typeof lng === "number") return { lat, lng };
  }
  if (g.type === "LineString" && g.coordinates[0]) {
    const [lng, lat] = g.coordinates[0];
    if (typeof lat === "number" && typeof lng === "number") return { lat, lng };
  }
  if (g.type === "Polygon" && g.coordinates[0]?.[0]) {
    const [lng, lat] = g.coordinates[0][0];
    if (typeof lat === "number" && typeof lng === "number") return { lat, lng };
  }
  return null;
}

function kindLabel(kind: NavareaSecurityKind, lang: LabelLanguage): string {
  if (lang === "en") {
    if (kind === "missile") return "Missile / launch hazard";
    if (kind === "exercise") return "Military exercise / gunnery";
    return "Navigational security warning";
  }
  if (kind === "missile") return "미사일·발사 위험 해역";
  if (kind === "exercise") return "군사 훈련·사격 해역";
  return "항행 안보 경보";
}

/** NAVAREA 공식 EN TXT → KO 표시용 용어·지명 치환 */
const NAVAREA_PHRASE_KO: Array<[RegExp, string]> = [
  [/\bGUNNERY\s*EXERCISE\b/gi, "사격 훈련"],
  [/\bLIVE\s*FIRE\b/gi, "실사격"],
  [/\bGUN\s*FIRE\b/gi, "함포 사격"],
  [/\bNAVAL\s*EXERCISE\b/gi, "해상 훈련"],
  [/\bMILITARY\s*EXERCISE\b/gi, "군사 훈련"],
  [/\bEXERCISE\b/gi, "훈련"],
  [/\bFIRING\b/gi, "사격"],
  [/\bMISSILE\b/gi, "미사일"],
  [/\bROCKET\b/gi, "로켓"],
  [/\bBALLISTIC\b/gi, "탄도"],
  [/\bSPACE\s*LAUNCH\b/gi, "우주발사"],
  [/\bLAUNCH\s*WINDOW\b/gi, "발사 창"],
  [/\bRE[\s-]?ENTRY\b/gi, "재진입"],
  [/\bFALLING\s*OBJECT\b/gi, "낙하물"],
  [/\bHAZARDOUS\b/gi, "위험"],
  [/\bDANGER\s*AREA\b/gi, "위험 구역"],
  [/\bPROHIBITED\b/gi, "금지"],
  [/\bCANCELLED\b/gi, "취소됨"],
  [/\bIN[\s-]?FORCE\b/gi, "유효"],
  [/\bYellow\s*Sea\b/gi, "황해"],
  [/\bEast\s*China\s*Sea\b/gi, "동중국해"],
  [/\bSouth\s*China\s*Sea\b/gi, "남중국해"],
  [/\bSea\s*of\s*Japan\b/gi, "동해"],
  [/\bEast\s*Sea\b/gi, "동해"],
  [/\bPacific\s*Ocean\b/gi, "태평양"],
  [/\bNorth\s*Korea\b/gi, "북한"],
  [/\bSouth\s*Korea\b/gi, "한국"],
  [/\bJapan\b/gi, "일본"],
  [/\bChina\b/gi, "중국"],
  [/\bRussia\b/gi, "러시아"],
  [/\bNM\b/g, "해리"],
  [/\bUTC\b/g, "UTC"],
];

export function localizeNavareaDisplayText(
  text: string | null | undefined,
  lang: LabelLanguage,
): string {
  const raw = text?.replace(/\s+/g, " ").trim() || "";
  if (!raw || lang === "en") return raw;
  let out = raw;
  for (const [re, ko] of NAVAREA_PHRASE_KO) out = out.replace(re, ko);
  return out.replace(/\s{2,}/g, " ").trim();
}

/** 본문에서 브리프용 짧은 문장 뽑기 */
function summarizeBody(description: string, maxLen = 280): string {
  const one = description.replace(/\s+/g, " ").trim();
  if (one.length <= maxLen) return one;
  return `${one.slice(0, maxLen - 1)}…`;
}

export function buildNavareaBriefingContent(
  feature: NavareaFeaturePoint,
  lang: LabelLanguage,
): NavareaBriefingContent | null {
  const coords = featureCoords(feature);
  if (!coords) return null;
  const kind = classifyNavareaSecurity(feature) ?? "other-security";
  const areaRaw = feature.areaHint || "";
  const area =
    localizeNavareaDisplayText(areaRaw, lang) ||
    (lang === "en" ? "Reported waters" : "보고 해역");
  const when = feature.date?.trim() || null;
  const body = localizeNavareaDisplayText(
    summarizeBody(feature.description),
    lang,
  );
  // NAVAREA XI(일본 해상보안청) 탄도미사일·발사체 경보가 한반도 주변 해역이면 북한 특화 맥락을 한 줄 덧붙인다.
  // 어느 쪽이 쐈는지는 경보 본문이 말하지 않으면 단정하지 않는다.
  const koreaMissileWarning =
    feature.region === "XI" &&
    kind === "missile" &&
    coords.lat >= 33 &&
    coords.lat <= 43 &&
    coords.lng >= 122 &&
    coords.lng <= 133;
  const dprkNoteKo =
    "한반도 주변 해역의 탄도미사일·발사체 경보입니다. 북한 발사·연소·낙하 가능성은 있으나 직접 인과는 미확인입니다.";
  const dprkNoteEn =
    "Ballistic missile or launch hazard warning in waters around the Korean Peninsula. A North Korean launch, combustion or splash is possible; a direct link is unconfirmed.";

  if (lang === "en") {
    return {
      title: `NAVAREA ${feature.region} · ${kindLabel(kind, lang)}`,
      paragraphs: [
        `In-force navigational warning ${feature.id} · ${area}.`,
        kind === "missile"
          ? "Treat as a missile/launch splash or hazard zone until cancelled."
          : "Treat as an active military exercise / gunnery closure until cancelled.",
        when ? `Message time (UTC): ${when}.` : "Message time not stated.",
        body || "Full text not available in this snapshot.",
        ...(koreaMissileWarning ? [dprkNoteEn] : []),
        "Official JHOD/NGA text — verify against primary sources before operational use.",
      ],
      lat: coords.lat,
      lng: coords.lng,
      featureId: feature.id,
      kind,
    };
  }

  return {
    title: `NAVAREA ${feature.region} · ${kindLabel(kind, lang)}`,
    paragraphs: [
      `유효 항행경보 ${feature.id} · ${area}.`,
      kind === "missile"
        ? "미사일·발사체 낙하지·위험 구역으로 보고 만료·취소될 때까지 유의하세요."
        : "군사 훈련·사격 폐쇄 해역으로 보고 만료·취소될 때까지 유의하세요.",
      when ? `메시지 시각(UTC): ${when}.` : "메시지 시각은 명시되지 않았습니다.",
      body || "본문 스냅샷이 비어 있습니다.",
      ...(koreaMissileWarning ? [dprkNoteKo] : []),
      "JHOD/NGA 공식 TXT 기반 — 작전에 쓰기 전 1차 출처로 교차확인하세요.",
    ],
    lat: coords.lat,
    lng: coords.lng,
    featureId: feature.id,
    kind,
  };
}

/**
 * 군사훈련 통제구역 클릭 → 양피지 브리프.
 *
 * 국가·경보 번호·훈련/통제 내용·발효 일시를 위에서부터 차례로 적는다.
 * 원문에 없는 수행 주체는 "명시 없음"으로 남기고, 국가를 못 붙이면 관할 구역만 쓴다.
 */
export function buildMilitaryZoneBriefingContent(
  zone: MilitaryWarningZone,
  lang: LabelLanguage,
): NavareaBriefingContent | null {
  const center = zone.center;
  if (!center) return null;
  const country =
    zone.country === "UNKNOWN"
      ? lang === "en"
        ? "Unattributed"
        : "국가 미상"
      : navalCountryLabel(zone.country, lang);
  const kind = navalKindLabel(zone.kind, lang);
  const actorNote =
    zone.attribution === "stated-country"
      ? lang === "en"
        ? ` Named in the text as ${zone.statedName ?? "this country"}; the exercising actor is not stated.`
        : ` 원문 표기는 ${zone.statedName ?? "해당 국가"}이며, 훈련 주체는 명시되지 않았습니다.`
      : "";
  const jurisdiction =
    zone.country === "UNKNOWN"
      ? lang === "en"
        ? `Jurisdiction NAVAREA ${zone.region}${zone.waters ? ` · ${zone.waters}` : ""}.`
        : `관할은 NAVAREA ${zone.region}${zone.waters ? ` · ${zone.waters}` : ""}입니다.`
      : "";
  const where = [zone.waters, zone.region ? `NAVAREA ${zone.region}` : null]
    .filter(Boolean)
    .join(" · ");
  const shape = militaryZoneShapeSummary(zone, lang);
  const window = militaryZoneWindowLabel(zone, lang);
  const meta = militaryZoneMetaLine(zone, lang);

  if (lang === "en") {
    return {
      title: `${country} · ${kind}`,
      paragraphs: [
        `Warning ${zone.id}${where ? ` · ${where}` : ""}.`,
        `${kind}${shape ? ` · ${shape}` : ""}.${actorNote}${jurisdiction}`,
        `In force ${window}${zone.schedule.note ? ` (${zone.schedule.note})` : ""}.${meta ? ` ${meta}.` : ""}`,
        zone.activityLine ?? "Activity line not stated in the warning text.",
        "Official JHOD/NGA navigational warning text — verify against the primary message before operational use.",
      ],
      lat: center.lat,
      lng: center.lng,
      featureId: zone.id,
      kind: zone.kind === "missile-test" ? "missile" : "exercise",
    };
  }

  return {
    title: `${country} · ${kind}`,
    paragraphs: [
      `경보 ${zone.id}${where ? ` · ${where}` : ""}.`,
      `${kind}${shape ? ` · ${shape}` : ""}.${actorNote}${jurisdiction}`,
      `발효 ${window}${zone.schedule.note ? ` (${zone.schedule.note})` : ""}.${meta ? ` ${meta}.` : ""}`,
      zone.activityLine ?? "경보 본문에 활동 문장이 없습니다.",
      "JHOD/NGA 공식 항행경보 원문 기반 — 작전에 쓰기 전 1차 출처로 교차확인하세요.",
    ],
    lat: center.lat,
    lng: center.lng,
    featureId: zone.id,
    kind: zone.kind === "missile-test" ? "missile" : "exercise",
  };
}

/**
 * 미사일·발사체 낙하 위험구역 클릭 → 양피지 브리프.
 *
 * 기관·경보 번호·발효 시각·실제 도형 종류·원문을 차례로 적고, 마지막에
 * “발사·피격 여부는 공식 확인 전 단정하지 않는다”는 짧은 면책을 붙인다.
 */
export function buildLaunchHazardBriefingContent(
  zone: LaunchHazardZone,
  lang: LabelLanguage,
): NavareaBriefingContent | null {
  if (zone.lat == null || zone.lng == null) return null;
  const excerpt =
    zone.description.length > 480 ? `${zone.description.slice(0, 477)}…` : zone.description;
  const wording = launchHazardWordingLabel(zone.kind, lang === "en" ? "en" : "ko");

  if (lang === "en") {
    return {
      title: launchHazardCardTitle(zone, "en"),
      paragraphs: [
        `Official navigational-warning / NOTAM launch-hazard notice ${zone.warningId}.`,
        `Issuing authority: ${launchHazardAuthority(zone, "en")}.`,
        `Time: ${launchHazardWindowLabel(zone, "en")}.`,
        `Shape: ${launchHazardGeometryLabel(zone, "en")}. ${wording}.`,
        excerpt || "Full text not available in this snapshot.",
        LAUNCH_HAZARD_DISCLAIMER.en,
      ],
      lat: zone.lat,
      lng: zone.lng,
      featureId: zone.id,
      kind: "missile",
    };
  }

  return {
    title: launchHazardCardTitle(zone, "ko"),
    paragraphs: [
      `공식 항행경고·NOTAM 발사·낙하 위험구역 공고 ${zone.warningId}.`,
      `발행 기관: ${launchHazardAuthority(zone, "ko")}.`,
      `시각: ${launchHazardWindowLabel(zone, "ko")}.`,
      `도형: ${launchHazardGeometryLabel(zone, "ko")}. ${wording}.`,
      excerpt || "본문 스냅샷이 비어 있습니다.",
      LAUNCH_HAZARD_DISCLAIMER.ko,
    ],
    lat: zone.lat,
    lng: zone.lng,
    featureId: zone.id,
    kind: "missile",
  };
}

/** UKMTO — 동의 창을 띄울 고위협 유형 */
const UKMTO_OFFER_TYPES = new Set(["Hijack", "Boarding", "Attack"]);

export function isUkmtoOfferWorthy(incidentTypeName: string): boolean {
  return UKMTO_OFFER_TYPES.has(incidentTypeName);
}
