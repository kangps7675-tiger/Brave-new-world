/**
 * 전선별 3~4축 동시 수렴 지정학 Flash.
 *
 * 화약고 21곳(`preConflictConvergence.ts`)마다 「독립 축」이 같은 시점에 3개 이상 활성이면
 * 지정학 Flash를 세운다. 3축은 `elevated`, 4축 이상은 `critical`이다.
 *
 * 지키는 선
 *  - 단일 축 소음(정찰기 1대, KCNA 성명 1건, 평범한 기사 1건)은 절대 Flash가 되지 않는다.
 *    같은 축의 사건이 몇 건이든 하나의 축으로만 센다.
 *  - 「전쟁 확률 XX%」, 「임박」, 매수·매도 의견 같은 예측·전망 문구를 만들지 않는다.
 *    활성 축 이름과 실측 근거만 적는다.
 *  - 새 유료 API는 없다. `preConflictConvergence` 6축 + 이미 쓰는 무료 라우트
 *    (UKMTO · IODA 인터넷 장애 · 시세 선물 · Tier 1 보도)를 그대로 쓴다.
 *  - 같은 화약고는 쿨다운(6시간) 안에 다시 울리지 않는다(세션 메모리 + localStorage).
 *  - 순수 함수만 둔다(React·네트워크 없음). 감시자는
 *    `src/components/globe/TheaterConvergenceFlashWatcher.tsx`다.
 */

import type { InternetOutageAlert } from "@/lib/internetOutages";
import type { PrepositioningSnapshot } from "@/lib/militaryPrepositioning";
import type { StockTickerItem } from "@/lib/stockTickers";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import {
  PRECONFLICT_AXES,
  PRECONFLICT_FLASHPOINTS,
  PRECONFLICT_WINDOW_HOURS,
  buildPreConflictConvergence,
  isRumorText,
  pointInFlashpoint,
  shortText,
  textHasKeyword,
  type PreConflictAxisId,
  type PreConflictFlashpoint,
  type PreConflictRadarRow,
} from "@/lib/preConflictConvergence";
import {
  pushFlashAlert,
  type FlashAlert,
  type FlashAlertInput,
  type TheaterConvergenceFlashInfo,
  type TheaterConvergenceTier,
} from "@/lib/flashAlert";

/** 3개 독립 축 이상이면 수렴 경보 */
export const THEATER_CONVERGENCE_MIN_AXES = 3;
/** 4개 독립 축 이상이면 최고 등급(critical) */
export const THEATER_CONVERGENCE_CRITICAL_AXES = 4;
/** 같은 화약고 재알림 금지 시간 — 6시간 */
export const THEATER_CONVERGENCE_COOLDOWN_MS = 6 * 3_600_000;
/** UKMTO 사건을 최근으로 보는 창(시간) — `militaryPrepositioning.ts`와 같은 값 */
export const THEATER_UKMTO_WINDOW_HOURS = 72;
/** 선물 시세(CL=F·BZ=F)를 「급변」으로 보는 전일 대비 절대 등락률(%) */
export const THEATER_OIL_MOVE_MIN_PCT = 3;

export type TheaterSupplementalAxisId =
  | "ukmto"
  | "oil-futures"
  | "internet-outage"
  | "frontline-strike";

export type TheaterConvergenceAxisId = PreConflictAxisId | TheaterSupplementalAxisId;

export type TheaterConvergenceAxisLabel = { ko: string; en: string };

export type TheaterConvergenceAxisHit = {
  id: TheaterConvergenceAxisId;
  labelKo: string;
  labelEn: string;
  detailKo: string;
  detailEn: string;
  /** 같은 축에서 잡힌 사건 수 — 축 개수에는 쓰지 않는다 */
  evidenceCount: number;
};

export type TheaterConvergenceProfile = {
  flashpointId: string;
  shortKo: string;
  shortEn: string;
  labels: Partial<Record<TheaterConvergenceAxisId, TheaterConvergenceAxisLabel>>;
  /** 이 화약고에만 붙는 보완 독립 축 */
  supplemental: readonly TheaterSupplementalAxisId[];
  /** IODA 인터넷 장애를 대조할 ISO 3166-1 alpha-2 국가 코드 */
  countryCodes?: readonly string[];
};

