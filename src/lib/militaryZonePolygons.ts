/**
 * 군사훈련·실사격 통제구역 — NAVAREA 경보에서 '면'을 되살린다.
 *
 * ── 왜 이 파일이 필요한가 ────────────────────────────────────────
 * `/api/navarea` 200건 가운데 120건이 훈련·사격·미사일·위험작전 경보다.
 * 그런데 그중 165건은 `HYDROPAC-26-3555#2.1` 같은 **꼭짓점 한 개**로 쪼개져
 * D1에 들어와 있다. 경보 한 건이 구역 하나인데, 저장 단계에서 점으로 흩어져
 * 구역(면)이 아니라 점으로 그려지던 원인이다.
 *
 * 여기서는 두 길로 구역을 복원한다.
 *   1) `description` 원문의 "IN AREA(S) BOUND BY" 블록에서 A·B·C 소구역별 좌표를
 *      읽는다. 원문이 가장 완전하다 — 점이 잘려도 원문은 남아 있다.
 *   2) 원문에 좌표가 없거나 못 읽으면 `#N.M` 꼭짓점을 N(소구역)·M(순번)으로
 *      모아 다시 잇는다. 3점 이상이면 닫힌 링, 2점이면 선, 1점이면 반경 원.
 *
 * 군사성 판정과 국가 귀속은 `maritime/navalActivity`의 `classifyNavalWarning`을
 * 그대로 쓴다. 여기서 새 규칙을 만들지 않는다 — 같은 경보가 5대양 레이어와
 * 지구본 구역에서 다른 나라로 보이면 안 된다.
 *
 * ── 하지 않는 것 ─────────────────────────────────────────────────
 * 좌표가 없으면 그리지 않는다. 원문에 없는 구역을 추정해 만들지 않고,
 * 발효 일시를 못 읽으면 "일시 미기재"로 남긴다.
 */

import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import {
  classifyNavalWarning,
  navalCountryLabel,
  navalKindLabel,
  type NavalActivityKind,
  type NavalCountryCode,
} from "@/lib/maritime/navalActivity";
import { detectStatedCountry } from "@/lib/maritime/navalReports";

export type MilitaryZoneRing = {
  type: "ring";
  label: string | null;
  /** GeoJSON 순서 [lng, lat]. 첫 점과 끝 점이 같다 */
  coords: [number, number][];
};

export type MilitaryZoneLine = {
  type: "line";
  label: string | null;
  coords: [number, number][];
};

export type MilitaryZoneCircle = {
  type: "circle";
  label: string | null;
  lat: number;
  lng: number;
  radiusNm: number;
};

export type MilitaryZoneShape = MilitaryZoneRing | MilitaryZoneLine | MilitaryZoneCircle;

export type MilitaryZoneSchedule = {
  /** 발효 시작 (UTC ISO) — 못 읽으면 null */
  fromIso: string | null;
  /** 발효 종료 (UTC ISO) */
  toIso: string | null;
  /** 취소 예정 (UTC ISO) */
  cancelIso: string | null;
  /** 원문 시간 문구 그대로 */
  raw: string;
  /** 일정 주기 메모 (매일, 금·토 제외 등) */
  note: string | null;
};

export type MilitaryWarningZone = {
  /** 원문 경보 번호 — `#N.M` 접미사를 뗀 값 (HYDROPAC-26-3555) */
  id: string;
  region: string;
  source: string;
  issuedAt: string;
  /** 원문 머리말 해역 (BAY OF BENGAL) */
  waters: string;
  country: NavalCountryCode;
  /** 원문에 적힌 나라 이름 그대로 (BANGLADESH). 없으면 null */
  statedName: string | null;
  attribution: "named-actor" | "stated-country" | null;
  kind: NavalActivityKind;
  kinds: NavalActivityKind[];
  /** 원문에서 뽑은 활동 문장 */
  activityLine: string | null;
  schedule: MilitaryZoneSchedule;
  shapes: MilitaryZoneShape[];
  /** 같은 경보로 묶인 피처 id들 */
  memberIds: string[];
  /** `#N.M` 꼭짓점을 다시 이어 만든 구역이 있는지 */
  rebuiltFromVertices: boolean;
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number } | null;
  center: { lat: number; lng: number } | null;
};

