import { describe, expect, it } from "vitest";
import {
  SILENCE_BANNED_PHRASES,
  SILENCE_BOARD_NOTE,
  SILENCE_BOARD_TITLE,
  SILENCE_EXCLUDED_LABEL,
  SILENCE_NO_BASELINE_LABEL,
  SILENCE_NORMAL_LABEL,
  SILENCE_OBSERVATION_NOTE,
  buildSilenceBoard,
  containsBannedPhrase,
  emptySilenceBoard,
  evaluateSilenceSignal,
  formatSilenceDropPct,
  formatSilenceLastSeen,
  formatSilenceValue,
  type SilenceSignalInput,
} from "./silenceDetection";

const NOW = Date.parse("2026-12-22T10:00:00Z");

function signal(overrides: Partial<SilenceSignalInput> = {}): SilenceSignalInput {
  return {
    id: "strait:hormuz",
    group: "strait",
    label: { ko: "호르무즈 해협", en: "Strait of Hormuz" },
    source: "IMF PortWatch (IMF/Oxford)",
    sourceUrl: "https://portwatch.imf.org/",
    feedState: "ok",
    current: 60,
    baseline: 60,
    baselineSampleDays: 90,
    minBaselineSamples: 20,
    baselineNote: { ko: "최근 7일 vs 직전 90일", en: "7d vs prior 90d" },
    lastSeenAt: "2026-12-21T00:00:00.000Z",
    observedAt: "2026-12-21T00:00:00.000Z",
    unit: { ko: "척/일", en: "ships/day" },
    ...overrides,
  };
}

describe("evaluateSilenceSignal — 침묵 판정", () => {
  it("0건이면 기준선이 양수일 때 침묵으로 관측하고, 건조한 허용 문구만 쓴다", () => {
    const view = evaluateSilenceSignal(signal({ current: 0, baseline: 82.4 }), NOW);
    expect(view.verdict).toBe("silence");
    expect(view.judgesSilence).toBe(true);
    expect(view.isZero).toBe(true);
    expect(view.dropPct).toBe(-100);
    expect(view.statusLabel.ko).toBe("평시 대비 신호 급감/미수신 관측 — 원인 미확인(장비·AIS 끔·통신 차단 등)");
    expect(view.verdictDetail.ko).toContain("0건");
    // 표시 근거가 함께 남는다
    expect(view.baseline).toBe(82.4);
    expect(view.current).toBe(0);
    expect(view.lastSeenAt).toBe("2026-12-21T00:00:00.000Z");
    expect(view.source).toBe("IMF PortWatch (IMF/Oxford)");
  });

  it("기본 임계(-40%) 이하로 줄면 침묵, 임계 안이면 평시 범위다", () => {
    const dropped = evaluateSilenceSignal(signal({ current: 30, baseline: 60 }), NOW);
    expect(dropped.verdict).toBe("silence");
    expect(dropped.dropPct).toBe(-50);

    const edge = evaluateSilenceSignal(signal({ current: 36, baseline: 60 }), NOW);
    expect(edge.dropPct).toBe(-40);
    expect(edge.verdict).toBe("silence");

    const within = evaluateSilenceSignal(signal({ current: 37, baseline: 60 }), NOW);
    expect(within.verdict).toBe("normal");
    expect(within.judgesSilence).toBe(false);
    expect(within.statusLabel.ko).toBe("평시 범위");
  });

  it("신호별 임계(%)를 넘기면 그 임계로 판정한다 — BGP -25%", () => {
    const bgp = signal({ group: "bgp", current: 800, baseline: 1200, dropPctThreshold: -25 });
    expect(evaluateSilenceSignal(bgp, NOW).verdict).toBe("silence");
    const mild = signal({ group: "bgp", current: 1000, baseline: 1200, dropPctThreshold: -25 });
    expect(evaluateSilenceSignal(mild, NOW).verdict).toBe("normal");
  });
});

