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

type CachedBook = { book: OrderBook; fetchedAt: string };

const lastGood = new Map<string, CachedBook>();

function remember(tokenId: string, entry: CachedBook): void {
  lastGood.set(tokenId, entry);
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
    const hit = getCached<CachedBook>(key);
    if (hit && hit.book) {
      return NextResponse.json(
        {
          ok: true,
          tokenId,
          source: "cache",
          stale: false,
          fetchedAt: hit.fetchedAt,
          book: hit.book,
        },
        { headers: publicCacheHeaders({ sMaxAge: 5, swr: 10 }) },
      );
    }

    let book: OrderBook | null = null;
    let fetchedAt = new Date().toISOString();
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
            fetchedAt = new Date().toISOString();
            setCached(key, { book, fetchedAt }, TTL_MS);
            remember(tokenId, { book, fetchedAt });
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
        {
          ok: previous != null,
          tokenId,
          source: previous ? "stale" : "error",
          stale: true,
          // 요청 시각이 아니라 마지막으로 실제 받아 둔 호가창 시각
          fetchedAt: previous?.fetchedAt ?? null,
          book: previous?.book ?? null,
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { ok: true, tokenId, source: "clob", stale: false, fetchedAt, book },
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
