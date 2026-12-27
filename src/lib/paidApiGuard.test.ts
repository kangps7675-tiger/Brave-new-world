import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PAID_API_DEFAULT_DAILY_CAPS,
  __resetPaidApiGuardForTests,
  __setPaidApiStoreForTests,
  dailyCapFor,
  isPaidApiGuardEnabled,
  readPaidApiGuardStatus,
  reservePaidApiCall,
  utcDayKey,
  type PaidApiSource,
  type PaidApiStore,
} from "./paidApiGuard";

/**
 * 유료 API 일일 호출 상한 가드.
 *
 * 핵심 계약
 *  - 상한에 닿으면 저장소가 allowed:false 를 돌려주고, 호출부는 upstream 을 부르지 않는다.
 *  - 카운터는 UTC 일자마다 새로 시작한다.
 *  - 상한은 PAID_API_DAILY_CAP_<SOURCE> 로 덮어쓴다.
 *  - 저장소가 실패하면 인스턴스 메모리로 센다(상한 안에서만 허용) + 경고 로그.
 */

function fakeStore(options: { failReserve?: boolean; failRead?: boolean } = {}) {
  const rows = new Map<string, { calls: number; cappedAt: string | null }>();
  const key = (source: string, day: string) => `${source}:${day}`;
  const store: PaidApiStore = {
    async reserve({ source, day, cap, nowIso }) {
      if (options.failReserve) throw new Error("d1 down");
      const k = key(source, day);
      const row = rows.get(k) ?? { calls: 0, cappedAt: null };
      if (row.calls >= cap) {
        row.cappedAt = row.cappedAt ?? nowIso;
        rows.set(k, row);
        return { allowed: false, calls: row.calls, cappedAt: row.cappedAt };
      }
      if (cap <= 0) {
        return { allowed: false, calls: row.calls, cappedAt: row.cappedAt };
      }
      row.calls += 1;
      if (row.calls >= cap) row.cappedAt = row.cappedAt ?? nowIso;
      rows.set(k, row);
      return { allowed: true, calls: row.calls, cappedAt: row.cappedAt };
    },
    async readDay(day) {
      if (options.failRead) throw new Error("d1 read down");
      const out: Array<{ source: string; calls: number; cappedAt: string | null }> = [];
      for (const [k, row] of rows) {
        const [source, rowDay] = k.split(":");
        if (rowDay === day) out.push({ source: source!, calls: row.calls, cappedAt: row.cappedAt });
      }
      return out;
    },
  };
  return { store, rows };
}

const DAY = Date.parse("2026-12-19T03:00:00Z");

beforeEach(() => {
  __resetPaidApiGuardForTests();
  vi.unstubAllEnvs();
});

