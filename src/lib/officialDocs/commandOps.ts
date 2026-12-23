import { matchGazetteer } from "@/lib/geo/gazetteer";
import { militaryOpsRelevant } from "@/lib/officialDocs/commandFeeds";
import { defenseOpsRelevant, spokespersonRelevant } from "@/lib/officialDocs/defenseRelevance";
import { defensePlaceOf } from "@/lib/officialDocs/defensePlaces";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";

/**
 * 군 발표문에 **명시된** 작전·교전지역을 지구본 마커로 옮긴다.
 *
 * 지키는 것
 *  - 좌표를 지어내지 않는다. 앱의 검증된 지명 사전(`lib/geo/gazetteer`)에 있는 지명이
 *    제목·요약에 실제로 나올 때만 그 항목의 좌표를 쓴다. 없으면 null이다.
 *  - 미군 사령부·군종·국방부 피드(또는 같은 .gov·.mil 발행처) 문서만 본다.
 *  - 작전·전개·훈련·타격·요격·자산 이동과 닿지 않는 글(기념식·인사·복지)은 마커로 만들지 않는다.
 *  - 같은 지명은 가장 최근 문서 하나로 묶는다.
 */

export type MilitaryDocLocation = {
  placeId: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  precision: "city" | "region" | "country";
};

export type MilitaryOpMarker = MilitaryDocLocation & {
  docId: string;
  title: string;
  titleKo?: string;
  titleEn?: string;
  url: string;
  publishedAt: string | null;
  feed: string;
  agency: string;
};

const MILITARY_HOST_RE =
  /(?:^|\.)(?:pacom|eucom|africom|southcom|centcom|cybercom|spacecom|stratcom|northcom|socom|usfk|usfj|spaceforce|navy|af|marines|uscg)\.mil$|(?:^|\.)(?:war|defense)\.gov$|(?:^|\.)europeafrica\.army\.mil$|(?:^|\.)dvidshub\.net$/i;

/** 미군 외 주요국 군·국방부·정부 대변인·국영통신의 공식 문서 (2026-12-21 추가) */
const GLOBAL_DEFENSE_HOST_RE =
  /(?:^|\.)(?:mod\.go\.jp|mnd\.gov\.tw|mnd\.go\.kr|jcs\.mil\.kr|bmvg\.de|bundeswehr\.de|defensa\.gob\.es|regjeringen\.no|kaitseministeerium\.ee|mil\.ee|mod\.gov\.lv|mod\.gov\.cn|mfa\.gov\.cn|fmprc\.gov\.cn|mofcom\.gov\.cn|kcna\.kp|kremlin\.ru|nato\.int|defense\.gouv\.fr|difesa\.it|defensie\.nl|forsvarsmakten\.se|mapn\.ro|mod\.gov\.in|mfa\.ir|mfa\.gov\.kr|unikorea\.go\.kr|kantei\.go\.jp|mofa\.gov\.tw|mofa\.go\.jp|tass\.com|gov\.pl)$/i;

