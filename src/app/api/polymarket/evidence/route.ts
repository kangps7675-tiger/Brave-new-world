import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { getCached, setCached } from "@/lib/apiCache";
import { resolveMarketKeywords } from "@/lib/polymarket/keywords";
import { loadEvidenceContext } from "@/lib/polymarket/context";
import { buildEvidencePayload, parseEvidenceQuery } from "@/lib/polymarket/evidence";
import { fetchGammaMarketById } from "@/lib/polymarket/markets";
import type { PolymarketEvidencePayload } from "@/lib/polymarket/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/polymarket/evidence?id=…&q=…&title=…&tags=…&endDate=…&p=0.36&c=-0.12&lang=ko
 *
 * 마켓 하나의 세 축 근거(공식 일정·문서 / 전선·물리 / 48시간 보도)와 규칙 엔진 결론.
 *
 * 확률(p)과 24시간 변동(c)은 목록 응답에서 그대로 넘겨받는다. 넘어오지 않았거나 값이
 * 이상하면 Gamma에서 마켓 하나를 다시 읽어 채운다 — 예전에는 `Number(null)`이 0이 되어
 * p가 빠진 요청이 «확률 0%»로 결론에 적혔다. 다시 읽어도 모르면 0%가 아니라 «모름»이다.
 *
 * 근거는 D1의 기존 표를 읽는다. 주문·지갑·서명은 이 라우트에 없다.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = parseEvidenceQuery(searchParams);
    if (!query.id) {
      return NextResponse.json(
        { ok: false, error: "invalid_market" },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    let question = query.question;
    let endDate = query.endDate;
    let probability = query.probability;

    // 확률이나 질문이 비면 Gamma 단건 조회로 채운다. 실패해도 근거 축은 그대로 만든다.
    if (probability == null || !question.trim()) {
      const looked = await fetchGammaMarketById(query.id);
      if (looked) {
        if (!question.trim() && looked.question) question = looked.question;
        if (endDate == null) endDate = looked.endDate;
        if (probability == null) probability = looked.probability;
      }
    }

    const lang = query.lang;
    // 같은 마켓을 다시 열거나 미리 받아 둘 때는 30초 메모리 캐시로 바로 답한다
    const cacheKey = `polymarket:evidence:${query.id}:${lang}:${question}:${query.title}:${query.tags}:${probability ?? "na"}:${query.change24h ?? ""}`;
    const cached = getCached<PolymarketEvidencePayload>(cacheKey);
    if (cached) return NextResponse.json(cached, { headers: publicCacheHeaders({ sMaxAge: 60, swr: 180 }) });

    const kw = resolveMarketKeywords([question, query.title, query.tags]);
    const ctx = await loadEvidenceContext();
    const now = Date.now();

    const payload = buildEvidencePayload({
      market: {
        id: query.id,
        question,
        keywordIds: kw.ids,
        subjectIds: kw.subjectIds,
        entityIds: kw.questionSubjectIds,
        actionIds: kw.actionIds,
        topic: kw.topic,
        theater: kw.theater,
        endDate,
        probability,
        change24h: query.change24h,
      },
      ctx,
      now,
      lang,
    });

    // 표를 하나라도 못 읽었거나 뉴스 묶음이 비었으면 «0건»이 아니라 «못 읽음»이다.
    // 그런 응답을 30초·엣지 60초 동안 붙들면 잠깐의 빈 스냅샷이 모든 마켓의 0건이 된다.
    const degraded =
      ctx.newsFailed || ctx.docsFailed || ctx.signalsFailed || (!ctx.newsFailed && ctx.news.length === 0);
    if (!degraded) setCached(cacheKey, payload, 30_000);
    return NextResponse.json(payload, {
      headers: degraded ? NO_STORE_HEADERS : publicCacheHeaders({ sMaxAge: 60, swr: 180 }),
    });
  } catch (error) {
    const message = publicErrorMessage(error, "예측 시장 근거 로드 실패");
    return NextResponse.json(
      { ok: false, error: message, conclusion: null },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
