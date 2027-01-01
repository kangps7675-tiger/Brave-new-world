/**
 * 보고서 · 연구기관 글 · 공식 문서 · 보도 요약의 **원문에 실제로 적혀 있는 좌표 표기**만
 * 결정론적으로 읽는 파서 (Zero-Hallucination Explicit Coordinate Extraction).
 *
 * - LLM 추측 좌표 0건. 숫자를 지어내거나 지명으로 좌표를 찾지 않는다.
 * - 좌표 표기가 없는 글은 빈 배열(`[]`)을 돌려주고 핀을 만들지 않는다.
 * - 읽는 표기: 도분초(DMS)·도분(DDM) 표기, 십진 도 + 방위(N/S/E/W) 표기,
 *   `lat: 36.07, lon: 120.32` 같은 라벨 표기, 부호가 붙은 십진 도 쌍(`36.07°, 120.32°`).
 * - 범위 밖(`|lat| > 90`, `|lon| > 180`), 분·초가 60 이상인 잘못된 표기, `(0, 0)` 더미는 버린다.
 * - 좌표마다 원문 표기(`text`)와 그 좌표가 적힌 문장(`quote`)을 그대로 보존한다.
 * - 출처 도메인이 공식 기관(.gov/.mil)·연구기관·방산 전문매체 화이트리스트인지 판정해 함께 돌려준다.
 */

export type CoordPrecision = "explicit-dms" | "explicit-decimal";

/**
 * 좌표가 적힌 문장·주변 문맥에 신규·건설·확장 기지/시설 키워드가 실제로 있는지.
 * 키워드가 없으면 언제나 "general-coord"다 (없는 것을 「신규 기지」로 추측하지 않는다).
 */
export type CoordContextKind = "new-facility" | "general-coord";

/** 원문에서 읽은 좌표 한 건 */
export type ExplicitCoordMatch = {
  lat: number;
  lon: number;
  /** 원문에 적힌 좌표 표기 그대로 (예: `21° 05′ 24″N, 105° 54′ 27″E`) */
  text: string;
  precision: CoordPrecision;
  /** 좌표가 적힌 원문 문장 */
  quote: string;
  /** 좌표 주변 문맥에 신규·건설·확장 기지/시설 키워드가 있었는지 */
  contextKind: CoordContextKind;
  /** 문맥에서 실제로 만난 원문 키워드 (없으면 빈 배열) */
  contextKeywords: string[];
};

export type CoordSourceTier = "official" | "research" | "press" | "other";

export type CoordSourceWhitelist = {
  tier: CoordSourceTier;
  whitelisted: boolean;
  /** 도메인 host (소문자, www. 제거). 주소를 못 읽으면 빈 문자열 */
  domain: string;
};

/** 파서에 넣는 글 한 건 (보고서·기사·공식 문서) */
export type ReportCoordSource = {
  id: string;
  title: string;
  url: string;
  /** ISO 시각. 없으면 빈 문자열 */
  at: string;
  /** 출처 기관·매체 이름 (화면 표시용) */
  source: string;
  /** 한국어 출처 이름 (있으면) */
  sourceKo?: string;
  origin: ReportCoordOrigin;
  /** 제목·요약·발췌 등 실제로 받은 원문 텍스트 */
  text: string;
};

export type ReportCoordOrigin = "research" | "news" | "official";

/** 원문 한 건에서 읽은 좌표 레코드 (출처 정보 포함) */
export type ReportCoordRecord = {
  id: string;
  lat: number;
  lon: number;
  coordText: string;
  precision: CoordPrecision;
  quote: string;
  contextKind: CoordContextKind;
  contextKeywords: string[];
  title: string;
  source: string;
  sourceKo?: string;
  domain: string;
  whitelist: CoordSourceWhitelist;
  url: string;
  at: string;
  origin: ReportCoordOrigin;
};

/** 지구본에 꽂는 핀 하나 — 1.2km 안쪽의 같은 위치 보고는 한 핀으로 묶는다 */
export type ReportCoordPin = {
  id: string;
  lat: number;
  lon: number;
  coordText: string;
  precision: CoordPrecision;
  /** 대표 보고의 문맥 분류. 핀 목록에서는 new-facility가 앞에 온다 */
  contextKind: CoordContextKind;
  contextKeywords: string[];
  /** 앞이 대표 보고. 화이트리스트 → 문맥(new-facility) → 정밀도(DMS) → 최신 순 */
  reports: ReportCoordRecord[];
  count: number;
};