/** 경보 id에서 `#N.M` 접미사를 떼어 한 경보로 묶는다 */
export function militaryZoneBaseId(featureId: string): string {
  return featureId.replace(/#\d+\.\d+$/, "");
}

const MONTHS: Record<string, number> = {
  JAN: 0,
  FEB: 1,
  MAR: 2,
  APR: 3,
  MAY: 4,
  JUN: 5,
  JUL: 6,
  AUG: 7,
  SEP: 8,
  OCT: 9,
  NOV: 10,
  DEC: 11,
};

/** 도-분(-초) + N/S/E/W. "21-20.83N 090-34.00E", "21-20-30N 090-34-15E" 둘 다 */
const DMS_RE =
  /(\d{1,3})-(\d{1,2}(?:\.\d+)?)(?:-(\d{1,2}(?:\.\d+)?))?\s*([NS])\s*[,;]?\s*(\d{1,3})-(\d{1,2}(?:\.\d+)?)(?:-(\d{1,2}(?:\.\d+)?))?\s*([EW])/g;

/** 경보 원문에서 [lng, lat] 배열을 뽑는다 */
export function parseNavareaCoords(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of text.matchAll(DMS_RE)) {
    const latDeg = Number(m[1]);
    const latMin = Number(m[2]);
    const latSec = m[3] != null ? Number(m[3]) : 0;
    const lngDeg = Number(m[5]);
    const lngMin = Number(m[6]);
    const lngSec = m[7] != null ? Number(m[7]) : 0;
    let lat = latDeg + latMin / 60 + latSec / 3600;
    let lng = lngDeg + lngMin / 60 + lngSec / 3600;
    if (m[4] === "S") lat = -lat;
    if (m[8] === "W") lng = -lng;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    out.push([Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
  }
  return out;
}

/** 항목 1만 남긴다. "\n2." 뒤는 취소·참조 문구라 좌표·일정을 섞지 않는다 */
function itemOne(text: string): string {
  const m = /\n\s*2\s*\./.exec(text);
  return m && m.index != null ? text.slice(0, m.index) : text;
}

type LetteredBlock = { label: string; text: string };

/**
 * "A. … B. …" 소구역으로 나눈다. A부터 끊김 없이 이어질 때만 나눈다.
 * 이어지지 않으면(줄바꿈 표기가 어긋나면) 빈 배열 — 부르는 쪽이 통째로 한 구역으로 본다.
 */
function splitLetteredBlocks(body: string): LetteredBlock[] {
  const re = /(?:^|\n)[ \t]*([A-Z])\.\s+/g;
  const marks: { label: string; start: number; contentStart: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    marks.push({ label: m[1]!, start: m.index, contentStart: m.index + m[0].length });
  }
  if (marks.length < 2) return [];
  if (marks[0]!.label !== "A") return [];
  for (let i = 1; i < marks.length; i += 1) {
    if (marks[i]!.label.charCodeAt(0) !== marks[i - 1]!.label.charCodeAt(0) + 1) return [];
  }
  return marks.map((mark, i) => ({
    label: mark.label,
    text: body.slice(mark.contentStart, i + 1 < marks.length ? marks[i + 1]!.start : body.length),
  }));
}

function radiusFromText(text: string): number | null {
  const within = /WITHIN\s+([\d.]+)\s*(?:N\.?\s*M\.?|NM|MILES?|MI)\s+OF/i.exec(text);
  if (within?.[1]) {
    const n = Number(within[1]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  const radius = /RADIUS\s+OF\s+([\d.]+)\s*(?:N\.?\s*M\.?|NM|MILES?|MI)/i.exec(text);
  if (radius?.[1]) {
    const n = Number(radius[1]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

const BOUND_RE = /AREA(?:\(S\)|S)?\s+BOUND(?:ED)?\s+BY|AREA\s+BETWEEN|POLYGON/i;
const LINE_RE = /LINE\s+JOINING|TRACK\s*LINE|BETWEEN\s+.+\s+AND/i;

function closeRing(coords: [number, number][]): [number, number][] {
  if (coords.length < 3) return coords;
  const first = coords[0]!;
  const last = coords[coords.length - 1]!;
  if (first[0] === last[0] && first[1] === last[1]) return coords;
  return [...coords, [first[0], first[1]]];
}

/** 같은 좌표가 연속으로 반복되면 하나만 남긴다 (원문·꼭짓점 양쪽에서 흔하다) */
function dedupeCoords(coords: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const c of coords) {
    const prev = out[out.length - 1];
    if (prev && prev[0] === c[0] && prev[1] === c[1]) continue;
    out.push(c);
  }
  return out;
}

function ringAreaApprox(coords: [number, number][]): number {
  let area = 0;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const a = coords[i]!;
    const b = coords[i + 1]!;
    area += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(area) / 2;
}

/** 원문 "IN AREA(S) BOUND BY" 블록 → 구역 모양 */
export function shapesFromDescription(
  description: string,
  fallbackRadiusNm: number | null = null,
): MilitaryZoneShape[] {
  const body = itemOne(description);
  const parentHasBound = BOUND_RE.test(body);
  const blocks = splitLetteredBlocks(body);
  const targets: LetteredBlock[] =
    blocks.length > 0 ? blocks : [{ label: "", text: body }];
  const shapes: MilitaryZoneShape[] = [];

  for (const block of targets) {
    const coords = dedupeCoords(parseNavareaCoords(block.text));
    if (coords.length === 0) continue;
    const label = block.label || null;
    const radius = radiusFromText(block.text);
    const hasBound = BOUND_RE.test(block.text) || parentHasBound;
    const isLine = LINE_RE.test(block.text);

    if (radius != null) {
      const center = coords[0]!;
      shapes.push({ type: "circle", label, lat: center[1], lng: center[0], radiusNm: radius });
      continue;
    }
    if (isLine && !hasBound && coords.length >= 2) {
      shapes.push({ type: "line", label, coords });
      continue;
    }
    if (hasBound && coords.length >= 3) {
      const ring = closeRing(coords.slice(0, 60));
      if (ringAreaApprox(ring) > 1e-6) shapes.push({ type: "ring", label, coords: ring });
      continue;
    }
    if (coords.length === 2 && hasBound) {
      shapes.push({ type: "line", label, coords });
      continue;
    }
    if (coords.length === 1) {
      const center = coords[0]!;
      shapes.push({
        type: "circle",
        label,
        lat: center[1],
        lng: center[0],
        radiusNm: fallbackRadiusNm ?? 8,
      });
    }
  }
  return shapes;
}

/**
 * `#N.M` 꼭짓점 재조립 — N은 소구역(A=0, B=1 …), M은 그 안의 순번이다.
 * LIMIT에 잘려 일부만 남았으면 남은 만큼만 그린다(3점 미만은 선·원).
 */
export function reassembleVertexShapes(
  features: NavareaFeaturePoint[],
  fallbackRadiusNm: number | null = null,
): MilitaryZoneShape[] {
  const byPart = new Map<number, { order: number; coord: [number, number] }[]>();
  for (const feature of features) {
    const m = /#(\d+)\.(\d+)$/.exec(feature.id);
    if (!m) continue;
    const geo = feature.geometry;
    if (!geo || geo.type !== "Point") continue;
    const [lng, lat] = geo.coordinates;
    if (typeof lng !== "number" || typeof lat !== "number") continue;
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    const part = Number(m[1]);
    const order = Number(m[2]);
    const list = byPart.get(part) ?? [];
    list.push({ order, coord: [lng, lat] });
    byPart.set(part, list);
  }

  const shapes: MilitaryZoneShape[] = [];
  for (const part of [...byPart.keys()].sort((a, b) => a - b)) {
    const list = (byPart.get(part) ?? []).sort((a, b) => a.order - b.order);
    const coords = dedupeCoords(list.map((p) => p.coord));
    const label = part >= 0 && part < 26 ? String.fromCharCode(65 + part) : null;
    if (coords.length >= 3) {
      const ring = closeRing(coords);
      if (ringAreaApprox(ring) > 1e-6) shapes.push({ type: "ring", label, coords: ring });
      continue;
    }
    if (coords.length === 2) {
      shapes.push({ type: "line", label, coords });
      continue;
    }
    const only = coords[0]!;
    shapes.push({
      type: "circle",
      label,
      lat: only[1],
      lng: only[0],
      radiusNm: fallbackRadiusNm ?? 8,
    });
  }
  return shapes;
}

/** 원문도 꼭짓점도 없을 때 마지막으로 저장된 지오메트리를 그대로 쓴다 */
function shapesFromGeometry(features: NavareaFeaturePoint[]): MilitaryZoneShape[] {
  const shapes: MilitaryZoneShape[] = [];
  for (const feature of features) {
    const geo = feature.geometry;
    if (!geo) continue;
    if (geo.type === "Polygon") {
      for (const ring of geo.coordinates) {
        const coords = dedupeCoords(
          ring
            .map(([lng, lat]) => [Number(lng), Number(lat)] as [number, number])
            .filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat)),
        );
        if (coords.length >= 3) shapes.push({ type: "ring", label: null, coords: closeRing(coords) });
      }
    } else if (geo.type === "MultiPolygon") {
      for (const polygon of geo.coordinates) {
        for (const ring of polygon) {
          const coords = dedupeCoords(
            ring
              .map(([lng, lat]) => [Number(lng), Number(lat)] as [number, number])
              .filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat)),
          );
          if (coords.length >= 3) shapes.push({ type: "ring", label: null, coords: closeRing(coords) });
        }
      }
    } else if (geo.type === "LineString") {
      const coords = dedupeCoords(
        geo.coordinates
          .map(([lng, lat]) => [Number(lng), Number(lat)] as [number, number])
          .filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat)),
      );
      if (coords.length >= 2) shapes.push({ type: "line", label: null, coords });
    } else if (geo.type === "Point") {
      const [lng, lat] = geo.coordinates;
      if (typeof lng === "number" && typeof lat === "number") {
        shapes.push({
          type: "circle",
          label: null,
          lat,
          lng,
          radiusNm: feature.radiusNm ?? 8,
        });
      }
    }
  }
  return shapes;
}

