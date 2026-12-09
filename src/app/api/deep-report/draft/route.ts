import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/auth/cronAuth";
import { NO_STORE_HEADERS } from "@/lib/httpCacheHeaders";
import { normalizeDeepCategories } from "@/lib/deepReportCategories";
import { classifyItem } from "@/lib/deepReport/classify";
import { clusterItems } from "@/lib/deepReport/cluster";
import type { FeedItem } from "@/lib/deepReport/feed";
import { loadFeedItems } from "@/lib/deepReport/load";
import { DEEP_REPORT_FEEDS } from "@/lib/deepReport/sources";
import { assembleReport, buildEvidence, buildWriterUser, evidenceOrgs, parseDraft, WRITER_SYSTEM, MIN_EVIDENCE_ORGS } from "@/lib/deepReport/writer";
import { getServerAnthropicApiKey } from "@/lib/llm/anthropicEnv";
import { callClaudeMessages } from "@/lib/llm/claudeMessages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * 심층 보고서 초안 — 사람이 검수하기 전의 초안을 만든다. 발송하지 않고 저장하지도 않는다.
 * 서버 키로 모델을 부르므로 크론 비밀값이 있어야 한다.
 *
 * POST /api/deep-report/draft  {"category":"battlefield","topic":"전선동향","days":14}
 *
 * 흐름: 연구기관 글 수집 → 분야 필터 → 서로 다른 기관 3곳 이상이 다룬 묶음 중 가장 큰 것 → 검증된 인용으로 근거 목록
 * → 모델이 [[e1]] 표지로 글을 씀 → 조립·사후 점검(실패하면 한 번 더) → 마크다운.
 * 어디서든 근거가 모자라면 억지로 쓰지 않고 이유를 돌려준다.
 */
export async function POST(request: Request) {
  if (!authorizeCronRequest(request, ["INGEST_CRON_SECRET"])) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  const apiKey = getServerAnthropicApiKey();
  if (!apiKey) return NextResponse.json({ ok: false, reason: "no_api_key" }, { status: 503, headers: NO_STORE_HEADERS });

  const body = (await request.json().catch(() => ({}))) as { category?: string; topic?: string; days?: number };
  const categories = normalizeDeepCategories(body.category ?? "");
  const days = Math.min(60, Math.max(1, Number(body.days) || 14));
  const topic = (body.topic ?? "").trim().slice(0, 80) || "지정학 심층 분석";

  const loaded = await Promise.allSettled(DEEP_REPORT_FEEDS.map((f) => loadFeedItems(f)));
  const all: FeedItem[] = loaded.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const since = Date.now() - days * 86_400_000;
  const pool = all
    .filter((i) => Date.parse(i.at) >= since)
    .filter((i) => categories.length === 0 || classifyItem(i).some((c) => categories.includes(c)));
  const clusters = clusterItems(pool, categories[0], MIN_EVIDENCE_ORGS).sort((a, b) => b.orgs - a.orgs || b.members.length - a.members.length);
  const cluster = clusters[0];
  if (!cluster) return NextResponse.json({ ok: false, reason: "no_cluster", pool: pool.length }, { headers: NO_STORE_HEADERS });

  const evidence = buildEvidence(cluster);
  if (evidenceOrgs(evidence) < MIN_EVIDENCE_ORGS) {
    return NextResponse.json({ ok: false, reason: "not_enough_verified_quotes", orgs: evidenceOrgs(evidence) }, { headers: NO_STORE_HEADERS });
  }

  let issues: string[] = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const feedback = attempt === 0 ? "" : `\n\n앞선 초안이 점검에서 거절됐다. 이유: ${issues.join("; ")}. 고쳐서 다시 쓴다.`;
    const res = await callClaudeMessages({ apiKey, system: WRITER_SYSTEM, user: buildWriterUser(topic, evidence) + feedback, maxTokens: 4000, timeoutMs: 120_000 });
    if (!res.ok) return NextResponse.json({ ok: false, reason: "model_failed", status: res.status }, { headers: NO_STORE_HEADERS });
    const draft = parseDraft(res.text);
    if (!draft) {
      issues = ["JSON 모양이 아님"];
      continue;
    }
    const assembled = assembleReport(draft, evidence);
    if (assembled.ok) {
      return NextResponse.json(
        { ok: true, markdown: assembled.markdown, anchor: cluster.anchor, orgs: cluster.orgs, evidence: evidence.length },
        { headers: NO_STORE_HEADERS },
      );
    }
    issues = assembled.issues;
  }
  return NextResponse.json({ ok: false, reason: "rejected_by_check", issues }, { headers: NO_STORE_HEADERS });
}
