/**
 * 군사훈련 구역 — 지구본 위 작은 콜아웃 마커.
 *
 * 에너지 시설 이상신호(`energyAnomalyMarker.ts`)와 같은 양식이다: 좌표 위 14px 핀
 * 하나와 그 오른쪽에 붙는 작은 모노스페이스 칩 두 줄. 칩에는 구분 뱃지(해상 훈련
 * 청록 / 육상 훈련 주황 / 합동 훈련 보라) · 훈련명 · 위치, 그리고 참여국 · 기간 ·
 * 원문 출처 링크(↗)가 들어간다.
 *
 * 화면을 과하게 덮지 않도록 활성 구역 중 상위 몇 곳만 고른다. 전역(지구 전체)에서는
 * 최대 5곳, 확대할수록 늘리고, 서로 너무 가까운 구역은 겹치지 않게 뒤 순위로 넘긴다.
 */
import {
  exerciseConfidenceLabel,
  exerciseActorsText,
  exerciseDomainLabel,
  exercisePrimarySource,
  formatExercisePeriod,
  truncateExerciseText,
} from "@/lib/militaryExerciseDisplay";
import { exerciseAnchor, exerciseDomainStyle } from "@/lib/militaryExerciseHatch";
import { applyCalloutPlacement, placeCallout } from "@/lib/mapCalloutPlacement";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import {
  exerciseDomain,
  type ExerciseConfidence,
  type ExerciseDomain,
  type MilitaryExercise,
} from "@/lib/militaryExercises";

export type MilitaryExerciseHtmlMarker = {
  markerId: string;
  displayKind: "military-exercise-html";
  id: string;
  lat: number;
  lng: number;
  title: string;
  domain: ExerciseDomain;
  locationLabel: string | null;
  /** "한국·미국·일본" */
  actorsKo: string;
  actorsEn: string;
  /** "2026-09-07 ~ 09-11" / "활성" */
  periodKo: string;
  periodEn: string;
  sourceName: string | null;
  sourceUrl: string | null;
  confidence: ExerciseConfidence;
  /** 툴팁·기존 호버 호환 */
  performer: string | null;
  exerciseKind: string | null;
};

export const EMPTY_MILITARY_EXERCISE_MARKERS: MilitaryExerciseHtmlMarker[] = [];

export type MilitaryExerciseMarkerOptions = {
  /** 지도 줌 — 전역(<3.4)에서는 5곳, 중간은 8곳, 확대는 12곳까지 */
  zoom?: number;
  /** 명시 상한 — 있으면 줌 기준값보다 우선한다 */
  max?: number;
  /** 테스트용 고정 시각 */
  now?: Date;
};

const CONFIDENCE_RANK: Record<ExerciseConfidence, number> = {
  announced_rf: 0,
  announced: 1,
  announced_osint: 2,
  unverified: 3,
};

function parseDay(value: string | null | undefined, endOfDay = false): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  return endOfDay ? ms + 86_400_000 - 1 : ms;
}

/** 진행 중 0 · 예정/날짜 없음 1 · 이미 지난 날짜 2 */
function activityRank(ex: MilitaryExercise, nowMs: number): number {
  const start = parseDay(ex.startsAt);
  const end = parseDay(ex.endsAt, true);
  if (start != null && nowMs >= start && (end == null || nowMs <= end)) return 0;
  if (end != null && nowMs > end) return 2;
  if (start != null && nowMs < start) return 1;
  return 1;
}

function compareExercises(nowMs: number) {
  return (a: MilitaryExercise, b: MilitaryExercise): number => {
    const rank = activityRank(a, nowMs) - activityRank(b, nowMs);
    if (rank !== 0) return rank;
    const conf = CONFIDENCE_RANK[a.confidence] - CONFIDENCE_RANK[b.confidence];
    if (conf !== 0) return conf;
    const announced =
      (parseDay(b.announcedAt) ?? 0) - (parseDay(a.announcedAt) ?? 0);
    if (announced !== 0) return announced;
    return (b.sources?.length ?? 0) - (a.sources?.length ?? 0);
  };
}

