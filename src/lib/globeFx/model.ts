/**
 * 지구본 동적 연출의 계산부 — 순수 함수만 둔다(지도·리액트를 모른다).
 *
 * 새 속보가 들어온 자리에서 충격파 링이 번지고, 불꽃 입자가 튀고, 가까운 곳에 몰리면 맥동하고,
 * 신선도에 따라 붉은 고리가 식어 간다. 모든 값은 사건의 실제 좌표와 도착 시각에서만 나온다.
 * 경로·출발지를 지어내지 않고, 판정(확인·유력)을 바꾸지도 않는다.
 *
 * 숫자(시간·반경·거리·세기)는 화면을 보고 잡은 값이 아니라 시작값이다.
 */

export type FxVerdict = "confirmed" | "likely" | "solo" | "nodata" | null;

export type FxEvent = {
  id: string;
  lat: number;
  lng: number;
  /** 도착 시각(epoch ms) */
  at: number;
  /** 1 낮음 · 2 중간 · 3 경보급 */
  sev: 1 | 2 | 3;
  verdict: FxVerdict;
};

/** 링·입자·공전점이 도는 창. 이 안의 사건만 프레임 갱신을 건다 */
export const FX_WINDOW_MS = 10 * 60_000;
/** 신선도 고리가 남는 창 */
export const FX_FRESH_MS = 30 * 60_000;
/** 들어온 사건을 기억하는 창 — 6시간까지는 신선도 단계별 작은 맥박으로 남는다 */
export const FX_KEEP_MS = 6 * 3_600_000;
/** 방금 들어온 새 신호 — 강한 파동을 띄우는 창 (3분) */
export const FX_NEW_MS = 3 * 60_000;
export const FX_HOUR_MS = 3_600_000;
/** 엇박자 파동 갱신 간격 */
export const FX_PULSE_GAP_MS = 180;
export const FX_PULSE_NEW_MS = 1_500;
export const FX_PULSE_HOUR_MS = 2_200;
export const FX_PULSE_SIX_MS = 3_000;
/** 한꺼번에 들고 있는 사건 상한 */
export const FX_MAX_EVENTS = 24;

export const SHOCK_MS = 1_100;
export const SHOCK_RING_GAP_MS = 160;
export const CORE_MS = 420;
export const SPARK_MS = 700;
export const SPARK_COUNT = 6;
/** 한 번짜리 연출이 끝났다고 보는 나이 */
export const ONE_SHOT_MS = SHOCK_MS + SHOCK_RING_GAP_MS * 2 + 80;

/** 갱신 간격: 한 번짜리가 도는 동안 / 맥동·공전만 도는 동안 / 신선도 고리만 남았을 때 */
export const FX_FAST_GAP_MS = 33;
export const FX_CALM_GAP_MS = 100;
export const FX_SLOW_GAP_MS = 2_000;

/** 마우스가 사건에 닿았다고 보는 거리 */
export const FX_HOVER_MAX_KM = 500;

/** 몰림 판정: 반경과 최소 건수 */
export const FX_CLUSTER_KM = 400;
export const FX_CLUSTER_MIN = 3;
export const FX_CLUSTER_MAX = 3;

/** 가만히 두면 도는 자전 */
export const IDLE_SPIN_AFTER_MS = 10_000;
/** 도(°)/ms — 2.4°/s, 한 바퀴에 2분 반 */
export const IDLE_SPIN_DEG_PER_MS = 0.0024;
/** 가만히 둔 지 이만큼 지나면 72시간 재생을 스스로 돌린다 */
export const IDLE_REPLAY_AFTER_MS = 45_000;

const SEV_COLOR: Record<1 | 2 | 3, string> = { 3: "#ff4d3d", 2: "#ff9a3d", 1: "#ffd08a" };

export type FxFeatureProps = {
  /** 반지름(px) */
  r: number;
  /** 채움 투명도 */
  f: number;
  /** 테두리 투명도 */
  a: number;
  /** 테두리 굵기(px) */
  w: number;
  /** 흐림(0~1) */
  b: number;
  c: string;
};

export type FxFeature = {
  type: "Feature";
  properties: FxFeatureProps;
  geometry: { type: "Point"; coordinates: [number, number] };
};

