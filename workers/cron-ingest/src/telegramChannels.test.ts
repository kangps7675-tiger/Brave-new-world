import { describe, expect, it } from "vitest";
import { pickIngestChannels, WORKER_TELEGRAM_CHANNELS } from "./telegramChannels";

describe("pickIngestChannels", () => {
  it("상한 안에서 두 전선이 모두 들어간다", () => {
    const picked = pickIngestChannels(25);
    expect(picked).toHaveLength(25);
    const theaters = new Set(picked.map((c) => c.theater));
    expect(theaters.has("ukraine")).toBe(true);
    expect(theaters.has("middle-east")).toBe(true);
  });

  it("드론·공습 경보 채널은 상한이 작아도 먼저 들어간다", () => {
    const usernames = pickIngestChannels(8).map((c) => c.username);
    expect(usernames).toContain("kpszsu");
    expect(usernames).toContain("GeneralStaffZSU");
    expect(usernames).toContain("RocketAlert");
  });

  it("같은 채널을 두 번 넣지 않는다", () => {
    const usernames = pickIngestChannels(40).map((c) => c.username.toLowerCase());
    expect(new Set(usernames).size).toBe(usernames.length);
  });

  it("상한이 전체 채널 수보다 크면 전체에서 멈춘다", () => {
    const picked = pickIngestChannels(WORKER_TELEGRAM_CHANNELS.length + 50);
    expect(picked).toHaveLength(WORKER_TELEGRAM_CHANNELS.length);
  });
});