function defaultMaxForZoom(zoom: number | undefined): number {
  if (typeof zoom !== "number" || !Number.isFinite(zoom)) return 5;
  if (zoom >= 6) return 14;
  if (zoom >= 4.2) return 9;
  return 5;
}

/**
 * 콜아웃 칩이 겹치는지 화면 픽셀로 어림한다.
 * MapLibre 전역 줌에서 1도 ≈ 512·2^zoom/360 px. 칩은 핀 오른쪽으로 뻗는 가로 ~300px,
 * 세로 ~42px 판이라, 그 상자를 서로 침범하면 낮은 순위를 건너뛴다.
 */
function calloutsOverlap(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
  zoom: number | undefined,
): boolean {
  const z = typeof zoom === "number" && Number.isFinite(zoom) ? zoom : 3.1;
  const pxPerDeg = (512 * Math.pow(2, z)) / 360;
  const dLngPx = Math.abs(a.lng - b.lng) * pxPerDeg;
  const dLatPx = Math.abs(a.lat - b.lat) * pxPerDeg;
  const CHIP_W = 300;
  const CHIP_H = 42;
  return dLngPx < CHIP_W && dLatPx < CHIP_H;
}

function hashMarkerSignature(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

function toMarker(ex: MilitaryExercise, lat: number, lng: number): MilitaryExerciseHtmlMarker {
  const domain = exerciseDomain(ex);
  const actorsKo = exerciseActorsText(ex, "ko");
  const actorsEn = exerciseActorsText(ex, "en");
  const periodKo = formatExercisePeriod(ex, "ko");
  const periodEn = formatExercisePeriod(ex, "en");
  const source = exercisePrimarySource(ex);
  const sourceName = source?.name ?? null;
  const sourceUrl = safeHttpUrl(source?.url ?? null);
  const locationLabel = ex.locationLabel?.trim() || null;
  // 내용이 바뀌면 markerId도 바뀐다 — MapGlobeView가 마커 DOM을 다시 그리게 하려는 것.
  const signature = hashMarkerSignature(
    [
      ex.id,
      ex.title,
      domain,
      actorsKo,
      periodKo,
      locationLabel ?? "",
      sourceName ?? "",
      sourceUrl ?? "",
      ex.confidence,
      String(lat),
      String(lng),
    ].join("|"),
  );
  return {
    markerId: `military-exercise-${ex.id}-${signature}`,
    displayKind: "military-exercise-html" as const,
    id: ex.id,
    lat,
    lng,
    title: ex.title,
    domain,
    locationLabel,
    actorsKo,
    actorsEn,
    periodKo,
    periodEn,
    sourceName,
    sourceUrl,
    confidence: ex.confidence,
    performer: ex.performer ?? null,
    exerciseKind: ex.exerciseKind ?? null,
  };
}

/**
 * 활성 훈련 → 작은 콜아웃 마커.
 * 상위 활성 구역만 줌에 맞는 개수로 고르고, 서로 너무 가까우면(겹침) 낮은 순위는 건너뛴다.
 * 활성 훈련이 없으면 고정 빈 배열을 돌려준다.
 */
export function militaryExerciseHtmlMarkers(
  exercises: MilitaryExercise[],
  opts: MilitaryExerciseMarkerOptions = {},
): MilitaryExerciseHtmlMarker[] {
  const nowMs = (opts.now ?? new Date()).getTime();
  const max = opts.max ?? defaultMaxForZoom(opts.zoom);

  const candidates = exercises
    .filter((ex) => ex.active)
    .map((ex) => ({ ex, anchor: exerciseAnchor(ex) }))
    .filter(
      (entry): entry is { ex: MilitaryExercise; anchor: { lat: number; lng: number } } =>
        entry.anchor != null,
    )
    .sort((a, b) => compareExercises(nowMs)(a.ex, b.ex));

  if (candidates.length === 0) return EMPTY_MILITARY_EXERCISE_MARKERS;

  const out: MilitaryExerciseHtmlMarker[] = [];
  const placed: Array<{ lat: number; lng: number }> = [];
  for (const { ex, anchor } of candidates) {
    if (out.length >= max) break;
    const tooClose = placed.some((p) => calloutsOverlap(p, anchor, opts.zoom));
    if (tooClose) continue;
    placed.push(anchor);
    out.push(toMarker(ex, anchor.lat, anchor.lng));
  }
  return out;
}

export type MilitaryExerciseCalloutModel = {
  color: string;
  badge: string;
  title: string;
  location: string;
  actors: string;
  period: string;
  linkText: string;
  linkUrl: string | null;
  ariaLabel: string;
};

/** 콜아웃 칩 두 줄에 들어갈 말 — DOM 없이 검증할 수 있게 순수 함수로 둔다. */
export function militaryExerciseCalloutModel(
  marker: MilitaryExerciseHtmlMarker,
  lang: "ko" | "en",
): MilitaryExerciseCalloutModel {
  const en = lang === "en";
  const style = exerciseDomainStyle(marker.domain);
  const badge = exerciseDomainLabel(marker.domain, lang);
  const title = truncateExerciseText(marker.title, 34);
  const location = marker.locationLabel ? truncateExerciseText(marker.locationLabel, 16) : "";
  const actors = en ? marker.actorsEn : marker.actorsKo;
  const period = en ? marker.periodEn : marker.periodKo;
  const sourceText = marker.sourceName ? truncateExerciseText(marker.sourceName, 18) : "";
  const linkText = marker.sourceUrl
    ? sourceText
      ? `${sourceText} ↗`
      : en
        ? "Source ↗"
        : "원문 ↗"
    : sourceText;
  const ariaParts = [
    badge,
    marker.title,
    marker.locationLabel ?? "",
    en ? `Actors ${actors}` : `참여국 ${actors}`,
    en ? `Period ${period}` : `기간 ${period}`,
    sourceText ? (en ? `Source ${sourceText}` : `출처 ${sourceText}`) : "",
    exerciseConfidenceLabel(marker, lang),
  ].filter(Boolean);
  return {
    color: style.color,
    badge,
    title,
    location,
    actors,
    period,
    linkText,
    linkUrl: safeHttpUrl(marker.sourceUrl),
    ariaLabel: ariaParts.join(" · "),
  };
}

/**
 * 지구본 HTML 마커 DOM. 에너지 시설 이상신호 콜아웃과 같은 크기(14px 핀 + 작은 칩)와
 * 같은 톤(검은 반투명 판, 모노스페이스 11px, 구분색 테두리)을 쓴다.
 * 핀이나 칩을 누르면 onClick(훈련 브리프), 출처 링크는 새 탭으로 연다.
 */
export function createMilitaryExerciseMarkerElement(
  marker: MilitaryExerciseHtmlMarker,
  lang: "ko" | "en",
  onClick?: () => void,
): HTMLElement {
  const model = militaryExerciseCalloutModel(marker, lang);
  const color = model.color;

  const root = document.createElement("div");
  root.className = "military-exercise-marker";
  root.dataset.militaryExerciseId = marker.id;
  root.dataset.exerciseDomain = marker.domain;
  root.title = model.ariaLabel;
  root.setAttribute("aria-label", model.ariaLabel);
  root.style.cssText = [
    "position:relative",
    "width:16px",
    "height:16px",
    "transform:translate(-50%,-50%)",
    "pointer-events:none",
    "user-select:none",
  ].join(";");

  const pin = document.createElement("span");
  pin.style.cssText = [
    "position:absolute",
    "left:1px",
    "top:1px",
    "width:14px",
    "height:14px",
    "border-radius:999px",
    `background:${color}`,
    "border:2px solid rgba(255,255,255,0.92)",
    `box-shadow:0 0 10px ${color},0 0 22px ${color}88`,
    "pointer-events:auto",
    "cursor:pointer",
    "box-sizing:border-box",
  ].join(";");

  const chip = document.createElement("div");
  chip.dataset.militaryExerciseChip = "1";
  chip.style.cssText = [
    "position:absolute",
    "left:20px",
    "top:50%",
    "transform:translateY(-50%)",
    "display:flex",
    "flex-direction:column",
    "gap:1px",
    "padding:4px 7px",
    "border-radius:3px",
    "border:1px solid " + color,
    "background:rgba(22,22,22,0.92)",
    "box-shadow:0 2px 10px rgba(0,0,0,0.45)",
    "font-family:ui-monospace,SFMono-Regular,Menlo,monospace",
    "font-size:11px",
    "line-height:1.35",
    "color:#f4f4f4",
    "white-space:nowrap",
    "pointer-events:auto",
    "cursor:pointer",
  ].join(";");

  const row1 = document.createElement("span");
  row1.style.cssText = "display:flex;align-items:center;gap:5px;";
  const badge = document.createElement("span");
  badge.textContent = model.badge;
  badge.style.cssText = [
    "display:inline-block",
    "padding:0 4px",
    "border-radius:2px",
    `background:${color}`,
    "color:#161616",
    "font-weight:700",
    "font-size:10px",
    "letter-spacing:0.02em",
  ].join(";");
  const titleEl = document.createElement("span");
  titleEl.textContent = model.title;
  titleEl.style.cssText = "font-weight:700;color:#f4f4f4;";
  row1.appendChild(badge);
  row1.appendChild(titleEl);
  if (model.location) {
    const locEl = document.createElement("span");
    locEl.textContent = model.location;
    locEl.style.cssText = "color:#c6c6c6;font-weight:400;";
    row1.appendChild(locEl);
  }

  const row2 = document.createElement("span");
  row2.style.cssText = "display:flex;align-items:center;gap:5px;color:#f4f4f4;";
  const actorsEl = document.createElement("span");
  actorsEl.textContent = model.actors;
  actorsEl.style.cssText = "font-weight:600;";
  const periodEl = document.createElement("span");
  periodEl.textContent = model.period;
  periodEl.style.cssText = "color:#64748b;font-weight:400;";
  row2.appendChild(actorsEl);
  row2.appendChild(periodEl);
  if (model.linkUrl) {
    const link = document.createElement("a");
    link.href = model.linkUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = model.linkText;
    link.style.cssText = "color:#78a9ff;text-decoration:underline;font-weight:600;";
    link.setAttribute(
      "aria-label",
      lang === "en" ? `Open ${model.linkText}` : `${model.linkText} 출처 열기`,
    );
    link.addEventListener("click", (event) => {
      event.stopPropagation();
    });
    row2.appendChild(link);
  } else if (model.linkText) {
    const sourceEl = document.createElement("span");
    sourceEl.textContent = model.linkText;
    sourceEl.style.cssText = "color:#c6c6c6;font-weight:400;";
    row2.appendChild(sourceEl);
  }

  chip.appendChild(row1);
  chip.appendChild(row2);

  const activate = (event: Event) => {
    event.stopPropagation();
    onClick?.();
  };
  pin.addEventListener("click", activate);
  chip.addEventListener("click", activate);
  chip.setAttribute("role", "button");
  chip.tabIndex = 0;
  chip.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate(event);
    }
  });

  // 호버로 칩이 열릴 때 화면 오른쪽·위 끝에서 잘리지 않게 편을 바꾼다(2026-12-26).
  // 저줌에서는 칩이 접혀 있어 offsetWidth가 0이므로 칩 폭은 어림값을 쓴다.
  const placeChip = () => {
    if (typeof window === "undefined") return;
    if (typeof root.getBoundingClientRect !== "function") return;
    const placement = placeCallout({
      anchor: root.getBoundingClientRect(),
      chip: { width: chip.offsetWidth || 300, height: chip.offsetHeight || 42 },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    });
    applyCalloutPlacement(chip, placement);
  };
  root.addEventListener("mouseenter", placeChip);
  root.addEventListener("focusin", placeChip);

  root.appendChild(pin);
  root.appendChild(chip);
  return root;
}
