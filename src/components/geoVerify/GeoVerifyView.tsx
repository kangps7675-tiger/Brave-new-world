/**
 * 위치·시각 근거 한 덩어리 — 지구본 양피지(브라우저)와 공유 페이지 `/e/[id]`(서버)가 같이 그린다.
 * 상태·훅이 없어 서버 컴포넌트에서도 그대로 쓴다. 문장은 `lib/geoVerify/geoVerifyText.ts`에 있다.
 */

import type { GeoVerification } from "@/lib/geoVerify/geoVerify";
import {
  geoPlaceLabel,
  geoPlaceLines,
  geoTimeLabel,
  geoTimeLines,
  geoUncheckedLines,
  type GeoTone,
} from "@/lib/geoVerify/geoVerifyText";

export type GeoVerifyPalette = {
  ink: string;
  muted: string;
  rule: string;
  tone: Record<GeoTone, { bg: string; fg: string }>;
};

/** 양피지 톤 — StackItemParchment의 잉크색과 맞춘다 */
export const PARCHMENT_GEO_PALETTE: GeoVerifyPalette = {
  ink: "#2a1c0a",
  muted: "#5c4020",
  rule: "rgba(107,74,34,0.25)",
  tone: {
    strong: { bg: "#1F4630", fg: "#F2EFE6" },
    ok: { bg: "#3d2a12", fg: "#F3E6C8" },
    weak: { bg: "#d9c79d", fg: "#3d2a12" },
    bad: { bg: "#7A2418", fg: "#FBF3E2" },
  },
};

type Props = {
  v: GeoVerification;
  /** 원 출처 이름 (Liveuamap·UKMTO·매체명) */
  sourceName: string;
  lang: "ko" | "en";
  palette?: GeoVerifyPalette;
};

function Row({
  head,
  badge,
  tone,
  lines,
  palette,
}: {
  head: string;
  badge: string;
  tone: GeoTone;
  lines: string[];
  palette: GeoVerifyPalette;
}) {
  const t = palette.tone[tone];
  return (
    <div className="space-y-0.5">
      <p className="flex flex-wrap items-center gap-2 text-micro font-semibold" style={{ color: palette.muted }}>
        <span>{head}</span>
        <span
          className="rounded-sm px-1.5 py-px text-micro font-semibold"
          style={{ background: t.bg, color: t.fg }}
          data-geo-tone={tone}
        >
          {badge}
        </span>
      </p>
      {lines.length > 0 ? (
        <ul className="space-y-0.5 text-micro leading-relaxed" style={{ color: palette.ink }}>
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function GeoVerifyView({ v, sourceName, lang, palette = PARCHMENT_GEO_PALETTE }: Props) {
  const en = lang === "en";
  const place = geoPlaceLabel(v.place.level, lang);
  const time = geoTimeLabel(v.time.level, lang);
  const unchecked = geoUncheckedLines(v, lang);
  return (
    <section
      aria-label={en ? "How place and time were checked" : "위치·시각 근거"}
      className="space-y-2"
      data-geo-verify
      data-geo-place={v.place.level}
      data-geo-time={v.time.level}
    >
      <p className="text-micro font-semibold uppercase tracking-wide" style={{ color: palette.muted }}>
        {en ? "How place and time were checked" : "위치·시각 근거"}
      </p>
      <Row
        head={en ? "Place" : "위치"}
        badge={place.text}
        tone={place.tone}
        lines={geoPlaceLines(v, sourceName, lang)}
        palette={palette}
      />
      <Row
        head={en ? "Time" : "시각"}
        badge={time.text}
        tone={time.tone}
        lines={geoTimeLines(v, sourceName, lang)}
        palette={palette}
      />
      {unchecked.length > 0 ? (
        <div className="space-y-0.5">
          <p className="text-micro font-semibold" style={{ color: palette.muted }}>
            {en ? "Not checked automatically" : "자동으로 대조하지 못한 것"}
          </p>
          <ul className="space-y-0.5 text-micro leading-relaxed" style={{ color: palette.muted }}>
            {unchecked.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
