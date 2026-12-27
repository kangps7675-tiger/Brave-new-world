import type { NextRequest } from "next/server";
import { ImageResponse } from "next/og";
import { dailyResultFootnote } from "@/lib/dailyResult";
import { loadDailyResult } from "@/lib/verdictAccuracyStore";

/**
 * 하루 결과 카드 — `/api/og/daily-result?day=2026-12-26&lang=ko`
 *
 * 사건 카드(`/api/og/event`)는 숫자를 쿼리로 받지만, 이 카드는 숫자를 서버가 D1에서 직접 읽는다.
 * 쿼리로 받으면 «오보 0건» 같은 숫자를 지어낸 이미지가 우리 이름으로 돌 수 있어서다.
 * 쿼리는 날짜(KST)와 언어만 받는다. 읽지 못하면 기본 브랜드 카드로 보낸다.
 * 하루 적중률은 내지 않는다. 건수와, 표본이 충분할 때의 누적 비율 한 줄뿐이다.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PARCHMENT = "#F5EFE4";
const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";
const OK = "#1F4630";
const WARN = "#8A5A12";
const BAD = "#8A2A1F";

let fontPromise: Promise<ArrayBuffer | null> | null = null;
function loadFont(href: string): Promise<ArrayBuffer | null> {
  if (!fontPromise) {
    fontPromise = fetch(href)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
  }
  return fontPromise;
}

function Stat({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, alignItems: "flex-start" }}>
      <div style={{ display: "flex", fontSize: 112, fontWeight: 600, color, lineHeight: 1 }}>{value}</div>
      <div style={{ display: "flex", fontSize: 28, color: MUTED, marginTop: 10 }}>{label}</div>
    </div>
  );
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const en = q.get("lang") === "en";
  const [font, result] = await Promise.all([
    loadFont(new URL("/og/NotoSansKR-600.woff", request.url).toString()),
    loadDailyResult({ day: q.get("day") }),
  ]);
  if (!font || !result) {
    return Response.redirect(new URL("/brand/og-1200x630.png?v=2", request.url).toString(), 302);
  }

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
            {en ? "DAILY RESULT" : "하루 결과"} · CrossCheckGlobe
          </div>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 600 }}>{result.day} KST</div>
        </div>
        <div style={{ display: "flex", width: "100%", height: 2, background: RULE, marginTop: 28 }} />

        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
          <div style={{ display: "flex", fontSize: 30, color: MUTED, marginBottom: 20 }}>
            {en
              ? `New today ${result.recorded} (Confirmed ${result.recordedConfirmed}, Likely ${result.recordedLikely}). Scored today ${result.scored}.`
              : `오늘 새로 기록 ${result.recorded}건(확인 ${result.recordedConfirmed}, 유력 ${result.recordedLikely}). 오늘 채점 ${result.scored}건.`}
          </div>
          <div style={{ display: "flex", width: "100%" }}>
            <Stat value={result.held} label={en ? "Held" : "유지 적중"} color={OK} />
            <Stat value={result.upgraded} label={en ? "Upgraded" : "상향 확정"} color={WARN} />
            <Stat value={result.retracted} label={en ? "Retracted" : "오보·철회"} color={BAD} />
          </div>
        </div>

        <div style={{ display: "flex", width: "100%", height: 2, background: RULE }} />
        <div style={{ display: "flex", marginTop: 20, fontSize: 24, color: MUTED, lineHeight: 1.35 }}>
          {dailyResultFootnote(result, en)}
        </div>
        <div style={{ display: "flex", marginTop: 8, fontSize: 20, color: MUTED }}>
          {en
            ? "Badges count independent outlets. They do not say a report is true."
            : "배지는 독립 매체 수로 센 값이며 보도가 사실이라는 뜻이 아닙니다."}
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [{ name: "Noto KR", data: font, weight: 600, style: "normal" }],
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" },
    },
  );
}
