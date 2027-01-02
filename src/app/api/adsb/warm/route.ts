import { authorizeCronRequest } from "@/lib/auth/cronAuth";
import { NextResponse } from "next/server";
import { fetchAdsbCivilianHubs, fetchAdsbMilitary } from "@/lib/adsbWarmFetch";
import { reservePaidApiCall } from "@/lib/paidApiGuard";
import { writeAdsbToD1 } from "@/lib/d1MaritimeAir";
import { openSkyCredentialsFromEnv } from "@/lib/openSkyAuth";
import { fetchOpenSkyWorldwideCivil } from "@/lib/openSkyWorld";
import type { MilitaryAircraft } from "@/data/geoTypes";
import { isBellingcatMilitaryHex } from "@/data/bellingcatMilitaryDb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** OpenSky 전세계 스냅숏에서 D1에 남기는 최대 기체 수 — 쓰기량 보호 */
const OPENSKY_WORLD_MAX = 1500;
/** 10분 크론 기준 하루 실행 횟수 (허브 회전·호출 예산 계산에 쓴다) */
const WARM_TICKS_PER_DAY = 144;

function authorize(request: Request): boolean {
  return authorizeCronRequest(request, ["INGEST_CRON_SECRET", "NEWS_WARM_SECRET"]);
}

/**
 * 전세계 민항 — OpenSky 스냅숏 한 번으로 지구 전체를 D1에 채운다.
 *
 * adsb.lol 허브만으로는 전 세계를 못 덮는다(반경 250NM 상한 + 하루 500회).
 * OpenSky 자격증명은 이 앱(Vercel)에 이미 있고, 워커 크론이 이 라우트를 부르면
 * 워커에 비밀을 따로 넣지 않아도 전세계 층이 들어온다.
 */
async function writeOpenSkyWorldwide(max: number): Promise<{
  written: number;
  states: number;
  fetched: number;
  error: string | null;
}> {
  const credentials = openSkyCredentialsFromEnv();
  if (!credentials) {
    return { written: 0, states: 0, fetched: 0, error: "no-credentials" };
  }
  const guard = await reservePaidApiCall("opensky");
  if (!guard.allowed) {
    return { written: 0, states: 0, fetched: 0, error: "capped" };
  }
  const result = await fetchOpenSkyWorldwideCivil({ credentials, max });
  if (result.error) {
    return { written: 0, states: result.states, fetched: 0, error: result.error };
  }
  const rows: MilitaryAircraft[] = result.aircraft.filter(
    (ac) => !isBellingcatMilitaryHex(ac.hex),
  );
  if (rows.length === 0) {
    return { written: 0, states: result.states, fetched: 0, error: "empty" };
  }
  const written = await writeAdsbToD1(rows, "civ", "opensky-world");
  return { written, states: result.states, fetched: rows.length, error: null };
}

/**
 * Cron 워밍: ADS-B mil(전 세계 피드) + civ(OpenSky 전세계 + adsb.lol 해역 허브) → D1.
 * POST /api/adsb/warm
 */
export async function POST(request: Request) {
  if (!authorize(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const milMax = Math.min(10_000, Math.max(50, Number(searchParams.get("milMax") || 10_000)));
  const civPerHub = Math.min(120, Math.max(20, Number(searchParams.get("civPerHub") || 80)));
  const skipCiv = searchParams.get("skipCiv") === "1";

  const mil = await fetchAdsbMilitary(milMax);
  const milWritten = await writeAdsbToD1(mil.aircraft, "mil");

  let civWritten = 0;
  let civFetched = 0;
  let hubsOk = 0;
  let civCapped = false;
  let civErrors: string[] = [];
  let world: Awaited<ReturnType<typeof writeOpenSkyWorldwide>> | null = null;
  if (!skipCiv) {
    world = await writeOpenSkyWorldwide(OPENSKY_WORLD_MAX);

    // 해역 허브(250NM)는 한도가 있어 돌려 가며 부른다 — 키가 없으면 하루 500회.
    const hasKey = Boolean(process.env.ADSB_LOL_API_KEY?.trim());
    const maxHubs = hasKey ? undefined : Math.max(1, Math.floor(500 / WARM_TICKS_PER_DAY));
    const civ = await fetchAdsbCivilianHubs({
      maxPerHub: civPerHub,
      maxTotal: 1200,
      maxHubs,
      tickIndex: Math.floor(Date.now() / (10 * 60_000)),
    });
    civFetched = civ.aircraft.length;
    hubsOk = civ.hubsOk;
    civCapped = Boolean(civ.capped);
    civErrors = civ.errors;
    civWritten = await writeAdsbToD1(civ.aircraft, "civ", "adsb-world-hubs");
  }

  return NextResponse.json({
    ok: milWritten > 0 || civWritten > 0 || (world?.written ?? 0) > 0,
    mil: {
      written: milWritten,
      fetched: mil.aircraft.length,
      provider: mil.provider,
      error: mil.error,
      ...(mil.capped ? { capped: true } : {}),
    },
    world: world
      ? { written: world.written, fetched: world.fetched, states: world.states, error: world.error }
      : null,
    civ: {
      written: civWritten,
      fetched: civFetched,
      hubsOk,
      capped: civCapped,
      errors: civErrors,
    },
    receivedAt: new Date().toISOString(),
  });
}