export type TheaterConvergenceSnapshot = PrepositioningSnapshot & {
  /** /api/internet-outages — IODA 인터넷 장애 경보 */
  internetOutages?: readonly InternetOutageAlert[] | null;
};

export type TheaterConvergenceDecision = {
  flashpointId: string;
  nameKo: string;
  nameEn: string;
  shortKo: string;
  shortEn: string;
  lat: number;
  lng: number;
  tier: TheaterConvergenceTier;
  axisCount: number;
  axes: readonly TheaterConvergenceAxisHit[];
  titleKo: string;
  titleEn: string;
  textKo: string;
  textEn: string;
  factKo: string;
  factEn: string;
};

/* ── 축 이름 ──────────────────────────────────────────────── */

const BASE_LABELS: Record<TheaterConvergenceAxisId, TheaterConvergenceAxisLabel> = {
  ...Object.fromEntries(
    PRECONFLICT_AXES.map((a) => [a.id, { ko: a.shortKo, en: a.shortEn }]),
  ) as Record<PreConflictAxisId, TheaterConvergenceAxisLabel>,
  ukmto: { ko: "UKMTO·선박", en: "UKMTO·vessels" },
  "oil-futures": { ko: "선물 시세", en: "Futures move" },
  "internet-outage": { ko: "인터넷 단절", en: "Internet outage" },
  "frontline-strike": { ko: "전선 타격", en: "Frontline strikes" },
};

/** 한반도·서해 NLL — 항공·항행경보·공식발표·지진·열점·시장 */
const KOREA_LABELS: Partial<Record<TheaterConvergenceAxisId, TheaterConvergenceAxisLabel>> = {
  "military-air": { ko: "항공", en: "Air" },
  "exercise-navarea": { ko: "항행경보", en: "Maritime warnings" },
  "cyber-grid": { ko: "지진·열점", en: "Seismic·thermal" },
  "market-move": { ko: "시장", en: "Markets" },
  "official-alert": { ko: "공식발표", en: "Official" },
};

/** 대만해협·동중국해·남중국해 — 항공·해상·공식발표·항행경보·예측시장 */
const TAIWAN_SEA_LABELS: Partial<Record<TheaterConvergenceAxisId, TheaterConvergenceAxisLabel>> = {
  "military-air": { ko: "항공·해상", en: "Air·sea" },
  "exercise-navarea": { ko: "항행경보", en: "Maritime warnings" },
  "cyber-grid": { ko: "사이버·열점", en: "Cyber·thermal" },
  "market-move": { ko: "예측시장", en: "Prediction market" },
  "official-alert": { ko: "공식발표", en: "Official" },
};

/** 홍해·발트해 등 해상 화약고 — UKMTO·항행경보·선물 시세 */
const MARITIME_LABELS: Partial<Record<TheaterConvergenceAxisId, TheaterConvergenceAxisLabel>> = {
  "military-air": { ko: "항공", en: "Air" },
  "exercise-navarea": { ko: "항행경보", en: "Maritime warnings" },
  "cyber-grid": { ko: "지진·열점", en: "Seismic·thermal" },
  "market-move": { ko: "시장", en: "Markets" },
  "official-alert": { ko: "공식발표", en: "Official" },
  ukmto: { ko: "UKMTO·선박", en: "UKMTO·vessels" },
  "oil-futures": { ko: "선물 시세", en: "Futures move" },
};

/** 육상 전선 — 군사훈련·지진·열점·인터넷 단절·전선 타격·공식발표 */
const LAND_LABELS: Partial<Record<TheaterConvergenceAxisId, TheaterConvergenceAxisLabel>> = {
  "military-air": { ko: "항공", en: "Air" },
  "exercise-navarea": { ko: "군사훈련", en: "Drills" },
  "cyber-grid": { ko: "지진·열점", en: "Seismic·thermal" },
  "market-move": { ko: "시장", en: "Markets" },
  "official-alert": { ko: "공식발표", en: "Official" },
  "internet-outage": { ko: "인터넷 단절", en: "Internet outage" },
  "frontline-strike": { ko: "전선 타격", en: "Frontline strikes" },
  ukmto: { ko: "UKMTO·선박", en: "UKMTO·vessels" },
};

