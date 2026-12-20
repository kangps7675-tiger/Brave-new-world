import type { LabelLanguage } from "@/lib/layerPrefs";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import type { StackItem } from "@/lib/incidentStack/build";
import { splitLiveuaTitleBody } from "@/lib/liveuamap/peelTitleUrls";
import { stripRawUrls } from "@/lib/parchmentText";
import { liveuaEventSourceLabel } from "@/lib/liveuamap/sourceLabel";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";

/**
 * 양피지를 닫은 뒤 사건 좌표에 남는 콜아웃 — 일반 지도(MapLibre)와 위성(세슘)이 같은 값을 쓴다.
 */
export type EventCallout = {
  id: string;
  lat: number;
  lng: number;
  /** 한 줄 제목 */
  title: string;
  /** 사건 설명 (줄여서) */
  body: string;
  /** "몇 시간 전 · 지명" 같은 머리글 */
  meta: string;
  /** 출처 라벨: Liveuamap · UKMTO · 내 케이스 */
  source: string;
  /** 사건 시각(ms). 지도 콜아웃에 시각을 적기 위해 둔다. 모르면 없다. */
  at?: number;
  /** 확인 상태(확인·유력·단독 보도·자료 없음). 지도에서 고른 것과 자동 콜아웃 모두 같은 배지를 단다. */
  status?: FlashVerdict;
};

export const CALLOUT_BODY_MAX = 170;

export function clipCalloutText(text: string, max = CALLOUT_BODY_MAX): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sentenceEnd = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("다. "), cut.lastIndexOf("。"));
  return `${(sentenceEnd > max * 0.5 ? cut.slice(0, sentenceEnd + 1) : cut).trim()}…`;
}

export function calloutAgeLabel(at: number, lang: LabelLanguage, now: number = Date.now()): string {
  const ms = now - at;
  if (!Number.isFinite(ms) || ms < 0) return "";
  const en = lang === "en";
  const m = Math.floor(ms / 60_000);
  if (m < 60) return en ? `${Math.max(1, m)} min ago` : `${Math.max(1, m)}분 전`;
  const h = Math.floor(m / 60);
  if (h < 48) return en ? `${h} h ago` : `${h}시간 전`;
  const d = Math.floor(h / 24);
  return en ? `${d} d ago` : `${d}일 전`;
}

export function calloutFromLiveua(ev: LiveuamapEvent, lang: LabelLanguage): EventCallout {
  const en = lang === "en";
  const rawTitle = en ? ev.title : ev.titleKo?.trim() || ev.title;
  const rawBody = en ? ev.body : ev.bodyKo?.trim() || ev.body;
  const peeled = splitLiveuaTitleBody(rawTitle, rawBody, ev.sourceUrl);
  const at = Date.parse(ev.publishedAt);
  const place = ev.placeLabel?.trim();
  // 지도 콜아웃에도 생 URL은 글자로 띄우지 않는다
  const titleText = stripRawUrls(peeled.title);
  const bodyText = stripRawUrls(peeled.body);
  return {
    id: ev.id,
    lat: ev.lat,
    lng: ev.lng,
    title: clipCalloutText(titleText, 70),
    body: clipCalloutText(bodyText && bodyText !== titleText ? bodyText : ""),
    meta: [Number.isFinite(at) ? calloutAgeLabel(at, lang) : "", place].filter(Boolean).join(
      " · ",
    ),
    source: liveuaEventSourceLabel(ev),
    at: Number.isFinite(at) ? at : undefined,
  };
}

export function calloutFromStackItem(item: StackItem, lang: LabelLanguage): EventCallout {
  if (item.liveua) return calloutFromLiveua(item.liveua, lang);
  const en = lang === "en";
  return {
    id: item.id,
    lat: item.lat,
    lng: item.lng,
    title: clipCalloutText(stripRawUrls(item.title), 70),
    body: clipCalloutText(stripRawUrls(item.detail ?? "")),
    meta: [calloutAgeLabel(item.at, lang), item.place].filter(Boolean).join(" · "),
    at: Number.isFinite(item.at) ? item.at : undefined,
    source:
      item.sourceLabel ??
      (item.source === "ukmto" ? "UKMTO" : item.source === "nga" ? "NGA" : item.source === "newfeeds" ? "NewFeeds" : item.source === "rss" ? "RSS" : en ? "My case" : "내 케이스"),
  };
}
