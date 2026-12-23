import { isUkmtoAttackType, realVesselName } from "../incidentStack/shipText";
import { classifySecurity } from "../navarea/msiNga";
import { ngaAreaLabel } from "../incidentStack/ngaArea";
import { warRiskRegionAt } from "../warRisk/regionGeo";
import { esc } from "../emailLinkCard";
import { a } from "../emailTheme";
import { parseTime } from "../provenance";

/**
 * 「오늘의 주요 해협 · 선박 피격」 — 매일 아침 메일 맨 아래에 늘 붙는 해상 보안 칸.
 * 순수 함수만 둔다(워커·테스트 공용, 앱 별칭(@/) import 금지).
 *
 * 세 해역만 본다. 호르무즈, 바브엘만데브(홍해·아덴만), 흑해.
 *  - 사건은 UKMTO 경보와 NGA 경고에서 온다. 이미 모은 값을 그대로 읽어 경보 번호·원문 상세·좌표·선박 정보를 함께 적는다.
 *  - 보험료는 `war_risk_quotes`의 보도 수치를 해역별 최신 한 건만 적는다(시세가 아니라 기사에 실린 값이다).
 *  - 새 사건이 0건인 날에도 빈칸을 두지 않는다. "새 피격 없음"과 그날의 보험료를 한 줄로 적는다.
 *  - 본문 상세는 원문(영어)을 그대로 옮기되 길이를 자른다 — 메일 102KB 한도와 손안 화면을 같이 본다.
 */

export const STRAIT_REGIONS = ["hormuz", "red-sea", "black-sea"] as const;

export type StraitRegionId = (typeof STRAIT_REGIONS)[number];

/** 메일에 싣는 사건 수 — 해역마다, 그리고 전체 */
export const INCIDENTS_PER_REGION = 3;
export const INCIDENTS_TOTAL = 6;
/** 원문 상세를 자르는 길이(글자) */
export const DETAIL_MAX = 420;

export type StraitLang = "ko" | "en";

const REGION_META: Record<StraitRegionId, { ko: string; en: string; page: string }> = {
  hormuz: { ko: "호르무즈 해협", en: "Strait of Hormuz", page: "/chokepoints/strait-of-hormuz" },
  "red-sea": { ko: "바브엘만데브 · 홍해", en: "Bab el-Mandeb · Red Sea", page: "/chokepoints/bab-el-mandeb" },
  "black-sea": { ko: "흑해", en: "Black Sea", page: "/chokepoints/turkish-straits" },
};

export function isStraitRegion(region: string | null | undefined): region is StraitRegionId {
  return typeof region === "string" && (STRAIT_REGIONS as readonly string[]).includes(region);
}

/** 좌표로 세 해역 중 하나를 고른다. 범위 밖이면 null */
export function straitRegionAt(lat: number, lng: number): StraitRegionId | null {
  const region = warRiskRegionAt(lat, lng);
  return isStraitRegion(region) ? region : null;
}

const TYPE_KO: Record<string, string> = {
  hijack: "납치",
  hijacking: "납치",
  boarding: "무단 승선",
  attack: "공격",
  robbery: "강도",
  kidnap: "납치",
  piracy: "해적 행위",
  "fired upon": "피격",
  "attempted boarding": "승선 시도",
  "sea robbery": "해상 강도",
  explosion: "폭발",
  missile: "미사일 공격",
  drone: "드론 공격",
};

const VESSEL_KO: Record<string, string> = {
  tanker: "유조선",
  cargo: "화물선",
  container: "컨테이너선",
  "container ship": "컨테이너선",
  bulk: "벌크선",
  "bulk carrier": "벌크선",
  merchant: "상선",
  "lng tanker": "LNG 운반선",
  fishing: "어선",
};