/** `/api/report-explicit-coords` 응답 */
export type ReportCoordPayload = {
  state: "ok" | "unavailable";
  generatedAt: string;
  items: ReportCoordPin[];
  checked: { research: number; official: number; news: number };
  sources: { research: "ok" | "unavailable"; official: "ok" | "unavailable"; news: "ok" | "unavailable" };
};

/* ────────────────────────── 화이트리스트 ────────────────────────── */

/**
 * 공식 기관 — .gov / .mil 도메인과 정부간기구.
 * (예: defense.gov, war.gov, state.gov, pacom.mil, iaea.org, nato.int, un.org)
 */
const OFFICIAL_HOSTS: readonly string[] = [
  "iaea.org",
  "un.org",
  "nato.int",
  "osce.org",
  "europa.eu",
  "interpol.int",
];

/**
 * 연구기관 — 심층 보고서 인용 피드(`src/lib/deepReport/sources.ts`)로 확인한 기관과
 * 과제 지시에 이름이 오른 기관(`CSIS`, `38north.org`, `fas.org`, `understandingwar.org`,
 * `iiss.org`, `rusi.org`, `sipri.org`).
 */
const RESEARCH_HOSTS: readonly string[] = [
  "csis.org",
  "38north.org",
  "fas.org",
  "understandingwar.org",
  "iswresearch.org",
  "criticalthreats.org",
  "iiss.org",
  "rusi.org",
  "sipri.org",
  "armscontrolwonk.com",
  "atlanticcouncil.org",
  "hudson.org",
  "aei.org",
  "quincyinst.org",
  "warontherocks.com",
  "cimsec.org",
  "nonproliferation.org",
  "jamestown.org",
  "merics.org",
  "lowyinstitute.org",
  "aspi.org.au",
  "aspistrategist.org.au",
  "chathamhouse.org",
  "ecfr.eu",
  "bruegel.org",
  "cepa.org",
  "icds.ee",
  "keia.org",
  "sinonk.com",
  "globaltaiwan.org",
  "newlinesinstitute.org",
  "fdd.org",
  "longwarjournal.org",
  "mwi.westpoint.edu",
  "pism.pl",
  "ridl.io",
  "crisisgroup.org",
  "bellingcat.com",
  "pacforum.org",
  "nkleadershipwatch.org",
  "dailynk.com",
  "bourseandbazaar.org",
  "thedialogue.org",
];

/** 방산 전문매체 — 과제 지시에 이름이 오른 곳(`navalnews.com`, `janes.com`)과 주요 방산 매체 */
const PRESS_HOSTS: readonly string[] = [
  "navalnews.com",
  "janes.com",
  "reuters.com",
  "apnews.com",
  "defensenews.com",
  "usni.org",
  "breakingdefense.com",
  "twz.com",
];

