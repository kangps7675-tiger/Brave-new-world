/**
 * 에너지 시설 지진·열점 이상 레이어 — USGS 실시간 지진 피드와 NASA FIRMS 공개 열점 자료를
 * 5분 캐시로 중계한다.
 *
 * 상류 둘 다 키가 필요 없다. 판정은 `src/lib/energyAnomaly.ts`가 한다.
 *  - USGS 피드를 못 받거나 응답 모양이 다르면 `ok: false` + 빈 목록(no-store)이다.
 *  - FIRMS는 보조다. 못 받으면 지진만 보고 `thermalAvailable: false`로 알린다.
 *  - 어느 쪽이 실패해도 가짜 경보를 만들지 않는다.
 */
import { NextResponse } from "next/server";
import { cachedFetchJson } from "@/lib/apiCache";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  ENERGY_ANOMALY_SOURCE,
  FIRMS_GLOBAL_24H_URL,
  USGS_M25_DAY_URL,
  USGS_M45_DAY_URL,
  buildMajorQuakes,
  detectEnergyAnomalies,
  parseFirmsCsv,
  parseUsgsFeed,
  selectShallowQuakes,
  type EnergyAnomaly,
  type MajorQuake,
  type UsgsQuake,
} from "@/lib/energyAnomaly";
import { attachEnergyAnomalyBaselines } from "@/lib/signalBaselineStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 5분 — USGS 피드는 1분마다 갱신되고 FIRMS 하루 자료는 시간 단위로 바뀐다. */
const CACHE_TTL_MS = 5 * 60_000;
const CACHE_KEY = "layers:energy-anomalies";
const LAYER_CACHE_HEADERS = publicCacheHeaders({ sMaxAge: 300, swr: 600 });
const USGS_TIMEOUT_MS = 8_000;
const FIRMS_TIMEOUT_MS = 15_000;
const USER_AGENT = "CrossCheckGlobe/1.0 energy-anomaly layer (USGS + NASA FIRMS)";

type Snapshot = {
  earthquakesCount: number;
  anomalies: EnergyAnomaly[];
  majorQuakes: MajorQuake[];
  /** 0~5km 천층 지진 후보 — 물리 신호 속보(USGS)가 쓴다 */
  shallowQuakes: UsgsQuake[];
  /** USGS 2.5 천층 피드를 받았는가 — false면 빈 배열은 「0건」이 아니라 「미확인」 */
  shallowAvailable: boolean;
  thermalAvailable: boolean;
};

async function fetchUsgs(): Promise<unknown> {
  const res = await fetch(USGS_M45_DAY_URL, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(USGS_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`usgs_http_${res.status}`);
  return res.json();
}

/** FIRMS는 실패해도 전체를 실패로 보지 않는다. 못 받으면 null. */
async function fetchFirmsCsv(): Promise<string | null> {
  try {
    const res = await fetch(FIRMS_GLOBAL_24H_URL, {
      headers: { Accept: "text/csv", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(FIRMS_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text || !text.toLowerCase().includes("latitude")) return null;
    return text;
  } catch {
    return null;
  }
}

async function fetchUsgsM25(): Promise<unknown | null> {
  try {
    const res = await fetch(USGS_M25_DAY_URL, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(USGS_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

async function loadSnapshot(): Promise<Snapshot> {
  const [usgsJson, firmsCsv, usgsM25Json] = await Promise.all([
    fetchUsgs(),
    fetchFirmsCsv(),
    fetchUsgsM25(),
  ]);
  const quakes = parseUsgsFeed(usgsJson);
  if (quakes === null) throw new Error("usgs_invalid_payload");
  const fires = firmsCsv ? parseFirmsCsv(firmsCsv) : [];
  const shallowSource = usgsM25Json ? parseUsgsFeed(usgsM25Json) : null;
  // 평시 대비 배수 — 열점 경보에는 그 시설의 D1 일별 최대 FRP 표본을 붙인다.
  // 창은 30일(「발표 vs 물리」 30일 기준선과 같은 창). D1을 못 읽으면 baseline:null 로 두고 숫자를 지어내지 않는다.
  const anomalies = await attachEnergyAnomalyBaselines(detectEnergyAnomalies({ quakes, fires }), {
    windowDays: 30,
  });
  return {
    earthquakesCount: quakes.length,
    anomalies,
    majorQuakes: buildMajorQuakes(quakes),
    shallowQuakes: shallowSource ? selectShallowQuakes(shallowSource) : [],
    shallowAvailable: shallowSource !== null,
    thermalAvailable: firmsCsv !== null,
  };
}

export async function GET() {
  try {
    const { data, fetchedAt } = await cachedFetchJson(CACHE_KEY, CACHE_TTL_MS, loadSnapshot);
    return NextResponse.json(
      {
        ok: true,
        // 캐시 히트여도 요청 시각이 아니라 실제로 스냅샷을 받아 둔 시각을 내려준다
        receivedAt: fetchedAt,
        source: ENERGY_ANOMALY_SOURCE,
        earthquakesCount: data.earthquakesCount,
        anomalies: data.anomalies,
        majorQuakes: data.majorQuakes,
        shallowQuakes: data.shallowQuakes,
        shallowAvailable: data.shallowAvailable,
        thermalAvailable: data.thermalAvailable,
      },
      { headers: LAYER_CACHE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        receivedAt: new Date().toISOString(),
        source: ENERGY_ANOMALY_SOURCE,
        earthquakesCount: 0,
        anomalies: [] as EnergyAnomaly[],
        majorQuakes: [] as MajorQuake[],
        shallowQuakes: [] as UsgsQuake[],
        shallowAvailable: false,
        thermalAvailable: false,
      },
      { headers: NO_STORE_HEADERS },
    );
  }
}
