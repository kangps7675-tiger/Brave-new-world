import type { NextRequest } from "next/server";
import { ImageResponse } from "next/og";

/**
 * 사건 공유 카드 — `/api/og/event?t=…&v=…&at=…&p=…&n=…&lang=ko`
 *
 * 왜 쿼리로 받나: 카카오·X·슬랙은 `/e/[id]` 페이지의 `og:image`를 그대로
 * 가져간다. 그 이미지를 만드는 곳(노드 런타임 라우트)과 그리는 곳(이 라우트)을
 * 나누면, **데이터를 읽는 일은 페이지가 하고 이미지는 글자만 그린다.** DB·세션·
 * 바깥 API가 이미지 경로에 끼지 않으므로 미리보기 생성이 실패할 자리가 줄어든다.
 *
 * 양피지(#F5EFE4) 위 진한 잉크(#141310) — 사건 파일과 같은 종이를 쓴다.
 * 글꼴은 한글 전체(자모·11,172자)를 담은 서브셋 WOFF 한 벌을 `public/og/`에서 읽는다.
 *
 * 런타임은 **nodejs**다. 배포가 Cloudflare Workers(OpenNext)인데 그쪽은 edge 런타임을
 * 지원하지 않고(`edge-runtime` 을 빈 모듈로 치환), 대신 `@vercel/og` 를 Workers용으로
 * 패치해 준다(`@opennextjs/cloudflare` 의 `patchVercelOgLibrary`). Vercel·로컬에서는
 * 같은 코드가 기본 경로로 돈다.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PARCHMENT = "#F5EFE4";
const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";

const VERDICT: Record<string, { ko: string; en: string; bg: string; fg: string }> = {
  confirmed: { ko: "확인", en: "Confirmed", bg: "#1F4630", fg: "#F2EFE6" },
  likely: { ko: "유력", en: "Likely", bg: "#8A5A12", fg: "#FBF3E2" },
  nodata: { ko: "자료 없음", en: "No data", bg: "#6B6459", fg: "#F2EFE6" },
};

function clampText(raw: string | null, max: number): string {
  const text = (raw ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function utcStamp(at: number | null): string {
  if (at == null || !Number.isFinite(at)) return "";
  return `${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** 글꼴 한 벌 — 같은 아이솔레이트 안에서는 한 번만 받는다 */
let fontPromise: Promise<ArrayBuffer | null> | null = null;

function loadFont(href: string): Promise<ArrayBuffer | null> {
  if (!fontPromise) {
    fontPromise = fetch(href)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
  }
  return fontPromise;
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const lang = q.get("lang") === "en" ? "en" : "ko";
  const verdictKey = q.get("v") ?? "nodata";
  const verdict = VERDICT[verdictKey] ?? VERDICT.nodata!;
  const title = clampText(q.get("t"), 120) || (lang === "en" ? "Untitled event" : "제목 없는 사건");
  const placeRaw = clampText(q.get("p"), 28);
  // 라틴 문자 지역 id(ukraine, gulf)는 파일 도장처럼 대문자로 — 한글은 그대로
  const place = /^[\x20-\x7e]+$/.test(placeRaw) ? placeRaw.toUpperCase() : placeRaw;
  const at = Number(q.get("at"));
  const stamp = utcStamp(Number.isFinite(at) ? at : null);
  const rawCount = Number(q.get("n"));
  const sourceCount = Number.isFinite(rawCount) ? Math.max(0, Math.min(99, Math.round(rawCount))) : 0;

  const font = await loadFont(new URL("/og/NotoSansKR-600.woff", request.url).toString());

  // 글꼴을 못 받으면 한글이 네모로 나온다 — 그럴 바엔 기본 브랜드 카드를 준다.
  if (!font) {
    try {
      const fallback = await fetch(new URL("/brand/og-1200x630.png", request.url).toString());
      if (fallback.ok) {
        const body = await fallback.arrayBuffer();
        return new Response(body, {
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
          },
        });
      }
    } catch {
      /* 아래 최소 응답으로 */
    }
    return new Response(lang === "en" ? "Card unavailable" : "카드를 만들 수 없습니다", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const metaLine = [place, stamp].filter(Boolean).join(" · ");
  const countLabel =
    sourceCount > 0
      ? `${lang === "en" ? "Sources" : "출처"} ${sourceCount}${lang === "en" ? "" : "곳"}`
      : lang === "en"
        ? "No source yet"
        : "출처 없음";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: PARCHMENT,
          color: INK,
          fontFamily: "Noto KR",
          padding: "56px 64px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", fontSize: 24, letterSpacing: 6, color: MUTED }}>
            {lang === "en" ? "CASE FILE" : "사건 파일"} · conflict-view
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              fontSize: 26,
              fontWeight: 600,
              color: verdict.fg,
              background: verdict.bg,
              padding: "8px 20px",
              borderRadius: 4,
            }}
          >
            {lang === "en" ? verdict.en : verdict.ko}
          </div>
        </div>

        <div style={{ display: "flex", width: "100%", height: 2, background: RULE, marginTop: 28 }} />

        <div
          style={{
            display: "flex",
            flexGrow: 1,
            alignItems: "center",
            fontSize: title.length > 60 ? 54 : 66,
            fontWeight: 600,
            lineHeight: 1.28,
            letterSpacing: -0.5,
          }}
        >
          {title}
        </div>

        <div style={{ display: "flex", width: "100%", height: 2, background: RULE }} />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 22,
            fontSize: 28,
            color: MUTED,
          }}
        >
          <div style={{ display: "flex" }}>{metaLine || (lang === "en" ? "Time unknown" : "시각 미상")}</div>
          <div style={{ display: "flex", color: INK, fontWeight: 600 }}>{countLabel}</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [{ name: "Noto KR", data: font, weight: 600, style: "normal" }],
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    },
  );
}
