import { liveuaConfirmedStrike, type LiveuaStrikeKind } from "@/lib/liveuamap/confirmedStrike";
import { strikeBlast, type StrikeBlastKind } from "@/lib/strikeBlast";
import type { StrikeText } from "@/lib/liveuamap/confirmedStrike";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";
import type { NewfeedsAttackPoint } from "@/lib/newfeeds";
import { resolveNewsCoords } from "@/lib/news/newsStreamMapTags";
import type { NewsStreamItem } from "@/lib/news/types";
import { resolveStrikePlace } from "@/lib/strikePlaceMatch";
import { liveuaEventSourceLabel } from "@/lib/liveuamap/sourceLabel";
import { strikeFacilityFor, type StrikeFacilityTag } from "@/lib/strikeFacility";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";

/**
 * 지구 전역 공습 불꽃 — 드론·미사일·유도폭탄·공습·로켓·포격·폭발이 실제로 떨어진 곳.
 * 출처는 셋: liveuamap 속보, NewFeeds 공격 분류(이란·걸프·중동 일대), RSS 뉴스(지명을 좌표로 풀 수 있는 것).
 * 같은 사건은 한 번만 찍고, 가장 최신 것부터 상한까지 둔다.
 */
export type StrikeOrigin = "liveuamap" | "telegram" | "newfeeds" | "rss" | "ukmto";

/** 불꽃의 종류. 드론·미사일·유도폭탄은 기존 판별, 공습·로켓·포격·폭발은 `strikeBlast`가 정한다 */
export type StrikeFlameKind = LiveuaStrikeKind | StrikeBlastKind;

/** 기존 판별(드론·미사일·유도폭탄)을 먼저 보고, 아니면 공습·로켓·포격·폭발 판별을 본다 */
function strikeHit(event: StrikeText): { kind: StrikeFlameKind } | null {
  return liveuaConfirmedStrike(event) ?? strikeBlast(event);
}

/** 실제로 무언가가 떨어지거나 터진 사건 글인가 — 속보에 물리 근거를 대조할지 가를 때 쓴다 */
export function isStrikeEventText(event: StrikeText): boolean {
  return strikeHit(event) !== null;
}

export type StrikeFlame = {
  id: string;
  lat: number;
  lng: number;
  title: string;
  /** 큰 양피지에 싣는 사건 설명 */
  body: string;
  kind: StrikeFlameKind;
  region: string;
  publishedAt: string;
  origin: StrikeOrigin;
  /** 출처 줄 — NewFeeds는 약관상 출처를 반드시 표기한다 */
  source: string;
  /** 원문 링크 */
  url?: string;
  /** 항구·정유소·터미널 등 감시 시설을 맞힌 경우 (strikeFacility.ts) */
  facility?: StrikeFacilityTag | null;
  /** 지도 라벨용 — 화면 언어로 고른 "시설 · 종류" (GlobeDashboard 에서 채움) */
  facilityLabel?: string;
  /** 확인 상태(확인·유력·단독·자료 없음). 속보 데스크와 같은 판정 — GlobeDashboard가 채운다 */
  verdict?: FlashVerdict;
};

/** 불꽃으로 남기는 기간 — 세 출처 모두 48시간 안의 사건은 전부 찍는다 */
export const STRIKE_FLAME_WINDOW_MS = 48 * 3_600_000;
const NEWFEEDS_MAX_AGE_MS = STRIKE_FLAME_WINDOW_MS;
const RSS_MAX_AGE_MS = STRIKE_FLAME_WINDOW_MS;
/** 한 화면에 올리는 불꽃 상한 — 48시간치가 잘리지 않을 만큼 넉넉히 */
export const STRIKE_FLAME_MAX = 600;