const LAND_SUPPLEMENTAL: readonly TheaterSupplementalAxisId[] = ["internet-outage", "frontline-strike"];
const MARITIME_SUPPLEMENTAL: readonly TheaterSupplementalAxisId[] = ["ukmto", "internet-outage"];

/** 화약고 21곳의 전선별 축 구성 */
export const THEATER_CONVERGENCE_PROFILES: Readonly<Record<string, TheaterConvergenceProfile>> = {
  "fp-taiwan-strait": {
    flashpointId: "fp-taiwan-strait",
    shortKo: "대만해협",
    shortEn: "Taiwan Strait",
    labels: TAIWAN_SEA_LABELS,
    supplemental: MARITIME_SUPPLEMENTAL,
    countryCodes: ["TW", "CN"],
  },
  "fp-korea-nll": {
    flashpointId: "fp-korea-nll",
    shortKo: "한반도",
    shortEn: "Korean Peninsula",
    labels: KOREA_LABELS,
    supplemental: MARITIME_SUPPLEMENTAL,
    countryCodes: ["KP", "KR"],
  },
  "fp-moldova": {
    flashpointId: "fp-moldova",
    shortKo: "몰도바",
    shortEn: "Moldova",
    labels: LAND_LABELS,
    supplemental: LAND_SUPPLEMENTAL,
    countryCodes: ["MD"],
  },
  "fp-balkans": {
    flashpointId: "fp-balkans",
    shortKo: "서발칸",
    shortEn: "Western Balkans",
    labels: LAND_LABELS,
    supplemental: LAND_SUPPLEMENTAL,
    countryCodes: ["RS", "XK", "BA", "ME"],
  },
  "fp-lac": {
    flashpointId: "fp-lac",
    shortKo: "인도-중국 LAC",
    shortEn: "India–China LAC",
    labels: LAND_LABELS,
    supplemental: LAND_SUPPLEMENTAL,
    countryCodes: ["IN", "CN"],
  },
  "fp-south-china-sea": {
    flashpointId: "fp-south-china-sea",
    shortKo: "남중국해",
    shortEn: "South China Sea",
    labels: TAIWAN_SEA_LABELS,
    supplemental: MARITIME_SUPPLEMENTAL,
    countryCodes: ["PH", "CN", "VN", "MY"],
  },
  "fp-arctic": {
    flashpointId: "fp-arctic",
    shortKo: "북극",
    shortEn: "Arctic",
    labels: MARITIME_LABELS,
    supplemental: MARITIME_SUPPLEMENTAL,
    countryCodes: ["NO", "RU", "IS", "GL"],
  },
  "fp-venezuela": {
    flashpointId: "fp-venezuela",
    shortKo: "베네수엘라",
    shortEn: "Venezuela–Guyana",
    labels: MARITIME_LABELS,
    supplemental: ["ukmto", "internet-outage", "frontline-strike"],
    countryCodes: ["VE", "GY"],
  },
  "fp-sahel": {
    flashpointId: "fp-sahel",
    shortKo: "사헬",
    shortEn: "Sahel & Horn",
    labels: LAND_LABELS,
    supplemental: ["ukmto", "internet-outage", "frontline-strike"],
    countryCodes: ["ML", "SD", "ET", "ER", "NE", "BF", "SO"],
  },
  "fp-baltic": {
    flashpointId: "fp-baltic",
    shortKo: "발트해",
    shortEn: "Baltic Sea",
    labels: MARITIME_LABELS,
    supplemental: MARITIME_SUPPLEMENTAL,
    countryCodes: ["EE", "LV", "LT", "FI", "SE", "PL", "RU"],
  },
  "fp-cuba-caribbean": {
    flashpointId: "fp-cuba-caribbean",
    shortKo: "쿠바·카리브해",
    shortEn: "Cuba & Caribbean",
    labels: MARITIME_LABELS,
    supplemental: MARITIME_SUPPLEMENTAL,
    countryCodes: ["CU"],
  },
  "fp-red-sea-bab-el-mandeb": {
    flashpointId: "fp-red-sea-bab-el-mandeb",
    shortKo: "홍해",
    shortEn: "Red Sea",
    labels: MARITIME_LABELS,
    supplemental: ["ukmto", "internet-outage", "oil-futures"],
    countryCodes: ["YE", "SA", "DJ", "ER", "SO", "EG", "SD"],
  },
  "fp-suwalki-kaliningrad": {
    flashpointId: "fp-suwalki-kaliningrad",
    shortKo: "수왈키·칼리닌그라드",
    shortEn: "Suwałki–Kaliningrad",
    labels: LAND_LABELS,
    supplemental: LAND_SUPPLEMENTAL,
    countryCodes: ["LT", "PL", "RU"],
  },
  "fp-greenland-giuk": {
    flashpointId: "fp-greenland-giuk",
    shortKo: "그린란드·GIUK",
    shortEn: "Greenland–GIUK",
    labels: MARITIME_LABELS,
    supplemental: MARITIME_SUPPLEMENTAL,
    countryCodes: ["GL", "IS", "GB", "DK", "NO"],
  },
  "fp-panama-canal": {
    flashpointId: "fp-panama-canal",
    shortKo: "파나마 운하",
    shortEn: "Panama Canal",
    labels: MARITIME_LABELS,
    supplemental: MARITIME_SUPPLEMENTAL,
    countryCodes: ["PA"],
  },
  "fp-east-china-sea": {
    flashpointId: "fp-east-china-sea",
    shortKo: "동중국해",
    shortEn: "East China Sea",
    labels: TAIWAN_SEA_LABELS,
    supplemental: MARITIME_SUPPLEMENTAL,
    countryCodes: ["CN", "TW", "JP"],
  },
  "fp-kashmir-loc": {
    flashpointId: "fp-kashmir-loc",
    shortKo: "카슈미르",
    shortEn: "Kashmir",
    labels: LAND_LABELS,
    supplemental: LAND_SUPPLEMENTAL,
    countryCodes: ["IN", "PK"],
  },
  "fp-south-caucasus": {
    flashpointId: "fp-south-caucasus",
    shortKo: "남코카서스",
    shortEn: "South Caucasus",
    labels: LAND_LABELS,
    supplemental: LAND_SUPPLEMENTAL,
    countryCodes: ["AM", "AZ"],
  },
  "fp-belarus-north": {
    flashpointId: "fp-belarus-north",
    shortKo: "우크라이나 북부",
    shortEn: "Northern Ukraine",
    labels: LAND_LABELS,
    supplemental: LAND_SUPPLEMENTAL,
    countryCodes: ["BY", "UA", "RU"],
  },
  "fp-drc-great-lakes": {
    flashpointId: "fp-drc-great-lakes",
    shortKo: "콩고 동부",
    shortEn: "Eastern DRC",
    labels: LAND_LABELS,
    supplemental: LAND_SUPPLEMENTAL,
    countryCodes: ["CD", "RW", "BI", "UG"],
  },
  "fp-central-asia-caspian": {
    flashpointId: "fp-central-asia-caspian",
    shortKo: "중앙아시아·카스피해",
    shortEn: "Central Asia–Caspian",
    labels: LAND_LABELS,
    supplemental: ["internet-outage", "oil-futures"],
    countryCodes: ["KZ", "UZ", "TM", "KG", "TJ"],
  },
};

