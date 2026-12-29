import { desc, gte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { localizeLandTitles } from "@/lib/activityLocalization";
import { getDb } from "@/db";
import { gdeltPoints, militaryExercises, telegramAlerts } from "@/db/schema";
import { resolveWorldPlace } from "@/lib/geo/worldPlaceMatch";
import { publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { buildLandCountryLocator, type LandCountryLocator } from "@/lib/land/landActivityGeo";
import {
  LAND_GDELT_TAGS,
  classifyGdeltPointForLand,
  exerciseRowQualifiesForLand,
  normalizeLandLinkKey,
} from "@/lib/land/landActivitySourceGuards";
import {
  LAND_CONTINENT_ORDER,
  LAND_HONESTY_NOTE,
  LAND_GROUP_ORDER,
  classifyLandText,
  continentForCountry,
  continentFromLatLng,
  countryNameFor,
  dedupeActivities,
  detectCountry,
  groupForCountry,
  landNewsText,
  sortActivities,
  totalizeActivities,
  type LandActivityResponse,
  type LandActivityItem,
  type LandActivityKind,
  type LandActivitySource,
  type LandContinentId,
  type LandCountryGroupId,
  type LandPrecision,
} from "@/lib/land/landMilitaryActivity";
import { rowToMilitaryExercise } from "@/lib/militaryExercises";
import { resolveNewsStream } from "@/lib/news/newsStreamService";
import type { NewsStreamItem, NewsStreamPayload, NewsTheater } from "@/lib/news/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DAY_MS = 86_400_000;
const DEFAULT_DAYS = 7;
const MAX_DAYS = 30;
const DEFAULT_LIMIT = 240;
const MAX_LIMIT = 400;

/** 속보 전선 → 대륙. 바다 전선(arctic·atlantic)과 global은 대륙을 모른다 */
const THEATER_CONTINENT: Partial<Record<NewsTheater, LandContinentId>> = {
  "middle-east": "asia",
  "china-taiwan": "asia",
  korea: "asia",
  japan: "asia",
  "south-asia": "asia",
  "southeast-asia": "asia",
  "russia-ukraine": "europe",
  africa: "africa",
  "south-america": "south-america",
};

/** 훈련 수행자 코드 → 나라 */
const EXERCISE_ACTOR_ISO3: Record<string, string> = {
  nk: "PRK",
  cn: "CHN",
  tw: "TWN",
  ru: "RUS",
  ir: "IRN",
  us: "USA",
  rok: "KOR",
  jp: "JPN",
};


/* ─────────────────────────── 공통 조립 ─────────────────────────── */

type AssembleInput = {
  id: string;
  title: string;
  titleKo?: string | null;
  summary?: string | null;
  url?: string | null;
  publisher?: string | null;
  publishedAt?: string | null;
  source: LandActivitySource;
  evidence?: string | null;
  /** 자료가 준 좌표 — 없으면 null */
  coord?: { lat: number; lng: number } | null;
  /** 자료가 준 나라 — 좌표가 없을 때만 쓴다 */
  iso3Hint?: string | null;
  /** 자료가 준 대륙 — 나라·좌표가 다 없을 때만 쓴다 */
  continentHint?: LandContinentId | null;
  /** 자료가 정한 종류 — 분류기가 못 고를 때만 쓴다 */
  kindHint?: LandActivityKind | null;
  /** 좌표의 성격 — city면 기사가 말한 도시 */
  precision?: LandPrecision;
};

function assemble(input: AssembleInput, locator: LandCountryLocator): LandActivityItem | null {
  const title = input.title.replace(/\s+/g, " ").trim();
  if (!title) return null;

  const lat = input.coord && Number.isFinite(input.coord.lat) ? input.coord.lat : null;
  const lng = input.coord && Number.isFinite(input.coord.lng) ? input.coord.lng : null;
  const located = lat != null && lng != null ? locator.locate(lat, lng) : null;

  const iso3 = located?.iso3 ?? (input.iso3Hint ? input.iso3Hint.toUpperCase() : null);
  const name = located?.name ?? (iso3 ? countryNameFor(iso3) : null);
  const continent =
    located?.continent ??
    continentForCountry(iso3) ??
    input.continentHint ??
    (lat != null && lng != null ? continentFromLatLng(lat, lng) : null);

  const group: LandCountryGroupId = (() => {
    if (iso3) return groupForCountry(iso3);
    // 나토·유럽 공동 훈련처럼 나라가 하나로 안 떨어지면 묶음만 남긴다
    if (input.iso3Hint && input.iso3Hint.toLowerCase() === "nato") return "europe-nato";
    return "unknown";
  })();

  const precision: LandPrecision =
    lat != null && lng != null
      ? (input.precision ?? "coordinate")
      : iso3
        ? "country"
        : continent
          ? "continent"
          : "unknown";

  return {
    id: input.id,
    title,
    titleKo: input.titleKo ?? null,
    summary: input.summary ?? null,
    url: input.url ?? null,
    publisher: input.publisher ?? null,
    publishedAt: input.publishedAt ?? null,
    lat,
    lng,
    placeLabel: located?.name?.ko ?? null,
    precision,
    continent,
    countryIso3: iso3,
    countryName: name,
    group,
    kind: input.kindHint ?? "other",
    source: input.source,
    evidence: input.evidence ?? null,
  };
}

/** 기사 글에서 위치 하나 — 도시가 확인되면 그 도시, 아니면 대표 도시(좌표로 쓰지 않음) */
function placeFromText(parts: ReadonlyArray<string | null | undefined>): {
  coord: { lat: number; lng: number } | null;
  iso3: string | null;
  label: string | null;
} {
  const hit = resolveWorldPlace(parts);
  if (!hit) return { coord: null, iso3: null, label: null };
  const iso3 = hit.country ? (detectCountry(hit.country)?.iso3 ?? null) : null;
  if (hit.precision === "country-rep") {
    // 수도 좌표를 사건 지점처럼 찍으면 거짓말이 된다 — 나라 정보만 쓴다
    return { coord: null, iso3, label: hit.label };
  }
  return { coord: { lat: hit.lat, lng: hit.lng }, iso3, label: hit.label };
}

/* ─────────────────────────── 자료별 수집 ─────────────────────────── */

type CollectResult = { items: LandActivityItem[]; seen: number; error?: string };

async function collectExercises(sinceIso: string, locator: LandCountryLocator): Promise<CollectResult> {
  try {
    const db = await getDb();
    const rows = await db
      .select()
      .from(militaryExercises)
      .orderBy(desc(militaryExercises.announcedAt))
      .limit(160);
    const items: LandActivityItem[] = [];
    let seen = 0;
    for (const row of rows) {
      const exercise = rowToMilitaryExercise(row);
      const announced = exercise.announcedAt ?? exercise.startsAt ?? null;
      if (announced && announced < sinceIso.slice(0, 10)) continue;
      seen += 1;
      const text = [exercise.title, exercise.summary ?? "", exercise.locationLabel ?? ""].join(" ");
      const verdict = classifyLandText(text);
      // 바다에서 하는 훈련은 육상 레이어가 아니다 — verdict.land 필수, 좌표가 바다여도 버린다
      const hasCoord = exercise.lat != null && exercise.lng != null;
      const coord = hasCoord ? { lat: exercise.lat as number, lng: exercise.lng as number } : null;
      if (!exerciseRowQualifiesForLand(verdict, coord)) continue;

      const actorIso3 = exercise.actors
        .map((actor) => EXERCISE_ACTOR_ISO3[actor] ?? (actor === "nato" ? "nato" : null))
        .find((code): code is string => Boolean(code)) ?? null;

      const item = assemble(
        {
          id: `exercise:${exercise.id}`,
          title: exercise.title,
          summary: exercise.summary,
          url: exercise.sources[0]?.url ?? null,
          publisher: exercise.sources[0]?.name ?? exercise.performer ?? null,
          publishedAt: exercise.announcedAt ?? exercise.startsAt ?? exercise.ingestedAt,
          source: "exercise",
          evidence: ["공식 발표", exercise.exerciseKind, exercise.confidence].filter(Boolean).join(" · "),
          coord: hasCoord ? { lat: exercise.lat as number, lng: exercise.lng as number } : null,
          iso3Hint: actorIso3,
          kindHint: "exercise",
        },
        locator,
      );
      if (item) items.push(item);
    }
    return { items, seen };
  } catch {
    return { items: [], seen: 0, error: "unavailable" };
  }
}

async function collectGdelt(
  sinceIso: string,
  locator: LandCountryLocator,
  newsPayload: NewsStreamPayload | null,
): Promise<CollectResult> {
  try {
    const db = await getDb();
    const rows = await db
      .select()
      .from(gdeltPoints)
      .where(gte(gdeltPoints.ingestedAt, sinceIso))
      .orderBy(desc(gdeltPoints.ingestedAt))
      .limit(1500);
    // 같은 주소의 뉴스 기사에서 제목·요약을 가져와 분류한다
    const newsByLink = new Map<string, NewsStreamItem>();
    if (newsPayload) {
      const all = [
        newsPayload.hero,
        ...(newsPayload.flashHeroes ?? []),
        ...(newsPayload.verified ?? []),
        ...(newsPayload.stateMedia ?? []),
      ];
      for (const entry of all) {
        if (!entry) continue;
        const key = normalizeLandLinkKey(entry.link);
        if (key && !newsByLink.has(key)) newsByLink.set(key, entry);
      }
    }
    const items: LandActivityItem[] = [];
    let seen = 0;
    for (const row of rows) {
      const tag = (row.queryTag ?? "").toLowerCase();
      if (!LAND_GDELT_TAGS.has(tag)) continue;
      seen += 1;
      // 질의 꼬리표·육지 좌표만으로는 통과하지 않는다 — 제목·요약을 육상 군사활동으로 분류해야 한다
      const matched = newsByLink.get(normalizeLandLinkKey(row.url) ?? "") ?? null;
      const classified = classifyGdeltPointForLand(row, matched);
      if (!classified) continue;
      const item = assemble(
        {
          id: `gdelt:${row.id}`,
          title: classified.title,
          titleKo: classified.titleKo,
          summary: classified.summary,
          url: row.url ?? matched?.link ?? null,
          publisher: matched?.publisher ?? matched?.source ?? "GDELT",
          publishedAt: row.ingestedAt,
          source: "gdelt",
          evidence: `GDELT · ${tag} 질의${row.mentionCount ? ` · 언급 ${row.mentionCount}` : ""}`,
          coord: { lat: row.lat, lng: row.lng },
          kindHint: classified.verdict.kind,
        },
        locator,
      );
      if (item) items.push(item);
    }
    return { items, seen };
  } catch {
    return { items: [], seen: 0, error: "unavailable" };
  }
}

/** 분류에 쓰는 뉴스 글 — 제목·한국어 제목·요약까지만. 본문(bodyKo) 전체를 보지 않는다. */
async function collectNews(
  sinceIso: string,
  locator: LandCountryLocator,
  payload: NewsStreamPayload | null,
): Promise<CollectResult> {
  try {
    if (!payload) return { items: [], seen: 0, error: "unavailable" };
    const all = [...(payload.verified ?? []), ...(payload.stateMedia ?? [])];
    const since = Date.parse(sinceIso);
    const items: LandActivityItem[] = [];
    let seen = 0;
    for (const entry of all) {
      const at = Date.parse(entry.pubDate);
      if (Number.isFinite(at) && Number.isFinite(since) && at < since) continue;
      const text = landNewsText(entry);
      const verdict = classifyLandText(text, {
        title: entry.title,
        titleKo: entry.titleKo ?? null,
        link: entry.link ?? null,
        category: entry.category ?? null,
      });
      if (!verdict.land) continue;
      seen += 1;
      const country = detectCountry(text);
      const place = placeFromText([entry.titleKo ?? entry.title, entry.summary ?? ""]);
      const item = assemble(
        {
          id: `news:${entry.link || entry.id}`,
          title: entry.title,
          titleKo: entry.titleKo ?? null,
          summary: entry.summary ?? entry.bodyKo ?? null,
          url: entry.link ?? null,
          publisher: entry.publisher ?? entry.source ?? null,
          publishedAt: entry.pubDate ?? null,
          source: "news",
          evidence: `속보 · ${entry.theater}${entry.trustTier === 1 ? " · 주요 매체" : ""}`,
          coord: place.coord,
          iso3Hint: country?.iso3 ?? place.iso3,
          continentHint: THEATER_CONTINENT[entry.theater] ?? null,
          kindHint: verdict.kind,
          precision: place.coord ? "city" : "country",
        },
        locator,
      );
      if (item) items.push(item);
    }
    return { items, seen };
  } catch {
    return { items: [], seen: 0, error: "unavailable" };
  }
}

async function collectTelegram(sinceIso: string, locator: LandCountryLocator): Promise<CollectResult> {
  try {
    const db = await getDb();
    const rows = await db
      .select()
      .from(telegramAlerts)
      .where(gte(telegramAlerts.receivedAt, sinceIso))
      .orderBy(desc(telegramAlerts.receivedAt))
      .limit(240);
    const items: LandActivityItem[] = [];
    let seen = 0;
    for (const row of rows) {
      const text = row.text ?? "";
      const verdict = classifyLandText(text);
      if (!verdict.land) continue;
      seen += 1;
      const country = detectCountry(text);
      const place = placeFromText([text]);
      const firstLine = text.split("\n")[0]?.trim() ?? "";
      const item = assemble(
        {
          id: `telegram:${row.id}`,
          title: firstLine.slice(0, 180) || row.channelTitle || row.channelUsername,
          summary: text.slice(0, 400),
          url: row.messageUrl ?? null,
          publisher: row.channelTitle ?? row.channelUsername,
          publishedAt: row.receivedAt,
          source: "telegram",
          evidence: `텔레그램 · ${row.channelUsername}`,
          coord: place.coord,
          iso3Hint: country?.iso3 ?? place.iso3,
          continentHint: row.region === "ukraine" ? "europe" : row.region === "middle-east" ? "asia" : null,
          kindHint: verdict.kind,
          precision: place.coord ? "city" : "country",
        },
        locator,
      );
      if (item) items.push(item);
    }
    return { items, seen };
  } catch {
    return { items: [], seen: 0, error: "unavailable" };
  }
}

/* ─────────────────────────── 응답 ─────────────────────────── */

function parseNumber(raw: string | null, fallback: number, min: number, max: number): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function parseEnum<T extends string>(raw: string | null, allowed: readonly T[]): T | null {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  return (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

/** 화면 언어 — 기본은 한국어(이 화면의 기본 언어) */
function parseLang(raw: string | null): "ko" | "en" {
  return raw?.trim().toLowerCase() === "en" ? "en" : "ko";
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const days = parseNumber(searchParams.get("days"), DEFAULT_DAYS, 1, MAX_DAYS);
  const limit = parseNumber(searchParams.get("limit"), DEFAULT_LIMIT, 1, MAX_LIMIT);
  const continentFilter = parseEnum(searchParams.get("continent"), LAND_CONTINENT_ORDER);
  const groupFilter = parseEnum(searchParams.get("group"), LAND_GROUP_ORDER);
  const lang = parseLang(searchParams.get("lang"));

  const sinceIso = new Date(Date.now() - days * DAY_MS).toISOString();
  const locator = await buildLandCountryLocator();
  // 뉴스 스트림은 한 번만 받아 뉴스 카드와 GDELT 제목·요약 검증에 같이 쓴다
  const newsPayload = await resolveNewsStream({ lang: "ko" })
    .then((result) => result.payload)
    .catch(() => null);

  const [exercises, gdelt, news, telegram] = await Promise.all([
    collectExercises(sinceIso, locator),
    collectGdelt(sinceIso, locator, newsPayload),
    collectNews(sinceIso, locator, newsPayload),
    collectTelegram(sinceIso, locator),
  ]);

  const merged = sortActivities(
    dedupeActivities([...exercises.items, ...gdelt.items, ...news.items, ...telegram.items]),
  );

  const filtered = merged.filter((item) => {
    if (continentFilter && item.continent !== continentFilter) return false;
    if (groupFilter && item.group !== groupFilter) return false;
    return true;
  });

  const items = filtered.slice(0, limit);
  // 제목을 화면 언어로 맞춘다 — 텔레그램 우크라이나어·러시아어, GDELT 영어 지명이 그대로 나오던 자리.
  // 번역은 무료 사슬(translateText)만 타고, 시간 예산을 넘긴 건은 원문 그대로 둔다.
  const titleLocalization = await localizeLandTitles(items, lang);

  const payload: LandActivityResponse = {
    fetchedAt: new Date().toISOString(),
    days,
    items,
    totals: totalizeActivities(merged),
    sources: {
      exercise: { received: exercises.seen, kept: exercises.items.length, error: exercises.error },
      gdelt: { received: gdelt.seen, kept: gdelt.items.length, error: gdelt.error },
      news: { received: news.seen, kept: news.items.length, error: news.error },
      telegram: { received: telegram.seen, kept: telegram.items.length, error: telegram.error },
    },
    honesty: LAND_HONESTY_NOTE,
    titleLocalization,
  };

  return NextResponse.json(payload, {
    headers: publicCacheHeaders({ sMaxAge: 90, swr: 300 }),
  });
}