export function flamesFromLiveua(
  events: readonly LiveuamapEvent[],
  ko: boolean,
  now: number = Date.now(),
): StrikeFlame[] {
  const out: StrikeFlame[] = [];
  for (const ev of events) {
    const hit = strikeHit(ev);
    if (!hit || !Number.isFinite(ev.lat) || !Number.isFinite(ev.lng)) continue;
    const at = Date.parse(ev.publishedAt);
    if (Number.isFinite(at) && (now - at > STRIKE_FLAME_WINDOW_MS || at > now + 3_600_000)) continue;
    out.push({
      id: ev.id,
      lat: ev.lat,
      lng: ev.lng,
      title: ko ? ev.titleKo?.trim() || ev.title : ev.title,
      body: ko ? ev.bodyKo?.trim() || ev.body : ev.body,
      kind: hit.kind,
      region: ev.regionId,
      publishedAt: ev.publishedAt,
      // 텔레그램 경보에서 온 타격은 그 채널을 출처로 적는다(Liveuamap으로 뭉뚱그리지 않는다)
      origin: ev.origin === "telegram" ? "telegram" : "liveuamap",
      source: liveuaEventSourceLabel(ev),
      url: ev.sourceUrl,
    });
  }
  return out;
}

export function flamesFromNewfeeds(
  attacks: readonly NewfeedsAttackPoint[],
  now: number = Date.now(),
): StrikeFlame[] {
  const out: StrikeFlame[] = [];
  for (const a of attacks) {
    if (!Number.isFinite(a.lat) || !Number.isFinite(a.lng)) continue;
    const at = a.publishedAt ? Date.parse(a.publishedAt) : Number.NaN;
    if (!Number.isFinite(at) || now - at > NEWFEEDS_MAX_AGE_MS || at > now + 3_600_000) continue;
    const hit = strikeHit({
      title: a.title,
      body: a.summary,
      tags: [a.category],
      lat: a.lat,
      lng: a.lng,
    });
    if (!hit) continue;
    out.push({
      id: `nf:${a.id}`,
      lat: a.lat,
      lng: a.lng,
      title: a.title,
      body: a.summary,
      kind: hit.kind,
      region: a.region || "newfeeds",
      publishedAt: a.publishedAt!,
      origin: "newfeeds",
      source: `NewFeeds · ${a.sourceName}`,
      url: a.sourceUrl ?? undefined,
    });
  }
  return out;
}

/** UKMTO는 거의 "unknown projectile"이라고 쓴다. 드론·미사일 단어가 없어도 맞았다는 문장이면 불꽃으로 본다. */
const UKMTO_HIT_RE = /\b(?:struck|hit|hits|impacted)\b/i;
const UKMTO_WEAPON_RE = /\b(?:projectiles?|drones?|uavs?|missiles?|rockets?|explosions?|exploded|blasts?)\b/i;
/**
 * 맞지 않았다는 표현만 거른다. UKMTO 경보는 끝에 "report any suspicious activity" 안내를 늘 붙이고,
 * 선원 상태가 "unconfirmed"인 경우도 많아서 이 두 낱말은 거르는 데 쓰지 않는다.
 */
const UKMTO_VETO_RE = /\b(?:intercept(?:ed|ion)?|shot down|missed|near miss|did not (?:hit|strike))\b/i;
const UKMTO_DRONE_RE = /\b(?:drones?|uavs?)\b/i;