function isoAt(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): string | null {
  const ms = Date.UTC(year, month, day, hour, minute);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  if (d.getUTCDate() !== day) return null; // 2월 31일 같은 값은 버린다
  return d.toISOString();
}

function issuedParts(issuedAt: string): { year: number; month: number } {
  const t = Date.parse(issuedAt);
  if (!Number.isFinite(t)) {
    const now = new Date();
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() };
  }
  const d = new Date(t);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
}

/** 발효 시작이 발행 시점보다 반년 넘게 앞이면 연말·연초 넘김으로 본다 */
function settleYear(year: number, month: number, baseMonth: number): number {
  return month + 6 < baseMonth ? year + 1 : year;
}

/** 원문 시간 문구 — 첫 시각부터 "IN AREA" 앞까지 */
function rawScheduleText(description: string): string {
  const flat = description.replace(/\s+/g, " ").trim();
  const start = /\d{4}Z|\d{6}Z/.exec(flat);
  if (!start || start.index == null) return "";
  const tail = flat.slice(start.index);
  const end = /\bIN\s+AREA(?:\(S\)|S)?\b|\bAREA\s+WITHIN\b/i.exec(tail);
  const raw = end && end.index > 0 ? tail.slice(0, end.index) : tail;
  return raw.trim().replace(/[,\s]+$/, "");
}

