/**
 * 개장 전 트레이더 노트(아침 메일)의 딥링크 — 순수 파서.
 *
 *  - `/?enter=1&market=<id>` : 예측시장 딥링크. 앱이 그 마켓의 호가·근거 창을 바로 연다.
 *  - `/?enter=1&deep=1`       : 심층 보고서 화면을 연다. `print=1` 이면 인쇄용(PDF 저장)으로 연다.
 *
 * 메일의 「1줄 근거 대조」와 심층 보고서 절이 이 주소를 쓴다. 주소를 읽는 곳은 화면 한 곳
 * (`TraderTerminalDeepLink`)뿐이고, 못 찾으면 아무 일도 하지 않는다 — 평소 지구본과 같다.
 */

export const MARKET_QUERY_KEY = "market";
export const DEEP_QUERY_KEY = "deep";
export const PRINT_QUERY_KEY = "print";

/** `?market=0x…` 에서 마켓 id를 꺼낸다. 비었거나 너무 길면 null */
export function marketIdFromSearch(search: string | null | undefined): string | null {
  if (!search) return null;
  try {
    const raw = new URLSearchParams(search).get(MARKET_QUERY_KEY);
    if (raw == null) return null;
    const id = raw.trim().slice(0, 200);
    if (!id || /[\u0000-\u001f\u007f]/.test(id)) return null;
    return id;
  } catch {
    return null;
  }
}

/** `?deep=1&print=1` — 심층 보고서 화면을 열지, 인쇄용인지 */
export function deepReportOpenFromSearch(search: string | null | undefined): { open: boolean; print: boolean } {
  if (!search) return { open: false, print: false };
  try {
    const params = new URLSearchParams(search);
    const open = params.get(DEEP_QUERY_KEY) === "1";
    const print = open && params.get(PRINT_QUERY_KEY) === "1";
    return { open, print };
  } catch {
    return { open: false, print: false };
  }
}

/** 주소에서 market·deep·print 만 지운다(다른 쿼리·해시는 그대로) */
export function clearTraderParamsFromUrl(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const key of [MARKET_QUERY_KEY, DEEP_QUERY_KEY, PRINT_QUERY_KEY]) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    if (!changed) return false;
    const search = url.searchParams.toString();
    window.history.replaceState(null, "", `${url.pathname}${search ? `?${search}` : ""}${url.hash}`);
    return true;
  } catch {
    return false;
  }
}