/** UKMTO `Attack` 경보 중 선박이 발사체·드론·미사일에 맞았다고 적힌 것. 종류를 모르면 "미상 발사체"로 둔다. */
export function flamesFromUkmto(
  incidents: readonly UkmtoIncidentPoint[],
  now: number = Date.now(),
): StrikeFlame[] {
  const out: StrikeFlame[] = [];
  for (const u of incidents) {
    if (u.incidentTypeName !== "Attack") continue;
    if (!Number.isFinite(u.lat) || !Number.isFinite(u.lng)) continue;
    const detail = u.detail?.trim() ?? "";
    if (!UKMTO_HIT_RE.test(detail) || !UKMTO_WEAPON_RE.test(detail) || UKMTO_VETO_RE.test(detail)) continue;
    const when = u.utcDateOfIncident ?? u.utcDateCreated ?? null;
    const at = when ? Date.parse(when) : Number.NaN;
    if (!Number.isFinite(at) || now - at > STRIKE_FLAME_WINDOW_MS || at > now + 3_600_000) continue;
    const vessel = [u.vesselType, u.vesselName].filter(Boolean).join(" ");
    out.push({
      id: `ukmto:${u.id}`,
      lat: u.lat,
      lng: u.lng,
      title: `UKMTO${u.incidentNumber != null ? ` #${u.incidentNumber}` : ""} · ${u.place ?? u.region ?? "Attack"}${vessel ? ` · ${vessel}` : ""}`,
      body: detail,
      kind: UKMTO_DRONE_RE.test(detail) ? "drone" : "missile",
      region: u.region ?? "ukmto",
      publishedAt: new Date(at).toISOString(),
      origin: "ukmto",
      source: "UKMTO",
    });
  }
  return out;
}

/** 기본 사전에서 나라 이름으로만 잡힌 경우 — 나라 한가운데에 불꽃을 찍게 되므로 더 좁은 지점이 있으면 그쪽을 쓴다 */
const COUNTRY_LEVEL = new Set(["Iran", "Syria", "Lebanon", "Yemen", "Iraq"]);

/**
 * 기사 → 타격 좌표. 기본 지명 사전(우크라 경보 구역·이스라엘·중동 수도)에
 * 불꽃 전용 사전(러시아 본토·흑해·카스피해·이란 내륙·걸프·초승달)을 더한다.
 * 전용 사전에서 "맞은 곳"이 뚜렷하면 그걸 먼저, 아니면 기본 사전의 도시, 그다음 전용 사전.
 */
export function resolveStrikeCoords(item: NewsStreamItem): { lat: number; lng: number; label: string } | null {
  const strike =
    resolveStrikePlace(item.title ?? "") ??
    (() => {
      const s = resolveStrikePlace(item.summary ?? "");
      return s && s.score >= 2 ? s : null;
    })();
  if (strike && strike.score >= 2) return strike;
  const base = resolveNewsCoords(item);
  if (base && !COUNTRY_LEVEL.has(base.label)) return base;
  return strike ?? base;
}

/**
 * RSS 뉴스 — 제목·요약에서 지명을 좌표로 풀 수 있고, 드론·미사일이 실제로 맞았다고 읽히는 건만.
 * 지명을 못 푸는 기사는 불꽃이 될 수 없다(좌표를 지어내지 않는다).
 */
export function flamesFromNews(
  items: readonly NewsStreamItem[],
  ko: boolean,
  now: number = Date.now(),
): StrikeFlame[] {
  const out: StrikeFlame[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const at = Date.parse(item.pubDate);
    if (!Number.isFinite(at) || now - at > RSS_MAX_AGE_MS || at > now + 3_600_000) continue;
    const coords = resolveStrikeCoords(item);
    if (!coords) continue;
    const hit = strikeHit({
      title: item.title,
      body: item.summary ?? "",
      titleKo: item.titleKo,
      bodyKo: item.bodyKo,
      tags: [],
      lat: coords.lat,
      lng: coords.lng,
    });
    if (!hit) continue;
    out.push({
      id: `rss:${item.id}`,
      lat: coords.lat,
      lng: coords.lng,
      title: ko ? item.titleKo?.trim() || item.title : item.title,
      body: ko ? item.bodyKo?.trim() || item.summary || "" : item.summary || "",
      kind: hit.kind,
      region: item.theater,
      publishedAt: new Date(at).toISOString(),
      origin: "rss",
      source: `RSS · ${item.publisher || item.source}`,
      url: item.link,
    });
  }
  return out;
}

const KM_PER_DEG = 111;
const SAME_EVENT_WINDOW_MS = 12 * 3_600_000;
const SAME_EVENT_RADIUS_KM = 30;

