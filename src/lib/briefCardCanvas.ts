/**
 * 1클릭 16:9 기밀해제 브리프 카드 — 순수 데이터 조립 + 브라우저 Canvas PNG 렌더.
 *
 * 지키는 것
 *  - 추가 유료 API·외부 이미지 서버 호출 0건. 외부 타일을 그리지 않는 벡터 좌표 그리드와
 *    십자선만 쓰므로 Canvas 가 CORS 로 오염되지 않는다(`toBlob` 이 그대로 통한다).
 *  - 없는 값은 지어내지 않는다 — 「미확인」, 기준선 배수가 없으면 「기준선 수집 중」으로 적는다.
 *    기상 창이 비면 그 칸을 통째로 뺀다(빈 상자를 그리지 않는다).
 *  - 매수·매도·목표주가 같은 투자 권유 문구는 카드에 들어오지 않는다(`stripInvestmentAdvice`).
 *    「투자 권유 아님」 고지는 사실 진술이라 금지어 목록에 없다.
 *  - FREE 는 하단에 `CROSSCHECKGLOBE.COM` 워터마크를 박고, PRO(베타 Pro 미리보기 해제 기기)는
 *    워터마크 없이 저장한다 — 비교표(`proComparison.ts`)의 경계와 같은 값이다.
 *  - 순수 계산(`buildBriefCardPayload` · `drawBriefCard`)과 브라우저 저장(`renderBriefCardPng` ·
 *    `downloadBriefCardPng`)을 갈라 둔다. 테스트는 가짜 Canvas 2D 로 그려진 글자만 확인한다.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { TheaterConvergenceFlashInfo } from "@/lib/flashAlert";

export const BRIEF_CARD_WIDTH = 1280;
export const BRIEF_CARD_HEIGHT = 720;
export const BRIEF_CARD_BG = "#0a0e14";
export const BRIEF_CARD_WATERMARK = "CROSSCHECKGLOBE.COM";

/** 값이 없을 때 적는 글자 — 지어낸 숫자로 메우지 않는다 */
export const BRIEF_CARD_UNCONFIRMED = "미확인";
/** 평시 대비 배수가 아직 없을 때 적는 글자 */
export const BRIEF_CARD_BASELINE_PENDING = "기준선 수집 중";

/** 카드에 들어가면 안 되는 투자 권유 표현 */
const ADVICE_KO_RE =
  /(매수|매도|목표\s?주가|목표가|투자의견|매수의견|매도의견|추천\s?종목|추천주|유망주|수혜주|비중\s?확대|비중\s?축소|손절|익절|불타기|물타기)/g;
const ADVICE_EN_RE =
  /\b(strong buy|buy|sell|target price|price target|outperform|underweight|overweight|accumulate|short sell)\b/gi;

export type BriefCardCopy = {
  kicker: string;
  caption: string;
  axesLabel: string;
  observationsLabel: string;
  weatherLabel: string;
  sourcesLabel: string;
  caveat: string;
  titleFallback: string;
  regionFallback: string;
  sourceFallback: string;
  timeFallback: string;
  coordsFallback: string;
  crosshairLabel: string;
  vectorNote: string;
  eventTag: string;
  watermarkTag: string;
  noWatermarkTag: string;
};

export const BRIEF_CARD_COPY: Readonly<Record<LabelLanguage, BriefCardCopy>> = {
  ko: {
    kicker: "CROSSCHECKGLOBE // 기밀해제 브리프",
    caption: "DECLASSIFIED BRIEF · 16:9",
    axesLabel: "수렴 축",
    observationsLabel: "핵심 관측",
    weatherLabel: "기상 창",
    sourcesLabel: "출처",
    caveat: "관측 사실만 표시 · 투자 권유 아님 · 매매 지침 아님",
    titleFallback: "제목 미확인",
    regionFallback: "지역 미확인",
    sourceFallback: "출처 미확인",
    timeFallback: "시각 미확인",
    coordsFallback: "좌표 미확인",
    crosshairLabel: "좌표 십자선",
    vectorNote: "벡터 좌표 그리드 · 외부 타일 없음",
    eventTag: "사건 지점",
    watermarkTag: "FREE · 워터마크",
    noWatermarkTag: "PRO · 워터마크 없음",
  },
  en: {
    kicker: "CROSSCHECKGLOBE // DECLASSIFIED BRIEF",
    caption: "DECLASSIFIED BRIEF · 16:9",
    axesLabel: "CONVERGENCE AXES",
    observationsLabel: "KEY OBSERVATIONS",
    weatherLabel: "WEATHER WINDOW",
    sourcesLabel: "SOURCES",
    caveat: "Observed facts only · Not investment advice",
    titleFallback: "Title unconfirmed",
    regionFallback: "Region unconfirmed",
    sourceFallback: "Source unconfirmed",
    timeFallback: "Time unconfirmed",
    coordsFallback: "Coordinates unconfirmed",
    crosshairLabel: "COORDINATE CROSSHAIR",
    vectorNote: "Vector coordinate grid · no external tiles",
    eventTag: "EVENT",
    watermarkTag: "FREE · WATERMARK",
    noWatermarkTag: "PRO · NO WATERMARK",
  },
};