function resolveProfile(fp: PreConflictFlashpoint): TheaterConvergenceProfile {
  const known = THEATER_CONVERGENCE_PROFILES[fp.id];
  if (known) return known;
  return {
    flashpointId: fp.id,
    shortKo: fp.nameKo,
    shortEn: fp.nameEn,
    labels: {},
    supplemental: [],
  };
}

function labelFor(profile: TheaterConvergenceProfile, id: TheaterConvergenceAxisId): TheaterConvergenceAxisLabel {
  return profile.labels[id] ?? BASE_LABELS[id];
}

/* ── 보완 독립 축 판정 ────────────────────────────────────── */

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function timeInWindow(value: string | null | undefined, since: number, now: number): boolean {
  if (!value) return false;
  const at = Date.parse(value);
  return Number.isFinite(at) && at >= since && at <= now + 15 * 60_000;
}

function evalUkmtoAxis(
  snapshot: TheaterConvergenceSnapshot,
  fp: PreConflictFlashpoint,
  profile: TheaterConvergenceProfile,
): TheaterConvergenceAxisHit | null {
  const ukmto: readonly UkmtoIncidentPoint[] | null | undefined = snapshot.ukmto;
  if (!ukmto) return null;
  const since = snapshot.now - THEATER_UKMTO_WINDOW_HOURS * 3_600_000;
  const hits = ukmto.filter(
    (incident) =>
      isFiniteNum(incident.lat) &&
      isFiniteNum(incident.lng) &&
      pointInFlashpoint(incident.lat, incident.lng, fp) &&
      timeInWindow(incident.utcDateOfIncident || incident.utcDateCreated || null, since, snapshot.now),
  );
  if (hits.length === 0) return null;
  const types = [...new Set(hits.map((h) => h.incidentTypeName).filter(Boolean))].slice(0, 3);
  const typeText = types.length > 0 ? ` · ${types.join(", ")}` : "";
  const label = labelFor(profile, "ukmto");
  return {
    id: "ukmto",
    labelKo: label.ko,
    labelEn: label.en,
    detailKo: `UKMTO 최근 ${THEATER_UKMTO_WINDOW_HOURS}시간 ${hits.length}건${typeText}`,
    detailEn: `UKMTO ${hits.length} in the last ${THEATER_UKMTO_WINDOW_HOURS}h${typeText}`,
    evidenceCount: hits.length,
  };
}

