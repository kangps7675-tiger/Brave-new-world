/**
 * 교차확인 — NASA FIRMS(위성 열감지)와 보도/사건이 실제로 겹치는 지점만 찾는다.
 *
 * 2026-12-27 필성 지시:
 *  · 「교차확인 (선택적·과장 금지)」 — FIRMS와 보도/UCDP 사건이 반경 25km · 24시간 안에
 *    겹치는 지점에만, 요란한 애니메이션 없이 아주 얇은(0.75px) 반투명 아이보리/금색 링 하나.
 *  · 「없는 데이터로 가짜 교차확인 0건」 — 겹치는 쌍이 없으면 그냥 빈 배열이다.
 *
 * 순수 계산만 둔다(네트워크·DOM 없음). UCDP는 이 저장소에 실데이터가 없어 넣지 않았다
 * (sourceCatalog blocked · 데모 15건) — 실제로 있는 보도 클러스터(conflict-event)하고만 겹친다.
 */

export const FIRMS_CROSSCHECK_RADIUS_KM = 25;
export const FIRMS_CROSSCHECK_WINDOW_HOURS = 24;
const EARTH_RADIUS_KM = 6371.0088;

export type CrossCheckFireInput = {
  id: string;
  lat: number;
  lng: number;
  acqDate: string | null;
  acqTime: string | null;
  frp?: number | null;
};

export type CrossCheckEventInput = {
  id: string;
  lat: number;
  lng: number;
  /** 사건 확인 시각(ISO) — 없으면 null(겹침 판정 불가 → 제외) */
  atIso: string | null;
  category: string;
  headingKo: string;
  headingEn: string;
  title: string;
  sourceName: string | null;
  sourceUrl: string | null;
};

export type FirmsCrossCheckMatch = {
  id: string;
  fireId: string;
  eventId: string;
  /** 링을 그리는 좌표 — 열점(FIRMS) 위치 */
  lat: number;
  lng: number;
  distanceKm: number;
  hoursApart: number;
  category: string;
  headingKo: string;
  headingEn: string;
  title: string;
  sourceName: string | null;
  sourceUrl: string | null;
  acqDate: string | null;
  acqTime: string | null;
  eventAt: string | null;
};

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * FIRMS 관측 시각(UTC) — acqDate 'YYYY-MM-DD' + acqTime 'HHMM'(또는 'HHMMSS').
 * 둘 다 없거나 형식이 깨지면 null(추정하지 않는다).
 */
export function parseFirmsObservedAtMs(
  acqDate: string | null | undefined,
  acqTime: string | null | undefined,
): number | null {
  const d = (acqDate ?? "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return null;
  const t = (acqTime ?? "").trim();
  let hh = 0;
  let mm = 0;
  let ss = 0;
  if (t) {
    const tm = /^(\d{2}):?(\d{2})(?::?(\d{2}))?$/.exec(t);
    if (!tm) return null;
    hh = Number(tm[1]);
    mm = Number(tm[2]);
    ss = tm[3] ? Number(tm[3]) : 0;
    if (hh > 23 || mm > 59 || ss > 59) return null;
  }
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), hh, mm, ss);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * 실제로 겹치는 (열점 × 사건) 쌍만 — 25km · 24시간 안.
 * 같은 열점·사건 조합은 한 번만(중복 금지), 시각·좌표가 없는 입력은 지어내지 않고 건너뛴다.
 */
export function buildFirmsEventCrossChecks(
  fires: readonly CrossCheckFireInput[],
  events: readonly CrossCheckEventInput[],
  opts?: { radiusKm?: number; windowHours?: number },
): FirmsCrossCheckMatch[] {
  const radiusKm = opts?.radiusKm ?? FIRMS_CROSSCHECK_RADIUS_KM;
  const windowHours = opts?.windowHours ?? FIRMS_CROSSCHECK_WINDOW_HOURS;
  const out: FirmsCrossCheckMatch[] = [];
  const seen = new Set<string>();

  for (const fire of fires) {
    if (!Number.isFinite(fire.lat) || !Number.isFinite(fire.lng)) continue;
    const fireMs = parseFirmsObservedAtMs(fire.acqDate, fire.acqTime);
    if (fireMs == null) continue;
    for (const event of events) {
      if (!Number.isFinite(event.lat) || !Number.isFinite(event.lng)) continue;
      if (!event.atIso) continue;
      const eventMs = Date.parse(event.atIso);
      if (!Number.isFinite(eventMs)) continue;
      const hoursApart = Math.abs(eventMs - fireMs) / 3_600_000;
      if (hoursApart > windowHours) continue;
      const distanceKm = haversineKm(fire, event);
      if (distanceKm > radiusKm) continue;
      const key = `${fire.id}|${event.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: `firms-xcheck-${fire.id}-${event.id}`,
        fireId: fire.id,
        eventId: event.id,
        lat: fire.lat,
        lng: fire.lng,
        distanceKm,
        hoursApart,
        category: event.category,
        headingKo: event.headingKo,
        headingEn: event.headingEn,
        title: event.title,
        sourceName: event.sourceName,
        sourceUrl: event.sourceUrl,
        acqDate: fire.acqDate,
        acqTime: fire.acqTime,
        eventAt: event.atIso,
      });
    }
  }
  return out;
}
