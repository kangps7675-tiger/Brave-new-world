/**
 * 폴리마켓 급변 알림 클릭 → 연관 지역으로 비행·줌인 — 순수 코드.
 *
 * 2026-12-23 필성 지시: "폴리마켓이 주목하는 지정학적 사건. 알림창 누르면 연관되는 지역으로 FLY to".
 * 급변 알림 카드(PolymarketSpikeCard)를 누르면 그 마켓 질문에서 연관 지역 좌표를 결정론적으로
 * 찾아, 지구본을 그 지역으로 비행·줌인하면서 그 마켓 보고서 창을 연다. 실행은
 * PolymarketNavChip 이, 판단은 이 모듈이 맡는다(ukmtoAlertFocus 와 같은 모양).
 *
 * 지키는 경계
 *  - 좌표는 지어내지 않는다. 사전에서 못 찾으면 날아가지 않고 기존 창만 연다(open-only).
 *  - (0,0)·NaN·범위 밖은 «좌표 없음»으로 본다 — 기니만 한복판으로 날리지 않는다.
 *  - 비행 줌은 4.5~6.5 — 국가·해역이 한눈에 들어오는 스케일
 *      도시·지점 6.4 · 해역·화약고 5.8 · 나라 5.0
 *  - prefers-reduced-motion·라이트 모드(ultraLite)는 긴 애니메이션 없이 즉시 이동(duration 0)
 *    뒤 바로 창을 연다.
 *
 * 연관 지역 찾기 순서 (앞에서 찾으면 그곳)
 *  1) 전장 사전(gazetteer) — 질문이 도시·해역 이름을 직접 말하면 가장 정확하다
 *     ("Strait of Hormuz" → 호르무즈 해협, "Pokrovsk" → 포크로우스크)
 *  2) 마켓의 초점(market.focus) — 서버가 질문에서 뽑아 둔 주체 좌표(polymarket/keywords)
 *  3) 키워드 주체(resolveMarketKeywords) — 초점이 비어 있을 때 여기서 다시 찾는다
 *  4) 잠재 화약고(preConflictConvergence) — 화약고를 가리키는 말이 질문에 있으면 그 권역
 *  5) 세계 도시 사전(worldPlaceMatch) — 위 어디에도 없으면 도시·지점 이름으로 마지막에 찾는다
 *  (4·5는 사전이 커서 메인 번들에 넣지 않는다 — preloadPolymarketAlertFocusDictionaries 가
 *   클릭 전에 미리 불러 두고, 아직 안 불렸으면 그 두 단계만 건너뛴다.)
 */

import { mapLibreZoomToAltitude } from "@/lib/mapLibreBasemap";
import { matchGazetteer } from "@/lib/geo/gazetteer";
import { hasVariant, resolveMarketKeywords, subjectById } from "@/lib/polymarket/keywords";
import type { PreConflictFlashpoint } from "@/lib/preConflictConvergence";
import type { WorldPlaceHit } from "@/lib/geo/worldPlaceMatch";

/** 착지 줌 — 국가·해역이 한눈에 들어오는 스케일(4.5~6.5 안) */
export const POLYMARKET_ALERT_ZOOM = {
  country: 5,
  region: 5.8,
  city: 6.4,
} as const;

export const POLYMARKET_ALERT_MIN_ZOOM = 4.5;
export const POLYMARKET_ALERT_MAX_ZOOM = 6.5;
/** 꽂히는 시선 — UKMTO 알림 비행과 같은 각 */
export const POLYMARKET_ALERT_FOCUS_PITCH = 40;
export const POLYMARKET_ALERT_FOCUS_BEARING = -12;

/** flyThenOpen 이 없고 flyTo 만 있을 때 — 비행이 끝날 무렵 창을 연다(UKMTO 브리프와 같은 리듬) */
export const POLYMARKET_ALERT_FALLBACK_OPEN_MS = 780;

export type PolymarketAlertRegionPrecision = "country" | "region" | "city";

export type PolymarketAlertRegion = {
  lat: number;
  lng: number;
  labelKo: string;
  labelEn: string;
  precision: PolymarketAlertRegionPrecision;
  source: "gazetteer" | "market-focus" | "keywords" | "flashpoint" | "world-place";
  /** 착지 MapLibre 줌 (4.5~6.5) */
  zoom: number;
  /** zoom 에 대응하는 globe.gl 고도 */
  altitude: number;
};

