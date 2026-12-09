import type { MilitaryAircraft, MilitaryOpRole } from "@/data/geoTypes";
import type { ExerciseActor, MilitaryExercise } from "@/lib/militaryExercises";
import type { CountryId } from "./types";

/**
 * 인물의 말과 대조할 물리 움직임.
 *
 * 새로 수집하지 않는다. 지구본이 이미 쓰는 주소 네 곳에서 받아
 * 이 나라와 관계있는 것만 고른다: 군용기(ADS-B), 군사훈련, 해상 피격(UKMTO), 야간 공습(mapa.ua).
 * 어느 것도 "이 나라가 저질렀다"고 단정하지 않는다. 잡힌 것과 잡히지 않은 것만 적는다.
 */

export type AirspaceBox = { s: number; w: number; n: number; e: number };

/**
 * 나라별 영공 상자. 국경에 딱 맞추지 않고 넓게 잡았다.
 * 국경 밖 공해·영공에서 순항하는 기체까지 들어와야 "주변 움직임"이 보인다.
 * NATO는 회원국이 30개라 상자를 두지 않는다(훈련 자료만 쓴다).
 */
export const AIRSPACE_BOX: Partial<Record<CountryId, AirspaceBox>> = {
  us: { s: 24, w: -125, n: 50, e: -66 },
  kr: { s: 33, w: 124.5, n: 38.7, e: 131 },
  jp: { s: 24, w: 122, n: 46, e: 146 },
  cn: { s: 18, w: 73, n: 54, e: 135 },
  ru: { s: 41, w: 19, n: 82, e: 170 },
  ir: { s: 25, w: 44, n: 40, e: 63.5 },
  il: { s: 29.4, w: 34.2, n: 33.4, e: 35.9 },
  sa: { s: 16, w: 34.5, n: 32.2, e: 55.7 },
  ae: { s: 22.6, w: 51.5, n: 26.1, e: 56.4 },
  tr: { s: 35.8, w: 25.6, n: 42.1, e: 44.8 },
  in: { s: 8, w: 68, n: 35.5, e: 97.4 },
  uk: { s: 49.8, w: -8.7, n: 60.9, e: 2 },
  fr: { s: 41.3, w: -5.2, n: 51.1, e: 9.6 },
  de: { s: 47.2, w: 5.8, n: 55.1, e: 15.1 },
};

/** 훈련 자료의 행위자 코드와 조직도 나라를 잇는다. 코드가 없는 나라는 훈련 자료를 쓰지 않는다 */
export const EXERCISE_ACTORS: Partial<Record<CountryId, ExerciseActor[]>> = {
  us: ["us"],
  kr: ["rok"],
  jp: ["jp"],
  cn: ["cn"],
  ru: ["ru"],
  ir: ["ir"],
  nato: ["nato"],
};

/**
 * 해상 피격(UKMTO) 위치 문구와 나라를 잇는다.
 * UKMTO는 "IO"(인도양 관구)처럼 큰 구역만 주고, 실제 위치는 place 문구에 있다.
 * 문구에 이 나라 바다 이름이 들어 있을 때만 그 나라 사건으로 센다.
 */
export const STRIKE_PLACES: Partial<Record<CountryId, string[]>> = {
  ir: ["hormuz", "persian gulf", "arabian gulf"],
  ae: ["hormuz", "gulf of oman", "arabian gulf"],
  sa: ["red sea", "jeddah", "yanbu", "saudi"],
  il: ["red sea", "eilat", "israel"],
};

/** 지금 잡힌 군용기 수. `core`는 정찰·급유·수송·전투만 센 값이다 */
export type AirspaceCount = { total: number; core: number };

const CORE_ROLES = new Set<MilitaryOpRole>(["recon", "tanker", "transport", "combat"]);

export function countAircraftInBox(
  aircraft: readonly Pick<MilitaryAircraft, "lat" | "lng" | "role">[],
  box: AirspaceBox | null | undefined,
): AirspaceCount {
  if (!box) return { total: 0, core: 0 };
  let total = 0;
  let core = 0;
  for (const plane of aircraft) {
    if (!Number.isFinite(plane.lat) || !Number.isFinite(plane.lng)) continue;
    if (plane.lat < box.s || plane.lat > box.n || plane.lng < box.w || plane.lng > box.e) continue;
    total += 1;
    if (plane.role && CORE_ROLES.has(plane.role)) core += 1;
  }
  return { total, core };
}

const DAY = 86_400_000;

function stampOf(exercise: MilitaryExercise): number {
  for (const value of [exercise.startsAt, exercise.announcedAt, exercise.endsAt]) {
    if (!value) continue;
    const time = Date.parse(value.length <= 10 ? `${value}T00:00:00Z` : value);
    if (Number.isFinite(time)) return time;
  }
  return Number.NaN;
}

/** 이 나라가 행위자로 들어간 훈련. 최근 것부터 */
export function exercisesForCountry(
  exercises: readonly MilitaryExercise[],
  country: CountryId,
  opts: { days: number; now: number },
): MilitaryExercise[] {
  const actors = EXERCISE_ACTORS[country];
  if (!actors || actors.length === 0) return [];
  return exercises
    .filter((exercise) => exercise.actors.some((actor) => actors.includes(actor)))
    .filter((exercise) => {
      const stamp = stampOf(exercise);
      return Number.isFinite(stamp) && opts.now - stamp <= opts.days * DAY;
    })
    .sort((a, b) => stampOf(b) - stampOf(a));
}