export type FxContext = {
  zoom: number;
  /** 마우스를 올린 사건 id — 그 사건 둘레에 흰 고리를 한 겹 더 단다 */
  hoverId?: string | null;
  /** 약한 기기 — 입자·공전·맥동을 뺀다 */
  lite?: boolean;
  /** 모션 줄이기 — 링만 한 겹으로 두고 움직임을 뺀다 */
  reduced?: boolean;
};


/** 경보급이면 링 3겹, 중간 2겹, 낮음 1겹 */
export function ringCount(sev: 1 | 2 | 3): number {
  return sev >= 3 ? 3 : sev === 2 ? 2 : 1;
}

/** 겹 번호(0부터)의 링 모양. 아직 안 시작했거나 끝났으면 null */
export function shockRing(ageMs: number, index: number, sev: 1 | 2 | 3): { r: number; a: number; w: number } | null {
  const t = ageMs - index * SHOCK_RING_GAP_MS;
  if (t < 0 || t > SHOCK_MS) return null;
  const p = t / SHOCK_MS;
  const ease = 1 - (1 - p) ** 3;
  return { r: 4 + (22 + sev * 12) * ease, a: 0.9 * (1 - p) ** 1.4, w: 2.2 - 1.2 * p };
}

/** 도착 순간 한가운데가 흰색으로 튀었다 가라앉는 점 */
export function coreFlash(ageMs: number): { r: number; f: number } | null {
  if (ageMs < 0 || ageMs > CORE_MS) return null;
  const p = ageMs / CORE_MS;
  return { r: 3 + 9 * p, f: 0.85 * (1 - p) };
}

/** 사건 id에서 고정 난수(0~1)를 뽑는다. 회차·서버·브라우저가 모두 같다 */
export function fxSeed(id: string, salt = 0): number {
  let h = 2_166_136_261 ^ salt;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16_777_619);
  }
  return ((h >>> 0) % 100_000) / 100_000;
}

/** 입자 하나의 위치(px 오프셋)와 모양. 끝났으면 null */
export function sparkPoint(
  ageMs: number,
  id: string,
  index: number,
): { dx: number; dy: number; r: number; f: number } | null {
  if (ageMs < 0 || ageMs > SPARK_MS) return null;
  const p = ageMs / SPARK_MS;
  const ease = 1 - (1 - p) ** 2;
  const angle = (index / SPARK_COUNT) * Math.PI * 2 + fxSeed(id, index) * 0.9;
  const dist = (16 + fxSeed(id, index + 17) * 16) * ease;
  return { dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist, r: 0.4 + 1.6 * (1 - p), f: 0.9 * (1 - p) };
}

/* ── 신선도별 색·세기 차등과 엇박자 파동 ───────────────────────────────
 * 실제 수신 타임스탬프(사건 도착 시각) 기준으로만 세기를 나눈다.
 *  - new  (0~3분)   : 순백 → 레드/골드의 강한 파동 (1.5초 주기)
 *  - hour (3분~1시간): 중간 크기 은은한 앰버/시안 (2.2초 주기)
 *  - six  (1~6시간) : 낮은 채도 작은 배경 맥박 (3초 주기)
 * 없는 사건을 임의로 터뜨리지 않는다 — 저장소에 실제로 들어온 사건만 쓴다.
 */
export type FreshTier = "new" | "hour" | "six";

export function freshnessTier(ageMs: number): FreshTier | null {
  if (!(ageMs >= 0)) return null;
  if (ageMs <= FX_NEW_MS) return "new";
  if (ageMs <= FX_HOUR_MS) return "hour";
  if (ageMs <= FX_KEEP_MS) return "six";
  return null;
}

export type FreshPulseRing = { r: number; a: number; w: number; c: string };

/**
 * 위상 분산 펄스 — 사건 id에서 뽑은 고정 위상만큼 어긋나게(엇박자) 얇은 링이 퍼졌다 사라진다.
 * 같은 시각에 들어온 사건들도 id가 다르면 서로 다른 박자로 맥박친다(1.5~3초 주기).
 */
