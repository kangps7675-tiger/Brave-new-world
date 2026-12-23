/**
 * 웹 심층 보고서의 곁가지 자료 — 사진과 그래프.
 *
 * 여기서 만드는 값은 전부 **이미 받아 둔 실제 자료**에서만 나온다.
 *  - 사진: 사안과 같은 사건을 다룬 RSS 기사의 `imageUrl`과 NASA GIBS 위성 장면.
 *    CSIS·ISW·38North처럼 재전시가 막힌 호스트(`isCrinkBlockedImageHost`)는 절대 싣지 않는다.
 *  - 그래프: GDELT 30일 보도 비중(`/api/conflict-trends`)과 교차 확인 5축 상태.
 * 자료가 없으면 그리지 않고 "추세 자료 없음"이라고 적는다. 빈 좌표를 0으로 채우지 않는다.
 */

import { isCrinkBlockedImageHost } from "@/data/crinkSourceRegistry";
import type { TrendPayload, TrendSeries } from "@/lib/conflictTrends";
import type { ClaimMatrixRow } from "@/lib/dossierClaims";
import { isPlausibleArticleImageUrl } from "@/lib/news/imageUrl";
import { photoSubjectMatches } from "@/lib/news/relatedPhoto";
import type { NewsStreamItem } from "@/lib/news/types";
import { resolveCombatTheaterAt } from "@/lib/theaterCombat";

/* ── 사진 ─────────────────────────────────────────────────── */

export type RssPhoto = {
  url: string;
  /** 사진을 실은 매체 */
  org: string;
  /** 기사 제목 */
  title: string;
  /** 기사 주소 — 캡션에서 원문으로 보낸다 */
  articleUrl: string;
  /** ISO 시각 */
  at: string | null;
  /** 기사 사진이라는 표시 — 현장 확인 사진이 아니다 */
  note: { ko: string; en: string };
};

/**
 * 다시 올리면 안 되는 호스트인가.
 * URL이 http(s)가 아니거나 호스트를 읽을 수 없으면 싣지 않는다(빈 그림보다 안전하다).
 * 로고·배너·워터마크 스톡 미리보기(`isPlausibleArticleImageUrl`)도 여기서 같이 막는다 —
 * 기사 사진 자리를 거치는 길이 여러 갈래라 마지막 한 곳에서 다시 본다.
 */
export function photoUrlAllowed(url: string): boolean {
  if (!isPlausibleArticleImageUrl(url)) return false;
  try {
    const host = new URL(url).hostname;
    if (!host || host === "localhost") return false;
    return !isCrinkBlockedImageHost(host);
  } catch {
    return false;
  }
}

const PHOTO_NOTE = { ko: "기사 참고 사진 · 현장 직접 확인 아님", en: "Article image · not verified as on-site" };

/**
 * 사건 파일이 판정에 쓴 기사들의 사진을 모은다.
 * 기사 주소로 RSS 글을 찾아 `imageUrl`만 쓰고, 우리 서버에 복사하지 않는다.
 *
 * `subject`를 넘기면 그 사안과 핵심어가 맞는 기사만 남긴다. 판정에 쓴 기사 목록은
 * "같은 지역·같은 행동" 수준으로 넓게 잡히므로(교차 확인은 넓은 쪽이 맞다), 사진은
 * 한 번 더 좁혀야 다른 사건 사진이 보고서에 앉지 않는다.
 */
