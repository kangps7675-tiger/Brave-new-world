import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { loadCorpus } from "@/lib/deepReport/corpus";
import { relatedReading } from "@/lib/deepReport/related";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_QUERY_CHARS = 800;

/**
 * 사건 파일 아래 「더 읽을거리」 — 속보 한 건과 같은 사안을 다룬 연구기관 글의 링크.
 * 규칙은 `lib/deepReport/related.ts`. 연구기관 피드를 하나도 못 받으면 못 받았다고 밝힌다(빈 목록이 「관련 글 없음」으로 읽히지 않게).
 *
 * POST /api/dossier-reading  {"q":"사건 제목·본문 요약·장소(영문)"}
 */
export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.dossierReading);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as { q?: unknown } | null;
  const q = typeof body?.q === "string" ? body.q.trim().slice(0, MAX_QUERY_CHARS) : "";
  if (q.length < 20) return NextResponse.json({ error: "q 필요" }, { status: 400 });

  const corpus = await loadCorpus();
  if (corpus.ok === 0) {
    return NextResponse.json({ state: "unavailable", items: [] }, { headers: { "Cache-Control": "no-store" } });
  }
  const items = relatedReading(q, corpus.items);
  return NextResponse.json(
    { state: "ok", items, checked: corpus.items.length, orgs: corpus.ok },
    { headers: { "Cache-Control": "private, max-age=300" } },
  );
}