export function freshnessPulses(ageMs: number, id: string, sev: 1 | 2 | 3): FreshPulseRing[] {
  const tier = freshnessTier(ageMs);
  if (!tier) return [];
  const seed = fxSeed(id, 7);
  if (tier === "new") {
    const period = FX_PULSE_NEW_MS;
    const defs = [
      { off: seed, color: "#ffffff", minR: 6, maxR: 24, w: 1.5, peak: 0.8 },
      { off: (seed + 0.38) % 1, color: SEV_COLOR[sev], minR: 4, maxR: 34, w: 1.8, peak: 0.88 },
    ];
    const out: FreshPulseRing[] = [];
    for (const d of defs) {
      const phase = (ageMs / period + d.off) % 1;
      const ease = 1 - (1 - phase) ** 2;
      out.push({ r: d.minR + (d.maxR - d.minR) * ease, a: d.peak * (1 - phase) ** 1.5, w: d.w, c: d.color });
    }
    return out;
  }
  if (tier === "hour") {
    const phase = (ageMs / FX_PULSE_HOUR_MS + seed) % 1;
    const ease = 1 - (1 - phase) ** 2;
    return [{ r: 5 + 20 * ease, a: 0.42 * (1 - phase) ** 1.4, w: 1.1, c: sev >= 2 ? "#ffb86b" : "#67e8f9" }];
  }
  const phase = (ageMs / FX_PULSE_SIX_MS + seed) % 1;
  const ease = 1 - (1 - phase) ** 2;
  return [{ r: 4 + 9 * ease, a: 0.22 * (1 - phase) ** 1.3, w: 1, c: "#94a3b8" }];
}

/** 신선도 고리의 색과 투명도. 30분이 지나면 null */
export function freshnessRing(ageMs: number): { c: string; a: number; r: number } | null {
  if (ageMs < 0 || ageMs > FX_FRESH_MS) return null;
  const c = ageMs < 5 * 60_000 ? "#ff3b30" : ageMs < 15 * 60_000 ? "#ff8a3d" : "#f5b84b";
  const fade = 1 - ageMs / FX_FRESH_MS;
  return { c, a: 0.18 + 0.5 * fade, r: 6 + 3 * fade };
}

/** 화면 px을 경위도 오프셋(°)으로. 줌이 클수록 같은 px이 작은 각도다 */
export function pxToDeg(px: number, zoom: number): number {
  return (px * 360) / (512 * 2 ** zoom);
}

/** 독립 매체 수만큼 도는 공전점의 개수 — 확인 3, 유력 2, 그 밖 0 */
export function orbitCount(verdict: FxVerdict): number {
  return verdict === "confirmed" ? 3 : verdict === "likely" ? 2 : 0;
}

/** 공전점 하나의 px 오프셋. 6초에 한 바퀴 */
export function orbitPoint(ageMs: number, id: string, index: number, total: number): { dx: number; dy: number } {
  const angle = fxSeed(id, 5) * Math.PI * 2 + (ageMs / 6_000) * Math.PI * 2 + (index / Math.max(1, total)) * Math.PI * 2;
  return { dx: Math.cos(angle) * 13, dy: Math.sin(angle) * 13 };
}

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(s)));
}

export type FxCluster = { lat: number; lng: number; size: number };

/** 창 안의 사건이 반경 안에 몰려 있으면 한 덩어리로 묶는다. 건수 많은 순으로 최대 3곳 */
export function clusterEvents(events: readonly FxEvent[], now: number): FxCluster[] {
  const live = events.filter((e) => now - e.at <= FX_WINDOW_MS && now - e.at >= 0).sort((a, b) => b.at - a.at);
  const used = new Set<string>();
  const out: FxCluster[] = [];
  for (const seed of live) {
    if (used.has(seed.id)) continue;
    const group = live.filter(
      (o) => !used.has(o.id) && haversineKm(seed.lat, seed.lng, o.lat, o.lng) <= FX_CLUSTER_KM,
    );
    if (group.length < FX_CLUSTER_MIN) continue;
    for (const g of group) used.add(g.id);
    out.push({
      lat: group.reduce((s, g) => s + g.lat, 0) / group.length,
      lng: group.reduce((s, g) => s + g.lng, 0) / group.length,
      size: group.length,
    });
  }
  return out.sort((a, b) => b.size - a.size).slice(0, FX_CLUSTER_MAX);
}