afterEach(() => {
  __resetPaidApiGuardForTests();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("상한 기본값과 환경변수", () => {
  it("기본 상한은 ADS-B 25회/일 · MarineTraffic 2,000회/일이다", () => {
    expect(PAID_API_DEFAULT_DAILY_CAPS.adsb).toBe(25);
    expect(PAID_API_DEFAULT_DAILY_CAPS.marinetraffic).toBe(2_000);
    expect(dailyCapFor("adsb", {})).toBe(25);
    expect(dailyCapFor("marinetraffic", {})).toBe(2_000);
  });

  it("PAID_API_DAILY_CAP_<SOURCE> 로 상한을 덮어쓴다", () => {
    vi.stubEnv("PAID_API_DAILY_CAP_ADSB", "7");
    expect(dailyCapFor("adsb")).toBe(7);
    expect(dailyCapFor("marinetraffic")).toBe(2_000);
  });

  it("숫자가 아니거나 음수인 환경변수는 무시하고 기본값으로 돌아간다", () => {
    expect(dailyCapFor("adsb", { PAID_API_DAILY_CAP_ADSB: "abc" })).toBe(25);
    expect(dailyCapFor("adsb", { PAID_API_DAILY_CAP_ADSB: "-3" })).toBe(25);
    expect(dailyCapFor("adsb", { PAID_API_DAILY_CAP_ADSB: "0" })).toBe(0);
  });

  it("UTC 일자 키는 YYYY-MM-DD 이고 UTC 자정에 바뀐다", () => {
    expect(utcDayKey(Date.parse("2026-12-19T23:59:59Z"))).toBe("2026-12-19");
    expect(utcDayKey(Date.parse("2026-12-20T00:00:00Z"))).toBe("2026-12-20");
  });
});

describe("상한 도달 시 upstream 미호출", () => {
  it("상한까지는 허용하고, 상한에 닿은 다음 호출은 막는다", async () => {
    const { store } = fakeStore();
    __setPaidApiStoreForTests(store);
    vi.stubEnv("PAID_API_DAILY_CAP_ADSB", "2");

    const upstream = vi.fn(async () => new Response("ok"));
    for (let i = 0; i < 4; i += 1) {
      const decision = await reservePaidApiCall("adsb", { now: DAY });
      if (decision.allowed) await upstream();
    }

    expect(upstream).toHaveBeenCalledTimes(2);
    const blocked = await reservePaidApiCall("adsb", { now: DAY });
    expect(blocked.allowed).toBe(false);
    expect(blocked.capped).toBe(true);
    expect(blocked.calls).toBe(2);
    expect(blocked.cap).toBe(2);
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it("호출이 실패해도 카운트는 남는다 — 예약은 upstream 직전에 이미 끝났다", async () => {
    const { store } = fakeStore();
    __setPaidApiStoreForTests(store);
    vi.stubEnv("PAID_API_DAILY_CAP_MARINETRAFFIC", "1");

    const first = await reservePaidApiCall("marinetraffic", { now: DAY });
    expect(first.allowed).toBe(true);
    // upstream 이 실패해도 되돌리지 않는다
    const second = await reservePaidApiCall("marinetraffic", { now: DAY });
    expect(second.allowed).toBe(false);
  });

  it("UTC 날짜가 바뀌면 호출 수가 새로 시작된다", async () => {
    const { store } = fakeStore();
    __setPaidApiStoreForTests(store);
    vi.stubEnv("PAID_API_DAILY_CAP_ADSB", "1");

    expect((await reservePaidApiCall("adsb", { now: Date.parse("2026-12-19T23:59:00Z") })).allowed).toBe(true);
    expect((await reservePaidApiCall("adsb", { now: Date.parse("2026-12-19T23:59:30Z") })).allowed).toBe(false);
    const nextDay = await reservePaidApiCall("adsb", { now: Date.parse("2026-12-20T00:00:01Z") });
    expect(nextDay.allowed).toBe(true);
    expect(nextDay.day).toBe("2026-12-20");
    expect(nextDay.calls).toBe(1);
  });

  it("원천끼리 카운터를 나눠 쓴다", async () => {
    const { store } = fakeStore();
    __setPaidApiStoreForTests(store);
    vi.stubEnv("PAID_API_DAILY_CAP_ADSB", "1");
    expect((await reservePaidApiCall("adsb", { now: DAY })).allowed).toBe(true);
    expect((await reservePaidApiCall("adsb", { now: DAY })).allowed).toBe(false);
    expect((await reservePaidApiCall("marinetraffic", { now: DAY })).allowed).toBe(true);
  });
});

describe("저장소 실패와 가드 꺼짐", () => {
  it("저장소가 실패하면 인스턴스 메모리로 세고 상한을 넘기지 않으며 경고 로그를 한 번 남긴다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    __setPaidApiStoreForTests(fakeStore({ failReserve: true }).store);

    const first = await reservePaidApiCall("adsb", { now: DAY, cap: 2 });
    const second = await reservePaidApiCall("adsb", { now: DAY, cap: 2 });
    const third = await reservePaidApiCall("adsb", { now: DAY, cap: 2 });
    expect(first.allowed).toBe(true);
    expect(first.storage).toBe("unavailable");
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    expect(third.capped).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("paid-api-guard");
  });

  it("메모리 카운터는 다음 날 새로 시작한다", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    __setPaidApiStoreForTests(fakeStore({ failReserve: true }).store);
    await reservePaidApiCall("adsb", { now: DAY, cap: 1 });
    expect((await reservePaidApiCall("adsb", { now: DAY, cap: 1 })).allowed).toBe(false);
    const nextDay = new Date(new Date(DAY).getTime() + 86_400_000);
    expect((await reservePaidApiCall("adsb", { now: nextDay, cap: 1 })).allowed).toBe(true);
  });

  it("가드가 꺼져 있으면(테스트 기본) D1 을 건드리지 않고 허용한다", async () => {
    expect(isPaidApiGuardEnabled()).toBe(false);
    const decision = await reservePaidApiCall("adsb", { now: DAY });
    expect(decision.allowed).toBe(true);
    expect(decision.storage).toBe("unavailable");
    expect(await readPaidApiGuardStatus({ now: DAY })).toBeNull();
  });

  it("PAID_API_GUARD=on 이면 가드를 켠다", () => {
    vi.stubEnv("PAID_API_GUARD", "on");
    expect(isPaidApiGuardEnabled()).toBe(true);
  });
});

describe("상한 상태 읽기", () => {
  it("호출 수와 상한 도달 여부를 원천별로 돌려준다", async () => {
    const { store } = fakeStore();
    __setPaidApiStoreForTests(store);
    vi.stubEnv("PAID_API_DAILY_CAP_ADSB", "1");
    await reservePaidApiCall("adsb", { now: DAY });
    await reservePaidApiCall("adsb", { now: DAY });

    const status = await readPaidApiGuardStatus({ now: DAY });
    expect(status?.day).toBe("2026-12-19");
    const adsb = status?.sources.find((s) => s.source === "adsb");
    expect(adsb).toMatchObject({ calls: 1, cap: 1, capped: true });
    expect(adsb?.cappedAt).toBeTruthy();
    const marinetraffic = status?.sources.find((s) => s.source === "marinetraffic");
    expect(marinetraffic).toMatchObject({ calls: 0, capped: false });
    expect(status?.cappedCount).toBe(1);
  });

  it("저장소 읽기가 실패하면 null 을 돌려주고 경고를 남긴다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    __setPaidApiStoreForTests(fakeStore({ failRead: true }).store);
    expect(await readPaidApiGuardStatus({ now: DAY })).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe("상한 0", () => {
  it("상한이 0이면 첫 호출부터 막는다", async () => {
    const { store } = fakeStore();
    __setPaidApiStoreForTests(store);
    const sources: PaidApiSource[] = ["opensky"];
    const decision = await reservePaidApiCall(sources[0]!, { now: DAY, cap: 0 });
    expect(decision.allowed).toBe(false);
    expect(decision.capped).toBe(true);
  });
});
