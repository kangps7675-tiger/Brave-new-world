/**
 * 「조기경보 레이어」 어댑터 — 2차 배선 ②·③ 레이어 4종의 API 응답을 하단 서랍 「조기경보」 패널이
 * 그대로 그릴 수 있는 언어별 뷰로 옮긴다.
 *
 *  - ② `GET /api/layers/bgp-anomaly`         — BGP 경로 이상(AS별 프리픽스·RIS 피어 가시성)
 *  - ② `GET /api/layers/ais-going-dark`      — AIS 끄기(직전 30분 버킷 대비 동시 소실 격자)
 *  - ③ `GET /api/layers/airspace-emptying`   — 공역 텅 빔(평시 격자 기준선 대비 민항기 급감)
 *  - ③ `GET /api/layers/racetrack-patterns`  — 레이스트랙 원형 체공(군용기 항적 반복 선회)
 *
 * 원칙
 *  - API 노트·한계 문장은 한국어만 제공되므로 영문 모드에서는 절대 그대로 쓰지 않고 상태 코드·수치로
 *    영문 문장을 새로 만든다(영문 모드 한글 누수 0건).
 *  - 자료가 없거나 `insufficient_history` · `no_track_history` · `coverage_gap` · 응답 실패면 값을
 *    지어내지 않고 그 사실을 그대로 적는다.
 *  - 좌표(lat·lng)가 있는 항목만 지도 `flyTo` 대상이 된다. BGP 는 AS 번호 단위 판정이라 좌표가 없다.
 *  - React·네트워크·저장소 없음(순수 함수).
 */
import type { LabelLanguage } from "@/lib/layerPrefs";

/* ── 엔드포인트 · 캐시 TTL ─────────────────────────────────────────────── */

/** 기존 라우트 4종 — 새 API 호출을 만들지 않는다 */
export const EARLY_LAYER_ENDPOINTS = {
  bgp: "/api/layers/bgp-anomaly",
  ais: "/api/layers/ais-going-dark",
  airspace: "/api/layers/airspace-emptying",
  racetrack: "/api/layers/racetrack-patterns",
} as const;

/** 공유 캐시 TTL — 서버 라우트 메모리 캐시와 같은 값(과도한 폴링·재요청 방지) */
export const EARLY_LAYER_TTL_MS = {
  bgp: 5 * 60_000,
  ais: 2 * 60_000,
  airspace: 2 * 60_000,
  racetrack: 2 * 60_000,
} as const;

export type EarlyLayerId = keyof typeof EARLY_LAYER_ENDPOINTS;
export type EarlyLayerLoadState = "loading" | "ready" | "error";

export type EarlyLayerSnapshot = {
  state: EarlyLayerLoadState;
  payload: unknown;
};

export type EarlyLayerSnapshotMap = Record<EarlyLayerId, EarlyLayerSnapshot>;

/* ── 뷰 타입 ───────────────────────────────────────────────────────────── */

export type EarlyLayerTone = "alert" | "watch" | "calm" | "none";

export type EarlyLayerCoord = { lat: number; lng: number };

export type EarlyLayerItem = {
  id: string;
  title: string;
  badge: string;
  tone: EarlyLayerTone;
  lines: string[];
  /** 지도 flyTo 대상. 좌표가 없는 항목(BGP)은 null */
  coords: EarlyLayerCoord | null;
  coordText: string | null;
};

export type EarlyLayerSection = {
  id: EarlyLayerId;
  heading: string;
  /** 상태 칩 — 「이상 · 주시 · 정상 · 이력 부족 · 응답 없음 · 확인 중」 */
  chip: string;
  tone: EarlyLayerTone;
  /** data-early-layer-state 값: loading · error · unavailable · insufficient_history · no_track_history · ok */
  state: string;
  /** 정직한 한 줄 상태 문장(API note 또는 영문 생성 문장) */
  headline: string;
  meta: string;
  items: EarlyLayerItem[];
  emptyText: string | null;
  notes: string[];
  /** 한국어 한계 문장(API 원문). 영문 모드에서는 빈 배열 */
  limitations: string[];
  observationNote: string;
  source: string;
  generatedAt: string | null;
  generatedAtText: string | null;
};

/* ── 방어적 파서 ───────────────────────────────────────────────────────── */