function scheduleNote(description: string, multipleWindows = false): string | null {
  const flat = description.replace(/\s+/g, " ").toUpperCase();
  const notes: string[] = [];
  if (/\bDAILY\b/.test(flat)) notes.push("매일");
  if (/EXCEPT\s+FRIDAYS?\s+AND\s+SATURDAYS?/.test(flat)) notes.push("금·토 제외");
  else if (/EXCEPT\s+SATURDAYS?\s+AND\s+SUNDAYS?/.test(flat)) notes.push("토·일 제외");
  if (/\bALTERNATE\b/.test(flat)) notes.push("대체 일정 있음");
  // 시간대가 여러 번 적힌 경보는 "이때부터 이때까지 계속 닫힘"이 아니다
  if (multipleWindows && !notes.includes("매일")) notes.push("구간 여러 개");
  return notes.length > 0 ? notes.join(" · ") : null;
}

/**
 * 발효 일시 파싱. 원문 표기가 경보마다 달라서 자주 쓰는 네 꼴만 읽고,
 * 못 읽으면 null로 두고 원문 문구를 그대로 보여 준다.
 */
/** "CANCEL THIS MSG 311700Z DEC 26" — 취소 예정 시각 */
function parseCancelIso(flat: string): string | null {
  const cancel = /CANCEL\s+THIS\s+MSG\s+(\d{2})(\d{2})(\d{2})Z\s+([A-Z]{3})\s+(\d{2})/i.exec(
    flat.toUpperCase(),
  );
  if (!cancel) return null;
  const month = MONTHS[cancel[4]!.toUpperCase()];
  if (month == null) return null;
  return isoAt(2000 + Number(cancel[5]), month, Number(cancel[1]), Number(cancel[2]), Number(cancel[3]));
}

