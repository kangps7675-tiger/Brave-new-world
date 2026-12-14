import type { AdsbAircraftRow, IngestEnv } from "./env";
import { getAdsbApiKey } from "./db";
import milHexPayload from "./data/bellingcat-mil-hexes.json";
import {
  ADSB_LOL_RADIUS_NM,
  ADSB_LOL_FREE_DAILY_REQUESTS,
  ADSB_CORE_HUBS,
  ADSB_WORLD_HUBS,
  adsbLolHubsPerTick,
  adsbLolPointUrl,
  mapPool,
  pickHubBatch,
  thinWorldwide,
} from "../../../src/lib/adsbWorld";
import { fetchOpenSkyWorldwideCivil } from "../../../src/lib/openSkyWorld";
import type { MilitaryAircraft } from "../../../src/data/geoTypes";
import type { OpenSkyCredentials } from "../../../src/lib/openSkyAuth";

const BELLINGCAT_MIL_HEX = new Set(
  (milHexPayload.hexes as string[]).map((h) => h.toLowerCase()),
);

// adsb.fi("personal" 전용) · airplanes.live(독점 라이선스 미확인) 는 제거됨.
// 사유는 milUrlCandidates 주석 참조 — 되돌리지 말 것.
const ADSB_LOL_MIL_URL = "https://api.adsb.lol/v2/mil";
const ADSBX_MIL_URL = "https://gateway.adsbexchange.com/api/aircraft/v2/mil";
const ADSBX_ALL_URL = "https://gateway.adsbexchange.com/api/aircraft/v2/all";

/** 키가 있을 때 도는 전체 거점 — 극지·대양까지 넓힌다 */
const CIV_HUBS = ADSB_WORLD_HUBS;
/** 무료 한도에서 도는 전 대륙 12거점 — 3곳씩 4틱이면 한 바퀴(40분) */
const CIV_CORE_HUBS = ADSB_CORE_HUBS;
/** OpenSky 전세계 스냅숏에서 D1에 남기는 최대 기체 수 — 쓰기량 보호 */
const OPENSKY_WORLD_MAX = 1500;

type RawAc = {
  hex?: string;
  flight?: string;
  r?: string;
  type?: string;
  t?: string;
  category?: string;
  lat?: number;
  lon?: number;
  rr_lat?: number;
  rr_lon?: number;
  lastPosition?: { lat?: number; lon?: number };
  alt_baro?: number | string | null;
  alt_geom?: number | null;
  gs?: number;
  track?: number;
  squawk?: string;
  emergency?: string;
  dbFlags?: number | string;
};

function numOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseAlt(value: unknown): number | null {
  if (typeof value === "string" && value.toLowerCase() === "ground") return 0;
  return numOrNull(value);
}

function pickCoord(raw: RawAc): { lat: number; lng: number } | null {
  const candidates: Array<[unknown, unknown]> = [
    [raw.lat, raw.lon],
    [raw.lastPosition?.lat, raw.lastPosition?.lon],
    [raw.rr_lat, raw.rr_lon],
  ];
  for (const [la, lo] of candidates) {
    const lat = Number(la);
    const lng = Number(lo);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  return null;
}

function isMilitary(raw: RawAc): boolean {
  if (raw.dbFlags != null && raw.dbFlags !== "") {
    const flags = Number(raw.dbFlags);
    if (Number.isFinite(flags) && (flags & 1) === 1) return true;
  }
  const hex = (raw.hex || "").toLowerCase();
  return Boolean(hex && BELLINGCAT_MIL_HEX.has(hex));
}

function authHeaders(apiKey: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "StraitDesk/1.0",
  };
  if (apiKey) {
    headers["x-api-key"] = apiKey;
    headers["api-auth"] = apiKey;
  }
  return headers;
}

async function readJsonMaybeGzip(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    const encoding = (response.headers.get("content-encoding") || "").toLowerCase();
    if (encoding.includes("gzip") && response.body) {
      const ds = new DecompressionStream("gzip");
      const text = await new Response(response.body.pipeThrough(ds)).text();
      return JSON.parse(text) as unknown;
    }
    const text = await response.text();
    return JSON.parse(text) as unknown;
  }
}