function evalOilFuturesAxis(
  snapshot: TheaterConvergenceSnapshot,
  profile: TheaterConvergenceProfile,
): TheaterConvergenceAxisHit | null {
  const stocks: readonly StockTickerItem[] | null | undefined = snapshot.stocks;
  if (!stocks) return null;
  const moves = stocks.filter(
    (t) =>
      (t.symbol === "CL=F" || t.symbol === "BZ=F") &&
      t.stale !== true &&
      isFiniteNum(t.changePercent) &&
      Math.abs(t.changePercent) >= THEATER_OIL_MOVE_MIN_PCT,
  );
  if (moves.length === 0) return null;
  const parts = moves.map((t) => {
    const pct = Math.round((t.changePercent as number) * 10) / 10;
    return `${t.symbol} ${pct >= 0 ? "+" : "−"}${Math.abs(pct)}%`;
  });
  const label = labelFor(profile, "oil-futures");
  return {
    id: "oil-futures",
    labelKo: label.ko,
    labelEn: label.en,
    detailKo: `전일 대비 ${parts.join(" · ")} (임계 ±${THEATER_OIL_MOVE_MIN_PCT}%)`,
    detailEn: `vs prior close ${parts.join(" · ")} (threshold ±${THEATER_OIL_MOVE_MIN_PCT}%)`,
    evidenceCount: moves.length,
  };
}

function evalInternetOutageAxis(
  snapshot: TheaterConvergenceSnapshot,
  profile: TheaterConvergenceProfile,
): TheaterConvergenceAxisHit | null {
  const alerts = snapshot.internetOutages;
  const codes = profile.countryCodes;
  if (!alerts || !codes || codes.length === 0) return null;
  const codeSet = new Set(codes);
  const since = snapshot.now - PRECONFLICT_WINDOW_HOURS * 3_600_000;
  const hits = alerts
    .filter(
      (a) =>
        codeSet.has(a.countryCode) &&
        timeInWindow(a.lastSeenTime || a.startTime, since, snapshot.now),
    )
    .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "critical" ? -1 : 1));
  if (hits.length === 0) return null;
  const first = hits[0]!;
  const label = labelFor(profile, "internet-outage");
  return {
    id: "internet-outage",
    labelKo: label.ko,
    labelEn: label.en,
    detailKo: `IODA 인터넷 장애 경보 ${hits.length}건 (${first.countryName}, ${first.severity})`,
    detailEn: `IODA internet outage alerts ${hits.length} (${first.countryName}, ${first.severity})`,
    evidenceCount: hits.length,
  };
}

/** 전선 타격·포격·공습을 가리키는 보도 문구 — 노동 파업(strike) 같은 일반 단어는 피한다 */
const FRONTLINE_STRIKE_RE =
  /\bairstrikes?\b|\bair strikes?\b|\bshelling\b|\bartillery\b|\bdrone (?:attack|strike)s?\b|\bmissile (?:attack|strike)s?\b|\bair raids?\b|\bground offensive\b|\bfront-?line (?:clash|clashes|fighting|attack|strikes?)\b|폭격|포격|공습|미사일 (?:공격|타격)|드론 (?:공격|타격)|전선 (?:교전|충돌)|지상 공세/i;