export type BriefCardObservationInput = {
  label?: string | null;
  /** 값(문자열·숫자). 비었으면 missing 또는 「미확인」으로 적는다 */
  value?: string | number | null;
  /** 값이 비었을 때 대신 적을 글자 — 예: 「기준선 수집 중」 */
  missing?: string | null;
};

export type BriefCardObservation = {
  label: string;
  value: string;
};

export type BriefCardWeatherWindow = {
  label: string;
  detail: string;
};

export type BriefCardInput = {
  title?: string | null;
  region?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** 관측 시각 — epoch ms · ISO 문자열 · Date. 없거나 이상하면 「시각 미확인」 */
  observedAt?: number | string | Date | null;
  axes?: readonly (string | null | undefined)[] | null;
  observations?: readonly BriefCardObservationInput[] | null;
  weatherWindow?: { label?: string | null; detail?: string | null } | null;
  sources?: readonly (string | null | undefined)[] | null;
  /** 한 줄 관측 근거 — 없으면 그 줄을 뺀다 */
  detail?: string | null;
  includeWatermark?: boolean;
  lang?: LabelLanguage;
};

export type BriefCardPayload = {
  lang: LabelLanguage;
  title: string;
  region: string;
  lat: number | null;
  lng: number | null;
  /** epoch ms — 관측 시각. 없으면 null */
  observedAt: number | null;
  observedUtc: string;
  observedKst: string;
  axes: string[];
  observations: BriefCardObservation[];
  /** 없으면 null → 카드에서 통째로 뺀다 */
  weatherWindow: BriefCardWeatherWindow | null;
  sources: string[];
  detail: string | null;
  includeWatermark: boolean;
  caveat: string;
  /** 저장 파일 이름 — `ccg-brief-YYYYMMDD-HHMM.png` */
  filename: string;
};

/* ── 투자 권유 문구 필터 ──────────────────────────────────── */

/** 글 안에서 투자 권유 표현을 찾아 돌려준다. 없으면 빈 배열 */
export function findInvestmentAdviceTerms(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];
  for (const re of [ADVICE_KO_RE, ADVICE_EN_RE]) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null = re.exec(text);
    while (m) {
      found.push(m[0]);
      m = re.exec(text);
    }
    re.lastIndex = 0;
  }
  return found;
}

export function hasInvestmentAdvice(text: string): boolean {
  return findInvestmentAdviceTerms(text).length > 0;
}

