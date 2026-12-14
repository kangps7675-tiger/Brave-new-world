import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { fetchWallet, isWalletAddress, WALLET_ACTIVITY_LIMIT, WALLET_POSITION_LIMIT } from "@/lib/polymarket/wallet";
import type { PolymarketWalletPayload } from "@/lib/polymarket/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

/**
 * GET /api/polymarket/wallet?address=0x…
 *
 * 고래 체결 행에서 지갑을 누르면 그 지갑의 지금 포지션과 최근 활동을 읽어 준다.
 * Polymarket 공개 Data API v2(`/v2/positions`, `/v2/activity`)를 그대로 쓴다. 인증 없음.
 * 실패는 `ok:false`로 돌려준다 — 「포지션 없음」과 「못 받음」은 다르다.
 * 읽기만 한다. 주문·서명·지갑 연결은 이 라우트에 없다.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const address = (searchParams.get("address") ?? "").trim();
    if (!address || !isWalletAddress(address)) {
      return NextResponse.json(
        { ok: false, error: "invalid_address", address },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const key = `polymarket:wallet:${address.toLowerCase()}:${WALLET_POSITION_LIMIT}:${WALLET_ACTIVITY_LIMIT}`;
    const cached = getCached<PolymarketWalletPayload>(key);
    if (cached) {
      return NextResponse.json(cached, { headers: publicCacheHeaders({ sMaxAge: 60, swr: 180 }) });
    }

    const payload = await fetchWallet(address);
    if (payload.ok) setCached(key, payload, 60_000);
    return NextResponse.json(payload, {
      headers: payload.ok ? publicCacheHeaders({ sMaxAge: 60, swr: 180 }) : NO_STORE_HEADERS,
    });
  } catch (error) {
    const message = publicErrorMessage(error, "지갑 조회 실패");
    return NextResponse.json(
      { ok: false, error: message },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
