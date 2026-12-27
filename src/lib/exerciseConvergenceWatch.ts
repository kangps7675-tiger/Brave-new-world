/**
 * 훈련 연장 · 다중 축 수렴 관측 (Exercise extension & multi-axis convergence watch).
 *
 * 2026-12-25 지시: 특정 국가·분쟁만 하드코딩하지 않고 **지구 어디서든** 같은 규칙으로 감지한다.
 *
 * 규칙(결정론·순수 함수, LLM 0)
 *  1) 지리 클러스터: 좌표가 있는 신호를 하버사인 거리 `radiusKm`(기본 600km)로 이어 묶는다.
 *     롤링 시간창 `windowHours`(기본 72시간) 밖의 신호는 뺀다.
 *  2) 훈련 연장(`exerciseExtended`): 종료 예정일(`endsAt`)이 지났는데
 *     종료·철수 확인(`endedConfirmed`)이 없고 기록이 아직 `active`로 남아 있는 훈련.
 *  3) 다중 축 수렴: 같은 클러스터 안에 서로 다른 **사실 축**이 `minAxes`(기본 3)개 이상 동시에 활성.
 *     축 — `exercise_notice`(훈련 공지) · `navarea_hazard`(해상 항행경고) ·
 *          `force_concentration`(군용기·군함 밀집) · `official_warning`(공식 경고·대피·영공폐쇄) ·
 *          `launch_hazard`(발사·탄착 위험 공지)
 *  4) 트리거: `exerciseExtended` 이거나 `axisCount >= minAxes`.
 *
 * 지키는 선
 *  - 「침공 임박」·「전쟁 확률」 같은 예측 문구를 만들지 않는다. 관측 사실과 축 이름만 적는다.
 *  - 클러스터 중심 좌표·이름은 **신호 데이터에서만** 파생한다. 나라 이름을 지어 넣지 않는다.
 *  - 활성 관측이 없으면 빈 배열 — 가짜 경보 0건.
 *
 * 순수 함수만 둔다(React·네트워크 없음).
 */

export type ConvergenceAxisId =
  | "exercise_notice"
  | "navarea_hazard"
  | "force_concentration"
  | "official_warning"
  | "launch_hazard";

export const CONVERGENCE_AXIS_LABEL: Record<ConvergenceAxisId, { ko: string; en: string }> = {
  exercise_notice: { ko: "훈련 공지", en: "Exercise notice" },
  navarea_hazard: { ko: "항행경고", en: "NAVAREA warning" },
  force_concentration: { ko: "군용기·군함 밀집", en: "Force concentration" },
  official_warning: { ko: "공식 경고", en: "Official warning" },
  launch_hazard: { ko: "발사·탄착 위험", en: "Launch / impact hazard" },
};

export const CONVERGENCE_DEFAULTS = {
  /** 클러스터 반경(km) — 이 거리 안의 신호를 한 권역으로 본다 */
  radiusKm: 600,
  /** 롤링 시간창(시간) */
  windowHours: 72,
  /** 다중 축 수렴으로 보는 최소 독립 축 수 */
  minAxes: 3,
  /** 항공기 밀집으로 보는 최소 대수(같은 반경 안) */
  aircraftConcentrationMin: 8,
  /** 군함 밀집으로 보는 최소 척수(같은 반경 안) */
  vesselConcentrationMin: 4,
} as const;

export type ConvergenceExerciseInput = {
  id: string;
  titleKo?: string | null;
  titleEn?: string | null;
  locationLabel?: string | null;
  lat?: number | null;
  lng?: number | null;
  startsAt?: string | null;
  endsAt?: string | null;
  announcedAt?: string | null;
  active?: boolean | null;
  /** 공식 종료·철수 확인이 있으면 true */
  endedConfirmed?: boolean | null;
};

export type ConvergencePointInput = {
  id: string;
  lat: number;
  lng: number;
};

export type ConvergenceSignal = {
  id: string;
  axis: ConvergenceAxisId;
  lat: number;
  lng: number;
  /** epoch ms — 없으면 null(현재 유효로 본다) */
  at: number | null;
  labelKo?: string | null;
  labelEn?: string | null;
  titleKo?: string | null;
  titleEn?: string | null;
  /** 훈련 연장 판정에 쓰는 메타 */
  exercise?: {
    id: string;
    endsAt: string | null;
    extended: boolean;
  };
};

