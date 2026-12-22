/**
 * 「침묵 감지(Silence Detection)」 — 평시 대비 신호 급감·미수신 관측 판정(순수 모듈).
 *
 * 목적: 매일 평소처럼 잡히던 해협 통항·AIS 게이트·BGP 프리픽스·ADS-B 스냅숏 신호가
 * 갑자기 0건이거나 평시 기준선보다 크게 줄었을 때, 그것을 「관측 사실」로만 적는다.
 *
 * 엄격한 팩트주의 규칙
 *  1. 수집기 장애·API 403/503·stale·unavailable 상태는 절대 「침묵」으로 판정하지 않는다.
 *     → `excluded_unavailable` · 표시 문구 「수집 상태 확인 불가 · 침묵 판정 제외」.
 *  2. 평시 기준선(또는 최소 표본)이 없으면 침묵 판정을 하지 않는다.
 *     → `baseline_missing` · 표시 문구 「기준선 미확보」.
 *  3. 판정 어휘는 건조한 사실만 쓴다. 「기습·임박·전쟁·직전·공격」 같은 단정·공포 문구는
 *     금지어(SILENCE_BANNED_PHRASES)로 고정하고 테스트가 막는다.
 *  4. 표시에는 현재 값·평시 기준치·마지막 관측 시각·출처를 함께 남긴다.
 *
 * React·네트워크·저장소 없음. 입력은 호출측이 넘긴 신호 목록뿐이다.
 */

export type SilenceLang = "ko" | "en";
export type SilenceText = { ko: string; en: string };

/** 수집기/피드 상태. `ok`가 아니면 침묵 판정에서 제외한다 */
export type SilenceFeedState = "ok" | "stale" | "unavailable" | "error";

export type SilenceVerdict = "silence" | "normal" | "baseline_missing" | "excluded_unavailable";

export type SilenceGroup = "strait" | "ais_gate" | "bgp" | "adsb" | "other";

/** 신호 묶음 — 데이터 원천별 매핑이 만든 순수 입력 */
export type SilenceSignalInput = {
  id: string;
  group: SilenceGroup;
  label: SilenceText;
  /** 출처 이름(예: IMF PortWatch) */
  source: string;
  sourceUrl?: string | null;
  /** 수집기/피드 상태. `ok`가 아니면 절대 침묵으로 판정하지 않는다 */
  feedState: SilenceFeedState;
  /** 현재 관측값. 0 가능, null이면 값 없음 */
  current: number | null;
  /** 평시 기준선. null이면 기준선 없음 */
  baseline: number | null;
  /** 기준선을 만든 표본 일수(예: 포트워치 90일, AIS 게이트 7일 중 관측 일수) */
  baselineSampleDays: number | null;
  /** 기준선 인정 최소 표본 일수 */
  minBaselineSamples: number;
  /** 이 아래의 기준선은 표본 부족으로 본다(예: AIS 게이트 5건/일). 기본 0 */
  baselineFloor?: number;
  /** 기준선 창 설명 */
  baselineNote?: SilenceText | null;
  /** 마지막으로 실제 관측된 시각(ISO) */
  lastSeenAt: string | null;
  /** 관측 기준 시각(ISO) */
  observedAt?: string | null;
  unit?: SilenceText | null;
  /** 급감 판정 임계(%) — 음수. 기본 -40 */
  dropPctThreshold?: number;
  /** 이 나이(시간)를 넘긴 관측은 stale로 제외한다. 없으면 feedState만 본다 */
  maxAgeHours?: number;
};

export type SilenceSignalView = {
  id: string;
  group: SilenceGroup;
  label: SilenceText;
  source: string;
  sourceUrl: string | null;
  feedState: SilenceFeedState;
  verdict: SilenceVerdict;
  /** 침묵 판정을 실제로 한 신호인가(verdict === "silence") */
  judgesSilence: boolean;
  /** 0건 완전 미수신인가 */
  isZero: boolean;
  current: number | null;
  baseline: number | null;
  /** (현재 − 기준선) / 기준선 × 100, 반올림 1자리. 계산 불가면 null */
  dropPct: number | null;
  dropPctThreshold: number;
  unit: SilenceText | null;
  baselineNote: SilenceText | null;
  lastSeenAt: string | null;
  observedAt: string | null;
  /** 상태 문구 — 침묵이면 「평시 대비 신호 급감/미수신 관측 — 원인 미확인(…)」 */
  statusLabel: SilenceText;
  /** 한 줄 상세(건조한 수치) */
  verdictDetail: SilenceText;
  /** 내부 사유 코드 */
  reason: string;
};

