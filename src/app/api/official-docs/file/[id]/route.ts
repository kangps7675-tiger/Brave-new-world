import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { officialDocFeed } from "@/db/schema";
import { isApiStubMode } from "@/lib/apiStubMode";
import { DOC_ID_RE, fileDisplayAllowed } from "@/lib/officialDocs/capture";
import { docFileHeaders } from "@/lib/officialDocs/docFile";
import { readR2Object, r2RestConfig } from "@/lib/officialDocs/r2Object";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type R2ObjectBodyLike = { arrayBuffer: () => Promise<ArrayBuffer>; size?: number };
type R2ObjectMetaLike = { size?: number };
type R2BucketLike = {
  get: (key: string) => Promise<R2ObjectBodyLike | null>;
  head?: (key: string) => Promise<R2ObjectMetaLike | null>;
};

/** Workers(OpenNext) 바인딩. Vercel에는 없어서 undefined가 된다. */
async function bucket(): Promise<R2BucketLike | undefined> {
  try {
    const specifier = ["@opennextjs", "cloudflare"].join("/");
    const mod = (await import(/* webpackIgnore: true */ specifier)) as {
      getCloudflareContext?: () => Promise<{ env?: { DATA_BUCKET?: R2BucketLike } }>;
    };
    return (await mod.getCloudflareContext?.())?.env?.DATA_BUCKET;
  } catch {
    return undefined;
  }
}

function notFound(): NextResponse {
  return new NextResponse("Not found", { status: 404 });
}

type StoredFile = {
  /** GET: 문서 바이트 / HEAD: null */
  body: ArrayBuffer | ReadableStream<Uint8Array> | null;
  status: number;
  contentLength: string | null;
  contentRange: string | null;
};

function pdfResponse(file: StoredFile, row: { id: string; url: string; fileSha256: string }): NextResponse {
  const headers = new Headers(
    docFileHeaders({ id: row.id, url: row.url, sha256: row.fileSha256 }),
  );
  if (file.contentLength) headers.set("Content-Length", file.contentLength);
  if (file.contentRange) headers.set("Content-Range", file.contentRange);
  return new NextResponse(file.body, { status: file.status, headers });
}

/**
 * 우리 보관본을 찾는다. 바인딩(Workers) → R2 REST(Vercel) 순.
 * 못 찾으면 null(호출측이 워커 폴백 → 404), 있으면 본문·길이.
 */
async function readStoredFile(
  fileKey: string,
  opts: { head: boolean; range: string | null },
): Promise<StoredFile | null> {
  const bound = await bucket();
  if (bound) {
    try {
      if (opts.head) {
        if (bound.head) {
          const meta = await bound.head(fileKey);
          if (!meta) return null;
          return { body: null, status: 200, contentLength: meta.size ? String(meta.size) : null, contentRange: null };
        }
        const meta = await bound.get(fileKey);
        if (!meta) return null;
        return { body: null, status: 200, contentLength: meta.size ? String(meta.size) : null, contentRange: null };
      }
      const obj = await bound.get(fileKey);
      if (!obj) return null;
      const buf = await obj.arrayBuffer();
      return { body: buf, status: 200, contentLength: String(buf.byteLength), contentRange: null };
    } catch (e) {
      // 바인딩이 있는데 읽다 실패한 경우 — 아래 REST 경로로 한 번 더 시도한다.
      console.warn(
        "[official-docs/file] R2 바인딩 읽기 실패, REST 폴백 시도:",
        e instanceof Error ? e.message : e,
      );
    }
  }

  // Vercel(Node) — 바인딩이 없다. Cloudflare REST로 R2 객체를 읽는다.
  const config = r2RestConfig();
  if (!config) {
    console.warn(
      "[official-docs/file] R2 REST 설정 없음: CLOUDFLARE_ACCOUNT_ID 와 토큰(CLOUDFLARE_R2_API_TOKEN 또는 CLOUDFLARE_D1_API_TOKEN)이 필요합니다.",
    );
    return null;
  }
  const read = await readR2Object(config, fileKey, { range: opts.range, metadataOnly: opts.head });
  if (read.kind === "object") {
    return {
      body: read.body,
      status: read.status,
      contentLength: read.contentLength,
      contentRange: read.contentRange,
    };
  }
  if (read.kind === "error") {
    console.warn(
      `[official-docs/file] R2 REST 읽기 실패 (${read.status || "network"}) token=${config.tokenEnv} bucket=${config.bucketName}: ${read.message}`,
    );
  }
  return null;
}

