import { newsD1Diagnostics } from "@/lib/news/d1NewsSnapshots";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { authorizeCronRequest } from "@/lib/auth/cronAuth";
import { NextResponse } from "next/server";
import {
  buildAndCacheNewsStream,
  newsCacheKey,
  parseLangParam,
  parsePackagesParam,
} from "@/lib/news/newsStreamService";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { ViewPackageId } from "@/lib/viewPackages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// 분쟁 감시·전선 판은 기본 판과 같은 빌드라 사본을 함께 쓴다(`canonicalNewsPackages`)
const DEFAULT_PACKAGES: Array<ViewPackageId[] | undefined> = [undefined, ["geo-trader"], ["maritime"]];

const DEFAULT_LANGS: LabelLanguage[] = ["ko", "en"];

/** 한 번에 돌릴 빌드 수 — RSS·번역을 한꺼번에 여덟 번 때리지 않는다 */
const WARM_CONCURRENCY = 2;

function authorize(request: Request): boolean {
  return authorizeCronRequest(request, ["INGEST_CRON_SECRET", "NEWS_WARM_SECRET"]);
}

/**
 * Cron / 수동 워밍: RSS를 미리 빌드해 D1에 넣는다.
 * POST /api/news-stream/warm
 *
 * 예전에는 여덟 벌을 한 줄로 세워 빌드해, 마지막 언어 판이 끝날 무렵에는 크론 응답
 * 시간을 넘겨 D1 사본이 만료됐다. 이제 기본 판(`lang=ko`)을 먼저 끝내고, 나머지는
 * 둘씩 함께 돌린다.
 */
export async function POST(request: Request) {
  if (!authorize(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const rawPackages = url.searchParams.get("packages");
  // `packages=default` — 패키지 없는 기본 판만. 크론이 판마다 따로 불러 요청 하나가 여덟 판을 다 지지 않게 한다
  const onlyDefault = rawPackages?.trim() === "default";
  const onlyPackages = onlyDefault ? undefined : parsePackagesParam(rawPackages);
  const onlyLang = url.searchParams.get("lang")
    ? parseLangParam(url.searchParams.get("lang"))
    : null;

  const packageSets = onlyDefault ? [undefined] : onlyPackages ? [onlyPackages] : DEFAULT_PACKAGES;
  const langs = onlyLang ? [onlyLang] : DEFAULT_LANGS;

  const startedAt = new Date().toISOString();
  type WarmRow = {
    cacheKey: string;
    ok: boolean;
    tier1?: number;
    tier2?: number;
    tier3?: number;
    write?: string;
    error?: string;
  };
  const jobs: Array<{ packages?: ViewPackageId[]; lang: LabelLanguage }> = [];
  for (const packages of packageSets) {
    for (const lang of langs) jobs.push({ packages, lang });
  }
  // 첫 화면이 쓰는 기본 판(패키지 없음·ko)이 맨 앞에 오게 둔다
  jobs.sort((a, b) => {
    const rank = (job: { packages?: ViewPackageId[]; lang: LabelLanguage }) =>
      (job.packages ? 1 : 0) * 2 + (job.lang === "ko" ? 0 : 1);
    return rank(a) - rank(b);
  });

  const results: WarmRow[] = new Array(jobs.length);
  let cursor = 0;
  async function worker() {
    while (cursor < jobs.length) {
      const index = cursor++;
      const { packages, lang } = jobs[index]!;
      const cacheKey = newsCacheKey(packages, lang);
      try {
        const payload = await buildAndCacheNewsStream({ packages, lang });
        results[index] = {
          cacheKey,
          ok: true,
          tier1: payload.stats.tier1,
          tier2: payload.stats.tier2,
          tier3: payload.stats.tier3,
          // D1 쓰기 결과(다시 읽어 확인한 것까지) — 크론 기록에서 저장이 실제로 됐는지 본다(2026-12-23 12차 점검)
          write: newsD1Diagnostics().writes?.[cacheKey]?.result,
        };
      } catch (error) {
        results[index] = {
          cacheKey,
          ok: false,
          error: publicErrorMessage(error, "warm failed"),
        };
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(WARM_CONCURRENCY, jobs.length) }, () => worker()),
  );

  const ok = results.every((r) => r.ok);
  return NextResponse.json(
    {
      ok,
      startedAt,
      finishedAt: new Date().toISOString(),
      warmed: results.length,
      results,
    },
    { status: ok ? 200 : 207 },
  );
}

export async function GET(request: Request) {
  return POST(request);
}