export type ConvergenceObservation = {
  id: string;
  centerLat: number;
  centerLng: number;
  /** 신호에서 파생한 권역 이름 */
  labelKo: string;
  labelEn: string;
  axes: ConvergenceAxisId[];
  axisCount: number;
  exerciseExtended: boolean;
  extendedExercises: Array<{
    id: string;
    titleKo: string | null;
    titleEn: string | null;
    endsAt: string | null;
    labelKo: string;
    labelEn: string;
  }>;
  evidence: Array<{
    axis: ConvergenceAxisId;
    titleKo: string | null;
    titleEn: string | null;
    at: number | null;
  }>;
  titleKo: string;
  titleEn: string;
  textKo: string;
  textEn: string;
};

/* ── 거리 ─────────────────────────────────────────────────────────── */

const EARTH_KM = 6371;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/* ── 입력 → 축 신호 ───────────────────────────────────────────────── */

function toMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function uniqueStrings(values: ReadonlyArray<string | null | undefined>): string[] {
  const out: string[] = [];
  for (const v of values) {
    const s = (v ?? "").trim();
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

/** 훈련 기록 → `exercise_notice` 축 신호 + 연장 여부 */
export function signalsFromExercises(
  exercises: readonly ConvergenceExerciseInput[],
  nowMs: number,
): ConvergenceSignal[] {
  const out: ConvergenceSignal[] = [];
  for (const ex of exercises) {
    if (typeof ex.lat !== "number" || typeof ex.lng !== "number") continue;
    if (!Number.isFinite(ex.lat) || !Number.isFinite(ex.lng)) continue;
    if (Math.abs(ex.lat) + Math.abs(ex.lng) <= 1) continue;
    const endMs = toMs(ex.endsAt);
    // 종료 예정일이 지났는데 종료·철수 확인이 없고, 기록이 아직 활성으로 남아 있음 → 연장
    const extended = endMs != null && endMs < nowMs && ex.endedConfirmed !== true && ex.active !== false;
    // 연장이면 「종료 예정일이 지난 시점」을, 아니면 공지·시작 시각을 기준 시각으로 본다
    const at = extended
      ? (endMs ?? toMs(ex.announcedAt) ?? toMs(ex.startsAt))
      : (toMs(ex.announcedAt) ?? toMs(ex.startsAt) ?? endMs);
    const labelKo = ex.locationLabel ?? null;
    out.push({
      id: `exercise:${ex.id}`,
      axis: "exercise_notice",
      lat: ex.lat,
      lng: ex.lng,
      at,
      labelKo,
      labelEn: labelKo,
      titleKo: ex.titleKo ?? null,
      titleEn: ex.titleEn ?? null,
      exercise: { id: ex.id, endsAt: ex.endsAt ?? null, extended },
    });
  }
  return out;
}

/** NAVAREA 항행경고 점 → `navarea_hazard` 축 신호 */
export function signalsFromNavarea(
  points: readonly {
    id: string;
    lat: number | null;
    lng: number | null;
    areaHint?: string | null;
    description?: string | null;
    date?: string | null;
  }[],
): ConvergenceSignal[] {
  const out: ConvergenceSignal[] = [];
  for (const p of points) {
    if (typeof p.lat !== "number" || typeof p.lng !== "number") continue;
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
    if (Math.abs(p.lat) + Math.abs(p.lng) <= 1) continue;
    const label = uniqueStrings([p.areaHint ?? null, p.description ?? null])[0] ?? null;
    out.push({
      id: `navarea:${p.id}`,
      axis: "navarea_hazard",
      lat: p.lat,
      lng: p.lng,
      at: toMs(p.date),
      labelKo: label,
      labelEn: label,
      titleKo: label,
      titleEn: label,
    });
  }
  return out;
}

/** 군용기·군함 좌표 → 반경 안 밀집 클러스터당 `force_concentration` 신호 하나 */
export function signalsFromForceConcentration(
  args: {
    aircraft?: readonly ConvergencePointInput[];
    vessels?: readonly ConvergencePointInput[];
  },
  opts: { radiusKm?: number; aircraftMin?: number; vesselMin?: number } = {},
): ConvergenceSignal[] {
  const radiusKm = opts.radiusKm ?? CONVERGENCE_DEFAULTS.radiusKm;
  const aircraftMin = opts.aircraftMin ?? CONVERGENCE_DEFAULTS.aircraftConcentrationMin;
  const vesselMin = opts.vesselMin ?? CONVERGENCE_DEFAULTS.vesselConcentrationMin;
  const out: ConvergenceSignal[] = [];

  const cluster = (
    points: readonly ConvergencePointInput[],
    minCount: number,
    kind: "air" | "sea",
    whatKo: string,
    whatEn: string,
    unitKo: string,
    unitEn: string,
  ) => {
    if (points.length === 0) return;
    const used = new Set<number>();
    // 빠른 탐색용 격자 — 반경을 도 단위 칸으로 옮겨 앞/뒤 8칸만 본다(수천 대 항적 대응).
    const latDeg = Math.max(0.5, radiusKm / 111);
    const lngDeg = Math.max(0.5, latDeg / 0.25);
    const buckets = new Map<string, number[]>();
    const cellKey = (lat: number, lng: number) => `${Math.floor(lat / latDeg)}:${Math.floor(lng / lngDeg)}`;
    points.forEach((p, i) => {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return;
      const key = cellKey(p.lat, p.lng);
      const arr = buckets.get(key);
      if (arr) arr.push(i);
      else buckets.set(key, [i]);
    });
    for (let i = 0; i < points.length; i += 1) {
      if (used.has(i)) continue;
      const seed = points[i]!;
      if (!Number.isFinite(seed.lat) || !Number.isFinite(seed.lng)) continue;
      const group = [i];
      used.add(i);
      const ci = Math.floor(seed.lat / latDeg);
      const cj = Math.floor(seed.lng / lngDeg);
      for (let di = -1; di <= 1; di += 1) {
        for (let dj = -1; dj <= 1; dj += 1) {
          const arr = buckets.get(`${ci + di}:${cj + dj}`);
          if (!arr) continue;
          for (const j of arr) {
            if (j <= i || used.has(j)) continue;
            if (haversineKm(seed.lat, seed.lng, points[j]!.lat, points[j]!.lng) <= radiusKm) {
              group.push(j);
              used.add(j);
            }
          }
        }
      }
      if (group.length < minCount) continue;
      let lat = 0;
      let lng = 0;
      for (const idx of group) {
        lat += points[idx]!.lat;
        lng += points[idx]!.lng;
      }
      const count = group.length;
      out.push({
        id: `force:${kind}:${lat / count}`
          .concat(`:${lng / count}`)
          .slice(0, 64),
        axis: "force_concentration",
        lat: Math.round((lat / count) * 100) / 100,
        lng: Math.round((lng / count) * 100) / 100,
        at: null,
        labelKo: `${whatKo} ${count}${unitKo} 밀집`,
        labelEn: `${count} ${unitEn} ${whatEn} concentration`,
        titleKo: `${whatKo} ${count}${unitKo} 밀집`,
        titleEn: `${count} ${unitEn} ${whatEn} concentration`,
      });
    }
  };

  cluster(args.aircraft ?? [], aircraftMin, "air", "군용기", "military aircraft", "대", "aircraft");
  cluster(args.vessels ?? [], vesselMin, "sea", "군함", "warship", "척", "warships");
  return out;
}

/** 공식 경고·대피·영공 폐쇄·발사·탄착 공지 문구 → `official_warning` / `launch_hazard` 신호 */
const OFFICIAL_WARNING_RE =
  /\b(?:evacuat(?:e|ion)|shelter[- ]in[- ]place|airspace (?:clos(?:ed|ure)|shut)|no[- ]fly zone|warning (?:shot|shots)|official warning|curfew|martial law|advisory|do not travel|residents (?:warned|told)|urgent notice|embassy (?:warning|urges)|defen[cs]e ministry (?:warning|warns|statement))\b|대피령|대피 권고|영공 폐쇄|비행금지|항행금지|경고 사격|공식 경고|공습 경보|민간인 대피|대사관 (?:경고|철수)|긴급 공지|입산 금지|출항 금지/i;

const LAUNCH_HAZARD_RE =
  /\b(?:notam|navarea|closing (?:the )?(?:airspace|waters|sea area)|danger area|impact area|splash zone|launch (?:window|hazard|warning)|missile (?:launch|test) (?:window|notice)|temporary (?:danger|restricted) area|traffic suspended|vessels? advised|navigation warning|firing notice|live[- ]fire notice)\b|항행경보|항공 고시|NOTAM|낙하 위험|탄착|발사 경고|발사구역|위험구역|항로 통제|선박 통항 자제|어업 활동 자제/i;

export function signalsFromLiveItems(
  items: readonly {
    id: string;
    title?: string | null;
    titleEn?: string | null;
    detail?: string | null;
    detailEn?: string | null;
    lat?: number | null;
    lng?: number | null;
    place?: string | null;
    at?: number | null;
  }[],
): ConvergenceSignal[] {
  const out: ConvergenceSignal[] = [];
  for (const it of items) {
    if (typeof it.lat !== "number" || typeof it.lng !== "number") continue;
    if (!Number.isFinite(it.lat) || !Number.isFinite(it.lng)) continue;
    if (Math.abs(it.lat) + Math.abs(it.lng) <= 1) continue;
    const text = [it.title, it.titleEn, it.detail, it.detailEn].filter(Boolean).join(" ");
    const axis: ConvergenceAxisId | null = LAUNCH_HAZARD_RE.test(text)
      ? "launch_hazard"
      : OFFICIAL_WARNING_RE.test(text)
        ? "official_warning"
        : null;
    if (!axis) continue;
    out.push({
      id: `${axis}:${it.id}`,
      axis,
      lat: it.lat,
      lng: it.lng,
      at: typeof it.at === "number" && Number.isFinite(it.at) ? it.at : null,
      labelKo: it.place ?? null,
      labelEn: it.place ?? null,
      titleKo: it.title ?? null,
      titleEn: it.titleEn ?? it.title ?? null,
    });
  }
  return out;
}

/* ── 클러스터링·판정 ──────────────────────────────────────────────── */

function coordinateLabel(lat: number, lng: number, en: boolean): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  const body = `${Math.abs(lat).toFixed(1)}°${ns} ${Math.abs(lng).toFixed(1)}°${ew}`;
  return en ? `${body} area` : `${body} 권역`;
}

const NEUTRAL_TEXT_KO =
  "훈련 종료 예정일 경과·철수 미확인과 다중 관측 축 수렴이 같은 권역에서 잡혔습니다. 군사행동 여부는 공식 확인 전 단정하지 않습니다.";
const NEUTRAL_TEXT_EN =
  "A scheduled exercise end date has passed without a confirmed end or withdrawal, with multiple observed axes converging in the same area. Whether military action follows is not asserted without official confirmation.";

const EXTENDED_ONLY_TEXT_KO =
  "훈련 종료 예정일이 지났지만 종료·철수 확인이 없습니다. 군사행동 여부는 공식 확인 전 단정하지 않습니다.";
const EXTENDED_ONLY_TEXT_EN =
  "A scheduled exercise end date has passed with no confirmed end or withdrawal. Whether military action follows is not asserted without official confirmation.";

const AXES_ONLY_TEXT_KO =
  "같은 권역에서 3개 이상의 독립 관측 축이 동시에 잡혔습니다. 군사행동 여부는 공식 확인 전 단정하지 않습니다.";
const AXES_ONLY_TEXT_EN =
  "Three or more independent observed axes are active in the same area. Whether military action follows is not asserted without official confirmation.";

export function buildConvergenceObservations(
  signals: readonly ConvergenceSignal[],
  opts: { nowMs: number; radiusKm?: number; windowHours?: number; minAxes?: number },
): ConvergenceObservation[] {
  const radiusKm = opts.radiusKm ?? CONVERGENCE_DEFAULTS.radiusKm;
  const windowMs = (opts.windowHours ?? CONVERGENCE_DEFAULTS.windowHours) * 3_600_000;
  const minAxes = opts.minAxes ?? CONVERGENCE_DEFAULTS.minAxes;
  const nowMs = opts.nowMs;

  // 시간창 필터: 시각이 있는 신호만 자른다. 시각이 없는 신호는 현재 유효로 본다.
  const fresh = signals.filter((s) => {
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng)) return false;
    if (Math.abs(s.lat) + Math.abs(s.lng) <= 1) return false;
    if (s.at == null) return true;
    return s.at >= nowMs - windowMs && s.at <= nowMs + 86_400_000;
  });
  if (fresh.length === 0) return [];

  // 단일 연결(union-find) 클러스터 — 반경 안의 신호를 이어 묶는다.
  const parent = fresh.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  for (let i = 0; i < fresh.length; i += 1) {
    for (let j = i + 1; j < fresh.length; j += 1) {
      if (haversineKm(fresh[i]!.lat, fresh[i]!.lng, fresh[j]!.lat, fresh[j]!.lng) <= radiusKm) {
        union(i, j);
      }
    }
  }

  const groups = new Map<number, ConvergenceSignal[]>();
  fresh.forEach((s, i) => {
    const root = find(i);
    const arr = groups.get(root);
    if (arr) arr.push(s);
    else groups.set(root, [s]);
  });

  const out: ConvergenceObservation[] = [];
  for (const group of groups.values()) {
    const axesSet = new Set<ConvergenceAxisId>();
    const extended: ConvergenceObservation["extendedExercises"] = [];
    for (const s of group) {
      axesSet.add(s.axis);
      if (s.exercise?.extended) {
        extended.push({
          id: s.exercise.id,
          titleKo: s.titleKo ?? null,
          titleEn: s.titleEn ?? null,
          endsAt: s.exercise.endsAt,
          labelKo: s.labelKo ?? "",
          labelEn: s.labelEn ?? s.labelKo ?? "",
        });
      }
    }
    const axes = [...axesSet];
    const exerciseExtended = extended.length > 0;
    if (!exerciseExtended && axes.length < minAxes) continue;

    // 중심 좌표: 신호 좌표 평균
    let latSum = 0;
    let lngSum = 0;
    for (const s of group) {
      latSum += s.lat;
      lngSum += s.lng;
    }
    const centerLat = Math.round((latSum / group.length) * 100) / 100;
    const centerLng = Math.round((lngSum / group.length) * 100) / 100;

    // 권역 이름: 신호가 스스로 적은 지명 가운데 가장 많이 나온 것. 없으면 좌표 표기.
    const labelCounts = new Map<string, number>();
    for (const s of group) {
      const l = (s.labelKo ?? "").trim();
      if (l) labelCounts.set(l, (labelCounts.get(l) ?? 0) + 1);
    }
    const topLabel = [...labelCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const labelKo = topLabel ?? coordinateLabel(centerLat, centerLng, false);
    const labelEn = topLabel ?? coordinateLabel(centerLat, centerLng, true);

    const both = exerciseExtended && axes.length >= minAxes;
    const titleKo = both
      ? "훈련 연장 · 다중 축 수렴 관측"
      : exerciseExtended
        ? "훈련 기간 연장 관측"
        : "다중 축 수렴 관측";
    const titleEn = both
      ? "Exercise extension · multi-axis convergence observed"
      : exerciseExtended
        ? "Exercise past scheduled end observed"
        : "Multi-axis convergence observed";
    const textKo = both ? NEUTRAL_TEXT_KO : exerciseExtended ? EXTENDED_ONLY_TEXT_KO : AXES_ONLY_TEXT_KO;
    const textEn = both ? NEUTRAL_TEXT_EN : exerciseExtended ? EXTENDED_ONLY_TEXT_EN : AXES_ONLY_TEXT_EN;

    out.push({
      id: `conv:${centerLat.toFixed(1)}:${centerLng.toFixed(1)}`,
      centerLat,
      centerLng,
      labelKo,
      labelEn,
      axes: axes.sort(),
      axisCount: axes.length,
      exerciseExtended,
      extendedExercises: extended,
      evidence: group.slice(0, 8).map((s) => ({
        axis: s.axis,
        titleKo: s.titleKo ?? null,
        titleEn: s.titleEn ?? null,
        at: s.at,
      })),
      titleKo,
      titleEn,
      textKo,
      textEn,
    });
  }

  return out.sort((a, b) => {
    if (a.exerciseExtended !== b.exerciseExtended) return a.exerciseExtended ? -1 : 1;
    return b.axisCount - a.axisCount;
  });
}