function bareHost(url: string): string {
  const raw = (url || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`);
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function matchesHost(host: string, list: readonly string[]): boolean {
  if (!host) return false;
  return list.some((d) => host === d || host.endsWith(`.${d}`));
}

/** `.gov`·`.mil` 도메인인가 (defense.gov, gov.uk, pacom.mil …) */
export function isGovernmentHost(host: string): boolean {
  const h = (host || "").toLowerCase();
  if (!h) return false;
  return /(^|\.)gov$/.test(h) || /(^|\.)mil$/.test(h) || /(^|\.)gov\.[a-z]{2}$/.test(h) || /(^|\.)mil\.[a-z]{2}$/.test(h);
}

/** 출처 주소(또는 host)로 도메인 화이트리스트 등급을 판정한다 */
export function classifyCoordSource(urlOrHost: string): CoordSourceWhitelist {
  const host = bareHost(urlOrHost);
  if (!host) return { tier: "other", whitelisted: false, domain: "" };
  if (isGovernmentHost(host) || matchesHost(host, OFFICIAL_HOSTS)) {
    return { tier: "official", whitelisted: true, domain: host };
  }
  if (matchesHost(host, RESEARCH_HOSTS)) {
    return { tier: "research", whitelisted: true, domain: host };
  }
  if (matchesHost(host, PRESS_HOSTS)) {
    return { tier: "press", whitelisted: true, domain: host };
  }
  return { tier: "other", whitelisted: false, domain: host };
}

/* ────────────────────────── 좌표 파싱 ────────────────────────── */

type CoordTokenKind = "dms" | "decimal";

type CoordToken = {
  kind: CoordTokenKind;
  axis: "lat" | "lon";
  /** 부호 없는 양수 값(도 단위) */
  magnitude: number;
  negative: boolean;
  start: number;
  end: number;
};

const HEMI_LAT = new Set(["N", "S"]);

/**
 * 문자 하나씩 자리 수를 그대로 둔 채 표기 기호만 맞춘다.
 * (`′`→`'`, `″`→`"`, `º`→`°`, 줄바꿈 없는 공백→공백) 인덱스가 원문과 1:1로 맞아야 인용을 원문에서 그대로 잘라낸다.
 */
function normalizeForScan(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (ch === "′" || ch === "’" || ch === "‘" || ch === "´" || ch === "`") out += "'";
    else if (ch === "″" || ch === "”") out += '"';
    else if (ch === "º") out += "°";
    else if (ch === "\u00a0" || ch === "\u202f" || ch === "\u2009") out += " ";
    else out += ch;
  }
  return out;
}

/** DMS·DDM 토큰: `36°04'12"N`, `36° 04′ N`, `36° 04.2′ N`, `20° 52′ 40″N` */
const DMS_TOKEN_RE = /(?<![\d.])(\d{1,3})\s*°\s*(\d{1,2}(?:\.\d+)?)\s*'\s*(?:(\d{1,2}(?:\.\d+)?)\s*(?:"|'')\s*)?([NSWE])(?![A-Za-z])/g;

/** 십진 도 + 방위 토큰: `21.03°N`, `36°E` */
const DEC_DEG_TOKEN_RE = /(?<![\d.])(\d{1,3}(?:\.\d+)?)\s*°\s*([NSWE])(?![A-Za-z])/g;

/** 도 기호 없는 십진수 + 방위 토큰: `36.07N 120.32E` — 소수점이 있어야 한다 */
const DEC_BARE_HEMI_RE = /(?<![\d.])(\d{1,3}\.\d+)\s*([NSWE])(?![A-Za-z])/g;

/** 같은 축의 토큰 두 개가 이어지는 것을 막기 위해 토큰 사이 간격으로 허용하는 문자 */
const TOKEN_GAP_RE = /^[\s,;:·/|()\-–—]*$/;
const MAX_TOKEN_GAP_CHARS = 40;

function scanTokens(normalized: string): CoordToken[] {
  const tokens: CoordToken[] = [];
  const push = (token: CoordToken) => {
    // 이미 잡은 토큰 안에 겹치는 토큰(예: DMS의 일부를 십진 토큰으로 다시 잡은 것)은 버린다
    if (tokens.some((t) => token.start < t.end && token.end > t.start)) return;
    tokens.push(token);
  };

  for (const m of normalized.matchAll(DMS_TOKEN_RE)) {
    const deg = Number(m[1]);
    const min = Number(m[2]);
    const sec = m[3] !== undefined ? Number(m[3]) : 0;
    const hemi = m[4]!.toUpperCase();
    if (!Number.isFinite(deg) || !Number.isFinite(min) || !Number.isFinite(sec)) continue;
    // 잘못된 도분초 표기(분·초 60 이상)는 버린다
    if (min >= 60 || sec >= 60) continue;
    const axis = HEMI_LAT.has(hemi) ? "lat" : "lon";
    const magnitude = deg + min / 60 + sec / 3600;
    push({
      kind: "dms",
      axis,
      magnitude,
      negative: hemi === "S" || hemi === "W",
      start: m.index ?? 0,
      end: (m.index ?? 0) + m[0].length,
    });
  }

  for (const m of normalized.matchAll(DEC_DEG_TOKEN_RE)) {
    const deg = Number(m[1]);
    const hemi = m[2]!.toUpperCase();
    if (!Number.isFinite(deg)) continue;
    const axis = HEMI_LAT.has(hemi) ? "lat" : "lon";
    push({
      kind: "decimal",
      axis,
      magnitude: deg,
      negative: hemi === "S" || hemi === "W",
      start: m.index ?? 0,
      end: (m.index ?? 0) + m[0].length,
    });
  }

  for (const m of normalized.matchAll(DEC_BARE_HEMI_RE)) {
    const deg = Number(m[1]);
    const hemi = m[2]!.toUpperCase();
    if (!Number.isFinite(deg)) continue;
    const axis = HEMI_LAT.has(hemi) ? "lat" : "lon";
    push({
      kind: "decimal",
      axis,
      magnitude: deg,
      negative: hemi === "S" || hemi === "W",
      start: m.index ?? 0,
      end: (m.index ?? 0) + m[0].length,
    });
  }

  tokens.sort((a, b) => a.start - b.start);
  return tokens;
}

type RawCoord = {
  lat: number;
  lon: number;
  precision: CoordPrecision;
  start: number;
  end: number;
};

/** 위도·경도 범위 검증과 `(0, 0)` 더미 제외. 통과하면 좌표, 아니면 null */
export function validLatLon(lat: number, lon: number): { lat: number; lon: number } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90) return null;
  if (lon < -180 || lon > 180) return null;
  // (0, 0)은 지도 기본값·자리표시자에서 자주 나오는 더미다
  if (Math.abs(lat) < 1e-6 && Math.abs(lon) < 1e-6) return null;
  return { lat, lon };
}

