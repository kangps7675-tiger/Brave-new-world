import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { navareaFeatures } from "@/db/schema";
import { apiStubResponse } from "@/lib/apiStub";
import { buildLaunchHazardPrecursors } from "@/lib/globalMissileWatch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIMIT = 200;

/**
 * NAVAREA in-force 해상 경고 (JHOD / NGA TXT → cron 스냅샷 교체분).
 * D1 읽기 전용 — 서버가 상류 TXT를 매 요청마다 찌르지 않음.
 * 테이블 미마이그레이션 시 빈 FeatureCollection으로 폴백.
 *
 * Query: ?region=XI (optional)
 */
export async function GET(request: Request) {
  const stub = apiStubResponse("navarea", request);
  if (stub) return stub;

  try {
    const db = await getDb();
    const region = new URL(request.url).searchParams.get("region")?.trim().toUpperCase() || null;

    const rows = region
      ? await db
          .select()
          .from(navareaFeatures)
          .where(eq(navareaFeatures.region, region))
          .orderBy(desc(navareaFeatures.warningDate))
          .limit(LIMIT)
      : await db
          .select()
          .from(navareaFeatures)
          .orderBy(desc(navareaFeatures.warningDate))
          .limit(LIMIT);

    const features = rows.map((row) => {      let geometry: GeoJSON.Geometry;
      try {
        geometry = JSON.parse(row.geojson) as GeoJSON.Geometry;
      } catch {
        geometry = { type: "Point", coordinates: [row.lng ?? 0, row.lat ?? 0] };
      }
      return {
        type: "Feature" as const,
        geometry,
        properties: {
          id: row.id,
          region: row.region,
          source: row.source,
          date: row.warningDate,
          areaHint: row.areaHint ?? "",
          description: row.description,
          geometryType: row.geometryType,
          radiusNm: row.radiusNm,
          lat: row.lat,
          lng: row.lng,
        },
      };
    });

    // 지금 응답한 시각(fetchedAt)과 자료가 실제로 언제 것인지(dataAsOf)를 나눈다.
    // 수집이 밀리면 fetchedAt은 계속 최신이라 화면이 최신인 줄 알 수 있다.
    const dataAsOf = rows.reduce<string | null>((latest, row) => {
      const d = row.warningDate;
      if (!d) return latest;
      return !latest || d > latest ? d : latest;
    }, null);

    // 탄도미사일 · 발사체 낙하 · 재진입 · 우주발사 위험구역 — 글로벌 발사 사전 징후
    // geometry·source 를 함께 넘겨 레이어가 실제 도형과 발행 기관을 그대로 쓸 수 있게 한다.
    const launchHazards = buildLaunchHazardPrecursors({
      navareas: features.map((f) => ({
        id: f.properties.id,
        region: f.properties.region,
        areaHint: f.properties.areaHint,
        description: f.properties.description,
        date: f.properties.date,
        lat: f.properties.lat,
        lng: f.properties.lng,
        source: f.properties.source,
        geometry: f.geometry,
        geometryType: f.properties.geometryType,
        radiusNm: f.properties.radiusNm,
      })),
    });

    return NextResponse.json(
      {
        type: "FeatureCollection",
        features,
        launchHazards,
        fetchedAt: new Date().toISOString(),
        dataAsOf,
      },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
    );
  } catch {
    return NextResponse.json(
      {
        type: "FeatureCollection",
        features: [],
        launchHazards: [],
        fetchedAt: new Date().toISOString(),
      },
      { status: 200, headers: { "Cache-Control": "public, s-maxage=60" } },
    );
  }
}