function hostOfUrl(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** 주요국 국방부·정부 대변인·국영통신 문서인가(미군 사령부 규칙 밖) */
export function isGlobalDefenseDocSource(doc: Pick<PolledDoc, "url">): boolean {
  const host = hostOfUrl(doc.url);
  return Boolean(host) && GLOBAL_DEFENSE_HOST_RE.test(host);
}

/** 미군 사령부·군종·국방부 또는 주요국 군·국방부·정부 대변인이 낸 공식 문서인가 */
export function isMilitaryDocSource(doc: Pick<PolledDoc, "url" | "feed"> & { agency?: string }): boolean {
  const host = hostOfUrl(doc.url);
  if (host && (MILITARY_HOST_RE.test(host) || GLOBAL_DEFENSE_HOST_RE.test(host))) return true;
  // govdelivery로 배포되는 해안경비대(USCG) 구역 소식 — 발행처 표시가 해안경비대인 것만
  if (/(?:^|\.)public\.govdelivery\.com$/i.test(host) && /coast guard|해안경비대/i.test(`${doc.feed} ${doc.agency ?? ""}`)) return true;
  return false;
}

function docText(doc: Pick<PolledDoc, "title" | "summary" | "titleEn" | "summaryEn" | "titleKo" | "summaryKo">): string {
  return [doc.title, doc.summary, doc.titleEn, doc.summaryEn, doc.titleKo, doc.summaryKo]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(" ");
}

/**
 * 문서 제목·요약에 명시된 지명 하나를 고른다. 검증된 지명 사전에 없으면 null(좌표 없음).
 * 가장 구체적인 지명(도시 > 해역·지역 > 국가)을 고르는 `matchGazetteer`를 그대로 쓴다.
 */
export function militaryDocLocation(
  doc: Pick<PolledDoc, "title" | "summary" | "titleEn" | "summaryEn" | "titleKo" | "summaryKo">,
): MilitaryDocLocation | null {
  const text = docText(doc);
  if (!text.trim()) return null;
  const entry = matchGazetteer(text);
  if (entry) {
    return {
      placeId: entry.id,
      nameKo: entry.ko,
      nameEn: entry.en,
      lat: entry.lat,
      lng: entry.lng,
      precision: entry.precision,
    };
  }
  // 가제티어 기본 별칭으로 못 찾는 현지 표기(臺海·尖閣·독도·Ostsee·발트해 등)는 방어부 발표문 지명 매핑으로 보충한다
  const local = defensePlaceOf(
    doc.title ?? "",
    [doc.summary, doc.titleEn, doc.summaryEn, doc.titleKo, doc.summaryKo].filter((part): part is string => Boolean(part && part.trim())).join(" "),
  );
  if (!local) return null;
  return {
    placeId: local.id,
    nameKo: local.nameKo,
    nameEn: local.nameEn,
    lat: local.lat,
    lng: local.lng,
    precision: "region",
  };
}

/**
 * 최근 군 관련 공식 문서에서 지구본 마커 목록을 만든다. 같은 지명은 가장 최근 글 하나만 남긴다.
 * `maxAgeDays`는 발행일이 확인되는 문서에만 건다(발행일 미상은 버리지 않는다).
 */
export function militaryOpMarkersOf(
  docs: readonly PolledDoc[],
  opts: { now?: number; maxAgeDays?: number; limit?: number } = {},
): MilitaryOpMarker[] {
  const now = opts.now ?? Date.now();
  const maxAgeMs = (opts.maxAgeDays ?? 10) * 86_400_000;
  const limit = opts.limit ?? 24;
  const rows: MilitaryOpMarker[] = [];
  for (const doc of docs) {
    if (!isMilitaryDocSource(doc)) continue;
    const summaryText = `${doc.summary ?? ""} ${doc.summaryEn ?? ""} ${doc.summaryKo ?? ""}`;
    const relevant =
      militaryOpsRelevant(doc.title, summaryText) ||
      (isGlobalDefenseDocSource(doc) && (defenseOpsRelevant(doc.title, summaryText) || spokespersonRelevant(doc.title, summaryText)));
    if (!relevant) continue;
    const loc = militaryDocLocation(doc);
    if (!loc) continue;
    const at = Date.parse(doc.publishedAt ?? "");
    if (Number.isFinite(at) && now - at > maxAgeMs) continue;
    rows.push({
      ...loc,
      docId: doc.id,
      title: doc.title,
      titleKo: doc.titleKo,
      titleEn: doc.titleEn,
      url: doc.url,
      publishedAt: doc.publishedAt ?? null,
      feed: doc.feed,
      agency: doc.agency ?? "",
    });
  }
  rows.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  const out: MilitaryOpMarker[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const key = row.placeId;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
    if (out.length >= limit) break;
  }
  return out;
}

/** 마커 좌표가 화면 클릭 좌표와 같은 자리인지(지구본 flyTo로 들어온 좌표에 파동을 울릴 때) */
export function isSameOperationPoint(a: { lat: number; lng: number }, b: { lat: number; lng: number }): boolean {
  return Math.abs(a.lat - b.lat) < 0.05 && Math.abs(a.lng - b.lng) < 0.05;
}
