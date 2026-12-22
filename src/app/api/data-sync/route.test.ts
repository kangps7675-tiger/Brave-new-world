import { describe, expect, it } from "vitest";
import { isSyncStatusRunning, RUN_STATUS_MAX_AGE_MS } from "@/lib/dataSyncStatus";
import { GET } from "./route";

/**
 * 커밋된 public/data/sync-status.json 은 `running: true` 인 채로 몇 달 전 값이다.
 * 그걸 살아 있는 실행으로 읽으면 모든 방문자의 useDataSync 가 /api/data-sync 를
 * 8초마다 40번까지 다시 불러(입장 구간 4~7회 중복) 온다.
 */
describe("data-sync 실행 상태 판정", () => {
  const now = Date.parse("2026-12-22T10:00:00Z");

  it("갱신 시각이 오래된 running:true 는 실행 중이 아니다", () => {
    expect(
      isSyncStatusRunning(
        { running: true, updatedAt: "2026-07-26T17:34:47.074Z", lastStartAt: "2026-07-26T17:34:46.992Z" },
        now,
      ),
    ).toBe(false);
  });

  it("updatedAt 이 없으면 lastStartAt 이 최근일 때만 실행 중으로 본다", () => {
    expect(isSyncStatusRunning({ running: true, lastStartAt: "2026-12-22T09:55:00Z" }, now)).toBe(true);
    expect(isSyncStatusRunning({ running: true, lastStartAt: "2026-12-21T09:55:00Z" }, now)).toBe(false);
    expect(isSyncStatusRunning({ running: true }, now)).toBe(false);
  });

  it("최근 updatedAt 이 있고 running:true 면 실행 중이다", () => {
    expect(
      isSyncStatusRunning({ running: true, updatedAt: new Date(now - 60_000).toISOString() }, now),
    ).toBe(true);
    expect(
      isSyncStatusRunning(
        { running: true, updatedAt: new Date(now - RUN_STATUS_MAX_AGE_MS - 1).toISOString() },
        now,
      ),
    ).toBe(false);
  });

  it("running:false 면 언제나 실행 중이 아니다", () => {
    expect(isSyncStatusRunning({ running: false, updatedAt: new Date(now).toISOString() }, now)).toBe(false);
  });

  it("GET 은 저장소에 남은 낡은 running:true 를 실행 중으로 내보내지 않는다", async () => {
    const res = await GET();
    const body = (await res.json()) as { running?: boolean; ok?: boolean };
    expect(res.status).toBe(200);
    expect(body.running).toBe(false);
  });
});
