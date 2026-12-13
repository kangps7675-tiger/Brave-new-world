import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { getCached, setCached } from "@/lib/apiCache";
import { resolveMarketKeywords } from "@/lib/polymarket/keywords";
import { loadEvidenceContext } from "@/lib/polymarket/context";
import { buildEvidencePayload } from "@/lib/polymarket/evidence";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { PolymarketEvidencePayload } from "@/lib/polymarket/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/polymarket/evidence?id=…&q=…&title=…&tags=…&endDate=…&p=0.36&c=-0.12&lang=ko
 *
 * 마켓 하나의 세 축 근거(공식 일정·문서 / 전선·물리 / 48시간 보도)와 규칙 엔진 결론.
 * 확률(p)과 24시간 변동(c)은 목록 응답에서 그대로 넘겨받는다. 근거는 D1의 기존 표를 읽는다.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") ?? "").trim();
    if (!id) {
      return NextResponse.json(
        { ok: false, error: "invalid_market" },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    const question = searchParams.get("q") ?? "";
    const title = searchParams.get("title") ?? "";
    const tags = searchParams.get("tags") ?? "";
    const lang: LabelLanguage = searchParams.get("lang") === "en" ? "en" : "ko";

    const endRaw = (searchParams.get("endDate") ?? "").trim();
    const endDate = Number.isFinite(Date.parse(endRaw)) ? new Date(endRaw).toISOString() : null;

    const pRaw = Number(searchParams.get("p"));
    const probability = Number.isFinite(pRaw) ? Math.min(1, Math.max(0, pRaw)) : 0.5;
    const cRaw = Number(searchParams.get("c"));
    const change24h = Number.isFinite(cRaw) ? Math.min(1, Math.max(-1, cRaw)) : null;

    // 같은 마켓을 다시 열거나 미리 받아 둘 때는 30초 메모리 캐시로 바로 답한다
    const cacheKey = `polymarket:evidence:${id}:${lang}:${question}:${title}:${tags}:${probability}:${change24h ?? ""}`;
    const cached = getCached<PolymarketEvidencePayload>(cacheKey);
    if (cached) return NextResponse.json(cached, { headers: publicCacheHeaders({ sMaxAge: 60, swr: 180 }) });

    const kw = resolveMarketKeywords([question, title, tags]);
    const ctx = await loadEvidenceContext();
    const now = Date.now();

    const payload = buildEvidencePayload({
      market: {
        id,
        question,
        keywordIds: kw.ids,
        subjectIds: kw.subjectIds,
        entityIds: kw.questionSubjectIds,
        actionIds: kw.actionIds,
        topic: kw.topic,
        theater: kw.theater,
        endDate,
        probability,
        change24h,
      },
      ctx,
      now,
      lang,
    });

    setCached(cacheKey, payload, 30_000);
    return NextResponse.json(payload, { headers: publicCacheHeaders({ sMaxAge: 60, swr: 180 }) });
  } catch (error) {
    const message = publicErrorMessage(error, "예측 시장 근거 로드 실패");
    return NextResponse.json(
      { ok: false, error: message, conclusion: null },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