/** 원문에 월이 적혀 있을 때 — 그 달로 확정한다 (연말 넘김만 보정) */
function inMonth(
  day: number,
  hour: number,
  minute: number,
  month: number,
  year: number,
  issuedMonth: number,
): string | null {
  const y = settleYear(year, month, issuedMonth);
  return isoAt(y, month, day, hour, minute) ?? isoAt(y + 1, month, day, hour, minute);
}

/**
 * 월이 없는 시각(HHMM)에 월을 붙인다.
 *
 * 경보는 발행 직후에 열리는 경우가 대부분이라 발행 월과 다음 달만 후보로 두고,
 * 취소 예정(없으면 발행 시각)을 넘지 않는 후보 중 가장 늦은 값을 고른다.
 * 11월 30일 발행·12월 3일 취소 경보의 "030630Z"를 11월 3일로 읽지 않기 위한 규칙이다.
 */
function monthless(
  day: number,
  hour: number,
  minute: number,
  month: number,
  year: number,
  anchorMs: number,
): string | null {
  const candidates = [
    isoAt(year, month, day, hour, minute),
    isoAt(month === 11 ? year + 1 : year, (month + 1) % 12, day, hour, minute),
  ].filter((v): v is string => Boolean(v));
  if (candidates.length === 0) return null;
  if (!Number.isFinite(anchorMs)) return candidates[0]!;
  const before = candidates.filter((iso) => Date.parse(iso) <= anchorMs + 60 * 60 * 1000);
  const pool = before.length > 0 ? before : candidates;
  return pool.sort((a, b) => Date.parse(b) - Date.parse(a))[0]!;
}

/**
 * 발효 일시 파싱. 경보마다 표기가 달라서 자주 쓰는 꼴만 읽는다.
 * 읽지 못한 값은 null로 두고, 화면은 원문 시간 문구를 그대로 보여 준다.
 */