/** 화면이 쓰는 해상 피격 사건의 최소 모양. `/api/strikes` 목록에서 이만큼만 받는다 */
export type StrikeLike = {
  incident: {
    id: string;
    occurredAt: string;
    place?: string | null;
    region?: string | null;
    typeName?: string | null;
    lat?: number | null;
    lng?: number | null;
  };
};

export function strikesForCountry(
  strikes: readonly StrikeLike[],
  country: CountryId,
  opts: { days: number; now: number },
): StrikeLike[] {
  const places = STRIKE_PLACES[country];
  if (!places || places.length === 0) return [];
  return strikes
    .filter((row) => {
      const hay = `${row.incident.place ?? ""} ${row.incident.region ?? ""}`.toLowerCase();
      return places.some((place) => hay.includes(place));
    })
    .filter((row) => {
      const time = Date.parse(row.incident.occurredAt);
      return Number.isFinite(time) && opts.now - time <= opts.days * DAY;
    });
}

/** mapa.ua 야간 공격 한 밤. 발사·격추 대수가 공식 발표로 있는 밤만 값이 들어온다 */
export type DroneNight = {
  day: string;
  launched: number | null;
  shotDown: number | null;
  totalObjects?: number | null;
};

export function lastDroneNight(payload: unknown): DroneNight | null {
  const nights = (payload as { mapa?: { nights?: unknown } } | null)?.mapa?.nights;
  if (!Array.isArray(nights) || nights.length === 0) return null;
  for (let index = nights.length - 1; index >= 0; index -= 1) {
    const row = nights[index] as Partial<DroneNight> | null;
    if (!row || typeof row.day !== "string") continue;
    return {
      day: row.day,
      launched: typeof row.launched === "number" ? row.launched : null,
      shotDown: typeof row.shotDown === "number" ? row.shotDown : null,
      totalObjects: typeof row.totalObjects === "number" ? row.totalObjects : null,
    };
  }
  return null;
}

export type CountrySignals = {
  country: CountryId;
  /** 받은 시각(ISO). 화면에 "지금"이라고 쓸 때 쓴다 */
  fetchedAt: string;
  aircraft: AirspaceCount | null;
  exercises: MilitaryExercise[];
  strikes: StrikeLike[];
  drone: DroneNight | null;
};

export type SignalState = "loading" | "ok" | "failed";

const CACHE_TTL_MS = 5 * 60_000;
const cache = new Map<CountryId, { at: number; value: Promise<CountrySignals | null> }>();

function json<T>(url: string): Promise<T> {
  return fetch(url, { cache: "no-store" }).then((res) => {
    if (!res.ok) throw new Error(String(res.status));
    return res.json() as Promise<T>;
  });
}

/**
 * 한 나라의 물리 움직임을 모은다. 인물 칸을 열 때만 부른다.
 * 한 주소라도 실패하면 그 갈래만 비운다. 전부 실패하면 null.
 */
export async function fetchCountrySignals(
  country: CountryId,
  opts: { days: number; now: number },
): Promise<CountrySignals | null> {
  const box = AIRSPACE_BOX[country];
  const [aircraft, exercises, strikes, drone] = await Promise.allSettled([
    box ? json<{ aircraft?: MilitaryAircraft[] }>("/api/adsb-mil?max=400&scope=all") : Promise.reject(new Error("no box")),
    EXERCISE_ACTORS[country] ? json<{ exercises?: MilitaryExercise[] }>("/api/military-exercises") : Promise.reject(new Error("no actor")),
    STRIKE_PLACES[country] ? json<{ strikes?: StrikeLike[] }>("/api/strikes?days=90&limit=20") : Promise.reject(new Error("no water")),
    country === "ru" ? json<unknown>("/api/drone-attacks") : Promise.reject(new Error("not ukraine")),
  ]);

  const okAny = [aircraft, exercises, strikes, drone].some((r) => r.status === "fulfilled");
  if (!okAny) return null;

  const fleet = aircraft.status === "fulfilled" ? (aircraft.value.aircraft ?? []) : [];
  const exerciseRows = exercises.status === "fulfilled" ? (exercises.value.exercises ?? []) : [];
  const strikeRows = strikes.status === "fulfilled" ? (strikes.value.strikes ?? []) : [];

  return {
    country,
    fetchedAt: new Date().toISOString(),
    aircraft: aircraft.status === "fulfilled" ? countAircraftInBox(fleet, box) : null,
    exercises: exercisesForCountry(exerciseRows, country, opts),
    strikes: strikesForCountry(strikeRows, country, { days: 90, now: opts.now }),
    drone: drone.status === "fulfilled" ? lastDroneNight(drone.value) : null,
  };
}

/** 칸을 닫았다 열어도 5분 안에는 다시 받지 않는다 */
export function loadCountrySignals(country: CountryId, opts: { days: number; now: number }): Promise<CountrySignals | null> {
  const hit = cache.get(country);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  const value = fetchCountrySignals(country, opts).catch(() => null);
  cache.set(country, { at: Date.now(), value });
  return value;
}

/** 테스트가 캐시를 비울 때 쓴다 */
export function resetCountrySignalCache(): void {
  cache.clear();
}