/** `/api/layers/silence-detection` 응답 — 판정 전 신호 입력 목록 */
export type SilenceDetectionPayload = {
  ok: boolean;
  generatedAt: string;
  signals: SilenceSignalInput[];
  error?: string;
};

export type SilenceBoardCounts = {
  total: number;
  silent: number;
  normal: number;
  baselineMissing: number;
  excluded: number;
};

export type SilenceBoard = {
  generatedAt: string;
  signals: SilenceSignalView[];
  /** 침묵(급감·미수신) 관측 — 가장 앞에 */
  observed: SilenceSignalView[];
  baselineMissing: SilenceSignalView[];
  excluded: SilenceSignalView[];
  normal: SilenceSignalView[];
  counts: SilenceBoardCounts;
  /** 요청 자체가 실패해 판정할 신호가 하나도 없는 상태 */
  requestFailed: boolean;
  /** 모든 신호가 수집 상태 확인 불가로 제외됐는가 */
  allExcluded: boolean;
};

/** 침묵 관측의 유일한 허용 문구 — 단정·공포 표현 금지 */
export const SILENCE_OBSERVATION_NOTE: SilenceText = {
  ko: "평시 대비 신호 급감/미수신 관측 — 원인 미확인(장비·AIS 끔·통신 차단 등)",
  en: "Observed sharp signal drop / no reception vs. normal baseline — cause unconfirmed (equipment, AIS off, comms cut, etc.)",
};

export const SILENCE_EXCLUDED_LABEL: SilenceText = {
  ko: "수집 상태 확인 불가 · 침묵 판정 제외",
  en: "Collection status unavailable · excluded from silence judgment",
};

export const SILENCE_NO_BASELINE_LABEL: SilenceText = {
  ko: "기준선 미확보",
  en: "No baseline established",
};

export const SILENCE_NORMAL_LABEL: SilenceText = {
  ko: "평시 범위",
  en: "Within normal range",
};

export const SILENCE_BOARD_TITLE: SilenceText = {
  ko: "침묵 감지 · 평시 대비 급감 관측",
  en: "Silence detection · drop vs. normal baseline",
};

export const SILENCE_BOARD_NOTE: SilenceText = {
  ko: "값이 0이거나 평시 기준선보다 크게 줄어든 신호만 적는다. 수집기 장애·지연(stale)은 침묵으로 세지 않는다.",
  en: "Lists signals at zero or sharply below the normal baseline. Collector failures and stale feeds are never counted as silence.",
};

/** 절대 쓰지 않는 단정·공포 문구(소문자 비교) */
export const SILENCE_BANNED_PHRASES: readonly string[] = [
  "기습",
  "임박",
  "전쟁",
  "직전",
  "공격",
  "침공",
  "imminent",
  "invasion",
  "attack",
];

/** 기본 급감 임계(%) — 0건이 아니더라도 이 이하로 줄면 침묵 관측으로 본다 */
export const SILENCE_DEFAULT_DROP_PCT = -40;

/** 급감 임계 정규화 — 음수만 인정(양수·NaN이면 기본값) */
export function normalizeDropThreshold(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value >= 0) {
    return SILENCE_DEFAULT_DROP_PCT;
  }
  return value;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** 금지 문구가 들어 있는지 — 테스트·가드용 */
export function containsBannedPhrase(text: string): boolean {
  const lower = text.toLowerCase();
  return SILENCE_BANNED_PHRASES.some((phrase) => lower.includes(phrase));
}

function detailText(ko: string, en: string): SilenceText {
  return { ko, en };
}

function ageHoursOf(iso: string | null | undefined, nowMs: number): number | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts) || !Number.isFinite(nowMs)) return null;
  return (nowMs - ts) / 3_600_000;
}

function excludedDetail(feedState: SilenceFeedState, reason: string): SilenceText {
  if (feedState === "stale" || reason === "stale_last_seen") {
    return detailText("수집 지연(stale) · 판정 제외", "Stale collection · excluded");
  }
  if (feedState === "error") {
    return detailText("수집 오류 · 판정 제외", "Collection error · excluded");
  }
  return detailText("수집 상태 확인 불가 · 판정 제외", "Collection unavailable · excluded");
}