export type PolymarketAlertMarketLike = {
  question?: string | null;
  eventTitle?: string | null;
  tags?: string | null;
  focus?: {
    lat?: number | null;
    lng?: number | null;
    labelKo?: string | null;
    labelEn?: string | null;
  } | null;
};

export type WorldPlaceResolver = (
  parts: ReadonlyArray<string | null | undefined>,
) => WorldPlaceHit | null;

export type PolymarketAlertFocusDictionaries = {
  flashpoints?: readonly PreConflictFlashpoint[] | null;
  world?: WorldPlaceResolver | null;
};

/**
 * 해역·해협처럼 "그 힌트 하나가 곳 사건의 자리"가 되는 주체 — 나라보다 좁은 스케일로 꽂는다.
 * (호르무즈·바브엘만데브·홍해·수에즈·흑해·남중국해·대만해협·파나마 운하)
 */
const REGION_SUBJECT_IDS: ReadonlySet<string> = new Set([
  "hormuz",
  "bab-el-mandeb",
  "red-sea",
  "suez",
  "black-sea",
  "south-china-sea",
  "taiwan-strait",
  "panama-canal",
]);

/**
 * 비행해도 되는 좌표인가.
 * - 숫자가 아니거나 유한하지 않으면 거짓
 * - 위경도 범위를 벗어나면 거짓
 * - (0, 0)은 좌표 누락을 0으로 채운 값으로 본다 — 기니만으로 날리지 않는다
 */