/** RapidAPI 보강 수집용 — 응답 한 덩어리를 민항·군용 행으로 (군용/민항 판정은 허브 경로와 같은 규칙) */
export function normalizeRapidPayload(payload: unknown, hubId: string, maxRows: number): AdsbAircraftRow[] {
  const out: AdsbAircraftRow[] = [];
  const list = extractList((payload ?? {}) as { ac?: RawAc[]; aircraft?: RawAc[] });
  for (const raw of list) {
    if (out.length >= maxRows) break;
    const row = normalizeAircraft(raw, "civ") ?? normalizeAircraft(raw, "mil");
    if (row) out.push({ ...row, hub: hubId });
  }
  return out;
}

function extractList(payload: { ac?: RawAc[]; aircraft?: RawAc[] }): RawAc[] {
  if (Array.isArray(payload.aircraft)) return payload.aircraft;
  if (Array.isArray(payload.ac)) return payload.ac;
  return [];
}

function normalizeAircraft(
  raw: RawAc,
  mode: "mil" | "civ",
): AdsbAircraftRow | null {
  const military = isMilitary(raw);
  if (mode === "mil") {
    if (raw.dbFlags != null && raw.dbFlags !== "" && !military) return null;
  } else if (military) {
    return null;
  }

  const hex = (raw.hex || "").toLowerCase();
  const coord = pickCoord(raw);
  if (!hex || !coord) return null;

  const aircraft = {
    id: `${mode}:${hex}`,
    hex,
    mode,
    callsign: raw.flight?.trim() || null,
    registration: raw.r?.trim() || null,
    lat: coord.lat,
    lng: coord.lng,
    altitude: parseAlt(raw.alt_baro),
    altitude_geom: parseAlt(raw.alt_geom),
    ground_speed: numOrNull(raw.gs),
    track: numOrNull(raw.track),
    type: raw.t || raw.type || null,
    category: raw.category || null,
    db_flags: numOrNull(raw.dbFlags),
    squawk: raw.squawk || null,
    emergency: raw.emergency && raw.emergency !== "none" ? raw.emergency : null,
    payload_json: JSON.stringify({
      id: hex,
      hex,
      callsign: raw.flight?.trim() || null,
      registration: raw.r?.trim() || null,
      lat: coord.lat,
      lng: coord.lng,
      altitude: parseAlt(raw.alt_baro),
      altitudeGeom: parseAlt(raw.alt_geom),
      groundSpeed: numOrNull(raw.gs),
      track: numOrNull(raw.track),
      type: raw.t || raw.type || null,
      category: raw.category || null,
      dbFlags: numOrNull(raw.dbFlags),
      squawk: raw.squawk || null,
      emergency: raw.emergency && raw.emergency !== "none" ? raw.emergency : null,
      timestamp: new Date().toISOString(),
    }),
    hub: null as string | null,
  };
  return aircraft;
}

/** OpenSky state vector(이미 MilitaryAircraft 로 파싱된 것) → D1 행 */
export function openSkyAircraftToRow(ac: MilitaryAircraft, hub = "opensky-world"): AdsbAircraftRow {
  return {
    id: `civ:${ac.hex.toLowerCase()}`,
    hex: ac.hex.toLowerCase(),
    mode: "civ",
    callsign: ac.callsign,
    registration: ac.registration,
    lat: ac.lat,
    lng: ac.lng,
    altitude: ac.altitude,
    altitude_geom: ac.altitudeGeom,
    ground_speed: ac.groundSpeed,
    track: ac.track,
    type: ac.type,
    category: ac.category,
    db_flags: ac.dbFlags,
    squawk: ac.squawk,
    emergency: ac.emergency,
    payload_json: JSON.stringify(ac),
    hub,
  };
}