/** 투자 권유 표현을 지운다 — 지어낸 대체 문구를 넣는 대신 그 표현만 뺀다 */
export function stripInvestmentAdvice(text: string): string {
  return text
    .replace(ADVICE_KO_RE, " ")
    .replace(ADVICE_EN_RE, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.:;)\]])/g, "$1")
    .replace(/([([{])\s+/g, "$1")
    .trim();
}

/* ── 시각·좌표·파일 이름 ──────────────────────────────────── */

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function validTimestamp(at: unknown): number | null {
  if (typeof at === "number") return Number.isFinite(at) ? at : null;
  if (at instanceof Date) {
    const t = at.getTime();
    return Number.isFinite(t) ? t : null;
  }
  if (typeof at === "string" && at.trim()) {
    const t = Date.parse(at);
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

/** `2026-12-26 11:38 UTC` — 이상한 값이면 「시각 미확인」 */
export function formatBriefCardUtc(at: number | null, lang: LabelLanguage = "ko"): string {
  if (at == null || !Number.isFinite(at)) return BRIEF_CARD_COPY[lang].timeFallback;
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return BRIEF_CARD_COPY[lang].timeFallback;
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} UTC`;
}

/** KST 는 UTC+9 고정 — 서버 시간대와 무관하게 같은 글자가 나온다 */
export function formatBriefCardKst(at: number | null, lang: LabelLanguage = "ko"): string {
  if (at == null || !Number.isFinite(at)) return BRIEF_CARD_COPY[lang].timeFallback;
  const d = new Date(at + 9 * 3_600_000);
  if (Number.isNaN(d.getTime())) return BRIEF_CARD_COPY[lang].timeFallback;
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} KST`;
}

/** 파일 이름 — UTC 기준 `ccg-brief-YYYYMMDD-HHMM.png` */
export function briefCardFileName(at: number | null): string {
  const ms = at != null && Number.isFinite(at) ? at : Date.now();
  const d = new Date(ms);
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return `ccg-brief-${safe.getUTCFullYear()}${pad2(safe.getUTCMonth() + 1)}${pad2(safe.getUTCDate())}-${pad2(safe.getUTCHours())}${pad2(safe.getUTCMinutes())}.png`;
}

/** `26.58°N 56.25°E` — 좌표가 없으면 「좌표 미확인」 */
export function formatBriefCardCoords(
  lat: number | null | undefined,
  lng: number | null | undefined,
  lang: LabelLanguage = "ko",
): string {
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return BRIEF_CARD_COPY[lang].coordsFallback;
  }
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return BRIEF_CARD_COPY[lang].coordsFallback;
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}°${ns} ${Math.abs(lng).toFixed(2)}°${ew}`;
}

/* ── 데이터 조립 ──────────────────────────────────────────── */

function cleanLine(raw: unknown): string {
  if (typeof raw === "number") return Number.isFinite(raw) ? String(raw) : "";
  if (typeof raw !== "string") return "";
  return raw.replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim();
}

function cleanCardText(raw: unknown): string {
  return stripInvestmentAdvice(cleanLine(raw));
}

function clipText(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function validLat(raw: unknown): number | null {
  return typeof raw === "number" && Number.isFinite(raw) && raw >= -90 && raw <= 90 ? raw : null;
}

function validLng(raw: unknown): number | null {
  return typeof raw === "number" && Number.isFinite(raw) && raw >= -180 && raw <= 180 ? raw : null;
}

/** 급유기 대수 — 없으면 「미확인」 */
export function tankerObservation(count: number | null | undefined): BriefCardObservationInput {
  const ok = typeof count === "number" && Number.isFinite(count);
  return {
    label: "급유기",
    value: ok ? `${count}대` : null,
    missing: BRIEF_CARD_UNCONFIRMED,
  };
}

/** 평시 대비 배수 — 없으면 「기준선 수집 중」 */
export function baselineObservation(multiple: number | null | undefined): BriefCardObservationInput {
  const ok = typeof multiple === "number" && Number.isFinite(multiple);
  const trimmed = ok ? Math.round(multiple * 100) / 100 : 0;
  return {
    label: "평소 대비",
    value: ok ? `${trimmed}x` : null,
    missing: BRIEF_CARD_BASELINE_PENDING,
  };
}

/**
 * 입력을 카드 페이로드로 조립한다 — 순수 함수, 시각·네트워크·DOM 없음.
 * 빈 칸은 「미확인」·「기준선 수집 중」으로 두고, 기상 창이 비면 null 로 빼 버린다.
 */
export function buildBriefCardPayload(input: BriefCardInput, now: number = Date.now()): BriefCardPayload {
  const lang: LabelLanguage = input.lang === "en" ? "en" : "ko";
  const copy = BRIEF_CARD_COPY[lang];

  const title = clipText(cleanCardText(input.title) || copy.titleFallback, 160);
  const region = clipText(cleanCardText(input.region) || copy.regionFallback, 80);
  const lat = validLat(input.lat);
  const lng = validLng(input.lng);
  const observedAt = validTimestamp(input.observedAt);

  const axes: string[] = [];
  for (const raw of input.axes ?? []) {
    const text = clipText(cleanCardText(raw), 32);
    if (!text) continue;
    if (!axes.includes(text)) axes.push(text);
    if (axes.length >= 8) break;
  }

  const observations: BriefCardObservation[] = [];
  for (const raw of input.observations ?? []) {
    if (!raw) continue;
    const label = clipText(cleanCardText(raw.label), 24);
    if (!label) continue;
    const valueText = cleanCardText(raw.value);
    const missing = cleanCardText(raw.missing);
    const value = clipText(valueText || missing || BRIEF_CARD_UNCONFIRMED, 48);
    observations.push({ label, value });
    if (observations.length >= 6) break;
  }

  const weatherDetail = cleanCardText(input.weatherWindow?.detail);
  const weatherWindow: BriefCardWeatherWindow | null = weatherDetail
    ? {
        label: clipText(cleanCardText(input.weatherWindow?.label) || copy.weatherLabel, 24),
        detail: clipText(weatherDetail, 140),
      }
    : null;

  const sources: string[] = [];
  for (const raw of input.sources ?? []) {
    const text = clipText(cleanCardText(raw), 80);
    if (!text) continue;
    if (!sources.includes(text)) sources.push(text);
    if (sources.length >= 6) break;
  }
  if (sources.length === 0) sources.push(copy.sourceFallback);

  const detailText = cleanCardText(input.detail);
  const detail = detailText ? clipText(detailText, 280) : null;

  return {
    lang,
    title,
    region,
    lat,
    lng,
    observedAt,
    observedUtc: observedAt != null ? formatBriefCardUtc(observedAt, lang) : copy.timeFallback,
    observedKst: observedAt != null ? formatBriefCardKst(observedAt, lang) : copy.timeFallback,
    axes,
    observations,
    weatherWindow,
    sources,
    detail,
    includeWatermark: input.includeWatermark !== false,
    caveat: copy.caveat,
    filename: briefCardFileName(observedAt ?? now),
  };
}

/** 카드에 실제로 찍히는 모든 글자 — 금지어 검사용 */
export function briefCardVisibleText(payload: BriefCardPayload): string {
  const copy = BRIEF_CARD_COPY[payload.lang];
  return [
    copy.kicker,
    copy.caption,
    copy.axesLabel,
    copy.observationsLabel,
    copy.sourcesLabel,
    copy.crosshairLabel,
    copy.vectorNote,
    copy.eventTag,
    payload.includeWatermark ? BRIEF_CARD_WATERMARK : "",
    payload.title,
    payload.region,
    payload.observedUtc,
    payload.observedKst,
    ...payload.axes,
    ...payload.observations.flatMap((o) => [o.label, o.value]),
    payload.weatherWindow?.label ?? "",
    payload.weatherWindow?.detail ?? "",
    ...payload.sources,
    payload.detail ?? "",
    payload.caveat,
  ]
    .filter(Boolean)
    .join("\n");
}

/** 수렴 경보(Flash) → 브리프 카드 입력. 관측된 축 이름과 독립 축 수만 싣는다 */
export function briefCardInputFromConvergence(args: {
  convergence: TheaterConvergenceFlashInfo;
  lat: number | null;
  lng: number | null;
  observedAt: number | null;
  source?: string | null;
  lang?: LabelLanguage;
}): Omit<BriefCardInput, "includeWatermark"> {
  const en = args.lang === "en";
  const c = args.convergence;
  const fact = en ? c.factEn : c.factKo;
  return {
    lang: en ? "en" : "ko",
    title: en ? c.titleEn : c.titleKo,
    region: en ? `${c.flashpointNameEn} · Convergence` : `${c.flashpointNameKo} 권역`,
    lat: args.lat,
    lng: args.lng,
    observedAt: args.observedAt,
    axes: en ? c.axisLabelsEn : c.axisLabelsKo,
    observations: [
      { label: en ? "Independent axes" : "독립 축", value: `${c.axisCount}${en ? "" : "개"}` },
      {
        label: en ? "Alert tier" : "경보 등급",
        value: c.tier === "critical" ? (en ? "CRITICAL" : "고강도") : en ? "ELEVATED" : "수렴 경보",
      },
    ],
    detail: fact || null,
    sources: [args.source || (en ? "CrossCheckGlobe convergence radar" : "CrossCheckGlobe 수렴 레이더")],
  };
}

/* ── Canvas 그리기 (1280×720 설계 좌표) ───────────────────── */

const MONO_FAMILY =
  '"JetBrains Mono", "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SANS_FAMILY =
  '"Pretendard Variable", Pretendard, "Noto Sans KR", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

const INK = {
  panel: "rgba(8, 15, 26, 0.86)",
  panelLine: "rgba(125, 211, 252, 0.34)",
  grid: "rgba(56, 189, 248, 0.07)",
  gridStrong: "rgba(56, 189, 248, 0.22)",
  cyan: "#7DD3FC",
  amber: "#FBBF24",
  amberBright: "#FDE68A",
  amberLine: "rgba(251, 191, 36, 0.6)",
  amberFill: "rgba(251, 191, 36, 0.08)",
  cyanFill: "rgba(56, 189, 248, 0.08)",
  text: "#E6F1FF",
  text2: "#CBD5E1",
  muted: "#94A3B8",
  dim: "#64748B",
  tile: "rgba(15, 23, 42, 0.72)",
  tileLine: "rgba(125, 211, 252, 0.28)",
  divider: "rgba(125, 211, 252, 0.28)",
  dividerStrong: "rgba(125, 211, 252, 0.5)",
} as const;

function monoFont(weight: number, size: number): string {
  return `${weight} ${size}px ${MONO_FAMILY}`;
}

function sansFont(weight: number, size: number): string {
  return `${weight} ${size}px ${SANS_FAMILY}`;
}

/** 글자를 maxWidth 안에서 줄바꿈한다. 긴 토큰은 글자 단위로 쪼갠다 */
export function wrapBriefCardText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const tokens: string[] = [];
  for (const word of clean.split(" ")) {
    if (ctx.measureText(word).width <= maxWidth) {
      tokens.push(word);
      continue;
    }
    let part = "";
    for (const ch of Array.from(word)) {
      if (part && ctx.measureText(part + ch).width > maxWidth) {
        tokens.push(part);
        part = ch;
      } else {
        part += ch;
      }
    }
    if (part) tokens.push(part);
  }

  const lines: string[] = [];
  let current = "";
  for (const token of tokens) {
    const candidate = current ? `${current} ${token}` : token;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = token;
    }
    if (lines.length >= maxLines) break;
  }
  if (lines.length < maxLines && current) lines.push(current);

  // 줄이 넘쳤으면 마지막 줄에 말줄임표
  const consumed = lines.join(" ").length;
  if (consumed < clean.length && lines.length > 0) {
    let last = lines[lines.length - 1]!;
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[lines.length - 1] = `${last.trimEnd()}…`;
  }
  return lines.slice(0, maxLines);
}

function drawDashedLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
  dash: number[],
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  color: string,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  // 좌상
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  // 우상
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  // 우하
  ctx.moveTo(x + w, y + h - len);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w - len, y + h);
  // 좌하
  ctx.moveTo(x + len, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h - len);
  ctx.stroke();
}

function normalizeLng(lng: number): number {
  let v = lng;
  while (v > 180) v -= 360;
  while (v < -180) v += 360;
  return v;
}

function formatGridLat(lat: number): string {
  const v = Math.max(-90, Math.min(90, lat));
  return `${Math.abs(v).toFixed(1)}°${v >= 0 ? "N" : "S"}`;
}

function formatGridLng(lng: number): string {
  const v = normalizeLng(lng);
  return `${Math.abs(v).toFixed(1)}°${v >= 0 ? "E" : "W"}`;
}

function drawCrosshairPanel(ctx: CanvasRenderingContext2D, payload: BriefCardPayload): void {
  const copy = BRIEF_CARD_COPY[payload.lang];
  const px = 848;
  const py = 88;
  const pw = 384;
  const ph = 548;

  ctx.fillStyle = INK.panel;
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = INK.panelLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);

  ctx.fillStyle = INK.cyan;
  ctx.font = monoFont(600, 11);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(copy.crosshairLabel, px + 20, py + 24);

  const mx = px + 20;
  const my = py + 38;
  const mw = pw - 40;
  const mh = 394;
  const cx = mx + mw / 2;
  const cy = my + mh / 2;

  ctx.fillStyle = "rgba(2, 8, 16, 0.86)";
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = INK.gridStrong;
  ctx.lineWidth = 1;
  ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);

  const hasPoint = payload.lat != null && payload.lng != null;

  // 내부 격자 — 4×4 셀. 외부 타일을 전혀 쓰지 않는다
  ctx.strokeStyle = INK.gridStrong;
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i += 1) {
    const gx = mx + (mw * i) / 4;
    ctx.beginPath();
    ctx.moveTo(gx, my);
    ctx.lineTo(gx, my + mh);
    ctx.stroke();
    const gy = my + (mh * i) / 4;
    ctx.beginPath();
    ctx.moveTo(mx, gy);
    ctx.lineTo(mx + mw, gy);
    ctx.stroke();
  }

  if (hasPoint) {
    const lat = payload.lat as number;
    const lng = payload.lng as number;
    const spanLat = 3;
    const spanLng = 6;
    const top = lat + spanLat;
    const bottom = lat - spanLat;

    // 격자 눈금 — 위도 4개, 경도 4개
    ctx.font = monoFont(500, 10);
    ctx.fillStyle = INK.dim;
    ctx.textAlign = "left";
    for (let i = 1; i <= 3; i += 1) {
      const frac = i / 4;
      const gx = mx + mw * frac;
      ctx.fillText(formatGridLng(lng - spanLng + spanLng * 2 * frac), Math.min(gx + 3, mx + mw - 38), my + mh - 6);
      const gy = my + mh * frac;
      const latVal = top - (top - bottom) * frac;
      ctx.fillText(formatGridLat(latVal), mx + 4, gy - 4);
    }

    // 십자선 — 사건 지점이 패널 한가운데
    drawDashedLine(ctx, mx, cy, mx + mw, cy, "rgba(251, 191, 36, 0.55)", 1, [5, 5]);
    drawDashedLine(ctx, cx, my, cx, my + mh, "rgba(251, 191, 36, 0.55)", 1, [5, 5]);

    drawCornerBrackets(ctx, mx, my, mw, mh, 16, INK.amberLine);

    ctx.strokeStyle = INK.amber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = INK.amber;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = INK.amberBright;
    ctx.font = monoFont(700, 10);
    ctx.textAlign = "left";
    ctx.fillText(copy.eventTag, cx + 16, cy - 8);
  } else {
    ctx.fillStyle = INK.dim;
    ctx.font = monoFont(600, 16);
    ctx.textAlign = "center";
    ctx.fillText(copy.coordsFallback, cx, cy);
    ctx.textAlign = "left";
    drawCornerBrackets(ctx, mx, my, mw, mh, 16, INK.gridStrong);
  }

  // 패널 아래 큰 좌표
  const belowY = my + mh + 30;
  ctx.textAlign = "left";
  if (hasPoint) {
    const coord = formatBriefCardCoords(payload.lat, payload.lng, payload.lang);
    ctx.fillStyle = INK.amberBright;
    ctx.font = monoFont(700, 22);
    ctx.fillText(coord, px + 20, belowY);
    ctx.fillStyle = INK.muted;
    ctx.font = monoFont(500, 12);
    ctx.fillText(
      `lat ${(payload.lat as number).toFixed(4)} · lng ${(payload.lng as number).toFixed(4)}`,
      px + 20,
      belowY + 24,
    );
  } else {
    ctx.fillStyle = INK.muted;
    ctx.font = monoFont(700, 18);
    ctx.fillText(copy.coordsFallback, px + 20, belowY);
  }
  ctx.fillStyle = INK.dim;
  ctx.font = monoFont(500, 10);
  ctx.fillText(copy.vectorNote, px + 20, py + ph - 16);
}

/**
 * 카드를 2D 컨텍스트에 직접 그린다 — 순수 그리기, 비동기·DOM 없음.
 * 설계 좌표는 1280×720 이고, 다른 크기는 scale 로 맞춘다.
 */
export function drawBriefCard(
  ctx: CanvasRenderingContext2D,
  payload: BriefCardPayload,
  width: number = BRIEF_CARD_WIDTH,
  height: number = BRIEF_CARD_HEIGHT,
): void {
  const copy = BRIEF_CARD_COPY[payload.lang];
  const W = BRIEF_CARD_WIDTH;
  const H = BRIEF_CARD_HEIGHT;
  const M = 48;
  const leftRight = 824;
  const colWidth = leftRight - M;

  ctx.save();
  ctx.scale(width / W, height / H);

  // 배경 + 옅은 전역 좌표 격자
  ctx.fillStyle = BRIEF_CARD_BG;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = INK.grid;
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
    ctx.stroke();
  }

  // 상단 강조선
  ctx.fillStyle = INK.amber;
  ctx.fillRect(0, 0, W, 4);

  // 머리글
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = INK.cyan;
  ctx.font = monoFont(600, 15);
  ctx.fillText(copy.kicker, M, 48);

  ctx.textAlign = "right";
  ctx.fillStyle = INK.muted;
  ctx.font = monoFont(500, 12);
  ctx.fillText(
    `${copy.caption} · ${payload.includeWatermark ? copy.watermarkTag : copy.noWatermarkTag}`,
    W - M,
    48,
  );
  ctx.textAlign = "left";

  ctx.strokeStyle = INK.dividerStrong;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(M, 64.5);
  ctx.lineTo(W - M, 64.5);
  ctx.stroke();

  /* ── 왼쪽 칼럼 ── */
  let cursor = 92;

  // 제목
  ctx.fillStyle = INK.text;
  ctx.font = sansFont(800, 36);
  const titleLines = wrapBriefCardText(ctx, payload.title, colWidth, 2);
  for (const line of titleLines) {
    cursor += 42;
    ctx.fillText(line, M, cursor);
  }
  cursor += 8;

  // 지역
  ctx.fillStyle = INK.text;
  ctx.font = sansFont(700, 18);
  ctx.fillText(clipToWidth(ctx, payload.region, colWidth), M, cursor + 20);
  cursor += 28;

  // 좌표 · UTC · KST
  ctx.fillStyle = INK.muted;
  ctx.font = monoFont(500, 13);
  const coord = formatBriefCardCoords(payload.lat, payload.lng, payload.lang);
  const metaLine = `${coord} · ${payload.observedUtc} · ${payload.observedKst}`;
  ctx.fillText(clipToWidth(ctx, metaLine, colWidth), M, cursor + 14);
  cursor += 26;

  // 한 줄 관측 근거
  if (payload.detail) {
    ctx.fillStyle = INK.text2;
    ctx.font = sansFont(400, 14);
    const detailLines = wrapBriefCardText(ctx, payload.detail, colWidth, 2);
    for (const line of detailLines) {
      cursor += 20;
      ctx.fillText(line, M, cursor);
    }
    cursor += 8;
  }

  // 수렴 축 칩
  if (payload.axes.length > 0) {
    ctx.fillStyle = INK.amber;
    ctx.font = monoFont(600, 11);
    ctx.fillText(copy.axesLabel, M, cursor + 12);
    cursor += 20;

    ctx.font = monoFont(700, 14);
    let chipX = M;
    const chipH = 26;
    const padX = 10;
    const gap = 8;
    for (const axis of payload.axes) {
      const tw = ctx.measureText(axis).width;
      const cw = Math.min(colWidth, tw + padX * 2);
      if (chipX > M && chipX + cw > M + colWidth) {
        chipX = M;
        cursor += chipH + gap;
      }
      ctx.fillStyle = INK.amberFill;
      ctx.fillRect(chipX, cursor, cw, chipH);
      ctx.strokeStyle = INK.amberLine;
      ctx.lineWidth = 1;
      ctx.strokeRect(chipX + 0.5, cursor + 0.5, cw - 1, chipH - 1);
      ctx.fillStyle = INK.amberBright;
      ctx.fillText(axis, chipX + padX, cursor + 18);
      chipX += cw + gap;
    }
    cursor += chipH + 8;
  }

  // 핵심 관측 타일
  if (payload.observations.length > 0) {
    ctx.fillStyle = INK.amber;
    ctx.font = monoFont(600, 11);
    ctx.fillText(copy.observationsLabel, M, cursor + 12);
    cursor += 20;

    const count = payload.observations.length;
    const cols = count === 1 ? 1 : count === 2 ? 2 : 3;
    const gap = 10;
    const tileW = (colWidth - gap * (cols - 1)) / cols;
    const tileH = 82;
    const rows = Math.ceil(count / cols);

    payload.observations.forEach((obs, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = M + c * (tileW + gap);
      const y = cursor + r * (tileH + gap);

      ctx.fillStyle = INK.tile;
      ctx.fillRect(x, y, tileW, tileH);
      ctx.strokeStyle = INK.tileLine;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, tileW - 1, tileH - 1);

      ctx.fillStyle = INK.cyan;
      ctx.font = monoFont(600, 11);
      ctx.fillText(clipToWidth(ctx, obs.label, tileW - 24), x + 12, y + 20);

      // 값 — 길면 글꼴을 줄여 두 줄까지
      const innerW = tileW - 24;
      ctx.fillStyle = INK.text;
      ctx.font = monoFont(700, 26);
      if (ctx.measureText(obs.value).width <= innerW) {
        ctx.fillText(obs.value, x + 12, y + tileH - 14);
      } else {
        ctx.font = monoFont(700, 17);
        const lines = wrapBriefCardText(ctx, obs.value, innerW, 2);
        lines.forEach((line, idx) => {
          ctx.fillText(line, x + 12, y + tileH - 30 + idx * 20);
        });
      }
    });
    cursor += rows * (tileH + gap) + 4;
  }

  // 기상 창 — 있을 때만
  if (payload.weatherWindow) {
    const boxH = 42;
    ctx.fillStyle = INK.cyanFill;
    ctx.fillRect(M, cursor, colWidth, boxH);
    ctx.strokeStyle = INK.tileLine;
    ctx.lineWidth = 1;
    ctx.strokeRect(M + 0.5, cursor + 0.5, colWidth - 1, boxH - 1);
    ctx.fillStyle = INK.cyan;
    ctx.font = monoFont(600, 10);
    ctx.fillText(payload.weatherWindow.label, M + 10, cursor + 16);
    ctx.fillStyle = INK.text2;
    ctx.font = sansFont(500, 13);
    ctx.fillText(clipToWidth(ctx, payload.weatherWindow.detail, colWidth - 20), M + 10, cursor + 33);
    cursor += boxH + 8;
  }

  // 출처
  ctx.fillStyle = INK.amber;
  ctx.font = monoFont(600, 11);
  ctx.fillText(copy.sourcesLabel, M, cursor + 12);
  cursor += 20;
  ctx.fillStyle = INK.text2;
  ctx.font = monoFont(500, 12);
  // 하단 구분선(656)을 넘지 않게 남은 높이에 따라 줄 수를 조절한다
  const maxSourceLines = cursor + 52 <= 648 ? 2 : 1;
  const sourceLines = wrapBriefCardText(ctx, payload.sources.join(" · "), colWidth, maxSourceLines);
  for (const line of sourceLines) {
    ctx.fillText(line, M, cursor + 12);
    cursor += 16;
  }

  /* ── 오른쪽 십자선 패널 ── */
  drawCrosshairPanel(ctx, payload);

  /* ── 하단 ── */
  ctx.strokeStyle = INK.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(M, 656.5);
  ctx.lineTo(W - M, 656.5);
  ctx.stroke();

  ctx.fillStyle = INK.muted;
  ctx.font = monoFont(500, 12);
  ctx.textAlign = "left";
  ctx.fillText(payload.caveat, M, 682, payload.includeWatermark ? 760 : W - M * 2);

  if (payload.includeWatermark) {
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(230, 241, 255, 0.92)";
    ctx.font = monoFont(800, 20);
    ctx.fillText(BRIEF_CARD_WATERMARK, W - M, 684);
    ctx.textAlign = "left";
  }

  ctx.restore();
}

function clipToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out.trimEnd()}…`;
}

/* ── PNG 변환 · 저장 ───────────────────────────────────────── */

export type BriefCardCanvasDeps = {
  /** 테스트용 — 브라우저가 아니면 주입한다 */
  createCanvas?: () => HTMLCanvasElement;
};

export type BriefCardDownloadResult =
  | { ok: true; filename: string }
  | { ok: false; error: string };

/**
 * 브리프 카드를 PNG Blob 으로 만든다. 외부 타일·이미지를 쓰지 않았으므로
 * `canvas.toBlob` 이 CORS 오염 없이 통한다.
 */
export async function renderBriefCardPng(
  payload: BriefCardPayload,
  width: number = BRIEF_CARD_WIDTH,
  height: number = BRIEF_CARD_HEIGHT,
  deps: BriefCardCanvasDeps = {},
): Promise<Blob> {
  if (!(width > 0) || !(height > 0)) {
    throw new Error("브리프 카드 크기가 올바르지 않습니다");
  }
  const createCanvas =
    deps.createCanvas ??
    (() => {
      if (typeof document === "undefined") {
        throw new Error("브라우저에서만 브리프 카드를 만들 수 있습니다");
      }
      return document.createElement("canvas");
    });
  const canvas = createCanvas();
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D 컨텍스트를 열 수 없습니다");
  drawBriefCard(ctx, payload, width, height);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), "image/png");
  });
  if (!blob) throw new Error("PNG 변환에 실패했습니다");
  return blob;
}

