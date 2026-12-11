import { describe, expect, it } from "vitest";
import {
  assessTheater,
  assessTheaters,
  effectiveLevelAt,
  signalQualifies,
  theaterChangeLog,
  warningChangeText,
  WARNING_STEP_DOWN_MS,
  type WarningSignal,
} from "@/lib/intel/theaterWarnings";

const H = 3_600_000;
const NOW = Date.UTC(2026, 11, 11, 12);

function sig(partial: Partial<WarningSignal> & Pick<WarningSignal, "id" | "at" | "level">): WarningSignal {
  return {
    theater: "middle-east",
    title: partial.id,
    kind: "conventional",
    label: { ko: "국지 교전", en: "Local engagement" },
    independentCount: 2,
    sources: ["Reuters", "AP"],
    docs: [],
    ...partial,
  };
}

describe("근거 기준", () => {
  it("독립 매체 2곳 이상이거나 정부 문서가 있어야 계단을 올린다", () => {
    expect(signalQualifies({ independentCount: 2, docs: [] })).toBe(true);
    expect(signalQualifies({ independentCount: 1, docs: [] })).toBe(false);
    expect(signalQualifies({ independentCount: 0, docs: [{ title: "성명", url: "https://example.gov" }] })).toBe(true);
    expect(signalQualifies({ independentCount: Number.NaN, docs: [] })).toBe(false);
  });

  it("한 매체만 보도한 높은 계단은 미확인 징후로만 보인다", () => {
    const w = assessTheater(
      "middle-east",
      [
        sig({ id: "talk", at: NOW - 2 * H, level: 1 }),
        sig({ id: "strike", at: NOW - H, level: 3, independentCount: 1, sources: ["X"] }),
      ],
      NOW,
    );
    expect(w.level).toBe(1);
    expect(w.basis.map((b) => b.id)).toEqual(["talk"]);
    expect(w.unconfirmed.map((b) => b.id)).toEqual(["strike"]);
  });
});

describe("저절로 내려가기", () => {
  it("새 징후가 없으면 48시간마다 한 칸 내려간다", () => {
    const s = sig({ id: "a", at: NOW, level: 3 });
    expect(WARNING_STEP_DOWN_MS).toBe(48 * H);
    expect(effectiveLevelAt(s, NOW + 47 * H)).toBe(3);
    expect(effectiveLevelAt(s, NOW + 48 * H)).toBe(2);
    expect(effectiveLevelAt(s, NOW + 96 * H)).toBe(1);
    expect(effectiveLevelAt(s, NOW + 144 * H)).toBe(0);
    expect(effectiveLevelAt(s, NOW - H)).toBe(0);
  });

  it("다음에 내려가는 시각을 알려 준다", () => {
    const w = assessTheater("middle-east", [sig({ id: "a", at: NOW - 10 * H, level: 2 })], NOW);
    expect(w.level).toBe(2);
    expect(w.nextStepDownAt).toBe(NOW - 10 * H + 48 * H);
  });
});

describe("변화 기록", () => {
  it("올라간 때와 내려간 때를 최신부터 남긴다", () => {
    const signals = [sig({ id: "a", at: NOW - 100 * H, level: 2 }), sig({ id: "b", at: NOW - 30 * H, level: 3 })];
    const log = theaterChangeLog(signals, NOW);
    expect(log.map((c) => [c.from, c.to])).toEqual([
      [1, 3],
      [2, 1],
      [0, 2],
    ]);
    expect(log[0].causeId).toBe("b");
    expect(log[1].causeId).toBeNull();
    expect(log[2].causeId).toBe("a");
    expect(warningChangeText(log[1], false)).toBe("2단계 → 1단계 (새 징후 없음)");
    expect(warningChangeText(log[0], true)).toBe("Step 1 → Step 3");
  });

  it("근거가 모자란 속보는 기록에 넣지 않는다", () => {
    expect(theaterChangeLog([sig({ id: "x", at: NOW - H, level: 3, independentCount: 1 })], NOW)).toEqual([]);
  });
});

describe("전장 순서", () => {
  it("최근 계단이 바뀐 전장이 맨 위로 온다", () => {
    const list = assessTheaters(
      [
        sig({ id: "old", theater: "russia-ukraine", at: NOW - 40 * H, level: 3 }),
        sig({ id: "new", theater: "korea", at: NOW - 2 * H, level: 1 }),
      ],
      NOW,
    );
    expect(list.map((w) => w.theater)).toEqual(["korea", "russia-ukraine"]);
    expect(list[0].changed).toBe(true);
    expect(list[1].changed).toBe(false);
  });

  it("오래된 속보와 계단 없는 전장은 빠진다", () => {
    const list = assessTheaters([sig({ id: "ancient", at: NOW - 8 * 24 * H, level: 3 })], NOW);
    expect(list).toEqual([]);
  });
});
