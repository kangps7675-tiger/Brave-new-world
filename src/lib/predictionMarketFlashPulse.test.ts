import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { FlashAlert } from "@/lib/flashAlert";
import {
  acknowledgePredictionMarketPulse,
  advancePredictionMarketPulse,
  clearPredictionMarketPulse,
  EMPTY_PREDICTION_MARKET_PULSE,
  isMarketRelatedFlash,
  PM_PULSE_COUNT,
  PM_PULSE_CYCLE_MS,
  PM_PULSE_MS,
  PM_STATIC_HOLD_MS,
  predictionMarketPulseClass,
  predictionMarketPulseHoldMs,
  predictionMarketPulseMode,
} from "@/lib/predictionMarketFlashPulse";

/**
 * 예측시장 입구 깜빡임(시장 관련 Flash) — 순수 판정.
 *
 * - 시장 관련 Flash만 울린다(일반 속보·물리 신호·조건 경보는 아니다).
 * - 첫 스냅샷은 기준선이다 — 마운트 전에 이미 서 있던 Flash로는 울리지 않는다.
 * - 같은 Flash id는 한 번만. 이미 깜빡이는 동안 새 Flash가 와도 처음부터 다시 돌리지 않는다.
 * - 예측시장 창을 열면(acknowledge) 지운다.
 * - 모션 줄이기·저사양이면 애니메이션(pulse)이 아니라 정지 점(static).
 */

function alert(partial: Partial<FlashAlert> & { id: string }): FlashAlert {
  return {
    kind: "breaking",
    title: "t",
    source: null,
    category: null,
    market: null,
    macro: null,
    marketSurge: null,
    marketSession: null,
    physicalAnomaly: null,
    lat: null,
    lng: null,
    at: 1_000,
    ...partial,
  };
}

const market = {
  question: "Will X happen?",
  probability: 0.42,
  change: 0.03,
  url: null,
};

const surgeAlert = alert({ id: "surge:1", kind: "surge", market });
const breakingAlert = alert({ id: "breaking:1", kind: "breaking", category: "flash" });