/** 원문 지명의 한국어 표기 — UKMTO가 영어로 적은 곳 이름을 그대로 두지 않는다 */
const PLACE_KO: Array<[RegExp, string]> = [
  [/\bGulf of Aden\b/gi, "아덴만"],
  [/\bRed Sea\b/gi, "홍해"],
  [/\bBab el[\s-]?Mandeb\b/gi, "바브엘만데브"],
  [/\bStrait of Hormuz\b/gi, "호르무즈 해협"],
  [/\bPersian Gulf\b/gi, "페르시아만"],
  [/\bGulf of Oman\b/gi, "오만만"],
  [/\bArabian Sea\b/gi, "아라비아해"],
  [/\bBlack Sea\b/gi, "흑해"],
  [/\bSomalia\b/gi, "소말리아"],
  [/\bYemen\b/gi, "예멘"],
  [/\bOman\b/gi, "오만"],
  [/\bIran\b/gi, "이란"],
  [/\bUkraine\b/gi, "우크라이나"],
  [/\bDjibouti\b/gi, "지부티"],
  [/\bOff\b/gi, "앞바다"],
];

function localizePlace(text: string, lang: StraitLang): string {
  if (lang === "en") return text;
  let out = text;
  for (const [re, ko] of PLACE_KO) out = out.replace(re, ko);
  return out.replace(/\s{2,}/g, " ").trim();
}

export type StraitIncidentRow = {
  id: string;
  incidentNumber: number | null;
  incidentTypeName: string;
  place: string | null;
  region: string | null;
  vesselName: string | null;
  vesselType: string | null;
  underPirateControl: boolean;
  crewHeld: number | null;
  detail: string | null;
  occurredAt: string | null;
  firstSeenAt: string | null;
  lat: number;
  lng: number;
};

export type NgaRow = {
  id: string;
  description: string;
  warningDate: string;
  lat: number | null;
  lng: number | null;
};

export type StraitQuoteRow = {
  region: string;
  ratePct: number | null;
  rateHighPct: number | null;
  ratePrevPct: number | null;
  direction: string | null;
  outlet: string | null;
  headline: string;
  url: string;
  publishedAt: string | null;
};

export type StraitIncident = {
  source: "UKMTO" | "NGA";
  region: StraitRegionId;
  /** UKMTO 경보 번호 */
  alertNumber: number | null;
  typeName: string;
  place: string;
  detail: string | null;
  lat: number;
  lng: number;
  vesselName: string | null;
  vesselType: string | null;
  underPirateControl: boolean;
  crewHeld: number | null;
  occurredAt: string | null;
  at: number;
};

export type StraitPremium = {
  region: StraitRegionId;
  ratePct: number;
  rateHighPct: number | null;
  ratePrevPct: number | null;
  outlet: string | null;
  headline: string;
  url: string;
  publishedAt: string | null;
};

export type StraitRegionState = {
  id: StraitRegionId;
  incidents: StraitIncident[];
  premium: StraitPremium | null;
};

export type StraitWatch = {
  generatedAt: number;
  regions: StraitRegionState[];
  incidentCount: number;
  premiumCount: number;
};

function inWindow(value: string | null | undefined, startMs: number, endMs: number): boolean {
  const t = parseTime(value);
  return t != null && t >= startMs && t < endMs;
}

function separationNm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  return Math.hypot((a.lat - b.lat) * 60, (a.lng - b.lng) * 60 * Math.cos((b.lat * Math.PI) / 180));
}

function clampDetail(text: string | null): string | null {
  if (!text) return null;
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  if (clean.length <= DETAIL_MAX) return clean;
  return `${clean.slice(0, DETAIL_MAX - 1).trimEnd()}…`;
}

/**
 * 24시간 창 안에 새로 들어온 사건만 세 해역별로 나눈다.
 * UKMTO가 같은 건을 여러 번 고쳐 올려도 id로 한 번만, NGA는 같은 시각·40해리 안의 UKMTO와 겹치면 뺀다.
 */