function tokenValue(token: CoordToken): number {
  const magnitude = Math.abs(token.magnitude);
  return token.negative ? -magnitude : magnitude;
}

function pairTokens(tokens: CoordToken[], normalized: string): RawCoord[] {
  const out: RawCoord[] = [];
  const used = new Set<number>();

  for (let i = 0; i < tokens.length; i += 1) {
    if (used.has(i)) continue;
    const a = tokens[i]!;
    for (let j = i + 1; j < tokens.length; j += 1) {
      if (used.has(j)) continue;
      const b = tokens[j]!;
      if (a.axis === b.axis) continue;
      const gap = normalized.slice(a.end, b.start);
      if (gap.length > MAX_TOKEN_GAP_CHARS || !TOKEN_GAP_RE.test(gap)) continue;
      const first = a.start <= b.start ? a : b;
      const second = a.start <= b.start ? b : a;
      const latToken = first.axis === "lat" ? first : second;
      const lonToken = first.axis === "lon" ? first : second;
      const latValue = tokenValue(latToken);
      const lonValue = tokenValue(lonToken);
      // 각 토큰 범위 검증 (DMS 도 단위도 여기서 걸러진다)
      if (Math.abs(latValue) > 90 || Math.abs(lonValue) > 180) {
        used.add(i);
        used.add(j);
        break;
      }
      used.add(i);
      used.add(j);
      const precision: CoordPrecision = latToken.kind === "dms" || lonToken.kind === "dms" ? "explicit-dms" : "explicit-decimal";
      out.push({ lat: latValue, lon: lonValue, precision, start: first.start, end: second.end });
      break;
    }
  }
  return out;
}