describe("evaluateSilenceSignal — 장애·stale 제외(절대 침묵 금지)", () => {
  for (const feedState of ["unavailable", "error", "stale"] as const) {
    it(`feedState=${feedState}이면 현재 0건·기준선 있음이어도 침묵으로 판정하지 않는다`, () => {
      const view = evaluateSilenceSignal(signal({ feedState, current: 0, baseline: 100 }), NOW);
      expect(view.verdict).toBe("excluded_unavailable");
      expect(view.judgesSilence).toBe(false);
      expect(view.statusLabel.ko).toBe("수집 상태 확인 불가 · 침묵 판정 제외");
      expect(view.statusLabel.ko).toBe(SILENCE_EXCLUDED_LABEL.ko);
      expect(view.reason).toMatch(/^feed_/);
    });
  }

  it("API 403/503 실패 같은 error 상태에서는 값이 없어도 기준선 미확보로 돌리지 않고 제외한다", () => {
    const view = evaluateSilenceSignal(signal({ feedState: "error", current: null, baseline: null }), NOW);
    expect(view.verdict).toBe("excluded_unavailable");
    expect(view.reason).toBe("feed_error");
  });

  it("maxAgeHours를 넘긴 lastSeenAt은 stale로 제외한다", () => {
    const old = evaluateSilenceSignal(
      signal({ current: 0, baseline: 100, lastSeenAt: "2026-12-20T00:00:00.000Z", maxAgeHours: 25 }),
      NOW,
    );
    expect(old.verdict).toBe("excluded_unavailable");
    expect(old.reason).toBe("stale_last_seen");
    expect(old.statusLabel.ko).toBe(SILENCE_EXCLUDED_LABEL.ko);

    const fresh = evaluateSilenceSignal(
      signal({ current: 0, baseline: 100, lastSeenAt: "2026-12-22T09:30:00.000Z", maxAgeHours: 25 }),
      NOW,
    );
    expect(fresh.verdict).toBe("silence");
  });
});

describe("evaluateSilenceSignal — 기준선 미확보 시 미판정", () => {
  it("기준선이 없으면 0건이어도 침묵으로 판정하지 않는다", () => {
    const view = evaluateSilenceSignal(signal({ current: 0, baseline: null, baselineSampleDays: 0 }), NOW);
    expect(view.verdict).toBe("baseline_missing");
    expect(view.judgesSilence).toBe(false);
    expect(view.statusLabel.ko).toBe("기준선 미확보");
    expect(view.statusLabel.ko).toBe(SILENCE_NO_BASELINE_LABEL.ko);
  });

  it("표본 일수가 최소치보다 적으면 기준선 미확보다", () => {
    const view = evaluateSilenceSignal(signal({ current: 0, baseline: 20, baselineSampleDays: 3, minBaselineSamples: 4 }), NOW);
    expect(view.verdict).toBe("baseline_missing");
    expect(view.reason).toBe("samples_insufficient");
    expect(view.statusLabel.ko).toBe(SILENCE_NO_BASELINE_LABEL.ko);
    expect(view.verdictDetail.ko).toContain("3/4");
  });

  it("기준선이 0이거나 floor보다 작으면 표본이 묽어 판정하지 않는다", () => {
    const zero = evaluateSilenceSignal(signal({ current: 0, baseline: 0 }), NOW);
    expect(zero.verdict).toBe("baseline_missing");
    expect(zero.reason).toBe("baseline_zero");

    const thin = evaluateSilenceSignal(signal({ current: 0, baseline: 2, baselineFloor: 5 }), NOW);
    expect(thin.verdict).toBe("baseline_missing");
    expect(thin.reason).toBe("baseline_below_floor");
  });

  it("현재 값이 없으면(feed는 ok) 기준선 미확보로 미판정한다", () => {
    const view = evaluateSilenceSignal(signal({ current: null, baseline: 60 }), NOW);
    expect(view.verdict).toBe("baseline_missing");
    expect(view.reason).toBe("value_missing");
  });
});

