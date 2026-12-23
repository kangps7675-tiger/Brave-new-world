import { and, desc, eq, gte } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { issueMaterials, issueSummaries } from "@/db/schema";
import { RATE_PRESETS, checkIpRateLimit, rateLimitJsonResponse } from "@/lib/apiRateLimit";
import { guardAiRoute } from "@/lib/auth/sessionGuard";
import { isApiStubMode } from "@/lib/apiStubMode";
import { getAnthropicLightModel, getServerAnthropicApiKey, isLlmIssueSummaryEnabled } from "@/lib/llm/anthropicEnv";
import { callClaudeMessages } from "@/lib/llm/claudeMessages";
import type { IssueMaterial } from "@/lib/issues/materials";
import { issueById } from "@/lib/issues/registry";
import {
  MIN_SUMMARY_SOURCES,
  SUMMARY_WINDOW_DAYS,
  buildIssueSummarySystem,
  buildIssueSummaryUser,
  isCurrentSummaryBasisKey,
  isVerifiedSummarySource,
  parseIssueSummary,
  summaryBasisKey,
  summarySources,
  type IssueSummary,
  type IssueSummaryLang,
  type IssueSummarySentence,
  type IssueSummarySource,
} from "@/lib/issues/summary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** 자료가 바뀌어도 이 안에는 다시 쓰지 않는다 */
const REFRESH_MS = 6 * 3_600_000;

