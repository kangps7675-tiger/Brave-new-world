/**
 * 폴링 응답의 내용 지문(ETag)과 조건부 304 응답.
 *
 * 화면이 15초·30초마다 같은 피드를 다시 묻는다. 서버가 응답마다 새 `fetchedAt`만
 * 붙여 내려 보내도, 내용이 같으면 클라이언트는 JSON을 다시 파싱하고 state를
 * 덮어써서 대시보드·지구본을 다시 그린다. 여기서 내용 지문을 ETag로 붙이고,
 * 브라우저가 보낸 `If-None-Match`가 그 지문과 같으면 본문 없이 304로 답한다.
 * 클라이언트(`conditionalPolling.ts`)는 304를 받으면 파싱·상태 갱신을 건너뛴다.
 *
 * 지문은 화면이 실제로 비교하는 값과 맞춘다 — `fetchedAt` 같은 시각 껍데기는 뺀다.
 */

import { NextResponse } from "next/server";
import { stableStringify } from "@/lib/pollingDedupe";

/** 32비트 FNV-1a — 암호용이 아니라 "내용이 바뀌었나"만 보는 지문이다 */
function fnv1a32(text: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** 서로 다른 씨앗 두 개로 32+32비트 — 한쪽이 겹쳐도 다른 쪽이 걸러낸다 */
function contentFingerprint(text: string): string {
  const hi = fnv1a32(text, 0x811c9dc5).toString(16).padStart(8, "0");
  const lo = fnv1a32(text, 0x9dc5811c).toString(16).padStart(8, "0");
  return `${hi}${lo}`;
}

/** `omitKeys`는 최상위에서 지문 계산 전에 뺄 필드(응답마다 달라지는 `fetchedAt` 등) */
export function contentEtag(payload: unknown, omitKeys: readonly string[] = []): string {
  let value: unknown = payload;
  if (omitKeys.length > 0 && payload !== null && typeof payload === "object" && !Array.isArray(payload)) {
    const copy: Record<string, unknown> = { ...(payload as Record<string, unknown>) };
    for (const key of omitKeys) delete copy[key];
    value = copy;
  }
  return `W/"${contentFingerprint(stableStringify(value))}"`;
}

/** 약한 비교 — `W/` 접두와 여러 값을 쉼표로 이어 보낸 If-None-Match를 그대로 받는다 */
export function etagMatches(ifNoneMatch: string | null | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false;
  const target = etag.trim().replace(/^W\//, "");
  return ifNoneMatch.split(",").some((part) => {
    const candidate = part.trim();
    if (!candidate) return false;
    if (candidate === "*") return true;
    return candidate.replace(/^W\//, "") === target;
  });
}

export type ConditionalJsonOptions = {
  /** 응답 헤더 — 304에도 같은 헤더(Cache-Control 포함)를 싣는다 */
  headers?: HeadersInit;
  status?: number;
  /** 응답마다 달라지는 최상위 필드 — 지문에서 뺀다 */
  omitKeys?: readonly string[];
};

/**
 * JSON 응답 + `ETag`. 브라우저가 보낸 `If-None-Match`가 지문과 같으면 본문 없는 304.
 * 304에는 ETag와 Cache-Control을 그대로 실어, 엣지가 다시 검증할 때도 같은 규칙이 보이게 한다.
 */
export function jsonWithContentEtag<T>(
  request: Request | null | undefined,
  payload: T,
  opts: ConditionalJsonOptions = {},
): NextResponse {
  const etag = contentEtag(payload, opts.omitKeys);
  const headers = new Headers(opts.headers);
  headers.set("ETag", etag);
  if (request && etagMatches(request.headers.get("if-none-match"), etag)) {
    return new NextResponse(null, { status: 304, headers });
  }
  return NextResponse.json(payload, { status: opts.status ?? 200, headers });
}
