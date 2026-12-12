import { NextResponse } from "next/server";
import { readUkraineEventBytes, type R2BucketLike } from "@/lib/ukraineEvents/store";
import { periodFromFile, ukraineEventImageKey } from "@/lib/ukraineEvents/summary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 우크라이나 사건 지도 PNG(누적·최근 7일·최근 하루) — 웹 보고서와 메일 본문이 같이 쓴다.
 *
 * VIINA는 렌더링한 제작물만 내보내는 정책이라(`viinaPolicy.ts`) 이 경로는 그림만 돌려준다.
 * 사건 목록·요약 JSON은 어디서도 돌려주지 않는다. 출처와 라이선스 표기는 그림 안에 있다.
 */

async function binding(): Promise<R2BucketLike | undefined> {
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

export async function GET(_request: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const period = periodFromFile(file);
  if (!period) return new NextResponse("Not found", { status: 404 });
  const bytes = await readUkraineEventBytes(ukraineEventImageKey(period), {
    bucket: await binding(),
    log: (message) => console.warn(`[ukraine-event-maps] ${message}`),
  });
  if (!bytes) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "content-type": "image/png",
      // 하루 한 번 바뀐다. 메일 클라이언트가 한동안 들고 있어도 된다.
      "cache-control": "public, max-age=1800, s-maxage=1800",
      "x-content-type-options": "nosniff",
    },
  });
}
