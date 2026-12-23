import type { NextRequest } from "next/server";
import { ImageResponse } from "next/og";

/**
 * Polymarket 보고서 한 장 카드 — `/api/og/polymarket?t=…&p=30.8&c=-14&sp=…&l1=…&l2=…&w=…&lang=ko`
 *
 * 사건 공유 카드(`/api/og/event`)와 같은 종이(#F5EFE4)·잉크(#141310)를 쓴다.
 * 여기서도 DB·바깥 API를 부르지 않는다. 화면이 이미 받아 둔 값을 글자·막대로만 그린다.
 * 확률·변동은 화면에 보이는 값 그대로 넘겨받는다(서버에서 다시 계산하지 않는다).
 *
 * 값이 빠진 것과 «0»은 다르다. `p`가 없으면 0%로 그리지 않고 «—»로 둔다.
 * `w`는 큰손 체결 한 줄 — 있으면 근거 줄 밑에 따로 적는다.
 *
 * 미니 그래프는 막대 24칸이다. 선을 그리려면 SVG 경로가 필요한데, 카드 생성기가
 * 쓰는 렌더러는 복잡한 SVG를 보장하지 않아 막대로 둔다 — 값은 같은 시계열이다.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PARCHMENT = "#F5EFE4";
const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";
const ALERT = "#8E2A20";

function clampText(raw: string | null, max: number): string {
  const text = (raw ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

/** "12,38,55" 같은 0~100 정수 목록 → 막대 높이 */
function parseSpark(raw: string | null): number[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 100)
    .slice(-24);
}

/** 빠진 값(null·빈 문자열)과 0을 구분한다 — 예전에는 Number(null)=0이 «0%»로 찍혔다 */
function optionalNumber(raw: string | null): number | null {
  if (raw == null || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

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
  const title = clampText(q.get("t"), 150) || (lang === "en" ? "Prediction market" : "예측 시장");
  const probRaw = optionalNumber(q.get("p"));
  const prob = probRaw == null ? null : Math.max(0, Math.min(100, probRaw));
  const changeRaw = optionalNumber(q.get("c"));
  const change = changeRaw == null ? null : Math.max(-100, Math.min(100, changeRaw));
  const spark = parseSpark(q.get("sp"));
  const line1 = clampText(q.get("l1"), 110);
  const line2 = clampText(q.get("l2"), 110);
  const whaleLine = clampText(q.get("w"), 110);

  const font = await loadFont(new URL("/og/NotoSansKR-600.woff", request.url).toString());
  if (!font) {
    return Response.redirect(new URL("/brand/og-1200x630.png?v=2", request.url).toString(), 302);
  }

  const changeText =
    change == null
      ? ""
      : `${change > 0 ? "+" : ""}${change.toFixed(1).replace(/\.0$/, "")}%p ${lang === "en" ? "24h" : "24시간"}`;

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
          padding: "48px 56px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", fontSize: 22, letterSpacing: 5, color: MUTED }}>
            {lang === "en" ? "PREDICTION MARKET" : "예측 시장"} · CrossCheckGlobe
          </div>
          <div style={{ display: "flex", fontSize: 22, color: MUTED }}>Polymarket</div>
        </div>
        <div style={{ display: "flex", width: "100%", height: 2, background: RULE, marginTop: 20 }} />

        <div style={{ display: "flex", marginTop: 26, fontSize: title.length > 80 ? 40 : 48, fontWeight: 600, lineHeight: 1.3 }}>
          {title}
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", gap: 20, marginTop: 18 }}>
          <div style={{ display: "flex", fontSize: 86, fontWeight: 600, lineHeight: 1 }}>
            {prob == null ? "—" : `${prob.toFixed(1).replace(/\.0$/, "")}%`}
          </div>
          <div style={{ display: "flex", fontSize: 30, color: change != null && change < 0 ? ALERT : MUTED, paddingBottom: 10 }}>
            {changeText}
          </div>
        </div>

        {spark.length > 1 ? (
          <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 120, marginTop: 16 }}>
            {spark.map((value, index) => (
              <div
                key={index}
                style={{
                  display: "flex",
                  width: 14,
                  height: Math.max(4, (value / 100) * 116),
                  background: index === spark.length - 1 ? INK : "rgba(20,19,16,0.45)",
                }}
              />
            ))}
          </div>
        ) : null}

        <div style={{ display: "flex", width: "100%", height: 2, background: RULE, marginTop: 18 }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 18, fontSize: 26, color: MUTED }}>
          {line1 ? <div style={{ display: "flex" }}>{line1}</div> : null}
          {line2 ? <div style={{ display: "flex" }}>{line2}</div> : null}
          {whaleLine ? <div style={{ display: "flex", color: INK }}>{whaleLine}</div> : null}
        </div>

        <div style={{ display: "flex", marginTop: "auto", fontSize: 20, color: MUTED }}>
          {lang === "en"
            ? "Prices come from Polymarket participants. Not a call to trade."
            : "확률은 Polymarket 참여자들이 매긴 가격입니다. 매매를 권하지 않습니다."}
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [{ name: "Noto KR", data: font, weight: 600, style: "normal" }],
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    },
  );
}
