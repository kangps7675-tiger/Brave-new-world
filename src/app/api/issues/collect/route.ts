import { desc, gte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { issueCollectRuns, issueMaterials, officialDocFeed } from "@/db/schema";
import { isApiStubMode } from "@/lib/apiStubMode";
import { authorizeCronRequest } from "@/lib/auth/cronAuth";
import { loadCorpus } from "@/lib/deepReport/corpus";
import { materialsFromOfficial, materialsFromResearch } from "@/lib/issues/collect";
import { ISSUE_CANDIDATES } from "@/lib/issues/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;

/** 이 안에 다시 부르면 건너뛴다(크론이 10분마다 부른다) */
const MIN_GAP_MS = 90 * 60_000;
/** 지난 실행과 겹쳐 읽는 폭 — 늦게 들어온 문서를 놓치지 않게 */
const OVERLAP_MS = 6 * 3_600_000;
/** D1 한 문장의 바인딩 수 한도(100) 안에서: 12칸 × 8줄 */
const INSERT_CHUNK = 8;

/**
 * POST /api/issues/collect — 장기 사안 자료 모으기(크론 전용).
 *
 * 공식 문서(D1 official_doc_feed)와 연구기관 최근 글(서버 메모리 30분 캐시)을 읽어 사안 표지에 걸리는 것만
 * issue_materials에 더한다. 이미 있는 글은 건너뛴다(추가만, 덮어쓰기 없음).
 * 첫 실행은 official_doc_feed 전체(최근 180일과 보관 조약)를 읽어 사안의 앞쪽 기록을 채운다.
 *
 * `?force=1`이면 90분 간격을 무시한다.
 */
export async function POST(request: Request) {
  if (!authorizeCronRequest(request, ["INGEST_CRON_SECRET"])) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (isApiStubMode()) return NextResponse.json({ ok: true, stub: true });

  const url = new URL(request.url);
  const force = url.searchParams.get("force") === "1";
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  let db;
  try {
    db = await getDb();
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "db unavailable" }, { status: 503 });
  }

  let lastAt: number | null = null;
  try {
    const last = await db.select().from(issueCollectRuns).orderBy(desc(issueCollectRuns.startedAt)).limit(1);
    const t = last[0] ? Date.parse(last[0].startedAt) : NaN;
    lastAt = Number.isFinite(t) ? t : null;
  } catch {
    return NextResponse.json({ ok: false, error: "issue tables missing (run drizzle/0052_issue_materials.sql)" }, { status: 503 });
  }
  if (!force && lastAt !== null && now - lastAt < MIN_GAP_MS) {
    return NextResponse.json({ ok: true, skipped: true, lastAt: new Date(lastAt).toISOString() });
  }

  const errors: string[] = [];

  let officialRows: Array<typeof officialDocFeed.$inferSelect> = [];
  try {
    const since = lastAt === null ? null : new Date(lastAt - OVERLAP_MS).toISOString();
    const query = db.select().from(officialDocFeed);
    officialRows = since ? await query.where(gte(officialDocFeed.ingestedAt, since)) : await query;
  } catch (error) {
    errors.push(`official: ${error instanceof Error ? error.message : String(error)}`);
  }

  let researchCount = 0;
  const materials = materialsFromOfficial(
    officialRows.map((row) => ({
      issuerId: row.issuerId,
      agency: row.agency,
      kind: row.kind,
      title: row.title,
      titleEn: row.titleEn,
      titleKo: row.titleKo,
      url: row.url,
      publishedAt: row.publishedAt,
      summary: row.summary,
      summaryEn: row.summaryEn,
      tags: row.tags,
    })),
    ISSUE_CANDIDATES,
    nowIso,
  );
  try {
    const corpus = await loadCorpus();
    researchCount = corpus.items.length;
    if (corpus.ok === 0) errors.push("research: no feed loaded");
    materials.push(...materialsFromResearch(corpus.items, ISSUE_CANDIDATES, nowIso));
  } catch (error) {
    errors.push(`research: ${error instanceof Error ? error.message : String(error)}`);
  }

  let inserted = 0;
  try {
    for (let i = 0; i < materials.length; i += INSERT_CHUNK) {
      const chunk = materials.slice(i, i + INSERT_CHUNK);
      const res = await db.insert(issueMaterials).values(chunk).onConflictDoNothing();
      const changes = (res as { meta?: { changes?: number } } | undefined)?.meta?.changes;
      inserted += typeof changes === "number" ? changes : 0;
    }
  } catch (error) {
    errors.push(`insert: ${error instanceof Error ? error.message : String(error)}`);
  }

  try {
    await db.insert(issueCollectRuns).values({
      startedAt: nowIso,
      officialSeen: officialRows.length,
      researchSeen: researchCount,
      inserted,
      error: errors.length > 0 ? errors.join(" | ").slice(0, 500) : null,
    });
  } catch {
    /* 기록 실패는 결과를 바꾸지 않는다 */
  }

  return NextResponse.json({
    ok: errors.length === 0,
    officialSeen: officialRows.length,
    researchSeen: researchCount,
    matched: materials.length,
    inserted,
    errors,
  });
}
