import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { extractBody, hasUsableBody } from "@/lib/deepReport/body";
import { parseFeed } from "@/lib/deepReport/feed";
import { fetchText } from "@/lib/deepReport/http";
import { parseListing } from "@/lib/deepReport/html";
import { DEEP_REPORT_FEEDS } from "@/lib/deepReport/sources";
import { translateThinkTankBody, THINKTANK_TRANSLATE_TITLE_MAX_CHARS } from "@/lib/deepReport/thinkTankTranslation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 글 본문이 열리는지 확인하고 읽는다. 본문은 분석 단계에서만 쓰고 메일에는 짧은 인용과 링크만 싣는다.
 *
 * GET /api/deep-report-sources/body?probe=1 — 기관마다 최신 글 하나의 본문을 열어 보고 읽힌 단어 수를 돌려준다(어느 기관이 근거로 쓸 수 있는지 가르는 용도)
 * GET /api/deep-report-sources/body?url=<글 주소> — 등록된 기관의 글만. 문단과 단어 수를 돌려준다
 * GET /api/deep-report-sources/body?url=<글 주소>&translate=1&lang=ko&title=<제목> — 같은 글에 한국어 번역을 붙여 준다.
 *   번역은 사용자가 리더에서 이 글을 열 때만 청한다(목록·probe는 번역하지 않는다). 비용 방어는
 *   `translateThinkTankBody` → `translateText`가 타는 D1 번역 캐시(30일)와 하루 글자 상한이 맡는다.
 */
function allowedHost(host: string): boolean {
  const feedHosts = DEEP_REPORT_FEEDS.map((f) => new URL(f.url).hostname.replace(/^www\./, ""));
  const bare = host.replace(/^www\./, "");
  return feedHosts.some((h) => bare === h || bare.endsWith(`.${h}`));
}

async function newestUrl(feed: (typeof DEEP_REPORT_FEEDS)[number]): Promise<string> {
  if (feed.html) {
    const listing = parseListing(await fetchText(feed.html.listUrl), feed.html.listUrl, feed.html.linkPattern);
    if (!listing[0]) throw new Error("no_listing");
    return listing[0].url;
  }
  const items = parseFeed(await fetchText(feed.url), feed).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  if (!items[0]) throw new Error("no_items");
  return items[0].url;
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.deepReportSources);
  if (limited) return limited;
  const params = new URL(request.url).searchParams;

  if (params.get("probe") === "1") {
    const results = await Promise.all(
      DEEP_REPORT_FEEDS.map(async (feed) => {
        try {
          const url = await newestUrl(feed);
          const body = extractBody(await fetchText(url));
          return { id: feed.id, url, words: body.words, usable: hasUsableBody(body) };
        } catch (error) {
          return { id: feed.id, url: "", words: 0, usable: false, error: error instanceof Error ? error.message : "unknown" };
        }
      }),
    );
    return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
  }

  const target = params.get("url") ?? "";
  let host: string;
  try {
    const u = new URL(target);
    if (u.protocol !== "https:") throw new Error("scheme");
    host = u.hostname;
  } catch {
    return NextResponse.json({ error: "bad_url" }, { status: 400 });
  }
  if (!allowedHost(host)) return NextResponse.json({ error: "host_not_allowed" }, { status: 400 });

  const wantKo = params.get("translate") === "1" && params.get("lang") !== "en";
  const title = (params.get("title") ?? "").trim().slice(0, THINKTANK_TRANSLATE_TITLE_MAX_CHARS);

  try {
    const body = extractBody(await fetchText(target));
    const translation = wantKo ? await translateThinkTankBody({ title, paragraphs: body.paragraphs }) : null;
    if (translation) {
      console.log(
        JSON.stringify({
          route: "deep-report-sources-body",
          translate: true,
          lang: translation.lang,
          status: translation.status,
          paragraphs: translation.paragraphs.length,
          translatedParagraphs: translation.paragraphs.filter(Boolean).length,
          chars: body.paragraphs.reduce((n, p) => n + p.length, 0) + title.length,
        }),
      );
    }
    return NextResponse.json(
      {
        url: target,
        usable: hasUsableBody(body),
        words: body.words,
        paragraphs: body.paragraphs,
        ...(translation ? { translation } : {}),
      },
      { headers: { "Cache-Control": wantKo ? "no-store" : "public, s-maxage=1800" } },
    );
  } catch (error) {
    // 본문을 못 읽어도 제목은 번역할 수 있다 — 리더의 안내 창이 한국어 제목으로 뜬다
    const translation = wantKo && title ? await translateThinkTankBody({ title, paragraphs: [] }) : null;
    return NextResponse.json(
      {
        url: target,
        usable: false,
        error: error instanceof Error ? error.message : "unknown",
        ...(translation ? { translation } : {}),
      },
      { status: 502, headers: wantKo ? { "Cache-Control": "no-store" } : undefined },
    );
  }
}
