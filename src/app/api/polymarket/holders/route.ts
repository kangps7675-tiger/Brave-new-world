import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { parseHolderComments, type HolderParseResult } from "@/lib/polymarket/holders";
import type { PolymarketHoldersPayload } from "@/lib/polymarket/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

/**
 * GET /api/polymarket/holders?eventId=…&tokenId=…&noTokenId=…&p=0.36&url=…
 *
 * Gamma comments API에서 `holders_only=true&get_positions=true`로 코멘트를 받아,
 * 이 질문의 Yes/No를 실제로 들고 있는 사람의 글만 골라 준다.
 * 매매 권유가 아니라 참고 논거다. 글은 인용만 하고 요약하지 않는다.
 */
const GAMMA_COMMENTS = "https://gamma-api.polymarket.com/comments";
const UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";
const TTL_MS = 5 * 60_000;
const LAST_GOOD_MAX = 40;

const lastGood = new Map<string, HolderParseResult>();

type Lang = "ko" | "en";

function cacheKeyOf(eventId: string, lang: Lang): string {
  return `polymarket:holders:v2:${lang}:${eventId}`;
}

/** 응답에 실리는 안내 문구 — 화면 언어를 따른다. 영어 화면에 한국어가 섞이지 않게 서버가 고른다 */
const MESSAGES = {
  staleFallback: {
    ko: "Polymarket 코멘트 응답이 없어 마지막으로 받아 둔 값을 보여 줍니다.",
    en: "Polymarket returned no comments, so the last values received are shown.",
  },
  noneReceived: {
    ko: "이 사건에서 포지션을 들고 쓴 코멘트를 받지 못했습니다.",
    en: "No comments from position holders on this event could be retrieved.",
  },
  tooShort: {
    ko: "보유자 코멘트는 있지만 인용할 만한 길이의 글이 없습니다.",
    en: "Position holders commented, but none wrote enough to quote.",
  },
  noneYet: {
    ko: "이 질문에 포지션을 들고 쓴 코멘트가 아직 없습니다.",
    en: "No position holder has commented on this question yet.",
  },
} as const;

function emptyPayload(eventId: string, error: string, messages: string[]): PolymarketHoldersPayload {
  return {
    ok: false,
    eventId,
    notes: [],
    holderCount: 0,
    totalShares: 0,
    fetchedAt: new Date().toISOString(),
    source: "error",
    messages,
    error,
  };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const eventId = (searchParams.get("eventId") ?? "").trim();
    const tokenId = (searchParams.get("tokenId") ?? "").trim();
    if (!/^\d{1,20}$/.test(eventId) || !/^\d{20,90}$/.test(tokenId)) {
      return NextResponse.json(emptyPayload(eventId, "invalid_params", []), {
        status: 400,
        headers: NO_STORE_HEADERS,
      });
    }
    const noTokenIdRaw = (searchParams.get("noTokenId") ?? "").trim();
    const noTokenId = /^\d{20,90}$/.test(noTokenIdRaw) ? noTokenIdRaw : null;
    const pRaw = Number(searchParams.get("p"));
    const yesPrice = Number.isFinite(pRaw) ? Math.min(1, Math.max(0, pRaw)) : null;
    const urlRaw = (searchParams.get("url") ?? "").trim();
    const url = /^https:\/\/polymarket\.com\//.test(urlRaw) ? urlRaw : `https://polymarket.com/event/${eventId}`;

    const lang: Lang = searchParams.get("lang") === "en" ? "en" : "ko";
    const key = cacheKeyOf(eventId, lang);
    const cached = getCached<PolymarketHoldersPayload>(key);
    if (cached) {
      return NextResponse.json({ ...cached, source: "cache" }, { headers: publicCacheHeaders({ sMaxAge: 300, swr: 600 }) });
    }

    let parsed: HolderParseResult | null = null;
    let failed = false;
    try {
      const params = new URLSearchParams({
        parent_entity_id: eventId,
        parent_entity_type: "Event",
        holders_only: "true",
        get_positions: "true",
        limit: "20",
      });
      const res = await fetch(`${GAMMA_COMMENTS}?${params.toString()}`, {
        headers: { "User-Agent": UA, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const json: unknown = await res.json().catch(() => null);
        if (json == null) failed = true;
        else parsed = parseHolderComments(json, { yesTokenId: tokenId, noTokenId, yesPrice, url, limit: 3 });
      } else {
        failed = true;
      }
    } catch {
      failed = true;
    }

    if (parsed == null) {
      const previous = lastGood.get(key);
      if (previous) {
        return NextResponse.json(
          {
            ...previous,
            eventId,
            fetchedAt: new Date().toISOString(),
            source: "stale",
            messages: [MESSAGES.staleFallback[lang]],
          },
          { headers: NO_STORE_HEADERS },
        );
      }
      return NextResponse.json(
        emptyPayload(eventId, failed ? "holders_unavailable" : "holders_empty", [
          MESSAGES.noneReceived[lang],
        ]),
        { headers: NO_STORE_HEADERS },
      );
    }

    lastGood.set(key, parsed);
    if (lastGood.size > LAST_GOOD_MAX) {
      const oldest = lastGood.keys().next().value;
      if (oldest) lastGood.delete(oldest);
    }

    const payload: PolymarketHoldersPayload = {
      ok: parsed.notes.length > 0,
      eventId,
      notes: parsed.notes,
      holderCount: parsed.holderCount,
      totalShares: parsed.totalShares,
      fetchedAt: new Date().toISOString(),
      source: "gamma",
      messages:
        parsed.notes.length === 0
          ? [
              parsed.holderCount > 0
                ? MESSAGES.tooShort[lang]
                : MESSAGES.noneYet[lang],
            ]
          : [],
    };

    setCached(key, payload, TTL_MS);
    return NextResponse.json(payload, { headers: publicCacheHeaders({ sMaxAge: 300, swr: 600 }) });
  } catch (error) {
    const message = publicErrorMessage(error, "포지션 보유자 코멘트 로드 실패");
    return NextResponse.json(emptyPayload("", "holders_error", [message]), {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  }
}