function evalFrontlineStrikeAxis(
  snapshot: TheaterConvergenceSnapshot,
  fp: PreConflictFlashpoint,
  profile: TheaterConvergenceProfile,
): TheaterConvergenceAxisHit | null {
  const news = snapshot.news;
  if (!news) return null;
  const since = snapshot.now - PRECONFLICT_WINDOW_HOURS * 3_600_000;
  const hits = news.filter((item) => {
    if (item.trustTier !== 1) return false;
    const at = Date.parse(item.pubDate);
    if (!Number.isFinite(at) || at < since || at > snapshot.now + 15 * 60_000) return false;
    const text = [item.title, item.titleKo ?? "", item.summary ?? "", item.bodyKo ?? ""].join(" ");
    if (isRumorText(text)) return false;
    if (textHasKeyword(text, fp.keywords) === null) return false;
    return FRONTLINE_STRIKE_RE.test(text);
  });
  if (hits.length === 0) return null;
  const first = hits[0]!;
  const sample = shortText(first.titleKo || first.title, 44);
  const label = labelFor(profile, "frontline-strike");
  return {
    id: "frontline-strike",
    labelKo: label.ko,
    labelEn: label.en,
    detailKo: `Tier 1 전선 타격 보도 ${hits.length}건 (${sample})`,
    detailEn: `Tier 1 frontline-strike reports ${hits.length} (${shortText(first.title, 44)})`,
    evidenceCount: hits.length,
  };
}

function evalSupplementalAxis(
  id: TheaterSupplementalAxisId,
  snapshot: TheaterConvergenceSnapshot,
  fp: PreConflictFlashpoint,
  profile: TheaterConvergenceProfile,
): TheaterConvergenceAxisHit | null {
  if (id === "ukmto") return evalUkmtoAxis(snapshot, fp, profile);
  if (id === "oil-futures") return evalOilFuturesAxis(snapshot, profile);
  if (id === "internet-outage") return evalInternetOutageAxis(snapshot, profile);
  if (id === "frontline-strike") return evalFrontlineStrikeAxis(snapshot, fp, profile);
  return null;
}

const SUPPLEMENTAL_ORDER: readonly TheaterSupplementalAxisId[] = [
  "ukmto",
  "oil-futures",
  "internet-outage",
  "frontline-strike",
];

/**
 * 한 화약고의 활성 독립 축 목록.
 *  - 핵심 6축(`buildPreConflictConvergence`)은 축 id마다 한 번만 센다 — 같은 축 사건이 여러 건이어도 1이다.
 *  - 전선별 보완 축(UKMTO·선물 시세·인터넷 단절·전선 타격)은 프로필에 켜진 곳만 본다.
 */
export function collectTheaterAxisHits(
  row: PreConflictRadarRow,
  fp: PreConflictFlashpoint,
  snapshot: TheaterConvergenceSnapshot,
): TheaterConvergenceAxisHit[] {
  const profile = resolveProfile(fp);
  const hits: TheaterConvergenceAxisHit[] = [];
  const seen = new Set<TheaterConvergenceAxisId>();

  for (const def of PRECONFLICT_AXES) {
    const axis = row.axes.find((a) => a.id === def.id);
    if (!axis || axis.state !== "active") continue;
    if (seen.has(axis.id)) continue;
    seen.add(axis.id);
    const label = labelFor(profile, axis.id);
    hits.push({
      id: axis.id,
      labelKo: label.ko,
      labelEn: label.en,
      detailKo: axis.detailKo,
      detailEn: axis.detailEn,
      evidenceCount: Math.max(1, axis.evidence.length),
    });
  }

  for (const id of SUPPLEMENTAL_ORDER) {
    if (!profile.supplemental.includes(id)) continue;
    if (seen.has(id)) continue;
    const hit = evalSupplementalAxis(id, snapshot, fp, profile);
    if (!hit) continue;
    seen.add(id);
    hits.push(hit);
  }

  return hits;
}