/** 몰림 맥동의 숨결(0~1). 4초 주기 */
export function pulseBreath(now: number): number {
  return 0.5 + 0.5 * Math.sin((now / 4_000) * Math.PI * 2);
}

/** 마우스 자리에서 가장 가까운 신선한(30분 안) 사건. 반경 밖이면 null */
export function nearestFxEvent(
  events: readonly FxEvent[],
  lat: number,
  lng: number,
  now: number,
  maxKm: number = FX_HOVER_MAX_KM,
): FxEvent | null {
  let best: FxEvent | null = null;
  let bestKm = maxKm;
  for (const e of events) {
    const age = now - e.at;
    if (age < 0 || age > FX_FRESH_MS) continue;
    const km = haversineKm(lat, lng, e.lat, e.lng);
    if (km <= bestKm) {
      best = e;
      bestKm = km;
    }
  }
  return best;
}

/** 경도(−180~180)를 스테레오 좌우(−0.8~0.8)로 옮긴다. 동쪽이면 오른쪽 */
export function fxPanForLng(lng: number): number {
  if (!Number.isFinite(lng)) return 0;
  return Math.max(-0.8, Math.min(0.8, (lng / 180) * 0.8));
}

function feature(lat: number, lng: number, props: Partial<FxFeatureProps> & { c: string }): FxFeature {
  return {
    type: "Feature",
    properties: { r: 0, f: 0, a: 0, w: 0, b: 0, ...props },
    geometry: { type: "Point", coordinates: [lng, lat] },
  };
}

function offset(lat: number, lng: number, dx: number, dy: number, zoom: number): [number, number] {
  const deg = pxToDeg(1, zoom);
  const cos = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return [lat - dy * deg, lng + (dx * deg) / cos];
}

/** 지금 시각에 지도에 올릴 모든 점. 한 소스·한 레이어에 같이 싣는다 */
export function buildFxFeatures(events: readonly FxEvent[], now: number, ctx: FxContext): FxFeature[] {
  const out: FxFeature[] = [];
  const lite = ctx.lite === true;
  const reduced = ctx.reduced === true;
  for (const e of events.slice(-FX_MAX_EVENTS)) {
    const age = now - e.at;
    if (age < 0 || age > FX_KEEP_MS) continue;
    const color = SEV_COLOR[e.sev];
    const rings = reduced ? 1 : ringCount(e.sev);
    for (let i = 0; i < rings; i += 1) {
      const ring = shockRing(age, i, e.sev);
      if (ring) out.push(feature(e.lat, e.lng, { c: color, r: ring.r, a: ring.a, w: ring.w }));
    }
    const core = coreFlash(age);
    if (core && !reduced) out.push(feature(e.lat, e.lng, { c: "#ffffff", r: core.r, f: core.f, b: 0.6 }));
    if (!lite && !reduced) {
      for (let i = 0; i < SPARK_COUNT; i += 1) {
        const s = sparkPoint(age, e.id, i);
        if (!s) continue;
        const [la, lo] = offset(e.lat, e.lng, s.dx, s.dy, ctx.zoom);
        out.push(feature(la, lo, { c: color, r: s.r, f: s.f }));
      }
    }
    if (ctx.hoverId === e.id && !lite) {
      out.push(feature(e.lat, e.lng, { c: "#ffffff", r: 17, a: 0.75, w: 1.4 }));
    }
    if (reduced) {
      // 모션 줄이기 — 퍼지는 맥박 없이 정적인 고리 하나만 남긴다
      const fresh = freshnessRing(age);
      if (fresh && age > ONE_SHOT_MS) out.push(feature(e.lat, e.lng, { c: fresh.c, r: fresh.r, a: fresh.a, w: 1 }));
    } else if (age > CORE_MS) {
      // 신선도 단계별 엇박자 파동 — 실제 도착 시각만으로 세기를 나눈다
      for (const ring of freshnessPulses(age, e.id, e.sev)) {
        out.push(feature(e.lat, e.lng, { c: ring.c, r: ring.r, a: ring.a, w: ring.w }));
      }
    }
    if (!lite && !reduced && age <= FX_WINDOW_MS) {
      const n = orbitCount(e.verdict);
      for (let i = 0; i < n; i += 1) {
        const o = orbitPoint(age, e.id, i, n);
        const [la, lo] = offset(e.lat, e.lng, o.dx, o.dy, ctx.zoom);
        out.push(feature(la, lo, { c: "#a7f3d0", r: 1.7, f: 0.85 }));
      }
    }
  }
  if (!lite && !reduced) {
    const breath = pulseBreath(now);
    for (const c of clusterEvents(events, now)) {
      const size = Math.min(c.size, 8);
      out.push(
        feature(c.lat, c.lng, {
          c: "#ff3b30",
          r: 16 + size * 5 + breath * 8,
          f: 0.05 + 0.04 * breath + size * 0.008,
          a: 0.12 + 0.14 * breath,
          w: 1,
          b: 0.7,
        }),
      );
    }
  }
  return out;
}

