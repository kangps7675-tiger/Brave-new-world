import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { buildPhysicalCorroboration } from "@/lib/physicalCorroboration";
import { collectPhysicalFeeds } from "@/lib/physicalCorroboration/collect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 사건 하나의 물리적 교차 근거.
 *
 * GET /api/physical-corroboration?lat=&lng=&at=
 *  - `at`은 epoch ms나 ISO 문자열. 없으면 지금으로 본다.
 *  - 응답은 센서별 상태(`observed`·`clear`·`unavailable`)와 맞은 신호 목록이다.
 *  - 센서가 비면 빈 배열로 성공을 꾸미지 않고 `unavailable`로 남긴다.
 *  - 위성 카드는 NASA GIBS 사건일 한 장이다(좌표·시각이 맞을 때만).
 */

const CACHE = { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" };
const NO_STORE = { "Cache-Control": "no-store" };

function num(value: string | null): number | null {
  if (value == null || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function eventMs(raw: string | null): number | null {
  if (raw == null || raw.trim() === "") return null;
  const asNumber = Number(raw);
  if (Number.isFinite(asNumber) && asNumber > 0) return asNumber;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.physicalCorroboration);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const lat = num(searchParams.get("lat"));
  const lng = num(searchParams.get("lng"));
  const at = eventMs(searchParams.get("at")) ?? Date.now();

  if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json(
      { ok: false, reason: "invalid-coordinates" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const feeds = await collectPhysicalFeeds({ lat, lng, at });
    const result = buildPhysicalCorroboration({ lat, lng, at }, feeds);
    return NextResponse.json(result, { headers: CACHE });
  } catch {
    // 수집이 통째로 실패해도 화면은 "못 받음"을 그려야 한다. 5xx 대신 200 + 사유.
    return NextResponse.json(
      { ok: false, reason: "sensor-unavailable" },
      { status: 200, headers: NO_STORE },
    );
  }
}