function noStore(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function fromRow(row: typeof issueSummaries.$inferSelect): IssueSummary | null {
  try {
    // 제목만 있던 자료로 만든 옛 캐시와 검증되지 않은 근거가 섞인 캐시는 쓰지 않는다
    if (!isCurrentSummaryBasisKey(row.basisKey)) return null;
    const sentences = JSON.parse(row.sentences) as IssueSummarySentence[];
    const sources = JSON.parse(row.sources) as IssueSummarySource[];
    if (!Array.isArray(sentences) || !Array.isArray(sources) || sentences.length === 0) return null;
    if (sources.length < MIN_SUMMARY_SOURCES || !sources.every(isVerifiedSummarySource)) return null;
    return {
      issueId: row.issueId,
      lang: row.lang === "en" ? "en" : "ko",
      sentences,
      sources,
      from: sources.at(-1)?.publishedAt ?? "",
      to: sources[0]?.publishedAt ?? "",
      generatedAt: row.generatedAt,
      model: row.model,
    };
  } catch {
    return null;
  }
}

/**
 * GET /api/issues/summary?id=russia-ukraine&lang=ko — 장기 사안 짧은 요약(AI).
 *
 * 최근 45일 자료 최대 16건(발행처당 3건) 가운데 본문 발췌(quote)와 http(s) 원문 주소가 있는 자료만 읽고
 * 서버 키로 서너 문장을 쓴다. 문장마다 근거 번호가 붙고, 근거 없는 문장은 버린다. 결과는 D1(issue_summaries)에
 * 두고, 자료가 바뀌어도 6시간 안에는 다시 쓰지 않는다. 키가 없거나 꺼져 있거나 검증된 자료가 3건 미만이면
 * `{ ok: false, reason }` — 화면은 요약 칸을 숨긴다. 제목만으로 만든 옛 캐시(basisKey v1)는 읽지 않는다.
 */
export async function GET(request: NextRequest) {
  const guard = await guardAiRoute(request);
  if (guard) return guard;
  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  const lang: IssueSummaryLang = url.searchParams.get("lang") === "en" ? "en" : "ko";
  const issue = issueById(id);
  if (!issue) return noStore({ ok: false, reason: "unknown-issue" }, 404);
  if (isApiStubMode()) return noStore({ ok: false, reason: "stub" });

  const limited = checkIpRateLimit(request, RATE_PRESETS.issueSummary);
  if (!limited.ok) return rateLimitJsonResponse(limited, "Too many issue summary requests");

  let db;
  try {
    db = await getDb();
  } catch {
    return noStore({ ok: false, reason: "db-unavailable" });
  }

  const now = Date.now();
  let stored: IssueSummary | null = null;
  let storedKey = "";
  try {
    const rows = await db
      .select()
      .from(issueSummaries)
      .where(and(eq(issueSummaries.issueId, id), eq(issueSummaries.lang, lang)))
      .limit(1);
    if (rows[0]) {
      stored = fromRow(rows[0]);
      storedKey = stored ? rows[0].basisKey : "";
    }
  } catch {
    return noStore({ ok: false, reason: "table-missing" });
  }

  if (stored && now - Date.parse(stored.generatedAt) < REFRESH_MS) {
    return noStore({ ok: true, source: "stored", summary: stored });
  }

  let materials: IssueMaterial[] = [];
  try {
    const cutoff = new Date(now - SUMMARY_WINDOW_DAYS * 86_400_000).toISOString();
    const rows = await db
      .select()
      .from(issueMaterials)
      .where(and(eq(issueMaterials.issueId, id), gte(issueMaterials.publishedAt, cutoff)))
      .orderBy(desc(issueMaterials.publishedAt))
      .limit(400);
    materials = rows.map((row) => ({ ...row, kind: row.kind === "official" ? "official" : "research" }));
  } catch {
    return stored ? noStore({ ok: true, source: "stored", summary: stored }) : noStore({ ok: false, reason: "db-error" });
  }

  const sources = summarySources(materials, now);
  const basisKey = summaryBasisKey(lang, sources);
  if (stored && storedKey === basisKey) return noStore({ ok: true, source: "stored", summary: stored });
  if (sources.length < MIN_SUMMARY_SOURCES) {
    // 검증된 본문·인용문이 있는 자료가 모자라면 LLM을 부르지 않고 차단한다
    return stored
      ? noStore({ ok: true, source: "stored", summary: stored })
      : noStore({
          ok: false,
          reason: "insufficient-verified-evidence",
          verifiedSources: sources.length,
          requiredSources: MIN_SUMMARY_SOURCES,
        });
  }

  const apiKey = getServerAnthropicApiKey();
  if (!apiKey || !isLlmIssueSummaryEnabled()) {
    return stored ? noStore({ ok: true, source: "stored", summary: stored }) : noStore({ ok: false, reason: "disabled" });
  }

  const system = buildIssueSummarySystem(lang);
  const user = buildIssueSummaryUser(issue, sources, lang);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const result = await callClaudeMessages({
      apiKey,
      system,
      user:
        attempt === 0
          ? user
          : `${user}\n\n${lang === "en" ? "The previous answer broke the rules. Cite only the numbers above, in every sentence." : "앞선 응답이 규칙을 어겼다. 모든 문장에 위 번호만 근거로 단다."}`,
      model: getAnthropicLightModel(),
      maxTokens: 900,
      timeoutMs: 45_000,
    });
    if (!result.ok) break;
    const sentences = parseIssueSummary(result.text, sources.length, {
      sourceText: JSON.stringify(sources),
      lang,
    });
    if (!sentences) continue;
    const summary: IssueSummary = {
      issueId: id,
      lang,
      sentences,
      sources,
      from: sources.at(-1)?.publishedAt ?? "",
      to: sources[0]?.publishedAt ?? "",
      generatedAt: new Date(now).toISOString(),
      model: result.model,
    };
    try {
      const values = {
        issueId: id,
        lang,
        basisKey,
        sentences: JSON.stringify(sentences),
        sources: JSON.stringify(sources),
        model: result.model,
        generatedAt: summary.generatedAt,
      };
      await db
        .insert(issueSummaries)
        .values(values)
        .onConflictDoUpdate({ target: [issueSummaries.issueId, issueSummaries.lang], set: values });
    } catch {
      /* 저장 실패는 이번 응답을 바꾸지 않는다 */
    }
    return noStore({ ok: true, source: "claude", summary });
  }

  return stored ? noStore({ ok: true, source: "stored", summary: stored }) : noStore({ ok: false, reason: "model-failed" });
}