function asRecord(v: unknown): Record<string, unknown> | null {
  return v != null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function asString(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

function asNumber(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function signedNum(v: number): string {
  const r = round1(v);
  return r > 0 ? `+${r}` : `${r}`;
}

function signedPct(v: number): string {
  const r = round1(v);
  return `${r > 0 ? "+" : ""}${r}%`;
}

function joinParts(parts: Array<string | null | undefined>): string {
  return parts.filter((p): p is string => Boolean(p && p.trim() !== "")).join(" · ");
}

/** ISO 시각 → 「MM-DD HH:MM UTC」. 시간대에 따라 흔들리지 않는다 */
export function earlyLayerUtcStamp(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

/** 위도·경도 → 유효한 좌표. 범위를 벗어나거나 값이 없으면 null */
export function earlyLayerCoords(lat: unknown, lng: unknown): EarlyLayerCoord | null {
  if (lat == null || lng == null) return null;
  const a = Number(lat);
  const b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (a < -90 || a > 90 || b < -180 || b > 180) return null;
  return { lat: a, lng: b };
}

/** 「24.50°N 122.50°E」 — 영문·한국어 공용(숫자·기호만) */
export function earlyLayerCoordText(coord: EarlyLayerCoord | null): string | null {
  if (!coord) return null;
  const lat = `${Math.abs(coord.lat).toFixed(2)}°${coord.lat >= 0 ? "N" : "S"}`;
  const lng = `${Math.abs(coord.lng).toFixed(2)}°${coord.lng >= 0 ? "E" : "W"}`;
  return `${lat} ${lng}`;
}

function observationNote(en: boolean): string {
  return en
    ? "Reports observed facts only — causes are not judged."
    : "관측 사실만 말하며 원인은 판정하지 않습니다.";
}

function chipFor(
  state: string,
  en: boolean,
  override?: { ko: string; en: string },
): { chip: string; tone: EarlyLayerTone } {
  if (override) {
    return { chip: en ? override.en : override.ko, tone: state === "alert" ? "alert" : state === "watch" ? "watch" : "calm" };
  }
  switch (state) {
    case "anomaly":
    case "alert":
      return { chip: en ? "ANOMALY" : "이상", tone: "alert" };
    case "watch":
      return { chip: en ? "WATCH" : "주시", tone: "watch" };
    case "normal":
    case "ok":
      return { chip: en ? "NORMAL" : "정상", tone: "calm" };
    case "insufficient_history":
      return { chip: en ? "INSUFFICIENT HISTORY" : "이력 부족", tone: "none" };
    case "no_track_history":
      return { chip: en ? "NO TRACK HISTORY" : "항적 이력 없음", tone: "none" };
    case "unavailable":
      return { chip: en ? "UNAVAILABLE" : "응답 없음", tone: "none" };
    case "error":
      return { chip: en ? "NO RESPONSE" : "응답 없음", tone: "none" };
    default:
      return { chip: en ? "LOADING" : "확인 중", tone: "none" };
  }
}

function snapshotOf(
  snapshots: Partial<EarlyLayerSnapshotMap> | undefined,
  id: EarlyLayerId,
): EarlyLayerSnapshot {
  const s = snapshots?.[id];
  if (!s) return { state: "loading", payload: null };
  return s;
}

/* ── ② BGP 경로 이상 ───────────────────────────────────────────────────── */

const BGP_FINDING_FAMILY: Record<string, "v4" | "v6"> = {
  prefix_drop_v4: "v4",
  prefix_surge_v4: "v4",
  visibility_drop_v4: "v4",
  prefix_drop_v6: "v6",
  prefix_surge_v6: "v6",
  visibility_drop_v6: "v6",
};

/** BGP 판정 finding 코드 → 언어별 한 줄 */
export function bgpFindingLine(code: string, pct: number, delta: number, en: boolean): string {
  const family = BGP_FINDING_FAMILY[code] === "v6" ? "IPv6" : "IPv4";
  if (code.startsWith("visibility_drop")) {
    return en
      ? `${family} visibility ${signedPct(pct)} · unseen peers +${round1(delta)}`
      : `${family} 가시성 ${signedPct(pct)} · 못 보는 피어 +${round1(delta)}`;
  }
  if (code.startsWith("prefix_surge")) {
    return en
      ? `${family} announced prefixes surge ${signedPct(pct)} · +${round1(delta)} prefixes`
      : `${family} 공지 프리픽스 급증 ${signedPct(pct)} · +${round1(delta)}개`;
  }
  if (code.startsWith("prefix_drop")) {
    return en
      ? `${family} announced prefixes ${signedPct(pct)} · ${round1(delta)} prefixes`
      : `${family} 공지 프리픽스 ${signedPct(pct)} · ${round1(delta)}개`;
  }
  return `${code} ${signedPct(pct)} (${signedNum(delta)})`;
}

export function buildBgpAnomalySection(
  snapshot: EarlyLayerSnapshot,
  lang: LabelLanguage,
): EarlyLayerSection {
  const en = lang === "en";
  const P = snapshot.state === "ready" ? asRecord(snapshot.payload) : null;
  const state =
    snapshot.state === "loading"
      ? "loading"
      : snapshot.state === "error" || !P
        ? "error"
        : P.ok === false
          ? "unavailable"
          : asString(P.status) ?? "unavailable";

  const stats = asRecord(P?.stats);
  const total = asNumber(stats?.total) ?? 0;
  const anomaly = asNumber(stats?.anomaly) ?? 0;
  const watch = asNumber(stats?.watch) ?? 0;
  const insufficientHistory = asNumber(stats?.insufficientHistory) ?? 0;
  const failed = asNumber(stats?.failed) ?? 0;
  const watchlist = asArray(P?.watchlist).filter((w): w is string => typeof w === "string");
  const baselineHours = asNumber(P?.baselineHours);
  const note = asString(P?.note);
  const generatedAt = asString(P?.generatedAt);
  const generatedAtText = earlyLayerUtcStamp(generatedAt);
  const signals = asArray(P?.signals);

  const chipInfo = chipFor(state, en);

  let headline: string;
  if (state === "loading") {
    headline = en ? "Loading BGP path anomaly data…" : "BGP 경로 이상 자료를 불러오는 중…";
  } else if (state === "error") {
    headline = en
      ? "No response — could not load BGP path anomaly data."
      : "응답 없음 — BGP 경로 이상 자료를 불러오지 못했습니다.";
  } else if (state === "unavailable") {
    headline = en
      ? "RIPEstat routing-history unreachable — no verdict made."
      : note ?? "RIPEstat routing-history에 닿지 못해 판정하지 않았습니다.";
  } else if (state === "insufficient_history") {
    headline = en
      ? `No watched AS has both the baseline and current snapshot — no verdict made (baseline ${baselineHours ?? "—"}h ago).`
      : note ?? "기준선·현재 스냅숏을 갖춘 AS가 없어 판정하지 않았습니다.";
  } else if (state === "anomaly" || state === "watch") {
    headline = en
      ? `Of ${total} watched AS, ${anomaly + watch} exceeded the threshold versus the ${baselineHours ?? "—"}h baseline. Cause unconfirmed.`
      : note ?? `감시 AS ${total}곳 중 ${anomaly + watch}곳에서 기준선 대비 변동이 기준을 넘었습니다. 원인은 미확인입니다.`;
  } else {
    headline = en
      ? `Compared ${total} watched AS with the ${baselineHours ?? "—"}h baseline — no change above threshold.`
      : note ?? `감시 AS ${total}곳을 기준선과 비교했고 기준을 넘은 변동은 없습니다.`;
  }

  const items: EarlyLayerItem[] = [];
  for (let i = 0; i < signals.length; i += 1) {
    const s = asRecord(signals[i]);
    if (!s) continue;
    const resource = asString(s.resource);
    if (!resource) continue;
    const sev = asString(s.status) === "anomaly" ? "anomaly" : "watch";
    const findings = asArray(s.findings)
      .map((f) => asRecord(f))
      .filter((f): f is Record<string, unknown> => f != null)
      .map((f) => {
        const code = asString(f.code);
        const pct = asNumber(f.pct);
        const delta = asNumber(f.delta);
        if (!code || pct == null || delta == null) return null;
        return bgpFindingLine(code, pct, delta, en);
      })
      .filter((line): line is string => line != null);
    items.push({
      id: resource,
      title: resource,
      badge: sev === "anomaly" ? (en ? "ANOMALY" : "이상") : en ? "WATCH" : "주시",
      tone: sev === "anomaly" ? "alert" : "watch",
      lines: findings,
      coords: null,
      coordText: null,
    });
  }

  const metaParts: Array<string | null> = [
    en ? `${watchlist.length} AS watched` : `감시 AS ${watchlist.length}곳`,
    en
      ? `baseline ${baselineHours ?? "—"}h ago`
      : `기준선 ${baselineHours ?? "—"}시간 전`,
    insufficientHistory > 0
      ? en
        ? `${insufficientHistory} AS without enough history`
        : `판정 불가 AS ${insufficientHistory}곳`
      : null,
    failed > 0 ? (en ? `${failed} failed` : `실패 ${failed}곳`) : null,
    generatedAtText,
  ];

  const notes: string[] = [];
  if (state !== "loading" && state !== "error") {
    notes.push(
      en
        ? "This signal is judged per AS number and carries no map coordinates."
        : "이 신호는 AS 번호 단위 판정이라 지도 좌표가 없습니다.",
    );
  }
  if (state === "unavailable" && en) {
    const err = asString(P?.error);
    if (err && /^[A-Za-z0-9_ .:-]+$/.test(err)) notes.push(`Reason code: ${err}`);
  }

  const limitations = en
    ? []
    : asArray(P?.limitations).filter((l): l is string => typeof l === "string");

  return {
    id: "bgp",
    heading: en ? "BGP PATH ANOMALY · RIS PEER VISIBILITY" : "BGP 경로 이상 · RIS 피어 가시성",
    chip: chipInfo.chip,
    tone: chipInfo.tone,
    state,
    headline,
    meta: joinParts(metaParts),
    items,
    emptyText:
      state === "normal" && items.length === 0
        ? en
          ? "No AS exceeded the threshold."
          : "기준을 넘은 AS가 없습니다."
        : null,
    notes,
    limitations,
    observationNote: observationNote(en),
    source: "RIPE NCC (RIPEstat) · routing-history",
    generatedAt,
    generatedAtText,
  };
}

/* ── ② AIS 끄기(Going Dark) ─────────────────────────────────────────────── */

const AIS_CLASS_LABEL: Record<string, { ko: string; en: string }> = {
  military: { ko: "군용", en: "military" },
  tanker: { ko: "유조선", en: "tanker" },
  cargo: { ko: "화물선", en: "cargo" },
  passenger: { ko: "여객선", en: "passenger" },
  fishing: { ko: "어선", en: "fishing" },
  other: { ko: "기타", en: "other" },
};

const AIS_INSUFFICIENT_EN: Record<string, string> = {
  no_history: "No AIS position history yet — nothing calculated.",
  history_stale:
    "The latest AIS history bucket is older than the freshness limit — no current 'going dark' verdict.",
  no_previous_bucket: "The previous 30-minute bucket has no vessel history — no comparison.",
  no_current_bucket: "The current 30-minute bucket has no vessel history — no comparison.",
  table_missing: "Could not read the AIS position history table — nothing calculated.",
};

export function buildAisGoingDarkSection(
  snapshot: EarlyLayerSnapshot,
  lang: LabelLanguage,
): EarlyLayerSection {
  const en = lang === "en";
  const P = snapshot.state === "ready" ? asRecord(snapshot.payload) : null;
  const rawStatus =
    snapshot.state === "loading"
      ? "loading"
      : snapshot.state === "error" || !P
        ? "error"
        : P.ok === false
          ? "unavailable"
          : asString(P.status) ?? "unavailable";

  const stats = asRecord(P?.stats);
  const anomalyCells = asNumber(stats?.anomalyCells) ?? 0;
  const watchCells = asNumber(stats?.watchCells) ?? 0;
  const coverageGapCells = asNumber(stats?.coverageGapCells) ?? 0;
  const grid = asRecord(P?.grid);
  const cellsEvaluated = asNumber(grid?.cellsEvaluated) ?? 0;
  const cellDeg = asNumber(grid?.cellDeg);
  const thresholds = asRecord(P?.thresholds);
  const minVessels = asNumber(thresholds?.minVessels);
  const bucketMinutes = asNumber(P?.bucketMinutes) ?? 30;
  const lagMinutes = asNumber(P?.lagMinutes);
  const receiver = asRecord(P?.receiver);
  const receiverHealthy = typeof receiver?.healthy === "boolean" ? receiver.healthy : null;
  const previousTotal = asNumber(receiver?.previousTotal) ?? 0;
  const currentTotal = asNumber(receiver?.currentTotal) ?? 0;
  const signals = asArray(P?.signals);
  const note = asString(P?.note);
  const reason = asString(P?.reason);
  const generatedAt = asString(P?.generatedAt);
  const generatedAtText = earlyLayerUtcStamp(generatedAt);

  const state =
    rawStatus === "ok" ? (anomalyCells > 0 ? "anomaly" : watchCells > 0 ? "watch" : "normal") : rawStatus;

  const chipInfo = chipFor(state, en);

  let headline: string;
  if (state === "loading") {
    headline = en ? "Loading AIS going-dark data…" : "AIS 끄기 자료를 불러오는 중…";
  } else if (state === "error") {
    headline = en
      ? "No response — could not load AIS going-dark data."
      : "응답 없음 — AIS 끄기 자료를 불러오지 못했습니다.";
  } else if (state === "unavailable") {
    headline = en
      ? `Could not read D1${reason ? ` (${reason})` : ""} — nothing calculated.`
      : note ?? "D1을 읽지 못해 계산하지 않았습니다.";
  } else if (state === "insufficient_history") {
    headline = en
      ? AIS_INSUFFICIENT_EN[reason ?? ""] ?? "Not enough history to judge — nothing calculated."
      : note ?? "판정에 필요한 이력이 모자라 계산하지 않았습니다.";
  } else if (signals.length > 0) {
    headline = en
      ? `Vessels seen in the previous ${bucketMinutes}-min bucket vanished together in ${signals.length} of ${cellsEvaluated} evaluated cells (anomaly ${anomalyCells} · watch ${watchCells}). Cause unconfirmed.`
      : note ?? `격자 ${cellsEvaluated}곳 중 ${signals.length}곳에서 배가 동시에 사라졌습니다. 원인은 미확인입니다.`;
  } else if (cellsEvaluated === 0) {
    headline = en
      ? `No cell had at least ${minVessels ?? "—"} vessels in the previous ${bucketMinutes}-min bucket — no verdict made.`
      : note ?? "판정할 격자가 없어 비교하지 않았습니다.";
  } else {
    headline = en
      ? `Compared ${cellsEvaluated} cells that had at least ${minVessels ?? "—"} vessels in the previous ${bucketMinutes}-min bucket — none exceeded the threshold.`
      : note ?? `격자 ${cellsEvaluated}곳을 비교했고 기준을 넘은 격자는 없습니다.`;
  }

  const items: EarlyLayerItem[] = [];
  for (let i = 0; i < signals.length; i += 1) {
    const s = asRecord(signals[i]);
    if (!s) continue;
    const cellId = asString(s.cellId) ?? `cell-${i + 1}`;
    const sev = asString(s.status) === "anomaly" ? "anomaly" : "watch";
    const previousCount = asNumber(s.previousCount) ?? 0;
    const currentCount = asNumber(s.currentCount) ?? 0;
    const darkCount = asNumber(s.darkCount) ?? 0;
    const darkRatio = asNumber(s.darkRatio);
    const ratioPct = darkRatio != null ? `${round1(darkRatio * 100)}%` : "—";
    const cluster = asRecord(s.cluster);
    const clusterCoord = cluster ? earlyLayerCoords(cluster.lat, cluster.lng) : null;
    const cellCoord = earlyLayerCoords(s.cellLat, s.cellLng);
    const coords = clusterCoord ?? cellCoord;

    const lines: string[] = [];
    lines.push(
      en
        ? `${previousCount} → ${currentCount} vessels · ${darkCount} disappeared (${ratioPct})`
        : `직전 ${previousCount}척 → 현재 ${currentCount}척 · 사라짐 ${darkCount}척 (${ratioPct})`,
    );

    const breakdown = asRecord(s.breakdown);
    if (breakdown) {
      const parts: string[] = [];
      for (const key of Object.keys(AIS_CLASS_LABEL)) {
        const n = asNumber(breakdown[key]) ?? 0;
        if (n <= 0) continue;
        parts.push(`${en ? AIS_CLASS_LABEL[key]!.en : AIS_CLASS_LABEL[key]!.ko} ${n}`);
      }
      if (parts.length > 0) {
        lines.push(en ? `Vessel classes: ${parts.join(" · ")}` : `선종: ${parts.join(" · ")}`);
      }
    }

    if (cluster) {
      const radiusKm = asNumber(cluster.radiusKm);
      const clusterCount = asNumber(cluster.count);
      const clusterText = earlyLayerCoordText(clusterCoord);
      if (clusterText) {
        lines.push(
          en
            ? `Last-seen cluster center ${clusterText} · radius ${radiusKm ?? "—"} km · ${clusterCount ?? "—"} vessels`
            : `사라진 배 직전 위치 중심 ${clusterText} · 반경 ${radiusKm ?? "—"}km · ${clusterCount ?? "—"}척`,
        );
      }
    }

    const darkList = asArray(s.darkMmsiList)
      .map((v) => asRecord(v))
      .filter((v): v is Record<string, unknown> => v != null);
    if (darkList.length > 0) {
      const sample = darkList
        .slice(0, 3)
        .map((v) => asString(v.shipName) ?? `MMSI ${asString(v.mmsi) ?? "?"}`)
        .join(" · ");
      const more = darkList.length > 3 ? (en ? ` (+${darkList.length - 3})` : ` 외 ${darkList.length - 3}척`) : "";
      lines.push((en ? "Dark: " : "사라진 배: ") + sample + more);
    }

    if (cellCoord) {
      lines.push(
        en
          ? `Cell ${cellId} center ${earlyLayerCoordText(cellCoord)} (${cellDeg ?? "—"}° grid)`
          : `격자 ${cellId} 중심 ${earlyLayerCoordText(cellCoord)} (${cellDeg ?? "—"}° 격자)`,
      );
    }

    items.push({
      id: cellId,
      title: en ? `Cell ${cellId}` : `격자 ${cellId}`,
      badge: sev === "anomaly" ? (en ? "ANOMALY" : "이상") : en ? "WATCH" : "주시",
      tone: sev === "anomaly" ? "alert" : "watch",
      lines,
      coords,
      coordText: earlyLayerCoordText(coords),
    });
  }

  const notes: string[] = [];
  if (state !== "loading" && state !== "error" && state !== "unavailable") {
    if (receiverHealthy === false) {
      notes.push(
        en
          ? `Global receiver collapsed (${previousTotal} → ${currentTotal} vessels) — verdict withheld and counted as coverage gap.`
          : `전역 수신 상태가 무너져(직전 ${previousTotal}척 → 현재 ${currentTotal}척) 판정을 보류했습니다(coverage_gap).`,
      );
    }
    if (coverageGapCells > 0) {
      notes.push(
        en
          ? `${coverageGapCells} cells excluded as coverage gaps (too few vessels or receiver gap).`
          : `수신 공백(coverage_gap)으로 판정에서 뺀 격자 ${coverageGapCells}곳.`,
      );
    }
  }

  const metaParts: Array<string | null> = [
    cellDeg != null ? (en ? `${cellDeg}° grid` : `격자 ${cellDeg}°`) : null,
    cellsEvaluated > 0 ? (en ? `${cellsEvaluated} cells judged` : `판정 ${cellsEvaluated}곳`) : null,
    lagMinutes != null ? (en ? `bucket lag ${lagMinutes}m` : `버킷 지연 ${lagMinutes}분`) : null,
    generatedAtText,
  ];

  return {
    id: "ais",
    heading: en ? "AIS GOING DARK · 30-MIN BUCKET COMPARISON" : "AIS 끄기 · 30분 버킷 대비 동시 소실",
    chip: chipInfo.chip,
    tone: chipInfo.tone,
    state,
    headline,
    meta: joinParts(metaParts),
    items,
    emptyText:
      state === "normal" && items.length === 0
        ? en
          ? "No cell exceeded the threshold."
          : "기준을 넘은 격자가 없습니다."
        : null,
    notes,
    limitations: en ? [] : asArray(P?.limitations).filter((l): l is string => typeof l === "string"),
    observationNote: observationNote(en),
    source: "D1 · ais_position_history",
    generatedAt,
    generatedAtText,
  };
}

/* ── ③ 공역 텅 빔(Airspace Emptying) ───────────────────────────────────── */

export function buildAirspaceEmptyingSection(
  snapshot: EarlyLayerSnapshot,
  lang: LabelLanguage,
): EarlyLayerSection {
  const en = lang === "en";
  const P = snapshot.state === "ready" ? asRecord(snapshot.payload) : null;
  const rawStatus =
    snapshot.state === "loading"
      ? "loading"
      : snapshot.state === "error" || !P
        ? "error"
        : P.ok === false
          ? "unavailable"
          : asString(P.status) ?? "unavailable";

  const stats = asRecord(P?.stats);
  const comparedCells = asNumber(stats?.comparedCells) ?? 0;
  const alertCells = asNumber(stats?.alertCells) ?? 0;
  const watchCells = asNumber(stats?.watchCells) ?? 0;
  const signals = asArray(P?.signals);
  const grid = asRecord(P?.grid);
  const cellDeg = asNumber(grid?.cellDeg);
  const gridCells = asNumber(grid?.cells) ?? 0;
  const aircraft = asNumber(grid?.aircraft) ?? 0;
  const baseline = asRecord(P?.baseline);
  const baselineState = asString(baseline?.state) ?? "no_samples";
  const baselineTable = asString(baseline?.table) ?? "airspace_cell_baseline_daily";
  const baselineCells = asNumber(baseline?.cellsWithBaseline) ?? 0;
  const windowDays = asNumber(baseline?.windowDays);
  const thresholds = asRecord(P?.thresholds);
  const minSamples = asNumber(thresholds?.minSamples);
  const note = asString(P?.note);
  const generatedAt = asString(P?.generatedAt);
  const generatedAtText = earlyLayerUtcStamp(generatedAt);

  const state =
    rawStatus === "ok" ? (alertCells > 0 ? "alert" : watchCells > 0 ? "watch" : "normal") : rawStatus;

  const chipInfo =
    state === "alert"
      ? { chip: en ? "ALERT" : "경보", tone: "alert" as const }
      : state === "watch"
        ? { chip: en ? "WATCH" : "주시", tone: "watch" as const }
        : chipFor(state, en);

  let headline: string;
  if (state === "loading") {
    headline = en ? "Loading airspace-emptying data…" : "공역 텅 빔 자료를 불러오는 중…";
  } else if (state === "error") {
    headline = en
      ? "No response — could not load airspace-emptying data."
      : "응답 없음 — 공역 텅 빔 자료를 불러오지 못했습니다.";
  } else if (state === "unavailable") {
    headline = en ? "Could not read D1 — nothing calculated." : note ?? "D1을 읽지 못해 계산하지 않았습니다.";
  } else if (gridCells === 0) {
    headline = en
      ? "No civil aircraft snapshot in the current window — nothing calculated."
      : note ?? "최근 수집 창 안에 민항기 스냅숏이 없어 계산하지 않았습니다.";
  } else if (baselineState === "missing_table") {
    headline = en
      ? `The peacetime baseline table (${baselineTable}) does not exist yet — no drop verdict. Judging starts automatically once ${minSamples ?? "—"} days of baseline samples accumulate.`
      : note ?? "평시 격자 기준선 표가 아직 없어 급감 판정을 하지 않았습니다.";
  } else if (baselineState === "no_samples") {
    headline = en
      ? `No peacetime baseline samples yet — no drop verdict. Judging starts automatically once ${minSamples ?? "—"} days of baseline samples accumulate.`
      : note ?? "평시 격자 기준선 표본이 아직 없어 급감 판정을 하지 않았습니다.";
  } else if (rawStatus === "insufficient_history") {
    headline = en
      ? `Baseline samples are below ${minSamples ?? "—"} days in every cell — no drop verdict.`
      : note ?? "기준선 표본이 부족한 격자뿐이라 급감 판정을 하지 않았습니다.";
  } else if (signals.length === 0) {
    headline = en
      ? `Compared ${comparedCells} of ${gridCells} current cells with the peacetime baseline — no drop verdict.`
      : note ?? "평시 기준선과 비교했고 급감 판정은 없습니다.";
  } else {
    headline = en
      ? `A drop versus the peacetime baseline was observed in ${signals.length} of ${comparedCells} compared cells (${gridCells} current cells). Cause unconfirmed.`
      : note ?? `${signals.length}곳에서 평시 기준선 대비 급감이 관측됐습니다. 원인은 미확인입니다.`;
  }

  const items: EarlyLayerItem[] = [];
  for (let i = 0; i < signals.length; i += 1) {
    const s = asRecord(signals[i]);
    if (!s) continue;
    const cellId = asString(s.cellId) ?? `cell-${i + 1}`;
    const severity = asString(s.severity) === "alert" ? "alert" : "watch";
    const center = asRecord(s.center);
    const coords = center ? earlyLayerCoords(center.lat, center.lng) : null;
    const currentCount = asNumber(s.currentCount);
    const baselineMean = asNumber(s.baselineMean);
    const dropPct = asNumber(s.dropPct);
    const absoluteDrop = asNumber(s.absoluteDrop);
    const sampleCount = asNumber(s.sampleCount);
    const baselineSource = asString(s.baselineSource);

    const lines: string[] = [];
    lines.push(
      en
        ? `${currentCount ?? "—"} now · baseline ${baselineMean != null ? round1(baselineMean) : "—"} · ${dropPct != null ? signedPct(dropPct) : "—"} (${absoluteDrop != null ? `-${round1(absoluteDrop)}` : "—"} aircraft)`
        : `현재 ${currentCount ?? "—"}대 · 기준선 ${baselineMean != null ? round1(baselineMean) : "—"}대 · ${dropPct != null ? signedPct(dropPct) : "—"} (${absoluteDrop != null ? `${round1(absoluteDrop)}대 감소` : "—"})`,
    );
    if (baselineSource === "utc_hour") {
      lines.push(
        en
          ? `UTC-hour baseline · ${sampleCount ?? "—"} day samples`
          : `UTC 시간별 기준선 · 표본 ${sampleCount ?? "—"}일`,
      );
    } else if (baselineSource === "overall") {
      lines.push(
        en ? `Overall baseline · ${sampleCount ?? "—"} day samples` : `전체 평균 기준선 · 표본 ${sampleCount ?? "—"}일`,
      );
    }
    const coordText = earlyLayerCoordText(coords);
    if (coordText) {
      lines.push(en ? `Cell center ${coordText}` : `격자 중심 ${coordText}`);
    }

    items.push({
      id: cellId,
      title: en ? `Cell ${cellId}` : `격자 ${cellId}`,
      badge: severity === "alert" ? (en ? "DROP ALERT" : "급감 경보") : en ? "WATCH" : "주시",
      tone: severity === "alert" ? "alert" : "watch",
      lines,
      coords,
      coordText,
    });
  }

  const metaParts: Array<string | null> = [
    cellDeg != null ? (en ? `${cellDeg}° grid` : `격자 ${cellDeg}°`) : null,
    en ? `${aircraft} civil aircraft` : `현재 민항기 ${aircraft}대`,
    en ? `${comparedCells} cells compared` : `비교 격자 ${comparedCells}곳`,
    en
      ? `baseline cells ${baselineCells}${windowDays != null ? ` (${windowDays}-day window)` : ""}`
      : `기준선 보유 ${baselineCells}곳${windowDays != null ? ` (${windowDays}일 창)` : ""}`,
    generatedAtText,
  ];

  return {
    id: "airspace",
    heading: en ? "AIRSPACE EMPTYING · CIVIL TRAFFIC DROP VS BASELINE" : "공역 텅 빔 · 민항기 기준선 대비 급감",
    chip: chipInfo.chip,
    tone: chipInfo.tone,
    state,
    headline,
    meta: joinParts(metaParts),
    items,
    emptyText:
      state === "normal" && items.length === 0
        ? en
          ? "No cell shows a drop versus the peacetime baseline."
          : "평시 기준선 대비 급감한 격자가 없습니다."
        : null,
    notes: [],
    limitations: en ? [] : asArray(P?.limitations).filter((l): l is string => typeof l === "string"),
    observationNote: observationNote(en),
    source: "D1 · adsb_aircraft (civ) · airspace_cell_baseline_daily",
    generatedAt,
    generatedAtText,
  };
}

/* ── ③ 레이스트랙 원형 체공(Racetrack Patterns) ────────────────────────── */

export function buildRacetrackSection(
  snapshot: EarlyLayerSnapshot,
  lang: LabelLanguage,
): EarlyLayerSection {
  const en = lang === "en";
  const P = snapshot.state === "ready" ? asRecord(snapshot.payload) : null;
  const rawStatus =
    snapshot.state === "loading"
      ? "loading"
      : snapshot.state === "error" || !P
        ? "error"
        : P.ok === false
          ? "unavailable"
          : asString(P.status) ?? "unavailable";

  const patterns = asArray(P?.patterns);
  const windowHours = asNumber(P?.windowHours);
  const pointsRead = asNumber(P?.pointsRead) ?? 0;
  const aircraftRead = asNumber(P?.aircraftRead) ?? 0;
  const thresholds = asRecord(P?.thresholds);
  const minPoints = asNumber(thresholds?.minPoints);
  const note = asString(P?.note);
  const generatedAt = asString(P?.generatedAt);
  const generatedAtText = earlyLayerUtcStamp(generatedAt);

  const state =
    rawStatus === "ok" ? (patterns.length > 0 ? "observed" : "normal") : rawStatus;

  const chipInfo =
    state === "observed"
      ? { chip: en ? "OBSERVED" : "관측", tone: "watch" as const }
      : chipFor(state, en);

  let headline: string;
  if (state === "loading") {
    headline = en ? "Loading racetrack-pattern data…" : "레이스트랙 원형 체공 자료를 불러오는 중…";
  } else if (state === "error") {
    headline = en
      ? "No response — could not load racetrack-pattern data."
      : "응답 없음 — 레이스트랙 원형 체공 자료를 불러오지 못했습니다.";
  } else if (state === "unavailable") {
    headline = en
      ? "Could not read D1 — track history could not be checked."
      : note ?? "D1을 읽지 못해 항적 이력을 확인하지 못했습니다.";
  } else if (state === "no_track_history") {
    headline = en
      ? `No military track with at least ${minPoints ?? "—"} points in the last ${windowHours ?? "—"}h — no verdict.`
      : note ?? "군용기 항적 이력이 모자라 판정하지 않았습니다.";
  } else if (patterns.length > 0) {
    headline = en
      ? `Looked at ${pointsRead} track points from ${aircraftRead} military aircraft in the last ${windowHours ?? "—"}h — ${patterns.length} racetrack/holding pattern(s) observed.`
      : note ?? `군용기 ${aircraftRead}대의 항적 ${pointsRead}점에서 원형 체공 ${patterns.length}건이 관측됐습니다.`;
  } else {
    headline = en
      ? `Looked at ${pointsRead} track points from ${aircraftRead} military aircraft in the last ${windowHours ?? "—"}h — no racetrack pattern observed.`
      : note ?? `군용기 ${aircraftRead}대의 항적 ${pointsRead}점을 봤고 원형 체공은 관측되지 않았습니다.`;
  }

  const items: EarlyLayerItem[] = [];
  for (let i = 0; i < patterns.length; i += 1) {
    const p = asRecord(patterns[i]);
    if (!p) continue;
    const aircraftId = asString(p.aircraftId) ?? asString(p.id) ?? `aircraft-${i + 1}`;
    const callsign = asString(p.callsign);
    const type = asString(p.type);
    const center = asRecord(p.center);
    const coords = center ? earlyLayerCoords(center.lat, center.lng) : null;
    const confidence = asString(p.confidence) === "observed_orbit" ? "observed_orbit" : "possible_orbit";
    const radiusKm = asNumber(p.radiusKm);
    const turnDeg = asNumber(p.cumulativeTurnDeg);
    const loops = asNumber(p.loops);
    const durationMinutes = asNumber(p.durationMinutes);
    const pointCount = asNumber(p.pointCount);
    const minAlt = asNumber(p.minAltitudeFt);
    const maxAlt = asNumber(p.maxAltitudeFt);
    const altitudeVerified = p.altitudeVerified === true;
    const startAt = asString(p.startAt);
    const endAt = asString(p.endAt);

    const lines: string[] = [];
    if (type) lines.push(en ? `Type ${type}` : `기종 ${type}`);
    lines.push(
      en
        ? `${turnDeg ?? "—"}° turn (${loops ?? "—"} loops) · radius ${radiusKm ?? "—"} km · ${durationMinutes ?? "—"} min · ${pointCount ?? "—"} points`
        : `선회 ${turnDeg ?? "—"}° (${loops ?? "—"}바퀴) · 반경 ${radiusKm ?? "—"}km · ${durationMinutes ?? "—"}분 · 점 ${pointCount ?? "—"}개`,
    );
    if (minAlt != null || maxAlt != null) {
      lines.push(
        en
          ? `Altitude ${minAlt ?? "—"}–${maxAlt ?? "—"} ft${altitudeVerified ? "" : " · some altitudes unverified"}`
          : `고도 ${minAlt ?? "—"}~${maxAlt ?? "—"} ft${altitudeVerified ? "" : " · 고도 일부 미확인"}`,
      );
    }
    const startText = earlyLayerUtcStamp(startAt);
    const endText = earlyLayerUtcStamp(endAt);
    if (startText || endText) {
      lines.push(`${startText ?? "—"} ~ ${endText ?? "—"}`);
    }
    if (coords) {
      lines.push(
        en
          ? `Orbit center ${earlyLayerCoordText(coords)} · ${aircraftId}`
          : `선회 중심 ${earlyLayerCoordText(coords)} · ${aircraftId}`,
      );
    }

    items.push({
      id: asString(p.id) ?? aircraftId,
      title: callsign ?? aircraftId,
      badge:
        confidence === "observed_orbit"
          ? en
            ? "OBSERVED ORBIT"
            : "관측 궤도"
          : en
            ? "POSSIBLE ORBIT"
            : "가능성",
      tone: confidence === "observed_orbit" ? "alert" : "watch",
      lines,
      coords,
      coordText: earlyLayerCoordText(coords),
    });
  }

  const metaParts: Array<string | null> = [
    windowHours != null ? (en ? `${windowHours}h window` : `최근 ${windowHours}시간`) : null,
    en ? `${aircraftRead} military aircraft` : `군용기 ${aircraftRead}대`,
    en ? `${pointsRead} track points` : `항적 ${pointsRead}점`,
    generatedAtText,
  ];

  return {
    id: "racetrack",
    heading: en ? "RACETRACK HOLDING PATTERN · MILITARY TRACKS" : "레이스트랙 원형 체공 · 군용기 항적",
    chip: chipInfo.chip,
    tone: chipInfo.tone,
    state,
    headline,
    meta: joinParts(metaParts),
    items,
    emptyText:
      state === "normal" && items.length === 0
        ? en
          ? "No racetrack pattern observed in the window."
          : "이 창 안에 관측된 원형 체공이 없습니다."
        : null,
    notes: [],
    limitations: en ? [] : asArray(P?.limitations).filter((l): l is string => typeof l === "string"),
    observationNote: observationNote(en),
    source: "D1 · adsb_track_history (mil, 30-min buckets)",
    generatedAt,
    generatedAtText,
  };
}

/* ── 4개 섹션 조립 ─────────────────────────────────────────────────────── */

/** 스냅숏 4종 → 패널이 그리는 순서 그대로 쓴 섹션 배열(② BGP · ② AIS · ③ 공역 · ③ 레이스트랙) */
export function buildEarlyLayerSections(
  lang: LabelLanguage,
  snapshots?: Partial<EarlyLayerSnapshotMap>,
): EarlyLayerSection[] {
  return [
    buildBgpAnomalySection(snapshotOf(snapshots, "bgp"), lang),
    buildAisGoingDarkSection(snapshotOf(snapshots, "ais"), lang),
    buildAirspaceEmptyingSection(snapshotOf(snapshots, "airspace"), lang),
    buildRacetrackSection(snapshotOf(snapshots, "racetrack"), lang),
  ];
}
