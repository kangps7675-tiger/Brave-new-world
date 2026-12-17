import { beforeEach, describe, expect, it, vi } from "vitest";
import { getFlashAlertState, resetFlashAlert } from "@/lib/flashAlert";
import { checkMacroResults, imminentShownKey, resultShownKey, resultTargets } from "@/lib/macroResultAlert";
import type { ReleaseResult, ReleaseResultResponse } from "@/lib/macro/releaseResult";

const fomcResult: ReleaseResult = {
  eventId: "fomc-2026-12",
  kind: "fomc",
  headline: { ko: "연준, 기준금리 동결 3.50~3.75%", en: "Fed holds rates at 3.50~3.75%" },
  detail: { ko: "FOMC 성명 · 표결 12-0", en: "FOMC statement · vote 12-0" },
  source: "Federal Reserve",
  sourceUrl: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm",
};
const out = (result: ReleaseResult): ReleaseResultResponse => ({ status: "out", result });
const at = (iso: string) => new Date(iso);

beforeEach(() => resetFlashAlert());

describe("결과를 물어볼 일정", () => {
  it("발표일과 그 다음 날까지만, 결과를 읽는 종류만 고른다", () => {
    const ids = (iso: string) => resultTargets(at(iso), new Set()).map((e) => e.id);
    expect(ids("2026-12-09T20:00:00Z")).toContain("fomc-2026-12");
    expect(ids("2026-12-10T03:00:00Z")).toContain("fomc-2026-12");
    expect(ids("2026-12-11T03:00:00Z")).not.toContain("fomc-2026-12");
    // 발표 전날은 묻지 않는다
    expect(ids("2026-12-08T20:00:00Z")).not.toContain("fomc-2026-12");
    // ECB·OPEC+는 읽는 원문이 없어 대상이 아니다
    expect(ids("2026-12-17T10:00:00Z").some((id) => id.startsWith("ecb"))).toBe(false);
  });

  it("이미 결과를 띄운 일정은 다시 묻지 않는다", () => {
    const shown = new Set([resultShownKey("fomc-2026-12")]);
    expect(resultTargets(at("2026-12-09T20:00:00Z"), shown).map((e) => e.id)).not.toContain("fomc-2026-12");
  });
});

describe("결과 배너", () => {
  it("나온 결과를 위쪽 배너로 한 번만 띄우고 «오늘 발표»를 막는다", async () => {
    const shown = new Set<string>();
    const fetchResult = vi.fn(async (id: string) => (id === "fomc-2026-12" ? out(fomcResult) : { status: "pending" as const }));
    const now = at("2026-12-09T19:30:00Z");

    const first = await checkMacroResults({ now, lang: "ko", markets: [], shown, fetchResult });
    expect(first).toBe(1);
    const banner = getFlashAlertState().banner;
    expect(banner?.title).toBe("연준, 기준금리 동결 3.50~3.75%");
    expect(banner?.macro?.trigger).toBe("result");
    expect(banner?.macro?.result?.detail).toBe("FOMC 성명 · 표결 12-0");
    expect(banner?.macro?.result?.source).toBe("Federal Reserve");
    expect(shown.has(imminentShownKey("fomc-2026-12"))).toBe(true);
    expect(shown.has(resultShownKey("fomc-2026-12"))).toBe(true);

    const second = await checkMacroResults({ now, lang: "ko", markets: [], shown, fetchResult });
    expect(second).toBe(0);
  });

  it("영어 화면은 영어 제목과 둘째 줄을 쓴다", async () => {
    const fetchResult = async () => out(fomcResult);
    await checkMacroResults({ now: at("2026-12-09T19:30:00Z"), lang: "en", markets: [], shown: new Set(), fetchResult });
    const banner = getFlashAlertState().banner;
    expect(banner?.title).toBe("Fed holds rates at 3.50~3.75%");
    expect(banner?.macro?.result?.detail).toBe("FOMC statement · vote 12-0");
  });

  it("아직·미지원·실패는 배너를 세우지 않는다", async () => {
    const now = at("2026-12-09T19:30:00Z");
    for (const response of [{ status: "pending" }, { status: "unsupported" }, { status: "unavailable" }] as const) {
      const shown = new Set<string>();
      const n = await checkMacroResults({ now, lang: "ko", markets: [], shown, fetchResult: async () => response });
      expect(n).toBe(0);
      expect(getFlashAlertState().banner).toBeNull();
      expect(shown.has(imminentShownKey("fomc-2026-12"))).toBe(false);
    }
    const shown = new Set<string>();
    const n = await checkMacroResults({
      now,
      lang: "ko",
      markets: [],
      shown,
      fetchResult: async () => {
        throw new Error("network");
      },
    });
    expect(n).toBe(0);
  });

  it("출처나 둘째 줄이 비면 결과 배너로 서지 않는다", async () => {
    const bad = { ...fomcResult, source: "" };
    const n = await checkMacroResults({
      now: at("2026-12-09T19:30:00Z"),
      lang: "ko",
      markets: [],
      shown: new Set(),
      fetchResult: async () => out(bad),
    });
    expect(n).toBe(1);
    expect(getFlashAlertState().banner?.macro).toBeNull();
  });
});