export function rssPhotosFor(
  articleUrls: readonly string[],
  pool: readonly NewsStreamItem[],
  limit = 3,
  subject?: { text: string },
): RssPhoto[] {
  const byUrl = new Map<string, NewsStreamItem>();
  for (const row of pool) {
    if (row.link && !byUrl.has(row.link)) byUrl.set(row.link, row);
  }
  const out: RssPhoto[] = [];
  const seen = new Set<string>();
  for (const url of articleUrls) {
    const item = byUrl.get(url);
    if (!item) continue;
    if (subject && !photoSubjectMatches(subject.text, `${item.title} ${item.titleKo ?? ""} ${item.summary ?? ""}`)) {
      continue;
    }
    const image = (item.imageUrl ?? "").trim();
    if (!photoUrlAllowed(image) || seen.has(image)) continue;
    seen.add(image);
    out.push({
      url: image,
      org: (item.publisher || item.source || "").trim(),
      title: (item.titleKo?.trim() || item.title || "").trim(),
      articleUrl: item.link,
      at: item.pubDate ? item.pubDate : null,
      note: PHOTO_NOTE,
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** 사진 아래 캡션 — 매체와 시각. 값이 없으면 그 자리를 비운다 */
export function photoCaption(photo: RssPhoto): string {
  const parts = [photo.org, photo.at ? photo.at.slice(0, 10) : ""].filter(Boolean);
  return parts.join(" · ");
}

/* ── 추세 그래프 ──────────────────────────────────────────── */

export type TrendTarget = {
  /** `/api/conflict-trends`에 넘길 scope */
  scope: "world" | "fronts";
  /** payload에서 고를 시리즈 id */
  seriesId: string;
  /** 그래프 제목 */
  label: { ko: string; en: string };
};

const THEATER_SERIES: Record<string, { id: string; ko: string; en: string }> = {
  "russia-ukraine": { id: "front-ru", ko: "우크라이나·러시아 전선", en: "Ukraine / Russia front" },
  "middle-east": { id: "front-me", ko: "중동·홍해 전선", en: "Middle East / Red Sea front" },
  "china-taiwan": { id: "front-tw", ko: "대만해협·남중국해", en: "Taiwan Strait / South China Sea" },
  korea: { id: "front-kr", ko: "한반도", en: "Korean Peninsula" },
};

/**
 * 사건 좌표가 속한 전선의 30일 보도 추세를 고른다.
 * 전선 밖이면 전 세계 시리즈를 쓴다 — 사건과 무관한 전선 그래프를 붙이지 않는다.
 */
export function trendTargetFor(lat: number, lng: number): TrendTarget {
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    const theater = resolveCombatTheaterAt(lat, lng);
    const row = theater ? THEATER_SERIES[theater] : null;
    if (row) return { scope: "fronts", seriesId: row.id, label: { ko: row.ko, en: row.en } };
  }
  return { scope: "world", seriesId: "world", label: { ko: "전 세계 교전 보도", en: "World conflict coverage" } };
}

/** payload에서 시리즈를 찾는다. 없으면 null — 화면은 "추세 자료 없음" */
export function pickTrendSeries(payload: TrendPayload | null, target: TrendTarget): TrendSeries | null {
  if (!payload || !Array.isArray(payload.series)) return null;
  const found = payload.series.find((s) => s.id === target.seriesId);
  if (!found) return null;
  const observed = found.days.filter((d) => d.sharePct != null && Number.isFinite(d.sharePct));
  if (observed.length < 3) return null;
  return found;
}

export type TrendChartPoint = { day: string; value: number };

/**
 * 그래프에 찍을 점. 값이 없는 날은 빼지 않고 `null`로 남겨 선을 끊는다.
 * (0으로 채우면 없던 바닥이 생긴다.)
 */
export function trendChartPoints(series: TrendSeries): Array<TrendChartPoint | null> {
  return series.days.map((d) =>
    d.sharePct != null && Number.isFinite(d.sharePct) ? { day: d.day, value: d.sharePct } : null,
  );
}

/** 그래프 아래 한 줄 — 무엇을 그린 것인지, 숫자를 어떻게 읽는지 */
export function trendNote(series: TrendSeries, en: boolean): string {
  const avg = series.avgSharePct;
  const change = series.change7dPct;
  if (en) {
    const avgText = avg == null ? "no average available" : `average ${avg.toFixed(2)}% of all GDELT coverage`;
    const changeText =
      change == null ? "no 7-day comparison" : `last 7 days ${change >= 0 ? "up" : "down"} ${Math.abs(change).toFixed(0)}%`;
    return `GDELT daily share of all coverage that matched this front, ${series.observedDays} days with data. ${avgText}, ${changeText}. Share, not raw article count.`;
  }
  const avgText = avg == null ? "평균을 낼 날이 없음" : `전체 보도 대비 평균 ${avg.toFixed(2)}%`;
  const changeText =
    change == null ? "7일 비교 없음" : `최근 7일 ${change >= 0 ? "상승" : "하락"} ${Math.abs(change).toFixed(0)}%`;
  return `이 전선이 GDELT 전체 보도에서 차지한 날별 비중입니다. 값이 있는 날 ${series.observedDays}일, ${avgText}, ${changeText}. 기사 원건수가 아니라 비중입니다.`;
}

/* ── 교차 확인 막대 ───────────────────────────────────────── */

export type SignalBar = { label: string; status: ClaimMatrixRow["status"]; note: string };

/** 5축 교차 신호 — 표의 행을 그대로 막대로 옮긴다. 없는 행은 만들지 않는다 */
export function signalBars(rows: readonly ClaimMatrixRow[]): SignalBar[] {
  return rows.slice(0, 6).map((row) => ({ label: row.claim, status: row.status, note: row.summary }));
}

export function signalTone(status: ClaimMatrixRow["status"]): "confirmed" | "likely" | "nodata" {
  return status === "confirmed" ? "confirmed" : status === "likely" ? "likely" : "nodata";
}
