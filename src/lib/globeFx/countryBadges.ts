/**
 * 지구본 나라별 속보 배지 (2027-01-02, 필성 「나라 위에 건수 배지, 배지는 전부 눌리게」).
 *
 * 속보 카드의 제목에 이름으로 나온 나라를 세어 나라 중심점에 「최근 24시간 N건」 배지를 단다.
 * 좌표가 아니라 나라 단위라서 정확한 위치가 아니다(배지 툴팁·창에 그 말을 적는다).
 * 계산은 제목 글자만 읽는다. 새 호출·번역·LLM 0건. 상태는 컴포넌트 밖 저장소에 둬서
 * 대시보드가 다시 그려지지 않는다(지도 레이어와 속보창이 구독한다).
 */
import { useSyncExternalStore } from "react";
import { nonCoordCountryIso2s } from "@/lib/dossier/nonCoordEvidence";
import { countryCentroid, countryDisplayName, type CountryLang } from "@/lib/countryCentroids";

export const COUNTRY_BADGE_WINDOW_MS = 24 * 60 * 60 * 1000;
/** 한 카드가 여러 나라를 말해도 센 나라는 이만큼까지 */
export const COUNTRY_BADGE_MAX_PER_ITEM = 3;
export const COUNTRY_BADGE_MAX = 40;

export type CountryBadgeInput = { id: string; title: string; titleEn?: string | null; at: number };

export type CountryBadge = {
  iso2: string;
  lat: number;
  lng: number;
  count: number;
  name: string;
};

/** 카드 제목에 이름으로 나온 나라 코드(원문·번역 제목 둘 다 읽는다) */
export function itemCountryCodes(item: Pick<CountryBadgeInput, "title" | "titleEn">): string[] {
  const codes = new Set<string>([
    ...nonCoordCountryIso2s(item.titleEn ?? ""),
    ...nonCoordCountryIso2s(item.title ?? ""),
  ]);
  return [...codes].slice(0, COUNTRY_BADGE_MAX_PER_ITEM);
}

export function itemMatchesCountry(item: Pick<CountryBadgeInput, "title" | "titleEn">, iso2: string): boolean {
  return itemCountryCodes(item).includes(iso2.toUpperCase());
}

export function buildCountryBadges(items: readonly CountryBadgeInput[], nowMs: number, lang: CountryLang): CountryBadge[] {
  const counts = new Map<string, number>();
  for (const it of items) {
    if (!Number.isFinite(it.at) || nowMs - it.at > COUNTRY_BADGE_WINDOW_MS || it.at - nowMs > 5 * 60 * 1000) continue;
    for (const code of itemCountryCodes(it)) counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  const out: CountryBadge[] = [];
  for (const [iso2, count] of counts) {
    const c = countryCentroid(iso2);
    if (!c) continue; // 중심점을 모르는 나라는 0,0 에 찍지 않고 뺀다
    out.push({ iso2, lat: c.lat, lng: c.lng, count, name: countryDisplayName(iso2, lang) });
  }
  return out.sort((a, b) => b.count - a.count || a.iso2.localeCompare(b.iso2)).slice(0, COUNTRY_BADGE_MAX);
}

/* ── 저장소 ───────────────────────────────────────────────── */

let badges: readonly CountryBadge[] = [];
let selected: string | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const l of [...listeners]) {
    try {
      l();
    } catch {
      /* 듣는 쪽 오류가 다른 쪽을 막지 않는다 */
    }
  }
}

function sameBadges(a: readonly CountryBadge[], b: readonly CountryBadge[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((x, i) => x.iso2 === b[i]!.iso2 && x.count === b[i]!.count && x.name === b[i]!.name);
}

export function setCountryBadges(next: readonly CountryBadge[]) {
  if (sameBadges(badges, next)) return;
  badges = next;
  // 고른 나라가 배지에서 사라지면 필터도 푼다(빈 목록에 갇히지 않게)
  if (selected && !next.some((b) => b.iso2 === selected)) selected = null;
  notify();
}

export function getCountryBadges(): readonly CountryBadge[] {
  return badges;
}

export function getSelectedBadgeCountry(): string | null {
  return selected;
}

/** 같은 나라를 다시 누르면 푼다 */
export function toggleBadgeCountry(iso2: string | null) {
  const next = iso2 && iso2 !== selected ? iso2.toUpperCase() : null;
  if (next === selected) return;
  selected = next;
  notify();
}

export function subscribeCountryBadges(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSelectedBadgeCountry(): string | null {
  return useSyncExternalStore(subscribeCountryBadges, getSelectedBadgeCountry, () => null);
}

export function resetCountryBadgesForTest() {
  badges = [];
  selected = null;
  listeners.clear();
}
