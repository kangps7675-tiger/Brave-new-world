/**
 * 속보 이벤트의 출처 표기 — 화면에서 "Liveuamap"으로 뭉뚱그리지 않기 위한 한 곳.
 *
 * Liveuamap 유료 API가 비면 같은 모양의 이벤트가 텔레그램 공개 채널과 mapa.ua 집계에서 온다.
 * 셋을 구분해 적어야 방문자가 근거를 따라갈 수 있다. 원문 링크도 같이 돌려준다.
 */

import type { LiveuamapEvent } from "@/lib/liveuamap/types";
import type { LabelLanguage } from "@/lib/layerPrefs";

export function liveuaEventOrigin(ev: Pick<LiveuamapEvent, "origin">): "liveuamap" | "telegram" | "mapa" {
  return ev.origin ?? "liveuamap";
}

/** 텔레그램 채널 표기 — `Telegram · @kpszsu` */
export function liveuaEventSourceLabel(
  ev: Pick<LiveuamapEvent, "origin" | "viaSource" | "sourceUrl" | "tags" | "affiliation">,
  lang: LabelLanguage = "ko",
): string {
  const origin = liveuaEventOrigin(ev);
  if (origin === "mapa") return "mapa.ua";
  if (origin === "telegram") {
    const via = ev.viaSource?.trim() || channelFromUrl(ev.sourceUrl);
    const base = via ? `Telegram · ${via}` : "Telegram";
    const tag = affiliationLabel(ev.affiliation, lang);
    return tag ? `${base} · ${tag}` : base;
  }
  return "Liveuamap";
}

/** 국영·당사자 표시 — 독립 보도가 아님을 출처 옆에 밝힌다 */
export function affiliationLabel(
  affiliation: LiveuamapEvent["affiliation"] | undefined,
  lang: LabelLanguage,
): string | null {
  if (affiliation === "state-media") return lang === "en" ? "state media" : "국영 매체";
  if (affiliation === "official") return lang === "en" ? "official statement" : "당사자 발표";
  return null;
}

function channelFromUrl(url: string | undefined): string {
  const m = /^https?:\/\/t\.me\/([A-Za-z0-9_]+)/i.exec(url ?? "");
  return m ? `@${m[1]}` : "";
}

/**
 * 어디서 옮겨 온 속보인지 한 줄로. 뉴스에서 가져왔으면 null.
 * 지도에서 본 방문자가 "Liveuamap이 확인한 좌표"로 오해하지 않게 한다.
 */
export function liveuaEventOriginNote(
  ev: Pick<LiveuamapEvent, "origin" | "viaSource" | "placeLabel" | "affiliation">,
  lang: LabelLanguage,
): string | null {
  const origin = liveuaEventOrigin(ev);
  const place = ev.placeLabel?.trim();
  if (origin === "telegram") {
    const tag =
      ev.affiliation === "state-media"
        ? lang === "en"
          ? " · state-run channel, not counted as independent reporting"
          : " · 국영 매체 채널이라 독립 보도로 세지 않음"
        : ev.affiliation === "official"
          ? lang === "en"
            ? " · party's own statement, not counted as independent reporting"
            : " · 당사자 발표라 독립 보도로 세지 않음"
          : "";
    return lang === "en"
      ? `Moved from a public Telegram post${place ? ` · place named in the post: ${place}` : ""} · not independently verified${tag}`
      : `텔레그램 공개 채널 글에서 옮김${place ? ` · 글에 적힌 지명: ${place}` : ""} · 별도 확인 전${tag}`;
  }
  if (origin === "mapa") {
    return lang === "en"
      ? "mapa.ua nightly aggregate · no hit coordinates published"
      : "mapa.ua 야간 집계 · 피격 지점 좌표는 원문에 없음";
  }
  return null;
}

/** 좌표가 실제로 있는지 — mapa.ua 집계처럼 지점을 주지 않는 속보는 좌표가 없다 */
export function hasEventPoint(ev: Pick<LiveuamapEvent, "lat" | "lng">): boolean {
  return Number.isFinite(ev.lat) && Number.isFinite(ev.lng);
}