export function buildStraitWatch(input: {
  ukmto: readonly StraitIncidentRow[];
  nga: readonly NgaRow[];
  quotes: readonly StraitQuoteRow[];
  window: { startMs: number; endMs: number };
  now: number;
}): StraitWatch {
  const { window } = input;
  const incidents: StraitIncident[] = [];
  const seen = new Set<string>();

  for (const row of input.ukmto) {
    if (!isUkmtoAttackType(row.incidentTypeName)) continue;
    if (!Number.isFinite(row.lat) || !Number.isFinite(row.lng)) continue;
    const region = straitRegionAt(row.lat, row.lng);
    if (!region) continue;
    // 사건이 난 시각이 창 안이고, 오늘 처음 확인된 것만 — 어제 실은 사건을 다시 싣지 않는다
    if (!inWindow(row.firstSeenAt, window.startMs, window.endMs)) continue;
    const at = parseTime(row.occurredAt) ?? parseTime(row.firstSeenAt);
    if (at == null || at < window.startMs - 72 * 3_600_000) continue;
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    incidents.push({
      source: "UKMTO",
      region,
      alertNumber: Number.isFinite(row.incidentNumber) ? row.incidentNumber : null,
      typeName: row.incidentTypeName.trim(),
      place: (row.place || row.region || "").trim(),
      detail: clampDetail(row.detail),
      lat: row.lat,
      lng: row.lng,
      vesselName: realVesselName(row.vesselName),
      vesselType: row.vesselType?.trim() || null,
      underPirateControl: Boolean(row.underPirateControl),
      crewHeld: Number.isFinite(row.crewHeld) ? (row.crewHeld as number) : null,
      occurredAt: row.occurredAt,
      at,
    });
  }

  const seenNga = new Set<string>();
  for (const row of input.nga) {
    const base = row.id.split("#")[0]!;
    if (seenNga.has(base)) continue;
    if (row.lat == null || row.lng == null || !Number.isFinite(row.lat) || !Number.isFinite(row.lng)) continue;
    const region = straitRegionAt(row.lat, row.lng);
    if (!region) continue;
    if (!inWindow(row.warningDate, window.startMs, window.endMs)) continue;
    if (classifySecurity(row.description) !== "hostile") continue;
    seenNga.add(base);
    const text = row.description.replace(/\s+/g, " ").trim();
    const at = parseTime(row.warningDate) ?? input.now;
    const overlap = incidents.some(
      (u) =>
        u.source === "UKMTO" &&
        Math.abs(u.at - at) < 72 * 3_600_000 &&
        separationNm(u, { lat: row.lat as number, lng: row.lng as number }) < 40,
    );
    if (overlap) continue;
    incidents.push({
      source: "NGA",
      region,
      alertNumber: null,
      typeName: "SECURITY INCIDENT",
      place: ngaAreaLabel(text),
      detail: clampDetail(text),
      lat: row.lat,
      lng: row.lng,
      vesselName: null,
      vesselType: null,
      underPirateControl: false,
      crewHeld: null,
      occurredAt: row.warningDate,
      at,
    });
  }

  incidents.sort((x, y) => y.at - x.at);

  const premiumByRegion = new Map<StraitRegionId, StraitPremium>();
  for (const row of input.quotes) {
    if (!isStraitRegion(row.region)) continue;
    if (row.ratePct == null || !Number.isFinite(row.ratePct)) continue;
    const prev = premiumByRegion.get(row.region);
    const at = parseTime(row.publishedAt) ?? 0;
    const prevAt = prev ? (parseTime(prev.publishedAt) ?? 0) : -1;
    if (prev && at <= prevAt) continue;
    premiumByRegion.set(row.region, {
      region: row.region,
      ratePct: row.ratePct,
      rateHighPct: row.rateHighPct != null && Number.isFinite(row.rateHighPct) ? row.rateHighPct : null,
      ratePrevPct: row.ratePrevPct != null && Number.isFinite(row.ratePrevPct) ? row.ratePrevPct : null,
      outlet: row.outlet?.trim() || null,
      headline: row.headline.trim(),
      url: row.url,
      publishedAt: row.publishedAt,
    });
  }

  let budget = INCIDENTS_TOTAL;
  const regions: StraitRegionState[] = STRAIT_REGIONS.map((id) => {
    const own = incidents.filter((i) => i.region === id).slice(0, Math.min(INCIDENTS_PER_REGION, budget));
    budget -= own.length;
    return { id, incidents: own, premium: premiumByRegion.get(id) ?? null };
  });

  return {
    generatedAt: input.now,
    regions,
    incidentCount: regions.reduce((n, r) => n + r.incidents.length, 0),
    premiumCount: regions.filter((r) => r.premium).length,
  };
}