/**
 * 같은 사건 판정 — 시간과 위치. `b`의 위도로 경도 거리를 보정하는 기존 식 그대로다.
 * 비교마다 Date.parse·cos를 다시 풀지 않도록 미리 구한 시각과 cos 값을 받는다.
 */
function sameEventAt(
  a: StrikeFlame,
  aAt: number,
  b: StrikeFlame,
  bAt: number,
  cosBLat: number,
): boolean {
  if (Math.abs(aAt - bAt) > SAME_EVENT_WINDOW_MS) return false;
  const dLat = (a.lat - b.lat) * KM_PER_DEG;
  const dLng = (a.lng - b.lng) * KM_PER_DEG * cosBLat;
  return Math.hypot(dLat, dLng) < SAME_EVENT_RADIUS_KM;
}

/**
 * 같은 사건(30km 안 · 12시간 안)이 여러 출처에 있으면 앞 그룹 것만 남긴다 — 순서가 곧 우선순위.
 * 결과는 최신순, 상한까지.
 *
 * `kept.slice(0, base).some(...)`의 O(N²) 비교를 줄이기 위해 앞 그룹에서 남긴 불꽃을
 * 12시간 시각 버킷으로 나눠 둔다. 같은 사건은 12시간 안에만 겹치므로 같은 버킷과 앞뒤
 * 버킷만 보면 결과가 기존과 정확히 같다. 시각을 못 읽는 항목(NaN)은 기존 규칙상 시간
 * 조건을 통과하므로 따로 모아 늘 함께 본다.
 */
export function mergeStrikeFlames(groups: StrikeFlame[][], max = STRIKE_FLAME_MAX): StrikeFlame[] {
  const kept: StrikeFlame[] = [];
  const keptAt: number[] = [];
  const byBucket = new Map<number, number[]>();
  const unknownTime: number[] = [];

  const pushKept = (flame: StrikeFlame, at: number) => {
    const index = kept.length;
    kept.push(flame);
    keptAt.push(at);
    if (!Number.isFinite(at)) {
      unknownTime.push(index);
      return;
    }
    const key = Math.floor(at / SAME_EVENT_WINDOW_MS);
    const list = byBucket.get(key);
    if (list) list.push(index);
    else byBucket.set(key, [index]);
  };

  for (const group of groups) {
    const base = kept.length;
    for (const f of group) {
      const fAt = Date.parse(f.publishedAt);
      const cosLat = Math.cos((f.lat * Math.PI) / 180);
      let duplicate = false;
      if (!Number.isFinite(fAt)) {
        for (let i = 0; i < base; i += 1) {
          if (sameEventAt(kept[i]!, keptAt[i]!, f, fAt, cosLat)) {
            duplicate = true;
            break;
          }
        }
      } else {
        const key = Math.floor(fAt / SAME_EVENT_WINDOW_MS);
        for (let k = key - 1; k <= key + 1 && !duplicate; k += 1) {
          const list = byBucket.get(k);
          if (!list) continue;
          for (const index of list) {
            if (index >= base) continue;
            if (sameEventAt(kept[index]!, keptAt[index]!, f, fAt, cosLat)) {
              duplicate = true;
              break;
            }
          }
        }
        if (!duplicate) {
          for (const index of unknownTime) {
            if (index >= base) continue;
            if (sameEventAt(kept[index]!, keptAt[index]!, f, fAt, cosLat)) {
              duplicate = true;
              break;
            }
          }
        }
      }
      if (!duplicate) pushKept(f, fAt);
    }
  }
  return kept
    .map((f, i) => ({ f, at: keptAt[i]! }))
    .sort((a, b) => b.at - a.at)
    .slice(0, max)
    .map(({ f }) => {
      if (f.facility) return f;
      const facility = strikeFacilityFor({ lat: f.lat, lng: f.lng, text: `${f.title} ${f.body}` });
      return facility ? { ...f, facility } : f;
    });
}