/** 관측 하나가 특정 지점(예: 지휘부 본부) 근처인지 — 드로어가 자기 권역 관측만 보여 줄 때 */
export function observationsNear(
  observations: readonly ConvergenceObservation[],
  lat: number,
  lng: number,
  radiusKm = CONVERGENCE_DEFAULTS.radiusKm,
): ConvergenceObservation[] {
  return observations.filter((o) => haversineKm(lat, lng, o.centerLat, o.centerLng) <= radiusKm);
}

/** 관측 문구에 예측·단정 표현이 없는지 — 검사·가드용 */
export const CONVERGENCE_FORBIDDEN_WORDS: readonly string[] = [
  "임박",
  "침공",
  "곧 공격",
  "공격할 것",
  "전쟁 확률",
  "invasion imminent",
  "imminent",
  "will attack",
  "likely to attack",
  "probability of war",
  "about to attack",
];

export function convergenceCopyIsNeutral(obs: Pick<ConvergenceObservation, "titleKo" | "titleEn" | "textKo" | "textEn">): boolean {
  const blob = `${obs.titleKo} ${obs.titleEn} ${obs.textKo} ${obs.textEn}`.toLowerCase();
  return !CONVERGENCE_FORBIDDEN_WORDS.some((w) => blob.includes(w.toLowerCase()));
}