/**
 * 신호 하나를 판정한다.
 *
 * 순서(중요)
 *  1) feedState !== "ok" 또는 maxAgeHours 초과 → `excluded_unavailable` (침묵 아님)
 *  2) 현재 값이 유효하지 않거나 기준선·표본 부족 → `baseline_missing` (침묵 아님)
 *  3) 현재 값 0 → `silence`
 *  4) 변화율 ≤ 임계(기본 -40%) → `silence`
 *  5) 그 밖 → `normal`
 */
export function evaluateSilenceSignal(input: SilenceSignalInput, nowMs: number = Date.now()): SilenceSignalView {
  const threshold = normalizeDropThreshold(input.dropPctThreshold);
  const unit = input.unit ?? null;
  const baselineNote = input.baselineNote ?? null;
  const observedAt = input.observedAt ?? null;
  const base = {
    id: input.id,
    group: input.group,
    label: input.label,
    source: input.source,
    sourceUrl: input.sourceUrl ?? null,
    feedState: input.feedState,
    judgesSilence: false,
    isZero: false,
    current: input.current,
    baseline: input.baseline,
    dropPct: null as number | null,
    dropPctThreshold: threshold,
    unit,
    baselineNote,
    lastSeenAt: input.lastSeenAt,
    observedAt,
  };

  // 1) 수집기 상태 — 장애·지연은 절대 침묵이 아니다
  if (input.feedState !== "ok") {
    const reason =
      input.feedState === "stale" ? "feed_stale" : input.feedState === "error" ? "feed_error" : "feed_unavailable";
    return {
      ...base,
      verdict: "excluded_unavailable",
      statusLabel: SILENCE_EXCLUDED_LABEL,
      verdictDetail: excludedDetail(input.feedState, reason),
      reason,
    };
  }
  if (typeof input.maxAgeHours === "number" && Number.isFinite(input.maxAgeHours) && input.maxAgeHours > 0) {
    const age = ageHoursOf(input.lastSeenAt, nowMs);
    if (age == null || age > input.maxAgeHours) {
      return {
        ...base,
        verdict: "excluded_unavailable",
        statusLabel: SILENCE_EXCLUDED_LABEL,
        verdictDetail: excludedDetail("stale", "stale_last_seen"),
        reason: "stale_last_seen",
      };
    }
  }

  // 2) 값·기준선·표본 확인 — 부족하면 침묵 판정을 하지 않는다
  const current = input.current;
  if (!isFiniteNumber(current) || current < 0) {
    return {
      ...base,
      verdict: "baseline_missing",
      statusLabel: SILENCE_NO_BASELINE_LABEL,
      verdictDetail: detailText("현재 값 없음 · 미판정", "No current value · not judged"),
      reason: "value_missing",
    };
  }
  const baseline = input.baseline;
  const minSamples = isFiniteNumber(input.minBaselineSamples) ? input.minBaselineSamples : 1;
  const samples = isFiniteNumber(input.baselineSampleDays) ? input.baselineSampleDays : 0;
  const floor = isFiniteNumber(input.baselineFloor) ? input.baselineFloor : 0;
  if (!isFiniteNumber(baseline) || baseline <= 0 || baseline < floor || samples < minSamples) {
    const reason =
      !isFiniteNumber(baseline) || baseline <= 0
        ? "baseline_zero"
        : baseline < floor
          ? "baseline_below_floor"
          : "samples_insufficient";
    return {
      ...base,
      current,
      verdict: "baseline_missing",
      statusLabel: SILENCE_NO_BASELINE_LABEL,
      verdictDetail:
        reason === "samples_insufficient"
          ? detailText(`표본 ${samples}/${minSamples}일 · 미판정`, `Samples ${samples}/${minSamples}d · not judged`)
          : detailText("평시 기준선 없음 · 미판정", "No normal baseline · not judged"),
      reason,
    };
  }

  const dropPct = round1(((current - baseline) / baseline) * 100);
  const pctText = `${dropPct > 0 ? "+" : ""}${dropPct.toFixed(1)}%`;

  // 3) 0건 완전 미수신
  if (current === 0) {
    return {
      ...base,
      current,
      baseline,
      dropPct,
      verdict: "silence",
      judgesSilence: true,
      isZero: true,
      statusLabel: SILENCE_OBSERVATION_NOTE,
      verdictDetail: detailText("0건 미수신", "0 received"),
      reason: "zero_signal",
    };
  }

  // 4) 급감
  if (dropPct <= threshold) {
    return {
      ...base,
      current,
      baseline,
      dropPct,
      verdict: "silence",
      judgesSilence: true,
      statusLabel: SILENCE_OBSERVATION_NOTE,
      verdictDetail: detailText(`평시 대비 ${pctText}`, `${pctText} vs. baseline`),
      reason: "drop_below_threshold",
    };
  }

  // 5) 평시 범위
  return {
    ...base,
    current,
    baseline,
    dropPct,
    verdict: "normal",
    statusLabel: SILENCE_NORMAL_LABEL,
    verdictDetail: detailText(`평시 대비 ${pctText}`, `${pctText} vs. baseline`),
    reason: "within_range",
  };
}