export function hasStraitContent(watch: StraitWatch): boolean {
  return watch.incidentCount > 0 || watch.premiumCount > 0;
}

const KO_WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"] as const;
const PAD = (n: number) => String(n).padStart(2, "0");

/** 사건 시각 — 한국 메일은 한국시간, 영어 메일은 UTC. 날짜와 시각만 짧게 */
export function straitTimeLabel(ms: number, lang: StraitLang): string {
  if (lang === "en") {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${PAD(d.getUTCMonth() + 1)}-${PAD(d.getUTCDate())} ${PAD(d.getUTCHours())}:${PAD(d.getUTCMinutes())} UTC`;
  }
  const k = new Date(ms + 9 * 3_600_000);
  return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일 (${KO_WEEKDAY[k.getUTCDay()]}) ${PAD(k.getUTCHours())}:${PAD(k.getUTCMinutes())} KST`;
}

/** 좌표 — 지도에서 바로 찾을 수 있는 표기: 26.57°N 56.25°E */
export function coordLabel(lat: number, lng: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}°${ns} ${Math.abs(lng).toFixed(2)}°${ew}`;
}

function rateLabel(p: StraitPremium): string {
  const now = p.rateHighPct != null ? `${p.ratePct}~${p.rateHighPct}%` : `${p.ratePct}%`;
  return p.ratePrevPct != null ? `${p.ratePrevPct}% → ${now}` : now;
}

function typeLabel(raw: string, lang: StraitLang): string {
  if (lang === "en") return raw;
  const key = raw.trim().toLowerCase();
  return TYPE_KO[key] ?? raw;
}

function vesselLabel(raw: string | null, lang: StraitLang): string | null {
  if (!raw) return null;
  if (lang === "en") return raw;
  return VESSEL_KO[raw.toLowerCase()] ?? raw;
}

export type StraitSectionOptions = {
  lang: StraitLang;
  /** 사이트 주소 — 해역 지도 페이지 링크 */
  publicBase: string;
};

/**
 * 메일에 그대로 끼우는 한 칸. 새 사건이 없어도 null을 돌려주지 않는다 —
 * "새 피격 없음"과 그날의 보험료를 한 줄로 적어 빈칸을 남기지 않는다.
 */
export function renderStraitWatchSection(
  watch: StraitWatch,
  opts: StraitSectionOptions,
): { text: string; html: string } {
  const lang = opts.lang;
  const ko = lang === "ko";
  const base = opts.publicBase.replace(/\/+$/, "");
  const title = ko ? "오늘의 주요 해협 · 선박 피격" : "Chokepoints today · Ship attacks";
  const sub = ko
    ? "호르무즈 · 바브엘만데브(홍해) · 흑해 · 최근 24시간"
    : "Hormuz · Bab el-Mandeb (Red Sea) · Black Sea · last 24 hours";
  const premiumCount = ko
    ? watch.premiumCount > 0
      ? `보험료 보도 ${watch.premiumCount}개 해역`
      : "보험료 보도 없음"
    : watch.premiumCount > 0
      ? `war-risk figures from ${watch.premiumCount} water${watch.premiumCount === 1 ? "" : "s"}`
      : "no war-risk figure";
  const countLine = ko
    ? watch.incidentCount > 0
      ? `새 피격 ${watch.incidentCount}건 · ${premiumCount}`
      : `세 해역 새 피격 0건 · ${premiumCount}`
    : watch.incidentCount > 0
      ? `${watch.incidentCount} new attack${watch.incidentCount === 1 ? "" : "s"} · ${premiumCount}`
      : `No new attacks · ${premiumCount}`;

  const text: string[] = [`■ ${title}`, sub, countLine];
  const html: string[] = [
    `<h2 ${a("h2")}>${esc(title)}</h2>`,
    `<p ${a("note")}>${esc(sub)}</p>`,
    `<p ${a("lead")}>${esc(countLine)}</p>`,
  ];

  for (const region of watch.regions) {
    const meta = REGION_META[region.id];
    const name = meta[lang];
    const pageUrl = `${base}${meta.page}`;
    const premiumLine = region.premium
      ? ko
        ? `전쟁위험 보험료 ${rateLabel(region.premium)}${region.premium.outlet ? ` (${region.premium.outlet} 보도)` : ""}`
        : `War-risk premium ${rateLabel(region.premium)}${region.premium.outlet ? ` (reported by ${region.premium.outlet})` : ""}`
      : ko
        ? "전쟁위험 보험료 보도 없음"
        : "No war-risk figure reported";

    text.push("", `▶ ${name}`);
    html.push(`<h3 ${a("h3")}>${esc(name)}</h3>`);

    for (const incident of region.incidents) {
      const parts = [typeLabel(incident.typeName, lang), vesselLabel(incident.vesselType, lang), incident.vesselName]
        .filter((p): p is string => Boolean(p && p.trim()))
        .join(" · ");
      const alert = incident.alertNumber != null ? `UKMTO ${PAD(incident.alertNumber).padStart(4, "0")}` : incident.source;
      const place = localizePlace(incident.place, lang);
      const where = [place, coordLabel(incident.lat, incident.lng), alert, straitTimeLabel(incident.at, lang)]
        .filter(Boolean)
        .join(" · ");
      const flags: string[] = [];
      if (incident.underPirateControl) flags.push(ko ? "선박 피랍·통제 중" : "Vessel under pirate control");
      if (incident.crewHeld != null) flags.push(ko ? `선원 ${incident.crewHeld}명 억류` : `${incident.crewHeld} crew held`);

      text.push(`- ${parts || incident.typeName}`, `  ${where}`);
      if (incident.detail) text.push(`  ${incident.detail}`);
      if (flags.length > 0) text.push(`  ${flags.join(" · ")}`);

      html.push(
        `<p ${a("line")}><strong>${esc(parts || incident.typeName)}</strong><br><span ${a("where")}>${esc(where)}</span></p>`,
      );
      if (incident.detail) html.push(`<p ${a("quiet")}>${esc(incident.detail)}</p>`);
      if (flags.length > 0) html.push(`<p ${a("note")}>${esc(flags.join(" · "))}</p>`);
    }

    if (region.incidents.length === 0) {
      text.push(ko ? "새 피격 없음." : "No new attack.");
      html.push(`<p ${a("quiet")}>${ko ? "새 피격 없음." : "No new attack."}</p>`);
    }

    text.push(`  ${premiumLine}`, `  ${ko ? "지도에서 보기" : "See on the map"}: ${pageUrl}`);
    html.push(
      `<p ${a("line")}><span ${a("where")}>${esc(premiumLine)}</span>` +
        (region.premium
          ? ` <a href="${esc(region.premium.url)}" ${a("srcLink")}>${ko ? "보도 원문" : "source"}</a>`
          : "") +
        ` · <a href="${esc(pageUrl)}" ${a("srcLink")}>${ko ? "해역 지도" : "map"}</a></p>`,
    );
  }

  const foot = ko
    ? "UKMTO·NGA 경보와 해운 보도에서 읽은 값입니다. 보험료는 시세가 아니라 기사에 실린 수치이고, 실제 견적은 선박·선주·국적·브로커마다 다릅니다."
    : "Compiled from UKMTO and NGA warnings and shipping press. Premiums are figures quoted in reports, not a live market price; actual quotes vary by vessel, owner, flag and broker.";
  text.push("", foot);
  html.push(`<p ${a("foot")}>${esc(foot)}</p>`);

  return { text: text.filter((line, i, arr) => line !== "" || arr[i - 1] !== "").join("\n"), html: html.join("") };
}

/** 메일 제목에 쓰는 짧은 꼬리 — 오늘 세 해역에서 무슨 일이 있었는지 한 마디 */
export function straitSubjectTail(watch: StraitWatch, lang: StraitLang): string {
  if (lang === "en") {
    return watch.incidentCount > 0
      ? `${watch.incidentCount} ship attack${watch.incidentCount === 1 ? "" : "s"} in 3 chokepoints`
      : "3 chokepoints: no new attack";
  }
  return watch.incidentCount > 0 ? `3대 해협 피격 ${watch.incidentCount}건` : "3대 해협 새 피격 없음";
}