describe("isMarketRelatedFlash — 무엇을 시장 관련 Flash로 보나", () => {
  it("폴리마켓 급등·급락 · 실물 자산 급변 · 장 세션은 시장 관련이다", () => {
    expect(isMarketRelatedFlash(alert({ id: "a", kind: "surge" }))).toBe(true);
    expect(isMarketRelatedFlash(alert({ id: "b", kind: "drop" }))).toBe(true);
    expect(isMarketRelatedFlash(alert({ id: "c", kind: "market_surge" }))).toBe(true);
    expect(isMarketRelatedFlash(alert({ id: "d", kind: "market_session" }))).toBe(true);
  });

  it("Flash에 예측 마켓 시세·자산 급변·장 세션·매크로 일정이 붙으면 시장 관련이다", () => {
    expect(isMarketRelatedFlash(alert({ id: "e", kind: "breaking", market }))).toBe(true);
    expect(
      isMarketRelatedFlash(
        alert({
          id: "f",
          kind: "breaking",
          marketSurge: {
            symbol: "CL=F",
            changePercent: 2.4,
            price: 71.2,
            probability: null,
            question: null,
          },
        }),
      ),
    ).toBe(true);
    expect(
      isMarketRelatedFlash(
        alert({
          id: "g",
          kind: "breaking",
          marketSession: {
            market: "us",
            event: "market-open",
            dayKey: "2026-12-22",
            localTime: "09:30 ET",
            headlineKo: "미국 증시 개장",
            headlineEn: "US market open",
            detailKo: "",
            detailEn: "",
          },
        }),
      ),
    ).toBe(true);
    expect(
      isMarketRelatedFlash(
        alert({
          id: "h",
          kind: "breaking",
          macro: {
            trigger: "imminent",
            row: { event: { id: "cpi" } } as never,
          },
        }),
      ),
    ).toBe(true);
  });

  it("긴급공시·무기수출(filing) · 국책·인프라 투자(capex)는 시장 관련이다", () => {
    expect(isMarketRelatedFlash(alert({ id: "i", kind: "breaking", category: "filing" }))).toBe(true);
    expect(isMarketRelatedFlash(alert({ id: "j", kind: "breaking", category: "capex" }))).toBe(true);
  });

  it("선행 시장신호의 후속 교차확인은 시장 관련이다 — 일반 후속은 아니다", () => {
    const retro = (kind: "market" | "energy", marketId: string | null) =>
      alert({
        id: `retro:${kind}:${marketId ?? "none"}`,
        kind: "breaking",
        retroactive: {
          relation: "signal_followup",
          kindLabelKo: "선행 신호",
          kindLabelEn: "Earlier signal",
          signal: {
            kind,
            titleKo: "t",
            titleEn: "t",
            at: 1,
            lat: null,
            lng: null,
            sourceUrl: null,
            provider: null,
          },
          news: {
            id: "n1",
            title: "news",
            source: "Reuters",
            at: 2,
            url: "https://example.com/n1",
            publishedAt: null,
            verified: true,
          },
          marketId,
          marketQuestion: null,
          insightKo: "",
          insightEn: "",
        },
      });
    expect(isMarketRelatedFlash(retro("market", null))).toBe(true);
    expect(isMarketRelatedFlash(retro("energy", "m-1"))).toBe(true);
    expect(isMarketRelatedFlash(retro("energy", null))).toBe(false);
  });

  it("일반 속보 · 타격 · 선박 · 조건 경보 · 물리 신호는 시장 관련이 아니다", () => {
    expect(isMarketRelatedFlash(breakingAlert)).toBe(false);
    expect(isMarketRelatedFlash(alert({ id: "k", category: "strike" }))).toBe(false);
    expect(isMarketRelatedFlash(alert({ id: "l", category: "ship" }))).toBe(false);
    expect(isMarketRelatedFlash(alert({ id: "m", category: "rule" }))).toBe(false);
    expect(
      isMarketRelatedFlash(
        alert({
          id: "n",
          physicalAnomaly: {
            kind: "gps-jam",
            sensor: "gps",
            sensorKo: "GPS",
            sensorEn: "GPS",
            dedupKey: "gps-1",
            factKo: "fact",
            factEn: "fact",
            relatedAssets: ["CL=F"],
          },
        }),
      ),
    ).toBe(false);
  });
});

