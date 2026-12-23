/**
 * 속보의 «어디서 일어난 일인가» — 상단 속보 배너가 날아갈 좌표.
 *
 * RSS 속보에는 좌표가 없다. 그래서 예전에는 기사 요약·본문에서 지명을 찾아 좌표를 붙였는데,
 * 두 가지가 어긋났다.
 *
 *  - 통신·신문 머리말(«(서울=연합뉴스)», «SEOUL (Reuters) - »)에 적힌 도시가 사건 자리로 잡혔다.
 *    북한 지방공장 기사가 서울로 날아간 식이다.
 *  - 전장 사전(gazetteer)에 없는 도시·시험장·해역은 못 찾아 좌표가 비거나, 반대로 굵은 추정만 남았다.
 *
 * 그래서 속보 내용(제목 + 본문)에서 머리말을 걷어 낸 뒤 지명을 다시 찾는다.
 *  - 제목에서 찾은 곳 → 본문에서 찾은 곳 순으로 본다. 도시·이름 있는 지점·해역이 도시 중심보다 먼저다.
 *  - 출처가 직접 보낸 좌표(Liveuamap·UKMTO·NGA·사건 파일)는 내용으로 덮지 않는다.
 *  - 추정 좌표(나라 대표 도시)는 소식 알림의 날아갈 자리로 쓰지 않는다. 나라만 적힌 속보를
 *    수도로 날리면 내용과 다른 곳이 되기 때문이다(«에티오피아가 쏜 드론이 수단 게다레프에» → 아디스아바바 금지).
 *
 * 세계 도시 사전(≈66KB)은 메인 번들에 넣지 않는다. 부르는 쪽이 필요할 때 미리 불러 두거나
 * (`preloadFlashLocationWorld`) 서버처럼 정적으로 들고 있는 쪽이 `world`로 넘긴다.
 */
import { pointFitsTitleCountries } from "@/lib/news/titleCountryBounds";
import { resolveRssFlashPlace, type RssFlashPlace } from "@/lib/news/rssFlashPlace";
import type { WorldPlaceHit } from "@/lib/geo/worldPlaceMatch";
import type { NewsTheater } from "@/lib/news/types";

export type WorldPlaceResolver = (
  parts: ReadonlyArray<string | null | undefined>,
) => WorldPlaceHit | null;

export type FlashLocationPrecision = "city" | "landmark" | "region";

export type FlashLocation = {
  lat: number;
  lng: number;
  label: string | null;
  precision: FlashLocationPrecision;
  /** 출처가 직접 준 좌표 / 내용에서 찾은 좌표 / 이전에 붙어 있던 좌표 */
  from: "source" | "content" | "fallback";
};

export type BreakingLocationInput = {
  /** 화면에 선 제목(번역어일 수 있다) */
  title: string;
  /** 기사 원문·번역 본문을 합친 글 */
  text?: string | null;
  theater?: NewsTheater;
  /** 출처가 직접 보낸 좌표. 있으면 내용으로 덮지 않는다 */
  sourceCoords?: { lat: number; lng: number } | null;
  /** 지금 붙어 있던 좌표(추정). 내용에서 더 확실한 곳을 찾으면 덮어쓴다 */
  fallback?: { lat: number; lng: number } | null;
};

let loadedWorld: WorldPlaceResolver | null = null;
let worldLoad: Promise<void> | null = null;

/** 세계 도시 사전을 느리게 한 번만 불러 둔다(브라우저). 실패해도 나머지 해석은 그대로 쓴다. */
export function preloadFlashLocationWorld(): Promise<void> {
  if (!worldLoad) {
    worldLoad = import("@/lib/geo/worldPlaceMatch")
      .then((m) => {
        loadedWorld = m.resolveWorldPlace;
      })
      .catch(() => undefined);
  }
  return worldLoad;
}

/** 테스트 전용 — 느리게 부른 사전을 다시 비운다 */
export function resetFlashLocationWorldForTest(): void {
  loadedWorld = null;
  worldLoad = null;
}

/**
 * 기사 본문 맨 앞(또는 줄 앞)의 통신·신문 머리말을 걷어 낸다.
 * «(서울=연합뉴스)», «【서울=뉴시스】», «SEOUL (Reuters) - », «BEIRUT, Dec 16 (Reuters) — »
 */