const VERDICT_RANK: Record<SilenceVerdict, number> = {
  silence: 0,
  baseline_missing: 1,
  excluded_unavailable: 2,
  normal: 3,
};

function sortViews(views: SilenceSignalView[]): SilenceSignalView[] {
  return [...views].sort((a, b) => {
    const rank = VERDICT_RANK[a.verdict] - VERDICT_RANK[b.verdict];
    if (rank !== 0) return rank;
    if (a.verdict === "silence") {
      const da = a.dropPct ?? 0;
      const db = b.dropPct ?? 0;
      if (da !== db) return da - db;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** 신호 목록 → 카드가 그대로 그리는 보드. 정렬: 침묵 → 기준선 미확보 → 제외 → 평시 */
export function buildSilenceBoard(signals: readonly SilenceSignalInput[], nowMs: number = Date.now()): SilenceBoard {
  const views = sortViews(signals.map((signal) => evaluateSilenceSignal(signal, nowMs)));
  const observed = views.filter((v) => v.verdict === "silence");
  const baselineMissing = views.filter((v) => v.verdict === "baseline_missing");
  const excluded = views.filter((v) => v.verdict === "excluded_unavailable");
  const normal = views.filter((v) => v.verdict === "normal");
  const total = views.length;
  return {
    generatedAt: new Date(nowMs).toISOString(),
    signals: views,
    observed,
    baselineMissing,
    excluded,
    normal,
    counts: {
      total,
      silent: observed.length,
      normal: normal.length,
      baselineMissing: baselineMissing.length,
      excluded: excluded.length,
    },
    requestFailed: false,
    allExcluded: total > 0 && excluded.length === total,
  };
}

/** 요청 실패·로딩 전 — 판정할 신호 없이 「수집 상태 확인 불가」만 남긴다 */
export function emptySilenceBoard(nowMs: number = Date.now(), opts: { requestFailed?: boolean } = {}): SilenceBoard {
  return {
    generatedAt: new Date(nowMs).toISOString(),
    signals: [],
    observed: [],
    baselineMissing: [],
    excluded: [],
    normal: [],
    counts: { total: 0, silent: 0, normal: 0, baselineMissing: 0, excluded: 0 },
    requestFailed: opts.requestFailed === true,
    allExcluded: false,
  };
}

/** 숫자 + 단위 표시 — 없으면 「—」 */
export function formatSilenceValue(value: number | null, unit: SilenceText | null, lang: SilenceLang): string {
  if (!isFiniteNumber(value)) return "—";
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1);
  const u = unit ? ` ${unit[lang]}` : "";
  return `${rounded}${u}`;
}

/** 변화율 표시 — 없으면 「—」 */
export function formatSilenceDropPct(dropPct: number | null): string {
  if (!isFiniteNumber(dropPct)) return "—";
  return `${dropPct > 0 ? "+" : ""}${dropPct.toFixed(1)}%`;
}

/** 마지막 관측 시각 — UTC 연월일 시:분(일 단위 자료는 날짜만) */
export function formatSilenceLastSeen(lastSeenAt: string | null, lang: SilenceLang): string {
  if (!lastSeenAt) return lang === "en" ? "Last seen unknown" : "마지막 관측 미확인";
  const ts = Date.parse(lastSeenAt);
  if (!Number.isFinite(ts)) return lang === "en" ? "Last seen unknown" : "마지막 관측 미확인";
  const iso = new Date(ts).toISOString();
  const date = iso.slice(0, 10);
  const time = iso.slice(11, 16);
  const stamp = time === "00:00" ? `${date} UTC` : `${date} ${time} UTC`;
  return lang === "en" ? `Last seen ${stamp}` : `마지막 관측 ${stamp}`;
}