describe("advancePredictionMarketPulse — 첫 스냅샷은 기준선, 새 시장 Flash만 울린다", () => {
  it("첫 스냅샷에 이미 서 있던 시장 Flash는 울리지 않는다(첫 로드 무반응)", () => {
    const { state, pulse } = advancePredictionMarketPulse(EMPTY_PREDICTION_MARKET_PULSE, [surgeAlert, null]);
    expect(pulse).toBeNull();
    expect(state.hydrated).toBe(true);
    expect(state.alertId).toBeNull();
    expect(state.pulseSeq).toBe(0);
    expect(state.seen).toContain(surgeAlert.id);
  });

  it("첫 스냅샷이 비어 있었고 뒤에 도착한 시장 Flash는 울린다", () => {
    const first = advancePredictionMarketPulse(EMPTY_PREDICTION_MARKET_PULSE, [null, null]);
    expect(first.pulse).toBeNull();
    expect(first.state.hydrated).toBe(true);

    const next = advancePredictionMarketPulse(first.state, [surgeAlert, null]);
    expect(next.pulse?.id).toBe(surgeAlert.id);
    expect(next.state.alertId).toBe(surgeAlert.id);
    expect(next.state.pulseSeq).toBe(1);
  });

  it("시장과 무관한 새 Flash는 울리지 않고 본 것(seen)으로만 남는다", () => {
    const base = advancePredictionMarketPulse(EMPTY_PREDICTION_MARKET_PULSE, [null, null]).state;
    const next = advancePredictionMarketPulse(base, [breakingAlert, null]);
    expect(next.pulse).toBeNull();
    expect(next.state.alertId).toBeNull();
    expect(next.state.pulseSeq).toBe(0);
    expect(next.state.seen).toContain(breakingAlert.id);
  });

  it("테두리와 배너에 같은 Flash가 함께 올라도 한 번만 울린다", () => {
    const base = advancePredictionMarketPulse(EMPTY_PREDICTION_MARKET_PULSE, [null, null]).state;
    const next = advancePredictionMarketPulse(base, [surgeAlert, surgeAlert]);
    expect(next.pulse?.id).toBe(surgeAlert.id);
    expect(next.state.pulseSeq).toBe(1);

    // 같은 스냅샷이 다시 와도 다시 울리지 않는다
    const again = advancePredictionMarketPulse(next.state, [surgeAlert, surgeAlert]);
    expect(again.pulse).toBeNull();
    expect(again.state).toBe(next.state);
  });

  it("이미 깜빡이는 동안 새 시장 Flash가 와도 처음부터 다시 돌리지 않는다", () => {
    const base = advancePredictionMarketPulse(EMPTY_PREDICTION_MARKET_PULSE, [null, null]).state;
    const first = advancePredictionMarketPulse(base, [surgeAlert, null]);
    const second = alert({ id: "drop:2", kind: "drop", market });

    const next = advancePredictionMarketPulse(first.state, [second, null]);
    expect(next.pulse).toBeNull();
    expect(next.state.alertId).toBe(surgeAlert.id);
    expect(next.state.pulseSeq).toBe(1);
    expect(next.state.seen).toContain(second.id);
  });

  it("같은 배치에 시장 Flash와 일반 Flash가 섞여 있으면 시장 Flash로 울린다", () => {
    const base = advancePredictionMarketPulse(EMPTY_PREDICTION_MARKET_PULSE, [null, null]).state;
    const next = advancePredictionMarketPulse(base, [breakingAlert, surgeAlert]);
    expect(next.pulse?.id).toBe(surgeAlert.id);
    expect(next.state.seen).toEqual(expect.arrayContaining([breakingAlert.id, surgeAlert.id]));
  });

  it("이미 본 id가 200개를 넘어도 최근 것만 기억한다", () => {
    let state = advancePredictionMarketPulse(EMPTY_PREDICTION_MARKET_PULSE, [null, null]).state;
    for (let i = 0; i < 205; i += 1) {
      state = advancePredictionMarketPulse(state, [alert({ id: `breaking:${i}` }), null]).state;
    }
    expect(state.seen.length).toBe(200);
    expect(state.seen).toContain("breaking:204");
    expect(state.seen).not.toContain("breaking:0");
  });
});

describe("acknowledge · clear — 예측시장 창을 열면 깜빡임이 지워진다", () => {
  it("acknowledge는 깜빡임(alertId)을 지우고 본 목록은 남긴다", () => {
    const base = advancePredictionMarketPulse(EMPTY_PREDICTION_MARKET_PULSE, [null, null]).state;
    const fired = advancePredictionMarketPulse(base, [surgeAlert, null]).state;
    const acked = acknowledgePredictionMarketPulse(fired);
    expect(acked.alertId).toBeNull();
    expect(acked.seen).toContain(surgeAlert.id);
    // 깜빡임이 없으면 같은 참조를 그대로 돌려준다
    expect(acknowledgePredictionMarketPulse(acked)).toBe(acked);

    // 지운 뒤 새 시장 Flash가 오면 다시 울린다
    const next = advancePredictionMarketPulse(acked, [alert({ id: "drop:3", kind: "drop" }), null]);
    expect(next.pulse?.id).toBe("drop:3");
    expect(next.state.pulseSeq).toBe(2);
  });

  it("clear는 그 Flash가 아직 깜빡이는 중일 때만 지운다", () => {
    const base = advancePredictionMarketPulse(EMPTY_PREDICTION_MARKET_PULSE, [null, null]).state;
    const fired = advancePredictionMarketPulse(base, [surgeAlert, null]).state;
    expect(clearPredictionMarketPulse(fired, "other:1")).toBe(fired);
    expect(clearPredictionMarketPulse(fired, surgeAlert.id).alertId).toBeNull();
    expect(clearPredictionMarketPulse(fired).alertId).toBeNull();
  });
});

