import { desc, gte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { officialDocFeed } from "@/db/schema";
import { rejectCrossSiteApiRequest } from "@/lib/apiOriginGuard";
import { authorizeCronRequest, unauthorizedResponse } from "@/lib/auth/cronAuth";
import { NO_STORE_HEADERS } from "@/lib/httpCacheHeaders";
import {
  scanOfficialDocsForNavalOverrides,
  type NavalDocSkipReason,
  type NavalOfficialDocRow,
} from "@/lib/navalPositions/officialDocScan";
import { applyNavalPositionDrafts } from "@/lib/navalPositions/store";
import {
  validateNavalPositionOverride,
  type NavalPositionOverrideDraft,
  type NavalPositionRejectReason,
} from "@/lib/navalPositions/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

const DEFAULT_LOOKBACK_DAYS = 14;
const MAX_LOOKBACK_DAYS = 30;
const MAX_DOCS_SCANNED = 300;
const MAX_SKIPPED_IN_RESPONSE = 80;

function parseLookbackDays(raw: string | null): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_LOOKBACK_DAYS;
  return Math.min(MAX_LOOKBACK_DAYS, Math.max(1, Math.floor(n)));
}

/**
 * 주요국 항모·키로프급 기함 위치 — 공식 문서 피드 결정론 스캔 (내부 전용).
 *
 * D1 `official_doc_feed`의 최근 N일 문서(기본 14일, 최대 30일 · 300건)만 읽어,
 * `officialDocScan`의 엄격 규칙(함명 정확 일치 · 좌표 사전 · 상태 낱말 · 날짜 · URL 등급)을
 * 통과한 후보만 `naval_position_overrides`에 upsert한다. 애매한 문서는 스킵 사유만 남긴다.
 * LLM 0원 · 외부 호출 0 — 워커 cron(`NAVAL_POSITIONS_WARM_URL`)이 주기적으로 부른다.
 */
export async function POST(request: Request) {
  const crossSite = rejectCrossSiteApiRequest(request);
  if (crossSite) return crossSite;

  if (!authorizeCronRequest(request, ["INGEST_CRON_SECRET"])) {
    return unauthorizedResponse();
  }

  const startedAt = new Date().toISOString();
  const days = parseLookbackDays(new URL(request.url).searchParams.get("days"));
  const floorDay = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

  let docs: NavalOfficialDocRow[];
  try {
    const db = await getDb();
    const rows = await db
      .select({
        id: officialDocFeed.id,
        url: officialDocFeed.url,
        title: officialDocFeed.title,
        summary: officialDocFeed.summary,
        titleEn: officialDocFeed.titleEn,
        summaryEn: officialDocFeed.summaryEn,
        publishedAt: officialDocFeed.publishedAt,
      })
      .from(officialDocFeed)
      .where(gte(officialDocFeed.publishedAt, floorDay))
      .orderBy(desc(officialDocFeed.publishedAt))
      .limit(MAX_DOCS_SCANNED);
    docs = rows as NavalOfficialDocRow[];
  } catch {
    return NextResponse.json(
      {
        ok: false,
        dbUnavailable: true,
        error: "d1_unavailable",
        scanned: 0,
        candidates: 0,
        applied: [],
        rejected: [],
        skipped: [],
        startedAt,
        finishedAt: new Date().toISOString(),
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const now = Date.now();
  const scan = scanOfficialDocsForNavalOverrides(docs, now);

  const drafts: NavalPositionOverrideDraft[] = [];
  const rejected: Array<{ shipId: string; reasons: NavalPositionRejectReason[] }> = [];
  for (const candidate of scan.candidates) {
    const checked = validateNavalPositionOverride(candidate.draft, now);
    if (checked.ok) drafts.push(checked.value);
    else rejected.push({ shipId: checked.shipId, reasons: checked.reasons });
  }

  const appliedResult = await applyNavalPositionDrafts(drafts);
  if (appliedResult.dbUnavailable) {
    return NextResponse.json(
      {
        ok: false,
        dbUnavailable: true,
        error: "d1_unavailable",
        scanned: docs.length,
        candidates: scan.candidates.length,
        applied: [],
        rejected,
        skipped: scan.skipped.slice(0, MAX_SKIPPED_IN_RESPONSE),
        skippedTotal: scan.skipped.length,
        startedAt,
        finishedAt: new Date().toISOString(),
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const skipSummary: Partial<Record<NavalDocSkipReason, number>> = {};
  for (const item of scan.skipped) {
    skipSummary[item.reason] = (skipSummary[item.reason] ?? 0) + 1;
  }

  const ok = appliedResult.storageErrors === 0;
  return NextResponse.json(
    {
      ok,
      lookbackDays: days,
      floorDay,
      scanned: docs.length,
      candidates: scan.candidates.length,
      applied: appliedResult.applied,
      rejected: [...rejected, ...appliedResult.rejected],
      skipped: scan.skipped.slice(0, MAX_SKIPPED_IN_RESPONSE),
      skippedTotal: scan.skipped.length,
      skipSummary,
      startedAt,
      finishedAt: new Date().toISOString(),
    },
    { status: ok ? 200 : 500, headers: NO_STORE_HEADERS },
  );
}