/** 위도/경도 라벨이 붙은 십진 도 쌍: `lat: 36.07, lon: 120.32`, `latitude 36.07 longitude 120.32` */
const LABELED_LAT_FIRST_RE =
  /(?<![A-Za-z0-9_?&"'=])(?:lat(?:itude)?|위도)\s*[:=]?\s*([+-]?\d{1,2}(?:\.\d+)?)\s*°?\s*([NS])?\s*(?:[,;/|·]\s*|\s+)(?:lon(?:gitude)?|lng|경도)\s*[:=]?\s*([+-]?\d{1,3}(?:\.\d+)?)\s*°?\s*([EW])?(?![A-Za-z])/gi;

const LABELED_LON_FIRST_RE =
  /(?<![A-Za-z0-9_?&"'=])(?:lon(?:gitude)?|lng|경도)\s*[:=]?\s*([+-]?\d{1,3}(?:\.\d+)?)\s*°?\s*([EW])?\s*(?:[,;/|·]\s*|\s+)(?:lat(?:itude)?|위도)\s*[:=]?\s*([+-]?\d{1,2}(?:\.\d+)?)\s*°?\s*([NS])?(?![A-Za-z])/gi;

/** 부호 있는 십진 도 쌍: `36.07°, 120.32°` (소수점 있는 값만) */
const SIGNED_DEG_PAIR_RE =
  /(?<![\d.])([+-]?\d{1,2}\.\d+)\s*°\s*[,;]?\s*([+-]?\d{1,3}\.\d+)\s*°(?![\d])/g;

function labeledCoords(normalized: string): RawCoord[] {
  const out: RawCoord[] = [];

  for (const m of normalized.matchAll(LABELED_LAT_FIRST_RE)) {
    const rawLat = Number(m[1]);
    const rawLon = Number(m[3]);
    if (!Number.isFinite(rawLat) || !Number.isFinite(rawLon)) continue;
    const latHemi = m[2]?.toUpperCase();
    const lonHemi = m[4]?.toUpperCase();
    if (latHemi && latHemi !== "N" && latHemi !== "S") continue;
    if (lonHemi && lonHemi !== "E" && lonHemi !== "W") continue;
    let lat = rawLat;
    if (latHemi) {
      if (rawLat < 0) continue;
      lat = latHemi === "S" ? -rawLat : rawLat;
    }
    let lon = rawLon;
    if (lonHemi) {
      if (rawLon < 0) continue;
      lon = lonHemi === "W" ? -rawLon : rawLon;
    }
    out.push({ lat, lon, precision: "explicit-decimal", start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }

  for (const m of normalized.matchAll(LABELED_LON_FIRST_RE)) {
    const rawLon = Number(m[1]);
    const rawLat = Number(m[3]);
    if (!Number.isFinite(rawLat) || !Number.isFinite(rawLon)) continue;
    const lonHemi = m[2]?.toUpperCase();
    const latHemi = m[4]?.toUpperCase();
    if (latHemi && latHemi !== "N" && latHemi !== "S") continue;
    if (lonHemi && lonHemi !== "E" && lonHemi !== "W") continue;
    let lat = rawLat;
    if (latHemi) {
      if (rawLat < 0) continue;
      lat = latHemi === "S" ? -rawLat : rawLat;
    }
    let lon = rawLon;
    if (lonHemi) {
      if (rawLon < 0) continue;
      lon = lonHemi === "W" ? -rawLon : rawLon;
    }
    out.push({ lat, lon, precision: "explicit-decimal", start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }

  for (const m of normalized.matchAll(SIGNED_DEG_PAIR_RE)) {
    const latSigned = Number(m[1]);
    const lonSigned = Number(m[2]);
    if (!Number.isFinite(latSigned) || !Number.isFinite(lonSigned)) continue;
    out.push({ lat: latSigned, lon: lonSigned, precision: "explicit-decimal", start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }

  return out;
}

function isSentenceBoundary(ch: string): boolean {
  return ch === "." || ch === "!" || ch === "?" || ch === "。" || ch === "！" || ch === "？" || ch === "\n";
}

const MAX_QUOTE_CHARS = 320;

/**
 * 좌표가 적힌 문장을 원문에서 그대로 잘라낸다.
 * 문장 끝(`. ! ?` 등) 뒤에 공백이 오거나 줄바꿈일 때를 경계로 본다(소수점 `21.03`은 경계가 아니다).
 */
function isClosingChar(ch: string): boolean {
  return ch === '"' || ch === "'" || ch === ")" || ch === "]" || ch === "”" || ch === "’";
}

const ABBREVIATION_BEFORE_DOT = /\b(?:Mr|Mrs|Ms|Dr|Gen|Col|Lt|Maj|Capt|Sgt|St|No|vs|etc|Fig|Jr|Sr|U\.S|U\.K|e\.g|i\.e)\.$/;

export function sentenceAround(text: string, start: number, end: number): string {
  const from = Math.max(0, start);
  const to = Math.min(text.length, end);

  let left = from;
  const floor = Math.max(0, from - MAX_QUOTE_CHARS);
  while (left > floor) {
    const prev = text[left - 1]!;
    if (prev === "\n") break;
    if (isSentenceBoundary(prev)) {
      const cur = text[left] ?? "";
      // 문장 끝은 다음 글자가 공백이거나 닫는 따옴표 뒤가 공백일 때만이다 (소수점 9.4는 경계가 아니다)
      if (cur === "" || /\s/.test(cur)) break;
      if (isClosingChar(cur) && (text[left + 1] === undefined || /\s/.test(text[left + 1]!))) {
        left += 1;
        break;
      }
    }
    left -= 1;
  }

  let right = to;
  const ceil = Math.min(text.length, to + MAX_QUOTE_CHARS);
  while (right < ceil) {
    const ch = text[right]!;
    if (ch === "\n") break;
    if (isSentenceBoundary(ch)) {
      const next = text[right + 1] ?? "";
      if (next === "" || /\s/.test(next)) {
        // 약어(U.S. 등)의 마침표 뒤에서 자르지 않는다
        if (ch === "." && ABBREVIATION_BEFORE_DOT.test(text.slice(Math.max(0, right - 6), right + 1))) {
          right += 1;
          continue;
        }
        right += 1;
        break;
      }
      if (isClosingChar(next) && (text[right + 2] === undefined || /\s/.test(text[right + 2]!))) {
        right += 2;
        break;
      }
    }
    right += 1;
  }

  let quote = text.slice(left, right).replace(/\s+/g, " ").trim();
  if (quote.length > MAX_QUOTE_CHARS) {
    // 너무 길면 좌표 주변만 남긴다
    const relStart = Math.max(0, from - left);
    const relEnd = Math.min(quote.length, to - left);
    const windowStart = Math.max(0, relStart - 140);
    const windowEnd = Math.min(quote.length, relEnd + 140);
    quote = `${windowStart > 0 ? "…" : ""}${quote.slice(windowStart, windowEnd).trim()}${windowEnd < quote.length ? "…" : ""}`;
  }
  return quote;
}

/* ────────────────────────── 신규·건설·확장 기지/시설 문맥 ────────────────────────── */

/**
 * 좌표가 적힌 문장 주변에서 찾는 신규·건설·확장 기지/시설 키워드(과제 지시 목록).
 * 영어는 낱말 경계로, 한국어는 부분 문자열로 본다.
 */
export const NEW_FACILITY_CONTEXT_KEYWORDS_EN: readonly string[] = [
  "under construction",
  "newly built",
  "new naval base",
  "new submarine base",
  "naval base",
  "submarine base",
  "missile base",
  "missile silo",
  "new",
  "newly",
  "build",
  "builds",
  "building",
  "built",
  "rebuild",
  "rebuilt",
  "construct",
  "constructs",
  "constructing",
  "constructed",
  "construction",
  "expand",
  "expands",
  "expanding",
  "expansion",
  "enlarge",
  "enlargement",
  "upgrade",
  "upgrading",
  "base",
  "silo",
  "airfield",
  "pier",
  "berth",
  "tunnel",
  "facility",
  "facilities",
  "site",
  "sites",
  "quay",
  "shipyard",
];

export const NEW_FACILITY_CONTEXT_KEYWORDS_KO: readonly string[] = [
  "신규",
  "신설",
  "건설",
  "확장",
  "착공",
  "증설",
  "기지",
  "잠수함",
  "핵잠",
  "시설",
  "사일로",
  "비행장",
  "부두",
  "터널",
  "격납고",
  "조선소",
];

/** 좌표 앞뒤로 문맥을 읽는 글자 수 */
export const COORD_CONTEXT_WINDOW_CHARS = 240;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 문맥 글에서 신규·건설·확장 기지/시설 키워드를 원문에 나온 차례로 찾는다.
 * 더 긴 표현 안에 들어 있는 짧은 키워드(`naval base` 안의 `base`)는 한 번만 센다.
 */
export function findCoordContextKeywords(context: string): string[] {
  if (!context) return [];
  const hits: Array<{ term: string; index: number }> = [];
  for (const term of NEW_FACILITY_CONTEXT_KEYWORDS_EN) {
    const pattern = new RegExp(`\\b${escapeRegExp(term).replace(/ /g, "\\s+")}\\b`, "i");
    const match = pattern.exec(context);
    if (match) hits.push({ term: match[0], index: match.index });
  }
  for (const term of NEW_FACILITY_CONTEXT_KEYWORDS_KO) {
    const index = context.indexOf(term);
    if (index >= 0) hits.push({ term, index });
  }
  hits.sort((a, b) => a.index - b.index || b.term.length - a.term.length);
  const out: string[] = [];
  for (const hit of hits) {
    const lower = hit.term.toLowerCase();
    if (out.some((kept) => kept.toLowerCase().includes(lower))) continue;
    out.push(hit.term);
  }
  return out;
}

/** 문맥 글 하나를 new-facility / general-coord로 가른다 (키워드가 없으면 general-coord) */
export function classifyCoordContext(context: string): { contextKind: CoordContextKind; contextKeywords: string[] } {
  const contextKeywords = findCoordContextKeywords(context);
  return { contextKind: contextKeywords.length > 0 ? "new-facility" : "general-coord", contextKeywords };
}

function contextAround(text: string, start: number, end: number): string {
  const from = Math.max(0, start - COORD_CONTEXT_WINDOW_CHARS);
  const to = Math.min(text.length, end + COORD_CONTEXT_WINDOW_CHARS);
  return text.slice(from, to);
}

type RawWithQuote = RawCoord & {
  text: string;
  quote: string;
  contextKind: CoordContextKind;
  contextKeywords: string[];
};

/**
 * 원문 텍스트에서 **실제로 적혀 있는** 좌표 표기만 읽는다.
 * 좌표가 없으면 `[]`. 같은 자리 표기를 두 번 세지 않는다.
 */
export function parseExplicitCoords(text: string): ExplicitCoordMatch[] {
  if (!text || text.length < 6) return [];
  const normalized = normalizeForScan(text);

  const raw: RawCoord[] = [...pairTokens(scanTokens(normalized), normalized), ...labeledCoords(normalized)];

  // 겹치는 표기(예: 라벨 표기 안의 십진 도 토큰)는 먼저 잡은 것을 남기고 버린다
  raw.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: RawWithQuote[] = [];
  for (const item of raw) {
    if (kept.some((k) => item.start < k.end && item.end > k.start)) continue;
    const checked = validLatLon(item.lat, item.lon);
    if (!checked) continue;
    const context = classifyCoordContext(contextAround(text, item.start, item.end));
    kept.push({
      ...item,
      lat: checked.lat,
      lon: checked.lon,
      text: text.slice(item.start, item.end).replace(/\s+/g, " ").trim(),
      quote: sentenceAround(text, item.start, item.end),
      contextKind: context.contextKind,
      contextKeywords: context.contextKeywords,
    });
  }

  // 같은 좌표 표기가 같은 글에 두 번 나오면 한 번만 남긴다
  const seen = new Set<string>();
  const out: ExplicitCoordMatch[] = [];
  for (const item of kept) {
    const key = `${item.lat.toFixed(6)}|${item.lon.toFixed(6)}|${item.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      lat: item.lat,
      lon: item.lon,
      text: item.text,
      precision: item.precision,
      quote: item.quote,
      contextKind: item.contextKind,
      contextKeywords: item.contextKeywords,
    });
  }
  return out;
}

/* ────────────────────────── 보고서 → 레코드 ────────────────────────── */

/** 글 한 건에서 명시 좌표를 읽어 출처 정보를 붙인다. 좌표가 없으면 `[]` */
export function extractReportCoords(source: ReportCoordSource): ReportCoordRecord[] {
  // 제목과 본문을 줄바꿈으로 이어 붙인다 — 제목의 좌표와 본문의 좌표를 둘 다 읽되 문장이 섞이지 않게 한다
  const joined = [source.title, source.text].filter((part) => Boolean(part && part.trim())).join("\n");
  const matches = parseExplicitCoords(joined);
  if (matches.length === 0) return [];
  const whitelist = classifyCoordSource(source.url);
  const host = whitelist.domain || "";
  return matches.map((m) => ({
    id: `${source.id}:${m.lat.toFixed(5)}:${m.lon.toFixed(5)}`,
    lat: m.lat,
    lon: m.lon,
    coordText: m.text,
    precision: m.precision,
    quote: m.quote,
    contextKind: m.contextKind,
    contextKeywords: m.contextKeywords,
    title: source.title,
    source: source.source,
    ...(source.sourceKo ? { sourceKo: source.sourceKo } : {}),
    domain: host,
    whitelist,
    url: source.url,
    at: source.at,
    origin: source.origin,
  }));
}

/** 여러 글에서 명시 좌표 레코드를 모은다. 좌표가 없는 글은 아무것도 만들지 않는다 */
export function collectReportCoordRecords(sources: readonly ReportCoordSource[]): ReportCoordRecord[] {
  const out: ReportCoordRecord[] = [];
  for (const source of sources) out.push(...extractReportCoords(source));
  return out;
}

/* ────────────────────────── 핀 묶음·정렬 ────────────────────────── */

/** 같은 위치로 묶는 반경(km). 지구본에서 한 점으로 겹쳐 보이는 거리 */
export const REPORT_COORD_GROUP_RADIUS_KM = 1.2;

const TIER_RANK: Record<CoordSourceTier, number> = { official: 0, research: 1, press: 2, other: 3 };

function haversineKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const toRad = Math.PI / 180;
  const dLat = (bLat - aLat) * toRad;
  const dLon = (bLon - aLon) * toRad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * toRad) * Math.cos(bLat * toRad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(s)));
}

function recordPriority(a: ReportCoordRecord, b: ReportCoordRecord): number {
  const tier = TIER_RANK[a.whitelist.tier] - TIER_RANK[b.whitelist.tier];
  if (tier !== 0) return tier;
  if (a.whitelist.whitelisted !== b.whitelist.whitelisted) return a.whitelist.whitelisted ? -1 : 1;
  const ctxA = a.contextKind === "new-facility" ? 0 : 1;
  const ctxB = b.contextKind === "new-facility" ? 0 : 1;
  if (ctxA !== ctxB) return ctxA - ctxB;
  const precA = a.precision === "explicit-dms" ? 0 : 1;
  const precB = b.precision === "explicit-dms" ? 0 : 1;
  if (precA !== precB) return precA - precB;
  const atA = Number.isFinite(Date.parse(a.at)) ? Date.parse(a.at) : 0;
  const atB = Number.isFinite(Date.parse(b.at)) ? Date.parse(b.at) : 0;
  if (atA !== atB) return atB - atA;
  return a.id.localeCompare(b.id);
}

/**
 * 레코드를 핀으로 묶는다. 1.2km 안쪽의 보고는 겹치지 않게 한 핀으로 모으고,
 * 대표 보고(화이트리스트 → 도분초 → 최신 순)의 좌표·표기를 핀 자리로 쓴다.
 */
export function groupReportCoordPins(records: readonly ReportCoordRecord[]): ReportCoordPin[] {
  const sorted = [...records].sort(recordPriority);
  const pins: Array<ReportCoordPin & { _reports: ReportCoordRecord[] }> = [];
  for (const record of sorted) {
    const near = pins.find((p) => haversineKm(p.lat, p.lon, record.lat, record.lon) <= REPORT_COORD_GROUP_RADIUS_KM);
    if (near) {
      near._reports.push(record);
      continue;
    }
    pins.push({
      id: `pin:${record.id}`,
      lat: record.lat,
      lon: record.lon,
      coordText: record.coordText,
      precision: record.precision,
      contextKind: record.contextKind,
      contextKeywords: record.contextKeywords,
      reports: [],
      count: 0,
      _reports: [record],
    });
  }
  return pins
    .map(({ _reports, ...pin }) => {
      // 대표 보고가 바뀌지 않았어도 핀의 문맥 표기는 대표 보고 것을 따른다
      const rep = _reports[0]!;
      return {
        ...pin,
        contextKind: rep.contextKind,
        contextKeywords: rep.contextKeywords,
        reports: _reports,
        count: _reports.length,
      };
    })
    .sort(pinPriority);
}

/** 핀 목록 정렬 — 신규·건설·확장 기지/시설 문맥 핀을 먼저, 그다음 화이트리스트 등급·최신 순 */
function pinPriority(a: ReportCoordPin, b: ReportCoordPin): number {
  const ctxA = a.contextKind === "new-facility" ? 0 : 1;
  const ctxB = b.contextKind === "new-facility" ? 0 : 1;
  if (ctxA !== ctxB) return ctxA - ctxB;
  const repA = a.reports[0]!;
  const repB = b.reports[0]!;
  const tier = TIER_RANK[repA.whitelist.tier] - TIER_RANK[repB.whitelist.tier];
  if (tier !== 0) return tier;
  const atA = Number.isFinite(Date.parse(repA.at)) ? Date.parse(repA.at) : 0;
  const atB = Number.isFinite(Date.parse(repB.at)) ? Date.parse(repB.at) : 0;
  if (atA !== atB) return atB - atA;
  return a.id.localeCompare(b.id);
}

/* ────────────────────────── GeoJSON ────────────────────────── */

/** 지구본 레이어에 넘길 핀 FeatureCollection. 핀마다 properties.id로 원래 핀을 찾는다 */
export function buildReportCoordPinFeatureCollection(
  pins: readonly ReportCoordPin[],
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: pins.map((pin) => ({
      type: "Feature",
      id: pin.id,
      properties: {
        id: pin.id,
        coordText: pin.coordText,
        precision: pin.precision,
        count: pin.count,
        contextKind: pin.contextKind,
        tier: pin.reports[0]?.whitelist.tier ?? "other",
      },
      geometry: { type: "Point", coordinates: [pin.lon, pin.lat] },
    })),
  };
}