export function parseZoneSchedule(description: string, issuedAt: string): MilitaryZoneSchedule {
  /** 항목 1만 본다 — "2. CANCEL THIS MSG 311700Z"를 일정으로 읽으면 끝 시각이 취소 시각이 된다 */
  const body = itemOne(description).replace(/\s+/g, " ").trim();
  const flat = description.replace(/\s+/g, " ").trim();
  const { year, month: issuedMonth } = issuedParts(issuedAt);
  const raw = rawScheduleText(description);
  const cancelIso = parseCancelIso(flat);
  const anchorMs = cancelIso ? Date.parse(cancelIso) : Date.parse(issuedAt);

  /** 창 하나. 시작·끝을 따로 읽는다 — 한쪽만 적힌 경보가 흔하다 */
  const windows: { from: string | null; to: string | null }[] = [];
  const push = (from: string | null, to: string | null) => {
    if (from || to) windows.push({ from, to });
  };

  // 1) 매일 반복 창 — "0001Z TO 1600Z DAILY 01 THRU 31 DEC", "0830Z TO 1030Z DAILY 02 AND 04 DEC"
  const dailyIdx = body.search(/\bDAILY\b/i);
  if (dailyIdx > 0) {
    const beforeDaily = body.slice(0, dailyIdx);
    const afterDaily = body.slice(dailyIdx);
    const monthList = [...body.matchAll(/(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)/gi)];
    const monthName = monthList[monthList.length - 1]?.[1]?.toUpperCase();
    const month = monthName ? MONTHS[monthName] : null;
    const startDay = Number(/^DAILY\s+(\d{2})/i.exec(afterDaily)?.[1] ?? NaN);
    const times = [...beforeDaily.matchAll(/(\d{2})(\d{2})Z/g)];
    const first = times[0];
    const last = times[times.length - 1];

    // 끝 날짜: DAILY 뒤에 날짜·시각이 또 적혀 있으면 그것("131831Z TO 311829Z"),
    // 아니면 "01 THRU 31 DEC"의 끝 날짜
    const dayTimes = [...afterDaily.matchAll(/(\d{2})(\d{2})(\d{2})Z/g)];
    const tail = dayTimes[dayTimes.length - 1];
    const thru =
      /(\d{2})\s*(?:THRU|AND)\s*(\d{2})\s+(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)/i.exec(
        afterDaily,
      );

    if (Number.isFinite(startDay) && first && last) {
      const endDay = tail ? Number(tail[1]) : thru ? Number(thru[2]) : startDay;
      const endHour = tail ? Number(tail[2]) : Number(last[1]);
      const endMinute = tail ? Number(tail[3]) : Number(last[2]);
      push(
        month != null
          ? inMonth(startDay, Number(first[1]), Number(first[2]), month, year, issuedMonth)
          : monthless(startDay, Number(first[1]), Number(first[2]), issuedMonth, year, anchorMs),
        month != null
          ? inMonth(endDay, endHour, endMinute, month, year, issuedMonth)
          : monthless(endDay, endHour, endMinute, issuedMonth, year, anchorMs),
      );
    }
  }

  // 2) 날짜·시각이 찍힌 구간 — "030630Z TO 031330Z", "290259Z NOV TO 120259Z DEC"
  for (const m of body.matchAll(
    /(\d{2})(\d{2})(\d{2})Z(?:\s+([A-Z]{3}))?\s+TO\s+(\d{2})(\d{2})(\d{2})Z(?:\s+([A-Z]{3}))?/gi,
  )) {
    const fromMonth = m[4] ? MONTHS[m[4].toUpperCase()] : null;
    const toMonth = m[8] ? MONTHS[m[8].toUpperCase()] : null;
    const startMonth = fromMonth ?? toMonth;
    const endMonth = toMonth ?? fromMonth;
    push(
      startMonth != null
        ? inMonth(Number(m[1]), Number(m[2]), Number(m[3]), startMonth, year, issuedMonth)
        : monthless(Number(m[1]), Number(m[2]), Number(m[3]), issuedMonth, year, anchorMs),
      endMonth != null
        ? inMonth(Number(m[5]), Number(m[6]), Number(m[7]), endMonth, year, issuedMonth)
        : monthless(Number(m[5]), Number(m[6]), Number(m[7]), issuedMonth, year, anchorMs),
    );
  }

  const froms = windows.map((w) => w.from).filter((v): v is string => Boolean(v)).sort();
  const tos = windows.map((w) => w.to).filter((v): v is string => Boolean(v)).sort();
  const fromIso = froms[0] ?? null;
  const toIso = tos[tos.length - 1] ?? null;
  const note = scheduleNote(description, windows.length > 1);

  return { fromIso, toIso, cancelIso, raw, note };
}

/** 원문에서 활동 문장 한 줄 — 종류를 말하는 줄을 그대로 쓴다 */
export function activityLineFromDescription(description: string): string | null {
  const lines = description.split(/\n/).map((line) => line.trim());
  for (const line of lines) {
    if (!line || /^CANCEL/i.test(line)) continue;
    if (
      /HAZARDOUS\s+OPERATIONS|FIRING|GUNNERY|EXERCISE|MISSILE|ROCKET|SUBMARINE|TORPEDO|MINE\s+EXERCISE|WARFARE/i.test(
        line,
      )
    ) {
      return line.length > 150 ? `${line.slice(0, 147)}…` : line;
    }
  }
  return null;
}

/** 원문 머리말 해역 — 첫 줄. "BAY OF BENGAL." → "BAY OF BENGAL" */
function watersFromDescription(description: string, region: string): string {
  const first = description.split(/\n/)[0]?.trim() ?? "";
  if (!first) return region ? `NAVAREA ${region}` : "";
  if (first.length > 60) return region ? `NAVAREA ${region}` : "";
  return first.replace(/\.$/, "");
}

function boundsOf(shapes: MilitaryZoneShape[]) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  const add = (lat: number, lng: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
  };
  for (const shape of shapes) {
    if (shape.type === "circle") {
      const dLat = shape.radiusNm / 60;
      const dLng = dLat / Math.max(0.15, Math.cos((shape.lat * Math.PI) / 180));
      add(shape.lat - dLat, shape.lng - dLng);
      add(shape.lat + dLat, shape.lng + dLng);
    } else {
      for (const [lng, lat] of shape.coords) add(lat, lng);
    }
  }
  if (!Number.isFinite(minLat)) return null;
  return { minLat, maxLat, minLng, maxLng };
}

