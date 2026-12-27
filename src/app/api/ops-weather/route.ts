/**
 * GET /api/ops-weather?lat=&lng= — 작전 기상 창(Operational Weather Window).
 *
 * 달 위상은 천문 계산(외부 API 0건), 기상은 Open-Meteo 무인증 무료 엔드포인트(예보 1회 + 해상 1회)만 부른다.
 * 유료 API·LLM 호출은 없다. 조회가 실패해도 달 위상은 그대로 돌려주고 기상은 unknown 으로 둔다.
 *
 * 응답은 좌표·시각이 같으면 누구에게나 같으므로 엣지에 300초 둔다(기상 ok·partial 일 때만).
 * 기상 미확인·오류 응답은 엣지에 두지 않는다(NO_STORE_HEADERS).
 */
import { NextResponse } from "next/server";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  OPEN_METEO_ATTRIBUTION,
  evaluateOpsWeatherWindow,
  fetchOpenMeteoWeather,
} from "@/lib/opsWeatherWindow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OK_CACHE_HEADERS = publicCacheHeaders({ sMaxAge: 300, swr: 600 });
const NOTICE =
  "관측·예보 기상값과 달 위상으로 계산한 필터다. 확률 예측이 아니며 적중률은 검증하지 않았다.";
const SOURCE = {
  weather: "open-meteo",
  moon: "astronomical-calculation",
  paidApiCalls: 0,
  llmCalls: 0,
} as const;

function parseCoordinate(raw: string | null, min: number, max: number): number | null {
  if (raw == null || raw.trim() === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) return null;
  return value;
}

/** Open-Meteo 격자에 맞춰 소수 둘째 자리(약 1 km)로 반올림한다. 응답의 requested 에 원래 값을 남긴다. */
function round2(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const rawLat = searchParams.get("lat");
  const rawLng = searchParams.get("lng");
  const lat = parseCoordinate(rawLat, -90, 90);
  const lng = parseCoordinate(rawLng, -180, 180);

  if (lat == null || lng == null) {
    const missing =
      rawLat == null || rawLat.trim() === "" || rawLng == null || rawLng.trim() === "";
    return NextResponse.json(
      {
        ok: false,
        error: missing ? "missing_coordinates" : "invalid_coordinates",
        message: missing
          ? "lat·lng 쿼리가 필요하다."
          : "lat 은 -90~90, lng 은 -180~180 범위의 숫자여야 한다.",
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const queryLat = round2(lat);
  const queryLng = round2(lng);
  const nowMs = Date.now();
  const generatedAt = new Date(nowMs).toISOString();

  const fetched = await fetchOpenMeteoWeather(queryLat, queryLng);
  const evaluated = evaluateOpsWeatherWindow({
    lat: queryLat,
    lng: queryLng,
    at: nowMs,
    weather: fetched.weather,
    weatherError: fetched.errors.length > 0 ? fetched.errors.join("; ") : null,
  });

  const hasWeather = evaluated.weather.status !== "unavailable";
  return NextResponse.json(
    {
      ok: true,
      generatedAt,
      requested: { lat, lng },
      ...evaluated,
      source: SOURCE,
      notice: NOTICE,
      attribution: OPEN_METEO_ATTRIBUTION,
    },
    {
      status: 200,
      headers: hasWeather ? OK_CACHE_HEADERS : NO_STORE_HEADERS,
    },
  );
}