/**
 * GET / HEAD /api/official-docs/file/<문서 id> — 워커가 R2에 보관해 둔 원본 파일(PDF)을 그대로 내려준다.
 * 우리 서버에서 직접 보여 줘도 되는 발행처(capture.ts의 FILE_DISPLAY_ISSUERS)의 문서만. 그 밖에는 404.
 * 문서 파일을 가공하지 않는다(워터마크·잘라내기 없음) — 받은 그대로여야 증거가 된다.
 *
 * HEAD는 화면이 `<iframe>`을 띄우기 전에 "이 파일이 실제로 오는지"만 확인하는 데 쓴다(본문 없이).
 *
 * 파일을 꺼내는 순서
 *  1. env.DATA_BUCKET 바인딩 — Cloudflare Workers 배포본
 *  2. Cloudflare REST(R2) — Vercel + R2 읽기 권한 토큰
 *  3. 같은 앱의 Workers 배포본 — 1·2가 안 될 때(Vercel에서 토큰이 아직 없을 때)
 */
async function handle(
  id: string,
  req: Request,
  opts: { head: boolean; range: string | null },
): Promise<NextResponse> {
  if (!DOC_ID_RE.test(id) || isApiStubMode()) return notFound();

  let row:
    | { issuerId: string; fileKey: string | null; fileSha256: string; url: string }
    | undefined;
  try {
    const db = await getDb();
    [row] = await db
      .select({
        issuerId: officialDocFeed.issuerId,
        fileKey: officialDocFeed.fileKey,
        fileSha256: officialDocFeed.fileSha256,
        url: officialDocFeed.url,
      })
      .from(officialDocFeed)
      .where(eq(officialDocFeed.id, id))
      .limit(1);
  } catch (e) {
    console.warn("[official-docs/file] 문서 조회 실패:", e instanceof Error ? e.message : e);
    return notFound();
  }

  if (!row?.fileKey || !fileDisplayAllowed(row.issuerId)) return notFound();

  const file = await readStoredFile(row.fileKey, opts) ?? (await readFromWorker(id, opts, new URL(req.url).hostname));
  if (!file) return notFound();
  return pdfResponse(file, { id, url: row.url, fileSha256: row.fileSha256 });
}

/**
 * 같은 사이트의 Cloudflare Workers 배포본에서 파일을 받아 온다.
 *
 * Vercel에는 R2 바인딩이 없고, REST 폴백은 토큰에 R2 읽기 권한이 있어야 돈다.
 * 그 권한이 아직 없을 때도 원문이 열리도록, 바인딩이 있는 워커(같은 앱)에 한 번 물어본다.
 * 워커에서 돌 때는 바인딩으로 먼저 읽으므로 이 길로 오지 않는다(자기 자신이면 건너뛰는 확인도 둔다).
 */
const DEFAULT_WORKER_ORIGIN = "https://confilct-view.kangps7675.workers.dev";

function workerFileOrigin(): string | null {
  const raw = (process.env.OFFICIAL_DOCS_WORKER_ORIGIN || DEFAULT_WORKER_ORIGIN).trim().replace(/\/+$/, "");
  return raw || null;
}

async function readFromWorker(
  id: string,
  opts: { head: boolean; range: string | null },
  requestHost: string,
): Promise<StoredFile | null> {
  const origin = workerFileOrigin();
  if (!origin) return null;
  let target: URL;
  try {
    target = new URL(`${origin}/api/official-docs/file/${encodeURIComponent(id)}`);
  } catch {
    return null;
  }
  if (target.hostname === requestHost) return null; // 자기 자신을 부르면 한없이 돌 수 있다

  const headers = new Headers();
  if (opts.range) headers.set("Range", opts.range);
  try {
    // HEAD 확인도 GET으로 보낸다 — 구버전 워커 배포본은 HEAD를 모를 수 있어서다(본문은 바로 버린다).
    const res = await fetch(target, { method: "GET", headers, cache: "no-store" });
    if (!res.ok) {
      await res.body?.cancel();
      console.warn(`[official-docs/file] 워커 폴백도 실패 (${res.status}) ${target.origin}`);
      return null;
    }
    const contentLength = res.headers.get("content-length");
    if (opts.head) {
      await res.body?.cancel();
      return { body: null, status: 200, contentLength, contentRange: null };
    }
    return {
      body: res.body,
      status: res.status,
      contentLength,
      contentRange: res.headers.get("content-range"),
    };
  } catch (e) {
    console.warn(
      "[official-docs/file] 워커 폴백 실패:",
      e instanceof Error ? e.message : e,
    );
    return null;
  }
}

export async function GET(req: Request, { params }: { params: { id: string } }) {
  return handle(params.id, req, { head: false, range: req.headers.get("range") });
}

export async function HEAD(req: Request, { params }: { params: { id: string } }) {
  return handle(params.id, req, { head: true, range: null });
}