export function isValidPolymarketAlertCoords(lat: unknown, lng: unknown): boolean {
  if (typeof lat !== "number" || typeof lng !== "number") return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

/** 좌표 하나를 연관 지역으로 바꾼다 — 줌·고도는 정밀도가 정한다 */
export function buildPolymarketAlertRegion(
  lat: number,
  lng: number,
  labelKo: string,
  labelEn: string,
  precision: PolymarketAlertRegionPrecision,
  source: PolymarketAlertRegion["source"],
): PolymarketAlertRegion {
  const zoom = POLYMARKET_ALERT_ZOOM[precision];
  const altitude = Math.round(mapLibreZoomToAltitude(zoom) * 1000) / 1000;
  return { lat, lng, labelKo, labelEn, precision, source, zoom, altitude };
}

/* ─────────────── 무거운 사전 — 클릭 전에 한 번만 느리게 불러 둔다 ─────────────── */

let flashpointDictionary: readonly PreConflictFlashpoint[] | null = null;
let worldDictionary: WorldPlaceResolver | null = null;
let dictionaryLoad: Promise<void> | null = null;

/** 화약고·세계 도시 사전을 느리게 한 번만 불러 둔다(브라우저). 실패해도 나머지는 그대로 쓴다. */
export function preloadPolymarketAlertFocusDictionaries(): Promise<void> {
  if (!dictionaryLoad) {
    dictionaryLoad = Promise.all([
      import("@/lib/preConflictConvergence")
        .then((m) => {
          flashpointDictionary = m.PRECONFLICT_FLASHPOINTS;
        })
        .catch(() => undefined),
      import("@/lib/geo/worldPlaceMatch")
        .then((m) => {
          worldDictionary = m.resolveWorldPlace;
        })
        .catch(() => undefined),
    ]).then(() => undefined);
  }
  return dictionaryLoad;
}

/** 테스트 전용 — 느리게 불러 둔 사전을 다시 비운다 */
export function resetPolymarketAlertFocusDictionariesForTest(): void {
  flashpointDictionary = null;
  worldDictionary = null;
  dictionaryLoad = null;
}

function flashpointHit(
  text: string,
  flashpoints: readonly PreConflictFlashpoint[] | null | undefined,
): PreConflictFlashpoint | null {
  if (!flashpoints || flashpoints.length === 0) return null;
  const lower = text.toLowerCase();
  let best: { fp: PreConflictFlashpoint; len: number } | null = null;
  for (const fp of flashpoints) {
    for (const keyword of fp.keywords) {
      if (!hasVariant(lower, keyword)) continue;
      if (!best || keyword.length > best.len) best = { fp, len: keyword.length };
    }
  }
  return best?.fp ?? null;
}

/**
 * 마켓 질문 하나에서 연관 지역 좌표를 결정론적으로 찾는다.
 * 못 찾으면 null — 부르는 쪽은 날아가지 않고 기존 창만 연다.
 */
export function resolvePolymarketAlertRegion(
  market: PolymarketAlertMarketLike | null | undefined,
  dictionaries?: PolymarketAlertFocusDictionaries,
): PolymarketAlertRegion | null {
  if (!market) return null;
  const question = (market.question ?? "").trim();
  const eventTitle = (market.eventTitle ?? "").trim();
  const tags = (market.tags ?? "").trim();
  const text = [question, eventTitle, tags].filter(Boolean).join(" ");
  if (!text) return null;

  // 1) 전장 사전 — 질문이 도시·해역 이름을 직접 말하면 그곳이 가장 정확하다
  const gazetteer = matchGazetteer(question) ?? matchGazetteer(eventTitle);
  if (gazetteer && isValidPolymarketAlertCoords(gazetteer.lat, gazetteer.lng)) {
    return buildPolymarketAlertRegion(
      gazetteer.lat,
      gazetteer.lng,
      gazetteer.ko,
      gazetteer.en,
      gazetteer.precision,
      "gazetteer",
    );
  }

  // 2) 마켓의 초점 — 서버가 질문에서 뽑아 둔 주체 좌표
  const kw = resolveMarketKeywords([question, eventTitle, tags]);
  if (market.focus && isValidPolymarketAlertCoords(market.focus.lat, market.focus.lng)) {
    const subjectId = kw.primarySubjectId;
    const subject = subjectId ? subjectById(subjectId) : null;
    const precision: PolymarketAlertRegionPrecision =
      subjectId && REGION_SUBJECT_IDS.has(subjectId) ? "region" : "country";
    const labelKo = (market.focus.labelKo ?? "").trim() || subject?.ko || "";
    const labelEn = (market.focus.labelEn ?? "").trim() || subject?.en || "";
    return buildPolymarketAlertRegion(
      market.focus.lat as number,
      market.focus.lng as number,
      labelKo,
      labelEn,
      precision,
      "market-focus",
    );
  }

  // 3) 키워드 주체 — 초점이 비어 있을 때 여기서 다시 찾는다
  if (kw.focus && isValidPolymarketAlertCoords(kw.focus.lat, kw.focus.lng)) {
    const subjectId = kw.primarySubjectId;
    const precision: PolymarketAlertRegionPrecision =
      subjectId && REGION_SUBJECT_IDS.has(subjectId) ? "region" : "country";
    return buildPolymarketAlertRegion(
      kw.focus.lat,
      kw.focus.lng,
      kw.focus.labelKo,
      kw.focus.labelEn,
      precision,
      "keywords",
    );
  }

  // 4) 잠재 화약고 — 화약고를 가리키는 말이 질문에 있으면 그 권역
  const flashpoint = flashpointHit(text, dictionaries?.flashpoints ?? flashpointDictionary);
  if (flashpoint && isValidPolymarketAlertCoords(flashpoint.lat, flashpoint.lng)) {
    return buildPolymarketAlertRegion(
      flashpoint.lat,
      flashpoint.lng,
      flashpoint.nameKo,
      flashpoint.nameEn,
      "region",
      "flashpoint",
    );
  }

  // 5) 세계 도시 사전 — 도시·지점 이름으로 마지막에 찾는다
  const world = dictionaries?.world ?? worldDictionary;
  if (world) {
    const hit = world([question, eventTitle, tags]);
    if (hit && isValidPolymarketAlertCoords(hit.lat, hit.lng)) {
      const precision: PolymarketAlertRegionPrecision =
        hit.precision === "country-rep" ? "country" : "city";
      return buildPolymarketAlertRegion(hit.lat, hit.lng, hit.label, hit.label, precision, "world-place");
    }
  }

  return null;
}

export type PolymarketAlertOpenPlan =
  | { kind: "open-only"; reason: "no-region" }
  | {
      kind: "jump";
      lat: number;
      lng: number;
      altitude: number;
      pitch: number;
      bearing: number;
      zoom: number;
      region: PolymarketAlertRegion;
      durationMs: 0;
    }
  | {
      kind: "fly";
      lat: number;
      lng: number;
      altitude: number;
      pitch: number;
      bearing: number;
      zoom: number;
      region: PolymarketAlertRegion;
      zoomIn: true;
    };

/**
 * 급변 알림 카드를 눌렀을 때 지도를 어떻게 할지.
 *  - 연관 지역 없음: 날리지 않고 기존 창만 연다(open-only)
 *  - 모션 줄이기 / 라이트 모드(ultraLite): 긴 애니메이션 없이 즉시 이동(jump, duration 0)
 *  - 그 밖: 착지 펄스 뒤 창을 여는 비행 + 이번엔 고도를 유지하지 않고 줌인
 */
export function planPolymarketAlertOpen(
  market: PolymarketAlertMarketLike | null | undefined,
  opts: {
    reducedMotion?: boolean;
    liteMode?: boolean;
    dictionaries?: PolymarketAlertFocusDictionaries;
  } = {},
): PolymarketAlertOpenPlan {
  const region = resolvePolymarketAlertRegion(market, opts.dictionaries);
  if (!region) return { kind: "open-only", reason: "no-region" };
  const base = {
    lat: region.lat,
    lng: region.lng,
    altitude: region.altitude,
    pitch: POLYMARKET_ALERT_FOCUS_PITCH,
    bearing: POLYMARKET_ALERT_FOCUS_BEARING,
    zoom: region.zoom,
    region,
  };
  if (opts.reducedMotion || opts.liteMode) {
    return { kind: "jump", ...base, durationMs: 0 };
  }
  return { kind: "fly", ...base, zoomIn: true };
}

export type PolymarketAlertOpenHandlers = {
  /** 창 열기 — 마켓 보고서(상세 창)를 띄우는 실제 상태 변경 */
  open: () => void;
  /** 「먼저 날아간 뒤 → 창」 시퀀스(hooks/useFlyThenOpen) */
  flyThenOpen?: (req: {
    coords?: { lat?: number | null; lng?: number | null } | null;
    open: () => void;
    altitude?: number;
    pitch?: number;
    bearing?: number;
    zoomIn?: boolean;
  }) => void;
  /** 즉시 이동·열등 경로용 카메라 이동(hooks/useGlobeCamera.flyTo) */
  flyTo?: (
    lat: number,
    lng: number,
    altitude?: number,
    durationMs?: number,
    camera?: { pitch?: number; bearing?: number },
  ) => void;
  /** flyThenOpen 없이 flyTo 만 있을 때 창 열기를 미루는 타이머 — 테스트가 가짜 타이머를 넣는다 */
  setTimeout?: (fn: () => void, ms: number) => unknown;
};

/**
 * 판단(plan)을 실제 호출로 옮긴다.
 *  - open-only: 창만
 *  - jump: flyTo(duration 0) 즉시 이동 → 바로 창
 *  - fly: flyThenOpen(zoomIn) — 착지 펄스 뒤 창. flyThenOpen 이 없으면 flyTo 뒤 780ms 에 창
 */
export function executePolymarketAlertOpen(
  plan: PolymarketAlertOpenPlan,
  handlers: PolymarketAlertOpenHandlers,
): void {
  if (plan.kind === "open-only") {
    handlers.open();
    return;
  }
  const camera = { pitch: plan.pitch, bearing: plan.bearing };
  if (plan.kind === "jump") {
    handlers.flyTo?.(plan.lat, plan.lng, plan.altitude, 0, camera);
    handlers.open();
    return;
  }
  if (handlers.flyThenOpen) {
    handlers.flyThenOpen({
      coords: { lat: plan.lat, lng: plan.lng },
      altitude: plan.altitude,
      pitch: plan.pitch,
      bearing: plan.bearing,
      zoomIn: true,
      open: handlers.open,
    });
    return;
  }
  if (!handlers.flyTo) {
    handlers.open();
    return;
  }
  handlers.flyTo(plan.lat, plan.lng, plan.altitude, 900, camera);
  const schedule =
    handlers.setTimeout ??
    ((fn: () => void, ms: number) => {
      globalThis.setTimeout(fn, ms);
    });
  schedule(handlers.open, POLYMARKET_ALERT_FALLBACK_OPEN_MS);
}