export function theaterConvergenceTierForAxisCount(count: number): TheaterConvergenceTier | null {
  if (!Number.isFinite(count) || count < THEATER_CONVERGENCE_MIN_AXES) return null;
  return count >= THEATER_CONVERGENCE_CRITICAL_AXES ? "critical" : "elevated";
}

/* ── 결정 만들기 ──────────────────────────────────────────── */

function buildDecision(
  fp: PreConflictFlashpoint,
  profile: TheaterConvergenceProfile,
  hits: readonly TheaterConvergenceAxisHit[],
): TheaterConvergenceDecision | null {
  const tier = theaterConvergenceTierForAxisCount(hits.length);
  if (!tier) return null;
  const count = hits.length;
  const axisLabelsKo = hits.map((h) => h.labelKo);
  const axisLabelsEn = hits.map((h) => h.labelEn);
  const titleKo = `[${profile.shortKo} · 수렴 경보] ${count}개 독립 축 동시 이상 (${axisLabelsKo.join(" · ")})`;
  const titleEn = `[${profile.shortEn} · Convergence alert] ${count} independent axes active (${axisLabelsEn.join(" · ")})`;
  const textKo = `최근 ${PRECONFLICT_WINDOW_HOURS}시간, ${fp.nameKo} 권역에서 ${count}개 독립 축의 관측 신호가 같은 시점에 잡혔습니다. 표시된 것은 관측 사실과 축 이름뿐입니다.`;
  const textEn = `Within the last ${PRECONFLICT_WINDOW_HOURS}h, observed signals on ${count} independent axes were active in the same ${fp.nameEn} zone. Only observed facts and axis names are shown.`;
  const factKo = hits.map((h) => `${h.labelKo} — ${h.detailKo}`).join(" · ");
  const factEn = hits.map((h) => `${h.labelEn} — ${h.detailEn}`).join(" · ");

  return {
    flashpointId: fp.id,
    nameKo: fp.nameKo,
    nameEn: fp.nameEn,
    shortKo: profile.shortKo,
    shortEn: profile.shortEn,
    lat: fp.lat,
    lng: fp.lng,
    tier,
    axisCount: count,
    axes: hits,
    titleKo,
    titleEn,
    textKo,
    textEn,
    factKo,
    factEn,
  };
}

function decisionOrder(a: TheaterConvergenceDecision, b: TheaterConvergenceDecision): number {
  const tierRank = (t: TheaterConvergenceTier) => (t === "critical" ? 2 : 1);
  return (
    tierRank(b.tier) - tierRank(a.tier) ||
    b.axisCount - a.axisCount ||
    PRECONFLICT_FLASHPOINTS.findIndex((f) => f.id === a.flashpointId) -
      PRECONFLICT_FLASHPOINTS.findIndex((f) => f.id === b.flashpointId)
  );
}

/**
 * 스냅숏에서 3개 이상 독립 축이 동시에 활성인 화약고를 찾는다(쿨다운·기억 없음 — 순수 계산).
 * 결과는 등급이 높은 순(critical → elevated), 축이 많은 순이다.
 */
export function buildTheaterConvergenceDecisions(
  snapshot: TheaterConvergenceSnapshot,
): TheaterConvergenceDecision[] {
  const radar = buildPreConflictConvergence(snapshot);
  const rowsById = new Map(radar.rows.map((r) => [r.id, r]));
  const decisions: TheaterConvergenceDecision[] = [];

  for (const fp of PRECONFLICT_FLASHPOINTS) {
    const row = rowsById.get(fp.id);
    if (!row) continue;
    const profile = resolveProfile(fp);
    const hits = collectTheaterAxisHits(row, fp, snapshot);
    const decision = buildDecision(fp, profile, hits);
    if (decision) decisions.push(decision);
  }

  decisions.sort(decisionOrder);
  return decisions;
}

