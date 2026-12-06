import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { officialDocFeed } from "@/db/schema";
import { isApiStubMode } from "@/lib/apiStubMode";
import { DOC_ID_RE, fileDisplayAllowed, imageKeyOf } from "@/lib/officialDocs/capture";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type R2ObjectBodyLike = { arrayBuffer: () => Promise<ArrayBuffer> };
type R2BucketLike = { get: (key: string) => Promise<R2ObjectBodyLike | null> };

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

/**
 * GET /api/official-docs/image/<문서 id> — 웹페이지로 된 공식 문서(공동성명·팩트시트 등)를 워커가 찍어 둔 첫 화면 사진(PNG).
 * file 경로와 같은 규칙: 우리 서버에서 보여 줘도 되는 발행처(미·영)의 문서만. 가공하지 않는다. 사진이 없으면 404.
 * 문서 파일을 가공하지 않는다(워터마크·잘라내기 없음) — 받은 그대로여야 증거가 된다.
 */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const id = params.id;
  if (!DOC_ID_RE.test(id) || isApiStubMode()) return new NextResponse("Not found", { status: 404 });
  try {
    const db = await getDb();
    const [row] = await db
      .select({ issuerId: officialDocFeed.issuerId, fileKey: officialDocFeed.fileKey, fileSha256: officialDocFeed.fileSha256, url: officialDocFeed.url })
      .from(officialDocFeed)
      .where(eq(officialDocFeed.id, id))
      .limit(1);
    if (!row || !row.fileKey || !fileDisplayAllowed(row.issuerId)) return new NextResponse("Not found", { status: 404 });
    const r2 = await bucket();
    const obj = await r2?.get(imageKeyOf(row.fileKey));
    if (!obj) return new NextResponse("Not found", { status: 404 });
    return new NextResponse(await obj.arrayBuffer(), {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `inline; filename="${id}.png"`,
        "X-Content-Type-Options": "nosniff",
        "X-Original-Url": encodeURI(row.url),
        ETag: `"${row.fileSha256}"`,
        "Cache-Control": "public, max-age=86400, immutable",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