const KO_DATELINE = /[(\[【]\s*[가-힣A-Za-z.]{2,14}\s*=\s*[^)\]】\n]{1,24}\s*[)\]】]/g;
const EN_DATELINE =
  /\b[A-Z][A-Za-z .'-]{1,30}(?:,\s*[A-Z][a-z]+\.?\s+\d{1,2})?\s*\((?:Reuters|AP|AFP|Bloomberg|UPI|Xinhua|Kyodo|Yonhap|CNN|BBC|The Guardian|Al Jazeera|DPA|EFE|TASS|RIA|Interfax|PTI|Anadolu|WAFA)\)\s*[-–—]\s*/g;

export function stripWireDatelines(text: string): string {
  return text.replace(KO_DATELINE, " ").replace(EN_DATELINE, " ");
}

type ContentPlace = {
  lat: number;
  lng: number;
  label: string;
  precision: FlashLocationPrecision;
};

function finitePoint(
  p: { lat?: number | null; lng?: number | null } | null | undefined,
): { lat: number; lng: number } | null {
  if (!p) return null;
  if (typeof p.lat !== "number" || typeof p.lng !== "number") return null;
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return null;
  return { lat: p.lat, lng: p.lng };
}

function fromRss(place: RssFlashPlace | null): ContentPlace | null {
  if (!place) return null;
  return {
    lat: place.lat,
    lng: place.lng,
    label: place.label,
    precision: place.precision === "city" ? "city" : "region",
  };
}

function fromWorld(hit: WorldPlaceHit | null): ContentPlace | null {
  if (!hit) return null;
  // 나라 대표 도시는 사건 자리가 아니다 — 소식 알림에는 쓰지 않는다
  if (hit.precision === "country-rep") return null;
  return { lat: hit.lat, lng: hit.lng, label: hit.label, precision: hit.precision };
}

const PRECISION_RANK: Record<FlashLocationPrecision, number> = { city: 0, landmark: 1, region: 2 };

function morePrecise(a: ContentPlace | null, b: ContentPlace | null): ContentPlace | null {
  if (!a) return b;
  if (!b) return a;
  return PRECISION_RANK[a.precision] <= PRECISION_RANK[b.precision] ? a : b;
}

/** 한 덩어리 글에서 사건 자리: 전장·텔레그램 사전(도시·해역)과 세계 도시·지점 사전을 함께 본다. */
function placeIn(
  blob: string,
  world: WorldPlaceResolver | null,
  asTitle: boolean,
  theater?: NewsTheater,
): ContentPlace | null {
  const trimmed = blob.trim();
  if (!trimmed) return null;
  const rss = asTitle
    ? fromRss(resolveRssFlashPlace(trimmed, "", theater))
    : fromRss(resolveRssFlashPlace("", trimmed, theater));
  return morePrecise(rss, world ? fromWorld(world([trimmed])) : null);
}

/**
 * 제목 → 본문 순으로 내용에 맞는 사건 자리를 찾는다.
 * 찾은 곳이 없으면 null.
 */
export function resolveFlashLocationFromContent(input: {
  title: string;
  text?: string | null;
  theater?: NewsTheater;
  world?: WorldPlaceResolver | null;
}): FlashLocation | null {
  const world = input.world ?? loadedWorld;
  const title = stripWireDatelines(input.title ?? "").trim();
  const body = stripWireDatelines(input.text ?? "").trim();

  // 1) 제목의 지명 — 제목에 나온 지명은 사건 주제일 확률이 가장 높다
  const fromTitle = placeIn(title, world, true, input.theater);
  if (fromTitle) {
    return { ...fromTitle, from: "content" };
  }

  // 2) 본문의 지명 — 도시·해역·시험장·기지 이름만
  const fromBody = placeIn(body, world, false, input.theater);
  // 제목이 나라를 가리키는데(「… in Iraq」) 본문 도시가 그 나라 밖이면(«Tehran denied») 사건 자리가 아니다
  if (fromBody && pointFitsTitleCountries(title, fromBody.lat, fromBody.lng)) {
    return { ...fromBody, from: "content" };
  }

  return null;
}

/**
 * 소식 알림(상단 속보 배너·지도 충격파)이 가리킬 좌표.
 * 출처가 준 좌표는 그대로 두고, 추정 좌표는 내용에서 찾은 곳으로 덮는다.
 */
export function resolveBreakingAlertLocation(
  input: BreakingLocationInput,
  world: WorldPlaceResolver | null = null,
): FlashLocation | null {
  const source = finitePoint(input.sourceCoords);
  if (source) {
    return { lat: source.lat, lng: source.lng, label: null, precision: "city", from: "source" };
  }

  const content = resolveFlashLocationFromContent({
    title: input.title,
    text: input.text,
    theater: input.theater,
    world: world ?? loadedWorld,
  });
  if (content) return content;

  const fallback = finitePoint(input.fallback);
  if (fallback) {
    return { lat: fallback.lat, lng: fallback.lng, label: null, precision: "city", from: "fallback" };
  }

  return null;
}
