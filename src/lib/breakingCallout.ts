import type { StackItem } from "@/lib/incidentStack/build";
import { calloutFromLiveua, calloutFromStackItem, type EventCallout } from "@/lib/eventCallout";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { isCityFallText } from "@/lib/cityFallFlash";
import { isMajorConfirmedStrike } from "@/lib/liveuamap/majorStrike";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";

/**
 * 새 속보가 들어오면 그 위치에 콜아웃을 자동으로 띄우는 규칙 (순수 코드, 화면은 훅이 맡는다).
 *
 * 지구본이 더러워지지 않게 지키는 것
 * - 새 속보만: 화면을 열 때 이미 있던 속보는 띄우지 않는다(기준선). 그 뒤 새로 들어온 것만 후보다.
 * - 중요도 기준 이상만: 피해가 확인된 큰 타격(majorStrike), 선박 피격(UKMTO·NGA), 뉴스로 들어온 도시 함락(cityFallFlash)만.
 *   나머지는 지도 점으로만 남는다.
 * - 동시에 하나만: 나머지는 대기하고, 대기는 3개까지. 가까운 곳(250km 안)의 속보는 새 콜아웃 대신 "같은 지역 N건 더"로 합친다.
 * - 보여 주는 시간은 15초. 누르면 바로 닫히고, 사용자가 지구본을 만지는 동안과 직후(2.5초)에는 띄우지 않는다.
 * - 사용자가 직접 연 콜아웃은 덮지 않는다.
 */

export const BREAKING_FRESH_MS = 60 * 60_000;
export const BREAKING_SHOW_MS = 15_000;
export const BREAKING_QUIET_MS = 2_500;
export const BREAKING_MERGE_KM = 250;
export const BREAKING_QUEUE_MAX = 3;

export type BreakingCandidate = { id: string; at: number; lat: number; lng: number; callout: EventCallout };

/** 콜아웃으로 띄울 만큼 중요한 속보 후보 — 큰 타격(Liveuamap)과 선박 피격(UKMTO·NGA) */
/** 뉴스(RSS) 속보가 전선 도시 함락을 말하는가 — 원문 제목과 번역 제목 중 하나만 맞으면 된다 */
export function isCityFallNewsItem(it: StackItem): boolean {
  if (it.source !== "rss") return false;
  const body = `${it.detailEn ?? ""} ${it.detail ?? ""}`;
  const titles = [it.titleEn, it.title].filter((t): t is string => Boolean(t));
  return titles.some((t) => isCityFallText(t, `${t} ${body}`));
}

/** 콜아웃으로 띄울 만큼 중요한 속보 후보 — 큰 타격(Liveuamap)·선박 피격(UKMTO·NGA)·뉴스의 도시 함락 */
export function breakingCandidates(
  liveua: readonly LiveuamapEvent[],
  ships: readonly StackItem[],
  lang: LabelLanguage,
  news: readonly StackItem[] = [],
): BreakingCandidate[] {
  const out: BreakingCandidate[] = [];
  for (const ev of liveua) {
    const at = Date.parse(ev.publishedAt);
    if (!Number.isFinite(at) || !Number.isFinite(ev.lat) || !Number.isFinite(ev.lng)) continue;
    if (!isMajorConfirmedStrike(ev)) continue;
    out.push({ id: ev.id, at, lat: ev.lat, lng: ev.lng, callout: calloutFromLiveua(ev, lang) });
  }
  for (const it of ships) {
    if (it.source !== "ukmto" && it.source !== "nga") continue;
    if (!Number.isFinite(it.at) || !Number.isFinite(it.lat) || !Number.isFinite(it.lng)) continue;
    out.push({ id: it.id, at: it.at, lat: it.lat, lng: it.lng, callout: calloutFromStackItem(it, lang) });
  }
  for (const it of news) {
    if (!isCityFallNewsItem(it)) continue;
    if (!Number.isFinite(it.at) || !Number.isFinite(it.lat) || !Number.isFinite(it.lng)) continue;
    if (out.some((c) => c.id === it.id)) continue;
    out.push({ id: it.id, at: it.at, lat: it.lat, lng: it.lng, callout: calloutFromStackItem(it, lang) });
  }
  return out;
}

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const r = Math.PI / 180;
  const dLat = (bLat - aLat) * r;
  const dLng = (bLng - aLng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLng / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

type Slot = { cand: BreakingCandidate; more: number };
export type BreakingAction = { type: "show"; callout: EventCallout } | { type: "hide"; id: string };

const withMore = (c: EventCallout, more: number, lang: LabelLanguage): EventCallout =>
  more > 0 ? { ...c, meta: [c.meta, lang === "en" ? `${more} more nearby` : `같은 지역 ${more}건 더`].filter(Boolean).join(" · ") } : c;

export function createBreakingTracker(lang: LabelLanguage = "ko") {
  let known: Set<string> | null = null;
  const queue: Slot[] = [];
  let current: (Slot & { shownAt: number; shownMore: number }) | null = null;
  let quietUntil = 0;

  const near = (s: Slot, c: BreakingCandidate) => distanceKm(s.cand.lat, s.cand.lng, c.lat, c.lng) <= BREAKING_MERGE_KM;

  return {
    /** 현재 속보 목록을 넣는다. 처음 한 번은 기준선이라 띄우지 않는다 */
    ingest(cands: readonly BreakingCandidate[], now: number) {
      if (known === null) {
        known = new Set(cands.map((c) => c.id));
        return;
      }
      for (const c of [...cands].sort((a, b) => a.at - b.at)) {
        if (known.has(c.id)) continue;
        known.add(c.id);
        if (now - c.at > BREAKING_FRESH_MS) continue;
        if (current && near(current, c)) current.more += 1;
        else {
          const q = queue.find((s) => near(s, c));
          if (q) q.more += 1;
          else if (queue.length < BREAKING_QUEUE_MAX) queue.push({ cand: c, more: 0 });
        }
      }
    },
    /** 사용자가 지구본을 만졌다 — 잠시 새 콜아웃을 미룬다 */
    touched(now: number) {
      quietUntil = now + BREAKING_QUIET_MS;
    },
    /** 사용자가 자동 콜아웃을 직접 닫았다 */
    closed(id: string) {
      if (current?.cand.id === id) current = null;
    },
    /** 주기적으로 부른다. 지금 해야 할 일(보이기·숨기기)이 있으면 돌려준다. foreign=사용자가 직접 연 콜아웃이 떠 있음 */
    tick(now: number, ctx: { foreign: boolean }): BreakingAction | null {
      if (current) {
        if (now - current.shownAt >= BREAKING_SHOW_MS) {
          const id = current.cand.id;
          current = null;
          return { type: "hide", id };
        }
        if (current.more !== current.shownMore && !ctx.foreign) {
          current.shownMore = current.more;
          return { type: "show", callout: withMore(current.cand.callout, current.more, lang) };
        }
        return null;
      }
      if (queue.length === 0 || ctx.foreign || now < quietUntil) return null;
      const next = queue.shift()!;
      current = { ...next, shownAt: now, shownMore: next.more };
      return { type: "show", callout: withMore(next.cand.callout, next.more, lang) };
    },
    /** 테스트·진단용 */
    state: () => ({ current: current?.cand.id ?? null, queued: queue.map((q) => q.cand.id) }),
  };
}