function openSkyCredentials(env: IngestEnv): OpenSkyCredentials | null {
  const clientId = env.OPENSKY_CLIENT_ID?.trim();
  const clientSecret = env.OPENSKY_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/**
 * 전 세계 민항 — OpenSky 스냅숏 한 번.
 *
 * 예전에는 adsb.lol 허브(반경 1000NM)만으로 지구를 덮으려 했다. 그 반경이 250NM 로
 * 조여지면서 모든 허브가 403 이 됐고, 남는 민항은 RapidAPI 보강 3곳(호르무즈·홍해)뿐이라
 * 지구본에 중동만 떴다. 전 세계 층은 여기서 받는다.
 *
 * 자격증명이 없어도 부른다 — OpenSky 익명 조회는 열려 있고(4크레딧), 토큰 왕복이 없다.
 * OpenSky 크레딧(익명 400/일)을 지키려고 두 틱에 한 번(20분)만 부른다 — 민항 D1 신선도 55분 안이다.
 */
async function fetchCivFromOpenSky(
  env: IngestEnv,
  max: number,
  errors: string[],
): Promise<AdsbAircraftRow[]> {
  try {
    const result = await fetchOpenSkyWorldwideCivil({
      credentials: openSkyCredentials(env),
      max,
    });
    if (result.error) {
      errors.push(
        `opensky-world: ${result.error}${result.authenticated ? " (oauth)" : " (anonymous)"}`,
      );
      return [];
    }
    const rows: AdsbAircraftRow[] = [];
    for (const ac of result.aircraft) {
      // OpenSky 에는 dbFlags 가 없다 — 벨링캣 군용 hex 로만 걸러 낸다(민항 레이어 오염 방지)
      if (BELLINGCAT_MIL_HEX.has(ac.hex.toLowerCase())) continue;
      rows.push(openSkyAircraftToRow(ac));
    }
    return thinWorldwide(rows, { cellDeg: 6, perCell: 20, max });
  } catch (error) {
    errors.push(`opensky-world: ${error instanceof Error ? error.message : "fetch failed"}`);
    return [];
  }
}

/**
 * ADS-B 폴백 소스 정책 — **무료·유료 구분 없이 동일하다.**
 *
 * ⚠️ 예전에는 `COMMERCIAL_TIER_ENABLED` 로 갈라서, 무료 모드에서만
 *    adsb.fi 와 airplanes.live 를 폴백에 넣었다. 그 설계는 틀렸다:
 *
 *    · adsb.fi — "for **personal**, non-commercial use only."
 *      두 요건을 **모두** 충족해야 한다. 공개 웹서비스는 무료여도
 *      "personal" 이 아니므로, 무료 모드에서도 쓸 수 없다.
 *
 *    · airplanes.live — 독점 라이선스. 상업 조건이 확인되지 않았다.
 *      `sourceCatalog` 의 원칙("모르면 unknown, 확인 전까지 차단")을
 *      그대로 적용하면 무료 모드에서도 배제하는 게 맞다.
 *
 *    실무적으로도 Cloudflare Worker IP 는 adsb.fi 가 403 을 준다.
 *
 * 남는 것: adsb.lol(ODbL — 출처 표기만) · ADSBexchange(상업 티어 키).
 *
 * @see docs/copyright-audit-2026-08-01.md — Y-2
 */
function milUrlCandidates(apiKey: string | null): string[] {
  // 키가 있으면 상업 라이선스가 확실한 ADSBexchange 를 최우선
  const urls: string[] = [];
  if (apiKey) urls.push(ADSBX_MIL_URL);
  urls.push(ADSB_LOL_MIL_URL); // ODbL
  return urls;
}

async function fetchAdsbJson(
  url: string,
  apiKey: string | null,
): Promise<{ ok: boolean; status: number; payload?: unknown }> {
  // 429/503 은 워커 공유 egress IP 의 한도 때문에 자주 난다 — Retry-After 를 존중해 짧게 두 번 재시도.
  let res = await fetch(url, { headers: authHeaders(apiKey) });
  for (let attempt = 0; attempt < 2 && (res.status === 429 || res.status === 503); attempt += 1) {
    const retryAfter = Number(res.headers.get("retry-after"));
    const waitMs = Math.min(
      4000,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1200 * (attempt + 1),
    );
    await new Promise((r) => setTimeout(r, waitMs + Math.random() * 300));
    res = await fetch(url, { headers: authHeaders(apiKey) });
  }
  if (!res.ok) return { ok: false, status: res.status };
  try {
    const payload = await readJsonMaybeGzip(res);
    return { ok: true, status: res.status, payload };
  } catch {
    return { ok: false, status: res.status };
  }
}

async function fetchCivFromAdsbxAll(
  apiKey: string | null,
  civMax: number,
  errors: string[],
): Promise<AdsbAircraftRow[]> {
  if (!apiKey) return [];
  try {
    const result = await fetchAdsbJson(ADSBX_ALL_URL, apiKey);
    if (!result.ok) {
      if (result.status !== 401 && result.status !== 403) {
        errors.push(`civ-all: HTTP ${result.status}`);
      }
      return [];
    }
    const payload = result.payload as { ac?: RawAc[]; aircraft?: RawAc[] };
    const all: AdsbAircraftRow[] = [];
    for (const raw of extractList(payload)) {
      const row = normalizeAircraft(raw, "civ");
      if (row) all.push({ ...row, hub: "world" });
    }
    return thinWorldwide(all, { cellDeg: 8, perCell: 12, max: civMax });
  } catch (error) {
    errors.push(`civ-all: ${error instanceof Error ? error.message : "fetch failed"}`);
    return [];
  }
}

/**
 * adsb.lol 지역 원(반경 250NM — 서버 상한)으로 지정 해역 밀도를 올린다.
 *
 * 허브에는 한도가 있다: 키가 없으면 하루 500회(IP 공유)라 10분 크론에서 3곳 남짓.
 * 그래서 실행마다 허브를 돌려 가며 조금씩 받는다 — 앞에서만 자르면 매번 같은 대륙만 남는다.
 */
async function fetchCivFromHubs(
  hubs: readonly (typeof CIV_HUBS)[number][],
  civPerHub: number,
  civMax: number,
  adsbLolKey: string,
  errors: string[],
): Promise<AdsbAircraftRow[]> {
  if (hubs.length === 0) return [];
  const byId = new Map<string, AdsbAircraftRow>();
  let stop = false;

  await mapPool(hubs, 2, async (hub) => {
    if (stop) return;
    await new Promise((r) => setTimeout(r, 200 + Math.random() * 300));
    const url = adsbLolPointUrl(hub.lat, hub.lng, ADSB_LOL_RADIUS_NM);
    try {
      const result = await fetchAdsbJson(url, adsbLolKey || null);
      if (!result.ok) {
        if (result.status === 403) {
          // 반경·약관 거부는 모든 허브에 똑같이 걸린다 — 한 번만 남기고 이번 틱은 접는다
          if (!errors.some((e) => e.startsWith("adsb.lol: HTTP 403"))) {
            errors.push(
              `adsb.lol: HTTP 403 — 원 조회 거부 (반경 ${ADSB_LOL_RADIUS_NM}NM 상한·약관 확인)`,
            );
          }
          stop = true;
          return;
        }
        errors.push(`${hub.id}: HTTP ${result.status}`);
        if (result.status === 429) stop = true;
        return;
      }
      const payload = result.payload as { ac?: RawAc[]; aircraft?: RawAc[] };
      let n = 0;
      for (const raw of extractList(payload)) {
        const row = normalizeAircraft(raw, "civ");
        if (!row) continue;
        byId.set(row.id, { ...row, hub: hub.id });
        n += 1;
        if (n >= civPerHub) break;
      }
    } catch (error) {
      errors.push(`${hub.id}: ${error instanceof Error ? error.message : "fetch failed"}`);
    }
  });

  return thinWorldwide(Array.from(byId.values()), {
    cellDeg: 8,
    perCell: 20,
    max: civMax,
  });
}

export async function fetchAdsbAircraft(
  env: IngestEnv,
  options?: {
    milMax?: number;
    civMax?: number;
    civPerHub?: number;
    maxHubs?: number;
    /** 허브를 돌려 가는 기준 — 보통 `Date.now() / 크론간격` (10분 크론이면 144/일) */
    tickIndex?: number;
  },
): Promise<{ aircraft: AdsbAircraftRow[]; errors: string[] }> {
  const apiKey = getAdsbApiKey(env);
  const milMax = Math.min(2000, Math.max(50, options?.milMax ?? 1200));
  const civMax = Math.min(5000, Math.max(50, options?.civMax ?? 3000));
  const civPerHub = Math.min(80, Math.max(10, options?.civPerHub ?? 80));
  // adsb.lol 키(피더)가 있으면 허브 전체를 매번 돌 수 있고, 없으면 IP당 하루 500회뿐이다.
  // 무료일 때는 전 대륙 12거점만 3곳씩 돌려 한 바퀴를 40분에 맞춘다 — 32거점을 돌면
  // 한 바퀴 110분이라 D1 신선도 안에서 동아시아·호주·남미가 만료됐다.
  const adsbLolKey = (env.ADSB_LOL_API_KEY || "").trim();
  const rotationHubs = adsbLolKey ? CIV_HUBS : CIV_CORE_HUBS;
  const hubLimit = Math.min(
    rotationHubs.length,
    Math.max(1, options?.maxHubs ?? rotationHubs.length),
  );
  const errors: string[] = [];
  const byId = new Map<string, AdsbAircraftRow>();

  // Military — /v2/mil 은 전 세계. 앞부분만 자르면 등록국 한쪽으로 몰린다.
  const milUrls = milUrlCandidates(apiKey);
  for (let i = 0; i < milUrls.length; i += 1) {
    const url = milUrls[i]!;
    const isLast = i === milUrls.length - 1;
    try {
      const useKey = url === ADSBX_MIL_URL ? apiKey : null;
      const result = await fetchAdsbJson(url, useKey);
      if (!result.ok) {
        if (result.status === 401 || result.status === 403) {
          if (url === ADSBX_MIL_URL) errors.push(`adsbx: key rejected (HTTP ${result.status}) — falling back to adsb.lol`);
          else errors.push(`mil: adsb.lol HTTP ${result.status} — 군용 피드 거부`);
          continue;
        }
        errors.push(`mil: HTTP ${result.status}`);
        if (isLast) break;
        continue;
      }
      const payload = result.payload as { ac?: RawAc[]; aircraft?: RawAc[] };
      const all: AdsbAircraftRow[] = [];
      for (const raw of extractList(payload)) {
        const row = normalizeAircraft(raw, "mil");
        if (row) all.push(row);
      }
      for (const row of thinWorldwide(all, { cellDeg: 10, perCell: 40, max: milMax })) {
        byId.set(row.id, row);
      }
      if (all.length > 0 || isLast) break;
    } catch (error) {
      errors.push(`mil: ${error instanceof Error ? error.message : "fetch failed"}`);
      if (isLast) break;
    }
  }

  // 전 세계 민항 — OpenSky 한 번, 그다음 지정 해역 밀도(adsb.lol 250NM)
  // OpenSky 크레딧(익명 400/일)을 지키려고 두 틱에 한 번만 부른다 — 20분이면 민항 D1 신선도 55분 안이다.
  const tickIndex = Math.floor(options?.tickIndex ?? 0);
  const worldMax = Math.min(civMax, OPENSKY_WORLD_MAX);
  if (tickIndex % 2 === 0) {
    const openSkyRows = await fetchCivFromOpenSky(env, worldMax, errors);
    for (const row of openSkyRows) byId.set(row.id, row);
  }

  const adsbxAll = await fetchCivFromAdsbxAll(apiKey, civMax, errors);
  for (const row of adsbxAll) byId.set(row.id, row);

  const rawLolBudget = Number((env.ADSB_LOL_DAILY_REQUESTS || "").trim());
  const adsbLolDailyBudget =
    Number.isFinite(rawLolBudget) && rawLolBudget > 0
      ? Math.floor(rawLolBudget)
      : ADSB_LOL_FREE_DAILY_REQUESTS;
  const hubsPerTick = Math.min(
    hubLimit,
    Math.max(
      1,
      options?.maxHubs ??
        adsbLolHubsPerTick({ hasKey: Boolean(adsbLolKey), dailyBudget: adsbLolDailyBudget }),
    ),
  );
  const hubs = pickHubBatch(rotationHubs.slice(0, hubLimit), tickIndex, hubsPerTick);
  const civ = await fetchCivFromHubs(hubs, civPerHub, civMax, adsbLolKey, errors);
  for (const row of civ) byId.set(row.id, row);

  return { aircraft: Array.from(byId.values()), errors };
}