/**
 * 카드를 PNG 로 내려받는다 — 성공·실패를 솔직한 결과로 돌려준다.
 * 실패 문구는 지어내지 않고 실제 원인(`err.message`)만 짧게 붙인다.
 */
export async function downloadBriefCardPng(
  payload: BriefCardPayload,
  options: { width?: number; height?: number; deps?: BriefCardCanvasDeps } = {},
): Promise<BriefCardDownloadResult> {
  const en = payload.lang === "en";
  try {
    const blob = await renderBriefCardPng(payload, options.width, options.height, options.deps);
    if (
      typeof document === "undefined" ||
      typeof URL === "undefined" ||
      typeof URL.createObjectURL !== "function"
    ) {
      return {
        ok: false,
        error: en
          ? "Could not save the brief card PNG — file download is not available in this environment."
          : "브리프 카드 PNG를 저장하지 못했습니다 — 이 환경에서는 파일 저장을 지원하지 않습니다.",
      };
    }
    const objectUrl = URL.createObjectURL(blob);
    try {
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = payload.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    }
    return { ok: true, filename: payload.filename };
  } catch (err) {
    const detail = err instanceof Error && err.message ? err.message : en ? "unknown error" : "알 수 없는 오류";
    return {
      ok: false,
      error: en
        ? `Could not save the brief card PNG — ${detail}`
        : `브리프 카드 PNG를 저장하지 못했습니다 — ${detail}`,
    };
  }
}