/**
 * `/api/navarea` 피처 → 군사훈련 통제구역.
 * 같은 경보(`#N.M` 앞부분)로 묶고, 군사성이 확인된 것만 남긴다.
 *
 * 호버 카드·클릭·레이어 메모가 같은 배열을 세 번 만들어 쓰므로,
 * 입력 배열이 그대로면(폴링이 새 배열을 주기 전까지) 계산 결과를 재사용한다.
 */
const zoneCache = new WeakMap<readonly NavareaFeaturePoint[], MilitaryWarningZone[]>();

export function buildMilitaryWarningZones(
  features: readonly NavareaFeaturePoint[],
): MilitaryWarningZone[] {
  const cached = zoneCache.get(features);
  if (cached) return cached;
  const groups = new Map<string, NavareaFeaturePoint[]>();
  for (const feature of features) {
    const base = militaryZoneBaseId(feature.id);
    if (!base) continue;
    const list = groups.get(base) ?? [];
    list.push(feature);
    groups.set(base, list);
  }

  const zones: MilitaryWarningZone[] = [];
  for (const [id, members] of groups) {
    const head = members[0]!;
    const description = head.description || "";
    const verdict = classifyNavalWarning(description);
    if (!verdict.military) continue;

    const stated = verdict.country === "UNKNOWN" ? detectStatedCountry(description) : null;
    const country: NavalCountryCode =
      verdict.country !== "UNKNOWN" ? verdict.country : (stated?.country ?? "UNKNOWN");

    const fallbackRadius =
      members.find((m) => typeof m.radiusNm === "number" && m.radiusNm! > 0)?.radiusNm ?? null;
    let shapes = shapesFromDescription(description, fallbackRadius);
    let rebuiltFromVertices = false;
    if (shapes.length === 0) {
      shapes = reassembleVertexShapes(members, fallbackRadius);
      rebuiltFromVertices = shapes.length > 0;
    }
    if (shapes.length === 0) shapes = shapesFromGeometry(members);
    if (shapes.length === 0) continue;

    const schedule = parseZoneSchedule(description, head.date);
    const bounds = boundsOf(shapes);
    const center =
      bounds != null
        ? { lat: (bounds.minLat + bounds.maxLat) / 2, lng: (bounds.minLng + bounds.maxLng) / 2 }
        : null;

    zones.push({
      id,
      region: head.region,
      source: head.source,
      issuedAt: head.date,
      waters: watersFromDescription(description, head.region),
      country,
      statedName: stated?.name ?? null,
      attribution:
        verdict.country !== "UNKNOWN"
          ? "named-actor"
          : stated?.country
            ? "stated-country"
            : null,
      kind: verdict.kind,
      kinds: verdict.kinds,
      activityLine: activityLineFromDescription(description),
      schedule,
      shapes,
      memberIds: members.map((m) => m.id),
      rebuiltFromVertices,
      bounds,
      center,
    });
  }

  // 최근 발행이 위로. 같은 시각이면 id 순 — 화면이 매번 같은 순서를 갖게 한다
  zones.sort((a, b) => {
    if (a.issuedAt !== b.issuedAt) return a.issuedAt < b.issuedAt ? 1 : -1;
    return a.id.localeCompare(b.id);
  });
  zoneCache.set(features, zones);
  return zones;
}

/** 일반 항행경보(등대·부표·빙산)와 겹치지 않게 군사 구역에 묶인 피처를 뺀다 */
export function generalNavareaFeatures(
  features: readonly NavareaFeaturePoint[],
  zones: readonly MilitaryWarningZone[],
): NavareaFeaturePoint[] {
  if (zones.length === 0) return [...features];
  const military = new Set<string>();
  for (const zone of zones) {
    for (const memberId of zone.memberIds) military.add(memberId);
  }
  return features.filter((f) => !military.has(f.id));
}

/** 경로 meta 에 실린 구역 id로 구역을 찾는다 */
export function findMilitaryZone(
  zones: readonly MilitaryWarningZone[],
  path: { id: string; meta?: Record<string, string | number | null> },
): MilitaryWarningZone | null {
  const id = path.meta?.militaryZoneId;
  if (typeof id !== "string" || !id) return null;
  return zones.find((zone) => zone.id === id) ?? null;
}