/** 다음 갱신까지의 간격. 더 그릴 게 없으면 null(루프 종료) */
export function fxNextGapMs(events: readonly FxEvent[], now: number, ctx: { reduced?: boolean } = {}): number | null {
  let gap: number | null = null;
  const consider = (ms: number) => {
    if (gap == null || ms < gap) gap = ms;
  };
  for (const e of events) {
    const age = now - e.at;
    if (age < 0) continue;
    if (age <= ONE_SHOT_MS) return FX_FAST_GAP_MS;
    if (age <= FX_WINDOW_MS) consider(FX_CALM_GAP_MS);
    else if (age <= FX_KEEP_MS) consider(ctx.reduced === true ? FX_SLOW_GAP_MS : FX_PULSE_GAP_MS);
  }
  return gap;
}

/** 오래된 사건을 버린다 — 6시간까지 신선도 맥박으로 남긴다 */
export function pruneFxEvents(events: readonly FxEvent[], now: number): FxEvent[] {
  return events.filter((e) => now - e.at <= FX_KEEP_MS).slice(-FX_MAX_EVENTS);
}

export type IdleSpinInput = {
  zoom: number;
  /** 전역 줌 경계 — 이 줌 아래에서만 돈다 */
  overviewMaxZoom: number;
  idleMs: number;
  lite: boolean;
  reduced: boolean;
  hidden: boolean;
  /** 모달·핀 카드·랜딩·트레이더 월이 떠 있거나 지도가 움직이는 중 */
  blocked: boolean;
};

export function canIdleSpin(i: IdleSpinInput): boolean {
  return !i.lite && !i.reduced && !i.hidden && !i.blocked && i.zoom < i.overviewMaxZoom && i.idleMs >= IDLE_SPIN_AFTER_MS;
}

/** 경도를 dt(ms)만큼 동쪽으로 옮기고 −180~180으로 접는다 */
export function idleSpinLng(lng: number, dtMs: number): number {
  const next = lng + Math.min(200, Math.max(0, dtMs)) * IDLE_SPIN_DEG_PER_MS;
  return ((((next + 180) % 360) + 360) % 360) - 180;
}

export function canIdleReplay(i: IdleSpinInput & { replayAvailable: boolean; replayRunning: boolean; sinceReplayMs: number }): boolean {
  return (
    canIdleSpin({ ...i, idleMs: i.idleMs }) &&
    i.idleMs >= IDLE_REPLAY_AFTER_MS &&
    i.sinceReplayMs >= IDLE_REPLAY_AFTER_MS &&
    i.replayAvailable &&
    !i.replayRunning
  );
}

/** 최근 10분 안에 들어온 건수 */
export function recentCount(events: readonly FxEvent[], now: number, windowMs = FX_WINDOW_MS): number {
  return events.filter((e) => now - e.at >= 0 && now - e.at <= windowMs).length;
}

export type HeatTier = "calm" | "warm" | "hot";

/** 카운터 색 단계. 3건부터 따뜻, 6건부터 뜨거움 */
export function heatTier(count: number): HeatTier {
  return count >= 6 ? "hot" : count >= 3 ? "warm" : "calm";
}