describe("buildSilenceBoard", () => {
  it("침묵 → 기준선 미확보 → 제외 → 평시 순으로 정렬하고 개수를 센다", () => {
    const board = buildSilenceBoard(
      [
        signal({ id: "normal", current: 58, baseline: 60 }),
        signal({ id: "excluded", feedState: "stale", current: 0, baseline: 60 }),
        signal({ id: "no-base", current: 0, baseline: null, baselineSampleDays: 0 }),
        signal({ id: "silence-mild", current: 21, baseline: 60 }),
        signal({ id: "silence-zero", current: 0, baseline: 60 }),
      ],
      NOW,
    );
    expect(board.signals.map((v) => v.id)).toEqual(["silence-zero", "silence-mild", "no-base", "excluded", "normal"]);
    expect(board.counts).toEqual({ total: 5, silent: 2, normal: 1, baselineMissing: 1, excluded: 1 });
    expect(board.allExcluded).toBe(false);
    expect(board.generatedAt).toBe(new Date(NOW).toISOString());
  });

  it("모든 신호가 제외면 allExcluded이고 관측은 비어 있다", () => {
    const board = buildSilenceBoard(
      [
        signal({ id: "a", feedState: "unavailable", current: 0, baseline: 60 }),
        signal({ id: "b", feedState: "error", current: 0, baseline: 60 }),
      ],
      NOW,
    );
    expect(board.allExcluded).toBe(true);
    expect(board.observed).toHaveLength(0);
    expect(board.excluded).toHaveLength(2);
  });

  it("요청 실패 보드는 requestFailed만 세우고 판정 값을 만들지 않는다", () => {
    const board = emptySilenceBoard(NOW, { requestFailed: true });
    expect(board.requestFailed).toBe(true);
    expect(board.signals).toHaveLength(0);
    expect(board.counts.total).toBe(0);
  });
});

describe("금지 문구 고정 — 단정·공포 표현이 어디에도 없다", () => {
  it("금지 문구 목록이 브리프의 단정·공포 문구를 포함한다", () => {
    for (const banned of ["기습", "임박", "전쟁", "직전", "공격", "imminent"]) {
      expect(SILENCE_BANNED_PHRASES).toContain(banned);
    }
  });

  it("모든 라벨·문구와 모든 판정 줄이 금지 문구를 쓰지 않는다", () => {
    const texts = [
      SILENCE_OBSERVATION_NOTE,
      SILENCE_EXCLUDED_LABEL,
      SILENCE_NO_BASELINE_LABEL,
      SILENCE_NORMAL_LABEL,
      SILENCE_BOARD_TITLE,
      SILENCE_BOARD_NOTE,
    ];
    const views = [
      evaluateSilenceSignal(signal({ current: 0, baseline: 60 }), NOW),
      evaluateSilenceSignal(signal({ current: 30, baseline: 60 }), NOW),
      evaluateSilenceSignal(signal({ current: 60, baseline: 60 }), NOW),
      evaluateSilenceSignal(signal({ baseline: null, current: 0 }), NOW),
      evaluateSilenceSignal(signal({ feedState: "stale", current: 0 }), NOW),
      evaluateSilenceSignal(signal({ feedState: "error", current: 0 }), NOW),
      evaluateSilenceSignal(signal({ feedState: "unavailable", current: null }), NOW),
    ];
    for (const t of texts) {
      for (const lang of ["ko", "en"] as const) {
        expect(containsBannedPhrase(t[lang]), `${lang}:${t[lang]}`).toBe(false);
      }
    }
    for (const view of views) {
      for (const lang of ["ko", "en"] as const) {
        expect(containsBannedPhrase(view.statusLabel[lang]), view.statusLabel[lang]).toBe(false);
        expect(containsBannedPhrase(view.verdictDetail[lang]), view.verdictDetail[lang]).toBe(false);
      }
    }
  });
});

describe("표시 포맷", () => {
  it("값·변화율·마지막 관측 시각을 건조하게 적는다", () => {
    expect(formatSilenceValue(0, { ko: "척/일", en: "ships/day" }, "ko")).toBe("0 척/일");
    expect(formatSilenceValue(82.44, { ko: "척/일", en: "ships/day" }, "ko")).toBe("82.4 척/일");
    expect(formatSilenceValue(null, null, "en")).toBe("—");
    expect(formatSilenceDropPct(-100)).toBe("-100.0%");
    expect(formatSilenceDropPct(null)).toBe("—");
    expect(formatSilenceLastSeen("2026-12-21T00:00:00.000Z", "ko")).toBe("마지막 관측 2026-12-21 UTC");
    expect(formatSilenceLastSeen("2026-12-22T09:30:00.000Z", "en")).toBe("Last seen 2026-12-22 09:30 UTC");
    expect(formatSilenceLastSeen(null, "ko")).toBe("마지막 관측 미확인");
  });
});
