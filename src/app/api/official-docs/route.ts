import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { officialDocFeed, officialDocPoll } from "@/db/schema";
import { isApiStubMode } from "@/lib/apiStubMode";
import { isValidIssuerId } from "@/data/officialDocs";
import { buildFeedStatus } from "@/lib/officialDocs/health";
import { fileDisplayAllowed, isRenderedFileType } from "@/lib/officialDocs/capture";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 조회 창의 위쪽 한계 — 10년. 조약·협정·근거법령은 몇 년 전에 서 있는 규범이라 오늘 사건의 배경으로 쓰인다 */
export const MAX_DOC_DAYS = 3650;
/** 한 응답의 최대 행 수. 조약처럼 드문 갈래를 오래 훑을 때 늘려 부를 수 있다 */
export const MAX_DOC_ROWS = 400;
const DEFAULT_DOC_ROWS = 150;
/** 갈래(kind) 이름 — `gazette`는 관보 원문을 가리키는 우리 쪽 이름(법령 문서) */
const DOC_KINDS = new Set([
  "factsheet", "joint-statement", "readout", "statement", "press-release", "remarks", "treaty", "gazette",
]);

/** URL 파라미터에서 갈래 목록을 읽는다 — 모르는 이름은 버리고, 비면 null(전체) */
function kindsParam(raw: string | null): string[] | null {
  if (!raw) return null;
  const kinds = raw
    .split(",")
    .map((k) => k.trim().toLowerCase())
    .filter((k) => DOC_KINDS.has(k));
  return kinds.length > 0 ? Array.from(new Set(kinds)) : null;
}

/**
 * GET /api/official-docs?issuer=us&days=30&kinds=treaty,joint-statement&limit=200
 * 각국 정부·기구가 새로 낸 성명·공동성명·팩트시트·회담 요약 목록(제목·링크·요약). cron 적재분(D1)을 읽기만 한다.
 * 원문 전체가 아니라 링크 목록이다. 테이블 미마이그레이션 시 빈 배열로 폴백.
 *
 * `days`는 최대 10년(3650일)까지 — 오래된 조약·관보를 오늘 사건의 배경으로 찾을 때 쓴다.
 * `kinds`로 갈래를 좁히면 10년 창에서도 드문 문서(조약 등)가 최근 문서 더미에 밀리지 않는다.
 */
/** 내부 칸(R2 키·시도 횟수)은 빼고, 원본 파일을 열 수 있는지(우리 서버에서 직접 보여 줘도 되는 나라인지)만 알려 준다 */
function publicDoc(row: Record<string, unknown>): Record<string, unknown> {
  const { fileKey, fileTries, archiveTries, fileType, ...rest } = row;
  void fileTries;
  void archiveTries;
  return {
    ...rest,
    fileAvailable: Boolean(fileKey) && fileDisplayAllowed(String(row.issuerId ?? "")),
    /** 기관이 올린 파일이 아니라 우리가 웹페이지를 PDF로 찍은 사본 */
    fileRendered: isRenderedFileType(fileType),
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const issuerRaw = url.searchParams.get("issuer");
  const issuer = issuerRaw && isValidIssuerId(issuerRaw) ? issuerRaw : null;
  const days = Math.min(MAX_DOC_DAYS, Math.max(1, Number(url.searchParams.get("days")) || 30));
  const kinds = kindsParam(url.searchParams.get("kinds"));
  const maxRows = Math.min(MAX_DOC_ROWS, Math.max(1, Number(url.searchParams.get("limit")) || DEFAULT_DOC_ROWS));
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

  if (isApiStubMode()) return NextResponse.json({ docs: [], stub: true });

  // ?status=1 — 피드별 마지막 수집 결과(어느 사이트가 막혔는지). 접속 확인을 PC 없이 하려는 용도.
  if (url.searchParams.get("status")) {
    try {
      const db = await getDb();
      const polls = await db.select().from(officialDocPoll).orderBy(desc(officialDocPoll.checkedAt));
      const stored = await db
        .select({ feed: officialDocFeed.feed, count: sql<number>`count(*)`, newestPublishedAt: sql<string | null>`max(${officialDocFeed.publishedAt})` })
        .from(officialDocFeed)
        .groupBy(officialDocFeed.feed);
      // 수집 성공 여부만이 아니라, 실제로 문서가 쌓이는지까지 겹쳐 본다(조용히 0건이 된 소스를 가려내려고)
      const health = buildFeedStatus(polls, stored);
      return NextResponse.json(
        {
          feeds: health.feeds,
          ok: polls.filter((f) => f.ok === 1).length,
          failed: polls.filter((f) => f.ok !== 1).length,
          counts: health.counts,
          needsAttention: health.needsAttention.map((f) => ({ feed: f.feed, health: f.health, reason: f.reason, error: f.error })),
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch {
      return NextResponse.json({ feeds: [], ok: 0, failed: 0, counts: {}, needsAttention: [] });
    }
  }

  try {
    const db = await getDb();
    const filters = [gte(officialDocFeed.publishedAt, since)];
    if (issuer) filters.push(eq(officialDocFeed.issuerId, issuer));
    if (kinds) filters.push(inArray(officialDocFeed.kind, kinds));
    const where = and(...filters);
    let rows: Array<Record<string, unknown>>;
    try {
      rows = await db.select().from(officialDocFeed).where(where).orderBy(desc(officialDocFeed.publishedAt)).limit(maxRows);
    } catch (e) {
      console.error("[official-docs] 전체 칸 조회 실패, 옛 칸으로 재시도:", e instanceof Error ? e.message : e);
      // 0044(번역 칸) 마이그레이션 전이면 옛 칸만 읽는다 — 번역이 없어도 문서 목록은 계속 나와야 한다
      rows = await db
        .select({
          id: officialDocFeed.id, issuerId: officialDocFeed.issuerId, kind: officialDocFeed.kind, weight: officialDocFeed.weight,
          title: officialDocFeed.title, url: officialDocFeed.url, publishedAt: officialDocFeed.publishedAt, summary: officialDocFeed.summary,
          tags: officialDocFeed.tags, feed: officialDocFeed.feed, agency: officialDocFeed.agency, ingestedAt: officialDocFeed.ingestedAt,
        })
        .from(officialDocFeed)
        .where(where)
        .orderBy(desc(officialDocFeed.publishedAt))
        .limit(maxRows);
    }
    return NextResponse.json(
      { docs: rows.map(publicDoc), fetchedAt: new Date().toISOString() },
      { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800" } },
    );
  } catch (e) {
    // 빈 목록으로 숨기되 원인은 남긴다(런타임 로그). ?debug=1이면 응답에도 에러 문구를 싣는다.
    const message = e instanceof Error ? e.message : String(e);
    console.error("[official-docs] 조회 실패:", message);
    return NextResponse.json(
      { docs: [], fetchedAt: new Date().toISOString(), ...(url.searchParams.get("debug") ? { error: message } : {}) },
      { status: 200, headers: { "Cache-Control": "public, s-maxage=60" } },
    );
  }
}
