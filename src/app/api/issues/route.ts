import { and, desc, eq, gte, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { issueCollectRuns, issueMaterials } from "@/db/schema";
import { isApiStubMode } from "@/lib/apiStubMode";
import { buildIssueLinks, buildIssueReport, type IssueSummaryRow } from "@/lib/issues/report";
import type { IssueMaterial, IssueMaterialKind } from "@/lib/issues/materials";
import { lineupWindow, monthlyLineup, type Lineup, type LineupCount } from "@/lib/issues/lineup";
import {
  FIXED_ISSUE_IDS,
  ISSUE_CANDIDATES,
  ROTATING_FALLBACK_IDS,
  ROTATING_SLOTS,
  issueById,
} from "@/lib/issues/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 새 갈래 후보 계산에 쓰는 기간(최근 30일 + 비교 180일, 여유 포함) */
const ANALYSIS_DAYS = 220;
const MAX_ANALYSIS_ROWS = 3000;

function toMaterial(row: typeof issueMaterials.$inferSelect): IssueMaterial {
  return { ...row, kind: (row.kind === "official" ? "official" : "research") as IssueMaterialKind };
}

/**
 * GET /api/issues — 후보 사안마다 쌓인 자료 수와 이번 달 목록(`lineup`: 고정 자리 + 지난달 연구기관 수로 고른 자리).
 * GET /api/issues?id=russia-ukraine&since=2026-12-01T00:00:00Z — 사안 하나의 보고서 재료:
 *   쌓인 자료 타임라인(최신 300건), 달별 건수, since 뒤 새로 모인 자료, 흐름 숫자, 새 갈래 후보.
 * 테이블이 아직 없으면 빈 값과 `missing: true`를 준다(「자료 없음」과 구분).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const since = url.searchParams.get("since") ?? "";

  if (isApiStubMode()) return NextResponse.json({ issues: [], lineup: null, stub: true });

  if (!id) {
    const fallbackLineup = (): Lineup =>
      monthlyLineup({
        now: Date.now(),
        candidates: ISSUE_CANDIDATES.map((c) => c.id),
        fixed: FIXED_ISSUE_IDS,
        rotating: ROTATING_SLOTS,
        fallback: ROTATING_FALLBACK_IDS,
        counts: [],
        firstCollectAt: null,
      });
    try {
      const db = await getDb();
      const win = lineupWindow(Date.now());
      const [rows, basisRows, firstRun] = await Promise.all([
        db
          .select({
            issueId: issueMaterials.issueId,
            total: sql<number>`count(*)`,
            newestPublishedAt: sql<string | null>`max(${issueMaterials.publishedAt})`,
            newestSeenAt: sql<string | null>`max(${issueMaterials.firstSeenAt})`,
            oldestPublishedAt: sql<string | null>`min(nullif(${issueMaterials.publishedAt}, ''))`,
          })
          .from(issueMaterials)
          .groupBy(issueMaterials.issueId),
        // 지난달 연구기관 글 — 이번 달 1일 전에 처음 본 것만 센다(목록이 달 중간에 흔들리지 않게)
        db
          .select({
            issueId: issueMaterials.issueId,
            sources: sql<number>`count(distinct ${issueMaterials.sourceId})`,
            items: sql<number>`count(*)`,
            orgs: sql<string | null>`group_concat(distinct ${issueMaterials.source})`,
          })
          .from(issueMaterials)
          .where(
            and(
              eq(issueMaterials.kind, "research"),
              gte(issueMaterials.publishedAt, win.basisStart),
              sql`${issueMaterials.publishedAt} < ${win.monthStart}`,
              sql`${issueMaterials.firstSeenAt} < ${win.monthStart}`,
            ),
          )
          .groupBy(issueMaterials.issueId),
        db.select({ at: sql<string | null>`min(${issueCollectRuns.startedAt})` }).from(issueCollectRuns),
      ]);
      const byId = new Map(rows.map((r) => [r.issueId, r]));
      const issues: IssueSummaryRow[] = ISSUE_CANDIDATES.map((issue) => {
        const r = byId.get(issue.id);
        return {
          id: issue.id,
          total: Number(r?.total ?? 0),
          newestPublishedAt: r?.newestPublishedAt ?? null,
          newestSeenAt: r?.newestSeenAt ?? null,
          oldestPublishedAt: r?.oldestPublishedAt ?? null,
        };
      });
      const counts: LineupCount[] = basisRows.map((r) => ({
        issueId: r.issueId,
        sources: Number(r.sources),
        items: Number(r.items),
        orgs: (r.orgs ?? "").split(",").filter(Boolean).sort(),
      }));
      const lineup = monthlyLineup({
        now: Date.now(),
        candidates: ISSUE_CANDIDATES.map((c) => c.id),
        fixed: FIXED_ISSUE_IDS,
        rotating: ROTATING_SLOTS,
        fallback: ROTATING_FALLBACK_IDS,
        counts,
        firstCollectAt: firstRun[0]?.at ?? null,
      });
      return NextResponse.json({ issues, lineup });
    } catch {
      return NextResponse.json({
        issues: ISSUE_CANDIDATES.map((issue) => ({ id: issue.id, total: 0 })),
        lineup: fallbackLineup(),
        missing: true,
      });
    }
  }

  const issue = issueById(id);
  if (!issue) return NextResponse.json({ error: "unknown issue" }, { status: 404 });

  try {
    const db = await getDb();
    const cutoff = new Date(Date.now() - ANALYSIS_DAYS * 86_400_000).toISOString();
    const linkCutoff = new Date(Date.now() - 90 * 86_400_000).toISOString();
    const [recentRows, months, oldRows, linkRows] = await Promise.all([
      db
        .select()
        .from(issueMaterials)
        .where(and(eq(issueMaterials.issueId, id), gte(issueMaterials.publishedAt, cutoff)))
        .orderBy(desc(issueMaterials.publishedAt))
        .limit(MAX_ANALYSIS_ROWS),
      db
        .select({ month: sql<string>`substr(${issueMaterials.publishedAt}, 1, 7)`, kind: issueMaterials.kind, count: sql<number>`count(*)` })
        .from(issueMaterials)
        .where(eq(issueMaterials.issueId, id))
        .groupBy(sql`substr(${issueMaterials.publishedAt}, 1, 7)`, issueMaterials.kind),
      // 220일보다 오래된 자료(조약 등 오래된 공식 문서)도 타임라인 끝에 이어 붙인다
      db
        .select()
        .from(issueMaterials)
        .where(and(eq(issueMaterials.issueId, id), sql`${issueMaterials.publishedAt} < ${cutoff}`))
        .orderBy(desc(issueMaterials.publishedAt))
        .limit(100),
      // 최근 90일 이 사안 자료와 같은 원문이 다른 사안에도 걸린 줄 — 「사안끼리 얽힘」
      db
        .select()
        .from(issueMaterials)
        .where(
          and(
            sql`${issueMaterials.issueId} <> ${id}`,
            sql`${issueMaterials.url} IN (SELECT url FROM issue_materials WHERE issue_id = ${id} AND published_at >= ${linkCutoff})`,
          ),
        )
        .limit(1000),
    ]);
    const report = buildIssueReport({
      issue,
      rows: [...recentRows, ...oldRows].map(toMaterial),
      months: months.map((m) => ({ month: m.month || "unknown", kind: m.kind, count: Number(m.count) })),
      since,
      now: Date.now(),
      links: buildIssueLinks(id, linkRows.map(toMaterial)),
    });
    return NextResponse.json(report);
  } catch {
    return NextResponse.json({ id, missing: true });
  }
}
