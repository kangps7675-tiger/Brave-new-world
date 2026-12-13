import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { normalizeOrderBook, type OrderBook } from "@/lib/polymarket/clob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

/**
 * GET /api/polymarket/book?tokenId=…
 *
 * CLOB `/book`에서 지금 호가창을 받아 최우선가·스프레드·±2¢ 깊이로 정리한다.
 * WebSocket이 막히는 환경(프록시·방화벽)에서 화면이 이 경로로 15초마다 물어본다.
 * 주문·서명·지갑은 다루지 않는다.
 */
const CLOB_BOOK = "https://clob.polymarket.com/book";
const UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";
const TTL_MS = 10_000;
const LAST_GOOD_MAX = 60;

const lastGood = new Map<string, OrderBook>();

function remember(tokenId: string, book: OrderBook): void {
  lastGood.set(tokenId, book);
  if (lastGood.size > LAST_GOOD_MAX) {
    const oldest = lastGood.keys().next().value;
    if (oldest) lastGood.delete(oldest);
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const tokenId = (searchParams.get("tokenId") ?? "").trim();
    if (!/^\d{20,90}$/.test(tokenId)) {
      return NextResponse.json(
        { ok: false, error: "invalid_token", book: null },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const key = `polymarket:book:v1:${tokenId}`;
    const hit = getCached<OrderBook>(key);
    if (hit) {
      return NextResponse.json(
        { ok: true, tokenId, source: "cache", fetchedAt: new Date().toISOString(), book: hit },
        { headers: publicCacheHeaders({ sMaxAge: 5, swr: 10 }) },
      );
    }

    let book: OrderBook | null = null;
    try {
      const res = await fetch(`${CLOB_BOOK}?token_id=${encodeURIComponent(tokenId)}`, {
        headers: { "User-Agent": UA, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) {
        const json: unknown = await res.json().catch(() => null);
        if (json) {
          book = normalizeOrderBook(json);
          if (book.bestBid != null || book.bestAsk != null) {
            setCached(key, book, TTL_MS);
            remember(tokenId, book);
          } else {
            book = null;
          }
        }
      }
    } catch {
      // 아래 lastGood으로 넘어간다
    }

    if (!book) {
      const previous = lastGood.get(tokenId) ?? null;
      return NextResponse.json(
        { ok: previous != null, tokenId, source: previous ? "stale" : "error", fetchedAt: new Date().toISOString(), book: previous },
        { headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { ok: true, tokenId, source: "clob", fetchedAt: new Date().toISOString(), book },
      { headers: publicCacheHeaders({ sMaxAge: 5, swr: 10 }) },
    );
  } catch (error) {
    const message = publicErrorMessage(error, "호가창 로드 실패");
    return NextResponse.json(
      { ok: false, error: message, book: null },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