function formatUtc(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(
    d.getUTCHours(),
  )}:${pad(d.getUTCMinutes())}Z`;
}

/** 발효 일시 한 줄 — 못 읽은 값은 지어내지 않고 원문 문구로 넘긴다 */
export function militaryZoneWindowLabel(
  zone: MilitaryWarningZone,
  lang: "ko" | "en",
): string {
  const { fromIso, toIso, cancelIso } = zone.schedule;
  if (fromIso && toIso) return `${formatUtc(fromIso)} ~ ${formatUtc(toIso)}`;
  if (fromIso) return `${formatUtc(fromIso)} ~`;
  if (toIso) return `~ ${formatUtc(toIso)}`;
  if (cancelIso) return lang === "en" ? `Until ${formatUtc(cancelIso)}` : `${formatUtc(cancelIso)}까지`;
  return lang === "en" ? "Time not stated" : "일시 미기재";
}

/** 구역 모양 요약 — "A–E 5곳", "원 1곳" */
export function militaryZoneShapeSummary(
  zone: MilitaryWarningZone,
  lang: "ko" | "en",
): string {
  const rings = zone.shapes.filter((s) => s.type === "ring");
  const lines = zone.shapes.filter((s) => s.type === "line");
  const circles = zone.shapes.filter((s) => s.type === "circle");
  const parts: string[] = [];
  if (rings.length === 1) parts.push(lang === "en" ? "1 area" : "구역 1곳");
  if (rings.length > 1) {
    const labels = rings.map((r) => r.label).filter((l): l is string => Boolean(l));
    const span =
      labels.length === rings.length && labels.length > 1
        ? ` ${labels[0]}–${labels[labels.length - 1]}`
        : "";
    parts.push(lang === "en" ? `${rings.length} areas${span}` : `구역 ${rings.length}곳${span}`);
  }
  if (lines.length > 0) parts.push(lang === "en" ? `${lines.length} lines` : `선 ${lines.length}개`);
  if (circles.length > 0) parts.push(lang === "en" ? `${circles.length} circles` : `원 ${circles.length}곳`);
  return parts.join(" · ");
}

/** 호버 카드 행 — 국가 · 경보 ID · 내용 · 발효 */
export function militaryZoneHoverRows(
  zone: MilitaryWarningZone,
  lang: "ko" | "en",
): { label: string; value: string }[] {
  const country =
    zone.country === "UNKNOWN"
      ? lang === "en"
        ? "Unattributed"
        : "국가 미상"
      : navalCountryLabel(zone.country, lang);
  const countryNote =
    zone.attribution === "stated-country"
      ? lang === "en"
        ? " (named in text, actor not stated)"
        : " (원문 표기 · 주체 명시 없음)"
      : zone.statedName && zone.attribution === "named-actor"
        ? ` · ${zone.statedName}`
        : "";
  const shape = militaryZoneShapeSummary(zone, lang);
  const activity = [navalKindLabel(zone.kind, lang), shape].filter(Boolean).join(" · ");

  return [
    { label: lang === "en" ? "Country" : "국가", value: `${country}${countryNote}` },
    {
      label: lang === "en" ? "Warning" : "경보",
      value: `NAVAREA ${zone.region} · ${zone.id}`,
    },
    { label: lang === "en" ? "Activity" : "내용", value: activity },
    {
      label: lang === "en" ? "In force" : "발효",
      value: [
        militaryZoneWindowLabel(zone, lang),
        zone.schedule.note ? `(${zone.schedule.note})` : null,
      ]
        .filter(Boolean)
        .join(" "),
    },
  ];
}

/** 카드 아래 작은 줄 — 원문 시간 문구와 취소 예정 */
export function militaryZoneMetaLine(
  zone: MilitaryWarningZone,
  lang: "ko" | "en",
): string | null {
  const parts: string[] = [];
  if (zone.schedule.raw) {
    const raw =
      zone.schedule.raw.length > 96 ? `${zone.schedule.raw.slice(0, 93)}…` : zone.schedule.raw;
    parts.push(raw);
  }
  if (zone.schedule.cancelIso) {
    parts.push(
      lang === "en"
        ? `cancels ${formatUtc(zone.schedule.cancelIso)}`
        : `취소 ${formatUtc(zone.schedule.cancelIso)}`,
    );
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}