export function theaterConvergenceFlashInput(
  decision: TheaterConvergenceDecision,
  now: number,
): FlashAlertInput {
  const info: TheaterConvergenceFlashInfo = {
    flashpointId: decision.flashpointId,
    flashpointNameKo: decision.nameKo,
    flashpointNameEn: decision.nameEn,
    tier: decision.tier,
    axisCount: decision.axisCount,
    axisLabelsKo: decision.axes.map((a) => a.labelKo),
    axisLabelsEn: decision.axes.map((a) => a.labelEn),
    titleKo: decision.titleKo,
    titleEn: decision.titleEn,
    factKo: decision.factKo,
    factEn: decision.factEn,
  };
  return {
    kind: "breaking",
    category: "convergence",
    title: decision.titleKo,
    text: decision.textKo,
    source: "CrossCheckGlobe 수렴 레이더",
    lat: decision.lat,
    lng: decision.lng,
    at: now,
    theaterConvergence: info,
  };
}

/* ── 화약고별 쿨다운 기억 ─────────────────────────────────── */

const MEMORY_KEY = "cv-theater-convergence-flash-v1";
const MEMORY_MAX = 60;

let lastByTheater = new Map<string, number>();
let hydrated = false;

function hasWindow(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  if (!hasWindow()) return;
  try {
    const raw = window.localStorage.getItem(MEMORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object") return;
    const entries = (parsed as { last?: unknown }).last;
    if (!Array.isArray(entries)) return;
    for (const item of entries) {
      if (!Array.isArray(item) || item.length < 2) continue;
      const [id, at] = item as [unknown, unknown];
      if (typeof id === "string" && typeof at === "number" && Number.isFinite(at)) {
        lastByTheater.set(id, at);
      }
    }
  } catch {
    // 저장소가 깨져 있으면 빈 기억으로 시작한다
  }
}

function persist(): void {
  if (!hasWindow()) return;
  try {
    const entries = [...lastByTheater.entries()].slice(-MEMORY_MAX);
    window.localStorage.setItem(MEMORY_KEY, JSON.stringify({ last: entries }));
  } catch {
    // 저장이 안 되면 이번 탭 세션 안에서만 막는다
  }
}

/** 이 화약고를 지금 울려도 되는가 — 마지막 발화에서 6시간이 지났는지 본다 */
export function canEmitTheaterConvergence(flashpointId: string, now: number = Date.now()): boolean {
  hydrate();
  const last = lastByTheater.get(flashpointId);
  if (last == null) return true;
  if (now < last) return false; // 시계가 뒤로 갔다 — 앞의 것을 오래된 것으로 보지 않는다
  return now - last >= THEATER_CONVERGENCE_COOLDOWN_MS;
}

/** 수렴 Flash를 실제로 세운 뒤 화약고별 시각을 기록한다 */
export function rememberTheaterConvergence(flashpointId: string, now: number = Date.now()): void {
  hydrate();
  lastByTheater.set(flashpointId, now);
  if (lastByTheater.size > MEMORY_MAX) {
    const oldest = [...lastByTheater.entries()].sort((a, b) => a[1] - b[1]).slice(0, lastByTheater.size - MEMORY_MAX);
    for (const [id] of oldest) lastByTheater.delete(id);
  }
  persist();
}

/** 테스트 전용 — 쿨다운 기억을 비운다 */
export function resetTheaterConvergenceMemoryForTests(): void {
  lastByTheater = new Map();
  hydrated = true;
  if (hasWindow()) {
    try {
      window.localStorage.removeItem(MEMORY_KEY);
    } catch {
      // ignore
    }
  }
}

/**
 * 수렴 결정을 Flash로 세운다 — 쿨다운 안인 화약고는 건너뛰고, 실제로 세워진 것만 기억한다.
 * 낮은 등급부터 올려 마지막에 가장 강한 경보가 배너에 남게 한다.
 */
export function emitTheaterConvergenceFlashes(
  snapshot: TheaterConvergenceSnapshot,
  now: number = Date.now(),
  push: (input: FlashAlertInput, now: number) => FlashAlert | null = pushFlashAlert,
): FlashAlert[] {
  const decisions = buildTheaterConvergenceDecisions(snapshot);
  const fired: FlashAlert[] = [];
  for (const decision of [...decisions].reverse()) {
    if (!canEmitTheaterConvergence(decision.flashpointId, now)) continue;
    const alert = push(theaterConvergenceFlashInput(decision, now), now);
    if (!alert) continue;
    rememberTheaterConvergence(decision.flashpointId, now);
    fired.push(alert);
  }
  return fired;
}