describe("모션 모드 — 모션 줄이기·저사양이면 깜빡이지 않고 정지 점", () => {
  it("활성이 아니면 none", () => {
    expect(predictionMarketPulseMode({ active: false, reducedMotion: false, ultraLite: false })).toBe("none");
    expect(predictionMarketPulseMode({ active: false, reducedMotion: true, ultraLite: true })).toBe("none");
  });

  it("보통은 pulse, 모션 줄이기·초저사양은 static", () => {
    expect(predictionMarketPulseMode({ active: true, reducedMotion: false, ultraLite: false })).toBe("pulse");
    expect(predictionMarketPulseMode({ active: true, reducedMotion: true, ultraLite: false })).toBe("static");
    expect(predictionMarketPulseMode({ active: true, reducedMotion: false, ultraLite: true })).toBe("static");
  });

  it("한 주기는 0.8초 × 3 = 2.4초(초당 3회 이하), 정지 점은 더 오래 둔다", () => {
    expect(PM_PULSE_CYCLE_MS).toBe(800);
    expect(PM_PULSE_COUNT).toBe(3);
    expect(PM_PULSE_MS).toBe(2_400);
    expect(PM_STATIC_HOLD_MS).toBeGreaterThan(PM_PULSE_MS);
    expect(predictionMarketPulseHoldMs("pulse")).toBe(PM_PULSE_MS);
    expect(predictionMarketPulseHoldMs("static")).toBe(PM_STATIC_HOLD_MS);
    expect(predictionMarketPulseHoldMs("none")).toBe(0);
  });

  it("클래스 이름 — pulse / static / none", () => {
    expect(predictionMarketPulseClass("pulse")).toBe("pm-flash-pulse");
    expect(predictionMarketPulseClass("static")).toBe("pm-flash-pulse-static");
    expect(predictionMarketPulseClass("none")).toBe("");
  });
});

describe("globals.css — opacity만 쓰고, box-shadow·filter를 애니메이션하지 않는다", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

  it("깜빡임 keyframes는 opacity만 쓴다 — box-shadow·filter·blur 금지", () => {
    expect(css).toContain("@keyframes pm-flash-pulse-keyframes");
    const start = css.indexOf("@keyframes pm-flash-pulse-keyframes");
    const block = css.slice(start, css.indexOf("}", css.indexOf("50% {", start)) + 1);
    expect(block).toContain("opacity");
    expect(block).not.toMatch(/box-shadow|filter|backdrop-filter|blur/);
  });

  it(".pm-flash-pulse는 0.8초 × 3번, .pm-flash-pulse-static은 애니메이션이 없다", () => {
    expect(css).toMatch(/\.pm-flash-pulse\s*\{\s*animation:\s*pm-flash-pulse-keyframes\s+0\.8s\s+ease-in-out\s+3\s*;/);
    expect(css).toMatch(/\.pm-flash-pulse-static::after\s*\{/);
    const staticRule = css.slice(css.indexOf(".pm-flash-pulse-static::after"));
    expect(staticRule.slice(0, staticRule.indexOf("}"))).not.toContain("animation");
  });

  it("모션 줄이기 블록은 .pm-flash-pulse의 애니메이션을 끈다", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.pm-flash-pulse\s*\{\s*animation:\s*none\s*!important;/);
  });
});
